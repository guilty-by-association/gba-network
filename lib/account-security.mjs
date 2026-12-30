export const USERNAME_COOLDOWN_MS=30*24*60*60*1000;
export const nextUsernameChange=timestamp=>timestamp?new Date(Date.parse(timestamp)+USERNAME_COOLDOWN_MS).toISOString():null;
export const canRename=(timestamp,now=Date.now())=>!timestamp||Date.parse(timestamp)<=now-USERNAME_COOLDOWN_MS;
export const validUsername=value=>typeof value==='string'&&/^[a-z0-9_]{3,30}$/.test(value);
export const MAX_JSON_BYTES=256*1024;
export async function readJson(req){
 const length=Number(req.headers.get('content-length')||0);
 if(length>MAX_JSON_BYTES)throw Object.assign(new Error('Request too large.'),{status:413});
 const reader=req.body?.getReader();if(!reader)throw Object.assign(new Error('Invalid JSON.'),{status:400});
 const chunks=[];let bytes=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>MAX_JSON_BYTES){await reader.cancel();throw Object.assign(new Error('Request too large.'),{status:413})}chunks.push(value)}const all=new Uint8Array(bytes);let i=0;for(const chunk of chunks){all.set(chunk,i);i+=chunk.byteLength}const data=JSON.parse(new TextDecoder().decode(all));if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Invalid JSON.');return data}catch(e){if(e.status)throw e;throw Object.assign(new Error('Invalid JSON.'),{status:400})}
}
