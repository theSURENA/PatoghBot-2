const {test}=require('node:test');
const assert=require('node:assert/strict');
const {settings,gradientCss}=require('../public/widget-engine/registry.mjs');

test('old two-stop and new three-stop gradients survive strict widget schema and CSS generation',()=>{
  const two={enabled:true,angle:90,from:'#00AAFF',to:'#CC00FF'};
  const three={...two,angle:135,middle:'#BADA55'};
  const c=settings('W05',{backgroundGradient:two,progressGradient:three,
    typography:{...settings('W05').typography,fill:three}},true);
  assert.deepEqual(c.backgroundGradient,two);
  assert.deepEqual(c.progressGradient,three);
  assert.deepEqual(c.typography.fill,three);
  assert.equal(gradientCss(two),'linear-gradient(90deg,#00AAFF,#CC00FF)');
  assert.equal(gradientCss(three),'linear-gradient(135deg,#00AAFF,#BADA55,#CC00FF)');
  assert.equal(gradientCss({...three,enabled:false}),'');
  assert.equal(settings('W05',c,true).progressGradient.middle,'#BADA55');
});

test('invalid nested gradient colors, angles, type and arbitrary properties rejected on write and harmless on defensive read',()=>{
  const base={enabled:true,angle:90,from:'#00AAFF',to:'#CC00FF'};
  for(const bad of [
    {...base,from:'url(https://example.invalid)'},
    {...base,middle:'red'},
    {...base,middle:['#FFFFFF']},
    {...base,angle:'90'},
    {...base,angle:999},
    {...base,angle:1.7},
    {...base,foo:'#FFFFFF'},
    {...base,enabled:'true'},
  ]){
    assert.throws(()=>settings('W05',{backgroundGradient:bad},true),TypeError);
    assert.throws(()=>settings('W05',{progressGradient:bad},true),TypeError);
    assert.throws(()=>settings('W05',{typography:{...settings('W05').typography,fill:bad}},true),TypeError);
    assert.equal(gradientCss(bad),'');
    assert.equal(settings('W05',{backgroundGradient:bad}).backgroundGradient.enabled,false);
    assert.equal(settings('W05',{typography:{...settings('W05').typography,fill:bad}}).typography.fill,null);
  }
});

// 100 is the old opaque behavior. A zero-alpha stop is a real transparent
// color, rather than a fallback to the solid background.
test('independent transparent stops persist in all gradient types and reject invalid alpha',()=>{
  const g={enabled:true,angle:90,from:'#00AAFF',middle:'#BADA55',to:'#CC00FF',fromOpacity:100,middleOpacity:50,toOpacity:0};
  const input={backgroundGradient:g,progressGradient:g,typography:{...settings('W05').typography,fill:g}};
  const saved=settings('W05',JSON.parse(JSON.stringify(input)),true);
  for(const out of [saved.backgroundGradient,saved.progressGradient,saved.typography.fill])assert.deepEqual(out,g);
  assert.equal(gradientCss(g),'linear-gradient(90deg,#00AAFF,#BADA5580,#CC00FF00)');
  for(const bad of [-1,101,12.5,'50',null,{},NaN]){
    assert.equal(gradientCss({...g,toOpacity:bad}),'');
    assert.throws(()=>settings('W05',{backgroundGradient:{...g,toOpacity:bad}},true),TypeError);
  }
});
