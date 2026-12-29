'use client';
import {useEffect,useLayoutEffect,useMemo,useState,useRef} from 'react';
import {MediaCard} from './media-library';
import {revealedGraph,radialPositions,graphExtent,animationOrigins,interpolateGraph,neighborsFor,pairKey} from '../lib/network-graph.mjs';
const labelFor={folder:'Directory',report:'Report',media:'Gallery',pin:'Incident Map',network:'Network'};
const key=(kind,id)=>kind+':'+id;
const itemLabel=x=>x?.folderKind==='public-role'?'Person':x?.folderKind==='organization'?'Organization':x?.folderKind==='topic'?'Topic':labelFor[x?.kind]||'Record';
function getItems(data,records){return [
 ...data.folders.map(x=>({...x,kind:'folder',title:x.name,folderKind:x.kind})),
 ...records.map(x=>({...x,kind:'report'})),
 ...data.gallery.map(x=>({...x,kind:'media'})),
 ...data.pins.map(x=>({...x,kind:'pin',title:x.name||'Incident Marker'}))
]}
export function ConnectedRecords({data,records,kind,id,onOpen}){
 const items=[...getItems(data,records),...data.networks.map(n=>({...n,kind:'network',title:n.name}))],map=new Map(items.map(x=>[key(x.kind,x.id),x]));
 const active=key(kind,id),explicit=(data.networkLinks||[]).map(e=>({source:key(e.source_kind,e.source_id),target:key(e.target_kind,e.target_id),relationship:e.relationship,network_id:e.network_id,source_url:e.source_url})),implicit=records.filter(r=>r.network_id).map(r=>({source:key('network',r.network_id),target:key('report',r.id),relationship:'Published report'}));
 const seen=new Set(),related=neighborsFor([...explicit,...implicit],active).filter(e=>{if(!map.has(e.other)||seen.has(e.other))return false;seen.add(e.other);return true});
 if(!related.length)return null;
 return <section className="connected-records"><h3>Connected With</h3>{related.map(e=>{const item=map.get(e.other);return <div className="connected-record" key={e.other}><button type="button" onClick={()=>onOpen(item.kind,item.id)}><span><strong>{item.title}</strong><small>{itemLabel(item)} · {e.relationship||'Connected'}</small></span><span aria-hidden="true">↗</span></button>{e.source_url&&<a href={e.source_url} target="_blank" rel="noreferrer">Source ↗</a>}</div>})}</section>
}
export function ArchiveDirectory({data,records,onOpen,initialId}){
 const [id,setId]=useState(initialId||''),[query,setQuery]=useState('');const items=getItems(data,records);const folders=data.folders;
 useEffect(()=>{const q=sessionStorage.getItem('gba-dir-search');if(q!==null){setQuery(q);sessionStorage.removeItem('gba-dir-search')}},[]);
 const current=folders.find(x=>x.id===id);const ancestors=[];let x=current;while(x&&!ancestors.some(a=>a.id===x.id)){ancestors.unshift(x);x=folders.find(f=>f.id===x.parent_id)}
 const q=query.trim().toLowerCase();const linked=(data.folderLinks||[]).filter(l=>l.folder_id===id).map(l=>({...items.find(x=>x.kind===l.target_kind&&x.id===l.target_id),linkLabel:l.label})).filter(x=>x.id);
 const children=folders.filter(x=>q?(x.name+' '+(x.kind==='public-role'?'person people':x.kind==='organization'?'organization organizations':'topic')+' '+x.description).toLowerCase().includes(q):(x.parent_id||'')===id);
 const entries=q?[...items,...data.networks.map(x=>({...x,kind:'network',title:x.name}))].filter(x=>x.kind!=='folder'&&(x.title+' '+itemLabel(x)+' '+(x.summary||x.caption||x.description||'')).toLowerCase().includes(q)):id?[...records.filter(x=>x.folder_id===id).map(x=>({...x,kind:'report'})),...linked]:[];
 const distinct=[...new Map(entries.map(x=>[key(x.kind,x.id),x])).values()];
 return <section className="archive-browser"><div className="archive-breadcrumb"><button onClick={()=>{setId('');setQuery('')}}>Directory</button>{ancestors.map(a=><button key={a.id} onClick={()=>{setId(a.id);setQuery('')}}> / {a.name}</button>)}</div>
 <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search organizations, people, reports & more" aria-label="Search organizations, people, reports and more"/>
 {current&&!q&&<div className="archive-folder-head"><h2>{current.name}</h2><p>{current.description}</p>{current.source_url&&<a href={current.source_url} target="_blank" rel="noreferrer">Public Source ↗</a>}</div>}
 <div className="archive-list">{children.map(f=><button key={f.id} className="archive-entry" onClick={()=>{setId(f.id);setQuery('')}}><span className="folder-symbol">▰</span><span><strong>{f.name}</strong><small>{f.kind==='public-role'?'Person':f.kind==='topic'?'Topic':'Organization'}</small></span><span>›</span></button>)}
 {distinct.map(x=><button key={key(x.kind,x.id)} className="archive-entry" onClick={()=>onOpen(x.kind,x.id)}><span>{x.kind==='report'?'▤':x.kind==='media'?'▧':'⌖'}</span><span><strong>{x.linkLabel||x.title}</strong><small>{itemLabel(x)}</small></span><span>›</span></button>)}
 {!children.length&&!distinct.length&&<p className="note">No records here yet.</p>}</div>{current&&!q&&<ConnectedRecords data={data} records={records} kind="folder" id={id} onOpen={onOpen}/>}</section>
}
function useGraphAnimation(positions,parents,network){
 const signature=JSON.stringify([...positions]),[frame,setFrame]=useState(()=>({positions,size:graphExtent(positions)})),display=useRef(frame),previousNetwork=useRef(network);
 useLayoutEffect(()=>{
  const targetSize=graphExtent(positions),sameNetwork=previousNetwork.current===network,prior=sameNetwork?display.current:{positions:new Map(),size:targetSize},origins=animationOrigins(positions,prior.positions,parents);
  previousNetwork.current=network;let request;
  const apply=(pos,size)=>{const next={positions:pos,size};display.current=next;setFrame(next)};
  if(!sameNetwork||window.matchMedia('(prefers-reduced-motion: reduce)').matches){apply(positions,targetSize);return}
  apply(origins,prior.size);const started=performance.now(),duration=680;
  const tick=now=>{const t=Math.min(1,(now-started)/duration),ease=1-Math.pow(1-t,3);apply(interpolateGraph(positions,origins,t),{width:prior.size.width+(targetSize.width-prior.size.width)*ease,height:prior.size.height+(targetSize.height-prior.size.height)*ease});if(t<1)request=requestAnimationFrame(tick)};
  request=requestAnimationFrame(tick);return()=>cancelAnimationFrame(request)
 },[signature,network]);
 return frame;
}
export function NetworkGraph({data,records,onOpen,initialId}){
 const [network,setNetwork]=useState(initialId||''),[selected,setSelected]=useState(''),[query,setQuery]=useState(''),[expanded,setExpanded]=useState(new Set());
 const [camera,setCamera]=useState({x:0,y:0,zoom:1});const drag=useRef(null),svg=useRef(null);
 const n=data.networks.find(x=>x.id===network),rootKey=key('network',network),map=new Map(getItems(data,records).map(x=>[key(x.kind,x.id),x]));
 if(n)map.set(rootKey,{kind:'network',id:n.id,title:n.name,description:n.description});
 const edges=n?[...records.filter(r=>r.network_id===n.id).map(r=>({source:rootKey,target:key('report',r.id),relationship:'Published report',source_url:r.source_url})),...(data.networkLinks||[]).filter(l=>l.network_id===n.id).map(l=>({source:key(l.source_kind,l.source_id),target:key(l.target_kind,l.target_id),relationship:l.relationship,source_url:l.source_url}))].filter(e=>map.has(e.source)&&map.has(e.target)):[];
 const revealed=revealedGraph(rootKey,edges,expanded),positions=radialPositions(revealed.levels,revealed.parents),animated=useGraphAnimation(positions,revealed.parents,network);
 const {width,height}=animated.size,activeKey=selected||rootKey,active=map.get(activeKey),pos=k=>animated.positions.get(k)||{...(animated.positions.get(revealed.parents.get(k))||positions.get(k)),opacity:0};
 const reset=()=>{setExpanded(new Set());setSelected('');setCamera({x:0,y:0,zoom:1})};
 const expand=k=>{setSelected(k);setExpanded(prev=>prev.has(k)?prev:new Set([...prev,k]))};
 const focusConnection=k=>{setExpanded(prev=>new Set([...prev,activeKey,k]));setSelected(k)};
 const openConnection=item=>{if(item.kind==='network'){setSelected(rootKey);setExpanded(prev=>new Set([...prev,rootKey]))}else onOpen(item.kind,item.id)};
 const begin=e=>{if(e.button!==0||e.target.closest('.network-node,.network-edge'))return;const matrix=svg.current.getScreenCTM()?.inverse();if(!matrix)return;svg.current.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,camera,matrix}};
 const move=e=>{if(!drag.current)return;const d=drag.current,dx=e.clientX-d.x,dy=e.clientY-d.y;setCamera({...d.camera,x:d.camera.x-dx*d.matrix.a-dy*d.matrix.c,y:d.camera.y-dx*d.matrix.b-dy*d.matrix.d})};
 const zoomBy=delta=>setCamera(c=>({...c,zoom:Math.max(.4,Math.min(4,c.zoom*delta))}));
 const related=neighborsFor(edges,activeKey),connected=new Set(related.map(e=>e.other));
 if(!n)return <><input placeholder="Search Networks" value={query} onChange={e=>setQuery(e.target.value)}/><div className="archive-list">{data.networks.filter(x=>(x.name+' '+x.description).toLowerCase().includes(query.toLowerCase())).map(n=><button className="archive-entry" key={n.id} onClick={()=>{setNetwork(n.id);reset()}}><span>⌘</span><span><strong>{n.name}</strong></span><span>›</span></button>)}</div></>;
 return <section><div className="line network-header"><div><h2>{n.name}</h2>{n.description&&<p>{n.description}</p>}</div><button className="outline" onClick={()=>setNetwork('')}>All Networks</button></div>
 <div className="network-layout"><div className="network-canvas"><div className="graph-tools"><span className="mono graph-count">{positions.size} Nodes / {revealed.edges.length} Links</span><button className="outline" aria-label="Zoom in" onClick={()=>zoomBy(1.25)}>+</button><button className="outline" aria-label="Zoom out" onClick={()=>zoomBy(.8)}>−</button><button className="outline" onClick={()=>setCamera({x:0,y:0,zoom:1})}>Fit</button><button className="outline" onClick={reset}>Reset Web</button></div><svg ref={svg} width="100%" height={540} viewBox={[camera.x-width/(2*camera.zoom),camera.y-height/(2*camera.zoom),width/camera.zoom,height/camera.zoom].join(' ')} aria-label="Network relationship graph" onPointerDown={begin} onPointerMove={move} onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null}>
 {revealed.edges.map(e=>{const a=pos(e.source),b=pos(e.target),highlight=e.source===activeKey||e.target===activeKey,other=e.target===activeKey?e.source:e.target;return <g className="network-edge" key={pairKey(e.source,e.target)} onClick={()=>expand(other)}><title>{map.get(e.source)?.title} — {e.relationship} — {map.get(e.target)?.title}</title><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth="12" vectorEffect="non-scaling-stroke"/><line className="network-edge-visible" x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={highlight?'#fff':'#666'} strokeWidth={highlight?1.8:1} opacity={Math.min(a.opacity??1,b.opacity??1)} vectorEffect="non-scaling-stroke"/></g>})}
 {[...positions].map(([k,target])=>{const p=pos(k),item=map.get(k),title=item?.title||'Record',more=edges.some(e=>(e.source===k&&!positions.has(e.target))||(e.target===k&&!positions.has(e.source))),isActive=k===activeKey;return <g key={k} role="button" tabIndex={0} aria-label={title} aria-expanded={expanded.has(k)} onClick={()=>expand(k)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();expand(k)}}} transform={'translate('+p.x+' '+p.y+')'} opacity={p.opacity??1} className={'network-node'+(isActive?' node-active':connected.has(k)?' node-connected':'')}><g transform={'scale('+(0.82+.18*(p.opacity??1))+')'}><rect x="-91" y="-29" width="182" height="58" rx="2" fill="#000" stroke={isActive?'#fff':connected.has(k)?'#aaa':'#555'} strokeWidth={isActive?2:1}/><text y="-8" textAnchor="middle" fill="#aaa" fontSize="10">{itemLabel(item)}{more?'  +':''}</text><text y="13" textAnchor="middle" fill="#fff" fontSize="12">{title.length>25?title.slice(0,23)+'…':title}</text>{more&&<circle cx="89" cy="-27" r="3" fill="#fff"/>}</g></g>})}</svg></div>
 <aside className="network-inspector"><span className="mono graph-kind">{itemLabel(active)}</span><h3>{active?.title}</h3>{(active?.description||active?.summary||active?.caption)&&<p>{active.description||active.summary||active.caption}</p>}{active?.kind!=='network'&&active&&<button className="outline" onClick={()=>onOpen(active.kind,active.id)}>Open {itemLabel(active)}</button>}<h4>Connected With</h4>{related.map((e,i)=>{const other=map.get(e.other);return <div className="connection-row" key={e.other+':'+i}><button className="connection-open" onClick={()=>openConnection(other)}><span><strong>{other.title}</strong><small>{itemLabel(other)} · {e.relationship}</small></span><span aria-hidden="true">↗</span></button><div className="connection-actions"><button type="button" className="plain" onClick={()=>focusConnection(e.other)}>Expand in web →</button>{e.source_url&&<a href={e.source_url} target="_blank" rel="noreferrer">Source ↗</a>}</div></div>})}{!related.length&&<p>No connections yet.</p>}</aside></div></section>
}
export function Notifications({data,openRecord,nav}){const [open,setOpen]=useState(false),[read,setRead]=useState([]),[dismissed,setDismissed]=useState([]),[ready,setReady]=useState(false),[toast,setToast]=useState(null);const events=useMemo(()=>[
 ...data.reports.map(x=>({id:'report:'+x.id+':'+x.updated_at,kind:'report',ref:x.id,title:x.title,text:x.pinned?'Pinned Report':'Report',date:x.updated_at,pinned:x.pinned})),
 ...data.pins.map(x=>({id:'pin:'+x.id+':'+x.updated_at,kind:'pin',ref:x.id,title:x.name||'Incident Marker',text:'Map Update',date:x.updated_at})),
 ...data.gallery.map(x=>({id:'media:'+x.id+':'+(x.published_at||x.created_at),kind:'media',ref:x.id,title:x.title,text:'Gallery Update',date:x.published_at||x.created_at})),
 ...data.announcements.map(x=>({id:'announcement:'+x.id+':'+x.updated_at,kind:'announcement',ref:x.id,title:x.title,preview:String(x.body||'').trim().replace(/\s+/g,' ').slice(0,180),text:'Announcement',date:x.updated_at})),
 ...data.networks.map(x=>({id:'network:'+x.id+':'+(x.updated_at||x.created_at),kind:'network',ref:x.id,title:x.name,text:'Network Update',date:x.updated_at||x.created_at})),
 ...data.folders.map(x=>({id:'folder:'+x.id+':'+(x.updated_at||x.created_at),kind:'folder',ref:x.id,title:x.name,text:'Directory Update',date:x.updated_at||x.created_at}))
 ].sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,80),[data]);
 useEffect(()=>{try{setRead(JSON.parse(localStorage.getItem('gba-seen-updates')||'[]'));setDismissed(JSON.parse(localStorage.getItem('gba-dismissed-updates')||'[]'))}catch{}setReady(true)},[])
 const visible=ready?events.filter(x=>!dismissed.includes(x.id)):[];const unseen=visible.filter(x=>!read.includes(x.id));const newest=unseen[0];
 useEffect(()=>{if(newest){setToast(newest);const t=setTimeout(()=>setToast(null),7000);return()=>clearTimeout(t)}},[newest?.id])
 const mark=ids=>{const next=[...new Set([...read,...ids])].slice(-500);setRead(next);try{localStorage.setItem('gba-seen-updates',JSON.stringify(next))}catch{}};
 const dismiss=id=>{const next=[...new Set([...dismissed,id])].slice(-500);setDismissed(next);try{localStorage.setItem('gba-dismissed-updates',JSON.stringify(next))}catch{}if(toast?.id===id)setToast(null)};
 const click=x=>{mark([x.id]);setOpen(false);setToast(null);if(x.kind==='announcement')nav('Announcements');else openRecord(x.kind,x.ref)};
 return <div className="notification-control"><button aria-label={'Notifications '+unseen.length+' unread'} className="header-account" onClick={()=>setOpen(!open)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M5 18h14l-2-3V9a5 5 0 0 0-10 0v6zM10 21h4" strokeLinecap="round" strokeLinejoin="round"/></svg>{unseen.length>0&&<span className="bell-count">{unseen.length}</span>}</button>{open&&<div className="notification-panel"><div className="line"><strong>Notifications</strong><button className="plain" onClick={()=>{mark(visible.map(e=>e.id));setToast(null)}}>Mark all read</button><button className="plain" aria-label="Close notifications" onClick={()=>setOpen(false)}>×</button></div>{visible.map(x=><div className="notice-row" key={x.id}><button className={'notice-event '+(!read.includes(x.id)?'unread':'')} onClick={()=>click(x)}><small>{x.text} · {String(x.date||'').slice(0,10)}</small><strong>{x.title}</strong>{x.preview&&<span className="notice-preview">{x.preview}</span>}</button><button className="notice-dismiss" aria-label={'Dismiss notification: '+x.title} onClick={()=>dismiss(x.id)}>×</button></div>)}{!visible.length&&<p>No updates.</p>}</div>}{toast&&!open&&<div className="notice-toast"><button onClick={()=>click(toast)}><small>{toast.text}</small><strong>{toast.title}</strong>{toast.preview&&<span className="notice-preview">{toast.preview}</span>}</button><button aria-label="Dismiss notification" onClick={()=>dismiss(toast.id)}>×</button></div>}</div>
}
