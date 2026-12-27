import { test } from 'node:test';
import assert from 'node:assert/strict';
import { patoghApi, requestApi } from '../src/api/client';
import { mapChat, mapCommands, mapTimers, mapDonations, mapReports, withLiveCounters } from '../src/api/real';
import { miniAppApi } from '../src/api/miniapp';

test('command editor converts both RTL and Latin triggers and roles in both directions', async t => {
  const calls: any[] = [];
  t.mock.method(globalThis, 'fetch', async (_path: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    calls.push(body);
    return Response.json({ ok: true, item: { id: 13, ...body } });
  });
  const create = await patoghApi.createCommand({ trigger: '!درود', response: 'hello', role: 'everyone' });
  assert.equal(calls[0].required_role, 'all');
  assert.equal(mapCommands([create.data.item])[0].trigger, '!درود');
  const edit = await patoghApi.updateCommand('13', { trigger: '!hi', role: 'mod', cooldownSec: 8, minMessages: 3 });
  assert.deepEqual(calls[1], { name: 'hi', required_role: 'moderator', cooldown_sec: 8, min_messages: 3 });
  assert.equal(mapCommands([edit.data.item])[0].role, 'mod');
});

test('timer edits preserve minute units and the zero message threshold', async t => {
  t.mock.method(globalThis, 'fetch', async (_path: string, init: RequestInit) =>
    Response.json({ ok: true, item: JSON.parse(String(init.body)) }));
  const edit = await patoghApi.updateTimer('7', { intervalMinutes: 3, minMessages: 0, enabled: false });
  assert.deepEqual(edit.data.item, { interval_sec: 180, min_messages: 0, enabled: false });
  assert.equal(mapTimers([edit.data.item])[0].intervalMinutes, 3);
});

test('a second click cannot duplicate the pending save and failure releases the lock', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: false, message: 'خطا' }));
  const send = () => requestApi('/api/commands', { method: 'POST' });
  const [first, second] = await Promise.all([send(), send()]);
  assert.equal(first.error, 'خطا');
  assert.equal(second.status, 409);
  assert.equal(mock.mock.callCount(), 1);
  await send();
  assert.equal(mock.mock.callCount(), 2);
});

test('duplicate donation IDs collapse without merging distinct payments or platforms', () => {
  const payment = { source: 'donofa', id: 9, amount: 1000, created_at: 200 };
  const donations = mapDonations([payment, payment, { ...payment, id: 10 }, { ...payment, source: 'reymit' }], 100);
  assert.equal(donations.length, 3);
  assert.ok(donations.every(d => d.isCurrentStream));
});

test('chat keeps reply metadata and subscriber badge and sends only one Telegram reply', async t => {
  const [message] = mapChat([{ id: 'm1', sender_id: 42, username: 'User', content: 'پیام', badges: [{type:'subscriber'}] }]);
  assert.equal(message.senderId, 42);
  assert.ok(message.badges.includes('sub'));
  const mock = t.mock.method(globalThis, 'fetch', async (path: string, init: RequestInit) => {
    assert.equal(path, '/api/tg/chat/say');
    assert.equal(JSON.parse(String(init.body)).reply_to_message_id, 'm1');
    return Response.json({ ok: true });
  });
  assert.ok((await miniAppApi.sendChatMessage('fixture', 'درود', message.id)).ok);
  assert.equal(mock.mock.callCount(), 1);
});

test('Persian category aliases resolve through catalog names and real chat roles stay distinct', async () => {
  const { categoryQueries } = await import('../src/data/useCategories');
  const { mapChat } = await import('../src/api/real');
  assert.ok(categoryQueries('کانتر').includes('Counter-Strike 2'));
  assert.ok(categoryQueries('جي تي اي').includes('Grand Theft Auto'));
  assert.equal(categoryQueries('بتلفیلد ۶')[0],'Battlefield 6');
  assert.equal(categoryQueries('Unknown Indie Game')[0],'Unknown Indie Game');
  const [msg] = mapChat([{id:1,badges:['broadcaster','og','vip',{type:'top_chatter'}],guest_streamer:true}]);
  assert.deepEqual(msg.badges,['og','vip','top_chatter','guest']);
});

test('one live snapshot keeps dashboard cards, comparisons and charts in sync without double counting', () => {
  const initial = mapReports({
    today: { messages: 12, commandsRun: 1, donationsTotal: 30, followersKnown: false, followers: 0 },
    dailySeries: [{messages: 10, commands: 2, donationsTotal: 20}, {messages: 12, commands: 1, donationsTotal: 30}],
    currentWeekIndex: 1, monthlyDonations: [{amount: 45}, {amount: 50}],
    month: {messages: 50, commandsRun: 11, donationsTotal: 95},
  });
  assert.equal(initial.today.followers, null);
  const snapshot = {chat_today: 13, commands_today: 2, followers_count: 153, donations_today: 40, follows_today: 4};
  const next = withLiveCounters(initial, snapshot);
  assert.equal(next.today.messages, 13);
  assert.equal(next.today.messagesDelta, '+۳۰٪ نسبت به دیروز');
  assert.equal(next.today.followers, 153);
  assert.deepEqual(next.dailySeries.at(-1), {messages: 13, commands: 2, donationsTotal: 40, newFollowers: 4});
  assert.equal(next.month.donationsTotal, 105);
  assert.equal(next.monthlyDonations[1].amount, 60);
  assert.deepEqual(withLiveCounters(next, snapshot), next);
});

test('unknown donation dates stay outside the live stream and receipt IDs are per provider', () => {
  const unknown={external_id:'sample',created_at:500,time_known:0,source:'reymit'};
  const rows=mapDonations([unknown,unknown,{...unknown,source:'donofa',time_known:1},{}],100);
  assert.deepEqual(rows.map(d=>[d.createdAtMs,d.isCurrentStream]),[[0,false],[500,true],[0,false]]);
});

test('studio access follows moderator grants and keeps channel credentials owner-only', async () => {
  const {lockedPage}=await import('../src/access');
  const mod={role:'moderator',permissions:{music:true,settings:true}} as const;
  const session={...mod,authenticated:true,isDemo:false,channel:'',displayName:'',avatarInitials:'',plan:'free' as const};
  for(const name of ['obs','dock','widgets','moderators','donations','commands'] as const){
    assert.equal(lockedPage(session,name),true);
    assert.equal(lockedPage({...session,role:'streamer'},name),false);
  }
  assert.equal(lockedPage(session,'songs'),false);
  assert.equal(lockedPage(session,'settings'),false);
});
