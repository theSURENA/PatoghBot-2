'use strict';

// Only translate known v1 selectors and generated labels. Leave free text, IDs,
// token columns, dimensions and unrelated settings alone.
function upgrade(kind, config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) return false;
  let replaced = false;
  if (config.theme === 'T8') {
    config.theme = 'T16'; // night sky
    replaced = true;
  }
  const o = config.options;
  if (o && typeof o === 'object') {
    if (kind === 'W37' && o.season === 'رمضان') {
      Object.assign(o, { season: 'ساده', firstDay: '', lastDay: '' });
      if (['یلدا مبارک', 'رمضان مبارک', 'رمضان'].includes(config.title)) config.title = 'پخش زنده';
      replaced = true;
    }
    if (['W11', 'W41'].includes(kind) && o.screen === 'وقت افطار') {
      o.screen = 'وقفهٔ کوتاه';
      if (config.title === 'وقت افطار') config.title = o.screen;
      replaced = true;
    }
    if (/^W17[a-g]?$/.test(kind)) {
      if (o.timer === 'افطار و سحر') {
        if (config.title === o.timer) config.title = 'شمارش معکوس';
        o.timer = 'شمارش معکوس';
        if (o.method === 'دستی') o.trigger = 'ساعت هدف';
        replaced = true;
      }
      delete o.method;
      delete o.city;
      delete o.both;
    }
  }
  if (kind === 'scene' && Array.isArray(config.layers)) {
    for (const layer of config.layers) {
      if (layer?.kind && layer.kind !== 'scene' && upgrade(layer.kind, layer.config)) {
        if (layer.name === 'افطار و سحر') layer.name = 'شمارش معکوس';
        replaced = true;
      }
    }
  }
  return replaced;
}

function upgradeSources(db) {
  db.exec(`CREATE TABLE widget_config_v1 (
    source_id TEXT PRIMARY KEY REFERENCES widget_sources(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL, config TEXT NOT NULL, replaced INTEGER NOT NULL
  )`);
  upgradeRows(db);
  db.exec('UPDATE widget_schema SET schema_version=2');
}

function upgradeRows(db) {
  const archive = db.prepare('INSERT INTO widget_config_v1 VALUES (?,?,?,?)');
  const write = db.prepare('UPDATE widget_sources SET config=?, revision=revision+1 WHERE id=?');
  // Include soft-deleted sources so restoring them is safe. Do not depend on
  // the rolling twenty-version history to retain removed fields.
  const rows = db
    .prepare(
      "SELECT id,kind,revision,config FROM widget_sources WHERE kind LIKE 'W17%' OR kind IN ('scene','W37','W11','W41') OR config LIKE '%T8%'",
    )
    .all();
  for (const row of rows) {
    const config = JSON.parse(row.config);
    const replaced = upgrade(row.kind, config);
    const next = JSON.stringify(config);
    if (next === row.config) continue;
    archive.run(row.id, row.revision, row.config, Number(replaced));
    write.run(next, row.id);
  }
}
module.exports = { upgrade, upgradeSources, upgradeRows };
