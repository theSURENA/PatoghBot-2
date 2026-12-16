// Fix batch 5 — complete streamer directory + weekly refresh: twitchfarsi
// Livewire full-list fetch, Kick cursor pagination, profile enrichment
// queue, weekly full-sync guard, honest completeness counts.
// All slugs/names here are fictional fixtures.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-dir5-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.PATOGH_DIRECTORY_SYNC = 'off';

const db = require('./db');
const directory = require('./streamer-directory');
directory._setProfileDelayForTest(0);

const now = Date.now();
const card = (slug, name, followers) => `
  <a class="rd-ch-card" href="https://twitchfarsi.com/${slug}" wire:navigate>
    <img class="av" src="https://static-cdn.jtvnw.net/fictional/${slug}.png" alt="x">
    <div class="nm">${name}</div>
    <div class="fl">${followers} دنبال‌کننده</div>
  </a>`;

const TF_PAGE = `<!doctype html><html><head>
  <meta name="csrf-token" content="fictional-csrf-token">
  </head><body>
  <div wire:snapshot="{&quot;data&quot;:{&quot;amount&quot;:20},&quot;memo&quot;:{&quot;name&quot;:&quot;main.pages.channels-component&quot;},&quot;checksum&quot;:&quot;abc&quot;}">
  ${card('fictional_alpha', 'FictionalAlpha', '12,345')}
  ${card('fictional_beta', 'FictionalBeta', '۹۸۷')}
  </div></body></html>`;

const TF_ALL_HTML = `<div>
  ${card('fictional_alpha', 'FictionalAlpha', '12,345')}
  ${card('fictional_beta', 'FictionalBeta', '۹۸۷')}
  ${card('fictional_gamma', 'FictionalGamma', '55')}
</div>`;

const PROFILE_WITH_KICK = `<html><body>
  <a href="https://kick.com/fictional_alpha_kick">kick</a>
  <a href="https://twitch.tv/fictional_alpha">twitch</a>
</body></html>`;
const PROFILE_NO_KICK = `<html><body>
  <a href="https://twitch.tv/fictional_beta">twitch</a>
</body></html>`;

test('parsers: livewire bootstrap + card followers (Latin and Persian digits)', () => {
  const { csrf, snapshot } = directory.extractLivewire(TF_PAGE);
  assert.equal(csrf, 'fictional-csrf-token');
  assert.match(snapshot, /channels-component/);
  const entries = directory.parseTwitchFarsiDirectory(TF_ALL_HTML);
  assert.equal(entries.length, 3);
  assert.equal(entries[0].followers, 12345);
  assert.equal(entries[1].followers, 987);
  assert.equal(entries[2].followers, 55);
});

test('twitchfarsi full fetch: one Livewire update returns the whole directory', async () => {
  let updateBody = null;
  let cookieSent = '';
  directory._setFetchForTest(async (url, opts = {}) => {
    if (url === 'https://twitchfarsi.com/streamers') {
      return {
        ok: true, status: 200, text: async () => TF_PAGE,
        headers: { getSetCookie: () => ['fictional_session=xyz; Path=/; HttpOnly'] },
      };
    }
    if (url === 'https://twitchfarsi.com/livewire/update') {
      updateBody = JSON.parse(opts.body);
      cookieSent = opts.headers.Cookie || '';
      return {
        ok: true, status: 200,
        text: async () => JSON.stringify({
          components: [{ snapshot: '{}', effects: { html: TF_ALL_HTML } }],
        }),
      };
    }
    throw new Error(`unexpected fetch ${url}`);
  });
  const r = await directory.syncTwitchFarsi({ force: true });
  assert.equal(r.ok, true);
  assert.equal(r.count, 3, 'all cards, not just first page');
  assert.equal(r.complete, true);
  assert.equal(updateBody.components[0].updates.amount, 10000);
  assert.match(cookieSent, /fictional_session=xyz/);
  const list = directory.listDirectory({});
  assert.equal(list.counts.total, 0, 'none verified yet: nothing listed');
  assert.equal(list.counts.unknown, 3);
  assert.ok(!JSON.stringify(list).includes('tf_followers'), 'twitch stats never leave the server');
});

test('enrichment queue: learns kick slug, marks checked, no refetch while fresh', async () => {
  const fetched = [];
  directory._setFetchForTest(async (url) => {
    fetched.push(url);
    if (url.endsWith('/fictional_alpha')) return { ok: true, status: 200, text: async () => PROFILE_WITH_KICK };
    if (url.endsWith('/fictional_beta')) return { ok: true, status: 200, text: async () => PROFILE_NO_KICK };
    return { ok: false, status: 404, text: async () => 'gone' };
  });
  assert.equal(directory.profilesPending(), 3);
  const en = await directory.enrichProfiles();
  assert.equal(en.count, 3, '404 profile also marked checked');
  assert.equal(en.kick_found, 1);
  assert.equal(directory.profilesPending(), 0);

  const list = directory.listDirectory({});
  const alpha = list.items.find((i) => i.slug === 'fictional_alpha_kick');
  assert.ok(alpha, 'row re-keyed by kick slug');
  assert.equal(alpha.kick_url, 'https://kick.com/fictional_alpha_kick');
  const beta = list.items.find((i) => i.slug === 'fictional_beta');
  assert.equal(beta, undefined, 'unverified row not listed, no kick slug invented');
  assert.equal(list.counts.with_kick_slug, 1);
  assert.equal(list.counts.profiles_pending, 0);

  fetched.length = 0;
  const en2 = await directory.enrichProfiles();
  assert.equal(en2.count, 0, 'fresh profiles not refetched');
  assert.equal(fetched.length, 0);
});

const kickPayload = (slugs, cursor) => ({
  data: {
    livestreams: slugs.map((slug, i) => ({
      id: `ls-${slug}`, title: `stream ${slug}`, viewer_count: 100 - i, language: 'fa',
      start_time: new Date(now - 600e3).toISOString(),
      channel: { id: i + 1, slug, username: slug, profile_pic: null },
      category: { id: 1, name: 'Just Chatting', slug: 'just-chatting' },
    })),
    pagination: cursor ? { next_cursor: cursor } : {},
  },
});

test('kick cursor chain: small channels past page 1 included; rows accumulate', async () => {
  const urls = [];
  directory._setFetchForTest(async (url) => {
    urls.push(url);
    if (url.includes('after=fictional-cursor')) {
      return { ok: true, status: 200, text: async () => JSON.stringify(kickPayload(['fictional_small_one'], null)) };
    }
    return {
      ok: true, status: 200,
      text: async () => JSON.stringify(kickPayload(['fictional_big_one', 'fictional_alpha_kick'], 'fictional-cursor')),
    };
  });
  const r = await directory.syncKick({ force: true });
  assert.equal(r.ok, true);
  assert.equal(r.count, 3, 'page 2 included');
  assert.equal(urls.length, 2);
  let list = directory.listDirectory({});
  assert.equal(list.counts.live_now, 3);
  assert.equal(list.counts.seen_live_week, 3);
  const alpha = list.items.find((i) => i.slug === 'fictional_alpha_kick');
  assert.deepEqual([...alpha.sources].sort(), ['kick', 'twitchfarsi'], 'merged, one row');

  // Next fetch: nobody live. Rows persist offline, never deleted.
  directory._setFetchForTest(async () => ({
    ok: true, status: 200, text: async () => JSON.stringify(kickPayload([], null)),
  }));
  await directory.syncKick({ force: true });
  list = directory.listDirectory({});
  assert.equal(list.counts.live_now, 0);
  assert.ok(list.items.find((i) => i.slug === 'fictional_small_one'), 'seen-live row kept');
  assert.ok(list.items.find((i) => i.slug === 'fictional_small_one').last_seen_live > 0);
});

test('weekly full sync: guard blocks re-run within 7 days, force bypasses', async () => {
  directory._setFetchForTest(async (url) => {
    if (url.startsWith('https://web.kick.com/')) {
      return { ok: true, status: 200, text: async () => JSON.stringify(kickPayload(['fictional_big_one'], null)) };
    }
    if (url === 'https://twitchfarsi.com/streamers') {
      return { ok: true, status: 200, text: async () => TF_PAGE, headers: { getSetCookie: () => [] } };
    }
    if (url === 'https://twitchfarsi.com/livewire/update') {
      return {
        ok: true, status: 200,
        text: async () => JSON.stringify({ components: [{ snapshot: '{}', effects: { html: TF_ALL_HTML } }] }),
      };
    }
    if (url === 'https://twitchfarsi.com/online-streamers') {
      return { ok: true, status: 200, text: async () => `<article class="rd-card">
        <a class="rd-thumb-link" href="https://kick.com/fictional_big_one"></a>
        <span class="rd-watching">10 بیننده</span>
        <a class="av" href="https://twitchfarsi.com/fictional_big_one"><img src="https://example.com/a.png"></a>
        <div class="ch"><a href="https://twitchfarsi.com/fictional_big_one">FictionalBigOne</a></div>
      </article>` };
    }
    return { ok: true, status: 200, text: async () => PROFILE_NO_KICK };
  });
  const r1 = await directory.syncFull();
  assert.equal(r1.ok, true);
  assert.ok(r1.count >= 5);
  const r2 = await directory.syncFull();
  assert.equal(r2.skipped, true, 'weekly guard');
  const r3 = await directory.syncFull({ force: true });
  assert.equal(r3.ok, true);
  assert.notEqual(r3.skipped, true, 'manual force bypasses guard');

  // Simulate a week passing: guard opens again.
  db.prepare("UPDATE directory_sync_state SET last_success_at = ? WHERE source = 'full'")
    .run(Date.now() - directory.WEEK_MS - 1000);
  const r4 = await directory.syncFull();
  assert.notEqual(r4.skipped, true, 'runs again after a week');

  const list = directory.listDirectory({});
  assert.ok(list.sync.full.last_success_at > 0, 'last full sync exposed to admin');
  assert.equal(typeof list.counts.with_kick_slug, 'number');
  assert.equal(typeof list.counts.seen_live_week, 'number');
});
