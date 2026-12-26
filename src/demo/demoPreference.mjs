/** A UI preference only. Real server authorization is always required.
 * Each site and administrator has its own persistent disarm choice; no fixtures,
 * credentials, account grants, or live records are written to browser storage.
 */
export const demoPreferenceKey=owner=>'connectx.admin-demo.disarmed.v1:'+owner;
const fallback=new Map();
export function readDemoPreference(owner,storage=undefined){
 if(!owner)return false;
 const key=demoPreferenceKey(owner);
 try{return (storage??window.localStorage).getItem(key)!=='true';}
 catch{return fallback.get(key)!==true;}
}
export function writeDemoPreference(owner,enabled,storage=undefined){
 if(!owner)return false;
 const key=demoPreferenceKey(owner);
 fallback.set(key,!enabled);
 try{
  const target=storage??window.localStorage;
  if(enabled)target.removeItem(key);else target.setItem(key,'true');
  return true;
 }catch{return false;}
}
