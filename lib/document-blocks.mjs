const MEDIA=/^\[\[media:([a-zA-Z0-9_-]+)(?:\|([0-9]{1,3})\|(left|center|right|row))?\]\]$/;
const COVER=/^\[\[cover:([a-zA-Z0-9_-]+)\]\]$/;
const PAGE='[[page]]';
export const mediaWidth=n=>Math.max(20,Math.min(100,Number(n)||100));
export const mediaAlign=a=>['left','center','right','row'].includes(a)?a:'center';
export function documentBlocks(body=''){
 const blocks=[];let lines=[];
 const flush=()=>{if(lines.length){blocks.push({type:'text',text:lines.join('\n')});lines=[]}};
 for(const line of String(body).split('\n')){
  const trimmed=line.trim(),m=trimmed.match(MEDIA),c=trimmed.match(COVER);
  if(m){flush();blocks.push({type:'media',mediaId:m[1],width:mediaWidth(m[2]),align:mediaAlign(m[3])})}
  else if(c){flush();blocks.push({type:'cover',mediaId:c[1]})}
  else if(trimmed===PAGE){flush();blocks.push({type:'page'})}
  else if(!trimmed){flush()}else lines.push(line);
 }
 flush();return blocks;
}
export const serializeBlocks=blocks=>blocks.map(b=>b.type==='media'?'[[media:'+b.mediaId+(mediaWidth(b.width)===100&&mediaAlign(b.align)==='center'?'':'|'+mediaWidth(b.width)+'|'+mediaAlign(b.align))+']]':b.type==='cover'?'[[cover:'+b.mediaId+']]':b.type==='page'?PAGE:b.text).join('\n\n');
export const inlineMediaIds=body=>new Set(documentBlocks(body).filter(b=>b.type==='media'||b.type==='cover').map(b=>b.mediaId));
export const coverId=body=>documentBlocks(body).find(b=>b.type==='cover')?.mediaId||'';
export const setCover=(body,id)=>serializeBlocks([...(id?[{type:'cover',mediaId:id}]:[]),...documentBlocks(body).filter(b=>b.type!=='cover')]);
export function removeMedia(body,id){return serializeBlocks(documentBlocks(body).filter(b=>!(b.type==='media'||b.type==='cover')||b.mediaId!==id))}
export function moveBlock(blocks,from,to){if(from<0||to<0||from>=blocks.length||to>=blocks.length)return blocks;const out=[...blocks];out.splice(to,0,...out.splice(from,1));return out}
export function documentPages(body){const pages=[[]];for(const block of documentBlocks(body)){if(block.type==='page')pages.push([]);else if(block.type!=='cover')pages.at(-1).push(block)}return pages}
export function mediaRows(blocks){const result=[];for(const b of blocks){if(b.type==='media'&&b.align==='row'&&result.at(-1)?.type==='row'){const row=result.at(-1);if(row.blocks.reduce((sum,x)=>sum+mediaWidth(x.width),0)+mediaWidth(b.width)<=100){row.blocks.push(b);continue}}if(b.type==='media'&&b.align==='row')result.push({type:'row',blocks:[b]});else result.push(b)}return result}
