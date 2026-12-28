/** Engineering receipt bound to the actual source checkout; never a certification. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const git=args=>{const r=spawnSync('git',args,{cwd:root,encoding:'utf8',shell:false});if(r.status!==0)throw Error('Unable to identify source revision');return r.stdout.trim();};
const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
const platform=pkg.name==='host-connect-x'?'hcx':'ccx';
const runId=randomUUID(),started=new Date().toISOString();
const output=path.join(root,'artifacts','assurance',started.replaceAll(':','-')+'-'+runId);
fs.mkdirSync(output,{recursive:true,mode:0o700});
const npm=process.env.npm_execpath||path.join(path.dirname(process.execPath),'node_modules','npm','bin','npm-cli.js');
if(!fs.existsSync(npm))throw Error('Run through npm run evidence:release.');
const steps=['lint','typecheck','test:unit','build'];
const receipt={schema:1,platform,run_id:runId,source_commit:git(['rev-parse','HEAD']),source_dirty:git(['status','--porcelain']).length>0,
 started_at:started,node:process.version,package_lock_sha256:hash(fs.readFileSync(path.join(root,'package-lock.json'))),
 control_catalogue_sha256:hash(fs.readFileSync(path.join(root,'src/supabase/assuranceControls.json'))),
 github_run_id:process.env.GITHUB_RUN_ID||null,scope:'source-quality checks only',production_acceptance:false,soc2_attestation:false,steps:[]};
for(const step of steps){
 const log=path.join(output,step.replaceAll(':','-')+'.log'),fd=fs.openSync(log,'wx',0o600),start=Date.now();
 const result=await new Promise(resolve=>{
  const child=spawn(process.execPath,[npm,'run',step],{cwd:root,env:process.env,stdio:['ignore',fd,fd],shell:false,windowsHide:true});
  let timeout=false;const timer=setTimeout(()=>{timeout=true;child.kill();},15*60*1000);
  child.once('error',()=>{clearTimeout(timer);resolve({exit_code:null,process_error:true,timed_out:false});});
  child.once('close',(code,signal)=>{clearTimeout(timer);resolve({exit_code:code,signal:signal||null,timed_out:timeout});});
 });
 fs.closeSync(fd);receipt.steps.push({name:step,...result,duration_seconds:Number(((Date.now()-start)/1000).toFixed(3)),log:path.basename(log),log_sha256:hash(fs.readFileSync(log))});
 console.log(step+': '+(result.exit_code===0&&!result.timed_out?'PASS':'FAIL'));
}
receipt.finished_at=new Date().toISOString();receipt.result=receipt.steps.every(s=>s.exit_code===0&&!s.timed_out)?'passed':'failed';
fs.writeFileSync(path.join(output,'receipt.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600});
console.log('Engineering evidence: '+path.relative(root,path.join(output,'receipt.json')));
if(receipt.result!=='passed')process.exitCode=1;
