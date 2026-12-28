import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {applySourceAdditions} from '../scripts/schema-source-additions.mjs';
const baseline=JSON.parse(fs.readFileSync(new URL('./fixtures/supabase-public-schema-columns.json',import.meta.url),'utf8'));
const additions=JSON.parse(fs.readFileSync(new URL('./fixtures/supabase-source-schema-additions.json',import.meta.url),'utf8'));
const available=()=>new Map(Object.entries(baseline.tables).map(([t,fields])=>[t,new Set(fields)]));
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('source additions preserve dated production evidence and validate actual checked-in DDL',()=>{
 const fields=available();const result=applySourceAdditions(fields,additions,read);
 assert.equal(result.length,5);assert.equal(baseline.captured_utc,'2026-11-21');
 assert.ok(fields.get('ccx_integrations').has('membership_prepaid_max_cents'));
 assert.ok(fields.get('ccx_membership_contracts').has('period_days'));
 assert.ok(fields.get('ccx_signup_birth_declarations').has('date_of_birth'));
 assert.ok(result.every(m=>m.production_verified===false));assert.equal(baseline.tables.ccx_signup_birth_declarations,undefined);
});
test('changed migration contents fail rather than silently extending the schema',()=>{
 assert.throws(()=>applySourceAdditions(available(),additions,p=>read(p)+'\n-- changed'),/Migration changed/);
});
test('invented columns and unsafe migration paths fail closed',()=>{
 const invented=structuredClone(additions);invented.migrations[1].tables.ccx_signup_birth_declarations.push('invented_field');
 assert.throws(()=>applySourceAdditions(available(),invented,read),/Source column DDL not found/);
 const unsafe=structuredClone(additions);unsafe.migrations[0].path='../secrets';assert.throws(()=>applySourceAdditions(available(),unsafe,read),/Unsafe migration path/);
});
test('comments cannot masquerade as executable table definitions',()=>{
 const ddl='-- create table public.fake(\n-- id uuid\n-- );\n';
 const contract={schema:'public',production_verified:false,migrations:[{path:'supabase/migrations/20261228000000_test.sql',sha256:createHash('sha256').update(ddl).digest('hex'),tables:{fake:['id']}}]};
 assert.throws(()=>applySourceAdditions(new Map(),contract,()=>ddl),/Source table DDL not found/);
});
