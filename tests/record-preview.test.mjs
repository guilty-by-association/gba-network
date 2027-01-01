import test from 'node:test';
import assert from 'node:assert/strict';
import {directoryGroups,resolvePreview,previewUrl,graphViewBox,pinThumbnailAllowed,pinThumbnailTextAllowed} from '../lib/record-preview.mjs';
test('directory groups records, sorts names and separates media types',()=>{
 const records=[{kind:'media',mime:'video/mp4',title:'Video'},{kind:'pin',title:'Marker'},{kind:'folder',folderKind:'public-role',title:'Person'},{kind:'network',title:'Z'},{kind:'media',mime:'image/png',title:'Photo'},{kind:'network',title:'A'},{kind:'report',title:'Report'},{kind:'media',mime:'audio/mpeg',title:'Audio'},{kind:'folder',folderKind:'organization',title:'Organization'},{kind:'folder',folderKind:'topic',title:'Folder'}];
 const groups=directoryGroups(records);
 assert.deepEqual(groups.map(g=>g.title),['Networks','People','Organizations','Reports','Markers','Folders','Photos','Videos','Audio']);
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
test('people and organizations get their assigned photo in the grouped directory, not arbitrary gallery media',()=>{
 const personPhoto={id:'abc1',mime:'image/webp',ready:true,published:true,url:'/api/media/abc1'};
 const orgPhoto={id:'abc2',mime:'image/png',ready:true,published:true,url:'/api/media/abc2'};
 const media=[personPhoto,orgPhoto];
 const entries=[{kind:'folder',folderKind:'public-role',title:'Person',preview_media_id:personPhoto.id},{kind:'folder',folderKind:'organization',title:'Organization',preview_media_id:orgPhoto.id},{kind:'folder',folderKind:'organization',title:'No thumbnail'}];
 const groups=directoryGroups(entries);
 assert.deepEqual(groups.map(g=>g.title),['People','Organizations']);
 assert.equal(resolvePreview(groups[0].items[0],media),personPhoto);
 assert.equal(resolvePreview(groups[1].items.find(x=>x.title==='Organization'),media),orgPhoto);
 assert.equal(resolvePreview(groups[1].items.find(x=>x.title==='No thumbnail'),media),null);
 assert.equal(resolvePreview(groups[0].items[0],[{...personPhoto,published:false},orgPhoto]),null);
});

test('a standalone approved directory thumbnail can render without Gallery membership',()=>{
 const thumbnail={id:'abcd',url:'/api/media/abcd',mime:'image/png',ready:true,published:true};
 const item={kind:'folder',folderKind:'public-role',preview_media_id:'abcd',thumbnail};
 assert.equal(resolvePreview(item,[]),thumbnail);
 assert.equal(resolvePreview({...item,thumbnail:{...thumbnail,published:false}},[]),null);
 assert.equal(resolvePreview({...item,preview_media_id:'other'},[]),null);
});

test('marker thumbnail is independent from Gallery and overrides report cover',()=>{
 const thumbnail={id:'abcd',url:'/api/media/abcd',mime:'image/png',ready:true,published:true};
 const pin={kind:'pin',preview_media_id:thumbnail.id,thumbnail,report_id:'r'};
 assert.equal(resolvePreview(pin,[],[]),thumbnail);
 assert.equal(resolvePreview({...pin,thumbnail:{...thumbnail,ready:false}},[],[]),null);
 assert.equal(resolvePreview({...pin,thumbnail:{...thumbnail,url:'https://example.com'}},[],[]),null);
});

test('new and edited marker thumbnails allow approved independent images or ready selected media',()=>{
 const image={ready:true,mime:'image/png',published:false};
 for(const scope of ['gallery','library','thumbnail'])assert.equal(pinThumbnailAllowed({...image,scope}),true);
 assert.equal(pinThumbnailAllowed({...image,scope:'thumbnail',ready:false}),false);
 assert.equal(pinThumbnailAllowed({...image,scope:'report'}),false);
 assert.equal(pinThumbnailAllowed({...image,scope:'library',mime:'audio/mpeg'}),false);
 assert.equal(pinThumbnailAllowed({...image,scope:'gallery',mime:'audio/mpeg',published:true}),true);
 assert.equal(pinThumbnailAllowed({...image,scope:'thumbnail',mime:'text/html'}),false);
});

test('marker thumbnails are for public incidents not personal location listings',()=>{
 assert.equal(pinThumbnailTextAllowed('Road closure','Intersection near the public park','Incident'),true);
 assert.equal(pinThumbnailTextAllowed('Private listing','123 Example Street','Incident'),false);
 assert.equal(pinThumbnailTextAllowed('Person listing','Personal profile','Predator'),false);
});

test('marker text and thumbnail attachment survive public thumbnail masking',async()=>{
 const {pinThumbnailPublicationAllowed,publicPinThumbnailRecord}=await import('../lib/record-preview.mjs');
 const marker={name:'Public event',description:'Notes',label:'Incident',preview_media_id:'photo'};
 assert.equal(pinThumbnailPublicationAllowed(marker),true);
 assert.equal(publicPinThumbnailRecord(marker,true),marker);
 const suppressed=publicPinThumbnailRecord(marker,false);assert.equal(suppressed.preview_media_id,null);assert.equal(suppressed.name,marker.name);assert.equal(suppressed.description,marker.description);assert.equal(marker.preview_media_id,'photo');
 assert.equal(pinThumbnailPublicationAllowed(marker,true),false);
 assert.equal(pinThumbnailPublicationAllowed({...marker,label:'Suspect'}),false);
});

test('locally screened marker art is not blocked by ordinary label words',async()=>{
 const {pinThumbnailPublicationAllowed}=await import('../lib/record-preview.mjs');
 const event={name:'Public incident',description:'Incident illustration',label:'Suspect'};
 assert.equal(pinThumbnailPublicationAllowed(event,false,'approved'),true);
 assert.equal(pinThumbnailPublicationAllowed(event,false,'withheld'),false);
 assert.equal(pinThumbnailPublicationAllowed(event,false,'unavailable'),false);
 assert.equal(pinThumbnailPublicationAllowed(event,true,'approved'),false);
 assert.equal(pinThumbnailPublicationAllowed({...event,description:'Private residence'},false,'approved'),false);
 assert.equal(pinThumbnailPublicationAllowed(event,false,'unreviewed'),false);
});
