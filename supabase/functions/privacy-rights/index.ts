import {createClient} from 'npm:@supabase/supabase-js@2.95.0';
import {createPrivacyHandler} from './handler.mjs';
const hex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('');
const digest=async(v:string)=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)));
const handler=createPrivacyHandler({digest,
 service:async(args:Record<string,unknown>)=>{
  const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!url||!key)throw Error('Unavailable');
  return await createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}}).rpc('connectx_privacy_service',args);
 },
 rateKey:async(req:Request)=>{
  const secret=Deno.env.get('PRIVACY_RATE_KEY');if(!secret||secret.length<32)throw Error('Rate protection not configured');
  // Rate hint only, never an authentication or identity assertion.
  const origin=(req.headers.get('x-forwarded-for')||req.headers.get('x-real-ip')||'unknown').split(',')[0].trim().slice(0,100);
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return hex(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(origin)));
 }
});
Deno.serve(handler);
