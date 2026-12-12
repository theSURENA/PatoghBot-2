import test from 'node:test';
import assert from 'node:assert/strict';
import { WIDGET_CATALOG } from '../contract/catalog';
import {
  CURRENT_SCHEMA_VERSION,
  createDefaultSettings,
  createWidgetConfig,
  migrateWidgetConfig,
  validateWidgetImport,
} from '../contract/defaults';
import { SKINS, applySkinToDesign, BASE_DESIGN } from '../design-system/skins';
import {
  clampRange,
  filterProfanity,
  findUnknownTemplateVars,
  formatFaCurrency,
  formatFaNumber,
  getContrastRatio,
  interpolateTemplate,
  isValidHexColor,
} from '../utils/format';
import {
  computeHypeTrainPoints,
  computeSubathonAddedSeconds,
  resolveDonationTier,
  shouldTriggerAlertForEvent,
} from '../widgets/shared/logic';
import type { AlertsSettings, WidgetEvent } from '../contract/types';

test('catalog contains all 29 widget types and each builds valid defaults', () => {
  assert.equal(WIDGET_CATALOG.length, 29);
  const seen = new Set<string>();
  for (const item of WIDGET_CATALOG) {
    assert.ok(!seen.has(item.type), `duplicate type ${item.type}`);
    seen.add(item.type);
    assert.ok(item.presets.length >= 4, `${item.type} must have at least 4 presets`);
    const cfg = createWidgetConfig({ type: item.type, name: item.nameFa });
    assert.equal(cfg.schemaVersion, CURRENT_SCHEMA_VERSION);
    assert.equal(cfg.token.length, 24);
    assert.ok(cfg.settings);
  }
});

test('skins library has at least 32 distinct named skins', () => {
  assert.ok(SKINS.length >= 32);
  const ids = new Set(SKINS.map((s) => s.id));
  assert.equal(ids.size, SKINS.length);
  const glass = applySkinToDesign(BASE_DESIGN, 'glass');
  assert.equal(glass.skin, 'glass');
  assert.equal(glass.customized, false);
});

test('Persian formatting and template interpolation work accurately', () => {
  assert.equal(formatFaNumber(11338057), '۱۱٬۳۳۸٬۰۵۷');
  assert.equal(formatFaCurrency(200000), '۲۰۰٬۰۰۰ تومان');

  const out = interpolateTemplate('{name} مبلغ {amount} تومان دونیت کرد', {
    name: 'سارا_گیمر',
    amount: 200000,
  });
  assert.equal(out, 'سارا_گیمر مبلغ ۲۰۰٬۰۰۰ تومان دونیت کرد');

  assert.deepEqual(findUnknownTemplateVars('{name} {invalid_var}'), ['invalid_var']);
  assert.deepEqual(findUnknownTemplateVars('{name} {amount} {reward}'), []);
});

test('hex validation, range clamping, contrast check, and profanity filter', () => {
  assert.equal(isValidHexColor('#B5F23D'), true);
  assert.equal(isValidHexColor('#ZZZ'), false);
  assert.deepEqual(clampRange(150, 10, 100), { value: 100, clamped: true });
  assert.deepEqual(clampRange(50, 10, 100), { value: 50, clamped: false });

  const highContrast = getContrastRatio('#F2F5F7', '#0B0D10');
  assert.ok(highContrast !== null && highContrast > 12);

  assert.deepEqual(filterProfanity('سلام تبلیغ ممنوع', ['تبلیغ'], 'mask'), {
    hidden: false,
    text: 'سلام *** ممنوع',
  });
  assert.deepEqual(filterProfanity('سلام تبلیغ ممنوع', ['تبلیغ'], 'hide'), {
    hidden: true,
    text: '',
  });
});

test('JSON import validation reports Persian field-level errors on bad input and succeeds on valid config', () => {
  const bad = validateWidgetImport({ schemaVersion: 0, type: 'invalid_type', name: '' });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.some((e) => e.field === 'schemaVersion'));
  assert.ok(bad.errors.some((e) => e.field === 'type'));
  assert.ok(bad.errors.some((e) => e.field === 'name'));

  const validSample = createWidgetConfig({ type: 'alerts', name: 'هشدار تست' });
  const ok = validateWidgetImport(validSample);
  assert.equal(ok.valid, true);
  assert.equal(ok.configs.length, 1);
  assert.equal(ok.configs[0].name, 'هشدار تست');

  const migrated = migrateWidgetConfig(validSample);
  assert.equal(migrated.type, 'alerts');
});

test('donation tier rule matches highest threshold and subathon/hype train rules compute accurately', () => {
  const settings = createDefaultSettings('alerts') as AlertsSettings;
  const smallTier = resolveDonationTier(10000, settings.tiers);
  assert.equal(smallTier, null);

  const millionTier = resolveDonationTier(1000000, settings.tiers);
  assert.equal(millionTier?.id, 'tier_1m');

  const smallDonationEvent: WidgetEvent = {
    id: 'e1',
    type: 'donation',
    at: new Date().toISOString(),
    channel: { slug: 'patogh_game', displayName: 'پاتوق گیم' },
    actor: { username: 'sara', displayName: 'سارا', badges: [] },
    data: { amount: 5000 },
  };
  const check = shouldTriggerAlertForEvent(smallDonationEvent, settings);
  assert.equal(check.show, true);
  assert.equal(check.compact, true);

  const bigDonationEvent: WidgetEvent = {
    ...smallDonationEvent,
    data: { amount: 200000 },
  };
  assert.equal(
    computeSubathonAddedSeconds(bigDonationEvent, {
      subSeconds: 300,
      giftSubSeconds: 300,
      donationPer100kSeconds: 120,
      followSeconds: 30,
    }),
    240
  );

  assert.equal(
    computeHypeTrainPoints(bigDonationEvent, {
      follow: 25,
      subscribe: 100,
      donationPer50k: 100,
      kicksPer100: 50,
    }),
    400
  );
});
