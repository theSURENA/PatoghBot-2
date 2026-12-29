<!doctype html><html dir=rtl lang=fa><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; frame-src about: 'self'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; base-uri 'none'">
<title>پاتوق ⁄ مقایسهٔ ویجت‌ها</title><style>
@font-face{font-family:d;src:url(data:font/woff2;base64,FONTDATA)}
*{box-sizing:border-box}body{margin:0 auto;width:min(1220px,94%);background:#090b0b;color:#f2f5f4;font:17px/1.6 d,Tahoma}
header,nav,footer,.row{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
header{padding:22px 0;justify-content:space-between}
code{font:600 14px monospace;letter-spacing:2px;color:#acf3db;direction:ltr}
h1{font-size:27px;margin:0}
button,select,input{font:inherit;border:1px solid #ffffff24;background:#1a1e1f;color:inherit;padding:7px 14px;border-radius:12px;max-width:100%;accent-color:#acf3db}
button,select{cursor:pointer}button:hover,select:hover{border-color:#acf3db}
input{flex:1;min-width:120px}
[aria-pressed=true],.play{background:#acf3db;color:#0e251e}
nav{padding:6px 0 15px}
#bg{margin-inline-start:auto}
main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}
article,footer{padding:14px;background:#141617;border-radius:22px;border:1px solid #ffffff17}
.row{margin-bottom:12px}.row select{flex:1;min-width:102px}
figure{height:clamp(335px,51vh,600px);margin:0;border-radius:15px;overflow:hidden;background:radial-gradient(at top,#303544,#0b0c11)}
#simple figure{height:27vh;min-height:140px}
.game figure{background:center/cover url(data:image/svg+xml;base64,FIELD)}
.light figure{background:#e8ecf1}
iframe{width:100%;height:100%;border:0}
footer{margin-top:16px}
small{display:block;color:#a2a9a8;margin-top:12px}
[hidden]{display:none}
@media(max-width:680px){main{gap:6px}article{padding:6px}figure{height:290px}button,input,select{font-size:14px;padding:7px}.row{gap:4px}h1{font-size:21px}}
</style>
<header><h1>مقایسهٔ طرح‌های پاتوق</h1><code>PATOGH / STUDIO</code></header>
<nav><button id=chat aria-pressed=true>چت زنده</button><button id=goal aria-pressed=false>نوار هدف</button>
<button id=pair>دو طرح بعدی</button>
<select aria-label="پس‌زمینه" id=bg><option value="">شب</option><option value=game>بازی</option><option value=light>روشن</option></select></nav>
<main><article></article><article></article></main>
<footer><button id=play class=play>پخش هم‌زمان</button><button id=stop>توقف</button><button id=reset>شروع مجدد</button>
<input id=message maxlength=180 placeholder="پیام آزمایشی دلخواه" aria-label="پیام آزمایشی"><button id=send>افزودن پیام</button>
<input id=level type=range min=0 max=125 value=55 dir=ltr aria-label="درصد هدف" hidden><button hidden id=tip>حمایت ۱۰٪+</button></footer>
<small>پیش‌نمایش آفلاین با دادهٔ آزمایشی. هیچ تغییری در حساب یا پخش زنده انجام نمی‌شود.</small>
<script>
const doc=DOCVALUE,styles=ITEMS,id=s=>document.getElementById(s);
const slots=Array.from(document.querySelectorAll('article'));
let kind='W09',choices=[],timer=0,n=0;
const modes={'':'هماهنگ با تم',reply:'گفت‌وگو',rail:'خط زمان',strip:'افقی',code:'کنسول',focus:'پیام آخر',comic:'کمیک',label:'برچسب',clear:'بدون قاب',ticket:'برگه',original:'حالت قبلی'};
for(const [i,el] of slots.entries()){
 el.innerHTML='<div class=row><select aria-label="طرح"></select><select aria-label="ورود پیام"></select></div><figure><iframe title="پیش‌نمایش"></iframe></figure>';
 [el.theme,el.mode]=el.querySelectorAll('select');
 for(const [key,name] of Object.entries(modes))el.mode.add(new Option(name,key));
 el.frame=el.querySelector('iframe');
 el.frame.onload=()=>{el.ready=true;draw(el)};
 el.theme.onchange=()=>{el.mode.value='';draw(el)};
 el.mode.onchange=()=>draw(el);
}
function draw(el,seq=0){
 if(!el.ready)return;
 const t=choices[el.theme.selectedIndex];
 const config={...t.config,layout:{...t.config.layout,chatFlow:el.mode.value}};
 if(kind==='W09'){
   config.height=570;
   if(el.mode.value==='strip'){config.width=840;config.height=210}
 }
 el.frame.contentWindow.postMessage({kind,config,muted:true,eventType:'chat',test:kind==='W09'&&seq>0,sequence:seq,chatText:id('message').value,goalPercent:+id('level').value},'*');
}
const render=(seq=0)=>slots.forEach(el=>draw(el,seq));
function stop(){clearInterval(timer);timer=0;id('play').textContent='پخش هم‌زمان'}
function change(k){
 stop();kind=k;n=0;
 const chat=k==='W09';id('message').value='';
 document.querySelector('main').id=chat?'dialogue':'simple';
 id('chat').setAttribute('aria-pressed',chat);id('goal').setAttribute('aria-pressed',!chat);
 id('message').hidden=id('send').hidden=!chat;id('level').hidden=id('tip').hidden=chat;
 choices=styles.filter(t=>t.kind===kind);
 for(const [i,el] of slots.entries()){
   el.theme.replaceChildren();el.mode.hidden=!chat;el.mode.value='';
   choices.forEach((t,j)=>el.theme.add(new Option(t.name+' · '+t.group,j)));
   el.theme.selectedIndex=i*(chat?2:1);draw(el)
 }
}
id('chat').onclick=()=>change('W09');id('goal').onclick=()=>change('W05');
id('pair').onclick=()=>{for(const el of slots){el.theme.selectedIndex=(el.theme.selectedIndex+2)%choices.length;el.mode.value='';draw(el)}};
id('bg').onchange=()=>document.body.className=id('bg').value;
id('stop').onclick=stop;
id('reset').onclick=()=>{stop();n=0;id('level').value=0;render()};
id('send').onclick=()=>render(++n);id('message').onkeydown=e=>{if(e.key==='Enter')id('send').click()};
id('level').oninput=()=>{stop();render()};
id('tip').onclick=()=>{id('level').value=+id('level').value>=125?10:+id('level').value+10;render()};
id('play').onclick=()=>{
 stop();id('play').textContent='در حال پخش';
 if(kind==='W05')id('level').value=0;
 let i=0;
 const step=()=>{if(kind==='W09')render(++n);else id('tip').click();if(++i===12)stop()};
 step();timer=setInterval(step,1070)
};
change(kind);slots.forEach(el=>el.frame.srcdoc=doc);
</script></html>
