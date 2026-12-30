'use client';
import {previewUrl} from '../lib/record-preview.mjs';
export function PreviewMedia({item,compact=false}){
 const url=previewUrl(item);if(!url)return null;
 if(item.mime?.startsWith('image/'))return <img className={compact?'record-thumbnail':'record-preview-media'} src={url} loading="lazy" alt={compact?'':item.title||'Preview'}/>;
 if(item.mime?.startsWith('video/'))return <video className={compact?'record-thumbnail':'record-preview-media'} src={url+'#t=0.1'} preload="metadata" muted={compact} controls={!compact} playsInline/>;
 if(item.mime?.startsWith('audio/'))return compact?<span className="record-thumbnail audio-thumbnail" aria-label="Audio">♫</span>:<audio className="record-preview-media" controls preload="metadata" src={url}/>;
 return null;
}
export function PreviewPicker({media=[],value,onChange,disabled=false,label="Preview media (optional)",thumbnailOnly=false}){
 const options=media.filter(m=>m.ready&&m.published&&(!thumbnailOnly||/^(image|video)\//.test(m.mime||""))),selected=options.find(m=>m.id===value);
 return <div className="record-preview-picker"><label>{label}<select disabled={disabled} value={value||''} onChange={e=>onChange(e.target.value||null)}><option value="">No preview</option>{value&&!selected&&<option value={value}>Unavailable / not public</option>}{options.map(m=><option key={m.id} value={m.id}>{m.title}</option>)}</select></label>{selected&&<PreviewMedia item={selected} compact={thumbnailOnly}/>}<small>Choose from published Gallery media.</small></div>;
}
