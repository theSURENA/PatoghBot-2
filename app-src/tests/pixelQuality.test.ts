import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectScale,rasterLimit} from '../src/pages/widgetStudio/pixelQuality.mjs';

test('pixel inspection compensates display DPR without changing output or placement scale',()=>{
  for(const dpr of [1,1.25,2,3])for(const scale of [.25,1,1.37,2.5]){
    assert.ok(Math.abs(inspectScale(scale,dpr,1)*dpr-scale)<1e-8);
    assert.ok(Math.abs(inspectScale(scale,dpr,2)*dpr-scale*2)<1e-8);
  }
});
test('quality warnings identify actual raster enlargement, not vector rescaling or unresolved images',()=>{
  assert.equal(rasterLimit({width:120,height:120},{width:110,height:110},1),null);
  assert.equal(rasterLimit({width:120,height:120},{width:120,height:120},.75),null);
  assert.equal(rasterLimit({width:0,height:0},{width:100,height:100},2),null);
  assert.deepEqual(rasterLimit({width:120,height:120},{width:120,height:120},2),
    {native:{width:120,height:120},output:{width:240,height:240}});
  assert.equal(rasterLimit({width:1920,height:1080},{width:640,height:360},2.5),null);
});
