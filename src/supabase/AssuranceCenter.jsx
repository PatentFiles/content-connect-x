/** Private administrative evidence workspace. The database enforces MFA,
 * live session checks, role isolation and independent review on every action.
 * Evidence files stay in approved private stores; only hashes/references are saved.
 */
import React,{useCallback,useEffect,useRef,useState} from 'react';
import {ShieldCheck,RefreshCw,Download,ExternalLink} from 'lucide-react';
import {supabase} from '@/api/supabaseClient';
import catalogue from './assuranceControls.json';
const button='ccx-secondary inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm disabled:opacity-50';
const input='mt-1 min-h-11 w-full rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface)] p-3 text-[var(--cc-text-primary)]';
const kinds=['ci','configuration','access_review','restore','policy','incident','vendor','penetration_test','operator'];
export default function AssuranceCenter({platform='ccx'}){
 const [data,setData]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [filter,setFilter]=useState('All'),[controlId,setControlId]=useState(''),[title,setTitle]=useState(''),[locator,setLocator]=useState(''),[digest,setDigest]=useState(''),[kind,setKind]=useState('ci'),[collected,setCollected]=useState('');
 const [reviewId,setReviewId]=useState(''),[decision,setDecision]=useState('accepted'),[note,setNote]=useState('');
 const key=useRef(null),lock=useRef(false);
 const repo=platform==='hcx'?'host-connect-x':'content-connect-x';
 const call=useCallback(async(action,control=null,payload={})=>{
  const {data:result,error:failure}=await supabase.rpc('connectx_assurance_admin',{p_action:action,p_control_id:control,p_payload:payload});
  if(failure)throw Error(failure.code==='42501'?'An active administrator session with two-factor authentication is required.':'The evidence ledger could not complete this action. Confirm its migration is deployed, reload current records, and check the submitted evidence.');
  if(!result)throw Error('The server did not confirm this operation.');
  return result;
 },[]);
 const load=useCallback(async()=>{
  const result=await call('list');
  if(result.platform!==platform||!Array.isArray(result.controls))throw Error('The evidence ledger belongs to a different platform or returned an invalid response.');
  setData(result);return result;
 },[call,platform]);
 const execute=async task=>{
  if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');
  try{await task();}catch(e){setError(e.message||'The action was not confirmed.');}
  finally{lock.current=false;setBusy(false);}
 };
 useEffect(()=>{let active=true;setBusy(true);setData(null);
  call('list').then(result=>{if(!active)return;if(result.platform!==platform||!Array.isArray(result.controls))throw Error('Unexpected evidence ledger response.');setData(result);})
   .catch(()=>{if(active)setError('Live evidence is unavailable. Apply the reviewed assurance migration to this platform and sign in as an active administrator with two-factor authentication. No successful controls are inferred.');})
   .finally(()=>{if(active)setBusy(false);});return()=>{active=false;};
 },[call,platform]);
 const controls=data?.controls||catalogue.controls;
 const selected=controls.find(c=>c.id===controlId);
 const submit=event=>{event.preventDefault();void execute(async()=>{
  const time=new Date(collected);if(!Number.isFinite(time.getTime()))throw Error('Enter when the evidence was collected.');
  const payload={kind,title:title.trim(),locator:locator.trim(),sha256:digest.trim().toLowerCase(),collected_at:time.toISOString()};
  const fingerprint=JSON.stringify([controlId,payload]);if(key.current?.fingerprint!==fingerprint)key.current={fingerprint,id:crypto.randomUUID()};
  await call('submit_evidence',controlId,{...payload,request_id:key.current.id});key.current=null;await load();setNotice('Evidence reference recorded. A different administrator must review the underlying artifact.');setTitle('');setLocator('');setDigest('');
 });};
 const hashFile=event=>{const file=event.target.files?.[0];if(!file)return;void execute(async()=>{
  if(file.size>50*1024*1024)throw Error('Use a locally generated SHA-256 digest for artifacts larger than 50 MB.');
  const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());setDigest(Array.from(new Uint8Array(hash)).map(b=>b.toString(16).padStart(2,'0')).join(''));setNotice('SHA-256 calculated locally. No file was uploaded.');
 });event.target.value='';};
 const download=()=>void execute(async()=>{
  const result=await call('export');if(result.platform!==platform)throw Error('Unexpected platform in export.');
  const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=platform+'-assurance-evidence.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  setNotice('Restricted metadata snapshot exported. Store it privately; the export includes up to 500 evidence references and 100 recent audit events.');
 });
 const review=event=>{event.preventDefault();void execute(async()=>{await call('review_evidence',controlId,{evidence_id:reviewId,decision,note:note.trim()});await load();setReviewId('');setNote('');setNotice('Independent review recorded in the append-only audit trail.');});};
 return <section className="space-y-5" data-assurance-center={platform}>
  <header className="space-y-2"><h2 className="flex items-center justify-center gap-2 text-2xl font-semibold"><ShieldCheck size={24}/>Audit readiness &amp; evidence</h2><p className="mx-auto max-w-3xl text-sm text-[var(--cc-text-secondary)]">Assign accountable owners, reference real artifacts, and record independent review. An accepted artifact is an internal control review, not a SOC 2 report or legal certification.</p></header>
  <div className="assurance-actions flex flex-wrap gap-3"><button type="button" className={button} disabled={busy} onClick={()=>void execute(load)}><RefreshCw size={16}/>Refresh ledger</button><button type="button" className={button} disabled={busy||!data} onClick={download}><Download size={16}/>Export evidence metadata</button><a className={button} href={'https://github.com/PatentFiles/'+repo+'/actions'} target="_blank" rel="noopener noreferrer"><ExternalLink size={16}/>Release and security checks</a></div>
  {error&&<p role="alert" className="rounded-xl border border-red-300 p-4 text-sm">{error}</p>}{notice&&<p role="status" className="rounded-xl border border-[var(--cc-border)] p-4 text-sm">{notice}</p>}
  <p className="text-center text-sm">{data?controls.filter(c=>c.review_state==='evidence_accepted').length+' of '+controls.length+' controls have current independently reviewed evidence.':'Control requirements shown below; live evidence has not been loaded.'}</p>
  <label className="mx-auto block max-w-sm text-center text-sm">Control area<select className={input} value={filter} onChange={e=>setFilter(e.target.value)}>{['All',...new Set(controls.map(c=>c.domain))].map(domain=><option key={domain}>{domain}</option>)}</select></label>
  <div className="assurance-grid">{controls.filter(c=>filter==='All'||c.domain===filter).map(c=><article key={c.id} className="ccx-surface space-y-3 rounded-2xl border border-[var(--cc-border)] p-5">
   <header className="text-center"><p className="text-xs font-semibold">{c.id} Â· {c.domain}</p><h3 className="mt-2 font-semibold">{c.title}</h3></header>
   <p className="text-sm">{c.evidence_required}</p><p className="text-xs text-[var(--cc-text-secondary)]">Suggested owner: {c.suggested_owner}. Review interval: {c.cadence_days} days. Illustrative criteria: {c.criteria.join(', ')}.</p>
   <p className="text-center text-sm">{!data?'Evidence unavailable':c.review_state==='evidence_accepted'?'Current evidence reviewed':'Evidence required'} Â· {c.owner_id?'Owner assigned':'Owner unassigned'}</p>
   <div className="flex flex-wrap justify-center gap-2"><button type="button" className={button} disabled={!data||busy} onClick={()=>{setControlId(c.id);setReviewId('');setNotice('Selected '+c.id+'. Use the evidence form below.');setTimeout(()=>document.querySelector('[aria-label="Control evidence editor"]')?.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}),0);}}>Manage evidence</button><button type="button" className={button} disabled={!data||busy||c.owner_id===data?.actor_id} onClick={()=>void execute(async()=>{await call('assign_owner',c.id,{owner_id:data.actor_id,expected_version:c.version});await load();setNotice('Control ownership recorded.');})}>Assign to me</button></div>
  </article>)}</div>
  {selected&&data&&<section className="ccx-surface space-y-5 rounded-2xl border border-[var(--cc-border)] p-5" aria-label="Control evidence editor">
   <h3 className="text-center text-lg font-semibold">{selected.id}: {selected.title}</h3>
   <p className="text-sm">Store redacted artifacts in an approved private Drive file or a commit-bound GitHub file/run. Do not enter API keys, personal documents, signed download tokens or customer information. Sharing permissions remain controlled by the artifact store.</p>
   <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2"><label className="text-sm">Evidence title<input required minLength={3} maxLength={160} className={input} value={title} onChange={e=>setTitle(e.target.value)}/></label><label className="text-sm">Evidence type<select className={input} value={kind} onChange={e=>setKind(e.target.value)}>{kinds.map(value=><option key={value} value={value}>{value.replaceAll('_',' ')}</option>)}</select></label>
    <label className="text-sm sm:col-span-2">Private artifact reference<input required type="url" maxLength={1000} className={input} value={locator} onChange={e=>setLocator(e.target.value)}/></label>
    <label className="text-sm sm:col-span-2">Artifact SHA-256<input required pattern="[a-fA-F0-9]{64}" maxLength={64} className={input+' font-mono'} value={digest} onChange={e=>setDigest(e.target.value)}/></label>
    <label className="text-sm">Calculate digest locally (optional)<input type="file" className={input} disabled={busy} onChange={hashFile}/></label><label className="text-sm">Evidence collected at (your local time)<input type="datetime-local" required className={input} value={collected} onChange={e=>setCollected(e.target.value)}/></label>
    <button className={button+' sm:col-span-2'} type="submit" disabled={busy}>Record evidence for independent review</button>
   </form>
   <div className="space-y-3">{(data.evidence||[]).filter(e=>e.control_id===controlId).map(e=><article key={e.id} className="rounded-xl border border-[var(--cc-border)] p-4 text-sm"><h4 className="font-semibold">{e.title}</h4><p>{e.decision||'Awaiting independent review'} Â· Expires {new Date(e.expires_at).toLocaleDateString()}</p><p className="break-all font-mono text-xs">SHA-256: {e.sha256}</p><p className="break-all">Reference: {e.locator}</p>{!e.decision&&e.submitted_by!==data.actor_id&&<button type="button" className={button+' mt-3'} disabled={busy} onClick={()=>setReviewId(e.id)}>Review this artifact</button>}</article>)}</div>
   {reviewId&&<form onSubmit={review} className="space-y-3 rounded-xl border border-[var(--cc-border)] p-4"><p className="text-sm">Open the artifact through its approved store, verify the digest, scope, date and outcome before recording your decision. Approval does not certify the company.</p><label className="block text-sm">Decision<select className={input} value={decision} onChange={e=>setDecision(e.target.value)}><option value="accepted">Accept evidence</option><option value="rejected">Reject evidence</option></select></label><label className="block text-sm">Review rationale<textarea required minLength={3} maxLength={1000} className={input} rows={3} value={note} onChange={e=>setNote(e.target.value)}/></label><button type="submit" className={button} disabled={busy}>Record independent decision</button></form>}
  </section>}
 </section>;
}
