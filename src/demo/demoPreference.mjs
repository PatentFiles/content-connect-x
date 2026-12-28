/** Presentation preference only; the server independently authorizes demo access.
 * A fresh browser, storage failure or legacy default-on setting must show live data.
 */
export const demoPreferenceKey=owner=>'connectx.admin-demo.enabled.v2:'+owner;
const fallback=new Map();
export function readDemoPreference(owner,storage=undefined){
 if(!owner)return false;
 const key=demoPreferenceKey(owner);
 try{return (storage??window.localStorage).getItem(key)==='true';}
 catch{return fallback.get(key)===true;}
}
export function writeDemoPreference(owner,enabled,storage=undefined){
 if(!owner)return false;
 const key=demoPreferenceKey(owner);
 fallback.set(key,enabled===true);
 try{
  const target=storage??window.localStorage;
  if(enabled===true)target.setItem(key,'true');else target.removeItem(key);
  return true;
 }catch{return false;}
}
