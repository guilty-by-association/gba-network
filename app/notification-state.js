'use client';
import {useEffect,useRef,useState} from 'react';
import {EMPTY_RECEIPTS,mergeReceipts,loadReceipts,receiptDifference,RECEIPT_BATCH} from '../lib/notification-state.mjs';
export function useNotificationState(session){
 const scope=session===null?null:session.signedIn?(session.notificationScope||null):'guest';
 const [state,setState]=useState({scope:null,ready:false,...EMPTY_RECEIPTS});
 const control=useRef(null);
 useEffect(()=>{
  if(!scope)return;
  let storage;try{storage=window.localStorage}catch{}
  const load=()=>{let ticker=[];try{ticker=JSON.parse(sessionStorage.getItem('gba-dismissed-ticker')||'[]')}catch{}return mergeReceipts(storage?loadReceipts(storage,scope):EMPTY_RECEIPTS,{dismissed:ticker})};
  const c={scope,active:true,ready:scope==='guest',receipts:load(),running:false,sync:null};
  control.current=c;
  const publish=()=>{if(!c.active)return;try{storage?.setItem('gba-notifications-v2:'+scope,JSON.stringify(c.receipts))}catch{}setState({scope,ready:c.ready,...c.receipts})};
  c.merge=delta=>{c.receipts=mergeReceipts(c.receipts,load(),delta);publish()};
  c.sync=async()=>{
   if(!c.active||scope==='guest'||c.running)return;
   c.running=true;
   try{
    const res=await fetch('/api/account/notifications',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(6000)});
    if(!res.ok)throw Error('Sync unavailable');
    const remote=await res.json();
    if(remote.scope!==scope||!c.active)return;
    c.merge(remote);
    const pending=receiptDifference(c.receipts,mergeReceipts(remote));
    while(c.active&&(pending.read.length||pending.dismissed.length)){
     const read=pending.read.splice(0,RECEIPT_BATCH),dismissed=pending.dismissed.splice(0,RECEIPT_BATCH-read.length);
     const result=await fetch('/api/account/notifications',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope,read,dismissed}),keepalive:true});
     if(!result.ok)throw Error('Sync unavailable');
    }
   }catch{}finally{c.running=false;if(c.active){c.ready=true;publish()}}
  };
  publish();c.sync();
  const timer=setInterval(()=>c.sync(),20000);
  const storageChanged=e=>{if(e.key==='gba-notifications-v2:'+scope){c.receipts=mergeReceipts(c.receipts,load());setState({scope,ready:c.ready,...c.receipts})}};
  const visible=()=>{if(document.visibilityState==='visible')c.sync()};
  window.addEventListener('storage',storageChanged);document.addEventListener('visibilitychange',visible);
  return()=>{c.active=false;clearInterval(timer);window.removeEventListener('storage',storageChanged);document.removeEventListener('visibilitychange',visible)};
 },[scope]);
 const act=(action,ids)=>{const c=control.current;if(!c?.active||c.scope!==scope)return;c.merge({[action]:ids});if(scope!=='guest'){
  const pending=receiptDifference(c.receipts,{read:[],dismissed:[]})[action].filter(id=>ids.includes(id));
  for(let i=0;i<pending.length;i+=RECEIPT_BATCH){fetch('/api/account/notifications',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope,read:[],dismissed:[],[action]:pending.slice(i,i+RECEIPT_BATCH)}),keepalive:true}).catch(()=>{})}
 }};
 return {...(state.scope===scope&&scope?state:{ready:false,...EMPTY_RECEIPTS}),mark:ids=>act('read',ids),dismiss:ids=>act('dismissed',ids)};
}
