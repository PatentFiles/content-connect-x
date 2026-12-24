/** Business-controlled promotional email operations. Database authorizes admin MFA.
 * This is intentionally separate from transactional notification preferences.
 * All campaigns stay disabled until legal entity, postal address, approved
 * sending account and consent evidence are entered by the operator.
 */
import React,{useState} from 'react';
import {supabase} from '@/api/supabaseClient';
const input='mt-1 w-full rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-subtle)] p-2 text-sm';
const btn='ccx-secondary rounded-xl px-3 py-2 text-sm disabled:opacity-50';
export default function MarketingComplianceAdmin(){
 const [status,setStatus]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [entity,setEntity]=useState(''),[address,setAddress]=useState(''),[sender,setSender]=useState('');
 const [email,setEmail]=useState(''),[source,setSource]=useState(''),[version,setVersion]=useState('marketing-consent-v1');
 const [subject,setSubject]=useState(''),[body,setBody]=useState(''),[campaign,setCampaign]=useState('');
 const call=async(action,payload={})=>{
  setBusy(true);setError('');setNotice('');
  try{
   const {data,error}=await supabase.rpc('platform_marketing_admin',{p_action:action,p_payload:payload});
   if(error)throw Error(error.message);
   if(action==='status')setStatus(data);
   else{
    setNotice(action+' recorded. Live promotional delivery remains subject to approved service configuration.');
    const refreshed=await supabase.rpc('platform_marketing_admin',{p_action:'status',p_payload:{}});
    if(!refreshed.error)setStatus(refreshed.data);
    if(data?.campaign_id)setCampaign(data.campaign_id);
   }
  }catch(e){setError(e.message||'Marketing management unavailable');}
  finally{setBusy(false);}
 };
 return <section className="ccx-surface space-y-4 rounded-xl border border-[var(--cc-border)] p-4" aria-label="Marketing compliance administration">
  <h2 className="text-lg font-semibold">Marketing email compliance</h2>
  <p className="text-sm text-[var(--cc-text-secondary)]">Promotional messages are disabled by default. Never import unconsented contacts, underage users, or sensitive health, identity or sexual-preference information. Valid postal address, approved sender, unsubscribe suppression and administrator MFA are required.</p>
  <button className={btn} type="button" disabled={busy} onClick={()=>call('status')}>Check marketing readiness</button>
  {status&&<p role="status" className="text-sm">Sending: {status.enabled?'enabled':'disabled'} · Address: {status.has_postal_address?'configured':'missing'} · Sender: {status.has_sender?'configured':'missing'} · Eligible opt-ins: {status.consented_contacts} · Suppressed: {status.suppressed_contacts} · Queued: {status.queued}</p>}
  {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
  {notice&&<p role="status" className="text-sm">{notice}</p>}
  <form className="space-y-2" onSubmit={e=>{e.preventDefault();void call('configure',{legal_entity:entity,postal_address:address,sender_email:sender});}}>
   <h3 className="font-semibold">Business sender configuration</h3>
   <label className="block text-sm">Registered legal entity<input className={input} value={entity} onChange={e=>setEntity(e.target.value)} required minLength={2} maxLength={200}/></label>
   <label className="block text-sm">Valid business postal address<input className={input} value={address} onChange={e=>setAddress(e.target.value)} required minLength={8} maxLength={500}/></label>
   <label className="block text-sm">Approved marketing sender email<input className={input} type="email" value={sender} onChange={e=>setSender(e.target.value)} required maxLength={254}/></label>
   <button type="submit" disabled={busy} className={btn}>Save sender and disable sending until re-approved</button>
  </form>
  <form className="space-y-2 border-t pt-3" onSubmit={e=>{e.preventDefault();void call('add_contact',{email,source,consent_version:version,documented_opt_in:true,adult_verified:true});}}>
   <h3 className="font-semibold">Record documented opt-in</h3>
   <label className="block text-sm">Email<input className={input} type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label>
   <label className="block text-sm">Consent source and evidence reference<input className={input} value={source} onChange={e=>setSource(e.target.value)} required minLength={10}/></label>
   <label className="block text-sm">Consent notice version<input className={input} value={version} onChange={e=>setVersion(e.target.value)} required minLength={3}/></label>
   <p className="text-xs text-[var(--cc-text-secondary)]">Submitting confirms you have independently verified adult eligibility and an actual promotional opt-in. Suppressed addresses cannot be reactivated through imports.</p>
   <button className={btn} type="submit" disabled={busy}>Record verified opt-in</button>
  </form>
  <form className="space-y-2 border-t pt-3" onSubmit={e=>{e.preventDefault();void call('create_campaign',{subject,body_text:body});}}>
   <h3 className="font-semibold">Draft promotional campaign</h3>
   <label className="block text-sm">Subject<input className={input} value={subject} onChange={e=>setSubject(e.target.value)} required minLength={3} maxLength={150}/></label>
   <label className="block text-sm">Message text<textarea className={input} value={body} onChange={e=>setBody(e.target.value)} required minLength={10} maxLength={5000} rows={4}/></label>
   <button className={btn} type="submit" disabled={busy}>Save draft</button>
  </form>
  <form className="space-y-2 border-t pt-3" onSubmit={e=>{e.preventDefault();void call('approve_campaign',{campaign_id:campaign});}}>
   <h3 className="font-semibold">Approve reviewed campaign</h3>
   <label className="block text-sm">Campaign UUID<input className={input} value={campaign} onChange={e=>setCampaign(e.target.value)} required/></label>
   <button className={btn} type="submit" disabled={busy}>Approve campaign and queue eligible recipients</button>
  </form>
  <div className="flex flex-wrap gap-2 border-t pt-3">
   <button className={btn} disabled={busy} onClick={()=>{if(window.confirm('Enable promotional delivery only after verifying your approved provider and postal address?'))void call('enable',{provider_approved:true,postal_address_verified:true});}}>Enable approved promotional sending</button>
   <button className={btn} disabled={busy} onClick={()=>call('disable')}>Emergency disable marketing</button>
  </div>
 </section>;
}
