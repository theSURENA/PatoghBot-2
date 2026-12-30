import React, {useEffect, useRef, useState} from 'react';
import {usePlayer} from './MiniPlayer';

type YtPlayer = {
  destroy(): void;
  pauseVideo(): void;
  playVideo(): void;
  setVolume(n:number): void;
  getDuration():number;
  getCurrentTime():number;
};
type YtApi = { Player: new (host: HTMLElement, options: any) => YtPlayer };
const pending=new WeakMap<Window,Promise<YtApi>>();
function api(doc:Document): Promise<YtApi> {
  const w=doc.defaultView as Window & { YT?:YtApi; onYouTubeIframeAPIReady?:()=>void };
  if (w.YT?.Player) return Promise.resolve(w.YT);
  const existing=pending.get(w);if(existing)return existing;
  const request=new Promise<YtApi>((resolve,reject)=>{
    const prior=w.onYouTubeIframeAPIReady;
    const script=doc.createElement('script');
    const finish=(error?:Error)=>{
      clearTimeout(timeout);
      w.onYouTubeIframeAPIReady=prior;
      if(error){script.remove();pending.delete(w);reject(error);}
      else if(w.YT?.Player)resolve(w.YT);
      else {pending.delete(w);reject(Error('API unavailable'));}
    };
    const timeout=window.setTimeout(()=>finish(Error('API timeout')),15000);
    w.onYouTubeIframeAPIReady=()=>{try{prior?.()}finally{finish()}};
    script.src='https://www.youtube.com/iframe_api';script.async=true;
    script.onerror=()=>finish(Error('API unavailable'));
    doc.head.append(script);
  });
  pending.set(w,request);return request;
}

// The official, fully visible embedded player, never an audio extraction.
// Mounted only on the music page or visible pop-out. Destroy on hiding,
// switching channels, navigation, claim loss, or a source change.
export function YouTubePlayer() {
  const engine=usePlayer();
  const {board,claimed,finish,status,clock,length}=engine;
  const track=board?.current;
  const video=track?.audio_id ? null : track?.video_id;
  const holder=useRef<HTMLDivElement>(null);
  const player=useRef<YtPlayer|null>(null);
  const callback=useRef(engine);
  callback.current=engine;
  const [ready,setReady]=useState(false);
  const [problem,setProblem]=useState('');
  const [visible,setVisible]=useState(false);
  const [attempt,setAttempt]=useState(0);
  const started=useRef(false);
  const id=track?.id;
  const allowed=!!(claimed && board?.enabled && board.settings.mode!=='off' && board.settings.youtube_enabled && board.youtube_configured && video);
  useEffect(()=>{
    const host=holder.current;
    if(!allowed||!host){setVisible(false);return;}
    const doc=host.ownerDocument;
    const check=(entry?:IntersectionObserverEntry)=>{
      const rect=host.getBoundingClientRect();
      const show=doc.visibilityState==='visible' && rect.width>=200 && rect.height>=200 &&
        (entry ? entry.isIntersecting && entry.intersectionRatio>=0.9 :
          rect.top>=0 && rect.left>=0 && rect.bottom<=(doc.defaultView?.innerHeight||0) && rect.right<=(doc.defaultView?.innerWidth||0));
      if(!show)player.current?.pauseVideo();
      setVisible(show);
    };
    const Observer=doc.defaultView?.IntersectionObserver || IntersectionObserver;
    const ob=new Observer(entries=>check(entries[0]),{threshold:[0,0.9,1]});
    ob.observe(host);
    const changed=()=>check();
    doc.addEventListener('visibilitychange',changed);
    check();
    return()=>{ob.disconnect();doc.removeEventListener('visibilitychange',changed);setVisible(false);};
  },[allowed,video,id]);
  useEffect(()=>{
    if (!allowed || !visible || !video || !id || !holder.current) return;
    const outer=holder.current;
    const mount=outer.ownerDocument.createElement('div');
    outer.replaceChildren(mount);
    let disposed=false, ended=false, timer=0;
    setReady(false);setProblem('');
    status('در حال آماده‌سازی پلیر رسمی یوتیوب…');
    const fail=(reason:string)=>{if(!disposed){setProblem(reason);status(reason);}};
    void api(outer.ownerDocument).then(YT=>{
      if(disposed)return;
      const p=new YT.Player(mount,{
        width:'100%',height:'100%',videoId:video,
        playerVars:{autoplay:0,controls:1,playsinline:1,origin:window.location.origin},
        events:{
          onReady:(e:{target:YtPlayer})=>{
            if(disposed)return;
            player.current=e.target;
            setReady(true);
            e.target.setVolume(callback.current.board?.volume??80);
            // Never initiate playback in a hidden tab or without an explicit
            // first user gesture. The native YouTube controls remain available.
            if(started.current&&!callback.current.board?.paused)e.target.playVideo();
            else status('شروع پخش را بزنید.');
            timer=window.setInterval(()=>{
              if(disposed)return;
              const dur=e.target.getDuration();
              if(dur>0){length(dur);clock(e.target.getCurrentTime());}
            },500);
          },
          onStateChange:(e:{data:number;target:YtPlayer})=>{
            if(disposed)return;
            if(e.data===1){
              const limit=callback.current.board?.settings.max_duration_sec??0;
              if(!limit || e.target.getDuration()>limit){e.target.pauseVideo();fail('زمان ویدیو از محدودهٔ کانال بیشتر است.');return;}
              if(callback.current.board?.paused){ e.target.pauseVideo();return; }
              started.current=true;status('در حال پخش');
            } else if(e.data===0&&!ended){ended=true;void callback.current.finish(id);}
            else if(e.data===2)status('مکث');
            else if(e.data===3)status('در حال دریافت ویدیو…');
          },
          onError:()=>fail('این ویدیو در پلیر رسمی قابل پخش نیست. آهنگ بعدی را بزنید یا نسخه دیگری انتخاب کنید.'),
          onAutoplayBlocked:()=>status('برای ادامه، روی پخش در پلیر یوتیوب کلیک کنید.'),
        }
      });
      player.current=p;
    }).catch(()=>fail('پلیر رسمی یوتیوب بارگذاری نشد. اتصال و دسترسی یوتیوب را بررسی کنید.'));
    return()=>{
      disposed=true;window.clearInterval(timer);
      player.current?.destroy();player.current=null;
      outer.replaceChildren();setReady(false);
    };
  },[allowed,visible,video,id,attempt]);
  useEffect(()=>{if(ready)player.current?.setVolume(board?.volume??80);},[ready,board?.volume]);
  useEffect(()=>{if(ready&&board?.paused)player.current?.pauseVideo();else if(ready&&started.current)player.current?.playVideo();},[ready,board?.paused]);
  if(!video)return null;
  return <div className="space-y-2" aria-label="پلیر رسمی یوتیوب">
    {!allowed ? <p role="status">پخش رسمی یوتیوب نیازمند فعال بودن سرویس و کنترل پخش در این تب است.</p> : <>
      <div ref={holder} style={{width:'100%',height:220,background:'#111',borderRadius:8}}/>
      {!visible && <p role="status">برای پخش، کل نمایشگر ویدیو باید قابل مشاهده باشد.</p>}
      {problem&&<p role="alert">{problem} <button type="button" onClick={()=>setAttempt(x=>x+1)}>تلاش دوباره</button></p>}
      {visible&&ready&&!problem&&!board?.paused&&<button type="button" className="glass-btn px-3 py-2" onClick={()=>player.current?.playVideo()}>شروع / ادامه ویدیو</button>}
      <p className="text-xs">پخش از یوتیوب، همراه تصویر و کنترل‌های خود سرویس؛ فقط برای محتوایی که اجازهٔ استفاده از آن را دارید.</p>
    </>}
  </div>;
}
