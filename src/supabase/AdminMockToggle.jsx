/** Shared admin-only presentation switch. The parent owns server-authorized
 * state; never show ON until the demo endpoint has returned valid data.
 */
import React,{useState} from 'react';
import {Smartphone} from 'lucide-react';

export default function AdminMockToggle({enabled=false,busy=false,onToggle=()=>{}}){
 const [previewError,setPreviewError]=useState('');
 const openMobile=()=>{
  setPreviewError('');
  // A real 390px browser viewport exercises the same responsive breakpoints as a phone.
  // Use a clean same-origin URL; never copy auth query strings or session secrets.
  const width=390,height=Math.min(844,Math.max(420,window.screen.availHeight-90));
  const left=Math.max(0,Math.round((window.screen.availWidth-width)/2));
  const top=Math.max(0,Math.round((window.screen.availHeight-height)/2));
  const target=new URL('/Dashboard',window.location.origin).href;
  const preview=window.open(target,'_blank',`popup=yes,width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`);
  if(!preview){setPreviewError('Allow pop-ups for this site and try Mobile view again.');return;}
  // Separate browsing context, same authenticated origin. No frame or security-header changes.
  preview.opener=null;preview.focus();
 };
 return <div className="flex min-w-0 flex-wrap items-center gap-2" data-admin-recording-controls="true"><button type="button" role="switch" aria-label="Mock data" aria-checked={enabled}
  aria-busy={busy} disabled={busy} data-admin-mock-toggle="true" data-state={enabled?'on':'off'}
  title={enabled?'Turn off mock data and return to live records':'Turn on administrator-only mock data'}
  onClick={()=>onToggle()}
  className="inline-flex min-h-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 text-xs font-semibold text-[var(--cc-text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cc-focus)] disabled:cursor-wait disabled:opacity-70 sm:flex-row sm:gap-2 sm:px-2">
  <span className="whitespace-nowrap text-[11px] leading-3 sm:text-xs">{busy?'Checking demo access…':enabled?'Disarm mock data':'Enable mock data'}</span>
  <span data-mock-track="true" aria-hidden="true" className="relative block h-7 w-[58px] shrink-0 rounded-full"
   style={{backgroundColor:enabled?'#15803d':'#b91c1c'}}>
   <span className={'absolute top-1/2 -translate-y-1/2 text-[10px] font-bold leading-none text-white '+(enabled?'left-1.5':'right-1.5')}>{enabled?'ON':'OFF'}</span>
   <span data-mock-thumb="true" className="absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow-sm motion-safe:transition-transform motion-safe:duration-200"
    style={{transform:enabled?'translateX(30px)':'translateX(0px)'}}/>
  </span>
 </button>
 <button type="button" data-mobile-preview="true" className="ccx-secondary hidden min-h-11 items-center gap-2 rounded-lg border border-[var(--cc-border)] px-3 py-2 text-sm font-semibold md:inline-flex" aria-label="Open mobile view" title="Open a phone-width browser window for recording" disabled={busy} onClick={openMobile}><Smartphone size={18} aria-hidden="true"/>Mobile view</button>
 {previewError&&<p role="status" className="w-full text-sm text-[var(--cc-text-secondary)]">{previewError}</p>}
 </div>;
}
