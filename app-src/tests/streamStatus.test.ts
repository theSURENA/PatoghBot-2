import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deriveStreamStatus, formatUptime, reconnectDelayMs, MAX_CLOUD_RECONNECTS } from '../src/pages/obs/streamStatus.ts';

const NOW = 1_700_000_000_000;
const livePlatform = { is_live: 1, viewers: 123, started_at: NOW - 3_725_000, updated_at: NOW - 5_000 };

test('live: viewers/uptime from platform, bitrate only from OBS measurement', () => {
  const s = deriveStreamStatus({
    connected: true, browser: true, chatMs: 420.6,
    platform: livePlatform,
    metrics: { live: true, kbps: 5999.6, dropped: 3, fps: 60 },
  }, NOW);
  assert.equal(s.live, true);
  assert.equal(s.viewers, 123);
  assert.equal(s.uptimeSec, 3725);
  assert.equal(formatUptime(s.uptimeSec), '01:02:05');
  assert.equal(s.bitrateKbps, 6000);
  assert.equal(s.bitrateReason, null);
  assert.equal(s.lagMs, 421); // estimate, labelled as such in UI
  assert.equal(s.stale, false);
  assert.equal(s.mismatch, null);
});

test('no OBS: bitrate is null with honest reason, never estimated from platform', () => {
  const s = deriveStreamStatus({ connected: false, platform: livePlatform, chatMs: null }, NOW);
  assert.equal(s.bitrateKbps, null);
  assert.match(s.bitrateReason!, /OBS متصل نیست/);
  assert.equal(s.lagMs, null);
  assert.equal(s.obsLive, null);
});

test('OBS connected but not streaming / kbps not yet measured: null, not zero', () => {
  const off = deriveStreamStatus({ connected: true, browser: true, platform: livePlatform, metrics: { live: false } }, NOW);
  assert.equal(off.bitrateKbps, null);
  assert.match(off.bitrateReason!, /خاموش/);
  assert.match(off.mismatch!, /خروجی OBS خاموش/);
  const warming = deriveStreamStatus({ connected: true, browser: true, platform: livePlatform, metrics: { live: true } }, NOW);
  assert.equal(warming.bitrateKbps, null);
  assert.match(warming.bitrateReason!, /اندازه‌گیری/);
  const zero = deriveStreamStatus({ connected: true, browser: true, platform: livePlatform, metrics: { live: true, kbps: 0 } }, NOW);
  assert.equal(zero.bitrateKbps, null);
});

test('offline / unknown platform: no viewers or uptime invented', () => {
  const off = deriveStreamStatus({ platform: { is_live: 0, viewers: 55, started_at: NOW - 1000, updated_at: NOW } }, NOW);
  assert.equal(off.live, false);
  assert.equal(off.viewers, null);
  assert.equal(off.uptimeSec, null);
  const unknown = deriveStreamStatus(null, NOW);
  assert.equal(unknown.known, false);
  assert.equal(unknown.viewers, null);
  assert.equal(unknown.bitrateKbps, null);
});

test('stale platform snapshot and OBS-live/platform-offline mismatch are flagged', () => {
  const s = deriveStreamStatus({
    connected: true, browser: true,
    platform: { is_live: 0, updated_at: NOW - 300_000 },
    metrics: { live: true, kbps: 4500 },
  }, NOW);
  assert.equal(s.stale, true);
  assert.equal(s.platformAgeSec, 300);
  assert.match(s.mismatch!, /OBS در حال پخش/);
  // OBS bitrate is still real measured data even if platform lags behind.
  assert.equal(s.bitrateKbps, 4500);
});

test('formatUptime and reconnect backoff', () => {
  assert.equal(formatUptime(0), '00:00:00');
  assert.equal(formatUptime(90_061), '25:01:01');
  assert.equal(formatUptime(null), null);
  assert.equal(formatUptime(-5), null);
  assert.equal(reconnectDelayMs(0), 2000);
  assert.equal(reconnectDelayMs(1), 4000);
  assert.equal(reconnectDelayMs(99), 30_000);
  assert.ok(MAX_CLOUD_RECONNECTS > 0);
});
