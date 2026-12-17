// Memory-only scope. Never use a web cookie or a stored account as Telegram identity.
type Link = {channel_id:number;slug:string;role:string};
export const miniSession = {init:'',channel:0,links:[] as Link[],error:'',grants:{} as Record<string,boolean>};
export function miniRoute(){
  return typeof window!=='undefined' && (/^\/(cockpit-tg\.html|tg|miniapp)\/?$/.test(location.pathname) ||
    /^#\/?miniapp(?:\?|$)/.test(location.hash) || /(?:^#|[?&])tgWebAppData=/.test(location.hash));
}
export function signedLaunch(){
  const app=window.Telegram?.WebApp;
  const fragment=location.hash.slice(1).replace(/^.*?\?/,'');
  const raw=new URLSearchParams(fragment).get('tgWebAppData') || app?.initData || '';
  // The server verifies the Telegram signature, age, user and membership on each request.
  if(raw && !app?.initData)window.Telegram={...window.Telegram,WebApp:{...app,initData:raw}};
  if(raw && app?.initData && raw!==app.initData)return '';
  return raw;
}
