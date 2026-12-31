import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PatoghProvider } from '../src/context/PatoghContext';
import { Hub } from '../src/pages/widgetStudio/Gallery';
import { hubThemeDeck, hubInterval } from '../src/pages/widgetStudio/hubPreview';
import { collectionFor, chooseDesign } from '../src/pages/widgetStudio/design/themes.mjs';
import { registry, settings } from '../src/pages/widgetStudio/registry';

test('each supported sample deck is built-in, diverse, compatible and immutable',()=>{
  for(const kind of registry.keys()){
    const themes=collectionFor(kind);
    const deck=hubThemeDeck(kind,themes);
    if(!themes.length){assert.equal(deck.length,0);continue}
    assert.ok(deck.length>1&&deck.length<=5,kind);
    assert.equal(new Set(deck.map(t=>t.id)).size,deck.length,kind);
    assert.ok(new Set(deck.map(t=>t.group)).size>1,kind);
    const original=settings(kind);
    const before=structuredClone(original);
    for(const theme of deck){
      assert.ok(themes.some(t=>t.id===theme.id),kind);
      assert.equal(chooseDesign(kind,original,theme).theme,theme.id,kind);
      assert.equal(theme.isCustom,undefined);
    }
    assert.deepEqual(original,before,kind);
    assert.notEqual(hubThemeDeck(kind,themes,themes.at(-1)?.id)[0]?.id,undefined);
  }
  const sample=collectionFor('W09')[0];
  assert.deepEqual(hubThemeDeck('W09',[{...sample,isCustom:true}]),[]);
});
test('hub offers staggered 5–8 second previews and keeps server render side-effect free',()=>{
  const keys=['W00','W01','W05','W09','W38','W06','W23','W17a'];
  assert.equal(new Set(keys.map(hubInterval)).size,keys.length);
  for(const key of keys)assert.ok(hubInterval(key)>=5000&&hubInterval(key)<=8000);
  const html=renderToStaticMarkup(createElement(PatoghProvider,{
    children:createElement(Hub,{select:()=>assert.fail('automatic selection')})
  }));
  for(const key of [...keys,'W46','W16','W31'])assert.match(html,new RegExp('data-preview-kind="'+key+'"'));
  assert.doesNotMatch(html,/data-preview-kind="(?:W26|W17e|W24|W44)"/);
  assert.match(html,/توقف تغییر خودکار/);
  assert.doesNotMatch(html,/<iframe|\/widget-engine\/#/);
});
