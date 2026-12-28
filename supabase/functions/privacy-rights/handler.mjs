const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'content-type,apikey,authorization,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const reply=(data,status=200)=>Response.json(data,{status,headers:cors});
export async function boundedBody(req,max=12000){
 const reader=req.body?.getReader();if(!reader)throw Error('Request body required');const parts=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max)throw Error('Request too large');parts.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(size);let i=0;for(const p of parts){bytes.set(p,i);i+=p.length;}return JSON.parse(new TextDecoder().decode(bytes));
}
export function createPrivacyHandler({service,rateKey,digest}){
 return async req=>{
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(req.method!=='POST')return reply({error:'POST required'},405);
  let body;try{body=await boundedBody(req);}catch{return reply({error:'Invalid or oversized request'},400);}
  if(!body||typeof body!=='object'||Array.isArray(body)||!['submit','status','appeal'].includes(body.action)||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.reference||'')||!/^[a-f0-9]{64}$/i.test(body.access_code||''))return reply({error:'Invalid request reference or private code'},400);
  const p={};if(body.action==='submit'){
   if(!['access','correct','delete','opt_out','limit_sensitive','withdraw','other'].includes(body.kind)||typeof body.email!=='string'||body.email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email))return reply({error:'Choose a request type and contact email'},400);
   p.kind=body.kind;p.email=body.email;
  }
  if(body.action!=='status'){if(typeof body.details!=='string'||body.details.trim().length<10||body.details.length>4000)return reply({error:'Describe the request in 10 to 4000 characters; do not include identity or medical documents'},400);p.details=body.details;}
  try{
   const {data,error}=await service({p_action:body.action,p_id:body.reference,p_capability_hash:await digest(body.access_code),p_rate_key:await rateKey(req),p_payload:p});
   if(error)return reply({error:error.code==='54000'?'Request limit reached. Use the published privacy contact.':error.code==='22023'?'The request could not be accepted. Check the fields or case state.':'Privacy service unavailable; no completion is claimed.'},error.code==='54000'?429:error.code==='22023'?400:503);
   if(body.action==='submit')return data?.received===true?reply(data,201):reply({error:'Receipt not confirmed'},503);
   return data?.verified===true?reply(data):reply({error:'Reference and private code could not be verified'},404);
  }catch{return reply({error:'Privacy service unavailable. Use the published privacy contact.'},503);}
 };
}
