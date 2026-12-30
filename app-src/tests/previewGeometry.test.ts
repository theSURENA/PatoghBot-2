import test from 'node:test';
import assert from 'node:assert/strict';
import {placement,maxPlacementScale,centerFor,resizePlacement,sizeInRange,alignPlacement,canvasViewportBox,canvasPlacement,validCanvasPlacement} from '../src/pages/widgetStudio/previewGeometry.mjs';

const scenes=[{width:1920,height:1080},{width:1080,height:1920},{width:3840,height:2160},{width:320,height:3840},{width:3840,height:180}];
const sources=[{width:600,height:200},{width:400,height:800},{width:3840,height:3840},{width:150,height:100}];
function inside(scene:any,b:any){
  assert.ok(b.x>=-1e-8&&b.y>=-1e-8);
  assert.ok(b.x+b.width<=scene.width+1e-8);
  assert.ok(b.y+b.height<=scene.height+1e-8);
}
test('preview placement and zoom preserve logical source ratio and cannot leave any selected canvas',()=>{
  for(const scene of scenes)for(const source of sources)for(const z of [.1,1,2.5,100]){
    const box=placement(scene,source,z,{x:100,y:-100});
    inside(scene,box);
    assert.ok(Math.abs(box.width/box.height-source.width/source.height)<1e-8);
    assert.ok(box.zoom<=maxPlacementScale(scene,source));
    const moved=placement(scene,source,z,centerFor(scene,box,-99999,99999));
    inside(scene,moved);assert.ok(Math.abs(moved.x)<1e-8);assert.ok(Math.abs(moved.y+moved.height-scene.height)<1e-8);
  }
});
test('independent width and height resizing stays in schema range, maintains uniform placement scaling and can be saved',()=>{
  for(const scene of scenes)for(const source of sources)for(const axes of ['width','height','both'])for(const delta of [-99999,99999]){
    const box=placement(scene,source,1,{x:.5,y:.5});
    const next=resizePlacement(scene,source,box,delta,delta,axes);
    assert.ok(next.width>=150&&next.width<=3840&&next.height>=100&&next.height<=3840);
    if(axes==='width')assert.equal(next.height,source.height);
    if(axes==='height')assert.equal(next.width,source.width);
    inside(scene,placement(scene,next,box.zoom,next.position));
  }
  assert.equal(sizeInRange('not a number',150,3840,600),600);
  assert.equal(sizeInRange('',150,3840,600),600);
  assert.equal(sizeInRange('99999',150,3840,600),3840);
});


test('canvas viewport uses the exact preview logical box and letterboxes mismatched OBS sizes uniformly',()=>{
  for(const scene of scenes)for(const source of sources){
    const box=placement(scene,source,1,{x:.5,y:.5});
    for(const h of ['left','center','right'])for(const v of ['top','center','bottom']){
      const position=alignPlacement(scene,box,h,v);
      const setting={version:1,...scene,...position,zoom:box.zoom};
      assert.ok(validCanvasPlacement(setting));
      const logical=placement(scene,source,setting.zoom,position);
      const actual=canvasViewportBox(setting,source,scene);
      for(const key of ['x','y','width','height','zoom'])assert.ok(Math.abs(logical[key]-actual[key])<1e-8,key);
      const scaled=canvasViewportBox(setting,source,{width:scene.width/2,height:scene.height});
      assert.ok(Math.abs(scaled.width-logical.width/2)<1e-8);
      assert.ok(Math.abs(scaled.y-(logical.y/2+scene.height/4))<1e-8);
    }
  }
});
test('placement codec is additive, validates ranges and falls back to centered FHD for old configs',()=>{
  assert.deepEqual(canvasPlacement(undefined),{version:1,width:1920,height:1080,x:.5,y:.5,zoom:1});
  const base=canvasPlacement(undefined);
  for(const patch of [{version:2},{width:0},{height:5000},{x:1.1},{y:-1},{zoom:0},{zoom:3},{width:'1920'},{extra:'x'}]){
    assert.equal(validCanvasPlacement({...base,...patch}),false,JSON.stringify(patch));
    assert.deepEqual(canvasPlacement({...base,...patch}),base);
  }
});

test('native widget output aligns physical origin without transform or saved geometry changes',async()=>{
  const {outputFit}=await import('../../public/widget-engine/output-fit.mjs');
  const view={width:1920,height:1080}, box={x:639.5,y:439.5,width:641,height:201,zoom:1};
  const one=outputFit(box,view,1);
  assert.deepEqual(one,{left:640,top:440,transform:'none'});
  const two=outputFit(box,view,2);
  assert.deepEqual(two,{left:639.5,top:439.5,transform:'none'});
  assert.equal(box.x,639.5);assert.equal(box.zoom,1);
  for(const dpr of [1,1.25,2,3]){
    const edge={x:1920-101.3,y:1080-53.7,width:101.3,height:53.7,zoom:1.37};
    const actual=outputFit(edge,view,dpr);
    assert.ok(Math.abs(actual.left*dpr-Math.round(actual.left*dpr))<1e-8);
    assert.ok(actual.left+edge.width<=view.width+1e-8);
    assert.ok(actual.top+edge.height<=view.height+1e-8);
    assert.equal(actual.transform,'scale(1.37)');
  }
});
