// MapTiler's documented geographic types. "street" is not a valid type.
export const INCIDENT_TYPES=['address','road','poi','neighbourhood','locality','place','municipality','postal_code','major_landform'];
const allowed=new Set(INCIDENT_TYPES);
const labels={address:'Address',road:'Road',poi:'Place',neighbourhood:'Neighbourhood',locality:'Locality',place:'Area',municipality:'Municipality',postal_code:'Postal area',major_landform:'Landform'};
export function geocodeURL(query,key,types=INCIDENT_TYPES){
 const url=new URL('https://api.maptiler.com/geocoding/'+encodeURIComponent(query)+'.json');
 url.searchParams.set('key',key);
 url.searchParams.set('types',types.join(','));
 url.searchParams.set('limit','8');
 url.searchParams.set('autocomplete','false');
 return url;
}
function privateFeature(feature){
 const p=feature.properties||{},tags=p.feature_tags||{};
 const terms=[p.kind,...(Array.isArray(p.categories)?p.categories:[]),tags.building,tags.access,tags.amenity,tags.landuse].filter(v=>typeof v==='string').map(v=>v.toLowerCase());
 return terms.some(v=>/^(?:private|residential|residence|house|detached|apartments|apartment|dwelling|personal residence|home)$/.test(v));
}
export function incidentResults(payload){
 const out=[],seen=new Set();
 for(const feature of Array.isArray(payload?.features)?payload.features:[]){
  if(!feature||privateFeature(feature))continue;
  const kind=(Array.isArray(feature.place_type)?feature.place_type:[]).find(t=>allowed.has(t));
  if(!kind)continue;
  const coords=Array.isArray(feature.center)?feature.center:feature.geometry?.type==='Point'?feature.geometry.coordinates:null;
  if(!Array.isArray(coords)||coords.length<2||!Number.isFinite(coords[0])||!Number.isFinite(coords[1])||Math.abs(coords[0])>180||Math.abs(coords[1])>85)continue;
  const name=typeof feature.place_name==='string'?feature.place_name.trim():typeof feature.text==='string'?feature.text.trim():'';
  if(!name)continue;
  const id=coords[0]+','+coords[1];if(seen.has(id))continue;seen.add(id);
  out.push({name:name.slice(0,300),longitude:coords[0],latitude:coords[1],kind,label:labels[kind]||'Location'});
 }
 return out;
}
// Provider does not advertise an intersection index. When a crossing query does
// not resolve, offer the two named roads as starting points, not fabricated junctions.
export function intersectionRoadQueries(query){
 const [crossing,...location]=query.split(',');if(!location.length)return [];
 const parts=crossing.split(/\s+(?:&|and|at|@)\s+/i).map(x=>x.trim());
 if(parts.length!==2||parts.some(x=>!x))return [];
 return parts.map(part=>[part,...location.map(x=>x.trim())].join(', '));
}
export async function lookupIncident(query,key,fetcher=fetch){
 async function search(q,types){
  const res=await fetcher(geocodeURL(q,key,types),{headers:{'User-Agent':'GBA-MapLookup/1.0','Origin':'https://gba-network.vercel.app','Referer':'https://gba-network.vercel.app/'},cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(!res.ok){const err=new Error(res.status===401||res.status===403?'MapTiler rejected the API key. Check its settings in MapTiler and Vercel.':res.status===429?'MapTiler request quota reached. Try again later.':'Address search unavailable.');err.status=res.status===429?503:502;throw err}
  return incidentResults(await res.json());
 }
 const roads=intersectionRoadQueries(query);
 const results=await search(query,INCIDENT_TYPES);
 if(results.length)return {results,intersectionFallback:roads.length>0};
 if(roads.length){
  const matches=(await Promise.all(roads.map(q=>search(q,['road'])))).flat();
  const unique=Array.from(new Map(matches.map(m=>[m.longitude+','+m.latitude,m])).values());
  return {results:unique.slice(0,8),intersectionFallback:unique.length>0};
 }
 return {results:[],intersectionFallback:false};
}
