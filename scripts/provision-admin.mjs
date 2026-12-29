import {createClient} from '@supabase/supabase-js';
import readline from 'node:readline/promises';
import {stdin,stdout} from 'node:process';
import {randomBytes} from 'node:crypto';
const {SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY}=process.env;
if(!SUPABASE_URL||!SUPABASE_SERVICE_ROLE_KEY)throw Error('Set the server-only Supabase variables first.');
const db=createClient(SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const existing=await db.from('gba_admin').select('slot').maybeSingle();
if(existing.error)throw Error('Migrate the database first.');
if(existing.data)throw Error('Administrator already assigned.');
const rl=readline.createInterface({input:stdin,output:stdout});
const name=(await rl.question('Administrator username: ')).trim().toLowerCase();rl.close();
if(!/^[a-z0-9_]{3,30}$/.test(name))throw Error('Invalid username.');
const pw=randomBytes(24).toString('base64url');
const {data,error}=await db.auth.admin.createUser({email:name+'@accounts.gba.invalid',password:pw,email_confirm:true});
if(error||!data.user)throw Error('Account creation failed.');
const id=data.user.id;
let r=await db.from('gba_profiles').insert({id,username:name});
if(r.error){await db.auth.admin.deleteUser(id);throw Error('Profile creation failed.')}
r=await db.from('gba_admin').insert({slot:1,user_id:id});
if(r.error){await db.auth.admin.deleteUser(id);throw Error('Administration assignment failed.')}
console.log('Administrator created. Save this one-time displayed password securely in your password manager:',pw);
