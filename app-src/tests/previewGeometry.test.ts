import test from 'node:test';
import assert from 'node:assert/strict';
import {placement,maxPlacementScale,centerFor,resizePlacement,sizeInRange} from '../src/pages/widgetStudio/previewGeometry.mjs';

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
