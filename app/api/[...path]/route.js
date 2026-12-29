import {regions} from '../../../lib/regions';
import {NextResponse} from 'next/server';
import {adminClient,hash,makeToken,usernameOf,alias,clean,validSource,prohibited,must} from '../../../lib/backend';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const cookieName='__Host-gba-session';
const localCookie='gba-session';
const production=()=>process.env.NODE_ENV==='production';
const cookie=()=>production()?cookieName:localCookie;
const response=(x,status=200)=>NextResponse.json(x,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const bucket='gba-library';
const mediaTypes=['image/jpeg','image/png','image/webp','video/mp4','video/webm'];
const mediaSelect='id,title,caption,mime,ready,published,created_at';
const mediaUrl=id=>'/api/media/'+id;
const forbidden=()=>response({error:'Administrator required.'},403);
const time=()=>new Date().toISOString();
const validId=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
async function person(req,db){
 const token=req.cookies.get(cookie())?.value;if(!token||token.length>100)return null;
 const session=await must(db.from('gba_sessions').select('user_id').eq('token_hash',hash(token)).gt('expires_at',time()).maybeSingle());if(!session)return null;
 const profile=await must(db.from('gba_profiles').select('id,username,banned').eq('id',session.user_id).maybeSingle());if(!profile||profile.banned)return null;
 const admin=await must(db.from('gba_admin').select('user_id').eq('slot',1).maybeSingle());return {...profile,admin:admin?.user_id===profile.id};
}
async function limit(db,key,max){return await must(db.rpc('gba_rate_limit',{p_bucket:hash(key),p_max:max}))}
async function run(req,{params}){
 try {
 const path=(await params).path.join('/'),method=req.method;
 const db=adminClient();
 if(method!=='GET'){const origin=req.headers.get('origin');const allowed=process.env.APP_ORIGIN||req.nextUrl.origin;if(origin!==allowed)return response({error:'Invalid origin.'},403);if(!req.headers.get('content-type')?.includes('application/json'))return response({error:'JSON required.'},415)}
 if(path==='session'&&method==='GET'){const p=await person(req,db);return response({signedIn:!!p,username:p?.username,admin:!!p?.admin,online:true})}
 if(path==='map-pins'&&method==='GET'){
 const pins=await must(db.from('gba_map_pins').select('id,latitude,longitude,name,description,report_id,gba_reports(title,published)').order('updated_at',{ascending:true}).limit(5000));
 return response({pins:pins.filter(x=>!x.report_id||x.gba_reports?.published).map(({gba_reports,...x})=>({...x,report_title:gba_reports?.title||''}))})
 }
 if(path==='gallery'&&method==='GET'){
 const items=await must(db.from('gba_media').select(mediaSelect).eq('ready',true).eq('published',true).order('created_at',{ascending:false}));
 return response({items:items.map(x=>({...x,url:mediaUrl(x.id)}))})
 }
 if(path.startsWith('media/')&&method==='GET'){
 const id=path.split('/')[1];if(!validId(id))return response({error:'Not found.'},404);
 const item=await must(db.from('gba_media').select('object_path,ready,published').eq('id',id).maybeSingle());
 if(!item?.ready)return response({error:'Not found.'},404);
 if(!item.published){
 const user=await person(req,db);
 if(!user?.admin){const links=await must(db.from('gba_report_media').select('gba_reports!inner(published)').eq('media_id',id).eq('gba_reports.published',true).limit(1));if(!links.length)return response({error:'Not found.'},404)}
 }
 const signed=await must(db.storage.from(bucket).createSignedUrl(item.object_path,120));
 return NextResponse.redirect(signed.signedUrl,{status:307,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}})
 }
 if(path==='reports'&&method==='GET'){const [reports,folders,networks,announcements]=await Promise.all([
 must(db.from('gba_reports').select('*').eq('published',true).order('updated_at',{ascending:false})),
 must(db.from('gba_folders').select('*').order('name')),
 must(db.from('gba_networks').select('*').order('name')),
 must(db.from('gba_announcements').select('*').eq('published',true).order('updated_at',{ascending:false}))
 ]);const attachments=await must(db.from('gba_report_media').select('report_id,gba_reports!inner(published),gba_media!inner('+mediaSelect+')').eq('gba_reports.published',true).eq('gba_media.ready',true));
 return response({reports:reports.map(r=>({...r,attachments:attachments.filter(a=>a.report_id===r.id).map(a=>({...a.gba_media,url:mediaUrl(a.gba_media.id)}))})),folders,networks,announcements})}
 if(path==='redactions'&&method==='POST'){
  const ip=req.headers.get('x-vercel-forwarded-for')||req.headers.get('x-forwarded-for')?.split(',')[0]||'unknown';
  if(!await limit(db,'redact:'+ip,8))return response({error:'Too many requests.'},429);
  const v=await req.json(),detail=clean(v.detail,1500),id=clean(v.report_id,36);
  if(!validId(id)||!['Privacy','Safety','Minor','Correction','Other'].includes(v.reason)||!detail||prohibited(detail))return response({error:'Provide a report ID, reason and explanation without private identifiers.'},400);
  const report=await must(db.from('gba_reports').select('id').eq('id',id).eq('published',true).maybeSingle());if(!report)return response({error:'Report not found.'},404);
  await must(db.from('gba_redactions').insert({report_id:id,reason:v.reason,detail}));return response({ok:true},201)
 }
 if(path==='auth/register'&&method==='POST'||path==='auth/login'&&method==='POST'){
  const v=await req.json(),name=usernameOf(v.username),password=typeof v.password==='string'?v.password:'';
  if(!/^[a-z0-9_]{3,30}$/.test(name)||password.length<12||password.length>128)return response({error:'Use 3–30 username characters and a password of 12–128 characters.'},400);
  const ip=req.headers.get('x-vercel-forwarded-for')||req.headers.get('x-forwarded-for')?.split(',')[0]||'unknown';
  if(!await limit(db,'ip:'+ip,30)||!await limit(db,'name:'+name,8))return response({error:'Too many attempts. Try again later.'},429);
  let uid;
  if(path==='auth/register'){
   const {data,error}=await db.auth.admin.createUser({email:alias(name),password,email_confirm:true});
   if(error||!data.user)return response({error:'Unable to register this username.'},400);
   uid=data.user.id;
   try{await must(db.from('gba_profiles').insert({id:uid,username:name}))}catch(e){await db.auth.admin.deleteUser(uid);throw e}
  }else{
   const {data,error}=await adminClient().auth.signInWithPassword({email:alias(name),password});
   if(error||!data.user)return response({error:'Invalid username or password.'},401);
   uid=data.user.id;
  }
  const profile=await must(db.from('gba_profiles').select('id,banned').eq('id',uid).maybeSingle());if(!profile||profile.banned)return response({error:'Account unavailable.'},403);
  const token=makeToken(),expires=new Date(Date.now()+7*86400000);
  await must(db.from('gba_sessions').insert({token_hash:hash(token),user_id:uid,expires_at:expires.toISOString()}));
  const out=response({ok:true});out.cookies.set(cookie(),token,{httpOnly:true,secure:production(),sameSite:'strict',path:'/',expires});return out;
 }
 if(path==='auth/logout'&&method==='POST'){const token=req.cookies.get(cookie())?.value;if(token)await must(db.from('gba_sessions').delete().eq('token_hash',hash(token)));const out=response({ok:true});out.cookies.set(cookie(),'',{httpOnly:true,secure:production(),sameSite:'strict',path:'/',maxAge:0});return out}
 const p=await person(req,db);if(!p)return response({error:'Sign in required.'},401);
 if(path==='submissions'&&method==='POST'){
  if(!await limit(db,'submission:'+p.id,10))return response({error:'Submission limit reached.'},429);
  const v=await req.json(),subject=clean(v.subject,180),source=validSource(v.source),context=clean(v.context,2000);
  if(!subject||!source||!context||v.attest!==true||prohibited(subject+' '+context))return response({error:'Enter an organizational subject, public HTTPS source and non-sensitive context.'},400);
  await must(db.from('gba_submissions').insert({user_id:p.id,subject,source_url:source,context}));return response({ok:true},201);
 }
 if(path.startsWith('admin/')){
  if(!p.admin)return forbidden();
  if(path==='admin/map-pins'&&method==='GET'){
   return response({pins:await must(db.from('gba_map_pins').select('id,latitude,longitude,name,description,report_id').order('updated_at',{ascending:true}).limit(5000))})
  }
  if(path==='admin/map-pins'&&['POST','DELETE'].includes(method)){
   const v=await req.json();
   if(v.id&&!validId(v.id))return response({error:'Invalid marker.'},400);
   if(method==='DELETE'){if(!validId(v.id))return response({error:'Select a marker first.'},400);await must(db.from('gba_map_pins').delete().eq('id',v.id));return response({ok:true})}
   if(typeof v.latitude!=='number'||typeof v.longitude!=='number'||!Number.isFinite(v.latitude)||!Number.isFinite(v.longitude)||Math.abs(v.latitude)>85||Math.abs(v.longitude)>180)return response({error:'Choose a valid map point.'},400);
   const name=clean(v.name,180),description=clean(v.description,1000);
   if(!name||v.attest!==true||prohibited(name+' '+description))return response({error:'Enter a public incident label and confirm editorial standards.'},400);
   if(v.report_id&&(!validId(v.report_id)||!await must(db.from('gba_reports').select('id').eq('id',v.report_id).maybeSingle())))return response({error:'Report not found.'},400);
   const pin={name,description,report_id:v.report_id||null,latitude:Number(v.latitude.toFixed(6)),longitude:Number(v.longitude.toFixed(6)),updated_at:time()};
   if(v.id)await must(db.from('gba_map_pins').update(pin).eq('id',v.id).select('id').single());else await must(db.from('gba_map_pins').insert(pin));
   return response({ok:true})
  }
  if(path==='admin/media'&&method==='GET'){
   const items=await must(db.from('gba_media').select(mediaSelect).order('created_at',{ascending:false}));
   return response({items:items.map(x=>({...x,url:mediaUrl(x.id)}))})
  }
  if(path==='admin/media'&&method==='POST'){
   const v=await req.json(),title=clean(v.title,180),caption=clean(v.caption,1000);
   if(!title||!mediaTypes.includes(v.mime)||v.attest!==true||prohibited(title+' '+caption)||!Number.isInteger(v.size)||v.size<1||v.size>52428800)return response({error:'Choose an approved photo or video up to 50 MB and confirm editorial standards.'},400);
   const id=crypto.randomUUID(),object_path=id;
   const upload=await must(db.storage.from(bucket).createSignedUploadUrl(object_path));
   await must(db.from('gba_media').insert({id,object_path,title,caption,mime:v.mime}));
   return response({id,uploadUrl:upload.signedUrl})
  }
  if(path==='admin/media/finalize'&&method==='POST'){
   const v=await req.json();if(!validId(v.id))return response({error:'Invalid media.'},400);
   const item=await must(db.from('gba_media').select('*').eq('id',v.id).maybeSingle());if(!item)return response({error:'Not found.'},404);
   const info=await must(db.storage.from(bucket).info(item.object_path));
   if(info.contentType!==item.mime||!info.size||info.size>52428800)return response({error:'Uploaded file does not match the approved type or size.'},400);
   await must(db.from('gba_media').update({ready:true}).eq('id',v.id));return response({ok:true})
  }
  if(path==='admin/media/publish'&&method==='POST'){
   const v=await req.json();if(!validId(v.id)||typeof v.published!=='boolean')return response({error:'Invalid media.'},400);
   await must(db.from('gba_media').update({published:v.published}).eq('id',v.id).eq('ready',true).select('id').single());return response({ok:true})
  }
  if(path==='admin/media'&&method==='DELETE'){
   const v=await req.json();if(!validId(v.id))return response({error:'Invalid media.'},400);
   const item=await must(db.from('gba_media').select('object_path').eq('id',v.id).maybeSingle());if(!item)return response({error:'Not found.'},404);
   await must(db.storage.from(bucket).remove([item.object_path]));await must(db.from('gba_media').delete().eq('id',v.id));return response({ok:true})
  }
  if(path==='admin/reports'&&method==='GET'){
   const [reports,links]=await Promise.all([must(db.from('gba_reports').select('*').order('updated_at',{ascending:false})),must(db.from('gba_report_media').select('report_id,media_id'))]);
   return response({reports:reports.map(r=>({...r,media_ids:links.filter(x=>x.report_id===r.id).map(x=>x.media_id)}))})
  }
  if(path==='admin/submissions'&&method==='GET'){return response({submissions:await must(db.from('gba_submissions').select('id,subject,source_url,context,created_at,status').order('created_at',{ascending:false}).limit(200))})}
  if(path==='admin/reports'&&method==='POST'){
   const v=await req.json(),title=clean(v.title,180),summary=clean(v.summary,500),body=clean(v.body,12000),source_url=validSource(v.source_url),status=v.status;
   if(!title||!summary||!body||!source_url||!['Verified','Under review','Unverified'].includes(status)||v.attest!==true||prohibited(title+' '+summary+' '+body))return response({error:'A public-interest organizational report, public source, evidence status and privacy confirmation are required. Remove personal identifiers.'},400);
   const tags=Array.isArray(v.tags)?[...new Set(v.tags.map(t=>clean(t,40)).filter(Boolean))].slice(0,12):[];
   const region=typeof v.region==='string'&&Object.hasOwn(regions,v.region)?v.region:'';
   const references_extra=Array.isArray(v.references_extra)?v.references_extra.slice(0,12).map(x=>({label:clean(x?.label,120),url:validSource(x?.url),kind:['Photo','Video','Document','Source'].includes(x?.kind)?x.kind:'Source'})).filter(x=>x.label&&x.url):[];
   if(prohibited(tags.join(' ')+' '+references_extra.map(x=>x.label).join(' ')))return response({error:'Remove private identifiers from tags.'},400);
   for(const [key,table] of [['folder_id','gba_folders'],['network_id','gba_networks']]){
     if(v[key]&&(!validId(v[key])||!await must(db.from(table).select('id').eq('id',v[key]).maybeSingle())))return response({error:'Unknown folder or network.'},400);
   }
   const report={title,summary,body,source_url,status,tags,region,references_extra,folder_id:v.folder_id||null,network_id:v.network_id||null,published:v.published===true,updated_at:time()};
   if(v.id&&!validId(v.id))return response({error:'Invalid report ID.'},400);
   const mediaIds=Array.isArray(v.media_ids)?[...new Set(v.media_ids)]:[];
   if(mediaIds.length>30||mediaIds.some(id=>!validId(id)))return response({error:'Invalid attachments.'},400);
   if(mediaIds.length){const found=await must(db.from('gba_media').select('id').in('id',mediaIds).eq('ready',true));if(found.length!==mediaIds.length)return response({error:'An attachment is unavailable.'},400)}
   const saved=v.id?await must(db.from('gba_reports').update(report).eq('id',v.id).select('id').single()):await must(db.from('gba_reports').insert(report).select('id').single());
   if(Array.isArray(v.media_ids)){await must(db.from('gba_report_media').delete().eq('report_id',saved.id));if(mediaIds.length)await must(db.from('gba_report_media').insert(mediaIds.map(media_id=>({report_id:saved.id,media_id}))))}
   return response({ok:true});
  }
  if(path==='admin/reports'&&method==='DELETE'){const v=await req.json();if(!validId(v.id))return response({error:'Invalid ID.'},400);await must(db.from('gba_reports').delete().eq('id',v.id));return response({ok:true})}
  if(path==='admin/workspace'&&method==='GET'){
   const [folders,networks,announcements,members,redactions]=await Promise.all([
    must(db.from('gba_folders').select('*').order('name')),must(db.from('gba_networks').select('*').order('name')),
    must(db.from('gba_announcements').select('*').order('updated_at',{ascending:false})),
    must(db.from('gba_profiles').select('id,username,created_at,banned').order('created_at',{ascending:false}).limit(500)),
    must(db.from('gba_redactions').select('*').order('created_at',{ascending:false}).limit(200))
   ]);return response({folders,networks,announcements,members:members.map(m=>({...m,admin:m.id===p.id})),redactions})
  }
  if(['admin/folders','admin/networks','admin/announcements'].includes(path)&&['POST','DELETE'].includes(method)){
    const kind=path.split('/')[1],table='gba_'+kind,v=await req.json();
    if(v.id&&!validId(v.id))return response({error:'Invalid ID.'},400);
    if(method==='DELETE'){if(!v.id)return response({error:'ID required.'},400);await must(db.from(table).delete().eq('id',v.id));return response({ok:true})}
    let data;
    if(kind==='announcements'){
      const title=clean(v.title,160),body=clean(v.body,3000);
      if(!title||!body||prohibited(title+' '+body))return response({error:'Title and announcement required. Remove private identifiers.'},400);
      data={title,body,published:v.published===true,updated_at:time()};
    }else{
      const name=clean(v.name,100),description=clean(v.description,1000);
      if(!name||prohibited(name+' '+description))return response({error:'Provide a public organizational category without private identifiers.'},400);
      data={name,description};
      if(kind==='networks'){data.source_url=validSource(v.source_url);if(!data.source_url)return response({error:'Public organizational source required.'},400)}
    }
    if(v.id)await must(db.from(table).update(data).eq('id',v.id).select('id').single());else await must(db.from(table).insert(data));
    return response({ok:true})
  }
  if(path==='admin/members'&&['POST','DELETE'].includes(method)){
   const v=await req.json();if(!validId(v.id)||v.id===p.id)return response({error:'The sole administrator cannot be removed or banned.'},400);
   const member=await must(db.from('gba_profiles').select('id,banned').eq('id',v.id).maybeSingle());if(!member)return response({error:'Member not found.'},404);
   if(method==='DELETE'){
    await must(db.from('gba_sessions').delete().eq('user_id',member.id));
    const {error}=await db.auth.admin.deleteUser(member.id);if(error)throw new Error('Account removal failed.');
   }else{
    if(typeof v.banned!=='boolean')return response({error:'Invalid action.'},400);
    await must(db.from('gba_profiles').update({banned:v.banned}).eq('id',member.id));
    if(v.banned)await must(db.from('gba_sessions').delete().eq('user_id',member.id));
   }return response({ok:true})
  }
  if(path==='admin/redactions'&&method==='POST'){const v=await req.json();if(!validId(v.id)||!['reviewed','resolved','pending'].includes(v.status))return response({error:'Invalid state.'},400);await must(db.from('gba_redactions').update({status:v.status}).eq('id',v.id));return response({ok:true})}
  if(path==='admin/submissions'&&method==='POST'){const v=await req.json();if(!['reviewed','rejected'].includes(v.status))return response({error:'Invalid state.'},400);await must(db.from('gba_submissions').update({status:v.status}).eq('id',v.id));return response({ok:true})}
 }
 return response({error:'Not found.'},404);
 }catch(e){console.error('GBA request failed:',e instanceof Error?e.message:'Unknown failure');return response({error:'Request failed.'},500)}
}
export const GET=run;export const POST=run;export const DELETE=run;
