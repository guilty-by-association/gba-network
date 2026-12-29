export const TICKER_DEFAULT_MINUTES=60;
export const TICKER_MAX_MINUTES=10080;
export const TICKER_SLIDE_MS=12000;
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
