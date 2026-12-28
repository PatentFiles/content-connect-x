import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import catalog from '../src/legal/catalog.mjs';
import {hasGlobalPrivacyControl,readTracking,saveTracking} from '../src/supabase/trackingPreferences.mjs';
import {createPrivacyHandler} from '../supabase/functions/privacy-rights/handler.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const migration=()=>read('supabase/migrations/'+readdirSync(new URL('../supabase/migrations',import.meta.url)).find(n=>n.endsWith('_legal_policy_lifecycle.sql')));
test('complete legal review catalog matches machine-readable source and individual documents',()=>{
 assert.deepEqual(catalog,JSON.parse(read('src/legal/catalog.json')));assert.ok(catalog.required.length>=22);
 for(const slug of catalog.required){const doc=catalog.documents[slug];assert.ok(doc.title.length>5);assert.ok(doc.intro.length>40);assert.ok(doc.sections.length>=3);assert.ok(doc.sections.every(([h,b])=>h.length>3&&b.length>80));assert.ok(read('legal/'+slug+'.md').includes(doc.title));}
 assert.match(catalog.documents['content-removal'].sections.map(x=>x[1]).join(' '),/forty-eight hours/);
 assert.match(catalog.documents['health-privacy'].sections.map(x=>x[1]).join(' '),/six months/);
 assert.match(catalog.documents['billing'].sections.map(x=>x[1]).join(' '),/three[- ]years/);
});
test('public legal routes are complete and point to the real rights and consent workflows',()=>{
 const s=read('src/supabase/TrustSite.jsx');assert.match(s,/slug==='privacy-requests'&&<PrivacyRequests/);assert.match(s,/slug==='legal-center'&&<LegalCenter/);
 assert.match(read('src/supabase/LegalDocument.jsx'),/publication\?\.published&&publication\?\.effective/);
 assert.match(read('src/supabase/LegalComplianceAdmin.jsx'),/busy\|\|!draft\|\|dirty/);
});
test('legal publication is not activated by seeds or UI demos',()=>{
 const sql=migration();assert.match(sql,/Counsel review, operational verification and staff coverage/);assert.match(sql,/Effective date cannot be backdated/);assert.match(sql,/capture_signup/);assert.doesNotMatch(sql,/insert into connectx_legal_private\.releases[^;]*values\(\s*'/i);
 assert.match(read('src/supabase/legalApi.js'),/liveSupabase/);
});
test('GPC suppresses saved optional consent and cannot be converted to opt-in',()=>{
 assert.equal(hasGlobalPrivacyControl({globalPrivacyControl:true}),true);assert.equal(hasGlobalPrivacyControl({globalPrivacyControl:'true'}),false);
 const original=Object.getOwnPropertyDescriptor(globalThis,'navigator');
 try{Object.defineProperty(globalThis,'navigator',{configurable:true,value:{globalPrivacyControl:true}});let saved='';const store={getItem:()=>JSON.stringify({version:1,diagnostics:true,experiments:true}),setItem:(k,v)=>{saved=v;}};
  assert.equal(readTracking(store).diagnostics,false);assert.equal(saveTracking({diagnostics:true,experiments:true},store).experiments,false);assert.equal(JSON.parse(saved).diagnostics,false);
 }finally{if(original)Object.defineProperty(globalThis,'navigator',original);else delete globalThis.navigator;}
});
const id='10000000-0000-4000-8000-000000000001',code='a'.repeat(64);
const request=(value,method='POST')=>new Request('https://example.test/privacy-rights',{method,headers:{'Content-Type':'application/json'},...(method==='POST'?{body:JSON.stringify(value)}:{})});
const base={action:'submit',reference:id,access_code:code,kind:'delete',email:'owner@example.test',details:'Delete the information from my account.'};
const harness=(result={data:{received:true,reference:id,status:'received'},error:null})=>{const calls=[];return {calls,handler:createPrivacyHandler({service:async p=>{calls.push(p);return result;},rateKey:async()=> 'b'.repeat(64),digest:async v=>createHash('sha256').update(v).digest('hex')})};};
test('anonymous rights intake stores a digest, not the private capability',async()=>{const h=harness();const r=await h.handler(request(base));assert.equal(r.status,201);assert.equal(h.calls.length,1);assert.notEqual(h.calls[0].p_capability_hash,code);assert.equal(JSON.stringify(h.calls).includes('access_code'),false);assert.equal(r.headers.get('cache-control'),'no-store');});
test('invalid and oversized inputs never reach privileged SQL',async()=>{for(const patch of [{reference:'bad'},{access_code:'x'},{email:'bad'},{kind:'admin'},{details:'x'.repeat(13000)}]){const h=harness();assert.equal((await h.handler(request({...base,...patch}))).status,400);assert.equal(h.calls.length,0);}});
test('status lookup with wrong capability reveals no record',async()=>{const h=harness({data:{verified:false},error:null});assert.equal((await h.handler(request({action:'status',reference:id,access_code:code}))).status,404);});
test('failed backend never claims receipt or completion',async()=>{const h=harness({data:null,error:{code:'42501',message:'internal'}});const r=await h.handler(request(base));assert.equal(r.status,503);assert.equal((await r.text()).includes('internal'),false);});
test('marketing authorization is rechecked and unsubscribe works without login',()=>{const worker=read('supabase/functions/platform-marketing-worker/index.ts');assert.match(worker,/Advertisement \/ promotional message/);assert.match(worker,/platform_marketing_settings/);assert.match(worker,/platform_marketing_campaigns/);assert.match(worker,/Provider acceptance not confirmed/);const optout=read('supabase/functions/platform-marketing-optout/index.ts');assert.match(optout,/'Referrer-Policy':'no-referrer'/);assert.match(optout,/includes\('text\/html'\)/);assert.match(optout,/req.method==='GET'/);});
