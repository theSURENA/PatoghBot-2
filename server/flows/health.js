// Keep no message text or sender IDs. Median of recent webhook arrival delays.
const samples = new Map();
function chat(channel,at,now=Date.now()) {
  if(!at || now<at || now-at>120000) return;
  const rows = samples.get(channel)||[];
  samples.set(channel,[...rows.slice(-14),{at:now,ms:now-at}]);
}
function delay(channel,now=Date.now()) {
  const rows=(samples.get(channel)||[]).filter(r=>now-r.at<120000).map(r=>r.ms).sort((a,b)=>a-b);
  return rows.length ? rows[Math.floor(rows.length/2)] : null;
}
function sample(raw,last,now=Date.now()) {
  const m={at:now};
  for(const key of ['cpu','fps','target','bytes','duration','dropped','frames','congestion','render','encoder','disk']) {
    if(Number.isFinite(raw[key]) && raw[key]>=0) m[key]=raw[key];
  }
  for(const key of ['live','record','paused','reconnecting']) m[key]=raw[key]===true;
  if(m.live && last?.live && now>last.at && now-last.at<20000 && m.duration>last.duration && m.bytes>=last.bytes) {
    m.kbps=Math.round((m.bytes-last.bytes)*8/(m.duration-last.duration));
    if(m.dropped>last.dropped || m.render>last.render || m.encoder>last.encoder)
      m.warning='افت فریم در پخش یا پردازش OBS';
    else if(m.congestion>0.25 || m.kbps===0 || m.kbps < last.kbps*.45 || m.fps<m.target*.85)
      m.warning='افت کیفیت اتصال، بیت‌ریت یا FPS';
  }
  if(m.reconnecting) m.warning='اتصال پخش در حال بازیابی است';
  if(m.warning) m.until=now+20000;
  else if(m.live && last?.until>now) { m.warning=last.warning; m.until=last.until; }
  return m;
}
module.exports={chat,delay,sample};
