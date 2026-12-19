const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-batch32-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const express = require('express');
const db = require('./db');
const session = require('./session');
const routes = require('./routes');
const social = require('./social');
const { getSettings } = require('./channels');

const A = 32001;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(A, 'channel-a', 'channel-a', 'token-A', now + 3600e3, now);
const token = session.createSession(A);

const app = express();
app.use(express.json({ limit: '32kb' }));
app.use('/api', routes.api);
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  res.status(err.httpStatus || err.status || 500).json({ error: 'request_failed', message: err.message });
});
const server = http.createServer(app);
test.before(() => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)));
test.after(() => new Promise((resolve) => server.close(resolve)));

function request(method, pathname, value) {
  return new Promise((resolve, reject) => {
    const body = value === undefined ? '' : JSON.stringify(value);
    const req = http.request({
      hostname: '127.0.0.1', port: server.address().port, path: pathname, method,
      headers: {
        Cookie: `pb_session=${encodeURIComponent(token)}`,
        ...(body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {}),
      },
    }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (part) => { data += part; });
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

test('POST /api/setup ذخیره تنظیمات SPA را واقعاً در دیتابیس می‌نشاند و دستور اجتماعی فارسی و انگلیسی جواب دارد', async () => {
  const res = await request('POST', '/api/setup', {
    settings: {
      botEnabled: true,
      welcomeEnabled: true,
      welcomeMessage: 'درود {user}',
      donationThanksEnabled: false,
      socials: {
        instagram: 'https://instagram.com/real_streamer',
        telegram: 'https://t.me/real_streamer',
        x: '', youtube: '', discord: '', twitch: '',
      },
    },
  });
  assert.equal(res.status, 200);
  const settings = getSettings(A);
  assert.deepEqual(settings.social.telegram, [{ label: '', handle: 'real_streamer' }]);
  assert.deepEqual(settings.social.instagram, [{ label: '', handle: 'real_streamer' }]);
  assert.equal(settings.features.donofa_thanks, false);
  assert.equal(settings.greeting, 'درود {user}');
  const replies = social.socialCommandReplies(settings);
  assert.equal(replies.get('تلگرام'), 'تلگرام: https://t.me/real_streamer');
  assert.equal(replies.get('telegram'), 'تلگرام: https://t.me/real_streamer');
  assert.equal(replies.get('اینستا'), 'اینستاگرام: https://instagram.com/real_streamer');
  assert.equal(replies.get('insta'), 'اینستاگرام: https://instagram.com/real_streamer');
  // Only the added networks answer; unset ones stay silent.
  assert.equal(replies.has('یوتیوب'), false);
  assert.equal(replies.has('discord'), false);
});

test('POST /api/setup حساب‌های نمایشی demo را ذخیره نمی‌کند و درخواست ناشناخته خطای صادقانه می‌دهد', async () => {
  const res = await request('POST', '/api/setup', {
    settings: { socials: { instagram: 'https://instagram.com/demo_streamer', telegram: 'real_streamer' } },
  });
  assert.equal(res.status, 200);
  assert.deepEqual(getSettings(A).social.instagram, []);
  assert.deepEqual(getSettings(A).social.telegram, [{ label: '', handle: 'real_streamer' }]);

  const unknown = await request('POST', '/api/setup', { somethingElse: true });
  assert.equal(unknown.status, 400);
});

test('Telegram preferences survive reload and reject unsupported or malformed changes', async () => {
  const put = patch => request('PUT', '/api/telegram/preferences', patch);
  assert.equal((await put({ notifyStreamStart: true, notifyDonations: true })).status, 200);
  assert.equal((await put({ minDonationAlert: 0, notifyStreamStart: false })).status, 200);
  for (const patch of [{ connected: true }, { notifyDonations: 'false' }, { minDonationAlert: -1 }]) {
    assert.equal((await put(patch)).status, 400);
  }
  const result = JSON.parse((await request('GET', '/api/telegram')).body);
  assert.equal(result.linked, false);
  assert.deepEqual(result.preferences, { notifyStreamStart: false, notifyDonations: true, minDonationAlert: 0 });
});

test('Goal and gateway persist independently and rejected saves preserve the previous values', async () => {
  const setup = patch => request('POST', '/api/setup', patch);
  const platform = value => request('PUT', '/api/donations/settings', { platform: value });
  assert.equal((await platform('both')).status, 200);
  assert.equal((await setup({ donofaGoalTitle: 'هدف', donofaGoalTarget: 120000 })).status, 200);
  assert.equal((await platform('invalid')).status, 400);
  assert.equal((await setup({ donofaGoalTarget: -1 })).status, 400);
  const saved = JSON.parse((await request('GET', '/api/donations/settings')).body);
  assert.equal(saved.platform, 'both');
  assert.equal(saved.goal_title, 'هدف');
  assert.equal(saved.goal_target, 120000);
  for (const patch of [{ action: 'sync_donofa' }, { action: 'test_telegram' }, { chatroom_id: 'invalid' }, { reymitToken: '' }]) {
    assert.ok((await setup(patch)).status >= 400);
  }
});

test('SPA primary edit retains secondary accounts and loads the active donation template', async () => {
  const post = settings => request('POST', '/api/setup', { channel_id: A, settings });
  const telegram = [{ handle: 'fixture_pb_01', label: 'اول' }, { handle: 'fixture_pb_02', label: 'دوم' }];
  assert.equal((await post({ socials: { telegram } })).status, 200);
  const donationThanksTemplate = 'درود {donor} برای {amount}';
  assert.equal((await post({ donationThanksTemplate, socials: { telegram: telegram[0].handle } })).status, 200);
  const read = JSON.parse((await request('GET', '/api/me')).body);
  assert.deepEqual(read.settings.social.telegram, telegram);
  assert.equal(read.donation_thanks_text, donationThanksTemplate);
  assert.equal(require('./donofa').getSettings(A).thanks_text, donationThanksTemplate);
  assert.equal((await post({ socials: { telegram: 'fixture_pb_03' } })).status, 200);
  const reply = social.socialCommandReplies(getSettings(A)).get('تلگرام');
  assert.match(reply, /fixture_pb_02/);
  assert.match(reply, /fixture_pb_03/);
  assert.equal((await post({ presenceCoins: 7, donationThanksTemplate: '' })).status, 400);
  assert.equal((await post({ welcomeMessage: 'x'.repeat(301) })).status, 400);
  assert.equal(require('./donofa').getSettings(A).thanks_text, donationThanksTemplate);
});

test('donation rule survives edits, matches live amount and stops matching when disabled', async () => {
  const route = '/api/donation-gif/rules';
  const post = await request('POST', route, { title: 'آزمون', min_amount: 31, steps: [{ type: 'text', template: '{amount}' }] });
  assert.equal(post.status, 201);
  const id = JSON.parse(post.body).rule.id;
  assert.equal((await request('PATCH', route + '/' + id, { steps: [{ type: 'text', template: 'درود {name}' }] })).status, 200);
  const read = JSON.parse((await request('GET', route)).body).rules.find(rule => rule.id === id);
  assert.equal(read.title, 'آزمون');
  const gif = require('./donation-gif');
  assert.equal(gif.matchRule(A, 32).config.steps[0].template, 'درود {name}');
  assert.equal((await request('PATCH', route + '/' + id, { enabled: false })).status, 200);
  assert.equal(gif.matchRule(A, 32), null);
});
