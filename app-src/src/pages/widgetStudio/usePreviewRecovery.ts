import {useCallback,useEffect,useRef,useState,type RefObject} from 'react';

// A browser iframe's load event fires even after a failed module request or
// error document. Only the isolated, same-origin renderer setting its kind
// proves that an initial sample was accepted. Disabled/empty designs still
// count as healthy; their deliberate transparency must not be overridden.
function rendered(frame:HTMLIFrameElement|null,kind:string){
  try{return frame?.contentDocument?.querySelector<HTMLElement>('main')?.dataset.kind===kind}
  catch{return false}
}

export function usePreviewRecovery(frame:RefObject<HTMLIFrameElement|null>,kind:string,mounted=true,scope=''){
  const [version,setVersion]=useState(0),[loaded,setLoaded]=useState(false);
  const [epoch,setEpoch]=useState(0),[failed,setFailed]=useState(false);
  const tries=useRef(0);
  const reload=useCallback(()=>{setLoaded(false);setFailed(false);setVersion(v=>v+1)},[]);
  const retry=useCallback(()=>{tries.current=0;reload()},[reload]);
  const onLoad=useCallback(()=>{setLoaded(true);setFailed(false);setEpoch(n=>n+1)},[]);
  useEffect(()=>{
    tries.current=0;setFailed(false);setLoaded(false);
  },[mounted,kind,scope]);
  useEffect(()=>{
    if(!mounted||failed)return;
    let timer=0;
    const arm=()=>{
      window.clearTimeout(timer);
      if(document.hidden)return;
      timer=window.setTimeout(()=>{
        if(rendered(frame.current,kind))return;
        if(tries.current<1){tries.current++;reload()}
        else setFailed(true);
      },(loaded?2600:9000)+Math.random()*400);
    };
    arm();
    document.addEventListener('visibilitychange',arm);
    return ()=>{window.clearTimeout(timer);document.removeEventListener('visibilitychange',arm)};
  },[frame,kind,mounted,scope,loaded,failed,version,epoch,reload]);
  return {version,loaded,epoch,failed,onLoad,retry};
}
