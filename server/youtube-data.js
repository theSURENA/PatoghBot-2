// Official YouTube Data API metadata only. The site never downloads media.
// An operator-provisioned, restricted API key is required for title search
// and eligibility verification. Never expose it in a browser or error.
const { VIDEO_ID } = require('./youtube');
const configured = () => !!String(process.env.YOUTUBE_DATA_API_KEY || '').trim();
const cache = new Map();
const inFlight = new Map();
const TTL = 10 * 60 * 1000;
const MAX_CACHE = 300;
function durationSeconds(value) {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(String(value || ''));
  return m ? Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0) : 0;
}
function eligible(v, maxSeconds) {
  const seconds = durationSeconds(v?.contentDetails?.duration);
  if (!VIDEO_ID.test(v?.id || '') || v.status?.embeddable !== true ||
      v.status?.privacyStatus !== 'public' || v.status?.uploadStatus !== 'processed' ||
      v.snippet?.liveBroadcastContent !== 'none' || v.contentDetails?.contentRating?.ytRating === 'ytAgeRestricted' ||
      !Number.isFinite(seconds) || seconds < 1 || seconds > maxSeconds ||
      typeof v.snippet?.title !== 'string' || !v.snippet.title.trim()) return null;
  return { video_id: v.id, title: v.snippet.title.slice(0,200), duration_sec: seconds,
    channel_title: String(v.snippet.channelTitle || '').slice(0,120) };
}
async function metadata(endpoint, params, fetchImpl) {
  if (!configured()) throw Object.assign(Error('YouTube not configured'), {providerStatus:'config'});
  const url = new URL('https://www.googleapis.com/youtube/v3/' + endpoint);
  url.search = new URLSearchParams({...params,key:process.env.YOUTUBE_DATA_API_KEY.trim()});
  const response = await fetchImpl(url.href,{signal:AbortSignal.timeout(7000)});
  if (!response.ok) throw Object.assign(Error('YouTube metadata'), {providerStatus:response.status});
  const result=await response.json();
  if (!Array.isArray(result.items)) throw Error('Invalid YouTube metadata');
  return result.items;
}
async function videos(ids, maxSeconds, fetchImpl) {
  const unique=[...new Set(ids)].filter(id=>VIDEO_ID.test(id)).slice(0,12);
  if (!unique.length) return [];
  const result=await metadata('videos',{id:unique.join(','),part:'snippet,contentDetails,status'},fetchImpl);
  return result.map(v=>eligible(v,maxSeconds)).filter(Boolean);
}
async function search(query,maxSeconds,fetchImpl=globalThis.fetch, useCache=fetchImpl===globalThis.fetch) {
  // Cache only real successful metadata in production; never cache mocks
  // or failures. Bounded cache prevents repeated popular queries consuming quota.
  const key=String(query).trim().toLowerCase()+'|'+maxSeconds;
  const entry=cache.get(key);
  if(useCache && entry && Date.now()-entry.at<TTL)return entry.items;
  if(useCache&&inFlight.has(key))return inFlight.get(key);
  if(useCache&&inFlight.size>=8)throw Object.assign(Error('Busy'),{providerStatus:429});
  const task=(async()=>{
    const result=await metadata('search',{q:query,part:'snippet',type:'video',
      videoEmbeddable:'true',videoSyndicated:'true',maxResults:'12'},fetchImpl);
    const items=await videos(result.map(v=>v.id?.videoId),maxSeconds,fetchImpl);
    if(useCache){if(cache.size>=MAX_CACHE)cache.delete(cache.keys().next().value);cache.set(key,{at:Date.now(),items});}
    return items;
  })();
  if(useCache)inFlight.set(key,task);
  try{return await task;}finally{if(useCache)inFlight.delete(key);}
}
async function video(id,maxSeconds,fetchImpl=globalThis.fetch) {
  return (await videos([id],maxSeconds,fetchImpl)).find(v=>v.video_id===id)||null;
}
function errorMessage(e) {
  if(e?.providerStatus==='config')return 'جستجوی یوتیوب هنوز در سرور پیکربندی نشده است. کتابخانهٔ صوتی همچنان فعال است.';
  if([401,403,429].includes(e?.providerStatus))return 'سرویس رسمی یوتیوب موقتاً در دسترس نیست یا سهمیهٔ API تمام شده است. صف تغییر نکرد.';
  return 'ارتباط با سرویس رسمی یوتیوب برقرار نشد. صف تغییر نکرد.';
}
module.exports={configured,eligible,durationSeconds,search,video,errorMessage};
