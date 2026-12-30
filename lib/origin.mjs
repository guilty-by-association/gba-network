// Trust only configured and first-party project origins; do not trust arbitrary Host headers.
const canonical='https://gba.network';
const legacy='https://gba-network.vercel.app';
const alias='https://gba-network-guilty-by-association.vercel.app';
function normalize(value){
 try{const u=new URL(value);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password?u.origin:null}catch{return null}
}
export function validOrigin(origin,fetchSite,requestOrigin,env=process.env){
 if(!origin||fetchSite&&fetchSite!=='same-origin')return false;
 const allowed=new Set([canonical,legacy,alias,normalize(env.APP_ORIGIN)].filter(Boolean));
 if(env.VERCEL_ENV==='preview'&&env.VERCEL_URL)allowed.add(normalize('https://'+env.VERCEL_URL));
 if(env.NODE_ENV!=='production')allowed.add(normalize(requestOrigin));
 return allowed.has(origin);
}
