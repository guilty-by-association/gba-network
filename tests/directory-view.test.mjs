import test from 'node:test';
import assert from 'node:assert/strict';
import {directoryPhotos,matchesRecordSearch} from '../lib/directory-view.mjs';
const photo=(id,extra={})=>({id,title:id,mime:'image/png',url:'/api/media/'+id,ready:true,published:true,...extra});
test('person Photos shows preview and already published direct images once',()=>{
 const gallery=[photo('a'),photo('b'),photo('c'),photo('d',{published:false}),photo('e',{mime:'video/mp4'}),photo('f')];
 const folderLinks=[{folder_id:'p',target_kind:'media',target_id:'a'},{folder_id:'p',target_kind:'media',target_id:'b'},{folder_id:'p',target_kind:'media',target_id:'d'},{folder_id:'p',target_kind:'media',target_id:'e'}];
 const networkLinks=[{source_kind:'media',source_id:'c',target_kind:'folder',target_id:'p'},{source_kind:'folder',source_id:'other',target_kind:'media',target_id:'f'}];
 assert.deepEqual(directoryPhotos({id:'p',published:true,preview_media_id:'a'},gallery,folderLinks,networkLinks).map(x=>x.id),['a','b','c']);
 assert.deepEqual(directoryPhotos({id:'p',published:false,preview_media_id:'a'},gallery,folderLinks,networkLinks),[]);
});
test('explicitly public preview photo works without exposing unrelated private library media',()=>{
 const thumbnail=photo('a');
 assert.deepEqual(directoryPhotos({id:'p',published:true,preview_media_id:'a',thumbnail},[photo('b',{published:false})],[],[]),[thumbnail]);
});
test('marker search includes annotation, label and type without changing eligibility',()=>{
 const item={title:'Sample incident',searchText:'Public square Community event'};
 assert.equal(matchesRecordSearch(item,' community EVENT ','Marker'),true);
 assert.equal(matchesRecordSearch(item,'marker','Marker'),true);
 assert.equal(matchesRecordSearch(item,'other','Marker'),false);
});
