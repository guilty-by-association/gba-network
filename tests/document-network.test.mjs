import {test} from 'node:test';
import assert from 'node:assert/strict';
import {documentBlocks,serializeBlocks,moveBlock,inlineMediaIds,removeMedia,documentPages,mediaRows,coverId,setCover} from '../lib/document-blocks.mjs';
import {radialPositions,revealedGraph} from '../lib/network-graph.mjs';
import {archiveTickerSlides,tickerSettings} from '../lib/ticker.mjs';
test('report inline media remains between text blocks and can move',()=>{
 const body='First paragraph\n\n[[media:example-id]]\n\nSecond paragraph';
 const blocks=documentBlocks(body);assert.deepEqual(blocks.map(b=>b.type),['text','media','text']);assert.equal(serializeBlocks(blocks),body);
 assert.equal(serializeBlocks(moveBlock(blocks,1,2)),'First paragraph\n\nSecond paragraph\n\n[[media:example-id]]');
 assert.deepEqual([...inlineMediaIds(body)],['example-id']);assert.equal(removeMedia(body,'example-id'),'First paragraph\n\nSecond paragraph');
});
test('graph expands only selected node branches and handles cycles',()=>{
 const edges=[{source:'root',target:'a'},{source:'a',target:'b'},{source:'b',target:'c'},{source:'b',target:'rootless'},{source:'c',target:'a'},{source:'x',target:'y'}];
 assert.deepEqual([...revealedGraph('root',edges,new Set()).levels.keys()],['root']);
 assert.deepEqual([...revealedGraph('root',edges,new Set(['root'])).levels.keys()],['root','a']);
 assert.deepEqual([...revealedGraph('root',edges,new Set(['root','a'])).levels.keys()],['root','a','b','c']);
 assert.equal(revealedGraph('root',edges,new Set(['root','a','b','c'])).levels.has('x'),false);
});
test('radial layout prevents overlap including crowded rings',()=>{
 const levels=new Map([['root',0],...Array.from({length:36},(_,i)=>['a'+i,1]),...Array.from({length:60},(_,i)=>['b'+i,2])]);const p=[...radialPositions(levels).values()];
 for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++)assert.ok(Math.abs(p[i].x-p[j].x)>=182||Math.abs(p[i].y-p[j].y)>=58);
});
test('mixed ticker slides independently expire and dismiss a whole item',()=>{
 const now=Date.now(),updated_at=new Date(now).toISOString();const a={id:'a',title:'A',body:'word '.repeat(70),updated_at,...tickerSettings(1,true,now)},b={id:'b',title:'B',body:'Other',updated_at,...tickerSettings(2,true,now)},p={id:'r',title:'Pinned',summary:'Report',pinned:true,updated_at};
 const initial=archiveTickerSlides([a,b],[p],now);assert.equal(initial.length,3);assert.equal(initial[0].text,a.body.trim());assert.ok(initial.some(s=>s.kind==='report'));
 const later=archiveTickerSlides([a,b],[p],now+60000);assert.deepEqual(later.map(s=>s.title),['B','Pinned']);assert.deepEqual(archiveTickerSlides([a,b],[p],now,[initial[0].eventId]).map(s=>s.title),['B','Pinned']);
});

test('cover, page breaks, positioning and resized media survive a save and reopen',()=>{
 const body='[[cover:photo]]\n\nOpening\n\n[[media:photo|50|row]]\n\n[[media:video|50|row]]\n\n[[page]]\n\n[[media:audio|35|right]]\n\nClosing';
 assert.equal(serializeBlocks(documentBlocks(body)),body);
 assert.equal(coverId(body),'photo');
 const pages=documentPages(body);assert.equal(pages.length,2);
 assert.equal(mediaRows(pages[0])[1].blocks.length,2);
 assert.equal(pages[1][0].width,35);assert.equal(pages[1][0].align,'right');
 assert.deepEqual([...inlineMediaIds(body)],['photo','video','audio']);
 assert.equal(coverId(removeMedia(body,'photo')),'');assert.equal(documentPages(removeMedia(body,'photo')).length,2);
 assert.equal(coverId(setCover(body,'video')),'video');
});
test('side by side media uses separate rows when widths exceed page width',()=>{
 const body='[[media:a|75|row]]\n\n[[media:b|50|row]]';
 const rows=mediaRows(documentPages(body)[0]);assert.equal(rows.length,2);
});

test('new graph branches animate from the closest existing parent to their final layout',async()=>{
 const {animationOrigins,interpolateGraph}=await import('../lib/network-graph.mjs');
 const old=new Map([['root',{x:0,y:0}],['a',{x:240,y:0}]]);
 const target=new Map([['root',{x:0,y:0}],['a',{x:0,y:240}],['b',{x:0,y:480}],['c',{x:0,y:720}]]);
 const parents=new Map([['a','root'],['b','a'],['c','b']]);const origins=animationOrigins(target,old,parents);
 assert.deepEqual(origins.get('b'),{x:240,y:0,opacity:0});assert.deepEqual(origins.get('c'),{x:240,y:0,opacity:0});
 assert.equal(interpolateGraph(target,origins,0).get('b').opacity,0);
 const middle=interpolateGraph(target,origins,.5).get('b');assert.ok(middle.x>0&&middle.x<240);assert.ok(middle.y>0&&middle.y<480);
 assert.deepEqual(interpolateGraph(target,origins,1).get('c'),{x:0,y:720,opacity:1});
});
test('connected neighbors are excluded from the add connection picker in either direction',async()=>{
 const {availableTargets,neighborsFor}=await import('../lib/network-graph.mjs');const edges=[{source:'root',target:'a'},{source:'b',target:'root'},{source:'a',target:'c'}];
 assert.deepEqual(neighborsFor(edges,'root').map(x=>x.other),['a','b']);
 assert.deepEqual(availableTargets(['root','a','b','c','d'],edges,'root'),['c','d']);
 assert.deepEqual(availableTargets(['root','a','b','c','d'],edges,'a'),['b','d']);
});
test('child of a non-top branch is placed outward from its actual parent',()=>{
 const edges=[{source:'root',target:'a'},{source:'root',target:'b'},{source:'b',target:'child'}];
 const graph=revealedGraph('root',edges,new Set(['root','b']));const p=radialPositions(graph.levels,graph.parents);
 const parent=p.get('b'),child=p.get('child'),dot=parent.x*child.x+parent.y*child.y;
 assert.ok(dot>0);assert.ok(Math.hypot(child.x,child.y)>Math.hypot(parent.x,parent.y));
});

test('people can connect to multiple networks and branch to organizations across scopes',async()=>{
 const {networkLinkEndpoints,relationshipEdges,availableTargets,neighborsFor}=await import('../lib/network-graph.mjs');
 const a=networkLinkEndpoints('folder','person','network','a');
 const b=networkLinkEndpoints('network','b','folder','person');
 const c=networkLinkEndpoints('folder','person','folder','organization');
 assert.deepEqual(a,{network_id:'a',source_kind:'network',source_id:'a',target_kind:'folder',target_id:'person'});
 assert.equal(b.network_id,'b');assert.equal(c.network_id,null);
 const edges=relationshipEdges([a,b,c],[{id:'r',network_id:'b'}]);
 assert.deepEqual(neighborsFor(edges,'folder:person').map(e=>e.other),['network:a','network:b','folder:organization']);
 const web=revealedGraph('network:a',edges,new Set(['network:a','folder:person','network:b']));
 assert.deepEqual([...web.levels.keys()],['network:a','folder:person','network:b','folder:organization','report:r']);
 assert.deepEqual(availableTargets(['network:a','network:b','network:c','folder:person'],edges,'folder:person'),['network:c']);
 assert.ok(networkLinkEndpoints('folder','person','pin','location')); // folder subtype is checked separately
 assert.equal(networkLinkEndpoints('folder','person','folder','person'),null);
});

test('incident pins can branch from networks, organizations, reports and media, not person folders',async()=>{
 const {networkLinkEndpoints,relationshipEdges,organizationIds,pinConnectionAllowed,neighborsFor}=await import('../lib/network-graph.mjs');
 const organizations=organizationIds([{id:'org',kind:'organization'},{id:'person',kind:'public-role'},{id:'nested',kind:'organization',parent_id:'person'},{id:'child',kind:'organization',parent_id:'org'}]);
 assert.deepEqual([...organizations],['org','child']);
 assert.equal(pinConnectionAllowed('pin','p','folder','person',organizations),false);
 assert.equal(pinConnectionAllowed('folder','nested','pin','p',organizations),false);
 assert.equal(pinConnectionAllowed('pin','p','folder','child',organizations),true);
 assert.equal(networkLinkEndpoints('pin','p','pin','q'),null);
 const links=[networkLinkEndpoints('pin','p','network','n'),networkLinkEndpoints('folder','org','pin','p'),networkLinkEndpoints('pin','p','media','m')];
 assert.equal(links[0].source_kind,'network');
 const edges=relationshipEdges(links,[],[{id:'p',report_id:'r'}]);
 assert.deepEqual(neighborsFor(edges,'pin:p').map(e=>e.other),['network:n','folder:org','media:m','report:r']);
});

test('Person-to-marker connections are disabled in both directions; organization links remain available',async()=>{
 const {generalizeIncidentPoint,isPersonMarker,pinConnectionAllowed}=await import('../lib/network-graph.mjs');
 const people=new Set(['person']),orgs=new Set(['org']);
 const marker={id:'area',name:'Community meeting',description:'Public demonstration',label:'Event',area_marker:true,...generalizeIncidentPoint(40.7128,-74.006),report_id:null};
 assert.deepEqual(generalizeIncidentPoint(40.7128,-74.006),{latitude:40.7,longitude:-74});
 assert.equal(isPersonMarker(marker),true);
 const precise={...marker,id:'exact',area_marker:false,latitude:40.7128,longitude:-74.006};
 assert.equal(isPersonMarker(precise),true);
 const area=new Set([marker,precise].filter(isPersonMarker).map(x=>x.id));
 assert.equal(pinConnectionAllowed('folder','org','pin','exact',orgs),true);
 assert.equal(pinConnectionAllowed('pin','exact','folder','org',orgs),true);
 assert.equal(pinConnectionAllowed('folder','person','pin','area',orgs,people,area),false);
 assert.equal(pinConnectionAllowed('pin','area','folder','person',orgs,people,area),false);
 assert.equal(pinConnectionAllowed('folder','person','pin','exact',orgs,people,area),false);
 assert.equal(pinConnectionAllowed('pin','exact','folder','person',orgs,people,area),false);
 assert.equal(pinConnectionAllowed('folder','person','pin','private',orgs,people,area),false);
 assert.equal(isPersonMarker({...marker,area_marker:false}),true);
 assert.equal(isPersonMarker({...marker,latitude:40.7128}),true);
 assert.equal(isPersonMarker({...precise,latitude:100}),false);
 assert.equal(isPersonMarker({...marker,description:'123 Example Street'}),false);
 assert.equal(isPersonMarker({...marker,description:'Private residence'}),false);
 assert.equal(isPersonMarker({...precise,description:'Private residence'}),false);
 assert.equal(isPersonMarker({...marker,description:'40.12345, -74.12345'}),false);
 assert.equal(isPersonMarker({...marker,label:'Predator'}),false);
});

test('Neutral precise marker metadata is accepted without an approximate area or report',async()=>{
 const {isPersonMarker,pinConnectionAllowed}=await import('../lib/network-graph.mjs');
 const marker={id:'test',name:'Test',description:'Test',label:'Test',latitude:40.7128,longitude:-74.006,area_marker:false,report_id:null};
 assert.equal(isPersonMarker(marker),true);
 assert.equal(isPersonMarker({...marker,description:'Private residence'}),false);
 const eligible=new Set([marker].filter(isPersonMarker).map(x=>x.id));
 assert.equal(pinConnectionAllowed('folder','person','pin','test',new Set(),new Set(['person']),eligible),false);
 assert.equal(pinConnectionAllowed('pin','test','folder','person',new Set(),new Set(['person']),eligible),false);
});

test('existing direct person-marker links are identified for hiding without deleting records',async()=>{
 const {isPersonMarkerConnection}=await import('../lib/network-graph.mjs');const people=new Set(['person']);
 assert.equal(isPersonMarkerConnection('folder','person','pin','m',people),true);
 assert.equal(isPersonMarkerConnection('pin','m','folder','person',people),true);
 assert.equal(isPersonMarkerConnection('folder','org','pin','m',people),false);
 assert.equal(isPersonMarkerConnection('pin','m','network','n',people),false);
});
