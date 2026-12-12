const db = require('./db');
const points = require('./points');
const { httpError } = require('./errors');

// ---------------------------------------------------------------------------
// Batch 14 — BotRix-style engagement: point drops, predictions, viewer
// queue. All state in SQLite (survives the Fly trial restarts), all point
// movement journaled through points.awardPoints / point_transactions so
// balances stay auditable. Persian replies are built in bot.js; this
// module returns data + throws httpError with Persian messages.
// ---------------------------------------------------------------------------

const faNum = (n) => Number(n || 0).toLocaleString('fa-IR');

// --- point drops -----------------------------------------------------------
function activeDrop(channelId) {
  const row = db.prepare(`SELECT * FROM point_drops WHERE channel_id = ? AND status = 'active'
    ORDER BY id DESC LIMIT 1`).get(channelId);
  if (!row) return null;
  if (row.ends_at && row.ends_at <= Date.now()) {
    db.prepare("UPDATE point_drops SET status = 'ended' WHERE id = ?").run(row.id);
    return null;
  }
  const claims = db.prepare('SELECT COUNT(*) AS n FROM point_drop_claims WHERE drop_id = ?').get(row.id).n;
  return { ...row, claims };
}

function startDrop(channelId, { amount, minutes = 5, claimCommand = 'دریافت', maxClaims = 0, by = '' } = {}) {
  const amt = Number(amount);
  if (!Number.isSafeInteger(amt) || amt < 1 || amt > 100000) {
    throw httpError(400, 'مقدار دراپ باید بین ۱ تا ۱۰۰٬۰۰۰ امتیاز باشد');
  }
  const mins = Math.max(1, Math.min(120, Number(minutes) || 5));
  const claim = String(claimCommand || 'دریافت').trim().replace(/^!+/, '').toLowerCase().slice(0, 30) || 'دریافت';
  const cap = Math.max(0, Math.min(10000, Number(maxClaims) || 0));
  db.prepare("UPDATE point_drops SET status = 'ended' WHERE channel_id = ? AND status = 'active'").run(channelId);
  const now = Date.now();
  const info = db.prepare(`INSERT INTO point_drops
    (channel_id, amount, claim_command, max_claims, status, created_by, created_at, ends_at)
    VALUES (?, ?, ?, ?, 'active', ?, ?, ?)`)
    .run(channelId, amt, claim, cap, String(by).slice(0, 30), now, now + mins * 60e3);
  return activeDrop(channelId) || { id: Number(info.lastInsertRowid) };
}

function stopDrop(channelId) {
  const drop = activeDrop(channelId);
  if (!drop) return null;
  db.prepare("UPDATE point_drops SET status = 'ended' WHERE id = ?").run(drop.id);
  return drop;
}

// Returns { claimed, amount, claims, reason } — never throws for chat use.
function claimDrop(channelId, sender) {
  const drop = activeDrop(channelId);
  if (!drop) return { claimed: false, reason: 'no_drop' };
  if (drop.max_claims > 0 && drop.claims >= drop.max_claims) {
    return { claimed: false, reason: 'full', drop };
  }
  try {
    db.prepare(`INSERT INTO point_drop_claims (drop_id, channel_id, kick_user_id, username, created_at)
      VALUES (?, ?, ?, ?, ?)`).run(drop.id, channelId, sender.id, sender.username, Date.now());
  } catch {
    return { claimed: false, reason: 'already', drop };
  }
  points.awardPoints(channelId, sender.id, sender.username, drop.amount, 'bonus', 'دراپ امتیاز');
  return { claimed: true, amount: drop.amount, claims: drop.claims + 1, drop };
}

// --- predictions -----------------------------------------------------------
function hydratePrediction(row) {
  if (!row) return null;
  const bets = db.prepare('SELECT * FROM prediction_bets WHERE prediction_id = ? ORDER BY id').all(row.id);
  const options = JSON.parse(row.options);
  const pools = options.map((_, i) => bets.filter((b) => b.option_index === i)
    .reduce((s, b) => s + b.amount, 0));
  return {
    ...row, options, bets,
    pools, total_pool: pools.reduce((a, b) => a + b, 0),
    bettors: bets.length,
  };
}

function activePrediction(channelId) {
  return hydratePrediction(db.prepare(`SELECT * FROM predictions WHERE channel_id = ?
    AND status IN ('open', 'locked') ORDER BY id DESC LIMIT 1`).get(channelId));
}

function createPrediction(channelId, { title, options, by = '' } = {}) {
  const cleanTitle = String(title || '').trim().slice(0, 120);
  const opts = (Array.isArray(options) ? options : String(options || '').split('|'))
    .map((o) => String(o).trim().slice(0, 60)).filter(Boolean);
  if (!cleanTitle) throw httpError(400, 'عنوان پیش‌بینی لازم است');
  if (opts.length < 2 || opts.length > 6) throw httpError(400, 'پیش‌بینی باید ۲ تا ۶ گزینه داشته باشد (با | جدا کن)');
  if (activePrediction(channelId)) throw httpError(409, 'یک پیش‌بینی فعال هست؛ اول آن را ببند یا لغو کن');
  const info = db.prepare(`INSERT INTO predictions (channel_id, title, options, status, created_by, created_at)
    VALUES (?, ?, ?, 'open', ?, ?)`).run(channelId, cleanTitle, JSON.stringify(opts), String(by).slice(0, 30), Date.now());
  return hydratePrediction(db.prepare('SELECT * FROM predictions WHERE id = ?').get(info.lastInsertRowid));
}

// Debit helper: points.awardPoints only adds; bets need a guarded debit.
function debit(channelId, sender, amount, type, note) {
  const tx = db.transaction(() => {
    const user = db.prepare('SELECT points FROM users WHERE channel_id = ? AND kick_user_id = ?')
      .get(channelId, sender.id);
    if (!user || user.points < amount) {
      throw httpError(400, `امتیاز کافی نداری (موجودی: ${faNum(user?.points || 0)})`);
    }
    db.prepare('UPDATE users SET points = points - ? WHERE channel_id = ? AND kick_user_id = ?')
      .run(amount, channelId, sender.id);
    db.prepare(`INSERT INTO point_transactions (channel_id, kick_user_id, delta, type, note, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`).run(channelId, sender.id, -amount, type, note, Date.now());
  });
  tx();
}

function placeBet(channelId, sender, optionIndex, amount) {
  const pred = activePrediction(channelId);
  if (!pred) throw httpError(400, 'پیش‌بینی فعالی نیست');
  if (pred.status !== 'open') throw httpError(400, 'شرط‌بندی این پیش‌بینی بسته شده است');
  const idx = Number(optionIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx >= pred.options.length) {
    throw httpError(400, `گزینه باید بین ۱ تا ${faNum(pred.options.length)} باشد`);
  }
  const amt = Number(amount);
  if (!Number.isSafeInteger(amt) || amt < 1 || amt > 100000) {
    throw httpError(400, 'مقدار شرط باید بین ۱ تا ۱۰۰٬۰۰۰ امتیاز باشد');
  }
  const existing = db.prepare('SELECT id FROM prediction_bets WHERE prediction_id = ? AND kick_user_id = ?')
    .get(pred.id, sender.id);
  if (existing) throw httpError(409, 'قبلاً در این پیش‌بینی شرط بسته‌ای');
  debit(channelId, sender, amt, 'bet', `پیش‌بینی: ${pred.title}`);
  db.prepare(`INSERT INTO prediction_bets
    (prediction_id, channel_id, kick_user_id, username, option_index, amount, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(pred.id, channelId, sender.id, sender.username, idx, amt, Date.now());
  return { prediction: activePrediction(channelId), option: pred.options[idx], amount: amt };
}

function lockPrediction(channelId) {
  const pred = activePrediction(channelId);
  if (!pred) throw httpError(400, 'پیش‌بینی فعالی نیست');
  db.prepare("UPDATE predictions SET status = 'locked' WHERE id = ?").run(pred.id);
  return activePrediction(channelId);
}

// Proportional payout: winners split the whole pool by stake share
// (floor; remainder stays unissued). No winners → everyone refunded.
function resolvePrediction(channelId, winningIndex) {
  const pred = activePrediction(channelId);
  if (!pred) throw httpError(400, 'پیش‌بینی فعالی نیست');
  const idx = Number(winningIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx >= pred.options.length) {
    throw httpError(400, `گزینه برنده باید بین ۱ تا ${faNum(pred.options.length)} باشد`);
  }
  const winners = pred.bets.filter((b) => b.option_index === idx);
  const winPool = winners.reduce((s, b) => s + b.amount, 0);
  const payouts = [];
  const tx = db.transaction(() => {
    db.prepare(`UPDATE predictions SET status = 'resolved', winning_option = ?, resolved_at = ?
      WHERE id = ?`).run(idx, Date.now(), pred.id);
    if (!winners.length || winPool === 0) {
      for (const b of pred.bets) {
        points.awardPoints(channelId, b.kick_user_id, b.username, b.amount, 'refund', `بازگشت شرط پیش‌بینی: ${pred.title}`);
        db.prepare('UPDATE prediction_bets SET payout = ? WHERE id = ?').run(b.amount, b.id);
        payouts.push({ username: b.username, amount: b.amount, refund: true });
      }
      return;
    }
    for (const b of winners) {
      const payout = Math.floor((b.amount / winPool) * pred.total_pool);
      if (payout > 0) {
        points.awardPoints(channelId, b.kick_user_id, b.username, payout, 'bonus', `برد پیش‌بینی: ${pred.title}`);
      }
      db.prepare('UPDATE prediction_bets SET payout = ? WHERE id = ?').run(payout, b.id);
      payouts.push({ username: b.username, amount: payout, stake: b.amount });
    }
  });
  tx();
  return { prediction: hydratePrediction(db.prepare('SELECT * FROM predictions WHERE id = ?').get(pred.id)), payouts, refunded: !winners.length };
}

function cancelPrediction(channelId) {
  const pred = activePrediction(channelId);
  if (!pred) throw httpError(400, 'پیش‌بینی فعالی نیست');
  const tx = db.transaction(() => {
    db.prepare("UPDATE predictions SET status = 'cancelled', resolved_at = ? WHERE id = ?")
      .run(Date.now(), pred.id);
    for (const b of pred.bets) {
      points.awardPoints(channelId, b.kick_user_id, b.username, b.amount, 'refund', `لغو پیش‌بینی: ${pred.title}`);
      db.prepare('UPDATE prediction_bets SET payout = ? WHERE id = ?').run(b.amount, b.id);
    }
  });
  tx();
  return { prediction: pred, refunded: pred.bets.length, total: pred.total_pool };
}

// --- viewer queue ----------------------------------------------------------
function queueView(channelId) {
  const state = db.prepare('SELECT * FROM queue_state WHERE channel_id = ?').get(channelId)
    || { is_open: 0, title: '' };
  const entries = db.prepare(`SELECT * FROM queue_entries WHERE channel_id = ? AND status = 'waiting'
    ORDER BY id ASC`).all(channelId);
  return {
    is_open: !!state.is_open, title: state.title || '',
    entries: entries.map((e, i) => ({ ...e, position: i + 1 })),
    total: entries.length,
  };
}

function setQueueOpen(channelId, open, title) {
  db.prepare(`INSERT INTO queue_state (channel_id, is_open, title, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(channel_id) DO UPDATE SET is_open = excluded.is_open,
      title = CASE WHEN excluded.title != '' THEN excluded.title ELSE queue_state.title END,
      updated_at = excluded.updated_at`)
    .run(channelId, open ? 1 : 0, String(title || '').slice(0, 80), Date.now());
  return queueView(channelId);
}

function joinQueue(channelId, sender, note = '') {
  const view = queueView(channelId);
  if (!view.is_open) throw httpError(400, 'صف فعلاً بسته است');
  const existing = view.entries.find((e) => e.kick_user_id === sender.id);
  if (existing) return { entry: existing, already: true, view };
  db.prepare(`INSERT INTO queue_entries (channel_id, kick_user_id, username, note, status, created_at)
    VALUES (?, ?, ?, ?, 'waiting', ?)
    ON CONFLICT(channel_id, kick_user_id) DO UPDATE SET status = 'waiting',
      username = excluded.username, note = excluded.note, created_at = excluded.created_at`)
    .run(channelId, sender.id, sender.username, String(note || '').slice(0, 80), Date.now());
  const next = queueView(channelId);
  return { entry: next.entries.find((e) => e.kick_user_id === sender.id), already: false, view: next };
}

function leaveQueue(channelId, sender) {
  const info = db.prepare(`UPDATE queue_entries SET status = 'removed'
    WHERE channel_id = ? AND kick_user_id = ? AND status = 'waiting'`).run(channelId, sender.id);
  return { removed: info.changes > 0, view: queueView(channelId) };
}

function queuePosition(channelId, sender) {
  const view = queueView(channelId);
  const entry = view.entries.find((e) => e.kick_user_id === sender.id);
  return { entry: entry || null, view };
}

function nextInQueue(channelId) {
  const view = queueView(channelId);
  const first = view.entries[0];
  if (!first) return { called: null, view };
  db.prepare("UPDATE queue_entries SET status = 'called' WHERE id = ?").run(first.id);
  return { called: first, view: queueView(channelId) };
}

function removeFromQueue(channelId, username) {
  const name = String(username || '').replace(/^@/, '').trim();
  const info = db.prepare(`UPDATE queue_entries SET status = 'removed'
    WHERE channel_id = ? AND username = ? COLLATE NOCASE AND status = 'waiting'`).run(channelId, name);
  return { removed: info.changes > 0, view: queueView(channelId) };
}

function clearQueue(channelId) {
  db.prepare("UPDATE queue_entries SET status = 'removed' WHERE channel_id = ? AND status = 'waiting'")
    .run(channelId);
  return queueView(channelId);
}

// --- followage -------------------------------------------------------------
// Kick's official API has no follow-date endpoint. Honest sources, in
// order: (1) a stored channel.followed webhook event for this viewer,
// (2) first_seen in this channel's chat — labeled as such, never dressed
// up as a follow date.
function followageOf(channelId, sender) {
  const ev = db.prepare(`SELECT created_at FROM events WHERE channel_id = ? AND type = 'follow'
    AND username = ? COLLATE NOCASE ORDER BY created_at ASC LIMIT 1`).get(channelId, sender.username);
  if (ev) return { since: ev.created_at, source: 'follow_event' };
  const user = db.prepare('SELECT first_seen FROM users WHERE channel_id = ? AND kick_user_id = ?')
    .get(channelId, sender.id);
  if (user?.first_seen) return { since: user.first_seen, source: 'first_seen' };
  return null;
}

function durationFa(ms) {
  const mins = Math.max(0, Math.floor(ms / 60e3));
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (days >= 365) return `${faNum(Math.floor(days / 365))} سال و ${faNum(days % 365)} روز`;
  if (days >= 30) return `${faNum(Math.floor(days / 30))} ماه و ${faNum(days % 30)} روز`;
  if (days >= 1) return `${faNum(days)} روز و ${faNum(hours)} ساعت`;
  if (hours >= 1) return `${faNum(hours)} ساعت و ${faNum(m)} دقیقه`;
  return `${faNum(Math.max(1, m))} دقیقه`;
}

module.exports = {
  activeDrop, startDrop, stopDrop, claimDrop,
  activePrediction, createPrediction, placeBet, lockPrediction,
  resolvePrediction, cancelPrediction,
  queueView, setQueueOpen, joinQueue, leaveQueue, queuePosition,
  nextInQueue, removeFromQueue, clearQueue,
  followageOf, durationFa, faNum,
};
