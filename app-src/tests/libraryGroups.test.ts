import {test} from 'node:test';
import assert from 'node:assert/strict';
import {themeCollection,collectionThemes,recommendedThemes,themeCollections} from '../src/pages/widgetStudio/libraryGroups';
import {collectionFor} from '../src/pages/widgetStudio/design/themes.mjs';
test('each design has exactly one library collection, all themes remain searchable',()=>{
  for(const kind of ['W09','W38','W05','W01','W17a','W23','W36']){
    const themes=collectionFor(kind);
    const grouped=themeCollections.filter(([id])=>id!=='all'&&id!=='recommended').flatMap(([id])=>collectionThemes(kind,themes,id,false));
    assert.equal(grouped.length,themes.length,kind);
    assert.equal(new Set(grouped.map(t=>t.id)).size,themes.length,kind);
    assert.equal(collectionThemes(kind,themes,'recommended',true).length,themes.length);
    assert.ok(collectionThemes(kind,themes,'all',false).every(t=>themeCollection(t)!=='legacy'));
    const picks=recommendedThemes(kind,themes);
    assert.ok(picks.length<=9&&picks.length>0,kind);
    assert.ok(picks.every(t=>!['legacy','personal'].includes(themeCollection(t))));
  }
});
test('all 27 gaming chat themes and all illustrated designs remain discoverable',()=>{
  const themes=collectionFor('W09');
  assert.equal(collectionThemes('W09',themes,'gaming',false).length,27);
  assert.equal(collectionThemes('W09',themes,'illustrated',false).length,20);
});
