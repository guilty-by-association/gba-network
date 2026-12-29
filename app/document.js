'use client';
import {useRef,useState} from 'react';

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
export function DocumentBody({body=''}){return <div className="document-body">{body.split('\n').map((line,i)=>{
 if(!line.trim())return <div className="doc-space" key={i}/>;
 if(line.startsWith('### '))return <h4 key={i}><Inline text={line.slice(4)}/></h4>;
 if(line.startsWith('## '))return <h3 key={i}><Inline text={line.slice(3)}/></h3>;
 if(line.startsWith('# '))return <h2 key={i}><Inline text={line.slice(2)}/></h2>;
 if(line.startsWith('> '))return <blockquote key={i}><Inline text={line.slice(2)}/></blockquote>;
 if(line.startsWith('- '))return <p className="doc-bullet" key={i}>• <Inline text={line.slice(2)}/></p>;
 return <p key={i}><Inline text={line}/></p>
 })}</div>}
export default function DocumentEditor({value,onChange}){
 const editor=useRef(null),[preview,setPreview]=useState(false);
 const insert=(a,b='',fallback='Text')=>{const el=editor.current;if(!el)return;const start=el.selectionStart,end=el.selectionEnd,selection=value.slice(start,end)||fallback;onChange(value.slice(0,start)+a+selection+b+value.slice(end));requestAnimationFrame(()=>{el.focus();el.setSelectionRange(start+a.length,start+a.length+selection.length)})};
 return <section className="document-editor"><div className="document-toolbar">
 <button className={!preview?'selected':''} type="button" onClick={()=>setPreview(false)}>Edit</button><button className={preview?'selected':''} type="button" onClick={()=>setPreview(true)}>Preview</button>
 {!preview&&<><span className="tool-sep"/><button type="button" title="Bold" onClick={()=>insert('**','**')}><strong>B</strong></button><button type="button" title="Italic" onClick={()=>insert('*','*')}><em>I</em></button><button type="button" onClick={()=>insert('## ','','Section Heading')}>H2</button><button type="button" onClick={()=>insert('- ','','List Item')}>• List</button><button type="button" onClick={()=>insert('> ','','Quotation')}>Quote</button><button type="button" onClick={()=>{const url=prompt('Enter a Public HTTPS Source URL');if(url&&safeLink(url))insert('[',']('+url+')','Source')}}>Link</button></>}
 <span className="mono editor-count">{value.length.toLocaleString()} / 12,000</span></div>
 <div className="document-canvas">{preview?<DocumentBody body={value}/>:<textarea aria-label="Article Document" ref={editor} value={value} onChange={e=>onChange(e.target.value)} maxLength={12000} placeholder="Begin writing your report…" spellCheck required/>}</div></section>
}
