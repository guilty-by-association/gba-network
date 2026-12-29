import 'server-only';
export async function notifyDiscord(kind,id){
 const secret=kind==='redaction'?process.env.DISCORD_REDACTIONS_WEBHOOK:process.env.DISCORD_SUBMISSIONS_WEBHOOK;
 if(!secret)return false;
 try{
  const url=new URL(secret);
  if(url.protocol!=='https:'||url.hostname!=='discord.com'||!/^\/api\/webhooks\/[0-9]+\/[A-Za-z0-9_-]+$/.test(url.pathname)||url.username||url.password)return false;
  url.searchParams.set('wait','true');
  const title=kind==='redaction'?'New Redact Request':'New Information Submission';
  const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({embeds:[{title,description:'Reference: '+id,fields:[{name:'Review',value:'Open the GBA Admin Console'}],timestamp:new Date().toISOString()}],allowed_mentions:{parse:[]}}),redirect:'error',signal:AbortSignal.timeout(4500)});
  if(!res.ok)console.warn('GBA Discord delivery status:',res.status);
  return res.ok;
 }catch{console.warn('GBA Discord delivery unavailable');return false}
}
