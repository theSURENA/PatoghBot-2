const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {FONTS,FONT_IDS,getFontDef,fontWeight,cssFontStack,ensureFont}=require('../public/widget-engine/fonts.mjs');
const {settings}=require('../public/widget-engine/registry.mjs');

test('widget font catalogue contains only shipped Persian families with exact installed styles',()=>{
  assert.deepEqual(FONTS.map(f=>f.id),['inherit','Vazirmatn']);
  assert.deepEqual(FONTS[0].styles.map(s=>s[1]),['Thin','ExtraLight','Light','Regular','Medium','SemiBold','Bold','ExtraBold','Black']);
  assert.deepEqual(FONTS[1].styles,[[400,'Regular'],[900,'Black']]);
  for(const f of FONTS)for(const [,file] of f.faces)assert.equal(fs.readFileSync(path.join(__dirname,'../public/fonts',file)).toString('ascii',0,4),'wOF2');
  assert.equal(fontWeight('Vazirmatn',600),400);
  assert.equal(fontWeight('Vazirmatn',700),900);
  assert.equal(fontWeight('inherit',600),600);
});
test('legacy IDs stay valid in strict old configs but render with installed Persian family',()=>{
  for(const id of FONT_IDS.filter(id=>!['inherit','Vazirmatn','Dastkhat'].includes(id))){
    const config=settings('W00',{font:id},true);
    assert.equal(config.font,id);
    assert.equal(getFontDef(config.font).id,'Vazirmatn');
    assert.match(cssFontStack(config.font),/^'Patogh Vazirmatn'/);
    assert.ok(!cssFontStack(config.font).includes(id));
  }
  assert.throws(()=>settings('W00',{font:'evil remote font'},true));
});
test('local binary font is prepared in each document, cached per weight and never fetches remote addresses',async()=>{
  const calls=[];
  const fakeDoc=()=>{
    const faces=[];
    const fonts={add:face=>faces.push(face),[Symbol.iterator]:()=>faces[Symbol.iterator]()};
    return {fonts,defaultView:{
      fetch:async(url)=>{calls.push(url);return {ok:true,arrayBuffer:async()=>new ArrayBuffer(4)};},
      FontFace:class {constructor(family,bytes,{weight}){Object.assign(this,{family,bytes,weight});}
        async load(){this.status='loaded';return this;}}
    }};
  };
  const a=fakeDoc(),b=fakeDoc();
  assert.equal(await ensureFont('Vazirmatn',a,900),true);
  assert.equal(await ensureFont('Vazirmatn',a,400),true);
  assert.equal(await ensureFont('Vazirmatn',a,900),true);
  assert.equal([...a.fonts].length,2);
  assert.equal(await ensureFont('inherit',b,600),true);
  assert.equal(await ensureFont('inherit',b,800),true);
  assert.equal([...b.fonts].length,1);
  assert.deepEqual(calls,['/fonts/Vazirmatn-Black.woff2','/fonts/Vazirmatn-Regular.woff2','/fonts/Dastkhat-widget.woff2']);
  assert.equal([...a.fonts][0].weight,'900');
  assert.equal([...b.fonts][0].weight,'100 900');
});
