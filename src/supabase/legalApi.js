import {liveSupabase} from '@/api/supabaseClient';
/** Legal records always use the real client, never the administrator demo adapter. */
export async function legalCall(name,args={}){
 if(!liveSupabase)throw Error('Legal service is unavailable. No acceptance or completion was recorded.');
 const {data,error}=await liveSupabase.rpc(name,args);if(error)throw Error(error.message||'Legal service unavailable');return data;
}
export function exportLegalFile(name,value){
 const url=URL.createObjectURL(new Blob([typeof value==='string'?value:JSON.stringify(value,null,2)],{type:typeof value==='string'?'text/markdown;charset=utf-8':'application/json'}));
 const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function legalMarkdown(doc){return '# '+doc.title+'\n\n'+doc.intro+'\n\n'+doc.sections.map(([h,b])=>'## '+h+'\n\n'+b).join('\n\n');}
