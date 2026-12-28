/** Service-only marketing sender; default OFF until operator verifies business
 * postal address, opt-in evidence, adult audience and approved provider.
 * This worker never sends security notifications or reads identity documents.
 */
import {createClient} from 'npm:@supabase/supabase-js@2.95.0';
const response=(v:unknown,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}});
function same(a:string|null,b:string|null){
 if(!a||!b||a.length<32||b.length!==a.length)return false;
 let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;
}
Deno.serve(async(req:Request)=>{
 if(req.method!=='POST')return response({error:'Method not allowed'},405);
 const url=Deno.env.get('SUPABASE_URL'),role=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 const secret=Deno.env.get('MARKETING_WORKER_TOKEN'),resend=Deno.env.get('RESEND_API_KEY');
 if(!url||!role||!same(req.headers.get('x-marketing-worker-key'),secret||null))
  return response({error:'Unauthorized'},401);
 if(!resend)return response({enabled:false,sent:0,note:'Email provider unavailable'});
 const db=createClient(url,role,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:jobs,error}=await db.rpc('platform_marketing_claim',{p_limit:8});
 if(error)return response({error:'Marketing queue unavailable'},503);
 let sent=0,skipped=0,retry=0,failed=0;
 for(const job of Array.isArray(jobs)?jobs:[]){
  const finish=async(outcome:string,remote:string|null=null)=>{
   const {error}=await db.rpc('platform_marketing_finish',{
    p_delivery:job.id,p_outcome:outcome,p_remote:remote
   });if(error)throw Error('Checkpoint unavailable');
  };
  try{
   // Race protection: a contact may unsubscribe after a job was claimed.
   const {data:contact,error:checkError}=await db.from('platform_marketing_contacts')
    .select('id,suppressed_at,adult_eligibility_confirmed').eq('id',job.contact_id).maybeSingle();
   if(checkError)throw Error('Suppression check unavailable');
   if(!contact||contact.suppressed_at||contact.adult_eligibility_confirmed!==true){
    await finish('skipped');skipped++;continue;
   }
   const [settings,campaign]=await Promise.all([db.from('platform_marketing_settings').select('enabled').eq('singleton',true).single(),db.from('platform_marketing_campaigns').select('status').eq('id',job.campaign_id).maybeSingle()]);
   if(settings.error||campaign.error)throw Error('Campaign authorization unavailable');
   if(settings.data?.enabled!==true||campaign.data?.status!=='approved'){await finish('skipped');skipped++;continue;}
   const endpoint=new URL(url);
   if(endpoint.protocol!=='https:'||!endpoint.hostname.endsWith('.supabase.co'))throw Error('Invalid service URL');
   const optout=new URL('/functions/v1/platform-marketing-optout',endpoint.origin);
   optout.searchParams.set('token',job.unsubscribe_token);
   const link=optout.toString();
   const sender=String(job.sender_email||'');
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sender)||/[\r\n]/.test(job.subject)
      ||String(job.legal_entity).length<2||String(job.postal_address).length<8)
     throw Error('Unapproved sending configuration');
   const body='Advertisement / promotional message\n\n'+String(job.body_text).trim()+
    '\n\n---\n'+String(job.legal_entity)+'\n'+String(job.postal_address)+
    '\nUnsubscribe from promotional email: '+link+
    '\nYou may opt out of promotional messages at any time.';
   const payload={
    from:sender,to:[job.email],subject:job.subject,text:body,
    headers:{'List-Unsubscribe':'<'+link+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}
   };
   const res=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',
    headers:{Authorization:'Bearer '+resend,'Content-Type':'application/json','Idempotency-Key':'marketing-'+job.id},
    body:JSON.stringify(payload),signal:AbortSignal.timeout(9000)});
   if(!res.ok){
    if(res.status===429||res.status>=500||res.status===409)throw Error('Transient email error');
    await finish('failed');failed++;continue;
   }
   const value=await res.json().catch(()=>({}));
   if(typeof value.id!=='string'||!value.id)throw Error('Provider acceptance not confirmed');
   await finish('sent',value.id);sent++;
  }catch{
   try{await finish('retry');retry++;}catch{failed++;}
  }
 }
 return response({sent,skipped,retry,failed,enabled:true});
});
