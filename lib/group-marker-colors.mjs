import {organizationIds,incidentAreaTextAllowed,generalizeIncidentPoint} from './network-graph.mjs';
export const DEFAULT_MARKER_COLOR='#ffffff';
export const validMarkerColor=value=>typeof value==='string'&&/^#[a-f0-9]{6}$/i.test(value);
export const markerColor=value=>validMarkerColor(value)?value.toLowerCase():DEFAULT_MARKER_COLOR;
export function groupMarkerColors(pins,folders,networks,folderLinks,networkLinks){
 const organizations=organizationIds(folders);
 const groups=new Map([...folders.filter(f=>organizations.has(f.id)).map(f=>['folder:'+f.id,f]),...networks.map(n=>['network:'+n.id,n])]);
 const links=new Map();
 const add=(id,g)=>{const group=groups.get(g);if(!group||markerColor(group.marker_color)===DEFAULT_MARKER_COLOR)return;const list=links.get(id)||[];list.push({id:g,color:markerColor(group.marker_color),name:group.name||''});links.set(id,list)};
 for(const l of folderLinks){if(l.target_kind==='pin')add(l.target_id,'folder:'+l.folder_id)}
 for(const l of networkLinks){if(l.source_kind==='pin')add(l.source_id,l.target_kind+':'+l.target_id);if(l.target_kind==='pin')add(l.target_id,l.source_kind+':'+l.source_id)}
 return new Map(pins.map(p=>{
  // Colors designate public incident areas, not a precise person-location listing.
  const area=p.area_marker===true&&Number.isFinite(p.latitude)&&Number.isFinite(p.longitude)&&incidentAreaTextAllowed(p.name||'',p.description||'',p.label||p.gba_pin_labels?.name||'');
  const pos=area?generalizeIncidentPoint(p.latitude,p.longitude):null;
  const color=area&&pos.latitude===p.latitude&&pos.longitude===p.longitude?(links.get(p.id)||[]).sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id))[0]?.color:null;
  return [p.id,color||DEFAULT_MARKER_COLOR];
 }));
}
