/** Hands-free face scan. The moving guide is not proof of a live person.
 * Server authorization, document checks and validated PAD remain authoritative.
 */
import React,{useEffect,useRef,useState} from 'react';
import {flushSync} from 'react-dom';
import {runFaceScanSequence} from './identityCaptureSequence.mjs';
import {Camera,Loader2,ScanFace} from 'lucide-react';
import {cameraAbort,cameraAccessIssue,cameraErrorMessage,requestIdentityCamera,playIdentityPreview,stopTracks,cameraDelay} from './identityCamera.mjs';

/** @param {{session:any,disabled?:boolean,onCapture:(file:File)=>Promise<void>,onBusyChange?:(busy:boolean)=>void}} props */
export default function LiveIdentityCamera({session,disabled=false,onCapture,onBusyChange=()=>{}}){
 const [phase,setPhase]=useState('idle'),[instruction,setInstruction]=useState(''),[error,setError]=useState(''),[progress,setProgress]=useState(0);
 const video=useRef(null),media=useRef(null),controller=useRef(null),epoch=useRef(0),alive=useRef(true);
 const callbacks=useRef({onCapture,onBusyChange});callbacks.current={onCapture,onBusyChange};
 const current=run=>alive.current&&epoch.current===run;
 const release=()=>{
  epoch.current++;controller.current?.abort();controller.current=null;
  stopTracks(media.current);media.current=null;
  if(video.current){video.current.pause();video.current.srcObject=null;}
 };
 const close=()=>{release();if(alive.current){setPhase('idle');setInstruction('');setProgress(0);}};
 useEffect(()=>{
  alive.current=true;
  const leave=()=>{if(media.current){close();setError('Your camera was closed when you left this page. Restart the face scan.');}};
  const visibility=()=>{if(document.visibilityState==='hidden')leave();};
  window.addEventListener('pagehide',leave);document.addEventListener('visibilitychange',visibility);
  return()=>{alive.current=false;release();callbacks.current.onBusyChange(false);window.removeEventListener('pagehide',leave);document.removeEventListener('visibilitychange',visibility);};
 },[]);
 useEffect(()=>{callbacks.current.onBusyChange(!['idle','error'].includes(phase));},[phase]);
 const scan=async run=>{
  if(!current(run)||!media.current||!controller.current)return;
  const signal=controller.current.signal;
  setPhase('capturing');setInstruction('Look straight at the camera.');setProgress(0);
  const frame=part=>{
   if(!current(run)||signal.aborted)throw cameraAbort();
   const v=video.current;
   if(!v?.videoWidth||v.readyState<2||v.paused)throw Error('Camera preview interrupted');
   const canvas=document.createElement('canvas'),ratio=Math.min(480/v.videoWidth,480/v.videoHeight,1);
   canvas.width=Math.max(1,Math.round(v.videoWidth*ratio));canvas.height=Math.max(1,Math.round(v.videoHeight*ratio));
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('Camera snapshot unavailable');
   ctx.drawImage(v,0,0,canvas.width,canvas.height);
   const frame_base64=canvas.toDataURL('image/jpeg',0.68).split(',')[1];
   if(frame_base64.length>200000)throw Error('Camera frame too large');
   return {phase:part,timestamp:performance.now(),frame_base64};
  };
  try{
   const sequence=await runFaceScanSequence({signal,frame,delay:cameraDelay,
    onCue:cue=>{if(current(run)){setProgress(cue.progress);setInstruction(cue.text);}}});
   if(!current(run))return;
   // Session-bound opaque directions remain in the protocol, not user gestures.
   const payload={challenge_id:session.challenge_id,challenge_type:'face_scan',directions:session.directions,...sequence};
   stopTracks(media.current);media.current=null;
   if(video.current){video.current.pause();video.current.srcObject=null;}
   setPhase('uploading');setInstruction('Saving your private face scan securely.');
   await callbacks.current.onCapture(new File([JSON.stringify(payload)],'capture.json',{type:'application/json'}));
   if(current(run)){release();setPhase('idle');setInstruction('');setProgress(0);}
  }catch(issue){
   if(!current(run))return;release();setPhase('error');setInstruction('');setProgress(0);
   setError(issue?.name==='AbortError'?cameraErrorMessage(issue):
    'The face scan could not be completed or saved. Reopen the camera to try again.');
  }
 };
 const preview=async run=>{
  try{
   await playIdentityPreview(video.current,media.current,{signal:controller.current?.signal});
   if(current(run)){
    setPhase('ready');setInstruction('Center your face inside the oval. Scanning starts automatically.');
    await cameraDelay(1400,controller.current?.signal);
    if(current(run))await scan(run);
   }
  }catch(issue){
   if(!current(run))return;
   if(issue?.name==='NotAllowedError'){setPhase('playback_required');setInstruction('Tap Start camera preview to continue the scan.');}
   else{release();setPhase('error');setInstruction('');setError(cameraErrorMessage(issue));}
  }
 };
 const open=async()=>{
  if(disabled)return;release();
  const issue=cameraAccessIssue();
  if(issue){setPhase('error');setError(issue);return;}
  const run=++epoch.current;controller.current=new AbortController();
  flushSync(()=>{setError('');setPhase('requesting');setInstruction('Requesting camera permission…');setProgress(0);});
  try{
   const stream=await requestIdentityCamera({signal:controller.current.signal});
   if(!current(run)){stopTracks(stream);return;}
   media.current=stream;
   for(const track of stream.getVideoTracks())track.onended=()=>{
    if(current(run)){release();setPhase('error');setInstruction('');setError('Camera disconnected. Close other camera apps and try again.');}
   };
   setPhase('starting');setInstruction('Opening your live camera…');await preview(run);
  }catch(e){if(current(run)){release();setPhase('error');setInstruction('');setError(cameraErrorMessage(e));}}
 };
 const resume=()=>{if(!disabled){setPhase('starting');void preview(epoch.current);}};
 const capturing=phase==='capturing',scanningView=['ready','capturing'].includes(phase),visible=!['idle','error','uploading'].includes(phase);
 const embedded=typeof window!=='undefined'&&window.self!==window.top;
 return <section className="rounded-xl border p-4" data-identity-camera="true" aria-label="Face scanner">
  <h2 className="flex items-center gap-2 font-semibold"><ScanFace size={20} aria-hidden="true"/> Face scan</h2>
  <p className="mt-2 text-sm leading-6">Center your face and look straight at the camera. A scanning line travels from your forehead to your chin. <strong>No head turns are required.</strong></p>
  <p data-capture-instructions="true" className="mt-2 text-xs text-[var(--cc-text-secondary)]">Use even lighting with both eyes visible. The scanning line guides image capture; identity and live-presence checks happen securely on the server.</p>
  <div hidden={!visible} className={scanningView?'fixed inset-0 z-[110] overflow-hidden bg-black':'mt-3 overflow-hidden rounded-xl bg-slate-900'} data-capture-fullscreen={scanningView}>
   <video ref={video} autoPlay playsInline muted aria-label="Live camera preview" className={scanningView?'absolute inset-0 h-full w-full -scale-x-100 object-cover':'aspect-[4/3] w-full -scale-x-100 object-contain'}/>
   {scanningView&&<>
    <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/65 via-transparent to-black/75"/>
    <div className="pointer-events-none absolute inset-0 grid place-items-center">
     <div className="relative h-[min(62dvh,450px)] w-[min(80vw,360px)] overflow-hidden rounded-[48%] border-2 border-white/75 shadow-[0_0_24px_rgba(255,255,255,0.25)]" aria-hidden="true">
      <div data-face-scan-line="true" className="absolute inset-x-0 h-[3px] shadow-[0_0_18px_5px_rgba(255,255,255,0.45)] motion-safe:transition-[top] motion-safe:duration-700 motion-safe:ease-linear" style={{top:progress+'%',background:'var(--cc-link,#df33ba)'}}/>
      <div className="absolute inset-x-0 h-12 opacity-25 motion-safe:transition-[top] motion-safe:duration-700" style={{top:progress+'%',transform:'translateY(-50%)',background:'linear-gradient(transparent,var(--cc-link,#df33ba),transparent)'}}/>
     </div>
    </div>
    <div className="pointer-events-none absolute inset-x-4 top-[max(2.5rem,env(safe-area-inset-top))] text-center text-white">
     <p className="text-lg font-semibold">{capturing?'Scanning your face':'Position your face'}</p><p className="mt-1 text-sm">{instruction}</p>
     <p className="mt-2 text-base font-semibold tabular-nums" aria-label={'Face scan '+progress+' percent'}>{progress}%</p>
    </div>
    <button type="button" onClick={close} className="absolute bottom-[max(2rem,env(safe-area-inset-bottom))] left-1/2 z-30 min-h-12 -translate-x-1/2 rounded-full border border-white/60 bg-black/70 px-8 py-3 font-semibold text-white">Cancel scan</button>
   </>}
  </div>
  {instruction&&!scanningView&&<p role="status" aria-live="polite" className="mt-3 flex items-start gap-2 text-sm">{['requesting','starting','uploading'].includes(phase)&&<Loader2 size={17} className="mt-0.5 shrink-0 animate-spin" aria-hidden="true"/>}{instruction}</p>}
  {error&&<div role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}{embedded&&<a href={window.location.href} target="_blank" rel="noopener noreferrer" className="mt-2 block underline">Open in a new tab</a>}</div>}
  {['idle','error'].includes(phase)&&<button type="button" disabled={disabled} onClick={open} className="ccx-secondary mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-3"><Camera size={18} aria-hidden="true"/> Open face scanner</button>}
  {phase==='playback_required'&&<button type="button" disabled={disabled} onClick={resume} className="ccx-primary mt-3 min-h-11 w-full rounded-xl px-4 py-3">Start camera preview</button>}
  {visible&&!scanningView&&<button type="button" onClick={close} className="mt-3 min-h-11 w-full text-sm">{phase==='requesting'?'Cancel camera request':'Stop camera'}</button>}
 </section>;
}
