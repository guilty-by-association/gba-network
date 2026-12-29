import {regions} from '../../../lib/regions';
import {NextResponse} from 'next/server';
import {notifyDiscord} from '../../../lib/discord';
import {validOrigin} from '../../../lib/origin.mjs';
import {tickerSettings} from '../../../lib/ticker.mjs';
import {adminClient,hash,makeToken,usernameOf,alias,clean,validSource,prohibited,must} from '../../../lib/backend';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const cookieName='__Host-gba-session';
const localCookie='gba-session';
const production=()=>process.env.NODE_ENV==='production';
const cookie=()=>production()?cookieName:localCookie;
const response=(x,status=200)=>NextResponse.json(x,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const bucket='gba-library';
const mediaTypes=['image/jpeg','image/png','image/webp','video/mp4','video/webm','audio/mpeg','audio/wav','audio/x-wav','audio/ogg','audio/mp4','audio/webm'];
const mediaSelect='id,title,caption,mime,ready,published,created_at,scope,published_at';
const mediaUrl=id=>'/api/media/'+id;
const archiveTables={folder:'gba_folders',report:'gba_reports',media:'gba_media',pin:'gba_map_pins'};
async function exists(db,kind,id){return validId(id)&&archiveTables[kind]&&!!await must(db.from(archiveTables[kind]).select('id').eq('id',id).maybeSingle())}
function visibleFolders(rows){const all=new Map(rows.map(x=>[x.id,x]));return rows.filter(x=>{const seen=new Set();while(x){if(!x.published||seen.has(x.id))return false;seen.add(x.id);if(!x.parent_id)return true;x=all.get(x.parent_id)}return false})}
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
 if(method!=='GET'){const origin=req.headers.get('origin');if(!validOrigin(origin,req.headers.get('sec-fetch-site'),req.nextUrl.origin))return response({error:'Invalid origin.'},403);if(!req.headers.get('content-type')?.includes('application/json'))return response({error:'JSON required.'},415)}
 if(path==='session'&&method==='GET'){const p=await person(req,db);return response({signedIn:!!p,username:p?.username,admin:!!p?.admin,online:true,emailSignup:process.env.GBA_EMAIL_SIGNUP_ENABLED==='true'})}
 if(path==='map-pins'&&method==='GET'){
 const pins=await must(db.from('gba_map_pins').select('id,latitude,longitude,name,description,report_id,updated_at,gba_reports(title,published)').order('updated_at',{ascending:true}).limit(5000));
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
 if(path==='reports'&&method==='GET'){const [reports,allFolders,networks,announcements,folderLinks,networkLinks]=await Promise.all([
 must(db.from('gba_reports').select('*').eq('published',true).order('updated_at',{ascending:false})),
 must(db.from('gba_folders').select('*').order('name')),
 must(db.from('gba_networks').select('*').order('name')),
 must(db.from('gba_announcements').select('*').eq('published',true).order('updated_at',{ascending:false})),must(db.from('gba_folder_links').select('*')),must(db.from('gba_network_links').select('*'))
 ]);const folders=visibleFolders(allFolders);const folderIds=new Set(folders.map(f=>f.id));const organizations=new Set(folders.filter(f=>{while(f){if(f.kind!=='organization')return false;f=f.parent_id?folders.find(x=>x.id===f.parent_id):null}return true}).map(f=>f.id));const attachments=await must(db.from('gba_report_media').select('report_id,gba_reports!inner(published),gba_media!inner('+mediaSelect+')').eq('gba_reports.published',true).eq('gba_media.ready',true));
 const publicReports=reports.map(r=>({...r,folder_id:folderIds.has(r.folder_id)?r.folder_id:null,attachments:attachments.filter(a=>a.report_id===r.id).map(a=>({...a.gba_media,url:mediaUrl(a.gba_media.id)}))}));const reportIds=new Set(publicReports.map(r=>r.id));
 const publicMedia=await must(db.from('gba_media').select('id').eq('ready',true).eq('published',true));const mediaIds=new Set(publicMedia.map(x=>x.id));
 const publicPins=await must(db.from('gba_map_pins').select('id,report_id'));const pinIds=new Set(publicPins.filter(x=>!x.report_id||reportIds.has(x.report_id)).map(x=>x.id));
 const visible=(kind,id)=>kind==='folder'?folderIds.has(id):kind==='report'?reportIds.has(id):kind==='media'?mediaIds.has(id):kind==='pin'?pinIds.has(id):kind==='network'?networks.some(n=>n.id===id):false;
 return response({reports:publicReports,folders,networks,announcements,folderLinks:folderLinks.filter(x=>folderIds.has(x.folder_id)&&(x.target_kind!=='pin'||organizations.has(x.folder_id))&&visible(x.target_kind,x.target_id)),networkLinks:networkLinks.filter(x=>visible(x.source_kind,x.source_id)&&visible(x.target_kind,x.target_id))})}
 if(path==='redactions'&&method==='POST'){
  const ip=req.headers.get('x-vercel-forwarded-for')||req.headers.get('x-forwarded-for')?.split(',')[0]||'unknown';
  if(!await limit(db,'redact:'+ip,8))return response({error:'Too many requests.'},429);
  const v=await req.json(),detail=clean(v.detail,1500),id=clean(v.report_id,36);
  if(!validId(id)||!['Privacy','Safety','Minor','Correction','Other'].includes(v.reason)||!detail||prohibited(detail))return response({error:'Provide a report ID, reason and explanation without private identifiers.'},400);
  const report=await must(db.from('gba_reports').select('id').eq('id',id).eq('published',true).maybeSingle());if(!report)return response({error:'Report not found.'},404);
  const saved=await must(db.from('gba_redactions').insert({report_id:id,reason:v.reason,detail}).select('id').single());await notifyDiscord('redaction',saved.id);return response({ok:true},201)
 }
 if(path==='auth/register'&&method==='POST'||path==='auth/login'&&method==='POST'){
  const v=await req.json(),name=usernameOf(v.username),password=typeof v.password==='string'?v.password:'';
  if(!/^[a-z0-9_]{3,30}$/.test(name)||password.length<12||password.length>128)return response({error:'Use 3–30 username characters and a password of 12–128 characters.'},400);
  const ip=req.headers.get('x-vercel-forwarded-for')||req.headers.get('x-forwarded-for')?.split(',')[0]||'unknown';
  if(!await limit(db,'ip:'+ip,30)||!await limit(db,'name:'+name,8))return response({error:'Too many attempts. Try again later.'},429);
  let uid;
  if(path==='auth/register'){
   const email=clean(v.email,254).toLowerCase();
   if(email){
    if(process.env.GBA_EMAIL_SIGNUP_ENABLED!=='true')return response({error:'Email signup is not configured yet. Leave email blank to register.'},503);
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.endsWith('@accounts.gba.invalid'))return response({error:'Enter a valid email address.'},400);
    if(await must(db.from('gba_profiles').select('id').eq('username',name).maybeSingle()))return response({error:'Username unavailable.'},400);
    const nonce=makeToken(),auth=adminClient(),origin=process.env.APP_ORIGIN||req.nextUrl.origin;
    const {data,error}=await auth.auth.signUp({email,password,options:{emailRedirectTo:origin,data:{gba_registration_nonce:nonce}}});
    if(error||!data.user)return response({error:'Unable to register with that email.'},400);
    const {data:verified,error:lookupError}=await db.auth.admin.getUserById(data.user.id);
    if(lookupError||verified.user?.user_metadata?.gba_registration_nonce!==nonce||verified.user?.email?.toLowerCase()!==email)return response({error:'Unable to register with that email.'},400);
    if(data.session||verified.user.email_confirmed_at){await db.auth.admin.deleteUser(data.user.id);return response({error:'Email verification is not configured correctly.'},503)}
    try{await must(db.from('gba_profiles').insert({id:data.user.id,username:name}))}catch(e){await db.auth.admin.deleteUser(data.user.id);throw e}
    return response({ok:true,verificationRequired:true},201)
   }
   const {data,error}=await db.auth.admin.createUser({email:alias(name),password,email_confirm:true});
   if(error||!data.user)return response({error:'Unable to register this username.'},400);
   uid=data.user.id;
   try{await must(db.from('gba_profiles').insert({id:uid,username:name}))}catch(e){await db.auth.admin.deleteUser(uid);throw e}
  }else{
   const lookup=await must(db.from('gba_profiles').select('id,banned').eq('username',name).maybeSingle());
   if(!lookup||lookup.banned)return response({error:'Invalid username or password.'},401);
   const {data:identity,error:lookupError}=await db.auth.admin.getUserById(lookup.id);
   if(lookupError||!identity.user?.email)return response({error:'Invalid username or password.'},401);
   const {data,error}=await adminClient().auth.signInWithPassword({email:identity.user.email,password});
   if(error||!data.user||data.user.id!==lookup.id)return response({error:error?.code==='email_not_confirmed'?'Verify your email before signing in.':'Invalid username or password.'},401);
   uid=data.user.id;
  }
  const profile=await must(db.from('gba_profiles').select('id,banned').eq('id',uid).maybeSingle());if(!profile||profile.banned)return response({error:'Account unavailable.'},403);
  const token=makeToken(),expires=new Date(Date.now()+7*86400000);
  await must(db.from('gba_sessions').insert({token_hash:hash(token),user_id:uid,expires_at:expires.toISOString()}));
  const out=response({ok:true});out.cookies.set(cookie(),token,{httpOnly:true,secure:production(),sameSite:'strict',path:'/',expires});return out;
 }
 if(path==='auth/resend'&&method==='POST'){
   const v=await req.json(),name=usernameOf(v.username),email=clean(v.email,254).toLowerCase();
   if(process.env.GBA_EMAIL_SIGNUP_ENABLED!=='true')return response({error:'Email signup is not configured.'},503);
   const ip=req.headers.get('x-vercel-forwarded-for')||'unknown';
   if(!await limit(db,'resend:'+ip,5)||!await limit(db,'resend-name:'+name,3))return response({error:'Try again later.'},429);
   const profile=await must(db.from('gba_profiles').select('id,banned').eq('username',name).maybeSingle());
   if(profile&&!profile.banned){const {data}=await db.auth.admin.getUserById(profile.id);if(data.user?.email?.toLowerCase()===email&&!data.user.email_confirmed_at)await adminClient().auth.resend({type:'signup',email,options:{emailRedirectTo:process.env.APP_ORIGIN||req.nextUrl.origin}})}
   return response({ok:true})
 }
 if(path==='auth/logout'&&method==='POST'){const token=req.cookies.get(cookie())?.value;if(token)await must(db.from('gba_sessions').delete().eq('token_hash',hash(token)));const out=response({ok:true});out.cookies.set(cookie(),'',{httpOnly:true,secure:production(),sameSite:'strict',path:'/',maxAge:0});return out}
 const p=await person(req,db);if(!p)return response({error:'Sign in required.'},401);
 if(path==='submissions'&&method==='POST'){
  if(!await limit(db,'submission:'+p.id,10))return response({error:'Submission limit reached.'},429);
  const v=await req.json(),subject=clean(v.subject,180),source=validSource(v.source),context=clean(v.context,2000);
  if(!subject||!source||!context||v.attest!==true||prohibited(subject+' '+context))return response({error:'Enter an organizational subject, public HTTPS source and non-sensitive context.'},400);
  const saved=await must(db.from('gba_submissions').insert({user_id:p.id,subject,source_url:source,context}).select('id').single());await notifyDiscord('submission',saved.id);return response({ok:true},201);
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
   const v=await req.json(),title=clean(v.title,180),caption=clean(v.caption,1000),scope=['report','gallery','library'].includes(v.scope)?v.scope:'library';
   if(!title||!mediaTypes.includes(v.mime)||v.attest!==true||prohibited(title+' '+caption)||!Number.isInteger(v.size)||v.size<1||v.size>52428800)return response({error:'Choose an approved photo or video up to 50 MB and confirm editorial standards.'},400);
   const id=crypto.randomUUID(),object_path=id;
   const upload=await must(db.storage.from(bucket).createSignedUploadUrl(object_path));
   await must(db.from('gba_media').insert({id,object_path,title,caption,mime:v.mime,scope}));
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
   await must(db.from('gba_media').update({published:v.published,published_at:v.published?time():null}).eq('id',v.id).eq('ready',true).neq('scope','report').select('id').single());return response({ok:true})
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
   const report={title,summary,body,source_url,status,tags,region,references_extra,folder_id:v.folder_id||null,network_id:v.network_id||null,published:v.published===true,pinned:v.pinned===true,updated_at:time()};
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
   const [folders,networks,announcements,members,redactions,folderLinks,networkLinks,pins]=await Promise.all([
    must(db.from('gba_folders').select('*').order('name')),must(db.from('gba_networks').select('*').order('name')),
    must(db.from('gba_announcements').select('*').order('updated_at',{ascending:false})),
    must(db.from('gba_profiles').select('id,username,created_at,banned').order('created_at',{ascending:false}).limit(500)),
    must(db.from('gba_redactions').select('*').order('created_at',{ascending:false}).limit(200)),must(db.from('gba_folder_links').select('*')),must(db.from('gba_network_links').select('*')),must(db.from('gba_map_pins').select('id,name,report_id'))
   ]);return response({folders,networks,announcements,members:members.map(m=>({...m,admin:m.id===p.id})),redactions,folderLinks,networkLinks,pins})
  }
  if(['admin/folders','admin/networks','admin/announcements'].includes(path)&&['POST','DELETE'].includes(method)){
    const kind=path.split('/')[1],table='gba_'+kind,v=await req.json();
    if(v.id&&!validId(v.id))return response({error:'Invalid ID.'},400);
    if(method==='DELETE'){if(!v.id)return response({error:'ID required.'},400);await must(db.from(table).delete().eq('id',v.id));return response({ok:true})}
    let data;
    if(kind==='announcements'){
      const title=clean(v.title,160),body=clean(v.body,3000);
      if(!title||!body||prohibited(title+' '+body))return response({error:'Title and announcement required. Remove private identifiers.'},400);
      try{data={title,body,published:v.published===true,updated_at:time(),...tickerSettings(v.ticker_duration_minutes,v.published===true)}}catch(e){return response({error:e.message},400)}
    }else{
      const name=clean(v.name,100),description=clean(v.description,1000);
      if(!name||prohibited(name+' '+description))return response({error:'Provide a public organizational category without private identifiers.'},400);
      data={name,description};
      if(kind==='networks'){data.updated_at=time();data.source_url=validSource(v.source_url);if(!data.source_url)return response({error:'Public organizational source required.'},400)}
      if(kind==='folders'){
       data.kind=['organization','public-role','topic'].includes(v.kind)?v.kind:'organization';data.parent_id=v.parent_id||null;data.published=v.published!==false;data.updated_at=time();data.source_url=validSource(v.source_url)||null;
       if(data.kind==='public-role'&&(!data.source_url||v.attest!==true))return response({error:'Public professional role folders require a public source and editorial confirmation.'},400);
       if(data.parent_id){let next=data.parent_id;const seen=new Set(v.id?[v.id]:[]);while(next){if(seen.has(next)||!validId(next))return response({error:'Invalid folder hierarchy.'},400);seen.add(next);const parent=await must(db.from('gba_folders').select('parent_id').eq('id',next).maybeSingle());if(!parent)return response({error:'Parent not found.'},400);next=parent.parent_id}}
       if(data.kind!=='organization'&&v.id){const pinLinks=await must(db.from('gba_folder_links').select('id').eq('folder_id',v.id).eq('target_kind','pin').limit(1));if(pinLinks.length)return response({error:'Remove incident map links before changing folder type.'},400)}
      }
    }
    if(v.id)await must(db.from(table).update(data).eq('id',v.id).select('id').single());else await must(db.from(table).insert(data));
    return response({ok:true})
  }
  if(path==='admin/folder-links'&&['POST','DELETE'].includes(method)){
   const v=await req.json();if(method==='DELETE'){if(!validId(v.id))return response({error:'Invalid link.'},400);await must(db.from('gba_folder_links').delete().eq('id',v.id));return response({ok:true})}
   if(!validId(v.folder_id)||!['report','media','pin'].includes(v.target_kind)||!await exists(db,v.target_kind,v.target_id))return response({error:'Select existing records.'},400);
   let f=await must(db.from('gba_folders').select('id,kind,parent_id').eq('id',v.folder_id).maybeSingle());if(!f)return response({error:'Folder not found.'},404);
   if(v.target_kind==='pin'){while(f){if(f.kind!=='organization')return response({error:'Map pins can be linked only to organization-level incident collections.'},400);f=f.parent_id?await must(db.from('gba_folders').select('id,kind,parent_id').eq('id',f.parent_id).maybeSingle()):null}}
   const label=clean(v.label,180);if(prohibited(label))return response({error:'Remove private identifiers.'},400);
   await must(db.from('gba_folder_links').upsert({folder_id:v.folder_id,target_kind:v.target_kind,target_id:v.target_id,label},{onConflict:'folder_id,target_kind,target_id'}));return response({ok:true})
  }
  if(path==='admin/network-links'&&['POST','DELETE'].includes(method)){
   const v=await req.json();if(method==='DELETE'){if(!validId(v.id))return response({error:'Invalid link.'},400);await must(db.from('gba_network_links').delete().eq('id',v.id));return response({ok:true})}
   if(!validId(v.network_id)||!await must(db.from('gba_networks').select('id').eq('id',v.network_id).maybeSingle()))return response({error:'Network not found.'},400);
   const sourceOk=v.source_kind==='network'?v.source_id===v.network_id:['folder','report','media'].includes(v.source_kind)&&await exists(db,v.source_kind,v.source_id);
   const relationship=clean(v.relationship,180)||'Connected',source_url=v.source_url?validSource(v.source_url):'';
   if(!sourceOk||!['folder','report','media'].includes(v.target_kind)||!await exists(db,v.target_kind,v.target_id)||(v.source_url&&!source_url)||prohibited(relationship)||(v.source_kind===v.target_kind&&v.source_id===v.target_id))return response({error:'Select distinct records and a valid optional source.'},400);
   await must(db.from('gba_network_links').upsert({network_id:v.network_id,source_kind:v.source_kind,source_id:v.source_id,target_kind:v.target_kind,target_id:v.target_id,relationship,source_url},{onConflict:'network_id,source_kind,source_id,target_kind,target_id'}));return response({ok:true})
  }
  if(path==='admin/place-search'&&method==='POST'){
   const v=await req.json(),q=clean(v.query,180),key=process.env.MAPTILER_SERVER_KEY;
   if(!key)return response({error:'MapTiler API key missing. Add MAPTILER_SERVER_KEY in Vercel, then redeploy.'},503);
   if(!q||q.length<3)return response({error:'Enter a public incident address or coordinates.'},400);
   if(!await limit(db,'place:'+p.id,20))return response({error:'Search limit reached.'},429);
   const url=new URL('https://api.maptiler.com/geocoding/'+encodeURIComponent(q)+'.json');url.searchParams.set('key',key);url.searchParams.set('types','poi,street');url.searchParams.set('limit','5');url.searchParams.set('autocomplete','false');
   const res=await fetch(url,{headers:{'User-Agent':'GBA-MapLookup/1.0'},cache:'no-store',signal:AbortSignal.timeout(8000)});if(res.status===401||res.status===403)return response({error:'MapTiler rejected the API key. Check its settings in MapTiler and Vercel.'},502);if(res.status===429)return response({error:'MapTiler request quota reached. Try again later.'},503);if(!res.ok)return response({error:'Address search unavailable.'},502);
   const j=await res.json();
   return response({results:(j.features||[]).filter(x=>x.place_type?.some(t=>['poi','street'].includes(t))&&Array.isArray(x.center)&&Number.isFinite(x.center[0])&&Number.isFinite(x.center[1])).map(x=>({name:x.place_name,longitude:x.center[0],latitude:x.center[1]}))})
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
