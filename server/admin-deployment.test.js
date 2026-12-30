'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createReader, gitBlob } = require('./admin-deployment');
const commit = 'a'.repeat(40);
const other = 'b'.repeat(40);
const htmlSha = gitBlob(Buffer.from('<html></html>'));
function fixture({ sha = commit, indexSha = htmlSha, fail = false } = {}) {
  const requests = [];
  const fetcher = async (url, init) => {
    requests.push({ url, init });
    if (fail) throw new Error('upstream unavailable');
    return { ok: true, json: async () => url.endsWith('/commits/main')
      ? { sha, commit: { committer: { date: '2026-12-01T12:00:00Z' } } }
      : { sha: indexSha, type: 'file' } };
  };
  return { requests, fetcher };
}

test('deployment inventory compares exact artifact only and uses fixed public read endpoints', async () => {
  const { requests, fetcher } = fixture();
  let time = 1000;
  const read = createReader({ fetcher, env: { ADMIN_KEY: 'never-return-me', PATOGH_RELEASE_SHA: other },
    now: () => time, build: { index_sha: htmlSha, asset: 'index-fixture.js' }, ttl: 100 });
  const [a,b] = await Promise.all([read(),read()]);
  assert.deepEqual(a,b);
  assert.equal(a.frontend,'matches');
  assert.equal(a.revision,'different');
  assert.equal(a.can_deploy,false);
  assert.equal(a.mode,'manual_vps');
  assert.equal(requests.length,2);
  assert.equal(requests[0].url,'https://api.github.com/repos/theSURENA/PatoghBot-2/commits/main');
  assert.equal(requests[1].url,`https://api.github.com/repos/theSURENA/PatoghBot-2/contents/public/app/index.html?ref=${commit}`);
  assert.ok(requests.every(x=>x.init.method==='GET' && x.init.redirect==='error' && !x.init.headers.Authorization));
  assert.ok(!JSON.stringify(a).includes('never-return-me'));
  await read();
  assert.equal(requests.length,2);
  time+=101;
  await read();
  assert.equal(requests.length,4);
});

test('release status never claims deployment when server revision or remote status is unknown', async () => {
  const missing = fixture({ fail: true });
  const read = createReader({ fetcher: missing.fetcher, env: { PATOGH_RELEASE_SHA: 'invalid\nvalue' }, build: { index_sha: htmlSha } });
  const data=await read();
  assert.equal(data.local.reported_sha,null);
  assert.equal(data.frontend,'unknown');
  assert.equal(data.revision,'unknown');
  assert.equal(data.upstream.state,'unavailable');
  assert.equal(data.can_deploy,false);
  const mismatched=fixture({indexSha:other});
  const good=await createReader({fetcher:mismatched.fetcher,env:{PATOGH_RELEASE_SHA:commit},build:{index_sha:htmlSha}})();
  assert.equal(good.revision,'matches');
  assert.equal(good.frontend,'different');
  assert.equal(good.can_deploy,false);
  const bad=fixture({sha:'main?redirect=evil'});
  const invalid=await createReader({fetcher:bad.fetcher,env:{},build:{index_sha:htmlSha}})();
  assert.equal(invalid.revision,'unknown');
  assert.equal(bad.requests.length,1);
});
