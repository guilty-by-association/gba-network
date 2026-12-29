const MEDIA=/^\[\[media:([a-zA-Z0-9_-]+)\]\]$/;
export function documentBlocks(body=''){
 const blocks=[];let lines=[];
 const flush=()=>{if(lines.length){blocks.push({type:'text',text:lines.join('\n')});lines=[]}};
 for(const line of String(body).split('\n')){
  const m=line.trim().match(MEDIA);
  if(m){flush();blocks.push({type:'media',mediaId:m[1]})}
  else if(!line.trim()){flush()}else lines.push(line);
 }
 flush();return blocks;
}
export const serializeBlocks=blocks=>blocks.map(b=>b.type==='media'?'[[media:'+b.mediaId+']]':b.text).join('\n\n');
export const inlineMediaIds=body=>new Set(documentBlocks(body).filter(b=>b.type==='media').map(b=>b.mediaId));
export function removeMedia(body,id){return documentBlocks(body).filter(b=>b.type!=='media'||b.mediaId!==id).map(b=>serializeBlocks([b])).join('\n\n')}
export function moveBlock(blocks,from,to){if(from<0||to<0||from>=blocks.length||to>=blocks.length)return blocks;const out=[...blocks];out.splice(to,0,...out.splice(from,1));return out}
