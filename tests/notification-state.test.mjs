import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eventId,mergeReceipts,loadReceipts,receiptDifference,validReceiptId,guestNotificationStart,notificationEligible,recentReceipts,NOTIFICATION_TTL_MS} from '../lib/notification-state.mjs';
import {archiveTickerSlides} from '../lib/ticker.mjs';
const id='abcdabcd-abcd-abcd-abcd-abcdabcdabcd';
const stamp='2026-12-29T00:01:00+00:00';
const report={id,updated_at:stamp,pinned:true,published:true,title:'Update'};
const event=eventId('report',report);
test('receipt IDs are versioned, valid and cannot contain arbitrary text',()=>{
 assert.ok(validReceiptId(event));assert.ok(!validReceiptId('report:fake:hello'));assert.ok(!validReceiptId(event+' invalid'));
 assert.notEqual(event,eventId('report',{...report,updated_at:'2026-12-30T00:01:00Z'}));
});
test('read and dismiss actions merge across tabs and sessions without losing old receipts',()=>{
 const a=mergeReceipts({read:['old',event]}, {dismissed:[event]});
 const b=mergeReceipts(a,{read:['new','old']});
 assert.deepEqual(b,{read:['old',event,'new'],dismissed:[event]});
 assert.deepEqual(receiptDifference(b,{read:[],dismissed:[event]}),{read:[event],dismissed:[]});
});
test('old local bell and banner receipts migrate, then persistent per-account records take precedence',()=>{
 const values={'gba-seen-updates':JSON.stringify([event]),'gba-dismissed-ticker':JSON.stringify(['old'])};
 const storage={getItem:k=>values[k]||null};
 assert.deepEqual(loadReceipts(storage,'guest'),{read:[event],dismissed:['old']});
 values['gba-notifications-v2:account']=JSON.stringify({read:[],dismissed:[event]});
 assert.deepEqual(loadReceipts(storage,'account'),{read:[],dismissed:[event]});
});
test('a read or dismissed pinned report no longer appears in the banner; a new version does',()=>{
 assert.equal(archiveTickerSlides([], [report], Date.parse('2026-12-30T01:00:00Z'), [event]).length,0);
 assert.equal(archiveTickerSlides([], [{...report,updated_at:'2026-12-30T00:00:00Z'}], Date.parse('2026-12-30T01:00:00Z'), [event]).length,1);
});

test('first guest visit starts an empty notification history and preserves the start on return',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 const first=Date.parse('2026-12-29T10:00:00Z'),later=first+3600000;
 assert.equal(guestNotificationStart(storage,first),first);
 assert.equal(guestNotificationStart(storage,later),first);
 assert.equal(notificationEligible(first-1,first,later),false);
 assert.equal(notificationEligible(first+1,first,later),true);
});
test('notification expiry is rolling, with account start and future timestamps respected',()=>{
 const now=Date.parse('2026-12-30T12:00:00Z'),start=now-14*86400000;
 assert.equal(notificationEligible(now-NOTIFICATION_TTL_MS,start,now),false);
 assert.equal(notificationEligible(now-NOTIFICATION_TTL_MS+1,start,now),true);
 assert.equal(notificationEligible(now+1,start,now),false);
 assert.equal(notificationEligible(now-3600000,now-1000,now),false);
 assert.equal(notificationEligible(now-500,now-1000,now),true);
 const old=eventId('report',{...report,updated_at:new Date(now-NOTIFICATION_TTL_MS-1).toISOString()});
 assert.deepEqual(recentReceipts({read:[event,old],dismissed:[old,event]},now),{read:[event],dismissed:[event]});
});
test('old pinned reports stop appearing in ticker after seven days',()=>{
 assert.equal(archiveTickerSlides([], [report], Date.parse(stamp)+NOTIFICATION_TTL_MS).length,0);
});
