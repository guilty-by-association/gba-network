'use client';
import {useEffect,useState} from 'react';
import PinMap from './pin-map';
export default function PinEditor({request,perform,busy,reports=[]}){
 const [pins,setPins]=useState([]),[active,setActive]=useState(false),[selected,setSelected]=useState(null),[draft,setDraft]=useState(null),[error,setError]=useState(''),[name,setName]=useState(''),[description,setDescription]=useState(''),[reportId,setReportId]=useState(''),[attest,setAttest]=useState(false);
 const load=async()=>{try{const r=await request('/api/admin/map-pins');setPins(r.pins||[])}catch(e){setError(e.message)}};
 useEffect(()=>{load()},[]);
 const clear=()=>{setActive(false);setSelected(null);setDraft(null);setName('');setDescription('');setReportId('');setAttest(false)};
 const add=()=>{clear();setActive(true)};
 const select=p=>{setSelected(p);setDraft(null);setActive(false);setName(p.name||'');setDescription(p.description||'');setReportId(p.report_id||'');setAttest(false)};
 const move=()=>{if(selected){setDraft({latitude:selected.latitude,longitude:selected.longitude});setActive(true)}};
 const pick=point=>{setDraft(point)};
 return <section className="pin-editor"><div className="line pin-editor-heading"><div><h2>Map Editor</h2><p className="note">Name public incident markers and optionally associate a report.</p></div><button type="button" className="primary" onClick={add}>+ Add Pin</button></div>
 <div className="pin-actionbar"><span role="status">{active?(draft?'Drag the blue marker or click a new point.':'Zoom in and click the map to place a marker.'):selected?'Pin selected.':'Choose Add Pin or select a saved marker.'}</span><div className="pin-actions">{selected&&!active&&<><button className="outline" onClick={move}>Edit / Move Pin</button><button className="outline" disabled={busy} onClick={()=>{if(confirm('Delete this marker?'))perform(async()=>{await request('/api/admin/map-pins','DELETE',{id:selected.id});clear();await load()},'Pin Deleted.')}}>Delete Pin</button></>}{active&&<><button className="outline" onClick={clear}>Cancel</button><button className="primary" disabled={!draft||!name.trim()||!attest||busy} onClick={()=>perform(async()=>{await request('/api/admin/map-pins','POST',{...(selected?{id:selected.id}:{}),latitude:draft.latitude,longitude:draft.longitude,name,description,report_id:reportId||null,attest});clear();await load()},'Pin Saved.')}>Save Pin</button></>}</div></div>
 {(active||selected)&&<div className="pin-fields"><label>Marker name<input maxLength={180} value={name} disabled={!active} onChange={e=>setName(e.target.value)}/></label><label>Annotation<textarea maxLength={1000} value={description} disabled={!active} onChange={e=>setDescription(e.target.value)} rows={2}/></label><label>Associated Report<select value={reportId} disabled={!active} onChange={e=>setReportId(e.target.value)}><option value="">No Report</option>{reports.map(r=><option key={r.id} value={r.id}>{r.title} {r.published?'':'(Draft)'}</option>)}</select></label>{active&&<label className="check"><input type="checkbox" checked={attest} onChange={e=>setAttest(e.target.checked)}/>This marks a public incident, not a private residence or personal location, and meets editorial standards.</label>}</div>}
 <PinMap pins={pins} editor active={active} selectedId={selected?.id} draft={draft} onPick={pick} onSelect={p=>{if(!active)select(p)}}/>
 {error&&<p role="alert">{error}</p>}
 </section>
}
