<!doctype html><html dir=rtl lang=fa><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; frame-src about: 'self'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; base-uri 'none'">
<title>پاتوق ⁄ نوار حمایت</title><style>
@font-face{font-family:d;src:url(data:font/woff2;base64,FONTDATA)}
*{box-sizing:border-box}body{margin:0 auto;width:min(1280px,94%);color:#f7f5ff;background:#0c0d13;font:17px/1.65 d,Tahoma}
header,.row,.controls{display:flex;align-items:center;gap:12px;flex-wrap:wrap}header,.row{justify-content:space-between}header{padding:21px 0 16px}
h1,h2,p{margin:0}h1{font-size:27px}h2{font-size:23px}code{color:#ffbc63;font:600 14px monospace;letter-spacing:1px;direction:ltr}
button,input,select{font:inherit;border:1px solid #373846;padding:7px 14px;border-radius:12px;background:#1a1b29;color:inherit;max-width:100%}button,select{cursor:pointer}button:hover,select:hover{border-color:#ffbf65}.on,.cta{background:#ffbf65!important;color:#221707}input{accent-color:#ffc167;vertical-align:middle}label{cursor:pointer}
main{display:grid;grid-template-columns:235px minmax(0,1fr);gap:20px;margin-bottom:20px}aside{height:79vh;display:flex;flex-direction:column;gap:6px;overflow:auto;scrollbar-color:#55566a transparent;padding-left:4px}aside button{display:flex;align-items:center;justify-content:space-between;text-align:right}small{color:#a7a9bf;font-size:14px}.on small{color:#362104}
figure{margin:15px 0;background:center/cover url(data:image/svg+xml;base64,FIELD);position:relative;overflow:hidden;border-radius:20px;border:1px solid #ffffff14;display:grid;place-items:center;min-height:320px;height:39vh}
figure.light{background:linear-gradient(#f4faffec,#e7f2ffdc),center/cover url(data:image/svg+xml;base64,FIELD)}figure.dark{background:radial-gradient(ellipse at center,#25283b,#161724)}
iframe{height:100%;width:96%;border:0}article{padding:18px;border-radius:16px;background:#181925;margin-bottom:12px}.controls+.controls{margin-top:13px}
#pct{flex:1;min-width:100px;direction:ltr}output{color:#ffbe61;font-size:23px;min-width:64px;text-align:center;direction:ltr}p{font-size:15px;color:#c5c6db}#title{width:205px}section{min-width:0}#filter{width:100%;margin-bottom:10px}
@media(max-width:820px){main{grid-template-columns:1fr}aside{height:auto;flex-direction:row;max-width:94vw}aside button{white-space:nowrap;gap:10px}figure{height:245px;min-height:190px}button,input,select{padding:6px 9px}}
</style>
<header><h1>استودیوی نوار حمایت</h1><code>PATOGH / GOALS</code></header>
<main><div><select id=filter aria-label="فیلتر تم"><option value="">همهٔ طرح‌ها</option><option>گیمینگ</option><option>تصویری</option><option>استودیو</option><option>پالت‌ها</option></select><aside></aside></div>
<section><div class=row><h2></h2><code id=key></code><button id=next>طرح بعدی ←</button></div>
<figure><iframe title="نوار حمایت" sandbox="allow-scripts"></iframe></figure>
<article><div class=controls><output></output><input id=pct aria-label="درصد حمایت" type=range min=0 max=125 value=65></div>
<div class=controls><button class=cta id=tip>حمایت آزمایشی +۱۰٪</button><button id=run>پخش مرحله‌ای</button><button id=full>رسیدن به هدف</button><button id=reset>شروع مجدد</button></div></article>
<article><div class=controls><label>عنوان <input id=title value="حمایت این ماه" maxlength=46></label><label>زمینه <select id=bg><option value="">بازی</option><option value=dark>تیره</option><option value=light>روشن</option></select></label><label>حرکت <select id=power><option value=standard>معمولی</option><option value=low>کم</option><option value=static>ثابت</option></select></label><label><input id=percent type=checkbox checked> درصد</label><label><input type=checkbox id=remain checked> باقی‌مانده</label></div></article>
<p>آزمایش آفلاین با هدف یک میلیون تومان. برای مقایسه، طرح را حین پخش تغییر بده. این صفحه داده‌ای به حساب کاربری یا استریم نمی‌فرستد.</p></section></main>
<script>
const doc=DOCVALUE,styles=ITEMS,$=s=>document.querySelector(s),id=n=>document.getElementById(n),f=$('iframe');
let index=0,all=styles,timer,ready=false;
function refresh(value){
 const t=all[index];
 if(value!=null)id('pct').value=value;
 const goalPercent=Number(id('pct').value);
 $('output').textContent=goalPercent.toLocaleString('fa-IR')+'٪';
 const config={...t.config,title:id('title').value,layout:{...t.config.layout,intensity:id('power').value},options:{...t.config.options,percent:id('percent').checked,remaining:id('remain').checked},reducedMotion:id('power').value==='static'?'on':'auto'};
 if(ready)f.contentWindow.postMessage({kind:'W05',config,muted:true,goalPercent},'*');
}
function pick(i){index=i;const t=all[i];$('h2').textContent=t.name;id('key').textContent=t.id;Array.from($('aside').children).forEach((el,j)=>el.classList.toggle('on',j===i));refresh()}
function fill(){all=styles.filter(t=>!id('filter').value||t.group===id('filter').value);$('aside').replaceChildren();all.forEach((t,i)=>{const btn=document.createElement('button');btn.textContent=t.name;const g=document.createElement('small');g.textContent=t.group;btn.append(g);btn.onclick=()=>pick(i);$('aside').append(btn)});$('aside').scrollTop=0;pick(0)}
function stop(){clearInterval(timer);timer=0;id('run').textContent='پخش مرحله‌ای'}
id('run').onclick=()=>{if(timer)return stop();const levels=[0,12,27,42,66,79,91,100,115];let i=0;refresh(0);id('run').textContent='توقف';timer=setInterval(()=>{refresh(levels[++i]);if(i===levels.length-1)stop()},1160)};
id('tip').onclick=()=>{stop();refresh(+id('pct').value>=125?10:+id('pct').value+10)};
id('full').onclick=()=>{stop();refresh(100)};id('reset').onclick=()=>{stop();refresh(0)};
id('pct').oninput=()=>{stop();refresh()};id('next').onclick=()=>{pick((index+1)%all.length);$('aside .on').scrollIntoView({block:'nearest'})};
id('power').onchange=id('percent').onchange=id('remain').onchange=id('title').oninput=()=>refresh();
id('filter').onchange=fill;id('bg').onchange=()=>$('figure').className=id('bg').value;
fill();f.onload=()=>{ready=true;refresh()};f.srcdoc=doc;
</script></html>
