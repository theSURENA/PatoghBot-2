import {test} from 'node:test';
import assert from 'node:assert/strict';
import {themeCollection,collectionThemes,themeCollections} from '../src/pages/widgetStudio/libraryGroups';
import {collectionFor} from '../src/pages/widgetStudio/design/themes.mjs';
test('each design has exactly one library collection, all themes remain searchable',()=>{
  for(const kind of ['W09','W38','W05','W01','W17a','W23','W36']){
    const themes=collectionFor(kind);
    const grouped=themeCollections.filter(([id])=>id!=='all').flatMap(([id])=>collectionThemes(themes,id));
    assert.equal(grouped.length,themes.length,kind);
    assert.equal(new Set(grouped.map(t=>t.id)).size,themes.length,kind);
    const all=collectionThemes(themes,'all');
    assert.equal(all.length,themes.length);
    assert.ok(all.some(t=>themeCollection(t)==='legacy'));
    assert.equal(collectionThemes([...themes,themes[0]],'all').length,themes.length,'duplicates excluded');
    assert.ok(!themeCollections.some(([id])=>String(id)==='recommended'));

  }
});
test('all 27 gaming chat themes and all illustrated designs remain discoverable',()=>{
  const themes=collectionFor('W09');
  assert.equal(collectionThemes(themes,'gaming').length,27);
  assert.equal(collectionThemes(themes,'illustrated').length,20);
});
