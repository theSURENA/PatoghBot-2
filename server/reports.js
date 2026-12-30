const db = require('./db');
const knownBots = require('./known-bots');
const { DAY, dayStart } = require('./channels');
const donofa = require('./donofa');

// Batch 19: every donation aggregate runs over collapsed rows so an
// exact-signature duplicate pair can never double-count in reports.
function donationRows(channelId, from, to) {
  return donofa.collapseDonations(db.prepare(`SELECT donor, amount, message, created_at, time_known, source
    FROM donations WHERE channel_id = ? AND created_at >= ? AND created_at < ?`)
    .all(channelId, from, to));
}
function aggregateDonors(rows) {
  const by = new Map();
  for (const r of rows) {
    const k = donofa.donorKey(r.donor);
    const cur = by.get(k) || { donor: r.donor, total: 0, count: 0, last_at: 0 };
    cur.total += Number(r.amount) || 0; cur.count += 1;
    cur.last_at = Math.max(cur.last_at, r.created_at || 0);
    by.set(k, cur);
  }
  return [...by.values()].sort((a, b) => b.total - a.total || b.count - a.count);
}

const q = (sql) => db.prepare(sql);

function isBotMsg(row) {
  return knownBots.isKnownBotUsername(row.username) || String(row.badges || '').includes('"type":"bot"');
}

function topChattersBetween(channelId, start, end, limit = 5) {
  const rows = db.prepare(`SELECT username, badges, COUNT(*) AS messages
    FROM chat_messages
    WHERE channel_id = ? AND created_at >= ? AND created_at < ? AND deleted = 0
    GROUP BY LOWER(username)
    ORDER BY messages DESC
    LIMIT 20`).all(channelId, start, end);
  return rows.filter((r) => !isBotMsg(r)).slice(0, limit).map((r) => ({ username: r.username, messages: r.messages }));
}

function oneSession(s, now) {
  const end = s.ended_at || now;
  const start = s.started_at;
  const range = [s.channel_id, start, end];
  const chat = q('SELECT COUNT(*) AS n, COUNT(DISTINCT sender_id) AS c FROM chat_messages WHERE channel_id = ? AND created_at >= ? AND created_at < ?').get(...range);
  const ev = q("SELECT type, COUNT(*) AS n FROM events WHERE channel_id = ? AND created_at >= ? AND created_at < ? GROUP BY type").all(...range);
  const donRows = donationRows(s.channel_id, start, end);
  const dons = { n: donRows.length, s: donRows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0) };
  const topDonor = aggregateDonors(donRows)[0] || null;
  const avg = q('SELECT AVG(viewers) AS a FROM viewer_samples WHERE channel_id = ? AND at >= ? AND at < ?').get(...range).a;
  const events = Object.fromEntries(ev.map((r) => [r.type, r.n]));
  return {
    id: s.id,
    started_at: start,
    ended_at: s.ended_at || null,
    live: !s.ended_at,
    duration_sec: Math.max(0, Math.round((end - start) / 1000)),
    peak_viewers: s.peak_viewers || 0,
    avg_viewers: avg ? Math.round(avg) : 0,
    chat: chat.n,
    chatters: chat.c,
    follows: events.follow || 0,
    subs: events.sub || 0,
    gifted_subs: events.gift || events.gifted_subs || 0,
    raids: events.raid || 0,
    donations: dons.n,
    donations_total: dons.s,
    top_chatters: topChattersBetween(s.channel_id, start, end, 5),
    top_donor: topDonor ? { donor: topDonor.donor, amount: topDonor.total } : null,
  };
}

function reportsOf(channelId, limit = 10) {
  const now = Date.now();
  const rows = db.prepare('SELECT * FROM stream_sessions WHERE channel_id = ? ORDER BY started_at DESC LIMIT ?').all(channelId, limit);
  return rows.map((s) => oneSession(s, now));
}

// Last 7 Tehran days: for each day, minutes live, chat messages, donations.
function weekStrip(channelId) {
  const now = Date.now();
  const today = dayStart(now);
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const start = today - i * DAY;
    const end = start + DAY;
    const sessions = db.prepare('SELECT started_at, ended_at FROM stream_sessions WHERE channel_id = ? AND started_at < ? AND (ended_at IS NULL OR ended_at > ?)').all(channelId, end, start);
    const minutes = Math.round(sessions.reduce((sum, s) => {
      const a = Math.max(s.started_at, start);
      const b = Math.min(s.ended_at || now, end);
      return sum + Math.max(0, b - a);
    }, 0) / 60000);
    const chat = db.prepare('SELECT COUNT(*) AS n FROM chat_messages WHERE channel_id = ? AND created_at >= ? AND created_at < ?').get(channelId, start, end).n;
    const donRows = donationRows(channelId, start, end);
    const dons = { n: donRows.length, s: donRows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0) };
    out.push({
      day: new Date(start).toISOString().slice(0, 10),
      minutes,
      chat,
      donations: dons.n,
      donations_total: dons.s,
    });
  }
  return out;
}

function highlightsOf(channelId) {
  const now = Date.now();
  const weekAgo = dayStart(now) - 6 * DAY;
  const bestChatters = topChattersBetween(channelId, weekAgo, now + 1000, 5);
  const peakSession = db.prepare('SELECT id, started_at, ended_at, peak_viewers FROM stream_sessions WHERE channel_id = ? AND started_at >= ? ORDER BY peak_viewers DESC LIMIT 1')
    .get(channelId, weekAgo) || null;
  const topDonors = aggregateDonors(donationRows(channelId, weekAgo, Number.MAX_SAFE_INTEGER))
    .slice(0, 5).map((d) => ({ donor: d.donor, total: d.total, count: d.count }));
  return { best_chatters: bestChatters, peak_session: peakSession, top_donors: topDonors };
}

// ---- Batch 10: top donators (3/5/10 × all/month/week) + report search ----

// Tehran period starts. Tehran is fixed +03:30 (no DST), matching dayStart.
// Batch 13: «این ماه» means the JALALI month (آذر، دی…) — what Persian
// users mean — not the Gregorian month. Week starts Saturday (Persian
// week). Jalali day-of-month comes from Intl's Persian calendar; the
// month start is that many Tehran days back, exact at boundaries.
const jalaliFmt = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: 'Asia/Tehran', day: 'numeric', month: 'long', year: 'numeric',
});
function jalaliParts(now = Date.now()) {
  const parts = Object.fromEntries(
    jalaliFmt.formatToParts(new Date(now)).map((p) => [p.type, p.value]),
  );
  const faDigits = (s) => Number(String(s).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
  return { day: faDigits(parts.day), monthName: parts.month, year: faDigits(parts.year) };
}
function periodStart(period, now = Date.now()) {
  if (period === 'today') return dayStart(now);
  if (period === 'week') {
    const tehran = new Date(now + 3.5 * 3600e3);
    const sinceSaturday = (tehran.getUTCDay() + 1) % 7; // Sat=0 … Fri=6
    return dayStart(now) - sinceSaturday * DAY;
  }
  if (period === 'month') {
    return dayStart(now) - (jalaliParts(now).day - 1) * DAY;
  }
  return 0; // all
}
function periodLabel(period, now = Date.now()) {
  if (period === 'month') return `این ماه شمسی (${jalaliParts(now).monthName})`;
  if (period === 'today') return 'امروز';
  if (period === 'week') return 'این هفته (از شنبه)';
  return 'همه';
}

function rankings(channelId, days, now = Date.now()) {
  if (![1, 3, 7].includes(days)) throw require('./errors').httpError(400, 'بازهٔ گزارش معتبر نیست');
  const from = dayStart(now) - (days - 1) * DAY;
  const donors = aggregateDonors(donationRows(channelId, from, now + 1)
    .filter(row => row.time_known !== 0 && row.donor && row.donor.trim() !== 'ناشناس'));
  return {
    days, from, through: now, timeZone: 'Asia/Tehran',
    topDonors: donors.slice(0, 5).map(({ donor, total, count }) => ({ name: donor, total, count })),
    topChatters: topChattersBetween(channelId, from, now + 1)
      .map(({ username, messages }) => ({ username, messagesCount: messages })),
  };
}

function topDonators(channelId, { limit = 5, period = 'all' } = {}) {
  const lim = [3, 5, 10].includes(Number(limit)) ? Number(limit) : 5;
  const per = ['all', 'month', 'week', 'today'].includes(period) ? period : 'all';
  const from = periodStart(per);
  const items = aggregateDonors(donationRows(channelId, from, Number.MAX_SAFE_INTEGER))
    .slice(0, lim)
    .map((d) => ({ donor: d.donor, total: d.total, count: d.count, last_at: d.last_at }));
  return { items, limit: lim, period: per, from: from || null, period_label: periodLabel(per) };
}

const SEARCH_TYPES = ['donations', 'events', 'chat', 'sessions'];

// Custom report search over real stored rows only. type picks the source
// table; from/to are epoch ms bounds; q matches the username/donor (and the
// message text for chat/donations). Rows carry a `detail` object for the
// dashboard drill-down; nothing is fabricated when a table is empty.
function searchReports(channelId, { type = 'donations', from = 0, to = 0, q: query = '', limit = 100 } = {}) {
  const t = SEARCH_TYPES.includes(type) ? type : 'donations';
  const lim = Math.min(500, Math.max(1, Number(limit) || 100));
  const fromMs = Number(from) > 0 ? Number(from) : 0;
  const toMs = Number(to) > 0 ? Number(to) : Number.MAX_SAFE_INTEGER;
  const needle = String(query || '').trim().slice(0, 80);
  const like = `%${needle.replace(/[%_\\]/g, '\\$&')}%`;
  let rows = [];
  if (t === 'donations') {
    rows = db.prepare(`SELECT id, donor, amount, message, created_at, currency, original_amount, rate_toman, rate_at, rate_source FROM donations
      WHERE channel_id = ? AND created_at >= ? AND created_at <= ?
      AND (? = '' OR donor LIKE ? ESCAPE '\\' OR COALESCE(message, '') LIKE ? ESCAPE '\\')
      ORDER BY created_at DESC LIMIT ?`).all(channelId, fromMs, toMs, needle, like, like, lim)
      .map((r) => ({
        id: r.id, at: r.created_at, username: r.donor, amount: r.amount,
        summary: `${r.donor} — ${r.currency ? `${r.original_amount} ${r.currency} · حدود ` : ''}${r.amount} تومان`,
        detail: { donor: r.donor, amount: r.amount, message: r.message || '',
          ...(r.currency ? { currency: r.currency, original_amount: r.original_amount,
            rate_toman: r.rate_toman, rate_at: r.rate_at, rate_source: r.rate_source } : {}) },
      }));
  } else if (t === 'events') {
    rows = db.prepare(`SELECT id, type, username, amount, created_at FROM events
      WHERE channel_id = ? AND created_at >= ? AND created_at <= ?
      AND (? = '' OR COALESCE(username, '') LIKE ? ESCAPE '\\' OR type LIKE ? ESCAPE '\\')
      ORDER BY created_at DESC LIMIT ?`).all(channelId, fromMs, toMs, needle, like, like, lim)
      .map((r) => ({
        id: r.id, at: r.created_at, username: r.username || '', amount: r.amount || 0,
        summary: `${r.type}${r.username ? ` — ${r.username}` : ''}`,
        detail: { type: r.type, username: r.username || '', amount: r.amount || 0 },
      }));
  } else if (t === 'chat') {
    rows = db.prepare(`SELECT id, username, content, created_at FROM chat_messages
      WHERE channel_id = ? AND created_at >= ? AND created_at <= ? AND deleted = 0
      AND (? = '' OR username LIKE ? ESCAPE '\\' OR content LIKE ? ESCAPE '\\')
      ORDER BY created_at DESC LIMIT ?`).all(channelId, fromMs, toMs, needle, like, like, lim)
      .map((r) => ({
        id: r.id, at: r.created_at, username: r.username, amount: 0,
        summary: `${r.username}: ${String(r.content).slice(0, 120)}`,
        detail: { username: r.username, content: r.content },
      }));
  } else {
    rows = db.prepare(`SELECT * FROM stream_sessions
      WHERE channel_id = ? AND started_at >= ? AND started_at <= ?
      ORDER BY started_at DESC LIMIT ?`).all(channelId, fromMs, toMs, lim)
      .map((s) => oneSession(s, Date.now()))
      .filter((s) => !needle
        || (s.top_donor && s.top_donor.donor.toLowerCase().includes(needle.toLowerCase()))
        || s.top_chatters.some((c) => c.username.toLowerCase().includes(needle.toLowerCase())))
      .map((s) => ({
        id: s.id, at: s.started_at, username: s.top_donor?.donor || '', amount: s.donations_total,
        summary: `استریم ${Math.round(s.duration_sec / 60)} دقیقه — اوج ${s.peak_viewers} بیننده، ${s.chat} پیام، ${s.donations} دونیت`,
        detail: s,
      }));
  }
  return { type: t, items: rows, count: rows.length };
}

const csvCell = (v) => {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// CSV of a search result (UTF-8 BOM so Excel reads the Persian headers).
function searchCsv(result) {
  const head = ['زمان', 'کاربر', 'مبلغ (تومان)', 'خلاصه'];
  const lines = [head.join(',')];
  for (const r of result.items) {
    lines.push([
      new Date(r.at).toISOString(),
      csvCell(r.username),
      r.amount || 0,
      csvCell(r.summary),
    ].join(','));
  }
  return `﻿${lines.join('\r\n')}\r\n`;
}


// ---- Dashboard stats for the Studio SPA (real rows only) ----
// «حمایت‌های ماه» buckets are weeks OF THE CURRENT JALALI MONTH
// (days 1-7, 8-14, 15-21, 22-end), computed from collapsed donation
// rows — never the demo numbers the SPA shipped with.
const weekdayFmt = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', weekday: 'long' });
const jalaliDateFmt = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit',
});
function rangeStats(channelId, from, to) {
  const chat = q(`SELECT COUNT(*) AS messages,
      SUM(CASE WHEN is_command = 1 THEN 1 ELSE 0 END) AS commands,
      COUNT(DISTINCT sender_id) AS chatters
    FROM chat_messages WHERE channel_id = ? AND created_at >= ? AND created_at < ? AND deleted = 0`)
    .get(channelId, from, to);
  const donRows = donationRows(channelId, from, to);
  return {
    messages: chat.messages || 0,
    commandsRun: chat.commands || 0,
    activeChatters: chat.chatters || 0,
    donationsTotal: donRows.reduce((s, r) => s + (Number(r.amount) || 0), 0),
    donationsCount: donRows.length,
  };
}
function deltaFa(today, yesterday, unit = 'نسبت به دیروز') {
  if (!yesterday) return today ? `امروز ${today} — دیروز داده‌ای نبود` : 'بدون تغییر نسبت به دیروز';
  const pct = Math.round(((today - yesterday) / yesterday) * 100);
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toLocaleString('fa-IR')}٪ ${unit}`;
}
function dashboardStats(channelId, { followers = null, now = Date.now() } = {}) {
  const todayStart = dayStart(now);
  const today = rangeStats(channelId, todayStart, now + 1000);
  const yesterday = rangeStats(channelId, todayStart - DAY, todayStart);
  const week = rangeStats(channelId, periodStart('week', now), now + 1000);
  const monthStart = periodStart('month', now);
  const month = rangeStats(channelId, monthStart, now + 1000);
  const followsToday = q("SELECT COUNT(*) AS n FROM events WHERE channel_id = ? AND type = 'follow' AND created_at >= ?")
    .get(channelId, todayStart).n;
  const watch = q('SELECT COALESCE(SUM(watch_minutes), 0) AS n FROM users WHERE channel_id = ?').get(channelId).n;
  const dailySeries = [];
  for (let i = 6; i >= 0; i--) {
    const start = todayStart - i * DAY;
    const s = rangeStats(channelId, start, start + DAY);
    const follows = q("SELECT COUNT(*) AS n FROM events WHERE channel_id = ? AND type = 'follow' AND created_at >= ? AND created_at < ?")
      .get(channelId, start, start + DAY).n;
    dailySeries.push({
      label: weekdayFmt.format(new Date(start + 12 * 3600e3)),
      jalaliDate: jalaliDateFmt.format(new Date(start + 12 * 3600e3)),
      messages: s.messages, commands: s.commandsRun,
      newFollowers: follows, donationsTotal: s.donationsTotal,
    });
  }
  const jp = jalaliParts(now);
  const weekLabels = ['هفته اول', 'هفته دوم', 'هفته سوم', 'هفته چهارم'];
  const monthlyDonations = weekLabels.map((label, i) => {
    const from = monthStart + i * 7 * DAY;
    const to = i === 3 ? now + 1000 : from + 7 * DAY;
    const rows = from <= now ? donationRows(channelId, from, Math.min(to, now + 1000)) : [];
    return { label: `${label} ${jp.monthName}`, amount: rows.reduce((s, r) => s + (Number(r.amount) || 0), 0) };
  });
  return {
    today: {
      ...today,
      messagesDelta: deltaFa(today.messages, yesterday.messages),
      commandsDelta: deltaFa(today.commandsRun, yesterday.commandsRun),
      donationsDelta: deltaFa(today.donationsTotal, yesterday.donationsTotal),
      followers: followers == null ? 0 : followers,
      followersKnown: followers != null,
      followersDelta: followsToday ? `+${followsToday.toLocaleString('fa-IR')} نفر امروز` : 'امروز فالو جدیدی ثبت نشده',
      watchHours: Math.round(watch / 60),
      watchDelta: 'مجموع واچ‌تایم ثبت‌شده',
    },
    week, month, dailySeries, monthlyDonations,
    currentWeekIndex: Math.min(3, Math.floor((jp.day - 1) / 7)),
    monthLabel: jp.monthName,
  };
}

module.exports = { rankings, dashboardStats, rangeStats, reportsOf, weekStrip, highlightsOf, topDonators, searchReports, searchCsv, periodStart, periodLabel, jalaliParts };
