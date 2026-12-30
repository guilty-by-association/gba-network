import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eventId,mergeReceipts,loadReceipts,receiptDifference,validReceiptId} from '../lib/notification-state.mjs';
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
 assert.equal(archiveTickerSlides([], [report], Date.now(), [event]).length,0);
 assert.equal(archiveTickerSlides([], [{...report,updated_at:'2026-12-30T00:00:00Z'}], Date.now(), [event]).length,1);
});
