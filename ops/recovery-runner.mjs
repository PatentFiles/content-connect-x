/** Encrypted, versioned file-backup and isolated file-restore runner.
 * Restic provides authenticated encryption; this code does not invent a cipher.
 * Production database replay and application acceptance are separate evidence.
 * Passwords and source data must never enter a public workflow or browser bundle.
 */
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
export const MANIFEST='.connectx-recovery-manifest.json';
export const SCOPE='.connectx-recovery-scope.json';
const platforms=new Set(['ccx','hcx']);
const classes=new Set(['source-code','production-export','synthetic-test']);
const canonical=p=>process.platform==='win32'?path.resolve(p).toLowerCase():path.resolve(p);
export const inside=(parent,child)=>{const r=path.relative(canonical(parent),canonical(child));return r===''||(!r.startsWith('..'+path.sep)&&r!=='..'&&!path.isAbsolute(r));};
export function separate(a,b){if(inside(a,b)||inside(b,a))throw Error('Recovery paths must not overlap');}
export function safeRelative(p){
 if(typeof p!=='string'||!p||p.includes('\\')||p.includes('\0')||p.includes(':')||p.startsWith('/')||p.split('/').some(x=>!x||x==='.'||x==='..'))throw Error('Unsafe manifest path');
 return p;
}
export async function sha256(file){const h=createHash('sha256');for await(const chunk of createReadStream(file))h.update(chunk);return h.digest('hex');}
export async function fileManifest(root){
 root=await fs.realpath(root);const rows=[];
 const walk=async dir=>{
  for(const entry of await fs.readdir(dir,{withFileTypes:true})){
   const absolute=path.join(dir,entry.name),relative=path.relative(root,absolute).split(path.sep).join('/');
   if(relative===MANIFEST)continue;
   safeRelative(relative);
   const stat=await fs.lstat(absolute);
   if(stat.isSymbolicLink())throw Error('Symlinks are prohibited in recovery packages');
   if(stat.isDirectory())await walk(absolute);
   else if(stat.isFile())rows.push({path:relative,bytes:stat.size,sha256:await sha256(absolute)});
   else throw Error('Special files are prohibited in recovery packages');
  }
 };
 await walk(root);
 if(!rows.length)throw Error('Empty recovery packages cannot be verified');
 return rows.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
}
export function validateManifest(value){
 if(value?.schema!==1||!platforms.has(value.platform)||!classes.has(value.classification)||!Array.isArray(value.files)||!value.files.length)throw Error('Invalid recovery manifest');
 const seen=new Set();
 for(const f of value.files){safeRelative(f.path);if(seen.has(f.path)||!Number.isSafeInteger(f.bytes)||f.bytes<0||!/^[a-f0-9]{64}$/.test(f.sha256))throw Error('Invalid recovery object');seen.add(f.path);}
 return value;
}
export async function verifyFiles(root,manifest){
 validateManifest(manifest);const actual=await fileManifest(root);
 const normalize=rows=>JSON.stringify(rows.map(f=>[f.path,f.bytes,f.sha256]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0));
 if(normalize(actual)!==normalize(manifest.files))throw Error('Restored file set, size or digest mismatch');
 return {files:actual.length,bytes:actual.reduce((sum,f)=>sum+f.bytes,0)};
}
async function realFuture(p){
 try{return await fs.realpath(p);}catch(e){if(e.code!=='ENOENT')throw e;const parent=path.dirname(path.resolve(p));if(parent===path.resolve(p))throw e;return path.join(await realFuture(parent),path.basename(p));}
}
export async function configuration(env=process.env){
 const platform=env.CONNECTX_RECOVERY_PLATFORM,repository=env.RESTIC_REPOSITORY,password=env.RESTIC_PASSWORD_FILE;
 if(!platforms.has(platform)||!repository||!password)throw Error('Set platform, RESTIC_REPOSITORY and RESTIC_PASSWORD_FILE');
 if(!path.isAbsolute(password))throw Error('The password file must use an absolute path');
 const keyStat=await fs.lstat(password);
 if(!keyStat.isFile()||keyStat.isSymbolicLink()||keyStat.size<24||keyStat.size>65536)throw Error('Use a protected, separate, high-entropy password file');
 if(process.platform!=='win32'&&(keyStat.mode&0o077))throw Error('Password file permissions must be owner-only');
 // Windows deployments must use a dedicated runner account and NTFS ACLs.
 const remote=repository.startsWith('rclone:');
 if(remote&&!/^rclone:[A-Za-z0-9_-]+:[A-Za-z0-9_./ -]+$/.test(repository))throw Error('Use an approved named rclone remote, without inline credentials');
 if(!remote&&!path.isAbsolute(repository))throw Error('Use an absolute repository directory or a named rclone remote');
 if(!remote)separate(await realFuture(repository),await fs.realpath(password));
 const clean={...env};
 // Do not inherit repository overrides, password commands or arbitrary backend args.
 for(const key of Object.keys(clean))if(key.startsWith('RESTIC_'))delete clean[key];
 Object.assign(clean,{RESTIC_REPOSITORY:repository,RESTIC_PASSWORD_FILE:password,RESTIC_CACHE_DIR:env.CONNECTX_RECOVERY_CACHE_DIR||path.join(path.dirname(password),'restic-cache')});
 return {platform,repository,password,remote,env:clean,binary:env.CONNECTX_RESTIC_BINARY||'restic'};
}
function run(config,args){
 const result=spawnSync(config.binary,args,{env:config.env,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:4*60*60*1000,maxBuffer:64*1024*1024,windowsHide:true});
 if(result.error||result.status!==0)throw Error('Recovery command failed; no success evidence was issued. Check runner configuration and protected diagnostics.');
 return result.stdout;
}
export async function initialize(config,approval){
 if(approval!=='CREATE_NEW_ENCRYPTED_REPOSITORY')throw Error('Explicit new-repository initialization approval required');
 run(config,['init','--repository-version','2','--json']);return {status:'initialized',platform:config.platform};
}
export async function backup(config,source){
 const sourceRoot=await fs.realpath(source);separate(sourceRoot,await fs.realpath(config.password));
 separate(sourceRoot,await realFuture(config.env.RESTIC_CACHE_DIR));
 if(!config.remote)separate(sourceRoot,await realFuture(config.repository));
 const scope=JSON.parse(await fs.readFile(path.join(sourceRoot,SCOPE),'utf8'));
 if(scope.schema!==1||scope.platform!==config.platform||!classes.has(scope.classification))throw Error('A platform-matched recovery scope file is required');
 if(scope.classification==='production-export'&&config.env.CONNECTX_ENCRYPTED_STAGING_CONFIRMED!=='YES')throw Error('Production export requires an approved encrypted staging volume and restricted runner');
 const runId=randomUUID(),manifest={schema:1,platform:config.platform,classification:scope.classification,created_at:new Date().toISOString(),run_id:runId,files:await fileManifest(sourceRoot)};
 validateManifest(manifest);
 await fs.writeFile(path.join(sourceRoot,MANIFEST),JSON.stringify(manifest),{mode:0o600});
 const output=run(config,['backup',sourceRoot,'--json','--host','connectx-recovery','--tag',config.platform,'--tag',scope.classification,'--tag',runId]);
 // Snapshot identity comes from the actual backup process, never from "latest".
 const summary=output.split(/\r?\n/).filter(Boolean).map(line=>JSON.parse(line)).find(item=>item.message_type==='summary');
 if(!/^[a-f0-9]{64}$/.test(summary?.snapshot_id||''))throw Error('Backup did not return a complete snapshot identity');
 await verifyFiles(sourceRoot,manifest); // Refuse a changing staging export.
 return {schema:1,status:'encrypted_snapshot_created',platform:config.platform,classification:scope.classification,snapshot:summary.snapshot_id,files:manifest.files.length,created_at:new Date().toISOString(),run_id:runId,production_recovery_verified:false};
}
export async function drill(config,snapshot,target){
 if(!/^[a-f0-9]{64}$/.test(snapshot||''))throw Error('A complete, explicit snapshot ID is required');
 if(!path.isAbsolute(target))throw Error('Restore requires an absolute isolated target path');
 const targetRoot=await realFuture(target);separate(targetRoot,await fs.realpath(config.password));
 separate(targetRoot,await realFuture(config.env.RESTIC_CACHE_DIR));
 if(!config.remote)separate(targetRoot,await realFuture(config.repository));
 // Never overwrite an existing directory, even if it appears empty.
 try{await fs.lstat(targetRoot);throw Error('Restore target already exists');}catch(e){if(e.code!=='ENOENT')throw e;}
 const selected=JSON.parse(run(config,['snapshots',snapshot,'--json']));
 if(selected.length!==1||selected[0].id!==snapshot||!selected[0].tags?.includes(config.platform))throw Error('Snapshot belongs to another platform or could not be identified');
 for(const origin of selected[0].paths||[])if(path.isAbsolute(origin))separate(targetRoot,await realFuture(origin));
 const start=Date.now();run(config,['check','--read-data']);
 await fs.mkdir(targetRoot,{recursive:false,mode:0o700});
 // Restore the selected export subtree, not its operating-system ancestors.
 const origins=selected[0].paths||[];
 if(origins.length!==1)throw Error('Only a single staged export is supported');
 const sourcePath=origins[0].replaceAll('\\','/');
 const subtree=/^[A-Za-z]:\//.test(sourcePath)?'/'+sourcePath[0]+sourcePath.slice(2):sourcePath;
 if(!subtree.startsWith('/')||subtree.includes('..'))throw Error('Unsupported snapshot source path');
 run(config,['restore',snapshot+':'+subtree,'--target',targetRoot,'--verify']);
 const manifests=[];
 const locate=async folder=>{for(const e of await fs.readdir(folder,{withFileTypes:true})){const f=path.join(folder,e.name);if(e.isSymbolicLink())throw Error('Restored symbolic link rejected');if(e.isDirectory())await locate(f);else if(e.name===MANIFEST)manifests.push(f);}};
 await locate(targetRoot);
 if(manifests.length!==1)throw Error('Restore must contain exactly one recovery manifest');
 const manifest=validateManifest(JSON.parse(await fs.readFile(manifests[0],'utf8')));
 if(manifest.platform!==config.platform)throw Error('Restored manifest platform mismatch');
 const totals=await verifyFiles(path.dirname(manifests[0]),manifest);
 return {schema:1,status:'file_restore_verified',platform:config.platform,classification:manifest.classification,snapshot,...totals,finished_at:new Date().toISOString(),duration_seconds:Math.ceil((Date.now()-start)/1000),checks:{repository_ciphertext_read:true,file_hashes_match:true,complete_file_set:true},production_recovery_verified:false,database_replay:'not_executed',application_acceptance:'not_executed'};
}
export async function main(args=process.argv.slice(2),env=process.env){
 const [action,first,second]=args,config=await configuration(env);
 if(action==='init')return initialize(config,env.CONNECTX_RECOVERY_INITIALIZE);
 if(action==='backup'&&first)return backup(config,first);
 if(action==='drill'&&first&&second)return drill(config,first,second);
 if(action==='check'){run(config,['check','--read-data']);return {status:'repository_integrity_checked',platform:config.platform,production_recovery_verified:false};}
 throw Error('Use init, backup <staged-export-directory>, check, or drill <full-snapshot-id> <new-isolated-directory>');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 main().then(result=>console.log(JSON.stringify(result,null,2))).catch(e=>{console.error(e.message);process.exitCode=1;});
}
