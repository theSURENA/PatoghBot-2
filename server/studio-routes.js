const db = require('./db');
const { httpError } = require('./errors');
const { planOfChannel } = require('./plans');

module.exports = function registerStudioRoutes(api, {
  str, parseAliases, commandName, COMMAND_NAME, validRole, countOf, auditReq, timerMinimum,
}) {
  const commandView = row => ({ ...row, aliases: parseAliases(row.aliases), enabled: !!row.enabled, live_only: !!row.live_only });
  const timerView = row => ({ ...row, live_only: !!row.live_only, enabled: !!row.enabled });
  const commandFields = 'id, name, response, aliases, enabled, cooldown_sec, user_cooldown_sec, min_messages, required_role, live_only, uses';
  const timerFields = 'id, name, message, interval_sec, enabled, min_messages, last_sent, live_only';

  const commandItem = (id, channelId) => commandView(db.prepare(`SELECT ${commandFields} FROM commands WHERE id = ? AND channel_id = ?`).get(id, channelId));

  api.get('/commands', (req, res) => {
    const query = str(req.query.q, 40).toLocaleLowerCase();
    const rows = db.prepare(`SELECT ${commandFields} FROM commands WHERE channel_id = ? ORDER BY name LIMIT 200`)
      .all(req.channel.id)
      .map(commandView);
    res.json({
      items: query ? rows.filter((row) => `${row.name} ${row.aliases.join(' ')}`.toLocaleLowerCase().includes(query)) : rows,
      limit: planOfChannel(req.channel).commands,
    });
  });

  api.post('/commands', (req, res) => {
    const id = req.channel.id;
    const body = req.body || {};
    const name = commandName(body.name);
    const response = str(body.response, 400);
    if (!COMMAND_NAME.test(name)) throw httpError(400, 'نام دستور فقط حروف، عدد و _ (حداکثر ۳۰ نویسه)');
    if (!response) throw httpError(400, 'پاسخ دستور خالی است');
    if (name === 'امتیاز') throw httpError(409, 'این نام برای دستور داخلی رزرو شده است');
    if (countOf('commands', id) >= planOfChannel(req.channel).commands) throw httpError(409, 'به سقف دستورهای پلن خود رسیده‌اید');

    const aliasInput = body.aliases === undefined ? [] : body.aliases;
    if (!Array.isArray(aliasInput) || aliasInput.length > 10) throw httpError(400, 'حداکثر ۱۰ نام جایگزین برای هر دستور ثبت کنید');
    const aliases = [...new Set(aliasInput.map(commandName).filter(Boolean))];
    if (aliases.some((alias) => !COMMAND_NAME.test(alias) || alias === name)) throw httpError(400, 'نام جایگزین معتبر نیست');
    if (aliases.includes('امتیاز')) throw httpError(409, 'این نام برای دستور داخلی رزرو شده است');
    if (aliases.length !== aliasInput.filter((alias) => str(alias, 30).trim()).length) throw httpError(400, 'نام‌های جایگزین تکراری هستند');
    const existing = db.prepare('SELECT name, aliases FROM commands WHERE channel_id = ?').all(id);
    const usedNames = new Set(existing.flatMap((row) => [row.name, ...parseAliases(row.aliases)]));
    if ([name, ...aliases].some((value) => usedNames.has(value))) throw httpError(409, 'این نام یا نام جایگزین از قبل استفاده شده است');

    const role = str(body.required_role || 'all', 80);
    if (!validRole(role)) throw httpError(400, 'سطح دسترسی دستور معتبر نیست');
    const cooldownValue = Number(body.cooldown_sec);
    const userCooldownValue = Number(body.user_cooldown_sec);
    const cooldown = Number.isFinite(cooldownValue) ? Math.max(0, Math.min(cooldownValue, 3600)) : 10;
    const userCooldown = Number.isFinite(userCooldownValue) ? Math.max(0, Math.min(userCooldownValue, 3600)) : 0;
    if (!Number.isInteger(cooldown) || !Number.isInteger(userCooldown)) throw httpError(400, 'کول‌داون باید عدد صحیح باشد');
    const minMessages = Math.max(0, Math.min(1000, Math.floor(Number(body.min_messages) || 0)));
    const created = db.prepare(`INSERT INTO commands (channel_id, name, response, aliases, cooldown_sec, user_cooldown_sec, min_messages, required_role, live_only, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      id, name, response, JSON.stringify(aliases), cooldown, userCooldown, minMessages, role, body.live_only === true ? 1 : 0, Date.now(),
    );
    auditReq(req, 'command_create', `ساخت دستور سفارشی !${name}`);
    res.json({ ok: true, item: commandItem(created.lastInsertRowid, req.channel.id) });
  });

  api.patch('/commands/:id', (req, res) => {
    const id = Number(req.params.id) || 0;
    const channelId = req.channel.id;
    const current = db.prepare('SELECT * FROM commands WHERE id = ? AND channel_id = ?').get(id, channelId);
    if (!current) throw httpError(404, 'دستور پیدا نشد');
    const body = req.body || {};
    if (Object.keys(body).length === 1 && typeof body.enabled === 'boolean') {
      db.prepare('UPDATE commands SET enabled = ? WHERE id = ? AND channel_id = ?').run(body.enabled ? 1 : 0, id, channelId);
      auditReq(req, 'command_toggle', `دستور !${current.name}: ${body.enabled ? 'روشن' : 'خاموش'}`);
      return res.json({ ok: true, item: commandItem(id, channelId) });
    }

    const name = commandName(body.name ?? current.name);
    const response = str(body.response ?? current.response, 400);
    const aliasInput = body.aliases === undefined ? parseAliases(current.aliases) : body.aliases;
    if (!COMMAND_NAME.test(name) || !response) throw httpError(400, 'نام یا پاسخ دستور معتبر نیست');
    if (name === 'امتیاز') throw httpError(409, 'این نام برای دستور داخلی رزرو شده است');
    if (!Array.isArray(aliasInput) || aliasInput.length > 10) throw httpError(400, 'حداکثر ۱۰ نام جایگزین برای هر دستور ثبت کنید');
    const aliases = [...new Set(aliasInput.map(commandName).filter(Boolean))];
    if (aliases.length !== aliasInput.filter((alias) => str(alias, 30).trim()).length || aliases.some((alias) => !COMMAND_NAME.test(alias) || alias === name)) {
      throw httpError(400, 'نام جایگزین معتبر نیست یا تکراری است');
    }
    if (aliases.includes('امتیاز')) throw httpError(409, 'این نام برای دستور داخلی رزرو شده است');
    const existing = db.prepare('SELECT name, aliases FROM commands WHERE channel_id = ? AND id != ?').all(channelId, id);
    const usedNames = new Set(existing.flatMap((row) => [row.name, ...parseAliases(row.aliases)]));
    if ([name, ...aliases].some((value) => usedNames.has(value))) throw httpError(409, 'این نام یا نام جایگزین از قبل استفاده شده است');

    const role = str(body.required_role ?? current.required_role, 80);
    const cooldown = Number(body.cooldown_sec ?? current.cooldown_sec);
    const userCooldown = Number(body.user_cooldown_sec ?? current.user_cooldown_sec);
    const enabled = body.enabled === undefined ? !!current.enabled : body.enabled;
    const liveOnly = body.live_only === undefined ? !!current.live_only : body.live_only;
    if (!validRole(role)) throw httpError(400, 'سطح دسترسی دستور معتبر نیست');
    if (![cooldown, userCooldown].every((value) => Number.isInteger(value) && value >= 0 && value <= 3600)) throw httpError(400, 'کول‌داون باید عدد صحیح بین صفر و ۳۶۰۰ باشد');
    if (typeof enabled !== 'boolean' || typeof liveOnly !== 'boolean') throw httpError(400, 'وضعیت روشن/خاموش دستور معتبر نیست');

    const minMessages = Math.max(0, Math.min(1000, Math.floor(Number(body.min_messages ?? current.min_messages) || 0)));
    db.prepare(`UPDATE commands SET name = ?, response = ?, aliases = ?, enabled = ?, cooldown_sec = ?, user_cooldown_sec = ?, min_messages = ?, required_role = ?, live_only = ?
      WHERE id = ? AND channel_id = ?`).run(
      name, response, JSON.stringify(aliases), enabled ? 1 : 0, cooldown, userCooldown, minMessages, role, liveOnly ? 1 : 0, id, channelId,
    );
    auditReq(req, 'command_edit', `ویرایش دستور سفارشی !${name}`);
    res.json({ ok: true, item: commandItem(id, req.channel.id) });
  });

  api.delete('/commands/:id', (req, res) => {
    const row = db.prepare('SELECT name FROM commands WHERE id = ? AND channel_id = ?').get(Number(req.params.id) || 0, req.channel.id);
    db.prepare('DELETE FROM commands WHERE id = ? AND channel_id = ?').run(Number(req.params.id) || 0, req.channel.id);
    if (row) auditReq(req, 'command_delete', `حذف دستور سفارشی !${row.name}`);
    res.json({ ok: true });
  });

  const timerItem = (id, channelId) => timerView(db.prepare(`SELECT ${timerFields} FROM timers WHERE id = ? AND channel_id = ?`).get(id, channelId));

  api.get('/timers', (req, res) => {
    res.json({
      items: db.prepare(`SELECT ${timerFields} FROM timers WHERE channel_id = ? ORDER BY id`).all(req.channel.id).map(timerView),
      limit: planOfChannel(req.channel).timers,
    });
  });

  function validateTimerInput(body) {
    if (body.live_only !== undefined && typeof body.live_only !== 'boolean') throw httpError(400, 'وضعیت زمان پخش معتبر نیست');
    if (body.enabled !== undefined && typeof body.enabled !== 'boolean') throw httpError(400, 'وضعیت روشن/خاموش تایمر معتبر نیست');
    if (String(body.name ?? '').trim().length > 80 || String(body.message ?? '').trim().length > 500) {
      throw httpError(400, 'نام تایمر حداکثر ۸۰ و متن آن حداکثر ۵۰۰ نویسه است');
    }
  }

  api.post('/timers', (req, res) => {
    const id = req.channel.id;
    validateTimerInput(req.body);
    const name = str(req.body.name, 80);
    const message = str(req.body.message, 500);
    const interval = Number(req.body.interval_sec ?? 900);
    if (!Number.isInteger(interval) || interval < 60 || interval > 86400 || interval % 60 !== 0)
      throw httpError(400, 'فاصلهٔ تایمر باید بین ۱ تا ۱۴۴۰ دقیقه باشد');
    if (!name || !message) throw httpError(400, 'نام و متن تایمر لازم است');
    if (countOf('timers', id) >= planOfChannel(req.channel).timers) throw httpError(409, 'به سقف تایمرهای پلن خود رسیده‌اید');
    const created = db.prepare('INSERT INTO timers (channel_id, name, message, interval_sec, min_messages, enabled, live_only) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, name, message, interval, timerMinimum(req.body.min_messages ?? 0), req.body.enabled === false ? 0 : 1, req.body.live_only === false ? 0 : 1);
    auditReq(req, 'timer_create', `ساخت تایمر «${name}»`);
    res.json({ ok: true, item: timerItem(created.lastInsertRowid, req.channel.id) });
  });

  api.patch('/timers/:id', (req, res) => {
    const id = Number(req.params.id) || 0;
    const channelId = req.channel.id;
    const current = db.prepare('SELECT * FROM timers WHERE id = ? AND channel_id = ?').get(id, channelId);
    if (!current) throw httpError(404, 'تایمر پیدا نشد');
    const body = req.body || {};
    validateTimerInput(body);
    const name = body.name === undefined ? current.name : str(body.name, 80);
    const message = body.message === undefined ? current.message : str(body.message, 500);
    const intervalValue = body.interval_sec === undefined ? current.interval_sec : Number(body.interval_sec);
    const enabled = body.enabled === undefined ? !!current.enabled : body.enabled;
    if (!name || !message || !Number.isInteger(intervalValue) || intervalValue < 60 || intervalValue > 86400 || intervalValue % 60 !== 0) {
      throw httpError(400, 'نام، متن یا فاصله‌ی تایمر معتبر نیست');
    }
    db.prepare('UPDATE timers SET name = ?, message = ?, interval_sec = ?, enabled = ?, live_only = ?, min_messages = ? WHERE id = ? AND channel_id = ?')
      .run(name, message, intervalValue, enabled ? 1 : 0, (body.live_only ?? current.live_only) ? 1 : 0, timerMinimum(body.min_messages ?? current.min_messages), id, channelId);
    auditReq(req, 'timer_edit', `ویرایش تایمر «${name}» (${enabled ? 'روشن' : 'خاموش'})`);
    res.json({ ok: true, item: timerItem(id, req.channel.id) });
  });

  api.delete('/timers/:id', (req, res) => {
    const row = db.prepare('SELECT name FROM timers WHERE id = ? AND channel_id = ?').get(Number(req.params.id) || 0, req.channel.id);
    db.prepare('DELETE FROM timers WHERE id = ? AND channel_id = ?').run(Number(req.params.id) || 0, req.channel.id);
    if (row) auditReq(req, 'timer_delete', `حذف تایمر «${row.name}»`);
    res.json({ ok: true });
  });
};
