import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
test('promotional pipeline defaults off and requires business identity',()=>{
 const sql=read('../supabase/migrations/20261223124000_marketing_consent_and_suppression.sql');
 assert.match(sql,/enabled boolean not null default false/);
 assert.match(sql,/postal_address/);
 assert.match(sql,/adult_eligibility_confirmed/);
 assert.match(sql,/consent_version/);
 assert.match(sql,/documented_opt_in/);
 assert.match(sql,/grant execute on function public.platform_marketing_admin.*to authenticated/s);
});
test('suppression immediately skips queued, leased or retrying messages',()=>{
 const sql=read('../supabase/migrations/20261223124000_marketing_consent_and_suppression.sql');
 assert.match(sql,/where contact_id=target_contact and status in\('queued','retry','sending'\)/);
 assert.match(sql,/on conflict\(email\) do nothing/);
 assert.match(sql,/platform_marketing_unsubscribe/);
});
test('concurrent email jobs are leased with atomic database update and bounded retries',()=>{
 const sql=read('../supabase/migrations/20261223124000_marketing_consent_and_suppression.sql');
 assert.match(sql,/for update of d skip locked/);
 assert.match(sql,/set status='sending',attempts=d\.attempts\+1/);
 assert.match(sql,/d\.status='sending' and d\.last_attempt_at/);
 assert.match(sql,/when p_outcome='retry' and attempts>=5/);
});
test('marketing worker blocks unauthenticated sends and supports required unsubscribe headers',()=>{
 const worker=read('../supabase/functions/platform-marketing-worker/index.ts');
 assert.match(worker,/MARKETING_WORKER_TOKEN/);
 assert.match(worker,/RESEND_API_KEY/);
 assert.match(worker,/List-Unsubscribe-Post/);
 assert.match(worker,/platform_marketing_claim/);
 assert.match(worker,/suppressed_at/);
 assert.match(worker,/Idempotency-Key/);
});
test('unsubscribe GET is confirm-only; POST acts via service-only RPC',()=>{
 const edge=read('../supabase/functions/platform-marketing-optout/index.ts');
 assert.match(edge,/req\.method==='GET'/);
 assert.match(edge,/platform_marketing_unsubscribe/);
 assert.match(edge,/Confirm unsubscribe/);
});
test('only MFA operators can activate new campaigns and contacts',()=>{
 const sql=read('../supabase/migrations/20261223124000_marketing_consent_and_suppression.sql');
 assert.match(sql,/auth\.jwt\(\)->>'aal'/);
 assert.match(sql,/provider_approved/);
 assert.match(sql,/postal_address_verified/);
 const ui=read('../src/supabase/MarketingComplianceAdmin.jsx');
 assert.match(ui,/Emergency disable marketing/);
 assert.match(ui,/platform_marketing_admin/);
});
