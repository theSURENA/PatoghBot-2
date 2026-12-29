// Round-4 §13 — private OBS monitor for the streamer's «نگاه» mode.
//
// This is NOT a scene overlay and must NEVER appear on the live stream:
// it is a private panel the streamer opens as an OBS Custom Browser Dock.
// Access is a per-channel private token (never a Kick token, never a
// Donofa key, never in a URL that the stream sees): the dashboard issues
// it, the streamer pastes the private link once into the dock, and the
// monitor page shows live data — chat (with badges, incl. the
// «استریمر مهمان» guest badge), viewers, category, title, goal progress
// and the last donation. The link is write-capable (chat send + title/
// category edit as the streamer), so it must stay private and rotatable.
// Without a valid token the endpoint and the page show nothing.
const crypto = require('crypto');
const db = require('./db');
const donofa = require('./donofa');
const categories = require('./categories');
const directory = require('./streamer-directory');
const secrets = require('./secrets');
const knownBots = require('./known-bots');
const { isKnownStreamer } = require('./channels');

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function rotate(channelId) {
  const token = crypto.randomBytes(32).toString('base64url');
  db.prepare(`INSERT INTO monitor_tokens (channel_id, token_hash, token_sealed, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(channel_id) DO UPDATE SET token_hash = excluded.token_hash,
      token_sealed = excluded.token_sealed, updated_at = excluded.updated_at`)
    .run(channelId, hashToken(token), secrets.seal(token), Date.now());
  return token;
}

function storedToken(channelId) {
  const row = db.prepare('SELECT token_sealed FROM monitor_tokens WHERE channel_id = ?').get(channelId);
  if (!row?.token_sealed) return null;
  try {
    const token = secrets.open(row.token_sealed);
    return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
  } catch { return null; }
}

function status(channelId) {
  const row = db.prepare('SELECT updated_at FROM monitor_tokens WHERE channel_id = ?').get(channelId);
  const token = storedToken(channelId);
  return {
    enabled: !!row,
    updated_at: row?.updated_at || null,
    token,
    url: token ? `/monitor.html?token=${token}` : null,
  };
}

// Owner panel must always be able to show a WORKING dock link. Legacy
// hash-only rows (pre-batch-28) cannot be read back, so heal them once by
// rotating; the panel then shows the fresh link to paste into OBS.
function ensureToken(channelId) {
  const existing = storedToken(channelId);
  if (existing) return existing;
  return rotate(channelId);
}

function revoke(channelId) {
  db.prepare('DELETE FROM monitor_tokens WHERE channel_id = ?').run(channelId);
}

function channelIdOfToken(token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return db.prepare('SELECT channel_id FROM monitor_tokens WHERE token_hash = ?').get(hashToken(token))?.channel_id || null;
}

function chatRows(channelId,ch) {
  const topId = require('./bot').topChatterOf(channelId);
  const chat = db.prepare(`SELECT id, sender_id, username, color, badges, content, reply_to_id, reply_to_username, reply_to_content, created_at
    FROM chat_messages WHERE channel_id = ? AND deleted = 0 ORDER BY created_at DESC, rowid DESC LIMIT 40`)
    .all(channelId).reverse().map((r) => {
      let rawBadges = [];
      try { rawBadges = JSON.parse(r.badges || '[]'); } catch { rawBadges = []; }
      // Normalize like the control room so known bots (e.g. the owner's
      // Khamseh account) carry the bot badge in the dock too, even on
      // rows stored before they were classified as bots.
      const guest = directory.guestFields(r.username, { senderId: r.sender_id, ownerId: channelId, ownerSlug: ch.slug, knownStreamer: isKnownStreamer(r.sender_id, r.username) });
      const badges = knownBots.normalizeBadges(rawBadges, {
        channelId, senderId: r.sender_id, username: r.username, isTopChatter: !!topId && Number(r.sender_id) === Number(topId),
        knownStreamer: guest.guest_streamer ? false : isKnownStreamer(r.sender_id, r.username),
      }).filter((b) => !(guest.guest_streamer && b.type === 'broadcaster'));
      return { id: r.id, username: r.username, color: r.color, badges, ...knownBots.kickLevelFields(badges), content: r.content, reply_to_id: r.reply_to_id || null, reply_to_username: r.reply_to_username || null, reply_to_content: r.reply_to_content || null, created_at: r.created_at,
        // «استریمر مهمان» guest-streamer badge fields (owner excluded).
        ...guest };
    });
  return chat;
}
function chatData(token) {
  const channelId=channelIdOfToken(token);
  if(!channelId)return null;
  const ch=db.prepare('SELECT slug,username FROM channels WHERE id=?').get(channelId);
  return ch ? {chat:chatRows(channelId,ch),fetched_at:Date.now()} : null;
}

function chatHandler(req,res) {
  const token=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.get('authorization')||'')?.[1]||'';
  const result=chatData(token);
  res.setHeader('Cache-Control','no-store');
  if(!result)return res.status(401).json({error:'not_authorized',message:'توکن مانیتور معتبر نیست'});
  return res.json(result);
}

// Read-only snapshot for the dock. No tokens, keys or secrets in here.
// Async: the emote list comes from categories.channelEmotes (cached 5 min
// per slug on the server), so the 5s dock poll never hammers kick.com.
async function data(token) {
  const channelId = channelIdOfToken(token);
  if (!channelId) return null;
  const ch = db.prepare('SELECT slug, username FROM channels WHERE id = ?').get(channelId);
  if (!ch) return null;
  const st = db.prepare('SELECT * FROM live_state WHERE channel_id = ?').get(channelId) || {};
  // No key → labeled public-page fallback (or explicit unconfigured state);
  // the dock must never show a silently-wrong empty donation card.
  const storedDonations = require('./foreign').has(channelId) || donofa.hasKey(channelId) || require('./reymit').hasToken(channelId);
  const pub = storedDonations ? null : await donofa.publicDonations(channelId).catch(() => null);
  const goal = donofa.goalFor(channelId);
  const donofaStatus = donofa.statusOf(channelId);
  const emotes = await categories.channelEmotes(ch.slug).catch(() => []);
  if(channelIdOfToken(token)!==channelId)return null;
  const chat = chatRows(channelId,ch);
  const lastDonation = storedDonations
    ? donofa.collapseDonations(db.prepare('SELECT id, source, donor, amount, message, created_at, time_known, original_amount, currency, rate_toman, rate_source, rate_at, goal_id FROM donations WHERE channel_id = ? ORDER BY time_known DESC, created_at DESC, id DESC LIMIT 30').all(channelId))[0] || null
    : (pub?.donations?.[0] || null);
  return {
    channel: { slug: ch.slug, username: ch.username },
    obsWarning: [...new Set([require('./flows/obs').status(channelId).warning,...require('./assistant/routes').alerts(channelId)].filter(Boolean))].join(' · ') || null,
    live: !!st.is_live,
    title: st.title || null,
    category_name: st.category_name || null,
    viewers: st.viewers || 0,
    goal: {
      title: goal.title, target: goal.target, current: goal.current, approximate:goal.approximate,
      source: goal.source, configured: goal.configured, custom: goal.custom,
      fetched_at: goal.fetched_at, stale: goal.stale, scope_mismatch: goal.scope_mismatch,
    },
    donofa_status: donofaStatus,
    donofa_public: pub,
    donations_source: require('./foreign').has(channelId) ? 'mixed' : donofa.hasKey(channelId) ? 'donofa' : (pub ? 'public' : 'unconfigured'),
    events: db.prepare(`SELECT id,type,username,amount,created_at FROM events WHERE channel_id=?
      AND type IN ('sub','renew','gift','raid','kicks') ORDER BY id DESC LIMIT 12`).all(channelId),
    last_donation: lastDonation,
    emotes,
    chat,
    fetched_at: Date.now(),
  };
}

module.exports = { rotate, status, ensureToken, storedToken, revoke, data, chatData, chatHandler, channelIdOfToken };
