import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {createHash,randomBytes} from 'node:crypto';
export const adminClient=()=>{const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!url||!key)throw new Error('Server configuration is incomplete.');return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})};
export const hash=s=>createHash('sha256').update(s).digest('hex');
export const makeToken=()=>randomBytes(32).toString('base64url');
export const usernameOf=v=>typeof v==='string'?v.trim().toLowerCase():'';
export const alias=name=>name+'@accounts.gba.invalid';
export const clean=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
export function validSource(v){try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}}
export function prohibited(s){return /\b\d{3}-\d{2}-\d{4}\b|\b\d{3}[-. ]\d{3}[-. ]\d{4}\b|\b\d{1,6}\s+[\w. -]{2,35}\s(?:street|st\.?|avenue|ave\.?|road|rd\.?|drive|dr\.?|lane|ln\.?|court|ct\.?|boulevard|blvd\.?)\b|[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(s)}
export async function must(q){const {data,error}=await q;if(error)throw new Error('Database operation failed.');return data}
