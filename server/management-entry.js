const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// The unlisted management route must be stable for the operator and secret
// for everyone else. Deriving it from ADMIN_KEY with HMAC gives both: the
// same address on every instance and deploy (including serverless hosts
// where the SQLite file is ephemeral and a DB-stored random segment would
// change on every cold start), and it rotates only when the key rotates.
// Operators can still override it with ADMIN_PANEL_PATH, or read the exact
// address through the keyed GET /admin/api/entry endpoint.
function entryPath() {
  const override = String(process.env.ADMIN_PANEL_PATH || '').replace(/^\//, '');
  if (/^[a-zA-Z0-9_-]{20,96}$/.test(override)) return '/' + override;
  const adminKey = String(process.env.ADMIN_KEY || '');
  if (adminKey) {
    const segment = crypto.createHmac('sha256', adminKey)
      .update('patogh-management-entry-v1')
      .digest('hex')
      .slice(0, 48);
    return '/' + segment;
  }
  // No key configured: management is disabled anyway; keep a random
  // DB-persisted segment so nothing predictable is ever served.
  const db = require('./db');
  db.exec('CREATE TABLE IF NOT EXISTS management_entry (id INTEGER PRIMARY KEY CHECK(id=1), segment TEXT NOT NULL)');
  db.prepare('INSERT OR IGNORE INTO management_entry (id, segment) VALUES (1, ?)').run(crypto.randomBytes(24).toString('hex'));
  return '/' + db.prepare('SELECT segment FROM management_entry WHERE id=1').get().segment;
}

function mount(app) {
  const entry = entryPath();
  app.locals.managementEntry = entry;
  function privateHeaders(req, res, next) {
    res.set({'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer',
      'X-Robots-Tag':'noindex, nofollow', 'X-Frame-Options':'DENY'});
    next();
  }
  app.get(entry, privateHeaders, (req, res, next) => {
    fs.readFile(path.join(__dirname, '../public/app/index.html'), 'utf8', (error, html) => {
      if (error) return next(error);
      res.type('html').send(html.replace('<html ', '<html data-management="true" '));
    });
  });
  // Retain the dedicated editor for plans, FAQ, notifications and broadcasts.
  app.get(entry + '/tools', privateHeaders, (req, res) =>
    res.sendFile(path.join(__dirname, 'views/admin.html')));
}
module.exports = { entryPath, mount };
