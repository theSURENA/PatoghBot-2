// Serve a constant, opaque frame. Never interpolate a user's program, CSS,
// event, or settings into this document or expose an authenticated API here.
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const worker = readFileSync(join(__dirname, 'widget-sandbox-worker.js'), 'utf8');
const frame = readFileSync(join(__dirname, 'widget-sandbox-frame.js'), 'utf8');
const script = 'const workerSource = ' + JSON.stringify(worker) + ';\n' + frame;
// The opaque frame cannot reuse a same-origin font URL without CORS.
const font = readFileSync(join(__dirname, '../public/fonts/Dastkhat-widget.woff2'), 'base64');
const css = `
@font-face { font-family:Dastkhat; src:url(data:font/woff2;base64,${font}) format('woff2'); font-display:swap; font-weight:100 900 }
body { margin:0; overflow:hidden; color:#f6eff7; font:18px/1.6 Dastkhat,sans-serif; overflow-wrap:anywhere }
#output { text-align:center; white-space:pre-wrap }
`;
const hash = (text) => "'sha256-" + createHash('sha256').update(text).digest('base64') + "'";
const policy = [
  "default-src 'none'",
  'font-src data:',
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
  "connect-src 'none'",
  'sandbox allow-scripts',
  'worker-src blob:',
  'script-src ' + hash(script) + ' blob:',
  'style-src ' + hash(css),
].join('; ');
const document = `<!doctype html><html lang="fa" dir="rtl">
<meta charset="utf-8"><title>نمایش کد سفارشی</title>
<style>${css}</style><body>
<div id="output"></div><script>${script}</script></body></html>`;

module.exports = (_req, res) => {
  res.set('Content-Security-Policy', policy);
  res.set('Referrer-Policy', 'no-referrer');
  res.set('Cache-Control', 'no-cache');
  res.type('html').send(document);
};
