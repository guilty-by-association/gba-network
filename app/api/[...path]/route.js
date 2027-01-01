import {pinThumbnailAllowed,pinThumbnailPublicationAllowed,publicPinThumbnailRecord} from '../../../lib/record-preview.mjs';
import {validReceiptId,RECEIPT_BATCH,recentReceipts} from '../../../lib/notification-state.mjs';
import {readJson,canRename,nextUsernameChange,validUsername,USERNAME_COOLDOWN_MS} from '../../../lib/account-security.mjs';
import {regions} from '../../../lib/regions';
import {accountRole,isStaff,canManageMember} from '../../../lib/staff-permissions.mjs';
import {NextResponse} from 'next/server';
import {notifyDiscord} from '../../../lib/discord';
import {validOrigin} from '../../../lib/origin.mjs';
import {tickerSettings} from '../../../lib/ticker.mjs';
import {inlineMediaIds} from '../../../lib/document-blocks.mjs';
import {lookupIncident} from '../../../lib/geocoding.mjs';
import {networkLinkEndpoints,organizationIds,pinConnectionAllowed,isPersonMarkerConnection,generalizeIncidentPoint,incidentAreaTextAllowed} from '../../../lib/network-graph.mjs';
import {adminClient,hash,makeToken,usernameOf,alias,clean,validSource,prohibited,must} from '../../../lib/backend';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const cookieName='__Host-gba-session';
const localCookie='gba-session';
const production=()=>process.env.NODE_ENV==='production';
const cookie=()=>production()?cookieName:localCookie;
const response=(x,status=200)=>NextResponse.json(x,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const bucket='gba-library';
const mediaTypes=['image/jpeg','image/png','image/webp','video/mp4','video/webm','audio/mpeg','audio/wav','audio/x-wav','audio/ogg','audio/mp4','audio/webm'];
const mediaSelect='id,title,caption,mime,ready,published,created_at,scope,published_at';
const mediaUrl=id=>'/api/media/'+id;
const markerLinkSelect='id,name,description,latitude,longitude,area_marker,report_id,gba_pin_labels(name)';
const peopleIds=folders=>new Set(folders.filter(f=>f.kind==='public-role').map(f=>f.id));
const thumbnailCanPublish=pin=>pinThumbnailPublicationAllowed(pin,prohibited((pin.name||'')+' '+(pin.description||'')),pin.gba_media?.marker_image_review||'unreviewed');
const markerReviewSelect='id,mime,scope,ready,published,object_path,marker_image_review';
async function reviewMarkerMedia(db,item,{retry=false}={}){
 if(!item?.ready||!item.mime?.startsWith('image/'))return 'unreviewed';
 if(item.marker_image_review!=='unreviewed'&&!(retry&&item.marker_image_review==='unavailable'))return item.marker_image_review;
 let review='unavailable';
 try{
  const info=await must(db.storage.from(bucket).info(item.object_path));
  if(info.size>15*1024*1024)review='withheld';
  else if(info.size>0){const blob=await must(db.storage.from(bucket).download(item.object_path));const {screenMarkerImage}=await import('../../../lib/marker-image-screen.mjs');review=await screenMarkerImage(await blob.arrayBuffer());}
 }catch{review='unavailable'}
 await must(db.from('gba_media').update({marker_image_review:review}).eq('id',item.id));return review;
}
const archiveTables={folder:'gba_folders',report:'gba_reports',media:'gba_media',pin:'gba_map_pins',network:'gba_networks'};
async function exists(db,kind,id){return validId(id)&&archiveTables[kind]&&!!await must(db.from(archiveTables[kind]).select('id').eq('id',id).maybeSingle())}
function visibleFolders(rows){const all=new Map(rows.map(x=>[x.id,x]));return rows.filter(x=>{const seen=new Set();while(x){if(!x.published||seen.has(x.id))return false;seen.add(x.id);if(!x.parent_id)return true;x=all.get(x.parent_id)}return false})}
const forbidden=()=>response({error:'Administrator required.'},403);
const time=()=>new Date().toISOString();
const validId=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
async function person(req,db){
 const token=req.cookies.get(cookie())?.value;if(!token||token.length>100)return null;
 const session=await must(db.from('gba_sessions').select('user_id').eq('token_hash',hash(token)).gt('expires_at',time()).maybeSingle());if(!session)return null;
 const profile=await must(db.from('gba_profiles').select('id,username,banned,username_changed_at,password_reset_required,created_at,moderator').eq('id',session.user_id).maybeSingle());if(!profile||profile.banned)return null;
 const admin=await must(db.from('gba_admin').select('user_id').eq('slot',1).maybeSingle());const role=accountRole(profile,admin?.user_id);return {...profile,ownerId:admin?.user_id,role,admin:role==='admin',moderator:role==='moderator',staff:isStaff(role)};
}
async function limit(db,key,max){return await must(db.rpc('gba_rate_limit',{p_bucket:hash(key),p_max:max}))}
async function validPreview(db,id){return id==null||id===''||(validId(id)&&!!await must(db.from('gba_media').select('id').eq('id',id).eq('ready',true).eq('published',true).maybeSingle()))}
const publicPreview=(x,ids)=>({...x,preview_media_id:ids.has(x.preview_media_id)?x.preview_media_id:null});
const thumbnailKinds=['organization','public-role'];
const thumbnailMime=m=>/^(image|video)\//.test(m||'');
const thumbnailScope=m=>['gallery','library','thumbnail'].includes(m.scope)&&thumbnailMime(m.mime);
const publicThumbnail=(record,thumbs,ids,kind='folder')=>{const item=kind==='pin'||thumbnailKinds.includes(record.kind)?thumbs.get(record.preview_media_id):null;return item?{...record,thumbnail:{id:item.id,mime:item.mime,url:mediaUrl(item.id),title:kind==='pin'?'Marker thumbnail':'Directory thumbnail',ready:true,published:true}}:publicPreview(record,ids)};
async function publiclyUsedThumbnail(db,id){
 const candidates=await must(db.from('gba_folders').select('id').eq('preview_media_id',id).in('kind',thumbnailKinds).eq('published',true));
 const pins=await must(db.from('gba_map_pins').select('id,name,description,gba_pin_labels(name),report_id,gba_reports(published),gba_media(marker_image_review)').eq('preview_media_id',id));
 if(pins.some(x=>(!x.report_id||x.gba_reports?.published)&&thumbnailCanPublish(x)))return true;
 if(!candidates.length)return false;
 const ids=new Set(candidates.map(x=>x.id)),folders=await must(db.from('gba_folders').select('id,parent_id,published'));
 return visibleFolders(folders).some(x=>ids.has(x.id));
}
async function run(req,{params}){
 try {
 const path=(await params).path.join('/'),method=req.method;
 const db=adminClient();
 if(method!=='GET'){const origin=req.headers.get('origin');if(!validOrigin(origin,req.headers.get('sec-fetch-site'),req.nextUrl.origin))return response({error:'Invalid origin.'},403);if(!req.headers.get('content-type')?.includes('application/json'))return response({error:'JSON required.'},415)}
 if(path==='marker-screen-probe'&&method==='GET'&&process.env.VERCEL_ENV==='preview'){const {screenMarkerImage}=await import('../../../lib/marker-image-screen.mjs');const result=await screenMarkerImage(Buffer.from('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','base64'));return response({result})}
 if(path==='session'&&method==='GET'){const p=await person(req,db);return response({signedIn:!!p,username:p?.username,notificationScope:p?hash("notice:"+p.id):null,notificationStart:p?.created_at||null,passwordResetRequired:!!p?.password_reset_required,nextUsernameChange:nextUsernameChange(p?.username_changed_at),admin:!!p?.admin,moderator:!!p?.moderator,staff:!!p?.staff,role:p?.role||'member',online:true,emailSignup:process.env.GBA_EMAIL_SIGNUP_ENABLED==='true'})}
 if(path==='map-pins'&&method==='GET'){
 const pins=await must(db.from('gba_map_pins').select('id,latitude,longitude,area_marker,label_id,gba_pin_labels(name),name,description,report_id,preview_media_id,updated_at,gba_reports(title,published),gba_media(marker_image_review)').order('updated_at',{ascending:true}).limit(5000));
 const visiblePins=pins.filter(x=>!x.report_id||x.gba_reports?.published).map(x=>publicPinThumbnailRecord(x,thumbnailCanPublish(x)));
 const publicMedia=await must(db.from('gba_media').select('id').eq('ready',true).eq('published',true).neq('scope','thumbnail'));const mediaIds=new Set(publicMedia.map(x=>x.id));
 const thumbIds=[...new Set(visiblePins.map(x=>x.preview_media_id).filter(Boolean))];
 const thumbs=new Map((thumbIds.length?await must(db.from('gba_media').select('id,mime,scope').eq('ready',true).in('id',thumbIds)):[]).filter(thumbnailScope).map(x=>[x.id,x]));
 return response({pins:visiblePins.map(({gba_reports,gba_pin_labels,gba_media,...x})=>({...publicThumbnail(x,thumbs,mediaIds,'pin'),label:gba_pin_labels?.name||'',report_title:gba_reports?.title||''}))})
 }
 if(path==='gallery'&&method==='GET'){
 const items=await must(db.from('gba_media').select(mediaSelect).eq('ready',true).eq('published',true).neq('scope','thumbnail').order('created_at',{ascending:false}));
 return response({items:items.map(x=>({...x,url:mediaUrl(x.id)}))})
 }
 if(path.startsWith('media/')&&method==='GET'){
 const id=path.split('/')[1];if(!validId(id))return response({error:'Not found.'},404);
 const item=await must(db.from('gba_media').select('object_path,ready,published,scope,mime').eq('id',id).maybeSingle());
 if(!item?.ready)return response({error:'Not found.'},404);
 if(!item.published||item.scope==='thumbnail'){
 const user=await person(req,db);
 if(!user?.staff||user.password_reset_required){const links=await must(db.from('gba_report_media').select('gba_reports!inner(published)').eq('media_id',id).eq('gba_reports.published',true).limit(1));if(!links.length&&(!thumbnailScope(item)||!await publiclyUsedThumbnail(db,id)))return response({error:'Not found.'},404)}
 }
 const signed=await must(db.storage.from(bucket).createSignedUrl(item.object_path,120));
 return NextResponse.redirect(signed.signedUrl,{status:307,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}})
 }
 if(path==='reports'&&method==='GET'){const [reports,allFolders,networks,announcements,folderLinks,networkLinks]=await Promise.all([
 must(db.from('gba_reports').select('*').eq('published',true).order('updated_at',{ascending:false})),
 must(db.from('gba_folders').select('*').order('name')),
 must(db.from('gba_networks').select('*').order('name')),
 must(db.from('gba_announcements').select('*').eq('published',true).order('updated_at',{ascending:false})),must(db.from('gba_folder_links').select('*')),must(db.from('gba_network_links').select('*'))
 ]);const folders=visibleFolders(allFolders);const folderIds=new Set(folders.map(f=>f.id));const organizations=organizationIds(folders);const attachments=await must(db.from('gba_report_media').select('report_id,gba_reports!inner(published),gba_media!inner('+mediaSelect+')').eq('gba_reports.published',true).eq('gba_media.ready',true));
 const publicReports=reports.map(r=>({...r,source_url:validSource(r.source_url),references_extra:(Array.isArray(r.references_extra)?r.references_extra:[]).map(x=>({...x,url:validSource(x?.url)})),folder_id:folderIds.has(r.folder_id)?r.folder_id:null,attachments:attachments.filter(a=>a.report_id===r.id).map(a=>({...a.gba_media,url:mediaUrl(a.gba_media.id)}))}));const reportIds=new Set(publicReports.map(r=>r.id));
 const publicMedia=await must(db.from('gba_media').select('id').eq('ready',true).eq('published',true).neq('scope','thumbnail'));const mediaIds=new Set(publicMedia.map(x=>x.id));
 const thumbIds=[...new Set(folders.filter(f=>thumbnailKinds.includes(f.kind)&&f.preview_media_id).map(f=>f.preview_media_id))];
 const thumbs=new Map((thumbIds.length?await must(db.from('gba_media').select('id,mime,scope').eq('ready',true).in('id',thumbIds)):[]).filter(thumbnailScope).map(x=>[x.id,x]));
 const publicPins=await must(db.from('gba_map_pins').select(markerLinkSelect));const pinIds=new Set(publicPins.filter(x=>!x.report_id||reportIds.has(x.report_id)).map(x=>x.id));
 
 const visible=(kind,id)=>kind==='folder'?folderIds.has(id):kind==='report'?reportIds.has(id):kind==='media'?mediaIds.has(id):kind==='pin'?pinIds.has(id):kind==='network'?networks.some(n=>n.id===id):false;
 return response({reports:publicReports,folders:folders.map(x=>({...publicThumbnail(x,thumbs,mediaIds),source_url:validSource(x.source_url)})),networks:networks.map(x=>({...publicPreview(x,mediaIds),source_url:validSource(x.source_url)})),announcements:announcements.map(x=>publicPreview(x,mediaIds)),folderLinks:folderLinks.filter(x=>folderIds.has(x.folder_id)&&(x.target_kind!=='pin'||pinConnectionAllowed('folder',x.folder_id,'pin',x.target_id,organizations))&&visible(x.target_kind,x.target_id)),networkLinks:networkLinks.filter(x=>visible(x.source_kind,x.source_id)&&visible(x.target_kind,x.target_id)&&pinConnectionAllowed(x.source_kind,x.source_id,x.target_kind,x.target_id,organizations)).map(x=>({...x,source_url:validSource(x.source_url)}))})}
 if(path==='redactions'&&method==='POST'){
  const ip=req.headers.get('x-vercel-forwarded-for')||req.headers.get('x-forwarded-for')?.split(',')[0]||'unknown';
  if(!await limit(db,'redact:'+ip,8))return response({error:'Too many requests.'},429);
  const v=await readJson(req),detail=clean(v.detail,1500),id=clean(v.report_id,36);
  if(!validId(id)||!['Privacy','Safety','Minor','Correction','Other'].includes(v.reason)||!detail||prohibited(detail))return response({error:'Provide a report ID, reason and explanation without private identifiers.'},400);
  const report=await must(db.from('gba_reports').select('id').eq('id',id).eq('published',true).maybeSingle());if(!report)return response({error:'Report not found.'},404);
  const saved=await must(db.from('gba_redactions').insert({report_id:id,reason:v.reason,detail}).select('id').single());await notifyDiscord('redaction',saved.id);return response({ok:true},201)
 }
 if(path==='auth/register'&&method==='POST'||path==='auth/login'&&method==='POST'){
  const v=await readJson(req),name=usernameOf(v.username),password=typeof v.password==='string'?v.password:'';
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
   const {data,error}=await db.auth.admin.createUser({email:alias(crypto.randomUUID()),password,email_confirm:true});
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
   const v=await readJson(req),name=usernameOf(v.username),email=clean(v.email,254).toLowerCase();
   if(process.env.GBA_EMAIL_SIGNUP_ENABLED!=='true')return response({error:'Email signup is not configured.'},503);
   const ip=req.headers.get('x-vercel-forwarded-for')||'unknown';
   if(!await limit(db,'resend:'+ip,5)||!await limit(db,'resend-name:'+name,3))return response({error:'Try again later.'},429);
   const profile=await must(db.from('gba_profiles').select('id,banned').eq('username',name).maybeSingle());
   if(profile&&!profile.banned){const {data}=await db.auth.admin.getUserById(profile.id);if(data.user?.email?.toLowerCase()===email&&!data.user.email_confirmed_at)await adminClient().auth.resend({type:'signup',email,options:{emailRedirectTo:process.env.APP_ORIGIN||req.nextUrl.origin}})}
   return response({ok:true})
 }
 if(path==='auth/logout'&&method==='POST'){const token=req.cookies.get(cookie())?.value;if(token)await must(db.from('gba_sessions').delete().eq('token_hash',hash(token)));const out=response({ok:true});out.cookies.set(cookie(),'',{httpOnly:true,secure:production(),sameSite:'strict',path:'/',maxAge:0});return out}
 if(path==='auth/reset-request'&&method==='POST'){
  const v=await readJson(req),name=usernameOf(v.username),ip=req.headers.get('x-vercel-forwarded-for')||'unknown';
  if(!validUsername(name))return response({error:'Enter your username.'},400);
  if(!await limit(db,'reset-ip:'+ip,5)||!await limit(db,'reset-name:'+name,2))return response({error:'Try again later.'},429);
  const profile=await must(db.from('gba_profiles').select('id,banned').eq('username',name).maybeSingle());
  if(profile&&!profile.banned)await must(db.from('gba_profiles').update({password_reset_requested_at:time()}).eq('id',profile.id));
  return response({ok:true});
 }
 const p=await person(req,db);if(!p)return response({error:'Sign in required.'},401);
 if(path==='account/complete-reset'&&method==='POST'){
  if(!p.password_reset_required)return response({error:'No reset pending.'},400);
  if(!await limit(db,'complete-reset:'+p.id,5))return response({error:'Try again later.'},429);
  const v=await readJson(req),current=typeof v.current==='string'?v.current:'',password=typeof v.password==='string'?v.password:'';
  if(current.length<12||current.length>128||password.length<12||password.length>128||password===current)return response({error:'Enter your temporary password and a different new password (12–128 characters).'},400);
  const {data:identity}=await db.auth.admin.getUserById(p.id);
  if(!identity.user?.email)return response({error:'Account unavailable.'},403);
  const {data:auth,error:authError}=await adminClient().auth.signInWithPassword({email:identity.user.email,password:current});
  if(authError||auth.user?.id!==p.id)return response({error:'Incorrect temporary password.'},401);
  const {error}=await db.auth.admin.updateUserById(p.id,{password});if(error)return response({error:'Password could not be changed.'},400);
  await must(db.from('gba_sessions').delete().eq('user_id',p.id));
  await must(db.from('gba_profiles').update({password_reset_required:false,password_reset_requested_at:null}).eq('id',p.id));
  const out=response({ok:true});out.cookies.set(cookie(),'',{httpOnly:true,secure:production(),sameSite:'strict',path:'/',maxAge:0});return out;
 }
 if(p.password_reset_required)return response({error:'Set your new password first.'},403);
 if(path==='account/notifications'&&method==='GET'){
  const read=[],dismissed=[],scope=hash('notice:'+p.id);
  for(let offset=0;;offset+=500){
   const rows=await must(db.from('gba_notification_receipts').select('event_id,action').eq('user_id',p.id).order('event_id').order('action').range(offset,offset+499));
   for(const row of rows)(row.action==='read'?read:dismissed).push(row.event_id);
   if(rows.length<500)break;
  }
  return response({scope,...recentReceipts({read,dismissed})});
 }
 if(path==='account/notifications'&&method==='POST'){
  const v=await readJson(req);
  if(v.scope!==hash('notice:'+p.id)||!Array.isArray(v.read)||!Array.isArray(v.dismissed)||v.read.length+v.dismissed.length>RECEIPT_BATCH||![...v.read,...v.dismissed].every(validReceiptId))return response({error:'Invalid notification actions.'},400);
  if(!await limit(db,'notifications:'+p.id,120))return response({error:'Too many notification changes.'},429);
  const rows=[...new Set(v.read)].map(event_id=>({user_id:p.id,event_id,action:'read'})).concat([...new Set(v.dismissed)].map(event_id=>({user_id:p.id,event_id,action:'dismissed'})));
  if(rows.length)await must(db.from('gba_notification_receipts').upsert(rows,{onConflict:'user_id,event_id,action',ignoreDuplicates:true}));
  return response({ok:true});
 }
 if(path==='account/username'&&method==='POST'){
  const v=await readJson(req),name=usernameOf(v.username),password=typeof v.password==='string'?v.password:'';
  if(!validUsername(name)||name===p.username||password.length<12||password.length>128)return response({error:'Enter a new username and your current password.'},400);
  if(!await limit(db,'rename:'+p.id,5))return response({error:'Too many attempts. Try again later.'},429);
  if(!canRename(p.username_changed_at))return response({error:'Username change available '+nextUsernameChange(p.username_changed_at).slice(0,10)+'.'},429);
  const {data:identity,error:lookupError}=await db.auth.admin.getUserById(p.id);
  if(lookupError||!identity.user?.email)return response({error:'Account unavailable.'},403);
  const {data:auth,error}=await adminClient().auth.signInWithPassword({email:identity.user.email,password});
  if(error||auth.user?.id!==p.id)return response({error:'Incorrect password.'},401);
  const cutoff=new Date(Date.now()-USERNAME_COOLDOWN_MS).toISOString();
  const {data:updated,error:writeError}=await db.from('gba_profiles').update({username:name,username_changed_at:time()}).eq('id',p.id).eq('banned',false).or('username_changed_at.is.null,username_changed_at.lte.'+cutoff).select('id').maybeSingle();
  if(writeError?.code==='23505')return response({error:'Username unavailable.'},409);
  if(writeError)throw Error('Username update failed.');
  if(!updated)return response({error:'Username change unavailable.'},409);
  return response({ok:true});
 }
 if(path==='submissions'&&method==='POST'){
  if(!await limit(db,'submission:'+p.id,10))return response({error:'Submission limit reached.'},429);
  const v=await readJson(req),subject=clean(v.subject,180),source=validSource(v.source),context=clean(v.context,2000);
  if(!subject||(!source&&!p.staff)||(v.source&&!source)||!context||v.attest!==true||prohibited(subject+' '+context))return response({error:'Enter an organizational subject, public HTTPS source and non-sensitive context.'},400);
  const saved=await must(db.from('gba_submissions').insert({user_id:p.id,subject,source_url:source,context}).select('id').single());await notifyDiscord('submission',saved.id);return response({ok:true},201);
 }
 if(path.startsWith('admin/')){
  if(!p.staff)return response({error:'Staff access required.'},403);
  if(method!=='GET'&&!await limit(db,'admin-write:'+p.id,150))return response({error:'Too many changes. Try again later.'},429);
  if(path==='admin/map-pins'&&method==='GET'){
   const [pins,labels]=await Promise.all([must(db.from('gba_map_pins').select('id,latitude,longitude,area_marker,label_id,gba_pin_labels(name),name,description,report_id,preview_media_id,gba_media(mime,marker_image_review)').order('updated_at',{ascending:true}).limit(5000)),must(db.from('gba_pin_labels').select('id,name').order('name'))]);return response({pins:pins.map(({gba_pin_labels,gba_media,...x})=>({...x,label:gba_pin_labels?.name||'',thumbnail_public_eligible:thumbnailCanPublish({...x,gba_pin_labels,gba_media}),thumbnail_review:gba_media?.marker_image_review||'unreviewed',thumbnail_mime:gba_media?.mime||''})),labels})
  }
  if(path==='admin/pin-labels'&&method==='POST'){
   const v=await readJson(req),name=clean(v.name,100);
   if(!name||prohibited(name)||v.id&&!validId(v.id))return response({error:'Enter a valid label name.'},400);
   const result=await (v.id?db.from('gba_pin_labels').update({name}).eq('id',v.id).select('id').single():db.from('gba_pin_labels').insert({name}).select('id').single());
   if(result.error?.code==='23505')return response({error:'Label already exists.'},409);
   if(result.error)throw Error('Label save failed.');
   return response({ok:true,id:result.data.id});
  }
  if(path==='admin/map-pins'&&['POST','DELETE'].includes(method)){
   const v=await readJson(req);
   if(v.id&&!validId(v.id))return response({error:'Invalid marker.'},400);
   if(method==='DELETE'){if(!validId(v.id))return response({error:'Select a marker first.'},400);await must(db.from('gba_map_pins').delete().eq('id',v.id));return response({ok:true})}
   if(typeof v.latitude!=='number'||typeof v.longitude!=='number'||!Number.isFinite(v.latitude)||!Number.isFinite(v.longitude)||Math.abs(v.latitude)>85||Math.abs(v.longitude)>180)return response({error:'Choose a valid map point.'},400);
   const name=clean(v.name,180),description=clean(v.description,3000),label_id=v.label_id||null;
   const pinLabel=label_id&&validId(label_id)?await must(db.from('gba_pin_labels').select('id,name').eq('id',label_id).maybeSingle()):null;
   if(label_id&&!pinLabel)return response({error:'Label not found.'},400);
   if(!name)return response({error:'Enter a marker name.'},400);
   if(v.attest!==true)return response({error:'Confirm editorial standards.'},400);
   if(prohibited(name)||/\b\d{3}-\d{2}-\d{4}\b/.test(description))return response({error:'Remove private identifiers from the marker text.'},400);
   if(v.report_id&&(!validId(v.report_id)||!await must(db.from('gba_reports').select('id').eq('id',v.report_id).maybeSingle())))return response({error:'Report not found.'},400);
   const area_marker=v.area_marker===true;
   if(area_marker&&(!incidentAreaTextAllowed(name,description,pinLabel?.name||'')||prohibited(name+' '+description)))return response({error:'Incident areas cannot contain private identifiers, personal locations or precise addresses.'},400);
   const point=area_marker?generalizeIncidentPoint(v.latitude,v.longitude):{latitude:Number(v.latitude.toFixed(6)),longitude:Number(v.longitude.toFixed(6))};
   const pin={label_id,name,description,report_id:v.report_id||null,...point,area_marker,updated_at:time()};
   if(Object.hasOwn(v,'preview_media_id')){
    const id=v.preview_media_id;
    if(id!==null){if(!validId(id)||v.preview_attest!==true)return response({error:'Confirm public thumbnail display.'},400);
    const media=await must(db.from('gba_media').select(markerReviewSelect).eq('id',id).maybeSingle());
    if(!pinThumbnailAllowed(media))return response({error:'Choose an approved thumbnail.'},400);
    await reviewMarkerMedia(db,media)}
    pin.preview_media_id=id
   }else if(v.id){
    const current=await must(db.from('gba_map_pins').select('preview_media_id').eq('id',v.id).maybeSingle());
    if(current?.preview_media_id){const media=await must(db.from('gba_media').select(markerReviewSelect).eq('id',current.preview_media_id).maybeSingle());await reviewMarkerMedia(db,media,{retry:true})}
   }
   const saved=v.id?await must(db.from('gba_map_pins').update(pin).eq('id',v.id).select('id').single()):await must(db.from('gba_map_pins').insert(pin).select('id').single());
   return response({ok:true,id:saved.id})
  }
  if(path==='admin/marker-thumbnail-review'&&method==='POST'){
   const v=await readJson(req);if(!validId(v.id))return response({error:'Select a marker.'},400);
   const pin=await must(db.from('gba_map_pins').select('preview_media_id').eq('id',v.id).maybeSingle());if(!pin?.preview_media_id)return response({error:'No attached thumbnail.'},404);
   const media=await must(db.from('gba_media').select(markerReviewSelect).eq('id',pin.preview_media_id).maybeSingle());if(!media?.ready||!media.mime?.startsWith('image/'))return response({error:'Select an image thumbnail.'},400);
   const review=await reviewMarkerMedia(db,media,{retry:true});return response({ok:true,review});
  }
  if(path==='admin/media'&&method==='GET'){
   const items=await must(db.from('gba_media').select(mediaSelect).order('created_at',{ascending:false}));
   return response({items:items.map(x=>({...x,url:mediaUrl(x.id)}))})
  }
  if(path==='admin/media'&&method==='POST'){
   const v=await readJson(req),title=clean(v.title,180),caption=clean(v.caption,1000),scope=['report','gallery','library','thumbnail'].includes(v.scope)?v.scope:'library';
   if(!title||!mediaTypes.includes(v.mime)||(scope==='thumbnail'&&!v.mime.startsWith('image/'))||v.attest!==true||prohibited(title+' '+caption)||!Number.isInteger(v.size)||v.size<1||v.size>52428800)return response({error:'Choose an approved photo or video up to 50 MB and confirm editorial standards.'},400);
   const id=crypto.randomUUID(),object_path=id;
   const upload=await must(db.storage.from(bucket).createSignedUploadUrl(object_path));
   await must(db.from('gba_media').insert({id,object_path,title,caption,mime:v.mime,scope}));
   return response({id,uploadUrl:upload.signedUrl})
  }
  if(path==='admin/media/finalize'&&method==='POST'){
   const v=await readJson(req);if(!validId(v.id))return response({error:'Invalid media.'},400);
   const item=await must(db.from('gba_media').select('*').eq('id',v.id).maybeSingle());if(!item)return response({error:'Not found.'},404);
   const info=await must(db.storage.from(bucket).info(item.object_path));
   if(info.contentType!==item.mime||!info.size||info.size>52428800)return response({error:'Uploaded file does not match the approved type or size.'},400);
   await must(db.from('gba_media').update({ready:true}).eq('id',v.id));return response({ok:true})
  }
  if(path==='admin/media/publish'&&method==='POST'){
   const v=await readJson(req);if(!validId(v.id)||typeof v.published!=='boolean')return response({error:'Invalid media.'},400);
   await must(db.from('gba_media').update({published:v.published,published_at:v.published?time():null}).eq('id',v.id).eq('ready',true).neq('scope','report').neq('scope','thumbnail').select('id').single());return response({ok:true})
  }
  if(path==='admin/media'&&method==='DELETE'){
   const v=await readJson(req);if(!validId(v.id))return response({error:'Invalid media.'},400);
   const item=await must(db.from('gba_media').select('object_path').eq('id',v.id).maybeSingle());if(!item)return response({error:'Not found.'},404);
   await must(db.storage.from(bucket).remove([item.object_path]));await must(db.from('gba_media').delete().eq('id',v.id));return response({ok:true})
  }
  if(path==='admin/reports'&&method==='GET'){
   const [reports,links]=await Promise.all([must(db.from('gba_reports').select('*').order('updated_at',{ascending:false})),must(db.from('gba_report_media').select('report_id,media_id'))]);
   return response({reports:reports.map(r=>({...r,media_ids:links.filter(x=>x.report_id===r.id).map(x=>x.media_id)}))})
  }
  if(path==='admin/submissions'&&method==='GET'){return response({submissions:await must(db.from('gba_submissions').select('id,subject,source_url,context,created_at,status').order('created_at',{ascending:false}).limit(200))})}
  if(path==='admin/reports'&&method==='POST'){
   const v=await readJson(req),title=clean(v.title,180),summary=clean(v.summary,500),body=clean(v.body,100000),source_url=validSource(v.source_url),status=v.status;
   if(!title||!body||(v.source_url&&!source_url)||!['Verified','Under review','Unverified'].includes(status)||v.attest!==true||prohibited(title+' '+summary+' '+body))return response({error:'A report title, body, evidence status and editorial confirmation are required. Any provided URL must be HTTPS. Remove private identifiers.'},400);
   const tags=Array.isArray(v.tags)?[...new Set(v.tags.map(t=>clean(t,40)).filter(Boolean))].slice(0,12):[];
   const region=typeof v.region==='string'&&Object.hasOwn(regions,v.region)?v.region:'';
   const references_extra=Array.isArray(v.references_extra)?v.references_extra.slice(0,12).map(x=>({label:clean(x?.label,120),url:validSource(x?.url),kind:['Photo','Video','Document','Source'].includes(x?.kind)?x.kind:'Source'})).filter(x=>x.label):[];
   if(prohibited(tags.join(' ')+' '+references_extra.map(x=>x.label).join(' ')))return response({error:'Remove private identifiers from tags.'},400);
   for(const [key,table] of [['folder_id','gba_folders'],['network_id','gba_networks']]){
     if(v[key]&&(!validId(v[key])||!await must(db.from(table).select('id').eq('id',v[key]).maybeSingle())))return response({error:'Unknown folder or network.'},400);
   }
   const report={title,summary,body,source_url,status,tags,region,references_extra,folder_id:v.folder_id||null,network_id:v.network_id||null,published:v.published===true,pinned:v.pinned===true,updated_at:time()};
   if(v.id&&!validId(v.id))return response({error:'Invalid report ID.'},400);
   const mediaIds=Array.isArray(v.media_ids)?[...new Set(v.media_ids)]:[];
   if(mediaIds.length>30||mediaIds.some(id=>!validId(id))||[...inlineMediaIds(body)].some(id=>!mediaIds.includes(id)))return response({error:'Invalid attachments.'},400);
   if(mediaIds.length){const found=await must(db.from('gba_media').select('id').in('id',mediaIds).eq('ready',true).neq('scope','thumbnail'));if(found.length!==mediaIds.length)return response({error:'An attachment is unavailable.'},400)}
   const saved=v.id?await must(db.from('gba_reports').update(report).eq('id',v.id).select('id').single()):await must(db.from('gba_reports').insert(report).select('id').single());
   if(Array.isArray(v.media_ids)){await must(db.from('gba_report_media').delete().eq('report_id',saved.id));if(mediaIds.length)await must(db.from('gba_report_media').insert(mediaIds.map(media_id=>({report_id:saved.id,media_id}))))}
   return response({ok:true});
  }
  if(path==='admin/reports'&&method==='DELETE'){const v=await readJson(req);if(!validId(v.id))return response({error:'Invalid ID.'},400);await must(db.from('gba_reports').delete().eq('id',v.id));return response({ok:true})}
  if(path==='admin/workspace'&&method==='GET'){
   const [folders,networks,announcements,members,redactions,folderLinks,networkLinks,pins]=await Promise.all([
    must(db.from('gba_folders').select('*').order('name')),must(db.from('gba_networks').select('*').order('name')),
    must(db.from('gba_announcements').select('*').order('updated_at',{ascending:false})),
    must(db.from('gba_profiles').select(p.admin?'id,username,created_at,banned,moderator,password_reset_requested_at,password_reset_required':'id,username,created_at,banned,moderator').order('created_at',{ascending:false}).limit(500)),
    must(db.from('gba_redactions').select('*').order('created_at',{ascending:false}).limit(200)),must(db.from('gba_folder_links').select('*')),must(db.from('gba_network_links').select('*')),must(db.from('gba_map_pins').select(markerLinkSelect))
   ]);const people=peopleIds(folders);return response({folders,networks,announcements,members:members.map(m=>({...m,role:accountRole(m,p.ownerId),admin:m.id===p.ownerId,moderator:m.id!==p.ownerId&&m.moderator===true})),redactions,folderLinks:folderLinks.filter(x=>!isPersonMarkerConnection('folder',x.folder_id,x.target_kind,x.target_id,people)),networkLinks:networkLinks.filter(x=>!isPersonMarkerConnection(x.source_kind,x.source_id,x.target_kind,x.target_id,people)),pins:pins.map(({gba_pin_labels,...x})=>({...x,label:gba_pin_labels?.name||''}))})
  }
  if(['admin/directory-thumbnail','admin/pin-thumbnail'].includes(path)&&method==='POST'){
   const isPin=path==='admin/pin-thumbnail';
   const v=await readJson(req),id=v.preview_media_id;
   if(!validId(v.id)||!(id===null||validId(id)))return response({error:'Invalid thumbnail.'},400);
   if(id!==null){
    if(isPin&&!await exists(db,'pin',v.id))return response({error:'Entry not found.'},404);
    if(v.attest!==true)return response({error:'Confirm public display.'},400);
    const media=await must(db.from('gba_media').select(isPin?markerReviewSelect:'id,mime,scope,published').eq('id',id).eq('ready',true).maybeSingle());
    if(!media||!(thumbnailScope(media)||(isPin&&media.published&&['gallery','library'].includes(media.scope)&&media.mime?.startsWith('audio/'))))return response({error:'Choose an approved photo or video.'},400);
    if(isPin)await reviewMarkerMedia(db,media);
   }
   const update=db.from(isPin?'gba_map_pins':'gba_folders').update({preview_media_id:id}).eq('id',v.id);
   const saved=await must((isPin?update:update.in('kind',['organization','public-role'])).select('id').maybeSingle());
   if(!saved)return response({error:'Entry not found.'},404);
   return response({ok:true,id:saved.id});
  }
  if(['admin/folders','admin/networks','admin/announcements'].includes(path)&&['POST','DELETE'].includes(method)){
    const kind=path.split('/')[1],table='gba_'+kind,v=await readJson(req);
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
      if(kind==='networks'){data.updated_at=time();data.source_url=validSource(v.source_url);if(v.source_url&&!data.source_url)return response({error:'Use a valid HTTPS source URL or leave it blank.'},400)}
      if(kind==='folders'){
       data.kind=['organization','public-role','topic'].includes(v.kind)?v.kind:'organization';data.parent_id=v.parent_id||null;data.published=v.published!==false;data.updated_at=time();data.source_url=validSource(v.source_url)||null;
       if(v.source_url&&!data.source_url)return response({error:'Use a valid HTTPS source URL or leave it blank.'},400);
       if(data.kind==='public-role'&&v.attest!==true)return response({error:'Public professional role folders require editorial confirmation.'},400);
       if(data.parent_id){let next=data.parent_id;const seen=new Set(v.id?[v.id]:[]);while(next){if(seen.has(next)||!validId(next))return response({error:'Invalid folder hierarchy.'},400);seen.add(next);const parent=await must(db.from('gba_folders').select('parent_id').eq('id',next).maybeSingle());if(!parent)return response({error:'Parent not found.'},400);next=parent.parent_id}}
       if(!['organization','public-role'].includes(data.kind)&&v.id){const pinLinks=await must(db.from('gba_folder_links').select('id').eq('folder_id',v.id).eq('target_kind','pin').limit(1));if(pinLinks.length)return response({error:'Remove incident map links before changing folder type.'},400)}
      }
    }
    if(Object.hasOwn(v,'preview_media_id')){if(!await validPreview(db,v.preview_media_id))return response({error:'Choose published Gallery media.'},400);data.preview_media_id=v.preview_media_id||null}
    const saved=v.id?await must(db.from(table).update(data).eq('id',v.id).select('id').single()):await must(db.from(table).insert(data).select('id').single());
    return response({ok:true,id:saved.id})
  }
  if(path==='admin/folder-links'&&['POST','DELETE'].includes(method)){
   const v=await readJson(req);if(method==='DELETE'){if(!validId(v.id))return response({error:'Invalid link.'},400);await must(db.from('gba_folder_links').delete().eq('id',v.id));return response({ok:true})}
   if(!validId(v.folder_id)||!['report','media','pin'].includes(v.target_kind)||!await exists(db,v.target_kind,v.target_id))return response({error:'Select existing records.'},400);
   let f=await must(db.from('gba_folders').select('id,kind,parent_id').eq('id',v.folder_id).maybeSingle());if(!f)return response({error:'Folder not found.'},404);
   if(v.target_kind==='pin'){
    const folders=await must(db.from('gba_folders').select('id,kind,parent_id'));
    if(!pinConnectionAllowed('folder',v.folder_id,'pin',v.target_id,organizationIds(folders)))return response({error:'Only organizations can connect directly to markers from the Directory.'},400);
   }
   const label=clean(v.label,180);if(prohibited(label))return response({error:'Remove private identifiers.'},400);
   await must(db.from('gba_folder_links').upsert({folder_id:v.folder_id,target_kind:v.target_kind,target_id:v.target_id,label},{onConflict:'folder_id,target_kind,target_id'}));return response({ok:true})
  }
  if(path==='admin/network-links'&&['POST','DELETE'].includes(method)){
   const v=await readJson(req);if(method==='DELETE'){if(!validId(v.id))return response({error:'Invalid link.'},400);await must(db.from('gba_network_links').delete().eq('id',v.id));return response({ok:true})}
   const endpoints=networkLinkEndpoints(v.source_kind,v.source_id,v.target_kind,v.target_id);
   const relationship=clean(v.relationship,180)||'Connected',source_url=v.source_url?validSource(v.source_url):'';
   if(!endpoints||!await exists(db,endpoints.source_kind,endpoints.source_id)||!await exists(db,endpoints.target_kind,endpoints.target_id)||(v.source_url&&!source_url)||prohibited(relationship))return response({error:'Select distinct records and a valid optional source.'},400);
   for(const [kind,id] of [[endpoints.source_kind,endpoints.source_id],[endpoints.target_kind,endpoints.target_id]]){if(kind==='media'){const item=await must(db.from('gba_media').select('scope,ready').eq('id',id).maybeSingle());if(!item?.ready||item.scope==='thumbnail')return response({error:'Select existing media records.'},400)}}
   // Existing connections may be filed under a different network. Do not duplicate them.
   const {source_kind,source_id,target_kind,target_id}=endpoints;
   if(source_kind==='pin'||target_kind==='pin'){
    const folders=await must(db.from('gba_folders').select('id,kind,parent_id'));
    if(!pinConnectionAllowed(source_kind,source_id,target_kind,target_id,organizationIds(folders)))return response({error:'People-to-Marker connections are unavailable.'},400);
   }
   const forward=await must(db.from('gba_network_links').select('id').eq('source_kind',source_kind).eq('source_id',source_id).eq('target_kind',target_kind).eq('target_id',target_id).limit(1));
   const reverse=await must(db.from('gba_network_links').select('id').eq('source_kind',target_kind).eq('source_id',target_id).eq('target_kind',source_kind).eq('target_id',source_id).limit(1));
   if(forward.length||reverse.length)return response({ok:true});
   await must(db.from('gba_network_links').upsert({...endpoints,relationship,source_url},{onConflict:'network_id,source_kind,source_id,target_kind,target_id'}));return response({ok:true})
  }
  if(path==='admin/place-search'&&method==='POST'){
   const v=await readJson(req),q=clean(v.query,180),key=process.env.MAPTILER_SERVER_KEY;
   if(!key)return response({error:'MapTiler API key missing. Add MAPTILER_SERVER_KEY in Vercel, then redeploy.'},503);
   if(!q||q.length<3)return response({error:'Enter a public incident address or coordinates.'},400);
   if(!await limit(db,'place:'+p.id,20))return response({error:'Search limit reached.'},429);
   try{return response(await lookupIncident(q,key))}catch(e){return response({error:e.status?e.message:'Address search unavailable.'},e.status||502)}
  }
  if(path==='admin/members/reset-password'&&method==='POST'){
   if(!p.admin)return forbidden();
   const v=await readJson(req);
   if(!validId(v.id)||v.id===p.id||v.verified!==true)return response({error:'Verify the member’s identity before resetting their password.'},400);
   const member=await must(db.from('gba_profiles').select('id,banned').eq('id',v.id).maybeSingle());
   if(!member||member.banned)return response({error:'Member unavailable.'},404);
   const temporaryPassword=makeToken();
   await must(db.from('gba_profiles').update({password_reset_required:true}).eq('id',member.id));
   await must(db.from('gba_sessions').delete().eq('user_id',member.id));
   const {error}=await db.auth.admin.updateUserById(member.id,{password:temporaryPassword});
   if(error){throw Error('Password reset failed. Retry after verifying identity.')}
   await must(db.from('gba_sessions').delete().eq('user_id',member.id));
   await must(db.from('gba_profiles').update({password_reset_requested_at:null}).eq('id',member.id));
   return response({ok:true,temporaryPassword});
  }
  if(path==='admin/members/role'&&method==='POST'){
   if(!p.admin)return forbidden();
   const v=await readJson(req);if(!validId(v.id)||!['member','moderator'].includes(v.role))return response({error:'Invalid role.'},400);
   const result=await must(db.rpc('gba_manage_member',{p_actor:p.id,p_target:v.id,p_action:'role',p_value:v.role==='moderator'}));
   if(result!=='ok')return response({error:result==='missing'?'Member not found.':'Role change not permitted.'},result==='missing'?404:403);
   return response({ok:true});
  }
  if(path==='admin/members'&&['POST','DELETE'].includes(method)){
   const v=await readJson(req);if(!validId(v.id))return response({error:'Invalid member.'},400);
   const member=await must(db.from('gba_profiles').select('id,banned,moderator').eq('id',v.id).maybeSingle());if(!member)return response({error:'Member not found.'},404);
   const action=method==='DELETE'?'delete':'ban';
   if(!canManageMember(p.role,accountRole(member,p.ownerId),action))return forbidden();
   if(method==='DELETE'){
    await must(db.from('gba_sessions').delete().eq('user_id',member.id));
    const {error}=await db.auth.admin.deleteUser(member.id);if(error)throw new Error('Account removal failed.');
   }else{
    if(typeof v.banned!=='boolean')return response({error:'Invalid action.'},400);
    const result=await must(db.rpc('gba_manage_member',{p_actor:p.id,p_target:member.id,p_action:'ban',p_value:v.banned}));
    if(result!=='ok')return response({error:result==='missing'?'Member not found.':'Member action not permitted.'},result==='missing'?404:403);
   }return response({ok:true})
  }
  if(path==='admin/redactions'&&method==='POST'){const v=await readJson(req);if(!validId(v.id)||!['reviewed','resolved','pending'].includes(v.status))return response({error:'Invalid state.'},400);await must(db.from('gba_redactions').update({status:v.status}).eq('id',v.id));return response({ok:true})}
  if(path==='admin/submissions'&&method==='POST'){const v=await readJson(req);if(!validId(v.id)||!['reviewed','rejected'].includes(v.status))return response({error:'Invalid state.'},400);await must(db.from('gba_submissions').update({status:v.status}).eq('id',v.id));return response({ok:true})}
 }
 return response({error:'Not found.'},404);
 }catch(e){if(e?.status===400||e?.status===413)return response({error:e.message},e.status);console.error('GBA request failed:',e instanceof Error?e.message:'Unknown failure');return response({error:'Request failed.'},500)}
}
export const GET=run;export const POST=run;export const DELETE=run;
