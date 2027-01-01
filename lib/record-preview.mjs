import {coverId} from './document-blocks.mjs';
export function resolvePreview(item,gallery=[],reports=[]){
 if(!item)return null;
 if(item.kind==='media')return item;
 if(item.thumbnail&&item.thumbnail.id===item.preview_media_id&&item.thumbnail.ready&&item.thumbnail.published&&/^(image|video)\//.test(item.thumbnail.mime||'')&&previewUrl(item.thumbnail))return item.thumbnail;
 const chosen=gallery.find(m=>m.id===item.preview_media_id&&m.ready&&m.published);
 if(chosen)return chosen;
 if(item.kind==='report')return (item.attachments||[]).find(m=>m.id===coverId(item.body)&&m.mime?.startsWith('image/'))||null;
 if(item.kind==='pin'&&item.report_id){const report=reports.find(r=>r.id===item.report_id);if(report)return resolvePreview({...report,kind:'report'},gallery,reports)}
 return null;
}
export function directoryGroups(items){
 const definitions=[['Networks',x=>x.kind==='network'],['People',x=>x.kind==='folder'&&x.folderKind==='public-role'],['Organizations',x=>x.kind==='folder'&&x.folderKind==='organization'],['Reports',x=>x.kind==='report'],['Markers',x=>x.kind==='pin'],['Folders',x=>x.kind==='folder'&&!['organization','public-role'].includes(x.folderKind)],['Photos',x=>x.kind==='media'&&x.mime?.startsWith('image/')],['Videos',x=>x.kind==='media'&&x.mime?.startsWith('video/')],['Audio',x=>x.kind==='media'&&x.mime?.startsWith('audio/')],['Other Media',x=>x.kind==='media'&&!/^(image|video|audio)\//.test(x.mime||'')]];
 return definitions.map(([title,filter])=>({title,items:items.filter(filter).sort((a,b)=>(a.title||'').localeCompare(b.title||''))})).filter(g=>g.items.length);
}
export const previewUrl=item=>/^\/api\/media\/[0-9a-f-]+$/i.test(item?.url||'')?item.url:null;
export function graphViewBox(camera,viewport){return [camera.x-viewport.width/(2*camera.zoom),camera.y-viewport.height/(2*camera.zoom),viewport.width/camera.zoom,viewport.height/camera.zoom].join(' ')}

// Explicitly approved pin thumbnails may be independent of the public Gallery.
export function pinThumbnailAllowed(media){
 return !!media?.ready&&['gallery','library','thumbnail'].includes(media.scope)&&(
  /^(image|video)\//.test(media.mime||'')||
  (media.scope!=='thumbnail'&&media.published===true&&media.mime?.startsWith('audio/'))
 );
}

// Public incident thumbnails must not turn an identifying personal-location
// listing into a photo-and-location profile.
export function pinThumbnailTextAllowed(name='',description='',label=''){
 const streetAddress=/\b\d{1,6}\s+[\w. -]{2,55}\s(?:street|st\.?|avenue|ave\.?|road|rd\.?|drive|dr\.?|lane|ln\.?|court|ct\.?|boulevard|blvd\.?|way|place|pl\.?|terrace|ter\.?|circle|cir\.?|highway|hwy\.?|parkway|pkwy\.?)\b/i;
 const personTarget=/^(?:predator|sex offender|pedophile|paedophile|abuser|stalker|offender|suspect|wanted person)s?$/i;
 return !streetAddress.test(name+' '+description)&&!personTarget.test(label.trim());
}

// Text and media are edited independently; only expose an attached thumbnail when safe.
export function pinThumbnailPublicationAllowed(pin,privateTextDetected=false,review='unreviewed'){
 const name=pin.name||'',description=pin.description||'',label=pin.label||pin.gba_pin_labels?.name||'';
 if(privateTextDetected||review==='withheld'||review==='unavailable')return false;
 if(review==='approved')return pinThumbnailTextAllowed(name,description,'')&&!/\b(?:private residence|home address|private address|where (?:he|she|they) live|personal residence|private workplace)\b/i.test(name+' '+description+' '+label);
 return pinThumbnailTextAllowed(name,description,label);
}
export function publicPinThumbnailRecord(pin,allowed){
 return allowed?pin:{...pin,preview_media_id:null,thumbnail:undefined};
}
