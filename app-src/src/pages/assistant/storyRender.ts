export type StoryCard = { title: string; subtitle: string; items: { value: string; label: string }[] };
const W = 1080, H = 1920;
// The same canvas renderer is used for preview, image and silent video.
export function drawStory(canvas: HTMLCanvasElement, card: StoryCard, t = 1) {
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const g = canvas.getContext('2d');
  if (!g) throw Error('نمایش استوری در این مرورگر ممکن نیست.');
  const font = getComputedStyle(document.body).fontFamily;
  const amber = '#F5B544', white = '#F7F1FA', soft = '#BFB2C9';
  const line = (text: string, x: number, y: number, size: number, color: string, width: number, align: CanvasTextAlign = 'right') => {
    g.fillStyle = color;
    g.font = '700 ' + size + 'px ' + font;
    g.textAlign = align;
    g.direction = 'rtl';
    g.fillText(text, x, y, width);
  };
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#23162D');
  grad.addColorStop(.52, '#120F1D');
  grad.addColorStop(1, '#0C0A12');
  g.globalAlpha = 1;
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // restrained accent halo / rings, safe-area inset for story UI.
  const halo = g.createRadialGradient(30, 170, 0, 30, 170, 630);
  halo.addColorStop(0, '#F5B54422'); halo.addColorStop(1, '#F5B54400');
  g.fillStyle = halo; g.fillRect(0, 0, W, H);
  for (let i=0;i<4;i++) {
    g.beginPath(); g.strokeStyle='#F5B54422'; g.lineWidth=2;
    g.arc(0,140,160+i*65+10*Math.sin(t*6.28),0,Math.PI*2); g.stroke();
  }
  line('پاتوق من', 984, 220, 58, amber, 820);
  g.fillStyle=amber; g.fillRect(914, 258, 70, 5);
  line(card.title, 984, 408, 100, white, 890);
  line(card.subtitle, 984, 510, 46, soft, 890);
  const rows = card.items.length;
  if (rows === 1) {
    g.fillStyle='#F5B54412'; g.fillRect(96,660,888,510);
    g.strokeStyle='#F5B54455'; g.lineWidth=2; g.strokeRect(96,660,888,510);
    line(card.items[0].value, 540, 915, 140, amber, 790, 'center');
    line(card.items[0].label, 540, 1032, 58, white, 790, 'center');
    line('از همراهی شما ممنونم', 540, 1360, 58, soft, 890, 'center');
  } else {
    const step = Math.min(265, 1020 / Math.max(rows, 1));
    card.items.forEach((item, i) => {
      g.globalAlpha = Math.min(1, Math.max(0, (t-i*.075)*5));
      const y = 660 + i*step;
      g.fillStyle='#FFFFFF09'; g.fillRect(96,y-90,888,step-12);
      line(item.value, 952,y-4,75,amber,435);
      line(item.label, 124,y-4,43,white,392,'left');
      g.globalAlpha=1;
    });
  }
  line('PatoghBot', 984, 1755, 46, amber, 360);
  line('داده‌های ثبت‌شده', 96, 1755, 38, soft, 450, 'left');
}
export async function storyImage(canvas: HTMLCanvasElement): Promise<Blob> {
  const blob = await new Promise<Blob|null>(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob?.size) throw Error('ساخت تصویر استوری انجام نشد.');
  return blob;
}
export function canRecordStory() {
  return typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function';
}
export async function storyVideo(canvas: HTMLCanvasElement, card: StoryCard): Promise<Blob> {
  if (!canRecordStory()) throw Error('مرورگر از ضبط استوری پشتیبانی نمی‌کند؛ تصویر را بگیر.');
  const stream = canvas.captureStream(24);
  const mime = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
    .find(type => MediaRecorder.isTypeSupported(type));
  let rec: MediaRecorder;
  try { rec = new MediaRecorder(stream, { ...(mime ? {mimeType:mime} : {}), videoBitsPerSecond: 2500000 }); }
  catch (err) { stream.getTracks().forEach(track => track.stop()); throw err; }
  return new Promise((resolve,reject) => {
    const parts: Blob[] = [];
    const start = performance.now();
    let timer: ReturnType<typeof setInterval>, stopTimer: ReturnType<typeof setTimeout>, guard: ReturnType<typeof setTimeout>, done=false;
    const cleanup=()=>{clearInterval(timer);clearTimeout(stopTimer);clearTimeout(guard);stream.getTracks().forEach(x=>x.stop());};
    const failed=()=>{if(done)return; done=true; if(rec.state!=='inactive') {try{rec.stop();}catch{}} cleanup(); reject(Error('ساخت ویدئو تأیید نشد؛ دوباره تلاش کن یا تصویر را بگیر.'));};
    rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data);};
    rec.onerror=failed;
    rec.onstop=()=>{
      if(done)return; done=true; cleanup();
      const actual = rec.mimeType || parts[0]?.type || '';
      if (!/video\/(mp4|webm)/.test(actual)) {reject(Error('فرمت ویدئوی تولیدشده پشتیبانی نمی‌شود.'));return;}
      const type = actual.includes('mp4') ? 'video/mp4' : 'video/webm';
      const file = new Blob(parts,{type});
      if(!file.size)reject(Error('فایل ویدئو خالی است.')); else resolve(file);
    };
    try{
      drawStory(canvas,card,0); rec.start(250);
      timer=setInterval(()=>{try{drawStory(canvas,card,Math.min(1,(performance.now()-start)/4000));}catch{failed();}},42);
      stopTimer=setTimeout(()=>{try{drawStory(canvas,card,1); if(rec.state!=='inactive')rec.stop();}catch{failed();}},4000);
      guard=setTimeout(failed,9000);
    }catch{failed();}
  });
}
