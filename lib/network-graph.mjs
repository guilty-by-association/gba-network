import {pinThumbnailTextAllowed} from './record-preview.mjs';
export const pairKey=(a,b)=>[a,b].sort().join('|');
export function revealedGraph(root,edges,expanded){
 const levels=new Map([[root,0]]),parents=new Map(),queue=[root],visibleEdges=[],seen=new Set();
 for(let i=0;i<queue.length;i++){
  const k=queue[i];if(!expanded.has(k))continue;
  for(const e of edges){if(e.source!==k&&e.target!==k)continue;const other=e.source===k?e.target:e.source;if(other===k)continue;
   const pair=pairKey(k,other);if(!seen.has(pair)){seen.add(pair);visibleEdges.push(e)}
   if(!levels.has(other)){levels.set(other,levels.get(k)+1);parents.set(other,k);queue.push(other)}
  }
 }
 return {levels,parents,edges:visibleEdges};
}
export function radialPositions(levels,parents=new Map()){
 const groups=new Map(),positions=new Map();for(const [id,level] of levels){if(!groups.has(level))groups.set(level,[]);groups.get(level).push(id)}
 let radius=0;
 for(const [level,ids] of [...groups].sort((a,b)=>a[0]-b[0])){
  if(level===0){positions.set(ids[0],{x:0,y:0});continue}
  radius=Math.max(radius+240,ids.length>1?240/(2*Math.sin(Math.PI/ids.length)):0);
  const step=2*Math.PI/ids.length;
  const ordered=ids.map((id,i)=>{const p=positions.get(parents.get(id));return {id,angle:p&&(p.x||p.y)?Math.atan2(p.y,p.x):-Math.PI/2+i*step}}).sort((a,b)=>a.angle-b.angle);
  // Align each ring with its parent branches, retaining enough separation to avoid collisions.
  let sin=0,cos=0;ordered.forEach((n,i)=>{sin+=Math.sin(n.angle-i*step);cos+=Math.cos(n.angle-i*step)});
  const phase=Math.abs(sin)+Math.abs(cos)>.001?Math.atan2(sin,cos):-Math.PI/2;
  ordered.forEach((node,i)=>{const angle=phase+i*step;positions.set(node.id,{x:Math.cos(angle)*radius,y:Math.sin(angle)*radius})})
 }
 return positions;
}
export function graphExtent(positions){
 const extent=Math.max(0,...[...positions.values()].map(p=>Math.max(Math.abs(p.x),Math.abs(p.y))));
 return {width:Math.max(740,extent*2+280),height:Math.max(440,extent*2+180)};
}
export function animationOrigins(target,previous,parents){
 const origins=new Map();
 for(const [id,p] of target){if(previous.has(id)){origins.set(id,{...previous.get(id),opacity:previous.get(id).opacity??1});continue}let parent=parents.get(id);while(parent&&!previous.has(parent))parent=parents.get(parent);const start=previous.get(parent)||p;origins.set(id,{x:start.x,y:start.y,opacity:0})}
 return origins;
}
export function interpolateGraph(target,origins,progress){
 const t=Math.max(0,Math.min(1,progress)),result=new Map();let nextNew=0;
 for(const [id,p] of target){const from=origins.get(id)||p,delay=(from.opacity??1)===0?Math.min(.24,nextNew++*.045):0,local=Math.max(0,(t-delay)/(1-delay)),ease=1-Math.pow(1-local,3);result.set(id,{x:from.x+(p.x-from.x)*ease,y:from.y+(p.y-from.y)*ease,opacity:(from.opacity??1)+(1-(from.opacity??1))*ease})}
 return result;
}
export function neighborsFor(edges,active){
 return edges.filter(e=>e.source===active||e.target===active).map(e=>({...e,other:e.source===active?e.target:e.source})).filter(e=>e.other!==active);
}
export function availableTargets(keys,edges,active){
 const direct=new Set(neighborsFor(edges,active).map(e=>e.other));return keys.filter(k=>k!==active&&!direct.has(k));
}

// Connections are bidirectional in the web. Store network endpoints first to
// retain the existing database's network-root representation.
const recordKinds=new Set(['folder','report','media','pin']);
export function networkLinkEndpoints(sourceKind,sourceId,targetKind,targetId){
 if(typeof sourceId!=='string'||typeof targetId!=='string'||!sourceId||!targetId)return null;
 if(sourceKind===targetKind&&(sourceId===targetId||sourceKind==='pin'))return null;
 if(sourceKind==='network'&&recordKinds.has(targetKind))return {network_id:sourceId,source_kind:sourceKind,source_id:sourceId,target_kind:targetKind,target_id:targetId};
 if(targetKind==='network'&&recordKinds.has(sourceKind))return {network_id:targetId,source_kind:targetKind,source_id:targetId,target_kind:sourceKind,target_id:sourceId};
 if(recordKinds.has(sourceKind)&&recordKinds.has(targetKind))return {network_id:null,source_kind:sourceKind,source_id:sourceId,target_kind:targetKind,target_id:targetId};
 return null;
}
export function relationshipEdges(links=[],reports=[],pins=[]){
 const edges=links.map(x=>({...x,source:x.source_kind+':'+x.source_id,target:x.target_kind+':'+x.target_id}));
 const existing=new Set(edges.map(e=>pairKey(e.source,e.target)));
 for(const report of reports){if(!report.network_id)continue;const source='network:'+report.network_id,target='report:'+report.id;if(!existing.has(pairKey(source,target)))edges.push({source,target,relationship:'Assigned report',source_url:report.source_url,implicit:true})}
 for(const pin of pins){if(!pin.report_id)continue;const source='pin:'+pin.id,target='report:'+pin.report_id;if(!existing.has(pairKey(source,target)))edges.push({source,target,relationship:'Associated report',implicit:true})}
 return edges;
}

export function organizationIds(folders=[]){
 const all=new Map(folders.map(f=>[f.id,f]));
 return new Set(folders.filter(f=>{const seen=new Set();while(f){if(f.kind!=='organization'||seen.has(f.id))return false;seen.add(f.id);if(!f.parent_id)return true;f=all.get(f.parent_id)}return false}).map(f=>f.id));
}
// People may reference incident areas, never exact personal-location pins.
export function generalizeIncidentPoint(latitude,longitude){
 return {latitude:Number(latitude.toFixed(1)),longitude:Number(longitude.toFixed(1))};
}
export function incidentAreaTextAllowed(name='',description='',label=''){
 const text=name+' '+description+' '+label;
 return pinThumbnailTextAllowed(name,description,label)&&!/(?:\b(?:residence|residential|home address|private address|where (?:he|she|they) live|workplace|apartment|bedroom|school address)\b|\b[+-]?\d{1,3}\.\d{2,}\s*[,;]\s*[+-]?\d{1,3}\.\d{2,}\b|\b\d{3}-\d{2}-\d{4}\b|\b\d{3}[-. ]\d{3}[-. ]\d{4}\b|[\w.+-]+@[\w.-]+\.[a-z]{2,})/i.test(text);
}
export function isPersonMarker(pin){
 if(pin?.area_marker!==true||!Number.isFinite(pin.latitude)||!Number.isFinite(pin.longitude))return false;
 const general=generalizeIncidentPoint(pin.latitude,pin.longitude);
 return general.latitude===pin.latitude&&general.longitude===pin.longitude&&incidentAreaTextAllowed(pin.name||'',pin.description||'',pin.label||pin.gba_pin_labels?.name||'');
}
export function pinConnectionAllowed(sk,si,tk,ti,organizations,people=new Set(),areaPins=new Set()){
 if(sk==='pin'&&tk==='pin')return false;
 if(sk==='pin'&&tk==='folder')return organizations.has(ti)||(people.has(ti)&&areaPins.has(si));
 if(tk==='pin'&&sk==='folder')return organizations.has(si)||(people.has(si)&&areaPins.has(ti));
 return true;
}
