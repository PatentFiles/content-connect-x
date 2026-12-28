import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {inside,separate,safeRelative,fileManifest,validateManifest,verifyFiles,configuration,initialize,backup,drill,SCOPE} from '../ops/recovery-runner.mjs';
test('recovery paths reject overlap and traversal',()=>{
 assert.equal(inside('/a','/a/b'),true);assert.equal(inside('/a','/ab'),false);
 assert.throws(()=>separate('/a','/a/b'));assert.throws(()=>separate('/a/b','/a'));
 for(const value of ['../x','/x','x/../y','x\\y','a:b','a//b',''])assert.throws(()=>safeRelative(value));
 assert.equal(safeRelative('objects/object-1'),'objects/object-1');
});
test('file integrity rejects corruption, missing and additional bytes',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'connectx-integrity-'));
 try{
  await fs.writeFile(path.join(root,'a.txt'),'original');
  const manifest={schema:1,platform:'ccx',classification:'synthetic-test',files:await fileManifest(root)};
  assert.equal((await verifyFiles(root,manifest)).files,1);
  await fs.writeFile(path.join(root,'a.txt'),'tampered');await assert.rejects(verifyFiles(root,manifest),/mismatch/);
  await fs.writeFile(path.join(root,'a.txt'),'original');await fs.writeFile(path.join(root,'extra.txt'),'x');await assert.rejects(verifyFiles(root,manifest),/mismatch/);
  await fs.unlink(path.join(root,'extra.txt'));await fs.unlink(path.join(root,'a.txt'));await assert.rejects(verifyFiles(root,manifest),/Empty/);
  assert.throws(()=>validateManifest({...manifest,files:[...manifest.files,...manifest.files]}));
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
test('missing recovery credentials fail closed',async()=>{await assert.rejects(configuration({}),/Set platform/);});
test('real restic encryption and isolated restore', {skip:!process.env.CONNECTX_TEST_RESTIC_BINARY},async()=>{
 const platform=JSON.parse(await fs.readFile(new URL('../package.json',import.meta.url),'utf8')).name==='host-connect-x'?'hcx':'ccx';
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'connectx-restic-test-'));
 try{
  const source=path.join(root,'export'),password=path.join(root,'password');await fs.mkdir(source);
  await fs.writeFile(password,'isolated-fixture-password-'+crypto.randomUUID(),{mode:0o600});
  await fs.writeFile(path.join(source,SCOPE),JSON.stringify({schema:1,platform,classification:'synthetic-test'}));
  await fs.writeFile(path.join(source,'private-fixture.txt'),'synthetic recovery fixture; no customer data');
  const config=await configuration({...process.env,CONNECTX_RECOVERY_PLATFORM:platform,RESTIC_REPOSITORY:path.join(root,'repository'),RESTIC_PASSWORD_FILE:password,CONNECTX_RESTIC_BINARY:process.env.CONNECTX_TEST_RESTIC_BINARY});
  await assert.rejects(initialize(config,''),/approval/);await initialize(config,'CREATE_NEW_ENCRYPTED_REPOSITORY');
  const receipt=await backup(config,source);assert.match(receipt.snapshot,/^[a-f0-9]{64}$/);
  await assert.rejects(drill(config,receipt.snapshot,source),/exists/);
  const report=await drill(config,receipt.snapshot,path.join(root,'isolated-restore'));
  assert.equal(report.status,'file_restore_verified');assert.equal(report.production_recovery_verified,false);assert.equal(report.classification,'synthetic-test');assert.equal(report.files,2);
  const wrong={...config,platform:platform==='ccx'?'hcx':'ccx'};await assert.rejects(drill(wrong,receipt.snapshot,path.join(root,'wrong-brand')),/another platform/);
  await fs.writeFile(password,'wrong-password-'+crypto.randomUUID());await assert.rejects(backup(config,source),/command failed/);
  const artifact=new URL('../artifacts/assurance/',import.meta.url);await fs.mkdir(artifact,{recursive:true});await fs.writeFile(new URL('encrypted-file-restore.json',artifact),JSON.stringify({...report,wrong_key_rejected:true,wrong_platform_rejected:true,existing_target_rejected:true},null,2));
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
