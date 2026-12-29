const fs=require('fs'),base='public/widget-engine/',read=f=>fs.readFileSync(f,'utf8'),b64=f=>fs.readFileSync(f).toString('base64');
const b={babelTransform:src=>require('@babel/core').transformSync(src,{plugins:[require('@babel/plugin-transform-modules-commonjs')],configFile:false,babelrc:false})};
const {settings,registry}=require('./public/widget-engine/registry.mjs');
const {collectionFor,chooseDesign,applySkinToConfig}=require('./app-src/src/pages/widgetStudio/design/themes.mjs');
const {instruments}=require('./public/widget-gaming/instruments.mjs');
const {finishesFor,finishFor}=require('./public/widget-engine/collection.mjs');
const packet=(kind,t)=>({kind,config:t?chooseDesign(kind,settings(kind),t):settings(kind)});
const forms=['نام کنار پیام، لبه‌های برش‌دار','پلاک وارونه و متن زیرش','انتهای پیام شبیه موج رادیو','ردیف نقش و متن در دو سطح','گزارش با ساعت جدا','ردیف رتبه و نشان','چاپ کمیک با نوشتهٔ وسط‌چین','پلاک نام روی خط‌چین','ردیف‌های روبه‌روی هم','پرچم پایان کنار زمان','پیام روی شکاف گداخته','دو سطر در بلور','رگهٔ برق عمودی','پیام روی وجه سنگ','ستون جدا برای نام و نقش','امضای خط‌دار در بالا','طول متناسب با جمله','قوس خورشید کنار متن','نام در قاب مهر','پنل‌های مورب متناوب','ستون دیالوگ','نوار برش‌دار','نام بین دو لوزی','نقش و پیام زیر پرچم','نام زیر طاق','ردیف نام روی سیم‌های سنتور','بلیت با ته‌برگ عمودی'];
let games=collectionFor('W09').filter(t=>t.gaming).map((t,i)=>{
 const {bg,accent,secondary,text}=t.dark;
 return {id:t.id,title:t.nameFa+' ⁄ '+t.english,name:t.nameFa,brief:[t.descriptionFa,forms[i],'ورود با '+t.gesture,'هدف با الگوی '+t.gauge,t.kinds.includes('W17')?'سازگار با زمان‌سنج':''].filter(Boolean).join(' · '),colors:[bg,accent,secondary,text],all:['W09','W01','W05'].map(k=>packet(k,t))};
});
let other=[];
for(const [kind,modes] of Object.entries(instruments)){
 if(kind==='W07')continue;
 for(const [key,name] of Object.entries(kind==='W17'?{...modes,clockwork:'ساعت عقربه‌ای'}:modes)){
  const id=kind==='W17'?({marathon:'W17b',splits:'W17c',clockwork:'W17d'}[key]||'W17a'):kind;
  const ts=collectionFor(id);
  const t=ts.find(t=>t.key===key)||ts.find(t=>t.id===(key==='seeds'?'studio-ruby':'art-game-clutch'))||ts[0];
  const p=packet(id,t);
  if(key!=='clockwork')p.config.layout.instrument=key;
  if(kind==='W17'){Object.assign(p.config.options,{trigger:'باز شدن منبع',seconds:key==='marathon'?930:300})}
  if(kind==='W16')p.config.options.particles=35;
  other.push({name,title:name,id:id+' / '+key,all:[p],brief:p.config.title+' · '+({W18:'تصویر خودت رو اضافه کن. برای حرکت تصویر تنها، متن رو خالی بگذار.',W23:'میله‌های متحرک تزئینی‌اند. صدا پخش نمی‌شود.',W16:'برای تکرار بارش، نمایش دوباره رو بزن.'}[kind]||'تصویر، رنگ و حرکت از پنل قابل تنظیم است.'),colors:[]})
 }
}
let m=[];
for(const name of [...fs.readdirSync(base),...fs.readdirSync('public/widget-gaming').map(n=>'../widget-gaming/'+n)].filter(n=>n.endsWith('js'))){
 let source=read(base+name);
 if(name.endsWith('/stage.mjs'))source=source.replace("'/api/redeem-media/'+src.slice(6)","window.art").replace("'/api/redeem-media/'+c.layout.artwork.slice(6)","window.art");
 if(name==='render.mjs'){
   source=source.replace("location.search === '?sandbox=demo'",'true').replace('origin !== location.origin || source !== parent','source !== parent').replace('custom.hidden = !','custom.hidden = true || !').replace("!registry.has(data?.kind)) return;","!registry.has(data?.kind)) return; window.art=data.art||'';");
   source=source.slice(0,source.indexOf('} else {\n  // OBS can replace'))+'}';
 }
 const code=b.babelTransform(source,name,false,[],[]).code.split('//# sourceMappingURL')[0];m.push(JSON.stringify(name.startsWith('..')?name:'./'+name)+':function(require,exports){\n'+code+'\n}');
}
const engine="(()=>{const modules={"+m.join(',')+"}, cache={};function load(n){if(!cache[n]){cache[n]={};modules[n](load,cache[n])}return cache[n]}load('./render.mjs')})();";
new Function(engine);
const css=['render.css','collection.css','companions.css','../widget-gaming/arena.css','../widget-gaming/instruments.css'].map(n=>read(base+n)).join('\n').replace(/\/fonts\/([\w.-]+\.woff2)/g,(_,n)=>'data:font/woff2;base64,'+b64('public/fonts/'+n)).replace('./companions.webp','data:image/webp;base64,'+b64(base+'companions.webp'));
const inner=read(base+'index.html').replace(/<link.*|<script.*$/gm,'').replace('</head>',()=>'<style>'+css+'</style></head>').replace('</body>',()=>'<script>'+engine.replaceAll('</script','<\\/script')+'</script></body>');
const out=read('preview.tpl').replaceAll('FIELD',()=>b64('public/app/widget-arena.svg')).replace('FONTDATA',()=>b64('public/fonts/Dastkhat-widget.woff2')).replace('DOCVALUE',()=>JSON.stringify(inner).replaceAll('<','\\u003c')).replace('ITEMS',()=>JSON.stringify([games,other]));
new Function(out.slice(out.indexOf('<script>')+8,out.lastIndexOf('</script>')));
fs.writeFileSync('Patogh-Arena.html',out);console.log(out.length,games.length,other.length)
let lines=['widget,theme,finishes,studio_status,validation'],n=0;
for(const k of registry.keys())for(const t of collectionFor(k)){
 const c=chooseDesign(k,settings(k),t);
 for(const skin of finishesFor(t.id)){
  let a=settings(k,JSON.parse(JSON.stringify(applySkinToConfig(c,skin))),true);
  if(a.theme!==t.id||finishFor(a)!==skin)throw Error(k);
  n++;
 }
 lines.push([k,t.id,finishesFor(t.id).join(' '),['W17e','W26','W24','scene'].includes(k)?'legacy':'available','pass'].join(','));
}
console.log(n);fs.writeFileSync('compatibility.csv',lines.join('\n'))
