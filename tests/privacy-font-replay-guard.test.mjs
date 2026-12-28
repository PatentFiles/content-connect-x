import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const walk=dir=>readdirSync(dir).flatMap(file=>{
 const path=join(dir,file);
 return statSync(path).isDirectory()?walk(path):[path];
});
test('no third-party font fetch or replay instrumentation in shipped sources',()=>{
 const paths=[...walk(fileURLToPath(new URL('../src/',import.meta.url))),fileURLToPath(new URL('../index.html',import.meta.url))];
 for(const p of paths){
  if(!/\.(?:css|jsx|js|mjs|tsx|ts|html)$/.test(p))continue;
  const source=readFileSync(p,'utf8');
  assert.doesNotMatch(source,/https?:\/\/(?:fonts\.googleapis\.com|fonts\.gstatic\.com|(?:www\.)?hotjar\.com|(?:www\.)?clarity\.ms)/i,p);
  assert.doesNotMatch(source,/(?:import|require)\s*\(?\s*['"][^'"]*(?:rrweb|@fullstory\/browser|@microsoft\/clarity)/i,p);
 }
});
test('consent remains opt-in and advertising is never activated by preferences',()=>{
 const tracking=read('src/supabase/trackingPreferences.mjs');
 assert.match(tracking,/advertising:false/);
 assert.match(tracking,/diagnostics:value\?\.version===TRACKING_VERSION&&value\.diagnostics===true/);
});
test('legal notices and private reports require operator activation before public intake',()=>{
 const docs=read('src/supabase/TrustSite.jsx');
 assert.match(read('src/supabase/LegalDocument.jsx'),/publication\?\.published&&publication\?\.effective/);assert.match(docs,/LegalDocument slug=\{slug\}/);
 assert.match(docs,/Request intake is not open yet/);
});
