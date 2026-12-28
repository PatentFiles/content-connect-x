/** Explicitly enabled administrator demo; disarming persists as a presentation preference
 * only. Each activation independently confirms real authorization.
 */
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {liveSupabase} from '@/api/supabaseClient';
import sharedAssets from '../demo/approvedAssets.json';
import shopAndCoverAssets from '../demo/ccxOnlyAssets.json';
const assets={...sharedAssets,...shopAndCoverAssets};
import {startDemo,stopDemo,demoSnapshot,subscribeDemo,demoOwner} from '../demo/demoRuntime.mjs';
import {demoPreferenceKey,readDemoPreference,writeDemoPreference} from '../demo/demoPreference.mjs';
export function useAdminDemo(userId,allowed){
 const [record,setRecord]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [settledOwner,setSettledOwner]=useState(null);
 const [,setVersion]=useState(0),generation=useRef(0),permitted=useRef({userId,allowed});
 permitted.current={userId,allowed};
 const enabled=Boolean(allowed&&userId&&record?.owner===userId&&demoOwner()===userId);
 const initializing=Boolean(allowed&&userId&&settledOwner!==userId&&readDemoPreference(userId));
 const stop=useCallback(()=>{
  generation.current++;if(demoOwner())stopDemo();setRecord(null);setBusy(false);setError('');
 },[]);
 const authorize=useCallback(async owner=>{
  const request=++generation.current;setBusy(true);setError('');
  try{
   const {data,error:failure}=await liveSupabase.functions.invoke('admin-demo-data',{body:{action:'snapshot'}});
   if(failure||data?.demo!==true||data?.read_only!==true)throw Error('Administrator demo access could not be confirmed.');
   if(request===generation.current&&permitted.current.allowed&&permitted.current.userId===owner&&readDemoPreference(owner)){
    startDemo(owner,assets);setRecord({owner});
   }
  }catch(e){if(request===generation.current)setError(e?.message||'Administrator demo access could not be confirmed.');}
  finally{if(request===generation.current){setSettledOwner(owner);setBusy(false);}}
 },[]);
 useLayoutEffect(()=>{
  stop();setSettledOwner(null);
  if(allowed&&userId){
   if(readDemoPreference(userId))void authorize(userId);
   else setSettledOwner(userId);
  }
  return()=>{generation.current++;if(demoOwner())stopDemo();};
 },[userId,allowed,stop,authorize]);
 useEffect(()=>subscribeDemo(()=>setVersion(v=>v+1)),[]);
 useEffect(()=>{
  if(!allowed||!userId)return;
  const onStorage=event=>{
   if(event.key!==demoPreferenceKey(userId))return;
   if(!readDemoPreference(userId)){stop();setSettledOwner(userId);}
   else if(demoOwner()!==userId)void authorize(userId);
  };
  window.addEventListener('storage',onStorage);
  return()=>window.removeEventListener('storage',onStorage);
 },[allowed,userId,authorize,stop]);
 useEffect(()=>{
  if(!enabled)return;
  let cancelled=false;
  const validate=async()=>{try{
   const r=await liveSupabase.functions.invoke('admin-demo-data',{body:{action:'snapshot'}});
   if(!cancelled&&(r.error||r.data?.demo!==true||r.data?.read_only!==true)){stop();setError('Administrator demo authorization expired. Re-enable it in Settings to retry.');}
  }catch{if(!cancelled){stop();setError('Administrator demo authorization could not be verified. Re-enable it in Settings to retry.');}}};
  const timer=window.setInterval(validate,60000);
  return()=>{cancelled=true;window.clearInterval(timer);};
 },[enabled,userId,stop]);
 const toggle=async()=>{
  if(!allowed||!userId||busy)return;
  if(enabled){
   const saved=writeDemoPreference(userId,false);stop();setSettledOwner(userId);
   if(!saved)setError('Mock data is disarmed for this page, but browser storage is unavailable. This page will return to live records after refresh.');
   return;
  }
  writeDemoPreference(userId,true);await authorize(userId);
 };
 return {enabled,initializing,busy,error,toggle,data:enabled?demoSnapshot():null,stop};
}
