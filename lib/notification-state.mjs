export const EMPTY_RECEIPTS={read:[],dismissed:[]};
export const RECEIPT_BATCH=160;
export const eventId=(kind,item)=>kind+':'+item.id+':'+(kind==='media'?(item.published_at||item.created_at):(item.updated_at||item.created_at));
export function validReceiptId(id){return typeof id==='string'&&id.length<=150&&/^(report|pin|media|announcement|network|folder):[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}:\d{4}-\d{2}-\d{2}T/i.test(id)&&Number.isFinite(Date.parse(id.split(':').slice(2).join(':')))}
const ids=value=>Array.isArray(value)?value.filter(x=>typeof x==='string'&&x.length<=150):[];
export function mergeReceipts(...states){return {read:[...new Set(states.flatMap(x=>ids(x?.read)))],dismissed:[...new Set(states.flatMap(x=>ids(x?.dismissed)))]}}
export function receiptDifference(local,remote){const read=new Set(remote.read),dismissed=new Set(remote.dismissed);return {read:local.read.filter(id=>validReceiptId(id)&&!read.has(id)),dismissed:local.dismissed.filter(id=>validReceiptId(id)&&!dismissed.has(id))}}
export function loadReceipts(storage,scope){
 const read=(key,fallback)=>{try{return JSON.parse(storage.getItem(key)||'null')??fallback}catch{return fallback}};
 const existing=read('gba-notifications-v2:'+scope,null);
 // Preserve legacy bell and ticker actions on this browser when migrating.
 return existing?mergeReceipts(existing):mergeReceipts({read:read('gba-seen-updates',[]),dismissed:[...ids(read('gba-dismissed-updates',[])),...ids(read('gba-dismissed-ticker',[]))]});
}

export const NOTIFICATION_TTL_MS=7*24*60*60*1000;
export const eventTime=id=>Date.parse(String(id||'').split(':').slice(2).join(':'));
export function notificationEligible(date,start,now=Date.now()){
 const timestamp=typeof date==='number'?date:Date.parse(date);
 return Number.isFinite(timestamp)&&Number.isFinite(start)&&timestamp>start&&timestamp>now-NOTIFICATION_TTL_MS&&timestamp<=now;
}
export function guestNotificationStart(storage,now=Date.now()){
 const key='gba-notifications-first-visit';
 try{
  const stored=storage?.getItem(key),value=Number(stored);
  if(stored!==null&&stored!==''&&Number.isFinite(value)&&value>0&&value<=now)return value;
  storage?.setItem(key,String(now));
 }catch{}
 return now;
}
export function recentReceipts(state,now=Date.now()){
 const recent=id=>{const t=eventTime(id);return validReceiptId(id)&&t>now-NOTIFICATION_TTL_MS&&t<=now};
 return {read:ids(state?.read).filter(recent),dismissed:ids(state?.dismissed).filter(recent)};
}
