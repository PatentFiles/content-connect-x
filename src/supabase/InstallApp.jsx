import React,{useEffect,useState} from 'react';
import {Download,Smartphone} from 'lucide-react';
import {installedMode,installInstructions,canPromptInstall,subscribeInstall,requestAppInstall} from './installAppPolicy.mjs';
export default function InstallApp(){
 const [,refresh]=useState(0),[showHelp,setShowHelp]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>subscribeInstall(()=>refresh(n=>n+1)),[]);
 const installed=installedMode();
 const install=async()=>{
  if(busy)return;setBusy(true);setMessage('');
  try{const result=await requestAppInstall();setShowHelp(result==='instructions');
   if(result==='accepted')setMessage('Installation accepted. Open the new home-screen icon to continue.');
   if(result==='dismissed')setMessage('Installation was not completed. You can try again from your browser menu.');
  }catch{setMessage('This browser could not open an install prompt. Use the instructions below.');setShowHelp(true);}
  finally{setBusy(false);}
 };
 return <section className="ccx-surface rounded-2xl border border-[var(--cc-border)] p-5 text-center" data-install-app="true">
  <h2 className="flex items-center justify-center gap-2 text-lg font-semibold"><Smartphone size={20}/>Add to your home screen</h2>
  <p className="mx-auto mt-2 max-w-xl text-sm text-[var(--cc-text-secondary)]">Open this website from an icon on your phone or computer. Your saved session is checked each time; expired sessions require sign-in.</p>
  {installed?<p role="status" className="mt-3 text-sm">You are using the installed website.</p>:<button type="button" disabled={busy} onClick={()=>void install()} className="ccx-primary mx-auto mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2"><Download size={18}/>{busy?'Opening installer...':canPromptInstall()?'Install website':'Add website shortcut'}</button>}
  {showHelp&&<p className="mx-auto mt-3 max-w-xl text-sm">{installInstructions()} The installed version may require its own initial sign-in. Private browsing may not retain a session.</p>}
  {message&&<p role="status" className="mt-3 text-sm">{message}</p>}
 </section>;
}
