import { remoteStyles } from './playerWindowStyles';
import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ExternalLink, Music2, Play, Pause, SkipForward, X} from 'lucide-react';
import {usePatogh} from '../context/PatoghContext';
import {usePlayer} from './MiniPlayer';
import {YouTubePlayer} from './YouTubePlayer';

// A companion view of the existing engine. Never duplicate the audio element,
// request a second lease or put a channel credential into a popup URL.
export function usePlayerWindow(){
 const child=useRef<Window|null>(null);
 const [host,setHost]=useState<HTMLElement|null>(null);
 const {showToast,theme}=usePatogh();
 useEffect(()=>{if(host)host.ownerDocument.documentElement.dataset.theme=theme},[host,theme]);
 useEffect(()=>{
   function close(){child.current?.close();child.current=null;setHost(null)}
   window.addEventListener('pagehide',close);
   return ()=>{window.removeEventListener('pagehide',close);close()};
 },[]);
 function popout(){
   if(child.current&&!child.current.closed){child.current.focus();return}
   const popup=window.open('','_blank','popup,width=440,height=650');
   if(!popup)return showToast('مرورگر پنجره را مسدود کرد. اجازهٔ باز شدن پنجره را بدهید.','error');
   child.current=popup;
   const doc=popup.document;
   doc.title='پخش موسیقی · پاتوق';
   doc.documentElement.lang='fa';doc.documentElement.dir='rtl';
   doc.documentElement.dataset.theme=theme;
   // An initial about:blank document can defer subresource requests. Render
   // the controls synchronously, then reuse the dashboard's cached font.
   const style=doc.createElement('style');
   style.textContent=remoteStyles;
   doc.head.append(style);
   void fetch('/app/fonts/dastkhat.woff2',{cache:'force-cache'})
     .then(r=>r.arrayBuffer()).then(bytes=>new FontFace('Dastkhat',bytes,{weight:'100 900'}).load())
     .then(font=>{if(child.current===popup)doc.fonts.add(font)})
     .catch(()=>{/* Native font fallback is usable offline. */});
   const root=doc.createElement('main');
   root.className='studio-shell player-remote';
   doc.body.append(root);
   popup.addEventListener('pagehide',()=>{
     if(child.current===popup){child.current=null;setHost(null)}
   },{once:true});
   setHost(root);
 }
 return {host,popout};
}
const stamp=(t:number)=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
export function PlayerWindow(){
 const {board,host,time,duration,source,control,play,message,error,claimed}=usePlayer();
 if(!host||!board)return null;
 const current=board.current;
 const blocked=!!source&&!board.paused&&message!=='در حال پخش';
 return createPortal(<>
  <div className="remote-heading"><Music2 size={20}/>پخش موسیقی<button onClick={()=>host.ownerDocument.defaultView?.close()} aria-label="بستن پنجره"><X size={18}/></button></div>
  <h1 dir="auto">{current?.title||'منتظر اولین درخواست'}</h1>
  <p role="status">{error||(board.settings.mode==='off'?'فقط صف':!current?'صف خالی است':!claimed?'پخش در تب دیگر':board.paused?'مکث':message||'در انتظار پخش')}</p>
  {current?.video_id&&!current.audio_id&&<YouTubePlayer/>}
  <progress max={duration||1} value={time}/>
  <div className="remote-controls">
    <button className="amber-cta" disabled={!current||board.settings.mode==='off'} aria-label={board.paused||blocked?'شروع پخش':'مکث'}
      onClick={()=>blocked?play():void control(board.paused?'resume':'pause')}>{board.paused||blocked?<Play size={19}/>:<Pause size={19}/>}</button>
    <button className="glass-btn" aria-label="آهنگ بعدی" disabled={!current} onClick={()=>void control('skip')}><SkipForward size={19}/></button>
    <bdi dir="ltr">{stamp(time)} / {stamp(duration)}</bdi>
  </div>
  <p>بعدی · <bdi>{board.queue[0]?.title||'درخواست دیگری نیست'}</bdi></p>
  <small>برای ادامهٔ پخش، تب داشبورد را باز نگه دار.</small>
 </>,host);
}
export function PopoutButton(){
 const {popout}=usePlayer();
 return <button type="button" className="pop-player glass-btn" title="باز کردن پخش‌کننده در پنجره جدا" aria-label="پخش‌کننده در پنجره جدا" onClick={popout}><ExternalLink size={16}/></button>
}
