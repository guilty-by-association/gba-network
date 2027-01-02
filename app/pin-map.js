'use client';
import {markerColor} from '../lib/group-marker-colors.mjs';
import {useEffect,useRef,useState} from 'react';
import {feature} from 'topojson-client';
import world from 'world-atlas/countries-110m.json';
import 'leaflet/dist/leaflet.css';
import {resolvePreview,previewUrl} from '../lib/record-preview.mjs';
import {PreviewMedia} from './record-preview';
import {streetViewUrl} from '../lib/street-view.mjs';
const attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const tileKey=process.env.NEXT_PUBLIC_MAPTILER_TILE_KEY;
const streetKey=process.env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY;
const zoomLimit=mode=>mode==='satellite'?(tileKey?22:8):19;
const satelliteAttribution='Imagery: <a href="https://earthdata.nasa.gov">NASA GIBS</a>';
export default function PinMap({pins=[],editor=false,active=false,draft=null,selectedId=null,onPick,onSelect,onReport,focusId,focusPoint,onGraph,reports=[],gallery=[],preview}){
 const host=useRef(null),map=useRef(null),Lref=useRef(null),layer=useRef(null),tiles=useRef(null);
 const [streetMode,setStreetMode]=useState(false),[streetPoint,setStreetPoint]=useState(null);
 const callback=useRef({active,onPick,onSelect,onReport,onGraph,streetMode});callback.current={active,onPick,onSelect,onReport,onGraph,streetMode};
 const streetUrl=streetViewUrl(streetKey,streetPoint);
 const openStreet=point=>{if(!map.current)return;if(map.current.getZoom()<12){map.current.setView([point.latitude,point.longitude],15);return}map.current.closePopup();setStreetPoint(point)};
 const openStreetRef=useRef(openStreet);openStreetRef.current=openStreet;
 const markers=useRef(new Map());const [search,setSearch]=useState('');const matches=pins.filter(p=>[p.label,p.name,p.description,p.report_title].join(' ').toLowerCase().includes(search.toLowerCase().trim()));
 const [ready,setReady]=useState(false),[mode,setMode]=useState('road'),[zoom,setZoom]=useState(2),[error,setError]=useState(false);
 useEffect(()=>{
  let cancelled=false;
  import('leaflet').then(mod=>{
   if(cancelled||!host.current)return;
   const L=mod.default||mod;Lref.current=L;
   const m=L.map(host.current,{minZoom:2,maxZoom:22,worldCopyJump:false,maxBounds:[[-85,-180],[85,180]],maxBoundsViscosity:.85}).setView([25,0],2);
   map.current=m;m.createPane('fallback');m.getPane('fallback').style.zIndex=190;
   L.geoJSON(feature(world,world.objects.countries),{pane:'fallback',interactive:false,style:{color:'#8c9e9e',weight:1,fillColor:'#d3ddd3',fillOpacity:1}}).addTo(m);
   layer.current=L.layerGroup().addTo(m);
   m.on('zoomend',()=>setZoom(m.getZoom()));
   if(editor)m.on('click',e=>{if(callback.current.active)callback.current.onPick?.({latitude:e.latlng.lat,longitude:e.latlng.lng})});
   else m.on('click',e=>{if(callback.current.streetMode)openStreetRef.current({latitude:e.latlng.lat,longitude:e.latlng.lng})});
   setReady(true);setTimeout(()=>{if(!cancelled)m.invalidateSize()},100);
  });
  return()=>{cancelled=true;map.current?.remove();map.current=null;layer.current=null;tiles.current=null;Lref.current=null}
 },[editor]);
 useEffect(()=>{
  if(!ready||!map.current||!Lref.current)return;
  if(tiles.current)map.current.removeLayer(tiles.current);setError(false);
  const satellite=mode==='satellite';const ceiling=zoomLimit(mode);map.current.setMaxZoom(ceiling);if(map.current.getZoom()>ceiling)map.current.setZoom(ceiling);
  const l=Lref.current.tileLayer(satellite&&tileKey?'https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.jpg?key='+encodeURIComponent(tileKey):satellite?'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_NextGeneration/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg':'https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
  attribution:satellite&&tileKey?'&copy; <a href="https://www.maptiler.com/copyright/">MapTiler</a> &copy; OpenStreetMap contributors':satellite?satelliteAttribution:attribution,maxZoom:ceiling,maxNativeZoom:satellite?(tileKey?22:8):19,detectRetina:!!(satellite&&tileKey),crossOrigin:satellite&&tileKey?'anonymous':false,minZoom:2,noWrap:true,className:'gba-map-color'});
  l.on('tileerror',()=>setError(true));l.on('tileload',()=>setError(false));l.addTo(map.current);tiles.current=l
 },[ready,mode]);
 useEffect(()=>{
  if(!ready||!layer.current||!Lref.current)return;const L=Lref.current;
  layer.current.clearLayers();markers.current.clear();
  const icon=(selected=false,color='#ffffff')=>L.divIcon({className:selected?'standalone-pin standalone-pin-selected':'standalone-pin',html:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 32" width="20" height="27" aria-hidden="true"><path d="M12 1.5C6 1.5 1.5 6.2 1.5 12c0 7.1 7.3 14.7 10.5 18.3C15.2 26.7 22.5 19.1 22.5 12 22.5 6.2 18 1.5 12 1.5Z" fill="'+markerColor(color)+'" stroke="#171717" stroke-width="1.7" stroke-linejoin="round"/><circle cx="12" cy="11.8" r="3.5" fill="#171717"/></svg>',iconSize:[20,27],iconAnchor:[10,26]});
  const previewBody=(p,full=false)=>{
   const body=document.createElement('div');body.className='gba-pin-popup';
   if(p.area_marker){const area=document.createElement('small');area.className='pin-label';area.textContent='Approximate incident area';body.append(area)}
   if(p.label){const label=document.createElement('small');label.className='pin-label';label.textContent=p.label;body.append(label)}
   const title=document.createElement('strong');title.textContent=p.name||'Map Pin';body.append(title);
   const chosen=resolvePreview({...p,kind:'pin'},gallery,reports),url=previewUrl(chosen);
   if(url&&chosen.mime?.startsWith('image/')){const image=document.createElement('img');image.src=url;image.alt=chosen.title||'';image.loading='lazy';image.className='pin-preview-photo';body.append(image)}
   else if(url&&chosen.mime?.startsWith('video/')){const video=document.createElement('video');video.src=url+'#t=0.1';video.preload='metadata';video.playsInline=true;video.muted=!full;video.controls=full;video.className='pin-preview-photo';body.append(video)}
   else if(url&&full&&chosen.mime?.startsWith('audio/')){const audio=document.createElement('audio');audio.src=url;audio.controls=true;audio.preload='metadata';audio.className='pin-preview-photo';body.append(audio)}
   if(p.description){const desc=document.createElement('p');desc.textContent=p.description;desc.className='pin-annotation';body.append(desc)}
   if(full&&p.report_id){const button=document.createElement('button');button.textContent='View Report';button.className='outline';button.addEventListener('click',()=>callback.current.onReport?.(p.report_id));body.append(button)}
   if(full&&p.id&&onGraph){const button=document.createElement('button');button.textContent='View Network';button.className='outline';button.addEventListener('click',()=>callback.current.onGraph?.('pin',p.id));body.append(button)}
   return body;
  };
  pins.forEach(p=>{
   if(draft&&selectedId===p.id)return;
   const marker=L.marker([p.latitude,p.longitude],{icon:icon(editor&&selectedId===p.id,p.marker_color),interactive:true,keyboard:true,bubblingMouseEvents:false,alt:p.name||'Map Pin'});
   marker.bindTooltip(previewBody(p),{direction:'top',offset:[0,-24],className:'gba-pin-tooltip'});
   if(editor)marker.on('click',()=>callback.current.onSelect?.(p));
   else marker.bindPopup(previewBody(p,true),{offset:[0,-22],maxWidth:340});
   markers.current.set(p.id,marker);
   layer.current.addLayer(marker)
  });
  if(editor&&draft){
   const marker=L.marker([draft.latitude,draft.longitude],{icon:icon(true,preview?.area_marker?preview.marker_color:null),draggable:active,keyboard:true,bubblingMouseEvents:false,alt:'Selected Pin'});
   marker.bindTooltip(previewBody(preview||{}),{direction:'top',offset:[0,-24],className:'gba-pin-tooltip'});
   marker.on('dragend',()=>{const l=marker.getLatLng();callback.current.onPick?.({latitude:l.lat,longitude:l.lng})});
   layer.current.addLayer(marker)
  }
 },[ready,pins,editor,draft,selectedId,active,reports,gallery,preview]);
 useEffect(()=>{if(ready&&focusPoint)map.current?.setView([focusPoint.latitude,focusPoint.longitude],Math.max(12,map.current.getZoom()))},[ready,focusPoint]);
 useEffect(()=>{if(ready&&focusId){const p=pins.find(x=>x.id===focusId);if(p){map.current?.setView([p.latitude,p.longitude],Math.max(10,map.current.getZoom()));markers.current.get(p.id)?.openPopup()}}},[ready,focusId]);
 const focus=p=>{setStreetPoint(null);map.current?.setView([p.latitude,p.longitude],Math.max(8,map.current.getZoom()));markers.current.get(p.id)?.openPopup();if(editor)callback.current.onSelect?.(p)};
 const changeMode=m=>{setStreetMode(false);setStreetPoint(null);setMode(m)};
 const toggleStreet=()=>{if(streetMode){setStreetMode(false);setStreetPoint(null)}else{setStreetMode(true);setStreetPoint(null);map.current?.closePopup()}};
 const reset=()=>{setStreetPoint(null);setStreetMode(false);map.current?.setView([25,0],2)};
 return <section className="atlas pin-atlas"><div className="atlas-toolbar"><span className="mono">Map</span><div className="atlas-modes">{['road','satellite'].map(m=><button type="button" key={m} aria-pressed={!streetMode&&mode===m} className={!streetMode&&mode===m?'selected':''} onClick={()=>changeMode(m)}>{m==='road'?'Map':'Satellite'}</button>)}{!editor&&streetKey&&<button type="button" aria-pressed={streetMode} className={streetMode?'selected':''} onClick={toggleStreet}>Street View</button>}</div><button type="button" className="outline" onClick={reset}>Reset View</button></div>
 <div className={'atlas-map '+(editor&&active||streetMode&&!streetUrl?'map-picking':'')}><div ref={host} className="leaflet-host" aria-label={editor?'Map Pin Editor':'Community Incident Map'} inert={!!streetUrl}/>{error&&!streetUrl&&<div className="tile-message">{mode==='satellite'?'Satellite imagery unavailable. Switch to Map or try again.':'Map Imagery Unavailable. Regional Outlines Remain Visible.'}</div>}
 {streetMode&&!streetUrl&&<div className="street-select"><span>{zoom<12?'Zoom in to choose a street.':'Click a street to open Street View.'}</span>{zoom>=12&&<button type="button" className="outline" onClick={()=>{const c=map.current?.getCenter();if(c)openStreet({latitude:c.lat,longitude:c.lng})}}>View map center</button>}</div>}
 {streetUrl&&<div className="street-panel"><div className="street-bar"><span>Street View</span><button type="button" className="outline" onClick={()=>setStreetPoint(null)}>Choose another location ×</button></div><iframe title="Google Street View panorama" src={streetUrl} referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/><div className="street-note">No imagery? Choose another nearby street.</div></div>}</div>
 {!editor&&<div className="pin-index"><label htmlFor="pin-search">Marker Index</label><input id="pin-search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search marker names, descriptions or reports"/><span className="mono">{matches.length} Results</span><div className="pin-results">{matches.map(p=><button className="map-result" key={p.id} onClick={()=>focus(p)}>{p.label&&<small>{p.label}</small>}<PreviewMedia item={resolvePreview({...p,kind:'pin'},gallery,reports)} compact/><strong>{p.name||'Map Pin'}</strong>{p.description&&<small>{p.description}</small>}{p.report_title&&<small>{p.report_title}</small>}</button>)}{!matches.length&&<p>No matching markers.</p>}</div></div>}
 <div className="atlas-caption"><span>{pins.length} {pins.length===1?'Pin':'Pins'}</span>{mode==='satellite'&&<span>{tileKey?'MapTiler satellite imagery':'NASA satellite imagery · high-resolution tiles not configured'}</span>}<span>{streetUrl?'Google Street View':`Zoom ${zoom}/${zoomLimit(mode)}`}</span></div></section>
}
