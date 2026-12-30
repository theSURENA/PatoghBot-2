'use strict';
// Accurate host/process resource snapshot for the owner panel.
// Linux-first (the VPS target): RAM "available" and swap come from
// /proc/meminfo, disk from statfs on the database directory, CPU busy%
// from the delta between two os.cpus() samples. Every source degrades
// to null instead of a made-up number when the host cannot report it
// (e.g. serverless), so the panel can say «نامشخص» honestly.
const fs = require('fs');
const os = require('os');
const path = require('path');

function parseMeminfo(text) {
  const out = {};
  for (const line of String(text || '').split('\n')) {
    const m = /^([A-Za-z0-9_()]+):\s+(\d+)\s*kB/.exec(line);
    if (m) out[m[1]] = Number(m[2]) * 1024;
  }
  return out;
}

function cpuTimes(cpus) {
  let idle = 0;
  let total = 0;
  for (const cpu of cpus || []) {
    const t = cpu?.times || {};
    idle += Number(t.idle || 0);
    total += Number(t.user || 0) + Number(t.nice || 0) + Number(t.sys || 0)
      + Number(t.idle || 0) + Number(t.irq || 0);
  }
  return { idle, total };
}

// Busy percentage between two cpuTimes() samples; null without a delta.
function cpuBusyPercent(prev, cur) {
  if (!prev || !cur) return null;
  const totalDelta = cur.total - prev.total;
  const idleDelta = cur.idle - prev.idle;
  if (!(totalDelta > 0)) return null;
  const pct = (1 - idleDelta / totalDelta) * 100;
  return Math.round(Math.min(100, Math.max(0, pct)) * 10) / 10;
}

let prevCpuSample = null;
let prevProcCpu = null;
let prevProcAt = null;

function percent(used, total) {
  if (!(total > 0) || used == null) return null;
  return Math.round(Math.min(100, Math.max(0, (used / total) * 100)) * 10) / 10;
}

// A filename is not a verified backup. Managed encrypted archives carry a
// signed verification receipt; legacy local snapshots are only candidates.
// No expensive decrypt/hash or database opening happens on a health request.
function latestBackup(dbPath, readdir = fs.readdirSync, stat = fs.lstatSync) {
  if (!dbPath) return null;
  const backup = require('./backup');
  let key;
  try { key = backup.backupKey(); } catch { /* status remains unverified */ }
  const managed = backup.managedBackups(backup.backupDirectory(dbPath), key);
  if (managed.length) {
    return { ...managed[0], last_verified_at: Math.max(0, ...managed.map(item => item.verified_at || 0)) || null };
  }
  const dir = path.dirname(path.resolve(dbPath));
  const candidates = [];
  const scan = (d) => {
    let names = [];
    try { names = readdir(d); } catch { return; }
    for (const name of names) {
      if (name.startsWith('.') || !/\.(bak|backup|sqlite3?|db)(\..*)?$/i.test(name)) continue;
      if (path.resolve(d, name) === path.resolve(dbPath)) continue;
      if (/-wal$|-shm$|\.verified\.json$|\.tmp$/i.test(name)) continue;
      try {
        const st = stat(path.join(d, name));
        if (st.isFile() && !st.isSymbolicLink?.()) candidates.push({
          name, size_bytes: st.size, modified_at: Math.round(st.mtimeMs), managed: false,
          verified: false, verified_at: null, last_verified_at: null, local_only: true, state: 'legacy_unverified',
        });
      } catch { /* vanished mid-scan */ }
    }
  };
  scan(dir);
  scan(path.join(dir, 'backups'));
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.modified_at - a.modified_at);
  return candidates[0];
}

function gitCommit(rootDir) {
  const fromEnv = String(process.env.GIT_COMMIT || process.env.SOURCE_COMMIT || '').trim();
  if (/^[0-9a-f]{7,40}$/i.test(fromEnv)) return fromEnv.slice(0, 12);
  try {
    const head = fs.readFileSync(path.join(rootDir, '.git', 'HEAD'), 'utf8').trim();
    const ref = /^ref:\s*(.+)$/.exec(head);
    if (!ref) return /^[0-9a-f]{7,40}$/i.test(head) ? head.slice(0, 12) : null;
    const sha = fs.readFileSync(path.join(rootDir, '.git', ref[1]), 'utf8').trim();
    return /^[0-9a-f]{7,40}$/i.test(sha) ? sha.slice(0, 12) : null;
  } catch {
    return null;
  }
}

function appVersion(rootDir) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
    return String(pkg.version || '') || null;
  } catch {
    return null;
  }
}

function collectResources({ dbPath = null, rootDir = path.join(__dirname, '..') } = {}) {
  const now = Date.now();
  let meminfo = {};
  try { meminfo = parseMeminfo(fs.readFileSync('/proc/meminfo', 'utf8')); } catch { /* not Linux */ }

  const ramTotal = meminfo.MemTotal || os.totalmem();
  const ramAvailable = meminfo.MemAvailable ?? os.freemem();
  const ramUsed = ramTotal && ramAvailable != null ? ramTotal - ramAvailable : null;
  const swapTotal = meminfo.SwapTotal ?? null;
  const swapFree = meminfo.SwapFree ?? null;
  const swapUsed = swapTotal != null && swapFree != null ? swapTotal - swapFree : null;

  const cpus = os.cpus() || [];
  const curCpu = cpuTimes(cpus);
  const cpuBusy = cpuBusyPercent(prevCpuSample, curCpu);
  prevCpuSample = curCpu;

  const procCpu = process.cpuUsage();
  let procCpuPercent = null;
  if (prevProcCpu && prevProcAt) {
    const elapsedUs = (now - prevProcAt) * 1000;
    const usedUs = (procCpu.user - prevProcCpu.user) + (procCpu.system - prevProcCpu.system);
    if (elapsedUs > 0) procCpuPercent = Math.round(Math.max(0, (usedUs / elapsedUs) * 100) * 10) / 10;
  }
  prevProcCpu = procCpu;
  prevProcAt = now;

  let disk = null;
  try {
    let target = dbPath ? path.dirname(path.resolve(dbPath)) : rootDir;
    if (!fs.existsSync(target)) target = rootDir;
    const st = fs.statfsSync(target);
    const total = st.blocks * st.bsize;
    const free = st.bavail * st.bsize;
    disk = {
      path: target,
      total_bytes: total,
      free_bytes: free,
      used_bytes: total - free,
      used_percent: percent(total - free, total),
    };
  } catch { disk = null; }

  const mem = process.memoryUsage();
  const hostUptimeSec = Math.round(os.uptime());
  return {
    collected_at: now,
    host: {
      hostname: os.hostname(),
      platform: `${os.platform()} ${os.release()}`,
      arch: os.arch(),
      uptime_sec: hostUptimeSec,
      booted_at: now - hostUptimeSec * 1000,
    },
    process: {
      pid: process.pid,
      uptime_sec: Math.round(process.uptime()),
      started_at: now - Math.round(process.uptime() * 1000),
      rss_bytes: mem.rss,
      heap_used_bytes: mem.heapUsed,
      heap_total_bytes: mem.heapTotal,
      cpu_percent: procCpuPercent,
    },
    ram: {
      total_bytes: ramTotal || null,
      available_bytes: ramAvailable ?? null,
      used_bytes: ramUsed,
      used_percent: percent(ramUsed, ramTotal),
      source: meminfo.MemTotal ? 'proc_meminfo' : 'os',
    },
    swap: swapTotal == null ? null : {
      total_bytes: swapTotal,
      free_bytes: swapFree,
      used_bytes: swapUsed,
      used_percent: percent(swapUsed, swapTotal),
    },
    cpu: {
      cores: cpus.length || null,
      model: cpus[0]?.model ? String(cpus[0].model).trim() : null,
      busy_percent: cpuBusy,
      loadavg: os.loadavg().map((n) => Math.round(n * 100) / 100),
    },
    disk,
    version: {
      app: appVersion(rootDir),
      commit: gitCommit(rootDir),
      node: process.version,
    },
    backup: latestBackup(dbPath),
  };
}

module.exports = { parseMeminfo, cpuTimes, cpuBusyPercent, latestBackup, collectResources };
