import {test} from 'node:test';
import assert from 'node:assert/strict';
import {documentBlocks,serializeBlocks,moveBlock,inlineMediaIds,removeMedia} from '../lib/document-blocks.mjs';
import {radialPositions,revealedGraph} from '../lib/network-graph.mjs';
import {archiveTickerSlides,tickerSettings} from '../lib/ticker.mjs';
test('report inline media remains between text blocks and can move',()=>{
 const body='First paragraph\n\n[[media:example-id]]\n\nSecond paragraph';
 const blocks=documentBlocks(body);assert.deepEqual(blocks.map(b=>b.type),['text','media','text']);assert.equal(serializeBlocks(blocks),body);
 assert.equal(serializeBlocks(moveBlock(blocks,1,2)),'First paragraph\n\nSecond paragraph\n\n[[media:example-id]]');
 assert.deepEqual([...inlineMediaIds(body)],['example-id']);assert.equal(removeMedia(body,'example-id'),'First paragraph\n\nSecond paragraph');
});
test('graph expands only selected node branches and handles cycles',()=>{
 const edges=[{source:'root',target:'a'},{source:'a',target:'b'},{source:'b',target:'c'},{source:'b',target:'rootless'},{source:'c',target:'a'},{source:'x',target:'y'}];
 assert.deepEqual([...revealedGraph('root',edges,new Set()).levels.keys()],['root']);
 assert.deepEqual([...revealedGraph('root',edges,new Set(['root'])).levels.keys()],['root','a']);
 assert.deepEqual([...revealedGraph('root',edges,new Set(['root','a'])).levels.keys()],['root','a','b','c']);
 assert.equal(revealedGraph('root',edges,new Set(['root','a','b','c'])).levels.has('x'),false);
});
test('radial layout prevents overlap including crowded rings',()=>{
 const levels=new Map([['root',0],...Array.from({length:36},(_,i)=>['a'+i,1]),...Array.from({length:60},(_,i)=>['b'+i,2])]);const p=[...radialPositions(levels).values()];
 for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++)assert.ok(Math.abs(p[i].x-p[j].x)>=182||Math.abs(p[i].y-p[j].y)>=58);
});
test('mixed ticker slides independently expire and dismiss a whole item',()=>{
 const now=Date.now(),updated_at=new Date(now).toISOString();const a={id:'a',title:'A',body:'word '.repeat(70),updated_at,...tickerSettings(1,true,now)},b={id:'b',title:'B',body:'Other',updated_at,...tickerSettings(2,true,now)},p={id:'r',title:'Pinned',summary:'Report',pinned:true,updated_at};
 const initial=archiveTickerSlides([a,b],[p],now);assert.ok(initial.length>3);assert.ok(initial.some(s=>s.kind==='report'));
 const later=archiveTickerSlides([a,b],[p],now+60000);assert.deepEqual(later.map(s=>s.title),['B','Pinned']);assert.deepEqual(archiveTickerSlides([a,b],[p],now,[initial[0].eventId]).map(s=>s.title),['B','Pinned']);
});
