/** Hands-free top-to-bottom face scan capture timing. Progress is visual, never a liveness verdict. */
export const SCAN_INTERVAL_MS=700;
export const FACE_SCAN_PHASES=Object.freeze(['scan_0','scan_1','scan_2','scan_3','scan_4','scan_5']);
/** Capture six distinct live frames while a visible guide sweeps downward. */
export async function runFaceScanSequence({signal,frame,onCue,delay,clock=()=>performance.now()}){
 if(!signal||typeof frame!=='function'||typeof delay!=='function'||typeof onCue!=='function')throw Error('Unable to start face scan.');
 const check=()=>{if(signal.aborted)throw new DOMException('Face scan cancelled.','AbortError');};
 const start_timestamp=clock(),frames=[];
 for(let i=0;i<FACE_SCAN_PHASES.length;i++){
  if(i)await delay(SCAN_INTERVAL_MS,signal);
  check();
  onCue({text:'Look straight at the camera and stay inside the oval.',progress:Math.round(i*100/(FACE_SCAN_PHASES.length-1))});
  const image=frame(FACE_SCAN_PHASES[i]);
  if(image?.phase!==FACE_SCAN_PHASES[i])throw Error('Face scan image unavailable.');
  frames.push(image);
 }
 await delay(SCAN_INTERVAL_MS,signal);check();onCue({text:'Face scan captured.',progress:100});
 return {start_timestamp,end_timestamp:clock(),frames};
}
