// Fix batch 7 item 2 — Persian live section + faster Kick verification:
// twitchfarsi /online-streamers as a direct tf->Kick verification source,
// conservative cross-match against the Kick fa live accumulation, faster
// polite enrichment (chunk/concurrency/stagger, DB guard, 429/5xx
// backoff), and NO Twitch stats in the admin directory (API or UI).
// All slugs/names here are fictional fixtures.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-dir7-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.PATOGH_DIRECTORY_SYNC = 'off';

const db = require('./db');
const directory = require('./streamer-directory');
directory._setProfileDelayForTest(0);

const ok = (text) => ({ ok: true, status: 200, text: async () => text, headers: { getSetCookie: () => [] } });
const httpErr = (status) => ({ ok: false, status, text: async () => 'err', headers: { getSetCookie: () => [] } });

const liveCard = ({ tf, name, kick = '', twitch = '', viewers = '۱۲۳ بیننده', category = 'Just Chatting' }) => `
  <article class="rd-card" wire:key="stream-1">
    <div class="rd-thumb">
      ${kick ? `<a class="rd-thumb-link" href="https://kick.com/${kick}"><img class="cover" src="https://example.com/t.png"></a>` : ''}
      ${twitch ? `<a class="rd-thumb-link" href="https://twitch.tv/${twitch}"></a>` : ''}
      <span class="rd-live"><span class="d"></span>زنده</span>
      <span class="rd-watching">${viewers}</span>
    </div>
    <div class="rd-card-info">
      <a class="av" href="https://twitchfarsi.com/${tf}"><img src="https://example.com/${tf}.png"></a>
      <div class="rd-card-text">
        <p class="ttl">عنوان استریم</p>
        <div class="ch"><a href="https://twitchfarsi.com/${tf}">${name}</a>
          <span class="rd-plats">${kick ? `<a href="https://kick.com/${kick}"></a>` : ''}</span></div>
        <div class="sub"><a href="https://twitchfarsi.com/${tf}/just-chatting">${category}</a></div>
      </div>
    </div>
  </article>`;

const TF_LIVE_HTML = `<html><body>
  ${liveCard({ tf: 'fictional_live_one', name: 'FictionalLiveOne', kick: 'fictional_live_one_kick' })}
  ${liveCard({ tf: 'fictional_live_two', name: 'FictionalLiveTwo', twitch: 'fictional_live_two' })}
</body></html>`;

function seedTf(slug, name, followers = 100) {
  directory.upsertTwitchFarsiEntry({
    tf_slug: slug, display_name: name, avatar_url: null,
    profile_url: `https://twitchfarsi.com/${slug}`, followers,
  }, {}, Date.now());
}

test('parser: tf live cards map profile -> kick slug, fa viewers, category link not mistaken for profile', () => {
  const cards = directory.parseTfLiveCards(TF_LIVE_HTML);
  assert.equal(cards.length, 2);
  assert.equal(cards[0].tf_slug, 'fictional_live_one');
  assert.equal(cards[0].kick_slug, 'fictional_live_one_kick');
  assert.equal(cards[0].viewers, 123, 'Persian digits parsed');
  assert.equal(cards[0].category, 'Just Chatting');
  assert.equal(cards[1].kick_slug, '', 'twitch-only card has no kick slug');
  assert.equal(cards[1].links.twitch, 'https://twitch.tv/fictional_live_two');
});

test('tf-live sync verifies kick entries immediately, others stay pending, DB guard skips re-fetch', async () => {
  seedTf('fictional_live_one', 'FictionalLiveOne', 5000);
  seedTf('fictional_live_two', 'FictionalLiveTwo', 4000);
  let fetches = 0;
  directory._setFetchForTest(async (url) => {
    assert.equal(url, 'https://twitchfarsi.com/online-streamers');
    fetches += 1;
    return ok(TF_LIVE_HTML);
  });
  const r = await directory.syncTfLive({ force: true });
  assert.equal(r.ok, true);
  assert.equal(r.count, 2);
  assert.equal(r.kick_verified, 1);

  const list = directory.listDirectory({});
  const one = list.items.find((i) => i.slug === 'fictional_live_one_kick');
  assert.ok(one, 'row re-keyed by kick slug');
  assert.equal(one.verified, true);
  assert.ok(one.profile_checked_at > 0, 'authoritative link marks profile checked');
  assert.ok(one.last_seen_live > 0, 'seen live stamped');
  assert.equal(one.last_viewers, 123);
  const two = list.items.find((i) => i.slug === 'fictional_live_two');
  assert.equal(two, undefined, 'unverified rows are never listed');
  assert.equal(directory.guestInfo('fictional_live_two'), null, 'unverified rows never badged');
  assert.equal(directory.guestInfo('fictional_live_one_kick').slug, 'fictional_live_one_kick', 'guest badge sees verified');

  const r2 = await directory.syncTfLive();
  assert.equal(r2.skipped, true, '15-min DB guard');
  assert.equal(fetches, 1);
});

test('cross-match: exact display-name match verifies; ambiguous and stale do not', () => {
  const now = Date.now();
  // Kick fa accumulation (seen live recently).
  directory.upsertKickLive([
    { slug: 'fictional_match_me', display_name: 'FictionalMatchMe', avatar_url: null, viewers: 10, category: null, title: null, started_at: null },
    { slug: 'fictional_space_name', display_name: 'FictionalSpaceName', avatar_url: null, viewers: 5, category: null, title: null, started_at: null },
    { slug: 'fictional_dup_claim', display_name: 'FictionalDupClaim', avatar_url: null, viewers: 5, category: null, title: null, started_at: null },
    { slug: 'fictional_stale_one', display_name: 'FictionalStaleOne', avatar_url: null, viewers: 5, category: null, title: null, started_at: null },
  ], now);
  db.prepare("UPDATE directory_streamers SET is_live = 0, last_seen_live = ? WHERE slug = 'fictional_stale_one'")
    .run(now - 91 * 24 * 3600e3);

  seedTf('fictional_tf_alias', 'Fictional_Match_Me'); // nameKey == kick slug
  seedTf('fictional_tf_space', 'Fictional Space Name'); // spaces -> underscores
  seedTf('fictional_tf_dup_a', 'Fictional_Dup_Claim'); // two candidates…
  seedTf('fictional_tf_dup_b', 'Fictional Dup Claim'); // …same kick slug: ambiguous
  seedTf('fictional_tf_stale', 'Fictional_Stale_One'); // kick slug not seen live in 90d
  seedTf('fictional_tf_persian', 'نام فارسی'); // non-slug name: never matches

  const verified = directory.crossMatchKickSlugs(now);
  assert.equal(verified, 2, 'only the two unambiguous exact matches');

  const list = directory.listDirectory({ limit: 500 });
  const bySlug = new Map(list.items.map((i) => [i.slug, i]));
  assert.equal(bySlug.get('fictional_match_me').verified, true);
  assert.equal(bySlug.get('fictional_space_name').verified, true);
  assert.equal(bySlug.get('fictional_match_me').profile_checked_at, null,
    'cross-match is provisional: profile fetch still confirms later');
  assert.equal(bySlug.get('fictional_tf_dup_a'), undefined, 'ambiguous candidate not listed');
  assert.equal(bySlug.get('fictional_tf_stale'), undefined, 'stale/unverified not listed');
  assert.equal(directory.nameKey('  @Fictional Name '), 'fictional_name');
  assert.equal(directory.nameKey('نام فارسی'), '');
});

test('listDirectory: verified/unknown counts + enrichment ETA, and no twitch stats in payload', () => {
  const list = directory.listDirectory({ limit: 500 });
  assert.equal(list.counts.total, list.counts.verified, 'listed total = verified only');
  assert.ok(list.items.every((i) => i.verified && !('category' in i)), 'only verified, no category');
  assert.ok(list.counts.verified >= 3);
  assert.ok(list.counts.unknown >= 3);
  assert.ok(list.counts.enrichment.pending > 0);
  assert.ok(list.counts.enrichment.eta_minutes > 0, 'honest ETA while backlog exists');
  assert.equal(list.counts.enrichment.rate_per_min, directory.ENRICH_CHUNK / (directory.ENRICH_INTERVAL_MS / 60e3));
  assert.ok(!JSON.stringify(list).includes('tf_followers'), 'twitch follower counts never leave the server');
  assert.ok(list.sync.tf_live, 'tf-live sync state exposed');
});

test('enrichment: unverified first, chunk drains backlog, min-gap DB guard blocks restart burst', async () => {
  for (let i = 0; i < 12; i += 1) seedTf(`fictional_queue_${i}`, `FictionalQueue${i}`, 1000 - i);
  const fetched = [];
  directory._setFetchForTest(async (url) => {
    fetched.push(url);
    return ok('<html><body><a href="https://twitch.tv/fictional_queue">t</a></body></html>');
  });
  const before = directory.profilesPending();
  const en = await directory.enrichProfiles({ force: true });
  assert.equal(en.count, before, 'whole backlog in one chunk');
  assert.equal(directory.profilesPending(), 0);

  fetched.length = 0;
  seedTf('fictional_queue_late', 'FictionalQueueLate', 1);
  const en2 = await directory.enrichProfiles(); // no force: DB min-gap guard
  assert.equal(en2.skipped, true, 'restart cannot re-burst the queue');
  assert.equal(fetched.length, 0);
  const en3 = await directory.enrichProfiles({ force: true });
  assert.equal(en3.count, 1);
});

test('enrichment: 429 stops the chunk and DB backoff is honoured', async () => {
  for (let i = 0; i < 6; i += 1) seedTf(`fictional_rl_${i}`, `FictionalRl${i}`, 500 - i);
  let fetches = 0;
  directory._setFetchForTest(async () => { fetches += 1; return httpErr(429); });
  const en = await directory.enrichProfiles({ force: true });
  assert.equal(en.ok, false);
  assert.ok(en.backoff_until > Date.now(), 'backoff recorded');
  assert.ok(fetches <= 3, `chunk stopped on 429 (fetches=${fetches})`);

  const list = directory.listDirectory({});
  assert.ok(list.counts.enrichment.backoff_until > Date.now(), 'backoff visible to admin');
  assert.ok(list.counts.enrichment.eta_minutes >= 30, 'ETA includes backoff');

  fetches = 0;
  const en2 = await directory.enrichProfiles(); // no force
  assert.equal(en2.skipped, true, 'backoff honoured across restarts (DB-backed)');
  assert.equal(fetches, 0);
  db.prepare("UPDATE directory_sync_state SET backoff_until = NULL, last_attempt_at = NULL WHERE source = 'profiles'").run();
});

test('admin UI: no twitch stats, verified/unknown + ETA shown, asset versions bumped', () => {
  const adminJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'admin.js'), 'utf8');
  assert.ok(!adminJs.includes('tf_followers'), 'no follower counts rendered');
  assert.ok(!adminJs.includes('دنبال‌کننده (توییچ'), 'no twitch follower label');
  assert.ok(adminJs.includes('تایید شده'));
  assert.ok(adminJs.includes('وضعیت نامشخص'));
  assert.ok(adminJs.includes('eta_minutes'), 'ETA rendered');
  assert.ok(adminJs.includes('فهرست زنده‌ی فارسی'), 'Persian live source shown');
  const adminHtml = fs.readFileSync(path.join(__dirname, 'views', 'admin.html'), 'utf8');
  assert.ok(adminHtml.includes('/js/admin.js?v=7'));
  assert.ok(adminHtml.includes('/css/admin.css?v=6'));
});
