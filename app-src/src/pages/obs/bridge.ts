import {reconnectDelayMs,MAX_CLOUD_RECONNECTS} from './streamStatus';
type Call = (type:string,data?:any)=>Promise<any>;
async function digest(text:string) {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}

// Only display names and controls are sent upstream, never raw settings.
async function inventory(call:Call) {
  const [sc,tr,studio,replay,cam,keys,profiles,collections]=await Promise.all([
    call('GetSceneList'),call('GetSceneTransitionList'),call('GetStudioModeEnabled'),
    call('GetReplayBufferStatus').catch(()=>null),call('GetVirtualCamStatus').catch(()=>null),call('GetHotkeyList'),
    call('GetProfileList').catch(()=>null),call('GetSceneCollectionList').catch(()=>null)]);
  const scene=sc.currentProgramSceneName;
  const {sceneItems}=await call('GetSceneItemList',{sceneName:scene});
  const items=await Promise.all(sceneItems.map(async s=>{
    const inputName=s.sourceName;
    const [mute,vol,filters]=await Promise.all([
      call('GetInputMute',{inputName}).catch(()=>null),
      call('GetInputVolume',{inputName}).catch(()=>null),
      call('GetSourceFilterList',{sourceName:inputName}).catch(()=>null)]);
    return {name:inputName,id:s.sceneItemId,visible:s.sceneItemEnabled,locked:s.sceneItemLocked,
      mute:mute?.inputMuted,volume:vol && Math.round(vol.inputVolumeMul*100),
      filters:filters?.filters?.map(f=>({name:f.filterName,on:f.filterEnabled})),
      media:['ffmpeg_source','vlc_source'].includes(s.inputKind)};
  }));
  const globals=await call('GetSpecialInputs').catch(()=>({}));
  const mixer=await Promise.all(Object.values(globals).filter(n=>n && !items.some(s=>s.name===n)).map(async inputName=>{
    const mute=await call('GetInputMute',{inputName}).catch(()=>null);
    const vol=await call('GetInputVolume',{inputName}).catch(()=>null);
    return {name:inputName,mute:mute?.inputMuted,volume:vol && Math.round(vol.inputVolumeMul*100)};
  }));
  return {scene,scenes:sc.scenes.map(s=>s.sceneName),preview:sc.currentPreviewSceneName,items,mixer,
    transition:tr.currentSceneTransitionName,transitions:tr.transitions.map(t=>t.transitionName),
    studio:studio.studioModeEnabled,replay:replay?.outputActive,camera:cam?.outputActive,hotkeys:keys.hotkeys,
    profile:profiles?.currentProfileName,profiles:profiles?.profiles||[],
    collection:collections?.currentSceneCollectionName,collections:collections?.sceneCollections||[]};
}
async function action(call:Call,a:any) {
  const inputName=a.source,sceneName=a.scene,sceneItemId=a.item;
  switch(a.type) {
    case 'inventory':return inventory(call);
    case 'scene':return call('SetCurrentProgramScene',{sceneName});
    case 'preview':return call('SetCurrentPreviewScene',{sceneName});
    case 'item':return call('SetSceneItemEnabled',{sceneName,sceneItemId,sceneItemEnabled:a.on});
    case 'source':{
      const found=await call('GetSceneItemId',{sceneName,sourceName:inputName});
      return call('SetSceneItemEnabled',{sceneName,sceneItemId:found.sceneItemId,sceneItemEnabled:a.on});
    }
    case 'lock':return call('SetSceneItemLocked',{sceneName,sceneItemId,sceneItemLocked:a.on});
    case 'filter':return call('SetSourceFilterEnabled',{sourceName:inputName,filterName:a.filter,filterEnabled:a.on});
    case 'volume':return call('SetInputVolume',{inputName,inputVolumeMul:a.volume/100});
    case 'mute':return call('SetInputMute',{inputName,inputMuted:a.on});
    case 'obsText':return call('SetInputSettings',{inputName,inputSettings:{text:a.text},overlay:true});
    case 'media':return call('TriggerMediaInputAction',{inputName,mediaAction:'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_'+a.mode});
    case 'transition':return call('SetCurrentSceneTransition',{transitionName:a.name});
    case 'duration':return call('SetCurrentSceneTransitionDuration',{transitionDuration:a.ms});
    case 'studio':return call('SetStudioModeEnabled',{studioModeEnabled:a.on});
    case 'cut':return call('TriggerStudioModeTransition');
    case 'hotkey':return call('TriggerHotkeyByName',{hotkeyName:a.name});
    case 'saveReplay':return call('SaveReplayBuffer');
    case 'camera':return call(a.on?'StartVirtualCam':'StopVirtualCam');
    case 'replay':return call(a.on?'StartReplayBuffer':'StopReplayBuffer');
    case 'record':return call(a.on?'StartRecord':'StopRecord');
    case 'split':return call('SplitRecordFile');
    case 'pauseRecord':return call(a.on?'PauseRecord':'ResumeRecord');
    case 'stream':return call(a.on?'StartStream':'StopStream');
    case 'profile':return call('SetCurrentProfile',{profileName:a.name});
    case 'collection':return call('SetCurrentSceneCollection',{sceneCollectionName:a.name});
    case 'screenshot':{
      const {currentProgramSceneName}=await call('GetSceneList');
      const shot=await call('GetSourceScreenshot',{sourceName:currentProgramSceneName,
        imageFormat:'jpg',imageWidth:640,imageCompressionQuality:55});
      return {image:shot.imageData,scene:currentProgramSceneName};
    }
    case 'addWidget':{
      // Browser Source for a Patogh widget; retry with a suffix when the
      // name already exists in OBS so adding twice never hard-fails.
      const settings={url:a.url,width:a.width,height:a.height,reroute_audio:false,shutdown:true,restart_when_active:true};
      for(const suffix of ['',' · پاتوق',' · پاتوق ۲',' · پاتوق ۳']){
        try{
          return await call('CreateInput',{sceneName:a.scene,inputName:(a.name+suffix).slice(0,120),
            inputKind:'browser_source',inputSettings:settings,sceneItemEnabled:true});
        }catch(e){ if(!suffix.endsWith('۳') && /already|exists/i.test(String(e))) continue; throw e; }
      }
      throw Error('افزودن منبع انجام نشد');
    }
    default:throw Error('فرمان ناشناخته');
  }
}

export function connect(key:string,port:number,password:string,report:(status:string,call?:Call)=>void) {
  const obs=new WebSocket('ws://127.0.0.1:'+port,'obswebsocket.json');
  let cloud:WebSocket,closed=false,busy=false,interval:number,attempts=0,reconnectTimer:number;
  const meters=new Map<string,number>();
  const replies=new Map<string,(reply?:any)=>void>();
  const timeout=window.setTimeout(()=>stop('زمان اتصال تمام شد. درگاه و رمز OBS را بررسی کنید.'),12000);
  function stop(message='اتصال متوقف شد.') {
    if(closed)return;
    closed=true;
    clearTimeout(timeout);clearInterval(interval);clearTimeout(reconnectTimer);
    cloud?.close();obs.close();
    for(const done of replies.values())done();
    report(message);
  }
  const send=(op:number,d:any)=>obs.send(JSON.stringify({op,d}));
  const call:Call=(requestType,requestData={})=>new Promise((resolve,reject)=>{
    if(obs.readyState!==1)return reject(Error('OBS متصل نیست.'));
    const requestId=crypto.randomUUID();
    const timer=window.setTimeout(()=>done(),4500);
    function done(r?:any) {
      clearTimeout(timer);replies.delete(requestId);
      if(r?.requestStatus?.result)resolve(r.responseData || {});
      else reject(Error(r?.requestStatus?.comment||'پاسخ معتبر از OBS نرسید.'));
    }
    replies.set(requestId,done);
    send(6,{requestId,requestType,requestData});
  });
  async function sample() {
    if(closed||busy)return;
    busy=true;
    try {
      const [s,r,g,v]=await Promise.all([call('GetStreamStatus'),call('GetRecordStatus'),call('GetStats'),call('GetVideoSettings').catch(()=>null)]);
      const scene=await call('GetCurrentProgramScene').catch(()=>null);
      const inputs=await Promise.all([...meters].slice(0,48).map(async ([inputName,last])=>{
        const m=await call('GetInputMute',{inputName}).catch(()=>null);
        return {name:inputName,muted:m?.inputMuted,silent:Date.now()-last>6000};
      }));
      if(!closed && cloud?.readyState===1)cloud.send(JSON.stringify({type:'health',data:{
        scene:scene?.currentProgramSceneName,inputs,
        live:s.outputActive,reconnecting:s.outputReconnecting,bytes:s.outputBytes,duration:s.outputDuration,
        frames:s.outputTotalFrames,dropped:s.outputSkippedFrames,congestion:s.outputCongestion,record:r.outputActive,paused:r.outputPaused,
        cpu:g.cpuUsage,fps:g.activeFps,target:v?.fpsDenominator?v.fpsNumerator/v.fpsDenominator:undefined,
        disk:g.availableDiskSpace,render:g.renderSkippedFrames,encoder:g.outputSkippedFrames}}));
    } catch {stop('پاسخ سلامت OBS قطع شد. اتصال را بررسی کنید.')}
    finally {busy=false}
  }
  obs.onclose=e=>stop(e.code===4009?'رمز OBS صحیح نیست.':'OBS در دسترس نیست. برنامه، وب‌سوکت و مجوز شبکهٔ محلی مرورگر را بررسی کنید.');
  obs.onmessage=async e=>{
    try{
      const {op,d}=JSON.parse(e.data);
      if(op===0){
        const a=d.authentication;
        send(1,{rpcVersion:1,eventSubscriptions:68|65536,authentication:a?await digest(await digest(password+a.salt)+a.challenge):undefined});
        password='';
      } else if(op===2) {
        // The OBS socket stays up across site hiccups: only the cloud
        // socket reconnects (with backoff). OBS itself is never
        // auto-reconnected because the password was cleared after Identify.
        const connectCloud=()=>{
          if(closed)return;
          cloud=new WebSocket(location.origin.replace(/^http/,'ws')+'/ws-flow-obs','pb-obs.'+key);
          cloud.onclose=()=>{
            if(closed)return;
            if(obs.readyState!==1 || attempts>=MAX_CLOUD_RECONNECTS)
              return stop('ارتباط سایت قطع شد. اعتبار لینک و نشست صاحب کانال را بررسی کنید.');
            report('ارتباط سایت قطع شد؛ در حال اتصال مجدد… این برگه را باز نگه دارید.');
            reconnectTimer=window.setTimeout(connectCloud,reconnectDelayMs(attempts++));
          };
          cloud.onopen=()=>{
            attempts=0;
            clearTimeout(timeout);report('رابط OBS متصل است. این برگه را باز نگه دارید.',call);
            sample(); if(!interval)interval=window.setInterval(sample,4000);
          };
          cloud.onmessage=async event=>{
            const {id,action:a}=JSON.parse(event.data);
            let ok=false,data;
            try{
              const result=await action(call,a);
              if(a.type==='inventory'||a.type==='screenshot')data=result;
              ok=true;
            }catch{ /* Reject unsupported commands without forwarding local error details. */ }
            if(!closed && cloud.readyState===1)cloud.send(JSON.stringify({reply:id,ok,data}));
            if(ok && a.type!=='inventory')sample();
          };
        };
        connectCloud();
      } else if(op===7) replies.get(d.requestId)?.(d);
      else if(op===5 && cloud?.readyState===1) {
        if(d.eventType==='InputVolumeMeters'){
          for(const input of d.eventData.inputs||[]) {
            if(!meters.has(input.inputName))meters.set(input.inputName,0);
            if(input.inputLevelsMul?.some((values:number[])=>values[0]>0.001))meters.set(input.inputName,Date.now());
          }
          return;
        }
        const scene=d.eventType==='CurrentProgramSceneChanged';
        if(scene || ['StreamStateChanged','RecordStateChanged'].includes(d.eventType)){
          cloud.send(JSON.stringify({type:scene?'scene':'obs',id:crypto.randomUUID(),value:scene?d.eventData.sceneName:d.eventType+':'+d.eventData.outputState}));
          sample();
        }
      }
    }catch{stop('پاسخ وب‌سوکت معتبر نیست. نسخهٔ ۵ لازم است.')}
  };
  return stop;
}
