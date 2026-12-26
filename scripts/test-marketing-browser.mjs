/** Offline, test-only rendering of the REAL pages with the production demo adapter.
 * This fixture is never imported by the application or shipped in dist. No login
 * bypass is installed. A spy rejects any attempted live data-service invocation.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createServer} from 'vite';
const host=JSON.parse(fs.readFileSync('package.json','utf8')).name.includes('host-connect');
const chrome=[process.env.CHROME_BIN,'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium','/usr/bin/google-chrome'].filter(Boolean).find(fs.existsSync);
if(!chrome)throw Error('Set CHROME_BIN to a Chromium-family browser.');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'connectx-demo-audit-'));
const output=process.env.DEMO_AUDIT_OUT||path.join(temp,'screenshots');fs.mkdirSync(output,{recursive:true});
const html=path.resolve('marketing-audit-ci.html'),jsx=path.resolve('marketing-audit-ci.jsx');
if(fs.existsSync(html)||fs.existsSync(jsx))throw Error('Temporary audit fixture collision.');
fs.writeFileSync(html,'<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="/marketing-audit-ci.jsx"></script></body></html>');
const common=`import React,{useState} from 'react';import {createRoot} from 'react-dom/client';import './src/index.css';import './src/supabase/brand-theme.css';import './src/supabase/onlyhost-theme.css';import './src/supabase/host-workspace.css';import './src/supabase/public-landing.css';import './src/supabase/professional-theme.css';import './src/supabase/public-brand-theme.css';import './src/supabase/workspace-refinement.css';import './src/supabase/workspace-nav.css';import './src/supabase/workspace-visual-system.css';import './src/supabase/marketing-layout.css';import './src/supabase/interaction-polish.css';import AdminMockToggle from './src/supabase/AdminMockToggle';import {startDemo,demoSnapshot} from './src/demo/demoRuntime.mjs';import assets from './src/demo/approvedAssets.json';${host?'':"import ccxOnlyAssets from './src/demo/ccxOnlyAssets.json';"}import {MODULE_FEATURES} from './src/supabase/featureModules.mjs';const data=startDemo('audit-admin-only',${host?'assets':'{...assets,...ccxOnlyAssets}'});const user={id:data.self.id,email:'tommy@example.invalid',user_metadata:{display_name:data.self.display_name}};const flags={...Object.fromEntries(Object.values(MODULE_FEATURES).map(k=>[k,true])),__ccxLoaded:true,__ccxAccess:Object.fromEntries(Object.values(MODULE_FEATURES).map(k=>[k,{eligible:true,reason:'ready'}])),__ccxAccount:{approved:true,onboarded:true,role:'creator',paid:true}};class Boundary extends React.Component{constructor(p){super(p);this.state={error:null};}static getDerivedStateFromError(error){return {error};}componentDidCatch(e){window.__renderErrors.push(String(e.stack||e));}render(){return this.state.error?<p role="alert">Render failure: {this.state.error.message}</p>:this.props.children;}}window.__renderErrors=[];`;
const ccx=`import './src/supabase/workspace-public-palette.css';import OriginalShell from './src/supabase/OriginalShell';import OriginalRoleDashboard from './src/supabase/OriginalRoleDashboard';import HostCrossMarketplace from './src/supabase/HostCrossMarketplace';import CreatorDiscovery from './src/supabase/CreatorDiscovery';import MemberWorkspace from './src/supabase/MemberWorkspace';import ConnectGroups from './src/supabase/ConnectGroups';import RepresentationAgreements from './src/supabase/RepresentationAgreements';import PassClearanceHub from './src/supabase/PassClearanceHub';import IdentityVerification from './src/supabase/IdentityVerification';import MemberPublicProfile from './src/supabase/MemberPublicProfile';import CreatorProfileEditor from './src/supabase/CreatorProfileEditorBase';import AnnualRecap from './src/supabase/AnnualRecap';import NotificationCenter from './src/supabase/NotificationCenter';import AffiliateShop from './src/supabase/AffiliateShop';document.documentElement.dataset.ccxAppearance='workspace';function App(){const [screen,setScreen]=useState(new URLSearchParams(location.search).get('screen')||'properties');const go=(next,context)=>{history.replaceState({memberContext:context||{}},'',location.pathname+'?screen='+next);setScreen(next);};window.__navigate=go;let page;switch(screen){case 'dashboard':page=<OriginalRoleDashboard profile={data.self} paid onNavigate={go}/>;break;case 'properties':case 'hosting':page=<div className="host-connect-theme ccx-property-workspace"><HostCrossMarketplace user={user} paid/></div>;break;case 'directory':case 'favorites':page=<CreatorDiscovery user={user} approved paid mode={screen==='favorites'?'favorites':'discovery'} onNavigate={go}/>;break;case 'connections':case 'messages':case 'collaborations':case 'contracts':page=<MemberWorkspace key={screen} user={user} paid flags={flags} initialSection={screen} onNavigate={go}/>;break;case 'groups':page=<ConnectGroups userId={user.id} paid onNavigate={go}/>;break;case 'representations':page=<RepresentationAgreements role="creator"/>;break;case 'testing':page=<PassClearanceHub/>;break;case 'verification':page=<IdentityVerification/>;break;case 'public-profile':page=<MemberPublicProfile viewerId={user.id} paid onNavigate={go}/>;break;case 'profile':page=<CreatorProfileEditor user={user} profile={data.self} approved paid onSaved={async()=>{}} onNavigate={go}/>;break;case 'annual-recap':page=<AnnualRecap userId={user.id} onNavigate={go}/>;break;case 'notifications':page=<NotificationCenter user={user} onNavigate={go}/>;break;case 'shop':page=<AffiliateShop/>;break;case 'shop-live':page=<AffiliateShop isAdmin/>;break;case 'mobile-preview':page=<section><h2>Administrator recording controls</h2><p>Open the same application in a properly sized mobile window. This is an isolated UI regression fixture.</p><AdminMockToggle enabled onToggle={()=>{}}/></section>;break;default:page=<p>Unknown audit screen {screen}</p>;}return <OriginalShell user={user} profile={data.self} approved isPremiumMember featureFlags={flags} isAdmin={false} tab={screen} onNavigate={go} onSignOut={()=>{}}><Boundary key={screen}>{page}</Boundary></OriginalShell>;}createRoot(document.getElementById('root')).render(<App/>);`;
const hcx=`document.documentElement.dataset.ccxAppearance='workspace';import HostVenueWorkspace from './src/supabase/HostVenueWorkspace';function App(){const [screen,setScreen]=useState(new URLSearchParams(location.search).get('screen')||'explore');window.__navigate=setScreen;return <div className="oh-app host-connect-theme min-h-screen" style={{padding:24}}><header className="mb-6 rounded-2xl bg-white p-5"><h1 className="text-xl font-bold">Host Connect X · Fictional demonstration</h1></header><main className="mx-auto w-full max-w-[1800px]"><Boundary key={screen}><HostVenueWorkspace key={screen} user={user} account={{registered:true,account_type:'both'}} initialSection={screen}/></Boundary></main></div>;}createRoot(document.getElementById('root')).render(<App/>);`;
fs.writeFileSync(jsx,common+(host?hcx:ccx));
const stub=`import {withDemoData} from '/src/demo/demoRuntime.mjs';window.__liveCalls=[];window.__demoErrors=[];const deny=(...a)=>{window.__liveCalls.push(a);throw Error('Audit rejected a live service call');};export const liveSupabase={functions:{invoke:deny},from:deny,rpc:async(name)=>{if(name==='ccx_member_feature_flags')return {data:{flags:{},access:{},account:{}},error:null};return deny(name);},auth:{getSession:async()=>({data:{session:{user:{id:'audit-admin-only'},access_token:'not-a-token'}}})},storage:{from:deny},channel:deny,removeChannel:deny};const client=withDemoData(liveSupabase);export const supabase=new Proxy(client,{get(t,k){if(k==='functions')return {invoke:async(n,o)=>{if(n==='shop-directory'&&o?.body?.action==='list'&&new URLSearchParams(location.search).get('screen')==='shop-live')return {data:{items:[{slug:'partner-one',name:'Specialty furniture partner',description:'Professional studio equipment and carefully selected products with clear retailer terms.',categories:['bdsm-furniture','positioning'],shipping_by_partner:true,partner_status:'prospect',purchase_url:'https://example.invalid/shop',application_url:'https://example.invalid/affiliate',tracked:false},{slug:'partner-two',name:'Personal care and accessories',description:'Browse this verified retailer for product availability and shipping information.',categories:['care','couples'],shipping_by_partner:true,partner_status:'approved',purchase_url:'https://example.invalid/store',tracked:true}]},error:null};const r=await t.functions.invoke(n,o);if(r.error)window.__demoErrors.push(n+':'+o?.body?.action+':'+r.error.message);return r;}};if(k==='rpc')return async(n,a)=>{const r=await t.rpc(n,a);if(r.error)window.__demoErrors.push('rpc:'+n+':'+r.error.message);return r;};return t[k];}});export const requireSupabase=()=>supabase;export const supabaseConfiguration={ready:true,error:null};`;
let server,browser,socket;const results=[],exceptions=[];const pause=ms=>new Promise(r=>setTimeout(r,ms));
try{
 server=await createServer({server:{host:'127.0.0.1',port:4196,strictPort:true},plugins:[{name:'test-only-service-spy',enforce:'pre',resolveId(source){if(/(?:^|\/)api\/supabaseClient(?:\.js)?$/.test(source)||source==='@/api/supabaseClient')return '\0audit-client';},load(id){if(id==='\0audit-client')return stub;}}]});await server.listen();
 browser=spawn(chrome,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--remote-debugging-port=0','--user-data-dir='+path.join(temp,'browser'),'about:blank'],{stdio:['ignore','ignore','pipe']});
 const endpoint=await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Browser startup timeout')),30000);let logs='';browser.stderr.on('data',chunk=>{logs+=chunk;const m=logs.match(/DevTools listening on (ws:\/\/\S+)/);if(m){clearTimeout(t);resolve(m[1]);}});browser.once('error',reject);});
 socket=new WebSocket(endpoint);await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});let serial=0;const pending=new Map();
 socket.addEventListener('message',event=>{const v=JSON.parse(event.data);if(v.method==='Runtime.exceptionThrown')exceptions.push(v.params.exceptionDetails);const p=pending.get(v.id);if(p){pending.delete(v.id);clearTimeout(p.timer);v.error?p.reject(Error(JSON.stringify(v.error))):p.resolve(v.result);}});
 const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++serial,timer=setTimeout(()=>{pending.delete(id);reject(Error(method+' timeout'));},30000);pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});
 const {targetId}=await send('Target.createTarget',{url:'about:blank'}),{sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});const page=(m,p={})=>send(m,p,sessionId);
 const evaluate=async(fn,...args)=>{const x=await page('Runtime.evaluate',{expression:'('+fn.toString()+')(...'+JSON.stringify(args)+')',awaitPromise:true,returnByValue:true});if(x.exceptionDetails)throw Error(JSON.stringify(x.exceptionDetails));return x.result?.value;};
 await page('Page.enable');await page('Runtime.enable');
 const defaultScreens=host?['explore','dashboard','guest-home','listings','bookings','requests','cleaning','staff','schedules','equipment','agreements']:['dashboard','properties','directory','favorites','connections','groups','messages','collaborations','contracts','representations','testing','verification','public-profile','profile','annual-recap','notifications','shop'];
 const screens=process.env.DEMO_AUDIT_SCREENS?process.env.DEMO_AUDIT_SCREENS.split(','):defaultScreens;
 const widths=process.env.DEMO_AUDIT_WIDTHS?process.env.DEMO_AUDIT_WIDTHS.split(',').map(Number):[1440,390];
 for(const width of widths){
  await page('Emulation.setDeviceMetricsOverride',{width,height:960,deviceScaleFactor:1,mobile:width<600});
  for(const screen of screens){
   await page('Page.navigate',{url:'http://127.0.0.1:4196/marketing-audit-ci.html?screen='+screen});
   for(let i=0;i<80;i++){if(await evaluate(()=>Boolean(window.__navigate&&document.getElementById('root')?.innerText.length>100)))break;await pause(125);}
   if(!await evaluate(()=>Boolean(window.__navigate&&document.getElementById('root')?.innerText.length>100)))throw Error('Page failed to mount: '+screen+' at '+width+'px. Check the preceding Vite/React errors.');
   await pause(700);
   if(screen==='mobile-preview'){
    const visible=await evaluate(()=>Boolean(document.querySelector('[data-mobile-preview]')?.getClientRects().length));
    if(visible!==(width>=768))throw Error('Mobile recording control visibility is incorrect at '+width);
    if(visible){
     const open=await evaluate(()=>{let captured=null;const original=window.open;window.open=(url,target,options)=>{captured={url,target,options};return {opener:window,focus(){}};};try{document.querySelector('[data-mobile-preview]').click();return captured;}finally{window.open=original;}});
     if(!open||!open.options.includes('width=390')||!open.options.includes('popup=yes')||new URL(open.url).origin!=='http://127.0.0.1:4196'||new URL(open.url).pathname!=='/Dashboard')throw Error('Mobile recording window does not request a genuine 390px same-origin viewport: '+JSON.stringify(open));
    }
   }
   if(screen==='shop-live'){
    const shop=await evaluate(()=>{const rail=document.querySelector('.cx-shop-category-rail');const cards=[...document.querySelectorAll('.cx-shop-grid > article')];const chips=rail?[...rail.querySelectorAll('button')]:[];const boxes=chips.map(el=>{const style=getComputedStyle(el),box=el.getBoundingClientRect();return {nowrap:style.whiteSpace==='nowrap',width:box.width,scroll:el.scrollWidth,client:el.clientWidth,writing:style.writingMode};});return {chips:boxes,cardCount:cards.length,adminFields:document.querySelectorAll('.cx-shop-grid input[type="url"]').length,overflow:document.documentElement.scrollWidth>innerWidth+2};});
    if(shop.chips.length<12||shop.chips.some(c=>!c.nowrap||c.scroll>c.client+2||c.writing!=='horizontal-tb')||shop.cardCount!==2||shop.adminFields!==2||shop.overflow)throw Error('Live shop narrow layout failed: '+JSON.stringify(shop));
   }
   if(screen==='messages'){
    await evaluate(()=>document.querySelector('.ccx-thread')?.click());await pause(250);
    await evaluate(()=>{const field=document.querySelector('.ccx-messenger input[type="file"]');if(!field)throw Error('Missing media picker');const bytes=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j5WQAAAAASUVORK5CYII='),c=>c.charCodeAt(0));const dt=new DataTransfer();dt.items.add(new File([bytes],'audit-photo.png',{type:'image/png'}));field.files=dt.files;field.dispatchEvent(new Event('change',{bubbles:true}));});
    await pause(100);await evaluate(()=>document.querySelector('.ccx-messenger-composer button[type="submit"]')?.click());await pause(250);
    if(!await evaluate(()=>Boolean(document.querySelector('.ccx-messenger-messages img[src^="blob:"]'))))throw Error('Local demo attachment did not reach the conversation');
   }
   if(screen==='groups')await evaluate(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Los Angeles LGBTQ Creators'));b?.click();});
   await pause(200);
   if(screen==='collaborations')await evaluate(()=>[...document.querySelectorAll('[data-collaboration-hub] button')].find(b=>b.textContent.includes('View complete record'))?.click());
   if(screen==='shop')await evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='View details')?.click());
   if(screen==='directory'&&!host){
    const disclosure=await evaluate(()=>{const button=document.querySelector('[aria-controls="ccx-discovery-filter-fields"]');const region=document.getElementById('ccx-discovery-filter-fields');return {initial:button?.getAttribute('aria-expanded'),hidden:region&&getComputedStyle(region.firstElementChild).visibility};});
    if(disclosure.initial!=='false'||disclosure.hidden!=='hidden')throw Error('Discovery starts collapsed: '+JSON.stringify(disclosure));
    await evaluate(()=>document.querySelector('[aria-controls="ccx-discovery-filter-fields"]').click());await pause(300);
    const expanded=await evaluate(()=>{const region=document.getElementById('ccx-discovery-filter-fields');const icon=document.querySelector('[aria-controls="ccx-discovery-filter-fields"] .cx-icon-swap');return {open:region?.dataset.expanded,visible:region&&getComputedStyle(region.firstElementChild).visibility,advanced:region?.querySelector('details')?.open,icon:icon?.dataset.active};});
    if(expanded.open!=='true'||expanded.visible!=='visible'||expanded.advanced!==false||expanded.icon!=='true')throw Error('Progressive discovery disclosure failed: '+JSON.stringify(expanded));
    await evaluate(()=>document.querySelector('[aria-controls="ccx-discovery-filter-fields"]').click());await pause(250);
   }
   if(screen==='properties'||screen==='explore'){
    const motion=await evaluate(()=>{const trigger=document.querySelector('[aria-controls="ccx-venue-category-options"]');if(!trigger)return null;trigger.click();return true;});
    if(!motion)throw Error('Missing property category disclosure');
    await pause(300);
    const opened=await evaluate(()=>{const region=document.getElementById('ccx-venue-category-options');const icon=document.querySelector('[aria-controls="ccx-venue-category-options"] .cx-icon-swap');return {reveal:region?.classList.contains('cx-reveal'),icon:icon?.dataset.active};});
    if(!opened.reveal||opened.icon!=='true')throw Error('Property dropdown transition failed: '+JSON.stringify(opened));
    await evaluate(()=>document.querySelector('[aria-controls="ccx-venue-category-options"]').click());
    await page('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    const reduced=await evaluate(()=>{const icon=document.querySelector('.cx-icon-swap > span');return icon?getComputedStyle(icon).transitionDuration:null;});
    if(!reduced||reduced.split(',').some(v=>parseFloat(v)>0.001))throw Error('Reduced motion icon transition failed: '+reduced);
    await page('Emulation.setEmulatedMedia',{features:[]});
    const focusTest=await evaluate(()=>{
     const button=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Filters'&&b.getClientRects().length);
     if(!button)return false;button.focus();button.click();return true;
    });
    if(!focusTest)throw Error('Missing filter modal trigger');
    await pause(300);
    const focusInside=await evaluate(()=>document.querySelector('[aria-label="Filter production venues"]')?.contains(document.activeElement));
    if(!focusInside)throw Error('Filter modal did not stage keyboard focus');
    await evaluate(()=>document.querySelector('[aria-label="Close filters"]')?.click());await pause(250);
    const focusRestored=await evaluate(()=>document.activeElement?.textContent.trim()==='Filters');
    if(!focusRestored)throw Error('Filter modal did not restore keyboard focus');
   }
   if(screen==='properties'||screen==='explore')await evaluate(()=>document.querySelector('[aria-label="Venue search results"] button')?.click());
   await pause(400);
   const record=await evaluate(()=>({title:document.querySelector('main h1,main h2,h1,h2')?.textContent,alerts:[...document.querySelectorAll('[role="alert"]')].filter(e=>e.getClientRects().length).map(e=>e.textContent),runtime:window.__renderErrors||[],loadingGate:document.body.innerText.includes('Checking access'),services:window.__demoErrors||[],live:window.__liveCalls||[],overflow:document.documentElement.scrollWidth>innerWidth+2,brokenImages:[...document.images].filter(i=>i.complete&&i.naturalWidth===0).map(i=>i.getAttribute('src')),text:document.getElementById('root')?.innerText.slice(-400),threads:document.querySelectorAll('.ccx-thread').length,detailDialog:Boolean(document.querySelector('dialog[open]')),searchExpanded:document.querySelector('.venue-search-summary')?.getAttribute('aria-expanded')}));
   if(screen==='messages'&&record.threads<10)throw Error('Expected populated messenger threads');
   if(screen==='shop'&&!record.detailDialog)throw Error('Product details did not open');
   if(!host&&screen==='shop'){
    const images=await evaluate(()=>[...document.querySelectorAll('[data-affiliate-shop] article img')].map(i=>i.getAttribute('src')));
    if(images.length!==42||new Set(images).size!==42||images.some(i=>!i.startsWith('/demo-assets/products/')))throw Error('Expected 42 unique mock product images');
   }
   if(!host&&screen==='dashboard'&&await evaluate(()=>!!document.querySelector('[data-dashboard-people-grid]')))throw Error('Featured profiles still occupy the dashboard feed');
   if(!host&&screen==='connections'){
    const friends=await evaluate(()=>({count:document.querySelectorAll('[data-friend-card]').length,photos:document.querySelectorAll('[data-friend-card] img').length,picker:!!document.querySelector('input[placeholder="Name or stage name"]'),columns:getComputedStyle(document.querySelector('[data-friends-grid]')).gridTemplateColumns.split(' ').length}));
    if(friends.count!==15||friends.photos!==15||friends.picker||friends.columns<2)throw Error('Friends grid failed: '+JSON.stringify(friends));
   }
   if(!host&&screen==='verification'){
    const card=await evaluate(()=>({main:document.querySelector('[data-mock-success="identity"]')?.textContent,provenance:document.querySelector('[data-mock-success="identity"]')?.getAttribute('aria-label'),checks:document.querySelectorAll('[data-mock-success="identity"] li').length,center:document.querySelector('[data-mock-success="identity"]')&&getComputedStyle(document.querySelector('[data-mock-success="identity"]')).textAlign,blocked:document.body.innerText.includes('Identity verification is not available yet')}));
    if(!card.main?.includes('Identity and age verified')||card.main.includes('Mock data')||!card.provenance?.includes('mock data')||card.checks!==2||card.center!=='center'||card.blocked)throw Error('Mock identity status card failed: '+JSON.stringify(card));
   }
   if(!host&&screen==='testing'){
    const status=await evaluate(()=>({center:getComputedStyle(document.querySelector('[data-testing-centered]')).textAlign,current:[...document.querySelectorAll('[data-testing-status="current"]')].some(e=>e.className.includes('bg-emerald-50')),expired:[...document.querySelectorAll('[data-testing-status="expired"]')].some(e=>e.className.includes('bg-red-50'))}));
    if(status.center!=='center'||!status.current||!status.expired)throw Error('Testing status layout failed: '+JSON.stringify(status));
    const card=await evaluate(()=>({text:document.querySelector('[data-mock-success="testing"]')?.textContent,provenance:document.querySelector('[data-mock-success="testing"]')?.getAttribute('aria-description'),checks:[...document.querySelectorAll('[data-mock-success="testing"] li')].map(x=>x.dataset.mockPassedCheck),time:document.querySelector('[data-mock-success="testing"] time')?.dateTime}));
    if(!card.text?.includes('Testing passed')||card.text.includes('Fictional demonstration only')||!card.provenance?.includes('not a real medical test')||new Set(card.checks).size!==6||!card.time)throw Error('Mock six-panel status card failed: '+JSON.stringify(card));
   }
   if(!host&&screen==='public-profile'&&!await evaluate(()=>!!document.querySelector('[data-member-public-profile] img[src="/demo-assets/people/demo-person-tommy-ryder-cover.webp"]')))throw Error('Mock profile banner missing');
   results.push({screen,width,...record});
   if(['properties','explore','messages','dashboard','shop','public-profile','annual-recap','connections','testing','verification'].includes(screen)){const shot=await page('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync(path.join(output,screen+'-'+width+'.png'),Buffer.from(shot.data,'base64'));}
   console.log(JSON.stringify({screen,width,alerts:record.alerts,runtime:record.runtime,services:record.services,live:record.live,overflow:record.overflow,brokenImages:record.brokenImages.length,searchExpanded:record.searchExpanded}));
  }
 }
 const report={app:host?'HCX':'CCX',results,exceptions,screenshots:output};fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2));
 const bad=results.some(r=>r.loadingGate||r.alerts.length||r.runtime.length||r.services.length||r.live.length||r.overflow||r.brokenImages.length)||exceptions.length;
 console.log('REPORT='+path.join(output,'report.json'));if(bad)process.exitCode=1;
}finally{
 socket?.close();browser?.kill();await server?.close();fs.rmSync(html,{force:true});fs.rmSync(jsx,{force:true});
 // Browser profiles are temporary; keep screenshots/report for human inspection.
 try{fs.rmSync(path.join(temp,'browser'),{recursive:true,force:true,maxRetries:8,retryDelay:200});}catch{}
}
