const crypto = require('crypto');
const db = require('./db');
const realtime = require('./realtime');
const { httpError } = require('./errors');

function activeRaffle(channelId) {
  const row = db.prepare("SELECT * FROM raffles WHERE channel_id = ? AND status = 'open' ORDER BY id DESC LIMIT 1").get(channelId);
  if (!row) return null;
  const entries = db.prepare('SELECT kick_user_id, username, created_at FROM raffle_entries WHERE raffle_id = ? ORDER BY created_at ASC').all(row.id);
  return { ...row, ...JSON.parse(row.rules || "{}"), entries_count: entries.length, entries };
}

function listRaffles(channelId, limit = 10) {
  const rows = db.prepare('SELECT * FROM raffles WHERE channel_id = ? ORDER BY id DESC LIMIT ?').all(channelId, limit);
  return rows.map((r) => ({
    ...r, ...JSON.parse(r.rules || '{}'), winners: JSON.parse(r.winners || '[]'),
    entries_count: db.prepare('SELECT COUNT(*) AS n FROM raffle_entries WHERE raffle_id = ?').get(r.id).n,
  }));
}

function createRaffle(channelId, { title, keyword, winnerCount = 1, weightingMode = 'equal', excludePreviousWinners = false } = {}) {
  if (!Number.isInteger(winnerCount) || winnerCount < 1 || winnerCount > 10 || !['equal','points','sub-2x'].includes(weightingMode))
    throw httpError(400, 'قوانین قرعه‌کشی نامعتبر است.');
  const rules = JSON.stringify({winnerCount, weightingMode, excludePreviousWinners: !!excludePreviousWinners});
  const cleanTitle = String(title || '').trim().slice(0, 100);
  if (!cleanTitle) throw httpError(400, 'عنوان قرعه‌کشی لازم است');
  const cleanKeyword = String(keyword || 'شرکت').trim().replace(/^[!؟?]/, '').slice(0, 30) || 'شرکت';
  const now = Date.now();
  const id = db.transaction(() => {
    db.prepare("UPDATE raffles SET status = 'closed', ended_at = ? WHERE channel_id = ? AND status = 'open'").run(now, channelId);
    const r = db.prepare('INSERT INTO raffles (channel_id, title, keyword, status, created_at, rules) VALUES (?, ?, ?, ?, ?, ?)')
      .run(channelId, cleanTitle, cleanKeyword, 'open', now, rules);
    return Number(r.lastInsertRowid);
  })();
  const active = activeRaffle(channelId);
  realtime.publish(channelId, 'raffle', active);
  return active || { id };
}

function enterRaffle(channelId, userId, username) {
  const r = db.prepare("SELECT * FROM raffles WHERE channel_id = ? AND status = 'open' ORDER BY id DESC LIMIT 1").get(channelId);
  if (!r) return { ok: false, message: 'در حال حاضر قرعه‌کشی فعالی باز نیست.' };
  const uid = Number(userId);
  if (!Number.isSafeInteger(uid) || uid <= 0) return { ok: false, message: 'شناسه کاربری معتبر نیست.' };
  const res = db.prepare('INSERT OR IGNORE INTO raffle_entries (raffle_id, kick_user_id, username, created_at) VALUES (?, ?, ?, ?)')
    .run(r.id, uid, String(username || ''), Date.now());
  const count = db.prepare('SELECT COUNT(*) AS n FROM raffle_entries WHERE raffle_id = ?').get(r.id).n;
  if (!res.changes) {
    return { ok: true, duplicate: true, message: `@${username} شما قبلاً در قرعه‌کشی «${r.title}» ثبت شده‌اید (${count} شرکت‌کننده).` };
  }
  realtime.publish(channelId, 'raffle', activeRaffle(channelId));
  return { ok: true, duplicate: false, count, title: r.title, message: `@${username} در قرعه‌کشی «${r.title}» ثبت شد! (مجموع: ${count})` };
}

function drawRaffle(channelId, raffleId) {
  const r = db.prepare('SELECT * FROM raffles WHERE id = ? AND channel_id = ?').get(Number(raffleId) || 0, channelId);
  if (!r) throw httpError(404, 'قرعه‌کشی پیدا نشد');
  const entries = db.prepare('SELECT kick_user_id, username FROM raffle_entries WHERE raffle_id = ? ORDER BY created_at ASC').all(r.id);
  if (!entries.length) throw httpError(409, 'هنوز کسی در قرعه‌کشی شرکت نکرده است');
  if (r.status !== 'open') throw httpError(409, 'این دور به پایان رسیده است.');
  const rules = JSON.parse(r.rules || '{}');
  const excluded = new Set();
  if (rules.excludePreviousWinners) {
    for (const old of db.prepare("SELECT winner_id,winners FROM raffles WHERE channel_id=? AND winner_id IS NOT NULL").all(channelId)) {
      excluded.add(old.winner_id);
      for (const winner of JSON.parse(old.winners || '[]')) excluded.add(winner.kick_user_id);
    }
  }
  const points = db.prepare('SELECT points FROM users WHERE channel_id=? AND kick_user_id=?');
  const badges = db.prepare('SELECT badges FROM chat_messages WHERE channel_id=? AND sender_id=? ORDER BY created_at DESC LIMIT 1');
  const pool = entries.filter(e => !excluded.has(e.kick_user_id)).map(entry => {
    let weight = 1;
    if (rules.weightingMode === 'points') weight = Math.max(1, Math.round((points.get(channelId,entry.kick_user_id)?.points || 0)/3000));
    if (rules.weightingMode === 'sub-2x' && /"(subscriber|moderator)"/i.test(badges.get(channelId, entry.kick_user_id)?.badges || '')) weight = 2;
    return {entry, weight};
  });
  if (!pool.length) throw httpError(409, 'همهٔ شرکت‌کنندگان قبلاً برنده شده‌اند.');
  const winners = [];
  while (pool.length && winners.length < (rules.winnerCount || 1)) {
    let roll = crypto.randomInt(pool.reduce((n,e) => n + e.weight, 0));
    const idx = pool.findIndex(e => (roll -= e.weight) < 0);
    winners.push(pool.splice(idx, 1)[0].entry);
  }
  const pick = winners[0];
  const now = Date.now();
  db.prepare("UPDATE raffles SET status = 'drawn', winner_id = ?, winner_username = ?, ended_at = ?, winners=? WHERE id = ?")
    .run(pick.kick_user_id, pick.username, now, JSON.stringify(winners), r.id);
  realtime.publish(channelId, 'raffle', null);
  return { ...r, winners, status: 'drawn', winner_id: pick.kick_user_id, winner_username: pick.username, ended_at: now, entries_count: entries.length };
}

function closeRaffle(channelId, raffleId) {
  const r = db.prepare('SELECT * FROM raffles WHERE id = ? AND channel_id = ?').get(Number(raffleId) || 0, channelId);
  if (!r) throw httpError(404, 'قرعه‌کشی پیدا نشد');
  db.prepare("UPDATE raffles SET status = 'closed', ended_at = ? WHERE id = ?").run(Date.now(), r.id);
  realtime.publish(channelId, 'raffle', null);
  return { ok: true };
}

function parseOptions(raw) {
  try {
    const arr = JSON.parse(raw || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}

function hydratePoll(row) {
  if (!row) return null;
  const options = parseOptions(row.options);
  const votes = db.prepare('SELECT option_index, COUNT(*) AS n FROM poll_votes WHERE poll_id = ? GROUP BY option_index').all(row.id);
  const counts = new Map(votes.map((v) => [Number(v.option_index), Number(v.n)]));
  const total = votes.reduce((s, v) => s + Number(v.n), 0);
  return {
    id: row.id,
    channel_id: row.channel_id,
    question: row.question,
    status: row.status,
    created_at: row.created_at,
    ended_at: row.ended_at,
    total_votes: total,
    options: options.map((label, idx) => {
      const count = counts.get(idx) || 0;
      return { index: idx + 1, label, votes: count, percent: total > 0 ? Math.round((count / total) * 100) : 0 };
    }),
  };
}

function activePoll(channelId) {
  const row = db.prepare("SELECT * FROM polls WHERE channel_id = ? AND status = 'open' ORDER BY id DESC LIMIT 1").get(channelId);
  return hydratePoll(row);
}

function listPolls(channelId, limit = 10) {
  const rows = db.prepare('SELECT * FROM polls WHERE channel_id = ? ORDER BY id DESC LIMIT ?').all(channelId, limit);
  return rows.map(hydratePoll);
}

function createPoll(channelId, { question, options } = {}) {
  const cleanQ = String(question || '').trim().slice(0, 160);
  if (!cleanQ) throw httpError(400, 'پرسش نظرسنجی لازم است');
  const cleanOpts = (Array.isArray(options) ? options : [])
    .map((o) => String(o || '').trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 6);
  if (cleanOpts.length < 2) throw httpError(400, 'حداقل ۲ گزینه برای نظرسنجی وارد کنید');
  const now = Date.now();
  const id = db.transaction(() => {
    db.prepare("UPDATE polls SET status = 'closed', ended_at = ? WHERE channel_id = ? AND status = 'open'").run(now, channelId);
    const r = db.prepare('INSERT INTO polls (channel_id, question, options, status, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(channelId, cleanQ, JSON.stringify(cleanOpts), 'open', now);
    return Number(r.lastInsertRowid);
  })();
  const poll = hydratePoll(db.prepare('SELECT * FROM polls WHERE id = ?').get(id));
  realtime.publish(channelId, 'poll', poll);
  return poll;
}

function votePoll(channelId, userId, username, choiceNumber) {
  const row = db.prepare("SELECT * FROM polls WHERE channel_id = ? AND status = 'open' ORDER BY id DESC LIMIT 1").get(channelId);
  if (!row) return { ok: false, message: 'نظرسنجی فعالی در حال حاضر باز نیست.' };
  const options = parseOptions(row.options);
  const idx = Number(choiceNumber) - 1;
  if (!Number.isInteger(idx) || idx < 0 || idx >= options.length) {
    return { ok: false, message: `شماره گزینه باید بین ۱ تا ${options.length} باشد.` };
  }
  const uid = Number(userId);
  if (!Number.isSafeInteger(uid) || uid <= 0) return { ok: false, message: 'شناسه کاربری معتبر نیست.' };
  db.prepare(`INSERT INTO poll_votes (poll_id, kick_user_id, username, option_index, created_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(poll_id, kick_user_id) DO UPDATE SET option_index = excluded.option_index, created_at = excluded.created_at`)
    .run(row.id, uid, String(username || ''), idx, Date.now());
  const poll = hydratePoll(row);
  realtime.publish(channelId, 'poll', poll);
  return { ok: true, poll, message: `@${username} رأی شما برای گزینه ${idx + 1} («${options[idx]}») ثبت شد.` };
}

function closePoll(channelId, pollId) {
  const row = db.prepare('SELECT * FROM polls WHERE id = ? AND channel_id = ?').get(Number(pollId) || 0, channelId);
  if (!row) throw httpError(404, 'نظرسنجی پیدا نشد');
  db.prepare("UPDATE polls SET status = 'closed', ended_at = ? WHERE id = ?").run(Date.now(), row.id);
  const closed = hydratePoll(db.prepare('SELECT * FROM polls WHERE id = ?').get(row.id));
  realtime.publish(channelId, 'poll', null);
  return closed;
}

module.exports = {
  activeRaffle, listRaffles, createRaffle, enterRaffle, drawRaffle, closeRaffle,
  activePoll, listPolls, createPoll, votePoll, closePoll,
};
