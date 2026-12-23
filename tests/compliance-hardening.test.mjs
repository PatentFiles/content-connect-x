import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// Structural guardrails: the processor must never receive a checkout URL without
// explicit consent and a server-side record of the actually priced transaction.
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
test('billing backend requires positive consent and retains checkout proof',()=>{
 const fn=read('../supabase/functions/membership-billing/index.ts');
 const sql=read('../supabase/migrations/20261223101000_checkout_acceptances.sql');
 assert.match(fn,/renewal_terms_accepted\s*!==\s*true/);
 assert.match(fn,/terms_version\s*!==\s*'ccx-renewal-2026-12-23'/);
 assert.match(fn,/ccx_membership_checkout_acceptances/);
 assert.match(fn,/if\(acceptanceError\)return out/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/grant select, insert .* to service_role/);
});
test('billing interface requires price-specific affirmative acceptance',()=>{
 const page=read('../src/supabase/PublicPricing.jsx');
 assert.match(page,/acceptedOfferKey===offerKey/);
 assert.match(page,/type="checkbox"/);
 assert.match(page,/Checkout and renewal terms/);
 assert.match(page,/renewal_terms_accepted:true/);
});
test('ID verification compares with the registered declaration, never client DOB',()=>{
 const fn=read('../supabase/functions/identity-verification/handler.mjs');
 const sql=read('../supabase/migrations/20261223100000_signup_birth_declaration.sql');
 assert.match(fn,/ccx_signup_birth_declarations/);
 assert.match(fn,/decision\.dob!==declaredDob/);
 assert.match(fn,/signup_dob_mismatch/);
 assert.match(sql,/after insert on auth\.users/);
 assert.match(sql,/enable row level security/);
});
