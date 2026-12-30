import test from 'node:test';
import assert from 'node:assert/strict';
import {directoryGroups,resolvePreview,previewUrl,graphViewBox} from '../lib/record-preview.mjs';
test('directory groups records, sorts names and separates media types',()=>{
 const records=[{kind:'media',mime:'video/mp4',title:'Video'},{kind:'pin',title:'Marker'},{kind:'folder',folderKind:'public-role',title:'Person'},{kind:'network',title:'Z'},{kind:'media',mime:'image/png',title:'Photo'},{kind:'network',title:'A'},{kind:'report',title:'Report'}];
 const groups=directoryGroups(records);
 assert.deepEqual(groups.map(g=>g.title),['Networks','People','Photos','Markers','Reports','Videos']);
 assert.deepEqual(groups[0].items.map(x=>x.title),['A','Z']);
});
test('preview is only resolved for published ready gallery media',()=>{
 const item={kind:'folder',preview_media_id:'photo'},media={id:'photo',ready:true,published:true,mime:'image/png',url:'/api/media/abcd'};
 assert.equal(resolvePreview(item,[media]),media);
 assert.equal(resolvePreview(item,[{...media,published:false}]),null);
 assert.equal(resolvePreview(item,[{...media,ready:false}]),null);
 assert.equal(previewUrl(media),media.url);
 assert.equal(previewUrl({...media,url:'https://example.com/img'}),null);
});
test('graph viewbox keeps scale fixed while centering another node',()=>{
 const vp={width:800,height:540},camera={x:0,y:0,zoom:1.4};
 const before=graphViewBox(camera,vp).split(' '),after=graphViewBox({...camera,x:340,y:-240},vp).split(' ');
 assert.deepEqual(before.slice(2),after.slice(2));assert.notDeepEqual(before.slice(0,2),after.slice(0,2));
});
test('person previews resolve for photo, video and audio without exposing unpublished files',()=>{
 const person={kind:'folder',folderKind:'public-role',preview_media_id:'abcd'};
 for(const mime of ['image/webp','video/mp4','audio/mpeg']){
  const media={id:'abcd',mime,ready:true,published:true,url:'/api/media/abcd'};
  assert.equal(resolvePreview(person,[media]),media);
  assert.equal(resolvePreview(person,[{...media,published:false}]),null);
 }
 assert.equal(resolvePreview({...person,preview_media_id:null},[]),null);
});
