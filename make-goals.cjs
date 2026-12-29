const fs=require('fs'),base='public/widget-engine/',read=f=>fs.readFileSync(f,'utf8'),b64=f=>fs.readFileSync(f).toString('base64');
const b={babelTransform:src=>require('@babel/core').transformSync(src,{plugins:[require('@babel/plugin-transform-modules-commonjs')],configFile:false,babelrc:false})};
const {settings,registry}=require('./public/widget-engine/registry.mjs');
const {collectionFor,chooseDesign,applySkinToConfig}=require('./app-src/src/pages/widgetStudio/design/themes.mjs');
const {instruments}=require('./public/widget-gaming/instruments.mjs');
const {finishesFor,finishFor}=require('./public/widget-engine/collection.mjs');
const packet=(kind,t)=>({kind,config:t?chooseDesign(kind,settings(kind),t):settings(kind)});
const themes=collectionFor('W05');
const styles=themes.map(t=>({name:t.nameFa,id:t.id,group:t.gaming?'گیمینگ':t.family==='art'?'تصویری':t.family==='studio'?'استودیو':'پالت‌ها',...packet('W05',t)}));
for(const [key,name] of [['seeds','انار دانه‌دانه'],['orbital','مدار کامل'],['ridge','موج ارتفاع']]){
 const p=packet('W05',themes.find(t=>t.id===(key==='seeds'?'studio-ruby':'art-game-clutch')));
 p.config.layout.instrument=key;
 styles.splice(3,0,{name,id:key,group:'تصویری',...p});
}
let m=[];
for(const name of [...fs.readdirSync(base),'../widget-goals/meters.mjs',...fs.readdirSync('public/widget-gaming').map(n=>'../widget-gaming/'+n)].filter(n=>n.endsWith('js'))){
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
const css=['render.css','collection.css','companions.css','../widget-gaming/arena.css','../widget-gaming/instruments.css','../widget-goals/meters.css'].map(n=>read(base+n)).join('\n').replace(/\/fonts\/([\w.-]+\.woff2)/g,(_,n)=>'data:font/woff2;base64,'+b64('public/fonts/'+n)).replace('./companions.webp','data:image/webp;base64,'+b64(base+'companions.webp'));
const inner=read(base+'index.html').replace(/<link.*|<script.*$/gm,'').replace('</head>',()=>'<style>'+css+'</style></head>').replace('</body>',()=>'<script>'+engine.replaceAll('</script','<\\/script')+'</script></body>');
const out=read('goals.tpl').replaceAll('FIELD',()=>b64('public/app/widget-arena.svg')).replace('FONTDATA',()=>b64('public/fonts/Dastkhat-widget.woff2')).replace('DOCVALUE',()=>JSON.stringify(inner).replaceAll('<','\\u003c')).replace('ITEMS',()=>JSON.stringify(styles));
new Function(out.slice(out.indexOf('<script>')+8,out.lastIndexOf('</script>')));
fs.writeFileSync('Patogh-Goals.html',out);console.log(out.length,styles.length)
