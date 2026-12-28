import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {installedMode,installInstructions,initializeInstallPrompt,canPromptInstall,requestAppInstall} from '../src/supabase/installAppPolicy.mjs';
import {readDemoPreference,writeDemoPreference,demoPreferenceKey} from '../src/demo/demoPreference.mjs';
test('recognizes installed web apps on Apple and standards-based browsers',()=>{
 assert.equal(installedMode({matchMedia:()=>({matches:true})},{}),true);
 assert.equal(installedMode({}, {standalone:true}),true);
 assert.equal(installedMode({},{}),false);
 assert.match(installInstructions({userAgent:'iPhone'}),/Safari/);
 assert.match(installInstructions({userAgent:'Macintosh',maxTouchPoints:5}),/Safari/);
 assert.match(installInstructions({userAgent:'Android'}),/browser menu/);
});
test('installation requires a user action and consumes one browser prompt',async()=>{
 const handlers={};let prompts=0,prevented=0;
 initializeInstallPrompt({addEventListener:(key,handler)=>{handlers[key]=handler;}});
 assert.equal(await requestAppInstall(),'instructions');
 handlers.beforeinstallprompt({preventDefault:()=>prevented++,prompt:async()=>prompts++,userChoice:Promise.resolve({outcome:'accepted'})});
 assert.equal(prevented,1);assert.equal(prompts,0);assert.equal(canPromptInstall(),true);
 assert.equal(await requestAppInstall(),'accepted');assert.equal(prompts,1);
 assert.equal(await requestAppInstall(),'instructions');
});
test('fresh and legacy browser settings never activate mock data',()=>{
 const values=new Map([['connectx.admin-demo.disarmed.v1:owner','false']]);
 const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 assert.equal(readDemoPreference('owner',storage),false);
 writeDemoPreference('owner',true,storage);assert.equal(readDemoPreference('owner',storage),true);
 assert.equal(readDemoPreference('other',storage),false);
 writeDemoPreference('owner',false,storage);assert.equal(readDemoPreference('owner',storage),false);
 assert.equal(values.has(demoPreferenceKey('owner')),false);
 assert.equal(readDemoPreference('new',{getItem:()=>{throw Error('denied');}}),false);
});
test('manifest uses sized PNG icons, stable origin and token-free launch URL',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../public/manifest.json',import.meta.url),'utf8'));
 assert.equal(manifest.id,'/');assert.equal(manifest.start_url,'/?launch=app');
 for(const size of [192,512]){
  const icon=manifest.icons.find(x=>x.sizes===`${size}x${size}`);assert.ok(icon);
  const bytes=readFileSync(new URL('../public'+icon.src,import.meta.url));
  assert.equal(bytes.subarray(1,4).toString(),'PNG');assert.equal(bytes.readUInt32BE(16),size);assert.equal(bytes.readUInt32BE(20),size);
 }
 const head=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(head,/rel="apple-touch-icon" sizes="180x180" href="\/icons\/app-180.png"/);
 assert.match(head,/rel="icon".*\/icons\/app-32.png/);
});
