import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateTrustRequest} from '../supabase/functions/trust-intake/policy.mjs';
const file=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const base={
 idempotency_key:'11111111-2222-4111-8111-111111111111',
 kind:'copyright',scope:'takedown',email:'reporter@example.invalid',
 name:'Example Owner',locator:'https://example.invalid/upload/123',
 details:'This material appears to reproduce my copyrighted work.',
 case_reference:'The original photo produced in 2025',
 agency:'123 Example Street, Phoenix, AZ',jurisdiction:'+1 555 0100',
 signature:'Example Owner',authorized:true,good_faith:true
};
test('complete takedown notice passes structure checks',()=>{
 const result=validateTrustRequest(base);
 assert.equal(result.payload.kind,'copyright');
 assert.equal(result.payload.scope,'takedown');
});
test('formal copyright notice fails closed when sworn fields missing',()=>{
 for(const change of [{signature:''},{agency:''},{jurisdiction:''},{authorized:false},{good_faith:false},{case_reference:''}]){
  assert.throws(()=>validateTrustRequest({...base,...change}));
 }
});
test('partial general copyright concerns can be accepted for manual follow-up',()=>{
 const result=validateTrustRequest({...base,scope:'general_concern',signature:'',agency:'',jurisdiction:'',authorized:false,good_faith:false});
 assert.equal(result.payload.scope,'general_concern');
});
test('counter-notice also requires signature and declarations',()=>{
 assert.equal(validateTrustRequest({...base,scope:'counter_notice'}).payload.scope,'counter_notice');
 assert.throws(()=>validateTrustRequest({...base,scope:'counter_notice',good_faith:false}));
});
test('copyright enforcement requires claimed MFA staff, exact media, and recorded procedure',()=>{
 const sql=file('../supabase/migrations/20261223120500_copyright_case_enforcement.sql');
 const api=file('../supabase/functions/media-gateway/index.ts');
 const ui=file('../src/supabase/AdminTrustInbox.jsx');
 for(const critical of ['auth.jwt()',"'aal2'","item.assigned_reviewer_id is distinct from u","p_action='takedown'","p_action='restore'","counter_received_at","claimant_notified_at","court_action_at","ccx_copyright_strikes","suspended=true","ccx_copyright_audit_immutable","ccx_copyright_publication_guard"])
  assert.ok(sql.includes(critical),critical);
 assert.match(api,/ccx_copyright_media_holds/);
 assert.match(api,/Media access is restricted pending copyright review/);
 assert.match(ui,/ccx_copyright_case_action/);
 assert.match(ui,/ccx_copyright_case_status/);
});
test('no unreviewed public takedown',()=>{
 const handler=file('../supabase/functions/trust-intake/handler.mjs');
 const policy=file('../supabase/functions/trust-intake/policy.mjs');
 assert.doesNotMatch(handler,/ccx_copyright_case_action|ccx_copyright_media_holds/);
 assert.doesNotMatch(policy,/remove\(|\.delete\(/);
});
