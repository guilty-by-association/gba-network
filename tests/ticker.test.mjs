import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tickerSettings,tickerSlides,archiveTickerSlides,TICKER_SLIDE_MS} from '../lib/ticker.mjs';
const now=Date.parse('2026-12-29T12:00:00Z');
test('duration respects admin selection',()=>assert.equal(tickerSettings(30,true,now).ticker_until,'2026-12-29T12:30:00.000Z'));
test('draft and disabled ticker have no expiry',()=>{assert.equal(tickerSettings(60,false,now).ticker_until,null);assert.equal(tickerSettings(0,true,now).ticker_until,null)});
test('invalid duration rejected',()=>{for(const n of [-1,10081,1.5,'',null])assert.throws(()=>tickerSettings(n,true,now))});
test('live slides display body rather than title only; expired messages disappear',()=>{const item={id:'a',title:'Update',body:'The actual announcement',published:true,updated_at:new Date(now).toISOString(),...tickerSettings(30,true,now)};assert.deepEqual(tickerSlides([item],now).map(x=>x.text),[item.body]);assert.deepEqual(tickerSlides([item],now+30*60000),[]);assert.deepEqual(tickerSlides([{...item,published:false}],now),[])});
test('long announcements loop readable chunks without losing words',()=>{const body=Array.from({length:75},(_,i)=>'word'+i).join(' ');const item={id:'b',body,published:true,...tickerSettings(60,true,now)};const chunks=tickerSlides([item],now).map(x=>x.text);assert.ok(chunks.length>1);assert.ok(chunks.every(x=>x.length<=180));assert.equal(chunks.join(' '),body)});

test('one long announcement stays one item, interval is thirty seconds',()=>{const item={id:'a',title:'Long',body:'text '.repeat(500),updated_at:new Date(now).toISOString(),published:true,...tickerSettings(60,true,now)};const slides=archiveTickerSlides([item],[],now);assert.equal(slides.length,1);assert.equal(slides[0].text,item.body.trim());assert.equal(TICKER_SLIDE_MS,30000)});
