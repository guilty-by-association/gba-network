'use client';
import {useEffect,useState} from 'react';
import {DirectoryThumbnail,DirectoryConnections,relationshipNodes} from './archive-editor';
import {relationshipEdges,generalizeIncidentPoint,incidentAreaTextAllowed} from '../lib/network-graph.mjs';
import PinMap from './pin-map';
import {PreviewMedia} from './record-preview';
import {pinThumbnailAllowed,pinThumbnailTextAllowed} from '../lib/record-preview.mjs';
export default function PinEditor({request,perform,busy,reports=[],media=[],workspace={folders:[],networks:[],pins:[],networkLinks:[]},onOpenRecord,initialId=''}){
 const [pins,setPins]=useState([]),[active,setActive]=useState(false),[selected,setSelected]=useState(null),[draft,setDraft]=useState(null),[error,setError]=useState(''),[name,setName]=useState(''),[labelId,setLabelId]=useState(''),[labels,setLabels]=useState([]),[labelEdit,setLabelEdit]=useState(''),[labelName,setLabelName]=useState(''),[description,setDescription]=useState(''),[reportId,setReportId]=useState(''),[previewId,setPreviewId]=useState(null),[attest,setAttest]=useState(false),[location,setLocation]=useState(''),[results,setResults]=useState([]),[focusPoint,setFocusPoint]=useState(null),[searching,setSearching]=useState(false);
 const [areaMarker,setAreaMarker]=useState(false);
 const [thumbnailFile,setThumbnailFile]=useState(null),[thumbnailUrl,setThumbnailUrl]=useState(''),[fileKey,setFileKey]=useState(0);
 const resetUpload=()=>{setThumbnailFile(null);setFileKey(k=>k+1)};
 useEffect(()=>{if(!thumbnailFile){setThumbnailUrl('');return}const url=URL.createObjectURL(thumbnailFile);setThumbnailUrl(url);return()=>URL.revokeObjectURL(url)},[thumbnailFile]);
 const thumbnailOptions=media.filter(m=>pinThumbnailAllowed(m)&&(m.scope!=='thumbnail'||m.id===selected?.preview_media_id));
 const load=async(focus=initialId)=>{try{const r=await request('/api/admin/map-pins');setPins(r.pins||[]);setLabels(r.labels||[]);const match=(r.pins||[]).find(p=>p.id===focus);if(match){select(match);setFocusPoint({latitude:match.latitude,longitude:match.longitude})}}catch(e){setError(e.message)}};
 useEffect(()=>{load()},[]);
 const clear=()=>{setAreaMarker(false);resetUpload();setActive(false);setSelected(null);setDraft(null);setName('');setLabelId('');setDescription('');setReportId('');setPreviewId(null);setAttest(false);setLocation('');setResults([]);setError('')};
 const add=()=>{clear();setActive(true)};
 const select=p=>{setAreaMarker(p.area_marker===true);resetUpload();setSelected(p);setDraft(null);setActive(false);setName(p.name||'');setLabelId(p.label_id||'');setDescription(p.description||'');setReportId(p.report_id||'');setPreviewId(p.preview_media_id||null);setAttest(false)};
 const move=()=>{if(selected){setDraft({latitude:selected.latitude,longitude:selected.longitude});setActive(true)}};
 const savePin=()=>{
  if(areaMarker&&!incidentAreaTextAllowed(name,description,labels.find(l=>l.id===labelId)?.name||'')){setError('Incident areas cannot include personal locations or precise addresses.');return}
  const changed=!!thumbnailFile||previewId!==(selected?.preview_media_id||null);
  if((thumbnailFile||previewId)&&!pinThumbnailTextAllowed(name,description,labels.find(l=>l.id===labelId)?.name||'')){setError('Thumbnails are for public incident records without personal locations.');return}
  if(changed&&(thumbnailFile||previewId)&&!confirm('Use this media as the public marker thumbnail?'))return;
  perform(async()=>{
   let id=previewId;
   if(thumbnailFile){
    const file=thumbnailFile;
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||!file.size||file.size>52428800)throw Error('Choose a JPEG, PNG or WebP image up to 50 MB.');
    const u=await request('/api/admin/media','POST',{title:'Marker thumbnail',caption:'',mime:file.type,size:file.size,scope:'thumbnail',attest:true});
    const res=await fetch(u.uploadUrl,{method:'PUT',headers:{'Content-Type':file.type,'Cache-Control':'max-age=0','x-upsert':'false'},body:file});
    if(!res.ok)throw Error('Thumbnail upload failed.');
    await request('/api/admin/media/finalize','POST',{id:u.id});
    id=u.id;
   }
   const saved=await request('/api/admin/map-pins','POST',{...(selected?{id:selected.id}:{}),latitude:draft.latitude,longitude:draft.longitude,area_marker:areaMarker,label_id:labelId||null,name,description,report_id:reportId||null,attest,...(changed?{preview_media_id:id||null,preview_attest:true}:{})});
   clear();await load(saved.id);
  },'Pin Saved.')
 };
 const pick=point=>{setDraft(point)};
 const place=point=>{const coordinates={latitude:point.latitude,longitude:point.longitude};setDraft(coordinates);setFocusPoint({...coordinates});setError('')};
 const locate=async()=>{const value=location.trim();if(!value)return;setError('');setResults([]);const parts=value.split(/[,\s]+/);if(parts.length===2&&parts.every(x=>/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(x))){const [latitude,longitude]=parts.map(Number);if(Math.abs(latitude)>85||Math.abs(longitude)>180){setError('Invalid coordinates.');return}place({latitude,longitude});return}
 setSearching(true);try{const r=await request('/api/admin/place-search','POST',{query:value});const found=r.results||[];if(found.length===1&&!r.intersectionFallback){place(found[0]);setLocation('')}else{setResults(found);if(r.intersectionFallback)setError('Select a nearby match, then position the pin at the intersection.');else if(!found.length)setError('No matching location. Add a city or postal code, or enter coordinates.')}}catch(e){setError(e.message)}finally{setSearching(false)}};

 return <section className="pin-editor"><div className="line pin-editor-heading"><div><h2>Map Editor</h2></div><button type="button" className="primary" onClick={add}>+ Add Pin</button></div>
 <details className="pin-label-manager"><summary>Manage Labels</summary><div className="line"><select aria-label="Label to edit" value={labelEdit} onChange={e=>{setLabelEdit(e.target.value);setLabelName(labels.find(l=>l.id===e.target.value)?.name||'')}}><option value="">Create label</option>{labels.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select><input aria-label="Label name" placeholder="Label name" maxLength={100} value={labelName} onChange={e=>setLabelName(e.target.value)}/><button className="outline" disabled={busy||!labelName.trim()} onClick={()=>perform(async()=>{const r=await request('/api/admin/pin-labels','POST',{id:labelEdit||undefined,name:labelName});const fresh=await request('/api/admin/map-pins');setLabels(fresh.labels||[]);setPins(fresh.pins||[]);if(active)setLabelId(r.id);setLabelEdit('');setLabelName('')},'Label saved.')}>{labelEdit?'Rename':'Create'}</button></div></details>
 <div className="pin-actionbar"><span role="status">{active?(draft?'Drag the marker or click a new point.':'Zoom in and click the map to place a marker.'):selected?'Pin selected.':'Choose Add Pin or select a saved marker.'}</span><div className="pin-actions">{selected&&!active&&<><button className="outline" onClick={move}>Edit / Move Pin</button><button className="outline" disabled={busy} onClick={()=>{if(confirm('Delete this marker?'))perform(async()=>{await request('/api/admin/map-pins','DELETE',{id:selected.id});clear();await load()},'Pin Deleted.')}}>Delete Pin</button></>}{active&&<><button className="outline" onClick={clear}>Cancel</button><button className="primary" disabled={!draft||!name.trim()||!attest||busy} onClick={savePin}>Save Pin</button></>}</div></div>
 {(active||selected)&&<div className="pin-fields"><label>Label (optional)<select value={labelId} disabled={!active} onChange={e=>setLabelId(e.target.value)}><option value="">No label</option>{labels.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label><label>Marker Name<input maxLength={180} value={name} disabled={!active} onChange={e=>setName(e.target.value)}/></label><label>Marker Annotation<textarea maxLength={3000} value={description} disabled={!active} onChange={e=>setDescription(e.target.value)} rows={2}/></label><label className="check"><input type="checkbox" checked={areaMarker} disabled={!active} onChange={e=>setAreaMarker(e.target.checked)}/>Incident area (approximate location, eligible for People connections)</label>{active&&areaMarker&&<small>Saving rounds the marker to an area of roughly 10 km, not an exact address.</small>}<label>Associated Report<select value={reportId} disabled={!active} onChange={e=>setReportId(e.target.value)}><option value="">No Report</option>{reports.map(r=><option key={r.id} value={r.id}>{r.title} {r.published?'':'(Draft)'}</option>)}</select></label>{active&&<section className="pin-thumbnail-form" aria-label="Marker thumbnail">
 <h3>Marker Thumbnail</h3>
 <div className="pin-thumbnail-upload"><span className="directory-thumbnail-sample">{thumbnailUrl?<img className="record-thumbnail" src={thumbnailUrl} alt="Selected thumbnail"/>:<PreviewMedia item={thumbnailOptions.find(m=>m.id===previewId)} compact/>}</span><label>Upload Thumbnail<input key={fileKey} aria-label="Upload Thumbnail" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{const file=e.target.files[0];if(file){setThumbnailFile(file);setPreviewId(null)}}}/></label>{thumbnailFile&&<button type="button" className="outline" disabled={busy} onClick={resetUpload}>Remove upload</button>}</div>
 <label>Choose existing media (optional)<select value={thumbnailFile?'':previewId||''} disabled={busy} onChange={e=>{resetUpload();setPreviewId(e.target.value||null)}}><option value="">No thumbnail</option>{previewId&&!thumbnailOptions.some(m=>m.id===previewId)&&!thumbnailFile&&<option value={previewId}>Current thumbnail</option>}{thumbnailOptions.map(m=><option key={m.id} value={m.id}>{m.title}{m.scope==='library'&&!m.published?' · Library':''}</option>)}</select></label>
 </section>}{active&&<label className="check"><input type="checkbox" checked={attest} onChange={e=>setAttest(e.target.checked)}/>This marks a public incident, not a private residence or personal location, and meets editorial standards.</label>}</div>}
 {active&&<section className="pin-location"><div className="line"><input aria-label="Address or coordinates" value={location} onChange={e=>setLocation(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();locate()}}} placeholder="Address, street, area or latitude, longitude"/><button type="button" className="outline" disabled={searching||!location.trim()} onClick={locate}>{searching?'Locating…':'Set Pin'}</button></div>{results.map((x,i)=><button className="map-result" key={i} onClick={()=>{place(x);setResults([]);setLocation('')}}><strong>{x.name}</strong><small>{x.label}</small></button>)}</section>}
 {selected&&!active&&<DirectoryThumbnail key={selected.id+':'+(selected.preview_media_id||'')} kind="pin" entry={selected} media={media} busy={busy} request={request} perform={perform} onSaved={id=>{setSelected(p=>({...p,preview_media_id:id}));setPreviewId(id);setPins(ps=>ps.map(p=>p.id===selected.id?{...p,preview_media_id:id}:p))}}/>}
 <PinMap reports={reports} gallery={media.map(m=>m.ready&&(['library','thumbnail'].includes(m.scope))?{...m,published:true}:m)} preview={{area_marker:areaMarker,label:labels.find(l=>l.id===labelId)?.name||'',name,description,report_id:reportId,preview_media_id:previewId}} focusPoint={focusPoint} pins={pins} editor active={active} selectedId={selected?.id} draft={draft&&areaMarker?generalizeIncidentPoint(draft.latitude,draft.longitude):draft} onPick={pick} onSelect={p=>{if(!active)select(p)}}/>
 {selected&&!active&&<DirectoryConnections kind="pin" key={selected.id} entry={selected} nodes={relationshipNodes(workspace,reports,media)} edges={relationshipEdges(workspace.networkLinks,reports,workspace.pins)} request={request} perform={perform} busy={busy} onOpen={k=>onOpenRecord?.(...k.split(':'))}/> }
 {error&&<p role="alert">{error}</p>}
 </section>
}
