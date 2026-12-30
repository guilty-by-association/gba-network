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
