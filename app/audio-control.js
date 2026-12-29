'use client';
import {useEffect,useRef,useState} from 'react';
export function useArchiveAudio(){
 const [sound,setSound]=useState(false),[volume,setVolume]=useState(35);
 const context=useRef(null),gain=useRef(null),source=useRef(null),bufferPromise=useRef(null),wanted=useRef(true),level=useRef(35),lastHover=useRef(0),starting=useRef(false);
 const prepare=async()=>{
  if(!bufferPromise.current)bufferPromise.current=fetch('/archive-ambience.mp3').then(r=>{if(!r.ok)throw Error('Audio unavailable');return r.arrayBuffer()});
  return bufferPromise.current;
 };
 const start=async()=>{
  if(!wanted.current)return;
  if(starting.current){context.current?.resume().catch(()=>{});return;}
  starting.current=true;
  try{
   const AudioContext=window.AudioContext||window.webkitAudioContext;
   if(!AudioContext)return;
   if(!context.current){context.current=new AudioContext();gain.current=context.current.createGain();gain.current.gain.value=level.current/100;gain.current.connect(context.current.destination)}
   const ctx=context.current;
   await ctx.resume();
   if(!source.current){const bytes=await prepare();const buffer=await ctx.decodeAudioData(bytes.slice(0));if(!wanted.current)return;const node=ctx.createBufferSource();node.buffer=buffer;node.loop=true;node.connect(gain.current);node.start();source.current=node}
   gain.current.gain.setTargetAtTime(wanted.current?level.current/100:0,ctx.currentTime,.035);setSound(wanted.current&&level.current>0&&ctx.state==='running')
  }catch{}finally{starting.current=false}
 };
 const toggle=()=>{
  if(sound){wanted.current=false;localStorage.setItem('gba-muted','1');if(gain.current&&context.current)gain.current.gain.setTargetAtTime(0,context.current.currentTime,.025);setSound(false)}
  else{wanted.current=true;localStorage.setItem('gba-muted','0');if(level.current===0){level.current=35;setVolume(35)}start()}
 };
 const change=n=>{level.current=n;setVolume(n);localStorage.setItem('gba-volume',String(n));if(n===0){wanted.current=false;localStorage.setItem('gba-muted','1');setSound(false)}else{wanted.current=true;localStorage.setItem('gba-muted','0')}if(gain.current&&context.current)gain.current.gain.setTargetAtTime(n/100,context.current.currentTime,.025);if(n>0)start()};
 useEffect(()=>{
  const v=Number(localStorage.getItem('gba-volume'));if(localStorage.getItem('gba-volume')!==null&&Number.isFinite(v)){level.current=Math.max(0,Math.min(100,v));setVolume(level.current)}
  wanted.current=localStorage.getItem('gba-muted')!=='1'&&level.current>0;prepare().catch(()=>{});
  const unlock=()=>{if(wanted.current)start()};
  document.addEventListener('pointerdown',unlock,{once:true});document.addEventListener('keydown',unlock,{once:true});
  const hover=e=>{
   const target=e.target.closest?.('button,a');if(!target||target.disabled||target.contains(e.relatedTarget)||!wanted.current||!context.current||context.current.state!=='running'||!source.current)return;
   const now=performance.now();if(now-lastHover.current<90)return;lastHover.current=now;
   const ctx=context.current,len=Math.round(ctx.sampleRate*.024),buf=ctx.createBuffer(1,len,ctx.sampleRate),d=buf.getChannelData(0);
   for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.exp(-i/(len*.16));
   const node=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),amp=ctx.createGain();node.buffer=buf;filter.type='bandpass';filter.frequency.value=1650;filter.Q.value=.85;amp.gain.value=.09;
   node.connect(filter);filter.connect(amp);amp.connect(gain.current);node.start()
  };
  document.addEventListener('pointerover',hover);
  return()=>{document.removeEventListener('pointerdown',unlock);document.removeEventListener('keydown',unlock);document.removeEventListener('pointerover',hover);try{source.current?.stop();context.current?.close()}catch{}source.current=null;context.current=null;gain.current=null};
 },[]);
 const pageFlip=()=>{if(!wanted.current||!context.current||context.current.state!=='running'||!gain.current)return;const ctx=context.current,length=Math.round(ctx.sampleRate*.24),buffer=ctx.createBuffer(1,length,ctx.sampleRate),samples=buffer.getChannelData(0);let previous=0;for(let i=0;i<length;i++){const t=i/length,noise=Math.random()*2-1;previous=.62*previous+.38*noise;samples[i]=(noise-previous)*Math.sin(Math.PI*t)**1.5*(.65+.35*Math.sin(t*13)**2)}const node=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),amp=ctx.createGain();node.buffer=buffer;filter.type='bandpass';filter.frequency.setValueAtTime(900,ctx.currentTime);filter.frequency.exponentialRampToValueAtTime(3300,ctx.currentTime+.16);filter.Q.value=.7;amp.gain.value=.33;node.connect(filter);filter.connect(amp);amp.connect(gain.current);node.start()};return {sound,volume,start,toggle,change,pageFlip};
}
function Speaker({on}){return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z"/>{on?<><path d="M15 8.5a5 5 0 0 1 0 7"/><path d="M18 5a9 9 0 0 1 0 14"/></>:<><path d="m16 9 5 6m0-6-5 6"/></>}</svg>}
export default function AudioControl({audio}){
 return <div className="audio-control"><button type="button" className="audio-button" aria-label={audio.sound?'Mute sound':'Unmute sound'} title={audio.sound?'Mute sound':'Unmute sound'} aria-pressed={!audio.sound} onClick={audio.toggle}><Speaker on={audio.sound}/></button></div>
}
