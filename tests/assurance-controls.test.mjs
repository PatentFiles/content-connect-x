import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const catalogue=JSON.parse(readFileSync(new URL('../src/supabase/assuranceControls.json',import.meta.url),'utf8'));
const directory=new URL('../supabase/migrations/',import.meta.url);
const migration=readdirSync(directory).find(f=>f.endsWith('_assurance_evidence_control_plane.sql'));
const sql=readFileSync(new URL(migration,directory),'utf8');
test('versioned register has unique owned evidence-based requirements',()=>{
 assert.equal(catalogue.controls.length,22);assert.equal(new Set(catalogue.controls.map(c=>c.id)).size,22);
 for(const c of catalogue.controls){assert.match(c.id,/^[A-Z]+-[0-9]{2}$/);assert.ok(c.evidence_required.length>30);assert.ok(c.suggested_owner);assert.ok(c.cadence_days>=1);assert.ok(c.criteria.length);assert.ok(sql.includes("'"+c.id+"'"));assert.equal(c.status,undefined);}
});
test('ledger includes live-session checks and independent review',()=>{
 assert.match(sql,/auth\.sessions/);assert.match(sql,/claims->>'aal' is distinct from 'aal2'/);
 assert.match(sql,/proof\.submitted_by=u/);assert.match(sql,/expected_version/);
 assert.match(sql,/Idempotency key reused with different evidence/);assert.match(sql,/security invoker/);
 for(const table of ['controls','evidence','reviews','events'])assert.ok(sql.includes('alter table connectx_assurance_private.'+table+' enable row level security'));
 assert.doesNotMatch(sql,/grant (select|insert|update|delete|all).*tables.*authenticated/i);
});
test('source receipts cannot imply production acceptance or attestation',()=>{
 const script=readFileSync(new URL('../scripts/collect-assurance-evidence.mjs',import.meta.url),'utf8');
 assert.match(script,/production_acceptance:false/);assert.match(script,/soc2_attestation:false/);assert.match(script,/source_dirty/);assert.match(script,/log_sha256/);
});
