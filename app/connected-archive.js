'use client';
import {useEffect,useMemo,useState,useRef} from 'react';
import {MediaCard} from './media-library';
const labelFor={folder:'Folder',report:'Report',media:'Gallery',pin:'Incident Map',network:'Network'};
const key=(kind,id)=>kind+':'+id;
function getItems(data,records){return [
 ...data.folders.map(x=>({...x,kind:'folder',title:x.name,folderKind:x.kind})),
 ...records.map(x=>({...x,kind:'report'})),
 ...data.gallery.map(x=>({...x,kind:'media'})),
 ...data.pins.map(x=>({...x,kind:'pin',title:x.name||'Incident Marker'}))
]}
export function ArchiveDirectory({data,records,onOpen,initialId}){
 const [id,setId]=useState(initialId||''),[query,setQuery]=useState('');const items=getItems(data,records);const folders=data.folders;
 useEffect(()=>{const q=sessionStorage.getItem('gba-dir-search');if(q!==null){setQuery(q);sessionStorage.removeItem('gba-dir-search')}},[]);
 const current=folders.find(x=>x.id===id);const ancestors=[];let x=current;while(x&&!ancestors.some(a=>a.id===x.id)){ancestors.unshift(x);x=folders.find(f=>f.id===x.parent_id)}
 const q=query.trim().toLowerCase();const linked=(data.folderLinks||[]).filter(l=>l.folder_id===id).map(l=>({...items.find(x=>x.kind===l.target_kind&&x.id===l.target_id),linkLabel:l.label})).filter(x=>x.id);
 const children=folders.filter(x=>q?(x.name+' '+x.description).toLowerCase().includes(q):(x.parent_id||'')===id);
 const entries=q?items.filter(x=>x.kind!=='folder'&&(x.title+' '+(x.summary||x.caption||x.description||'')).toLowerCase().includes(q)):id?[...records.filter(x=>x.folder_id===id).map(x=>({...x,kind:'report'})),...linked]:[];
 const distinct=[...new Map(entries.map(x=>[key(x.kind,x.id),x])).values()];
 return <section className="archive-browser"><div className="archive-breadcrumb"><button onClick={()=>{setId('');setQuery('')}}>Directory</button>{ancestors.map(a=><button key={a.id} onClick={()=>{setId(a.id);setQuery('')}}> / {a.name}</button>)}</div>
 <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search folders and archive records" aria-label="Search Directory"/>
 {current&&!q&&<div className="archive-folder-head"><h2>{current.name}</h2><p>{current.description}</p>{current.source_url&&<a href={current.source_url} target="_blank" rel="noreferrer">Public Source ↗</a>}</div>}
 <div className="archive-list">{children.map(f=><button key={f.id} className="archive-entry" onClick={()=>{setId(f.id);setQuery('')}}><span className="folder-symbol">▰</span><span><strong>{f.name}</strong><small>{f.kind==='public-role'?'Public professional record':f.kind==='topic'?'Topic':'Organization'} · {folders.filter(x=>x.parent_id===f.id).length} folders</small></span><span>›</span></button>)}
 {distinct.map(x=><button key={key(x.kind,x.id)} className="archive-entry" onClick={()=>onOpen(x.kind,x.id)}><span>{x.kind==='report'?'▤':x.kind==='media'?'▧':'⌖'}</span><span><strong>{x.linkLabel||x.title}</strong><small>{labelFor[x.kind]}</small></span><span>›</span></button>)}
 {!children.length&&!distinct.length&&<p className="note">No records here yet.</p>}</div></section>
}
export function NetworkGraph({data,records,onOpen}){
 const [network,setNetwork]=useState(''),[selected,setSelected]=useState(''),[query,setQuery]=useState('');
 const [moved,setMoved]=useState({}),[camera,setCamera]=useState({x:0,y:0,zoom:1});const drag=useRef(null),svg=useRef(null);
 const n=data.networks.find(x=>x.id===network);const items=getItems(data,records);const rootKey=key('network',network);
 const map=new Map(items.map(x=>[key(x.kind,x.id),x]));
 if(n)map.set(rootKey,{kind:'network',id:n.id,title:n.name,description:n.description});
 const edges=n?[...records.filter(r=>r.network_id===n.id).map(r=>({source:rootKey,target:key('report',r.id),relationship:'Published report',source_url:r.source_url})),...(data.networkLinks||[]).filter(l=>l.network_id===n.id).map(l=>({source:key(l.source_kind,l.source_id),target:key(l.target_kind,l.target_id),relationship:l.relationship,source_url:l.source_url}))].filter(e=>map.has(e.source)&&map.has(e.target)):[];
 const keys=[rootKey,...new Set(edges.flatMap(e=>[e.source,e.target]).filter(k=>k!==rootKey))];
 const levels=new Map([[rootKey,0]]);for(let i=0;i<keys.length;i++)for(const e of edges){if(levels.has(e.source)&&!levels.has(e.target))levels.set(e.target,levels.get(e.source)+1);if(levels.has(e.target)&&!levels.has(e.source))levels.set(e.source,levels.get(e.target)+1)}
 const nodes=keys.map(k=>({k,item:map.get(k),level:levels.get(k)??1}));const byLevel=new Map();for(const node of nodes){if(!byLevel.has(node.level))byLevel.set(node.level,[]);byLevel.get(node.level).push(node)}
 const maxLevel=Math.max(1,...byLevel.keys()),height=Math.max(390,...[...byLevel.values()].map(group=>group.length*98+70)),width=Math.max(740,(maxLevel+1)*225);
 const positions=new Map();for(const [level,group] of byLevel){group.forEach((node,i)=>positions.set(node.k,{x:110+level*(width-220)/maxLevel,y:height*(i+1)/(group.length+1)}))}
 for(const [k,p] of Object.entries(moved))if(positions.has(k))positions.set(k,p);
 const reset=()=>{setMoved({});setCamera({x:0,y:0,zoom:1})};
 const point=e=>{const p=svg.current.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(svg.current.getScreenCTM().inverse())};
 const begin=(e,k)=>{if(e.button!==0)return;e.stopPropagation();svg.current.setPointerCapture(e.pointerId);const p=point(e);drag.current={k,p,start:k?positions.get(k):camera};if(k)setSelected(k)};
 const move=e=>{if(!drag.current)return;const now=point(e),d=drag.current,dx=now.x-d.p.x,dy=now.y-d.p.y;if(d.k)setMoved(prev=>({...prev,[d.k]:{x:d.start.x+dx,y:d.start.y+dy}}));else{setCamera(c=>({...c,x:c.x-dx,y:c.y-dy}));d.p=point(e)}};
 const zoomBy=delta=>setCamera(c=>{const z=Math.max(.4,Math.min(3,c.zoom*delta));return {zoom:z,x:c.x+(width/c.zoom-width/z)/2,y:c.y+(height/c.zoom-height/z)/2}});
 const active=map.get(selected||rootKey);const related=edges.filter(e=>e.source===(selected||rootKey)||e.target===(selected||rootKey));
 if(!n)return <><input placeholder="Search Networks" value={query} onChange={e=>setQuery(e.target.value)}/><div className="archive-list">{data.networks.filter(x=>(x.name+' '+x.description).toLowerCase().includes(query.toLowerCase())).map(n=><button className="archive-entry" key={n.id} onClick={()=>{setNetwork(n.id);setSelected('');reset()}}><span>⌘</span><span><strong>{n.name}</strong></span><span>›</span></button>)}</div></>;
 return <section><div className="line network-header"><div><h2>{n.name}</h2><p>{n.description}</p></div><button className="outline" onClick={()=>setNetwork('')}>All Networks</button></div>
 <div className="network-layout"><div className="network-canvas"><div className="graph-tools"><button className="outline" aria-label="Zoom in" onClick={()=>zoomBy(1.25)}>+</button><button className="outline" aria-label="Zoom out" onClick={()=>zoomBy(.8)}>−</button><button className="outline" onClick={reset}>Reset View</button></div><svg ref={svg} width="100%" height={Math.min(height,620)} viewBox={[camera.x,camera.y,width/camera.zoom,height/camera.zoom].join(' ')} aria-label="Network relationship graph" onPointerDown={e=>begin(e,null)} onPointerMove={move} onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null}>{edges.map((e,i)=>{const a=positions.get(e.source),b=positions.get(e.target);return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={selected&&(e.source===selected||e.target===selected)?'#fff':'#777'} strokeWidth={selected&&(e.source===selected||e.target===selected)?2:1}/>})}{nodes.map(({k,item})=>{const p=positions.get(k),active=k===(selected||rootKey),title=item?.title||'Record';return <g key={k} role="button" tabIndex={0} aria-label={title} onPointerDown={e=>begin(e,k)} onClick={()=>setSelected(k)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelected(k)}}} className="network-node"><rect x={p.x-91} y={p.y-29} width={182} height={58} fill="#000" stroke={active?'#fff':'#666'} strokeWidth={active?2:1}/><text x={p.x} y={p.y-7} textAnchor="middle" fill="#aaa" fontSize="10">{labelFor[item?.kind]||'Record'}</text><text x={p.x} y={p.y+13} textAnchor="middle" fill="#fff" fontSize="12">{title.length>25?title.slice(0,23)+'…':title}</text></g>})}</svg></div>
 <aside className="network-inspector"><h3>{active?.title}</h3><p>{active?.description||active?.summary||active?.caption}</p>{active?.kind!=='network'&&active&&<button className="outline" onClick={()=>onOpen(active.kind,active.id)}>Open {labelFor[active.kind]}</button>}<h4>Connections</h4>{related.map((e,i)=>{const other=map.get(e.source===(selected||rootKey)?e.target:e.source);return <div className="connection-row" key={i}><button onClick={()=>setSelected(key(other.kind,other.id))}>{other.title}</button><small>{e.relationship}</small>{e.source_url&&<a href={e.source_url} target="_blank" rel="noreferrer">Source ↗</a>}</div>})}{!related.length&&<p>No connections yet.</p>}</aside></div></section>
}
export function Notifications({data,openRecord,nav}){const [open,setOpen]=useState(false),[read,setRead]=useState([]),[ready,setReady]=useState(false),[toast,setToast]=useState(null);const events=useMemo(()=>[
 ...data.reports.map(x=>({id:'report:'+x.id+':'+x.updated_at,kind:'report',ref:x.id,title:x.title,text:x.pinned?'Pinned Report':'Report',date:x.updated_at,pinned:x.pinned})),
 ...data.pins.map(x=>({id:'pin:'+x.id+':'+x.updated_at,kind:'pin',ref:x.id,title:x.name||'Incident Marker',text:'Map Update',date:x.updated_at})),
 ...data.gallery.map(x=>({id:'media:'+x.id+':'+(x.published_at||x.created_at),kind:'media',ref:x.id,title:x.title,text:'Gallery Update',date:x.published_at||x.created_at})),
 ...data.announcements.map(x=>({id:'announcement:'+x.id+':'+x.updated_at,kind:'announcement',ref:x.id,title:x.title,preview:String(x.body||'').trim().replace(/\s+/g,' ').slice(0,180),text:'Announcement',date:x.updated_at})),
 ...data.networks.map(x=>({id:'network:'+x.id+':'+(x.updated_at||x.created_at),kind:'network',ref:x.id,title:x.name,text:'Network Update',date:x.updated_at||x.created_at})),
 ...data.folders.map(x=>({id:'folder:'+x.id+':'+(x.updated_at||x.created_at),kind:'folder',ref:x.id,title:x.name,text:'Directory Update',date:x.updated_at||x.created_at}))
 ].sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,80),[data]);
 useEffect(()=>{try{setRead(JSON.parse(localStorage.getItem('gba-seen-updates')||'[]'))}catch{}setReady(true)},[])
 const unseen=ready?events.filter(x=>!read.includes(x.id)):[];const newest=unseen[0];
 useEffect(()=>{if(newest){setToast(newest);const t=setTimeout(()=>setToast(null),7000);return()=>clearTimeout(t)}},[newest?.id])
 const mark=ids=>{const next=[...new Set([...read,...ids])].slice(-500);setRead(next);try{localStorage.setItem('gba-seen-updates',JSON.stringify(next))}catch{}};
 const click=x=>{mark([x.id]);setOpen(false);setToast(null);if(x.kind==='announcement')nav('Announcements');else if(x.kind==='network')nav('Networks');else openRecord(x.kind,x.ref)};
 return <div className="notification-control"><button aria-label={'Notifications '+unseen.length+' unread'} className="header-account" onClick={()=>setOpen(!open)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M5 18h14l-2-3V9a5 5 0 0 0-10 0v6zM10 21h4" strokeLinecap="round" strokeLinejoin="round"/></svg>{unseen.length>0&&<span className="bell-count">{unseen.length}</span>}</button>{open&&<div className="notification-panel"><div className="line"><strong>Notifications</strong><button className="plain" onClick={()=>{mark(events.map(e=>e.id));setToast(null)}}>Mark all read</button></div>{events.map(x=><button className={'notice-event '+(!read.includes(x.id)?'unread':'')} key={x.id} onClick={()=>click(x)}><small>{x.text} · {String(x.date||'').slice(0,10)}</small><strong>{x.title}</strong>{x.preview&&<span className="notice-preview">{x.preview}</span>}</button>)}{!events.length&&<p>No updates.</p>}</div>}{toast&&!open&&<div className="notice-toast"><button onClick={()=>click(toast)}><small>{toast.text}</small><strong>{toast.title}</strong>{toast.preview&&<span className="notice-preview">{toast.preview}</span>}</button><button aria-label="Dismiss notification" onClick={()=>{mark([toast.id]);setToast(null)}}>×</button></div>}</div>
}
