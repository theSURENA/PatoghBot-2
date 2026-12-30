import test from 'node:test';
import assert from 'node:assert/strict';
import { publicResourceRoute, publicTabFor, publicTabUrl } from '../src/utils/publicResourceRoutes';
import { monthModel, shiftMonth, persianDayKey, monthStart } from '../src/utils/persianCalendar';

test('public resource URLs deep-link stable articles; legacy hashes and query-sensitive public pages remain',()=>{
  assert.deepEqual(publicResourceRoute('/blog/234'),{tab:'blog',articleId:234});
  assert.deepEqual(publicResourceRoute('/calendar/'),{tab:'calendar'});
  for(const invalid of ['/blog/0','/blog/evil','/blog/1/2','/api/calendar','/obs-monitor','/app/#/blog','/admin','/calendar/extra'])
    assert.equal(publicResourceRoute(invalid),undefined);
  assert.equal(publicTabFor('/app/','#/public?tab=calendar'),'calendar');
  assert.equal(publicTabFor('/blog/234',''),'blog');
  assert.equal(publicTabFor('/app/','#/public?tab=leaderboard'),'leaderboard');
  assert.equal(publicTabUrl('blog','/blog/234',''),'/blog/234');
  assert.equal(publicTabUrl('calendar','/app/',''),'/calendar');
  assert.equal(publicTabUrl('pricing','/blog/234',''),'/'+'#/public?tab=pricing');
  assert.equal(publicTabUrl('leaderboard','/app/','?channel=fixture_channel'),'/app/?channel=fixture_channel#/public?tab=leaderboard');
});

test('Persian month grid spans Nowruz and Tehran local midnight without fabricated days',()=>{
  // 1404/01/01 is 2025-03-21 in the Intl Persian calendar.
  const start=Date.UTC(2025,2,21,12);
  const model=monthModel(start);
  assert.equal(model.days[0].key,'1404-1-1');
  assert.equal(model.days.length,31);
  assert.equal(model.offset,6); // Friday, first column is Saturday
  assert.equal(persianDayKey(Date.UTC(2025,2,20,19,0)),'1403-12-30');
  assert.equal(persianDayKey(Date.UTC(2025,2,20,21,0)),'1404-1-1');
  assert.equal(monthModel(shiftMonth(start,-1)).days.length,30); // leap Esfand
  assert.equal(monthModel(shiftMonth(start,1)).days[0].key,'1404-2-1');
  assert.equal(monthStart(shiftMonth(shiftMonth(start,-1),1)),monthStart(start));
});
