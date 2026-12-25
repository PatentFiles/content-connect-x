import test from 'node:test';
import assert from 'node:assert/strict';
import {PROFESSIONAL_ROLES,DEFAULT_PREMIUM_PLANS,FREE_BENEFITS,ROLE_BENEFITS,MEMBERSHIP_TERMS,membershipTermPrice} from '../src/supabase/membershipCatalog.mjs';
import {isFreeAction,localContactStatus,milesBetween} from '../supabase/functions/member-workflows/contactPolicy.mjs';
import {readFileSync} from 'node:fs';
import {hasActivePremium} from '../supabase/functions/_shared/browseMembershipPolicy.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('monthly pricing excludes Host and includes configured agent capacities',()=>{
 assert.equal(PROFESSIONAL_ROLES.some(p=>p.id==='host'),false);
 assert.deepEqual(DEFAULT_PREMIUM_PLANS.slice(0,8).map(p=>p.monthly_cents),[1999,2999,4999,4999,4999,9999,24999,24999]);
 assert.equal(DEFAULT_PREMIUM_PLANS.length,13);
 for(const role of PROFESSIONAL_ROLES)assert.ok(DEFAULT_PREMIUM_PLANS.some(p=>p.role_type===role.id));
 assert.equal(PROFESSIONAL_ROLES.length,11);
 assert.deepEqual(DEFAULT_PREMIUM_PLANS.filter(p=>p.role_type==='agent').map(p=>p.roster_seats),[10,25,null]);
 assert.equal(FREE_BENEFITS.some(s=>s.includes('25-mile')),false);
 assert.equal(FREE_BENEFITS.length,3);
 for(const role of PROFESSIONAL_ROLES)assert.ok(ROLE_BENEFITS[role.id].items.length>=2,role.id+' needs a description without invented paid plans');
});
test('Free membership is browse-only; contact, private messages and collaborations require Premium',()=>{
 for(const a of ['list_notifications','mark_notification_read','mark_all_notifications_read'])assert.equal(isFreeAction(a),true);
 for(const a of ['request_connection','respond_connection','list_connection_requests','send_message','list_messages','list_conversations','create_conversation','create_contract','create_collaboration','create_group_conversation','view_social_links'])assert.equal(isFreeAction(a),false);
});
test('same-city and mapped-city access use a strict 25 mile cutoff',()=>{
 const la={city:'Los Angeles',state:'CA',country:'United States'};
 const nearby={city:'West Hollywood',state:'CA',country:'US'};
 const far={city:'San Francisco',state:'CA',country:'United States'};
 const areas=[
  {...la,region:'CA',latitude:34.05223,longitude:-118.24368},
  {...nearby,region:'CA',latitude:34.09001,longitude:-118.36174},
  {...far,region:'CA',latitude:37.77493,longitude:-122.41942}
 ];
 assert.equal(localContactStatus(la,nearby,areas).allowed,true);
 assert.equal(localContactStatus(la,far,areas).allowed,false);
 assert.equal(localContactStatus(la,{...la},[]).allowed,true);
 assert.equal(localContactStatus({...la,state:''},{...la,state:''},[]).allowed,false);
 assert.ok(milesBetween(areas[0],areas[2])>25);
});
test('unfinished signups see only non-dismissable onboarding and admitted members are checked by Edge',()=>{
 const app=read('src/supabase/SupabaseApp.jsx');
 const gate=read('src/supabase/AgeGateOnboarding.jsx');
 const backend=read('supabase/functions/member-workflows/index.ts');
 assert.match(app,/if\(user&&!approved\)return <AgeGateOnboarding/);
 assert.match(gate,/aria-modal="true"/);
 assert.doesNotMatch(gate,/setModalOpen\(false\)/);
 assert.match(backend,/Complete account onboarding first/);
 assert.match(backend,/from\('member_admissions'\)/);
});
test('private socials require verified paid authorization, never free browser reads',()=>{
 const db=read('supabase/migrations/20261117132747_member_social_links_opt_in.sql');
 const backend=read('supabase/functions/member-workflows/index.ts');
 assert.match(db,/row level security/i);
 assert.match(db,/share_with_premium boolean not null default false/i);
 assert.match(backend,/Professional social links require Premium membership/i);
});

test('paid-only chat preserves the existing admission and participant RLS protections',()=>{
 const sql=read('supabase/migrations/20261225165000_ccx_browse_only_free_membership.sql');
 assert.match(sql,/create or replace function ccx_internal\.can_read_premium_chat/i);
 assert.match(sql,/member_admissions/);assert.match(sql,/member_subscriptions/);assert.match(sql,/NOT s\.banned AND NOT s\.suspended/i);
 assert.match(sql,/allowed_tiers=ARRAY\['premium'\]/);
 const backend=read('supabase/functions/collab-suite/index.ts');assert.match(backend,/Active Premium membership required/);assert.match(backend,/member_subscriptions/);
});

test('all professions and agency tiers have exact monthly and prepaid totals',()=>{
 assert.deepEqual(MEMBERSHIP_TERMS.map(x=>x.days),[30,180,365]);
 for(const plan of DEFAULT_PREMIUM_PLANS){
  const m=membershipTermPrice(plan.monthly_cents,'monthly'),s=membershipTermPrice(plan.monthly_cents,'six_months'),a=membershipTermPrice(plan.monthly_cents,'annual');
  assert.equal(m.total_cents,plan.monthly_cents);
  assert.equal(s.total_cents,Math.round(plan.monthly_cents*6*90/100));
  assert.equal(a.total_cents,Math.round(plan.monthly_cents*12*80/100));
  assert.ok(a.monthly_equivalent_cents<s.monthly_equivalent_cents&&s.monthly_equivalent_cents<m.total_cents);
 }
 assert.equal(membershipTermPrice(1999,'six_months').total_cents,10795);
 assert.equal(membershipTermPrice(1999,'annual').total_cents,19190);
 assert.equal(membershipTermPrice(1999,'invalid'),null);
});

test('authoritative membership helper fails closed for free, expired and restricted accounts',async()=>{
 const db=(account,plan,error=null)=>({from(name){const q={select(){return q;},eq(){return q;},async maybeSingle(){return {data:name==='account_security'?account:plan,error};}};return q;}});
 const member={admin:false,banned:false,suspended:false};
 assert.equal(await hasActivePremium(db(member,null),'fixture'),false);
 assert.equal(await hasActivePremium(db(member,{status:'active',period_end:'2000-01-01T00:00:00Z'}),'fixture'),false);
 assert.equal(await hasActivePremium(db(member,{status:'trial',period_end:'2099-01-01T00:00:00Z'}),'fixture'),true);
 assert.equal(await hasActivePremium(db({...member,banned:true},{status:'active',period_end:null}),'fixture'),false);
 assert.equal(await hasActivePremium(db({...member,admin:true},null),'fixture'),true);
 await assert.rejects(hasActivePremium(db(member,null,{message:'database error'}),'fixture'),/MEMBERSHIP_UNAVAILABLE/);
});
