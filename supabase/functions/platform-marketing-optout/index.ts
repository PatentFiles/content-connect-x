/** Anonymous opt-out. Tokens are random UUID capabilities from private SQL.
 * Both a regular link and RFC 8058 List-Unsubscribe-Post work without login.
 */
import {createClient} from 'npm:@supabase/supabase-js@2.95.0';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'content-type,authorization,apikey','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
const html=(message:string,status=200)=>new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex"><title>Email preferences</title><body style="max-width:600px;margin:4rem auto;font:16px system-ui,sans-serif"><h1>Marketing email preferences</h1><p>'+message+'</p></body></html>',{status,headers:{...cors,'Content-Type':'text/html; charset=utf-8','X-Content-Type-Options':'nosniff'}});
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(!['GET','POST'].includes(req.method))return Response.json({error:'Method not allowed'},{status:405,headers:cors});
 const token=new URL(req.url).searchParams.get('token');
 if(!token||!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(token))
  return html('This unsubscribe link is invalid. Contact the sender for assistance.',400);
 // GET is a confirmation screen, never an opt-out action: mailbox security
 // scanners follow GET links automatically. RFC 8058 one-click is POST.
 if(req.method==='GET'){
  const safe=token.replaceAll('&','&amp;').replaceAll('<','&lt;');
  return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex"><title>Unsubscribe</title><body style="max-width:600px;margin:4rem auto;font:16px system-ui,sans-serif"><h1>Unsubscribe from marketing</h1><form method="post" action="?token='+encodeURIComponent(safe)+'"><button style="padding:12px 20px">Confirm unsubscribe</button></form></body></html>',{headers:{...cors,'Content-Type':'text/html; charset=utf-8'}});
 }
 const url=Deno.env.get('SUPABASE_URL'),role=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!url||!role)return html('Email preferences are temporarily unavailable.',503);
 const db=createClient(url,role,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await db.rpc('platform_marketing_unsubscribe',{p_token:token});
 if(error||!data?.received)return html('Your request could not be confirmed. Contact the sender for assistance.',503);
 if((req.headers.get('accept')||'').includes('text/html'))return html('You have been unsubscribed from promotional emails. Essential account and security messages are unaffected.');
 return Response.json({unsubscribed:true},{status:200,headers:cors});
});
