import React,{useEffect,useState} from 'react';
import catalog from '../legal/catalog.mjs';
import {legalCall,exportLegalFile,legalMarkdown} from './legalApi';
export default function LegalDocument({slug}){
 const [publication,setPublication]=useState(null),[error,setError]=useState('');
 useEffect(()=>{let active=true;legalCall('connectx_legal_public').then(data=>{if(active){setPublication(data);setError('');}}).catch(()=>{if(active)setError('The publication register could not be reached. The review edition below is not proof of an effective agreement.');});return()=>{active=false;};},[]);
 const published=publication?.published&&publication?.effective;
 const doc=published?publication.documents?.[slug]:catalog.documents[slug];
 if(!doc)return <p>This document is not part of the current publication. Contact Support.</p>;
 const op=published?publication.operator:null;
 return <article className="ccx-trust-copy" data-legal-document={slug}>
  <section aria-label="Document version" className="rounded-xl border border-[var(--cc-border)] p-4">
   <p><strong>{published?'Effective policy':'Attorney review edition — not yet effective'}</strong> · Version {published?publication.version:catalog.version}</p>
   {published&&<><p>Effective {new Date(publication.effective_at).toLocaleDateString()}</p><p>Operator: {op.legal_entity} · {op.postal_address}</p><p>Privacy: <a href={'mailto:'+op.privacy_email}>{op.privacy_email}</a> · Support: <a href={'mailto:'+op.support_email}>{op.support_email}</a></p><p>Governing jurisdiction: {op.governing_jurisdiction}</p>{slug==='copyright'&&<p>Designated agent: {op.dmca_agent_name} · {op.dmca_agent_address} · {op.dmca_agent_phone} · <a href={'mailto:'+op.dmca_agent_email}>{op.dmca_agent_email}</a>. Registration reference: {op.dmca_registration_reference}</p>}<details><summary>Version integrity</summary><p className="break-all text-xs">{publication.sha256}</p></details></>}
   {error&&<p role="status">{error}</p>}
   <button type="button" className="ccx-secondary mt-3 rounded-xl px-4 py-2" onClick={()=>exportLegalFile(slug+'-'+(published?publication.version:catalog.version)+'.md',(published?'Operator: '+op.legal_entity+'\nEffective: '+publication.effective_at+'\nVersion: '+publication.version+'\nRelease SHA256: '+publication.sha256+'\n\n':'Review edition; not effective.\n\n')+legalMarkdown(doc))}>Save a copy</button>
  </section>
  <p className="ccx-trust-intro">{doc.intro}</p>{doc.sections.map(([heading,body],i)=><section key={i}><h2>{heading}</h2>{body.split('\n').filter(Boolean).map((p,j)=><p key={j}>{p}</p>)}</section>)}
  <p><a href="/trust/privacy-requests">Exercise privacy rights or check a request</a> · <a href="/trust/legal-center">Review acceptance and consent records</a></p>
 </article>;
}
