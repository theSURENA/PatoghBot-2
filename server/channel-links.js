const db = require('./db');
const { getSettings } = require('./channels');
const { socialCommandsFor } = require('./social');
const { httpError } = require('./errors');

// Only public profile links. A streaming account's slug need not belong
// to the same person on a donation site.
function publicLink(platform, raw) {
  const value = String(raw ?? '').trim();
  if (!value) return '';
  const domains = platform === 'donofa' ? ['donofa.ir', 'donofa.com'] : ['reymit.ir'];
  const match = /^https:\/\/(?:www\.)?([a-z.]+)\/([\w.-]{1,80})\/?$/i.exec(value);
  if (!match || !domains.includes(match[1].toLowerCase()) || /^\.+$/.test(match[2])) {
    throw httpError(400, 'لینک عمومی صفحهٔ حمایت را با https و بدون پارامتر وارد کنید.');
  }
  return 'https://' + match[1].toLowerCase() + '/' + match[2];
}

function linksFor(id, settings = getSettings(id)) {
  const saved = settings.support_links;
  if (saved) return saved;
  const slug = db.prepare('SELECT slug FROM reymit_keys WHERE channel_id = ?').get(id)?.slug;
  return { donofa: '', reymit: /^[\w-][\w.-]{0,59}$/.test(slug || '') ? 'https://reymit.ir/' + slug : '' };
}
function supportReply(id, settings) {
  const {donofa, reymit} = linksFor(id, settings);
  return [donofa, reymit].filter(Boolean).join(' | ');
}
function networkReply(settings) {
  return socialCommandsFor(settings).flatMap(s => s.accounts.map(a => a.url)).filter(Boolean).join(' | ');
}
const oldSupport = 'اگر از استریم لذت می‌برید، با دستور !دونیت یا لینک زیر باکس می‌تونید از کانال حمایت کنید.';
const oldNetworks = 'برای اطلاع از زمان استریم و هم‌بازی شدن به سرور دیسکورد و کانال تلگرام ما سر بزنید (!دیسکورد / !تلگرام).';
function timerText(id, message, rotation = 0) {
  const template = message === oldSupport ? '{حمایت}' : message === oldNetworks ? '{شبکه‌ها}' : message;
  if (!/{حمایت}|{شبکه‌ها}/.test(template)) return message;
  const settings = getSettings(id);
  const support = supportReply(id, settings);
  const urls = [...new Set(networkReply(settings).split(' | ').filter(Boolean))];
  const networks = urls[rotation % urls.length];
  if ((!support && template.includes('{حمایت}')) || (!networks && template.includes('{شبکه‌ها}'))) return '';
  return template.replaceAll('{حمایت}', support).replaceAll('{شبکه‌ها}', networks).slice(0, 500);
}
module.exports = { publicLink, linksFor, supportReply, networkReply, timerText };
