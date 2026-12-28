import React,{useEffect,useState} from 'react';
import {legalCall} from './legalApi';
/** No implied consent: each purpose has its own unchecked acknowledgment. */
export default function SignupLegal({onChange}){
 const [release,setRelease]=useState(null),[error,setError]=useState(''),[checks,setChecks]=useState({terms:false,privacy:false,electronic:false});
 useEffect(()=>{let live=true;legalCall('connectx_legal_public').then(x=>{if(live)setRelease(x?.published&&x?.effective?x:null);}).catch(()=>{if(live)setError('The published legal version could not be checked. Registration is paused.');});return()=>{live=false;};},[]);
 useEffect(()=>{onChange(release&&checks.terms&&checks.privacy&&checks.electronic?{legal_release_id:release.release_id,legal_sha256:release.sha256,terms_accepted:true,privacy_acknowledged:true,electronic_records_accepted:true}:null);},[release,checks,onChange]);
 return <fieldset className="space-y-3 rounded-xl border p-3" data-signup-legal="true"><legend className="px-1 font-semibold">Account agreements</legend><p className="text-xs">Read the <a href="/trust/notice-at-collection" target="_blank" rel="noopener noreferrer">Notice at Collection</a> before submitting information.</p>{release?<p className="text-xs">Version {release.version}</p>:<p role="status" className="text-xs">{error||'No effective legal publication is available. Registration cannot proceed.'}</p>}
 <label className="flex items-start gap-3 text-sm"><input type="checkbox" disabled={!release} checked={checks.terms} onChange={e=>setChecks(v=>({...v,terms:e.target.checked}))}/><span>I accept the <a href="/trust/terms" target="_blank" rel="noopener noreferrer">Terms of Service</a>.</span></label>
 <label className="flex items-start gap-3 text-sm"><input type="checkbox" disabled={!release} checked={checks.privacy} onChange={e=>setChecks(v=>({...v,privacy:e.target.checked}))}/><span>I acknowledge the <a href="/trust/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>. This does not authorize optional processing.</span></label>
 <label className="flex items-start gap-3 text-sm"><input type="checkbox" disabled={!release} checked={checks.electronic} onChange={e=>setChecks(v=>({...v,electronic:e.target.checked}))}/><span>I can open and retain the <a href="/trust/electronic-consent" target="_blank" rel="noopener noreferrer">electronic-records notice</a> and consent to the described electronic delivery.</span></label>
 </fieldset>;
}
