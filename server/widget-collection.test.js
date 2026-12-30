const test = require('node:test');
const assert = require('node:assert/strict');
const { registry, settings } = require('../public/widget-engine/registry.mjs');
const { createDisplay } = require('../public/widget-engine/display.mjs');
const fixture = require('../public/widget-samples/fixtures.mjs');
const { artFor } = require('../public/widget-engine/collection.mjs');
const { collectionFor, chooseDesign } = require('../app-src/src/pages/widgetStudio/design/themes.mjs');

// Minimal element doubles inspect the actual display contract. Layout and font
// rendering still need a browser, so no pixel measurements are simulated here.
class Element {
  constructor(tag) {
    this.tag = tag;
    this.dataset = {};
    this.style = { setProperty(k,v){this[k]=v} };
    this.classList = new Set();
    this.children = [];
  }
  get lastElementChild() {return this.children.at(-1)}
  getAnimations(){return []}
  append(...nodes){this.children.push(...nodes)}
  prepend(node){this.children.unshift(node)}
  replaceChildren(...nodes){this.children = nodes}
  setAttribute(k,v){this[k]=v}
  querySelector(s){return this.children.find(n=>n.tag===s)}
}
function draw(kind,id,preview,amount=65,patch={}) {
  const stage=new Element('main'),card=new Element('section'),copy=new Element('div');
  const glyph=new Element('svg'),subtitle=new Element('#sub');
  card.append(glyph,copy);
  copy.append(new Element('strong'),subtitle);
  const c=chooseDesign(kind,settings(kind),collectionFor(kind).find(t=>t.id===id));
  stage.dataset.design=artFor(kind,id).key;
  Object.assign(c.layout,patch);
  const display=createDisplay(stage,card,copy,fixture);
  display.setMute(true);
  display.setPreview(preview);
  display.setSample('donation',amount,'گفت‌وگو Game ۱۲۳ '.repeat(12),'mid');
  if(!preview && kind==='W05')display.setTotal(c.options.target*amount/100);
  if(!preview && kind==='W09')display.setRecent(['!test','www.example.test','<em>متن</em>'].map(message=>({...fixture.sampleEvent(),source:'platform',kind:'chat',message})));
  const model=registry.get(kind).render(c,null,String);
  try {
    display.paint(kind,c,null,model,true);
    return {model,visual:copy.lastElementChild,subtitle,hidden:stage.hidden};
  } finally {display.clear()}
}

test('illustrated preview and source use identical SVG and goal labels at, below and above target',t=>{
  const saved=global.document;
  global.document={createElement:tag=>new Element(tag),createElementNS:(_,tag)=>new Element(tag),querySelector:()=>new Element('svg')};
  global.window={};
  t.after(()=>{global.document=saved;delete global.window});
  for(const name of ['orchard','constellation','girih','railway','elixir','cherry','luna','crush','frost']){
    const pictures=[];
    for(const n of [0,65,100,125]){
      const preview=draw('W05','art-'+name,true,n),live=draw('W05','art-'+name,false,n);
      assert.equal(preview.model.subtitle,live.model.subtitle);
      const svg=live.visual.lastElementChild.innerHTML;
      assert.ok(svg.length>0);
      assert.equal(preview.visual.lastElementChild.innerHTML,svg);
      pictures.push(svg);
    }
    assert.equal(new Set(pictures).size,3);
  }
  assert.ok(draw('W01','art-burst',false).hidden);
  assert.equal(draw('W23','art-record',false).model.empty,true);
  assert.ok(draw('W23','art-record',true).subtitle.textContent.includes('خیالی'));
  const chat=draw('W09','art-post',false,0,{hideLinks:true});
  assert.equal(chat.visual.children.length,1);
  assert.equal(chat.visual.lastElementChild.lastElementChild.tag,'bdi');
  assert.equal(chat.visual.lastElementChild.lastElementChild.textContent,'<em>متن</em>');
  assert.equal(draw('W09','art-post',true).visual.children.length,6);
});
