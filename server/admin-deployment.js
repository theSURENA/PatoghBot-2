'use strict';
// Read-only release inventory. A web process must not acquire credentials for
// git, SSH, systemd, or CI/CD. The verified repository currently has a test
// workflow and a manual VPS deployment procedure, not an authenticated release
// runner. This factory permits offline tests without contacting GitHub.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const REPO = 'theSURENA/PatoghBot-2';
const GITHUB = `https://api.github.com/repos/${REPO}`;
const DOC = `https://github.com/${REPO}/blob/main/DEPLOYMENT.md`;
const ACTIONS = `https://github.com/${REPO}/actions/workflows/test.yml`;
const MAIN = `https://github.com/${REPO}/commits/main/`;
const SHA = /^[a-f0-9]{40}$/i;
const localIndex = path.join(__dirname, '..', 'public', 'app', 'index.html');

function gitBlob(buffer) {
  return crypto.createHash('sha1').update(`blob ${buffer.length}\0`).update(buffer).digest('hex');
}
function validSha(value) { return typeof value === 'string' && SHA.test(value) ? value.toLowerCase() : null; }
function buildAtBoot(file = localIndex) {
  try {
    const body = fs.readFileSync(file);
    const match = body.toString('utf8').match(/src="\/app\/assets\/(index-[a-zA-Z0-9_-]+\.js)"/);
    return { index_sha: gitBlob(body), asset: match?.[1] || null };
  } catch { return { index_sha: null, asset: null }; }
}

function createReader({ fetcher = (...args) => globalThis.fetch(...args),
  env = process.env, now = Date.now, build = buildAtBoot(), ttl = 90_000 } = {}) {
  let last = null, inFlight = null;
  // Capture the version at process boot rather than reading a changing working
  // checkout on each poll. This can be populated by the deployment supervisor
  // only after staging the verified release. No secrets are returned to clients.
  const reported = validSha(env.PATOGH_RELEASE_SHA);
  async function json(url) {
    const response = await fetcher(url, {
      method: 'GET', redirect: 'error', signal: AbortSignal.timeout(2300),
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'PatoghBot-release-status' },
    });
    if (!response.ok) throw new Error('remote_unavailable');
    return await response.json();
  }
  async function remote() {
    const commit = await json(`${GITHUB}/commits/main`);
    const sha = validSha(commit?.sha);
    if (!sha) throw new Error('remote_invalid');
    const index = await json(`${GITHUB}/contents/public/app/index.html?ref=${sha}`);
    const indexSha = validSha(index?.sha);
    if (index?.type !== 'file' || !indexSha) throw new Error('remote_invalid');
    const date = Date.parse(commit?.commit?.committer?.date || '');
    return { state: 'available', sha, index_sha: indexSha, committed_at: Number.isFinite(date) ? date : null, checked_at: now() };
  }
  function payload(upstream) {
    const available = upstream.state === 'available';
    return {
      mode: 'manual_vps', can_deploy: false,
      local: { ...build, reported_sha: reported },
      upstream,
      // HTML equality is evidence for the dashboard entry artifact only. A
      // backend-only change can share the same HTML, so never call it a match
      // for the entire release unless the supervisor reports the same SHA.
      frontend: available && build.index_sha ? (build.index_sha === upstream.index_sha ? 'matches' : 'different') : 'unknown',
      revision: available && reported ? (reported === upstream.sha ? 'matches' : 'different') : 'unknown',
      links: { actions: ACTIONS, main: MAIN, instructions: DOC },
    };
  }
  async function read() {
    if (last && now() - last.checked_at < ttl) return payload(last);
    if (!inFlight) {
      inFlight = remote().catch(() => ({ state: 'unavailable', sha: null, index_sha: null, committed_at: null, checked_at: now() }))
        .then(result => { last = result; return result; }).finally(() => { inFlight = null; });
    }
    return payload(await inFlight);
  }
  return read;
}
const read = createReader();
module.exports = { createReader, gitBlob, read };
