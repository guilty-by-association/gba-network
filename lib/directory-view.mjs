import {resolvePreview,previewUrl} from './record-preview.mjs';
export const isPublicPhoto=item=>!!item?.ready&&item.published===true&&item.mime?.startsWith('image/')&&!!previewUrl(item);
export function directoryPhotos(entry,gallery=[],folderLinks=[],networkLinks=[]){
 if(!entry||entry.published!==true)return [];
 const ids=new Set(folderLinks.filter(l=>l.folder_id===entry.id&&l.target_kind==='media').map(l=>l.target_id));
 for(const link of networkLinks){
  if(link.source_kind==='folder'&&link.source_id===entry.id&&link.target_kind==='media')ids.add(link.target_id);
  if(link.target_kind==='folder'&&link.target_id===entry.id&&link.source_kind==='media')ids.add(link.source_id);
 }
 // Only already public photos or the entry's explicitly public preview; never
 // traverse connected people, organizations or reports to collect their media.
 const preview=resolvePreview({...entry,kind:'folder'},gallery);
 const photos=[...(isPublicPhoto(preview)?[preview]:[]),...gallery.filter(x=>ids.has(x.id)&&isPublicPhoto(x))];
 return [...new Map(photos.map(x=>[x.id,x])).values()];
}
export const matchesRecordSearch=(item,query,type='')=>[item.title,type,item.searchText].filter(Boolean).join(' ').toLowerCase().includes(query.trim().toLowerCase());
