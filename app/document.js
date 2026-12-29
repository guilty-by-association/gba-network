'use client';
import {useEffect,useRef,useState} from 'react';
import {MediaCard} from './media-library';
import {documentBlocks,serializeBlocks,moveBlock} from '../lib/document-blocks.mjs';

function safeLink(s){try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}}
function Inline({text}){
 const parts=text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\(https:\/\/[^\s)]+\)|https:\/\/[^\s<>]+)/g);
 return parts.map((part,i)=>{
  const link=part.match(/^\[([^\]]+)\]\((https:\/\/[^\s)]+)\)$/);
  if(link&&safeLink(link[2]))return <a key={i} href={safeLink(link[2])} target="_blank" rel="noopener noreferrer">{link[1]}</a>;
  if(part.startsWith('https://')){const url=part.replace(/[.,;!?]+$/,'');if(safeLink(url))return <a key={i} href={safeLink(url)} target="_blank" rel="noopener noreferrer">{part}</a>}
  if(part.startsWith('**')&&part.endsWith('**')&&part.length>4)return <strong key={i}>{part.slice(2,-2)}</strong>;
  if(part.startsWith('*')&&part.endsWith('*')&&part.length>2)return <em key={i}>{part.slice(1,-1)}</em>;
  return <span key={i}>{part}</span>
 })
}
function TextBody({body=''}){return body.split('\n').map((line,i)=>{
 if(!line.trim())return <div className="doc-space" key={i}/>;
 if(line.startsWith('### '))return <h4 key={i}><Inline text={line.slice(4)}/></h4>;
 if(line.startsWith('## '))return <h3 key={i}><Inline text={line.slice(3)}/></h3>;
 if(line.startsWith('# '))return <h2 key={i}><Inline text={line.slice(2)}/></h2>;
 if(line.startsWith('> '))return <blockquote key={i}><Inline text={line.slice(2)}/></blockquote>;
 if(line.startsWith('- '))return <p className="doc-bullet" key={i}>• <Inline text={line.slice(2)}/></p>;
 return <p key={i}><Inline text={line}/></p>
 })}
export function DocumentBody({body='',attachments=[]}){const media=new Map(attachments.map(x=>[x.id,x]));return <div className="document-body">{documentBlocks(body).map((block,i)=>block.type==='media'?(media.has(block.mediaId)?<div className="inline-media" key={i}><MediaCard item={media.get(block.mediaId)}/></div>:null):<div className="doc-paragraph" key={i}><TextBody body={block.text}/></div>)}</div>}
export default function DocumentEditor({value,onChange,attachments=[]}){
 const seq=useRef(0),make=b=>({...b,key:++seq.current}),parse=v=>{const b=documentBlocks(v).map(make);return b.length?b:[make({type:'text',text:''})]};
 const [blocks,setBlocks]=useState(()=>parse(value)),[preview,setPreview]=useState(false),[active,setActive]=useState(null),[mediaId,setMediaId]=useState('');const refs=useRef({}),last=useRef(value),dragging=useRef(null);
 useEffect(()=>{if(value!==last.current){last.current=value;setBlocks(parse(value));setActive(null)}},[value]);
 const commit=next=>{const out=serializeBlocks(next);if(out.length>12000)return;last.current=out;setBlocks(next);onChange(out)};
 const update=(key,text)=>commit(blocks.map(b=>b.key===key?{...b,text}:b));
 const choose=()=>blocks.find(b=>b.key===active&&b.type==='text')||blocks.findLast(b=>b.type==='text');
 const format=(a,b='',fallback='Text')=>{const block=choose();if(!block)return;const el=refs.current[block.key],start=el?.selectionStart??block.text.length,end=el?.selectionEnd??start,selection=block.text.slice(start,end)||fallback;update(block.key,block.text.slice(0,start)+a+selection+b+block.text.slice(end));requestAnimationFrame(()=>{el?.focus();el?.setSelectionRange(start+a.length,start+a.length+selection.length)})};
 const add=(after,type,id)=>{const next=[...blocks],pos=after===null?next.length:next.findIndex(b=>b.key===after)+1;const newBlock=make(type==='media'?{type,mediaId:id}:{type:'text',text:''});next.splice(pos,0,newBlock);commit(next);if(type==='text')requestAnimationFrame(()=>refs.current[newBlock.key]?.focus())};
 const insertMedia=()=>{if(!attachments.some(x=>x.id===mediaId))return;const block=choose(),el=block&&refs.current[block.key];if(block&&el&&active===block.key){const index=blocks.indexOf(block),position=el.selectionEnd;const before=block.text.slice(0,position),after=block.text.slice(position),next=[...blocks];next.splice(index,1,...(before?[{...block,text:before}]:[]),make({type:'media',mediaId}),make({type:'text',text:after}));commit(next);setActive(null)}else add(null,'media',mediaId);setMediaId('')};
 const assets=new Map(attachments.map(x=>[x.id,x]));
 return <section className="document-editor"><div className="document-toolbar">
 <button className={!preview?'selected':''} type="button" onClick={()=>setPreview(false)}>Write</button><button className={preview?'selected':''} type="button" onClick={()=>setPreview(true)}>Preview</button>
 {!preview&&<><span className="tool-sep"/><button type="button" title="Bold" onMouseDown={e=>e.preventDefault()} onClick={()=>format('**','**')}><strong>B</strong></button><button type="button" title="Italic" onMouseDown={e=>e.preventDefault()} onClick={()=>format('*','*')}><em>I</em></button><button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>format('## ','','Section Heading')}>H2</button><button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>format('- ','','List Item')}>• List</button><button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>format('> ','','Quotation')}>Quote</button><button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>{const url=prompt('Enter a Public HTTPS Source URL');if(url&&safeLink(url))format('[',']('+url+')','Source')}}>Link</button></>}
 <span className="mono editor-count">{value.length.toLocaleString()} / 12,000</span></div>
 {!preview&&<div className="document-insert"><select aria-label="Attachment to insert" value={mediaId} onChange={e=>setMediaId(e.target.value)}><option value="">Choose attached media</option>{attachments.map(m=><option key={m.id} value={m.id}>{m.title}</option>)}</select><button className="outline" type="button" disabled={!mediaId} onClick={insertMedia}>Insert media</button><button type="button" className="plain" onClick={()=>add(active,'text')}>+ Text</button></div>}
 <div className="document-canvas">{preview?<DocumentBody body={value} attachments={attachments}/>:<div className="writing-blocks">{blocks.map((block,i)=><div className="writing-block" key={block.key} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const from=blocks.findIndex(b=>b.key===dragging.current);commit(moveBlock(blocks,from,i));dragging.current=null}}>
 <div className="block-controls"><span draggable onDragStart={e=>{dragging.current=block.key;e.dataTransfer.setData('text/plain',String(block.key));e.dataTransfer.effectAllowed='move'}} title="Drag to reorder" className="block-grip">⠿</span><span>{block.type==='media'?'Media':'Text'}</span><button type="button" title="Move block up" aria-label={'Move block '+(i+1)+' up'} disabled={i===0} onClick={()=>commit(moveBlock(blocks,i,i-1))}>↑</button><button type="button" title="Move block down" aria-label={'Move block '+(i+1)+' down'} disabled={i===blocks.length-1} onClick={()=>commit(moveBlock(blocks,i,i+1))}>↓</button><button type="button" aria-label={'Remove block '+(i+1)} onClick={()=>{const next=blocks.filter(b=>b.key!==block.key);commit(next.length?next:[make({type:'text',text:''})])}}>×</button></div>
 {block.type==='text'?<textarea aria-label={'Article text block '+(i+1)} ref={el=>{refs.current[block.key]=el}} value={block.text} onFocus={()=>setActive(block.key)} onChange={e=>update(block.key,e.target.value)} rows={Math.max(3,Math.min(24,block.text.split('\n').length+2+Math.floor(block.text.length/85)))} placeholder="Write here…" spellCheck/>:assets.has(block.mediaId)?<MediaCard item={assets.get(block.mediaId)}/>:<p className="missing-media">Attachment unavailable. Remove or reattach it.</p>}
 <button className="block-add" type="button" onClick={()=>add(block.key,'text')}>+ Text below</button></div>)}</div>}</div></section>
}
