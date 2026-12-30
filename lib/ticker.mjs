import {NOTIFICATION_TTL_MS} from './notification-state.mjs';
export const TICKER_DEFAULT_MINUTES=60;
export const TICKER_MAX_MINUTES=10080;
export const TICKER_SLIDE_MS=30000;
export function tickerSettings(value,published,now=Date.now()){
 const minutes=value===undefined?TICKER_DEFAULT_MINUTES:Number(value);
 if(value===''||value===null||!Number.isInteger(minutes)||minutes<0||minutes>TICKER_MAX_MINUTES)throw Error('Enter a live duration between 0 and 10080 minutes.');
 return {ticker_duration_minutes:minutes,ticker_until:published&&minutes>0?new Date(now+minutes*60000).toISOString():null};
}
export function tickerSlides(items,now=Date.now()){
 return items.filter(item=>item.published!==false&&item.ticker_until&&Date.parse(item.ticker_until)>now).flatMap(item=>{
  const body=String(item.body||'').trim().replace(/\s+/g,' ');
  const words=body.match(/\S{1,180}/g)||[];
  const parts=[];let message='';
  for(const word of words){if(message&&message.length+1+word.length>180){parts.push(message);message=''}message+=(message?' ':'')+word}
  if(message)parts.push(message);
  return (parts.length?parts:['']).map((text,i)=>({id:item.id+':'+item.updated_at+':'+i,title:item.title,text}));
 });
}
export function archiveTickerSlides(items,reports,now=Date.now(),dismissed=[]){
 const live=items.filter(item=>item.published!==false&&item.ticker_until&&Date.parse(item.ticker_until)>now).map(item=>({id:'announcement:'+item.id+':'+item.updated_at,eventId:'announcement:'+item.id+':'+item.updated_at,kind:'announcement',title:item.title,text:String(item.body||'').trim().replace(/\s+/g,' ')}));
 const pinned=reports.filter(r=>r.pinned&&r.published!==false&&Date.parse(r.updated_at)>now-NOTIFICATION_TTL_MS&&Date.parse(r.updated_at)<=now).map(r=>({id:'report:'+r.id+':'+r.updated_at,eventId:'report:'+r.id+':'+r.updated_at,kind:'report',ref:r.id,title:r.title,text:String(r.summary||'').slice(0,180)}));
 return [...live,...pinned].filter(s=>!dismissed.includes(s.eventId));
}
