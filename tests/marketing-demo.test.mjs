import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createMarketingFixtures,CATEGORY_COUNTS,DEMO_PERSON_ID,DEMO_CLOCK,marketingAssetManifest} from '../src/demo/marketingFixtures.mjs';
import {startDemo,stopDemo,demoSnapshot,demoFunction,demoHostAction,demoQuote,isDemoActive,withDemoData,subscribeDemo} from '../src/demo/demoRuntime.mjs';
import {HOST_VENUE_IDS} from '../src/supabase/hostVenueCategories.mjs';
import {AMENITY_IDS,ACCESSIBILITY_IDS} from '../supabase/functions/_shared/propertyFeatureCatalog.mjs';
const reset=()=>{stopDemo();return startDemo('fixture-authorized-admin');};
test('42 stable LA venues, exactly three of each supported type',()=>{
 const a=createMarketingFixtures(),b=createMarketingFixtures();assert.deepEqual(a,b);assert.equal(a.properties.length,42);assert.equal(new Set(a.properties.map(p=>p.id)).size,42);assert.equal(new Set(a.properties.map(p=>p.title)).size,42);
 for(const [category,count]of Object.entries(CATEGORY_COUNTS)){assert.ok(HOST_VENUE_IDS.includes(category));assert.equal(count,3);assert.equal(a.properties.filter(p=>p.category===category).length,3);}
 for(const p of a.properties){assert.ok(p.approx_lat>33.85&&p.approx_lat<34.3);assert.ok(p.approx_lng>-118.85&&p.approx_lng<-118.05);assert.equal(p.state,'California');assert.equal(p.min_rental_hours,3);assert.ok(p.hourly_rate_cents>0);assert.equal(p.one_day_including_cleaning_cents,p.daily_rate_cents+p.cleaning_fee_cents);assert.ok(p.amenities.every(v=>AMENITY_IDS.includes(v)),p.id+' has unsupported amenities: '+p.amenities.filter(v=>!AMENITY_IDS.includes(v)));assert.ok(p.accessibility_features.every(v=>ACCESSIBILITY_IDS.includes(v)));}
 assert.equal(new Set(a.properties.map(p=>p.approx_lat+','+p.approx_lng)).size,42);
});
test('one shared identity graph populates people, projects, contracts and notifications',()=>{
 const d=createMarketingFixtures(),people=new Map(d.profiles.map(p=>[p.id,p])),places=new Map(d.properties.map(p=>[p.id,p]));
 assert.equal(d.profiles.length,34);assert.equal(d.self.id,DEMO_PERSON_ID);assert.equal(d.agent.display_name,'Jade Ryder');assert.equal(d.groups.length,12);assert.equal(d.products.length,42);assert.equal(d.conversations.length,12);assert.equal(d.contracts.length,8);assert.equal(d.testing.length,6);assert.equal(d.notifications.length,24);
 for(const p of d.profiles){assert.ok(p.age>=25);assert.equal(p.age,p.profile_age);assert.doesNotMatch(p.display_name,/demo profile|\d/i);}
 for(const c of d.conversations){assert.deepEqual(c.peer,people.get(c.peer_user_id));assert.ok(d.messages.filter(m=>m.conversation_id===c.id).length>=5);}
 for(const c of d.collaborations){assert.equal(c.plan.property_id,c.property_id);assert.equal(c.plan.venue_label,places.get(c.property_id).title);for(const p of c.participants)assert.equal(p.display_name,people.get(p.id).display_name);}
 for(const b of d.bookings){assert.equal(b.title,places.get(b.property_id).title);assert.equal(b.cover_url,places.get(b.property_id).cover_url);assert.equal(b.total_cents,places.get(b.property_id).one_day_including_cleaning_cents);}
 for(const n of d.notifications){assert.ok(d.conversations.some(c=>c.id===n.details.conversation_id));assert.ok(d.groups.some(g=>g.id===n.details.group_id));assert.ok(d.collaborations.some(c=>c.id===n.details.collaboration_id));}
 assert.equal(d.recap.metrics.completed_projects,d.collaborations.filter(c=>c.status==='completed').length);assert.equal(d.recap.as_of,DEMO_CLOCK);
});
test('approved image overrides propagate without replacing identity or property records',()=>{
 const assets={'demo-la-venue-001':{cover_url:'/demo-assets/properties/demo-la-venue-001.webp'},'demo-person-jade-ryder':{avatar_url:'/demo-assets/people/demo-person-jade-ryder.webp'}};
 const d=createMarketingFixtures(assets);assert.equal(d.bookings[0].cover_url,d.properties[0].cover_url);assert.equal(d.representation.avatar_url,d.agent.avatar_url);assert.equal(d.conversations[0].peer.avatar_url,d.agent.avatar_url);
 const manifest=marketingAssetManifest(d);assert.equal(manifest.length,118);assert.equal(manifest.filter(a=>a.status==='approved').length,2);assert.ok(manifest.every(a=>a.width>0&&a.height>0&&a.brief.length>30));
});
test('unknown demo calls never fall through to any live service and auth remains real',async()=>{
 let realCalls=0;const live={auth:{getSession:()=>({actual:true})},functions:{invoke:async()=>{realCalls++;return {data:{live:true},error:null};}},rpc:async()=>{realCalls++;return {data:{live:true},error:null};},from:()=>{realCalls++;throw Error('Unexpected live table read');},storage:{},channel:()=>{realCalls++;throw Error('Unexpected live channel');}};
 const client=withDemoData(live);reset();assert.equal(client.auth,live.auth);
 for(const name of ['payment-capture','admin-approve','identity-upload','unknown']){const r=await client.functions.invoke(name,{body:{action:'execute'}});assert.ok(r.error);}
 assert.ok((await client.rpc('production_permission_grant',{})).error);assert.equal(realCalls,0);
 assert.equal((await client.from('member_profiles').select('*').eq('id',DEMO_PERSON_ID).single()).data.display_name,'Tommy Ryder');
 const stale=client.from('member_profiles').select('*');stopDemo();assert.ok((await stale).error);assert.equal(realCalls,0);
 assert.ok((await client.functions.invoke('member-workflows',{body:{action:'send_message',conversation_id:'demo-conversation-0',message:'Must not reach a live service'}})).error);
 assert.ok((await client.rpc('any-write',{p_data:{target_id:'demo-person-jade-ryder'}})).error);assert.equal(realCalls,0);
 assert.equal((await client.functions.invoke('real-service',{body:{}})).data.live,true);assert.equal(realCalls,1);assert.equal(isDemoActive(),false);
});
test('demo messages and profile edits update locally and reset between recordings',async()=>{
 const d=reset(),client=withDemoData({functions:{},rpc(){},from(){throw Error('Live write');},auth:{},storage:{}}),c=d.conversations[0];
 const before=d.messages.length;demoFunction('member-workflows',{action:'send_message',conversation_id:c.id,message:'The revised call sheet is ready.'});assert.equal(demoSnapshot().messages.length,before+1);assert.equal(c.last_message_preview,'The revised call sheet is ready.');
 const result=await client.from('member_profiles').update({display_name:'Tommy Ryder',bio:'A locally edited demo biography.'}).eq('id',DEMO_PERSON_ID);assert.equal(result.error,null);assert.equal(demoSnapshot().self.bio,'A locally edited demo biography.');
 const forbidden=await client.from('member_profiles').update({age_verified:true,admin:true}).eq('id',DEMO_PERSON_ID);assert.ok(forbidden.error);
 reset();assert.equal(demoSnapshot().messages.length,before);assert.notEqual(demoSnapshot().self.bio,'A locally edited demo biography.');stopDemo();
});
test('quotes enforce minimum duration and capacity, and add the cleaning fee exactly once',()=>{
 const d=reset(),p=d.properties[0],start='2026-12-01T18:00:00Z';
 assert.throws(()=>demoQuote(p,{starts_at:start,ends_at:'2026-12-01T20:00:00Z',rental_unit:'hour',crew_size:2}),/three-hour/);
 const q=demoQuote(p,{starts_at:start,ends_at:'2026-12-01T21:00:00Z',rental_unit:'hour',crew_size:2});assert.equal(q.total_cents,p.hourly_rate_cents*3+p.cleaning_fee_cents);assert.equal(q.cleaning_cents,p.cleaning_fee_cents);
 assert.throws(()=>demoQuote(p,{starts_at:start,ends_at:'2026-12-02T18:00:00Z',crew_size:999}),/capacity/);
 assert.throws(()=>demoQuote(p,{starts_at:start,ends_at:start}),/valid/);stopDemo();
});
test('map filtering stays within the selected area and does not mutate the canonical 42',()=>{
 const d=reset(),result=demoHostAction('browse',{categories:['private_beach']});assert.equal(result.items.length,3);assert.equal(d.properties.length,42);
 const r=demoHostAction('browse',{bounds:{west:-118.4,east:-118.2,south:34.05,north:34.16}});assert.ok(r.items.length>0&&r.items.length<42);assert.ok(r.items.every(p=>p.approx_lng>=-118.4&&p.approx_lng<=-118.2));stopDemo();
});
test('fictional verification does not claim a production approval or call an approval action',()=>{
 reset();const r=demoFunction('identity-verification',{action:'status'});assert.equal(r.demo,true);assert.equal(r.session.production_approved,false);assert.throws(()=>demoFunction('identity-verification',{action:'approve'}),/not available/);assert.throws(()=>demoFunction('ccx-integrations',{action:'signature_request'}),/not available/);stopDemo();
});
test('every new dashboard card inherits stripe-free styling and mobile search defaults closed',()=>{
 for(const file of ['workspace-refinement.css','workspace-visual-system.css','workspace-public-palette.css']){const p='src/supabase/'+file;if(fs.existsSync(p))assert.doesNotMatch(fs.readFileSync(p,'utf8'),/\.ccx-dashboard-card(?::nth-child\([^)]*\))?::before/);}
 const source=fs.readFileSync('src/supabase/MarketplaceExplore.jsx','utf8');assert.match(source,/searchOpen,setSearchOpen\]=useState\(false\)/);assert.match(source,/aria-expanded=\{searchOpen\}/);assert.match(source,/HostVenueCategoryRail/);assert.match(source,/venueMatchesTypes/);
 const unsubscribe=subscribeDemo(()=>{});assert.equal(unsubscribe(),undefined);
});

test('mock billing is read-only and never opens an actual checkout',()=>{
 reset();const billing=demoFunction('membership-billing',{action:'status'});assert.equal(billing.ready,false);assert.equal(billing.demo,true);
 assert.throws(()=>demoFunction('membership-billing',{action:'create_checkout'}),/not available/i);stopDemo();
});

test('fictional creator profiles carry explicit diverse orientations and square asset dimensions',()=>{
 const d=createMarketingFixtures(),creatorRows=d.profiles.filter(p=>p.role_type==='creator');assert.equal(creatorRows.length,22);
 const kinds=new Set(creatorRows.map(p=>p.sexual_orientation));for(const v of ['straight','gay','lesbian','bisexual'])assert.ok(kinds.has(v));
 const manifest=marketingAssetManifest(d);for(const p of creatorRows){const row=manifest.find(m=>m.entity_id===p.id);assert.equal(row.width,1000);assert.equal(row.height,1000);}
 reset();const g=demoFunction('directory',{role:'creator',orientation:'gay'});assert.ok(g.results.length>0&&g.results.every(p=>p.sexual_orientation==='gay'));stopDemo();
 const card=fs.readFileSync('src/supabase/MemberDiscoveryCard.jsx','utf8');assert.match(card,/data-profile-photo-square="true"/);assert.match(card,/aspect-square/);assert.doesNotMatch(card,/relative h-64/);
});

test('CCX-only product photography and Tommy cover preserve the shared property catalog',()=>{
 const shared=JSON.parse(fs.readFileSync('src/demo/approvedAssets.json','utf8'));
 const ccxOnly=JSON.parse(fs.readFileSync('src/demo/ccxOnlyAssets.json','utf8'));
 const before=createMarketingFixtures(shared),after=createMarketingFixtures({...shared,...ccxOnly});
 assert.deepEqual(after.properties,before.properties);
 assert.equal(after.self.avatar_url,before.self.avatar_url);
 assert.equal(after.self.cover_url,'/demo-assets/people/demo-person-tommy-ryder-cover.webp');
 assert.equal(after.products.length,42);
 assert.equal(new Set(after.products.map(p=>p.image_url)).size,42);
 for(const product of after.products){assert.equal(product.image_url,'/demo-assets/products/'+product.id+'.webp');assert.ok(fs.statSync('public'+product.image_url).size>1000);assert.equal(ccxOnly[product.id].provenance.rights_confirmed,true);assert.equal(product.purchase_url,null);}
 assert.ok(fs.statSync('public'+after.self.cover_url).size>1000);
 startDemo('fixture-authorized-admin',{...shared,...ccxOnly});assert.equal(demoFunction('directory',{action:'my_public_profile'}).item.cover_url,after.self.cover_url);
 assert.ok(demoFunction('shop-directory',{action:'list'}).items.every(item=>item.image_url&&item.demo));stopDemo();
});

import {demoPreferenceKey,readDemoPreference,writeDemoPreference} from '../src/demo/demoPreference.mjs';
test('demo is off by default and explicit opt-in is isolated by administrator and website',()=>{
 const makeStorage=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
 const ccx=makeStorage(),host=makeStorage();
 assert.equal(readDemoPreference(null,ccx),false);assert.equal(readDemoPreference('admin-a',ccx),false);
 assert.equal(writeDemoPreference('admin-a',false,ccx),true);assert.equal(ccx.getItem(demoPreferenceKey('admin-a')),null);
 assert.equal(readDemoPreference('admin-a',ccx),false);assert.equal(readDemoPreference('admin-b',ccx),false);assert.equal(readDemoPreference('admin-a',host),false);
 assert.equal(writeDemoPreference('admin-a',true,ccx),true);assert.equal(readDemoPreference('admin-a',ccx),true);
 const blocked={getItem(){throw Error('blocked');},setItem(){throw Error('blocked');},removeItem(){throw Error('blocked');}};
 assert.equal(writeDemoPreference('blocked-storage-admin',false,blocked),false);assert.equal(readDemoPreference('blocked-storage-admin',blocked),false);
});
test('all mock peer conversations have independent, matching messages and inbox previews',()=>{
 const data=createMarketingFixtures();assert.equal(data.conversations.length,12);assert.equal(data.messages.length,60);
 assert.equal(new Set(data.messages.map(m=>m.body)).size,60);assert.equal(new Set(data.conversations.map(c=>c.last_message_preview)).size,12);
 for(const c of data.conversations){const ms=data.messages.filter(m=>m.conversation_id===c.id);assert.equal(ms.length,5);assert.equal(ms.at(-1).body,c.last_message_preview);assert.equal(ms.at(-1).created_at,c.last_message_at);assert.ok(ms.every((m,i)=>m.sender_id===(i%2?data.self.id:c.peer_user_id)));}
});

test('the mock six-panel examples contain six distinct fictional checks, never a live medical clearance',()=>{
 const data=reset(),result=demoFunction('ccx-integrations',{action:'pass_my_clearance'});assert.equal(result.demo,true);assert.equal(result.status,'current');assert.equal(result.tested_at,data.testing[0].tested_at);assert.equal(result.sample_panel.length,6);assert.equal(new Set(result.sample_panel.map(p=>p.name)).size,6);assert.ok(result.sample_panel.every(p=>p.result==='passed'));stopDemo();
});

import {photoSwipeOffset,photoSwipeIndex} from '../src/supabase/photoSwipe.mjs';
test('photo gallery edge resistance and horizontal swipe preserve boundary and vertical scrolling',()=>{
 assert.equal(photoSwipeOffset(200,0,3),24);assert.equal(photoSwipeOffset(-200,2,3),-24);
 assert.equal(photoSwipeOffset(-200,0,3),-64);assert.equal(photoSwipeOffset(200,2,3),64);
 assert.equal(photoSwipeIndex(120,3,0,3),0);assert.equal(photoSwipeIndex(-120,3,2,3),2);
 assert.equal(photoSwipeIndex(-75,10,0,3),1);assert.equal(photoSwipeIndex(75,10,2,3),1);
 assert.equal(photoSwipeIndex(-75,100,0,3),0);assert.equal(photoSwipeIndex(-20,0,0,3),0);
 assert.equal(photoSwipeIndex(NaN,0,1,3),1);assert.equal(photoSwipeIndex(100,0,0,0),0);
});
