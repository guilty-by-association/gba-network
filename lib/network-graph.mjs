export function revealedGraph(root,edges,expanded){
 const levels=new Map([[root,0]]),queue=[root],visibleEdges=[];
 const seen=new Set();
 for(let i=0;i<queue.length;i++){
  const k=queue[i];if(!expanded.has(k))continue;
  for(const e of edges){if(e.source!==k&&e.target!==k)continue;const other=e.source===k?e.target:e.source;if(other===k)continue;
   const pair=[k,other].sort().join('|');if(!seen.has(pair)){seen.add(pair);visibleEdges.push(e)}
   if(!levels.has(other)){levels.set(other,levels.get(k)+1);queue.push(other)}
  }
 }
 return {levels,edges:visibleEdges};
}
export function radialPositions(levels){
 const groups=new Map(),positions=new Map();for(const [id,level] of levels){if(!groups.has(level))groups.set(level,[]);groups.get(level).push(id)}
 let radius=0;
 for(const [level,ids] of [...groups].sort((a,b)=>a[0]-b[0])){
  if(level===0){positions.set(ids[0],{x:0,y:0});continue}
  radius=Math.max(radius+240,ids.length>1?240/(2*Math.sin(Math.PI/ids.length)):0);
  ids.forEach((id,i)=>{const angle=-Math.PI/2+i*2*Math.PI/ids.length+(level%2===0?Math.PI/ids.length:0);positions.set(id,{x:Math.cos(angle)*radius,y:Math.sin(angle)*radius})})
 }
 return positions;
}
