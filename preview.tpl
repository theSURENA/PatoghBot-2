<!doctype html><html dir=rtl lang=fa><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; frame-src about: 'self'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; base-uri 'none'">
<title>پاتوق ⁄ استودیوی ویجت</title>
<style>
@font-face{font-family:d;src:url(data:font/woff2;base64,FONTDATA)}
*{box-sizing:border-box}body{margin:0 auto;width:min(1540px,96%);color:#f5f4fb;background:#0d0e14;font:17px/1.6 d,Tahoma}header,nav,footer,.row,form{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
header,.between,footer{justify-content:space-between}header{padding:21px 0 14px}h1,h2,p{margin:0}h1{font-size:27px}h2{font-size:22px}code,b{direction:ltr;letter-spacing:1px;color:#ffbd66;font:600 14px monospace}
button,input,textarea,select{font:inherit;border:1px solid #363846;padding:7px 13px;border-radius:12px;background:#1f2130;color:inherit;max-width:100%}button,select{cursor:pointer}button:hover,select:hover{border-color:#ffbf65}.on,.cta{background:#ffbf65!important;color:#221707}input[type=range],input[type=checkbox]{accent-color:#ffb753;vertical-align:middle}input[type=file]{width:233px}textarea{vertical-align:middle;resize:vertical}label{cursor:pointer}
main{display:grid;grid-template-columns:224px 1fr;gap:22px;margin:17px 0}aside{display:flex;flex-direction:column;gap:5px;height:76vh;overflow:auto;scrollbar-color:#55566a transparent;padding-left:4px}aside button{display:flex;justify-content:space-between;align-items:center;background:#171924;padding:10px 12px}aside small{direction:ltr;font:13px monospace}section{min-width:0}
#board{display:grid;grid-template-columns:1fr 1fr 1.33fr;gap:12px;margin:14px 0}figure{position:relative;margin:0;min-height:426px;overflow:hidden;border-radius:18px;border:1px solid #ffffff0f;background:#181b28}
figure:first-child{background:center/cover url(data:image/svg+xml;base64,FIELD)}figure:nth-child(2){background:linear-gradient(#f4faffec,#e7f2ffdc),center/cover url(data:image/svg+xml;base64,FIELD)}.stack{display:grid;grid-template-rows:1.16fr 1fr}.stack div{position:relative;overflow:hidden;background:radial-gradient(circle at 50% 0,#2c3041,#14141c);border-bottom:1px solid #ffffff12}
iframe{position:absolute;width:100%;height:100%;left:50%;top:50%;transform:translate(-50%,-50%);border:0}.tall iframe{height:160%}figcaption{position:absolute;bottom:8px;right:9px;color:white;font-size:13px;background:#0d0f18de;border-radius:7px;padding:3px 10px;z-index:1}
#board.tools{grid-template-columns:1fr}#board.tools figure{min-height:450px;background:radial-gradient(ellipse at 60% 25%,#343643,#141420)}#board.mono{filter:grayscale(1)}
.panel{padding:14px 17px;border-radius:16px;background:#191b26;margin-bottom:12px}.panel>*+*{margin-top:11px}#line{flex:1;min-width:170px}.panel p,footer{color:#d3d4e5}#colors span{font:13px monospace;background:#10121c;border-radius:7px;padding:7px 10px}#info{color:#ffd28a}footer{margin-bottom:20px}[hidden]{display:none!important}
@media(max-width:1130px){#board{grid-template-columns:1fr 1fr}.stack{grid-column:1/-1;grid-template-columns:1fr 1fr;grid-template-rows:1fr;min-height:205px}}
@media(max-width:810px){main{grid-template-columns:1fr}aside{height:auto;flex-direction:row;max-width:96vw}aside button{white-space:nowrap;gap:12px}figure{min-height:340px}}
@media(max-width:530px){#board{grid-template-columns:1fr}.stack{grid-template-columns:1fr;grid-template-rows:190px 160px}figure:nth-child(2){display:none}}
</style>
<header><h1>استودیوی ویجت پاتوق</h1><b>PATOGH / ARENA</b></header>
<nav><button class=on id=gaming>۲۷ تم چت</button><button id=tools>۲۹ فرم اختصاصی</button>
<label>حرکت‌ <select id=power><option value=standard>استاندارد</option><option value=clean>ساده</option><option value=cinematic>سینمایی</option><option value=low>کم‌حرکت</option><option value=static>ثابت</option></select></label>
<label><input type=checkbox id=mono> بدون رنگ</label><button id=replay>نمایش دوباره</button><button id=next>طرح بعدی ←</button></nav>
<main><aside></aside><section>
<div class="row between"><h2></h2><code id=key></code></div>
<div id=board></div>
<div class=panel><form id=chat><input id=line maxlength=180 placeholder="پیام خودت رو اینجا بنویس…"><button class=cta>ارسال به چت</button><button type=button id=burst>۱۰ پیام سریع</button></form>
<div class=row id=events><select id=type><option value=donation>حمایت</option><option value=follow>فالو</option><option value=sub>ساب</option><option value=raid>رید</option></select><button id=alert>پخش هشدار</button><label>هدف <input type=range min=0 max=125 value=65 id=pct><output>۶۵٪</output></label></div>
<div class=row id=ticker><label>نوشتهٔ گردشی <textarea rows=2 maxlength=550 id=words>به پاتوق خوش اومدی!
با ما همراه باش</textarea></label><button id=apply>اعمال نوشته</button></div>
<div class=row><label>تصویر شخصی <input type=file id=image accept="image/png,image/jpeg,image/gif,image/webp"></label><button hidden id=remove>حذف تصویر</button><small id=info role=status>تا ۲ مگابایت، فقط روی دستگاه خودت</small></div></div>
<div class=panel><p id=brief></p><div dir=ltr class=row id=colors></div><small id=detail>برای مقایسهٔ فرم‌ها، حالت «بدون رنگ» رو روشن کن. فاصله، مدت نمایش، نقش‌ها و رنگ‌ها رو می‌تونی داخل تنظیمات پنل تغییر بدی.</small></div>
</section></main>
<footer><small>پیش‌نمایش آفلاین با دادهٔ آزمایشی است. به حساب یا استریم وصل نمی‌شود.</small><code>LOCAL PREVIEW</code></footer>
<script>
const doc=DOCVALUE,groups=ITEMS,$=s=>document.querySelector(s),id=n=>document.getElementById(n);
let mode=0,index=0,sequence=0,frames=[],loop,art='',reading=0;
function send(f,extra={}){
 const p=f.packet,config={...p.config,layout:{...p.config.layout,intensity:id('power').value},reducedMotion:id('power').value==='static'?'on':'auto'};
 if(art)config.layout.artwork='image:'+'a'.repeat(32);
 if(p.kind==='W18')config.options={...config.options,list:id('words').value};
 f.contentWindow.postMessage({...p,art,muted:true,goalPercent:+id('pct').value,eventType:id('type').value,config,...extra},'*')
}
function frame(host,p){
 const f=document.createElement('iframe');f.setAttribute('sandbox','allow-scripts');f.title=p.kind;f.packet=p;
 f.onload=()=>send(f);f.srcdoc=doc;host.append(f);frames.push(f)
}
function tile(label,tall=false){
 const fig=document.createElement('figure');if(tall)fig.className='tall';
 const tag=document.createElement('figcaption');tag.textContent=label;fig.append(tag);id('board').append(fig);return fig;
}
function show(i){
 clearInterval(loop);sequence=0;index=i;
 const t=groups[mode][i];const board=id('board');board.replaceChildren();frames=[];
 Array.from($('aside').children).forEach((el,j)=>el.classList.toggle('on',j===i));
 $('h2').textContent=t.title;id('key').textContent=t.id;
 board.classList.toggle('tools',!!mode);
 if(!mode){
  frame(tile('چت روی بازی',true),t.all[0]);frame(tile('چت روی زمینهٔ روشن',true),t.all[0]);
  const stack=tile('');stack.className='stack';stack.replaceChildren();
  for(const p of t.all.slice(1)){const wrap=document.createElement('div');stack.append(wrap);frame(wrap,p)}
 }else frame(tile(t.title),t.all[0]);
 id('ticker').hidden=!t.id.startsWith('W18');id('chat').hidden=!!mode;id('events').hidden=mode&&!t.id.startsWith('W05');
 id('type').hidden=id('alert').hidden=id('detail').hidden=!!mode;
 id('brief').textContent=t.brief;id('colors').hidden=!!mode;id('colors').replaceChildren();
 for(const c of t.colors){const s=document.createElement('span');s.textContent=c;s.style.borderBottom='5px solid '+c;id('colors').append(s)}
}
function list(which){
 mode=which;id('gaming').classList.toggle('on',!mode);id('tools').classList.toggle('on',!!mode);
 $('aside').replaceChildren();groups[mode].forEach((t,i)=>{
 const btn=document.createElement('button');btn.textContent=t.name;const n=document.createElement('small');n.textContent=String(i+1).padStart(2,'0');btn.append(n);btn.onclick=()=>show(i);$('aside').append(btn)});$('aside').scrollTop=0;show(0)
}
function chat(){++sequence;for(const f of frames.filter(f=>f.packet.kind==='W09'))send(f,{test:true,sequence,chatText:id('line').value})}
id('chat').onsubmit=e=>{e.preventDefault();chat()};
id('burst').onclick=()=>{clearInterval(loop);let j=0;loop=setInterval(()=>{chat();if(++j===10)clearInterval(loop)},160)};
id('alert').onclick=()=>send(frames[2],{test:true});id('pct').oninput=()=>{$('output').textContent=Number(id('pct').value).toLocaleString('fa-IR')+'٪';send(frames.at(-1))};
id('replay').onclick=id('apply').onclick=id('power').onchange=()=>show(index);id('next').onclick=()=>{show((index+1)%groups[mode].length);$('aside .on').scrollIntoView({block:'nearest'})};
id('mono').onchange=()=>id('board').classList.toggle('mono',id('mono').checked);
function dropImage(){
 ++reading;art='';id('image').value='';id('remove').hidden=true;
 id('info').textContent='تا ۲ مگابایت، فقط روی دستگاه خودت';show(index)
}
id('remove').onclick=dropImage;
id('image').onchange=()=>{
 const f=id('image').files[0];if(!f)return;
 const ticket=++reading;
 const fail=()=>{if(ticket===reading){dropImage();id('info').textContent='تصویر معتبر PNG، JPG، GIF یا WebP تا ۲ مگابایت انتخاب کن.'}};
 if(f.size>2097152||!['image/png','image/jpeg','image/webp','image/gif'].includes(f.type))return fail();
 const r=new FileReader();r.onerror=fail;
 r.onload=()=>{const test=new Image();test.onerror=fail;test.onload=()=>{
   if(ticket!==reading)return;
   art=r.result;id('info').textContent='فقط در پیش‌نمایش محلی';id('remove').hidden=false;show(index);
 };test.src=r.result};r.readAsDataURL(f)
};
id('gaming').onclick=()=>list(0);id('tools').onclick=()=>list(1);list(0);
</script></html>
