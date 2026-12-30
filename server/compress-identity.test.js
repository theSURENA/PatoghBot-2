const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { mkdtempSync, writeFileSync, utimesSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const express = require('express');
const { compress } = require('./compress');

test('gzip cache never mixes equal-length static files with the same weak ETag', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'pb-gzip-identity-'));
  const html = '<!doctype html>'+ 'A'.repeat(2000);
  const js = 'export const text = '+JSON.stringify('B'.repeat(html.length-22));
  assert.equal(Buffer.byteLength(html), Buffer.byteLength(js));
  const one=join(dir,'index.html'), two=join(dir,'fonts.mjs');
  writeFileSync(one,html);writeFileSync(two,js);
  const same=new Date('2025-01-01T00:00:00Z');utimesSync(one,same,same);utimesSync(two,same,same);
  const app=express();app.use(compress(),express.static(dir));
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections();rmSync(dir,{recursive:true,force:true})});
  const base='http://127.0.0.1:'+server.address().port;
  const get=path=>fetch(base+path,{headers:{'Accept-Encoding':'gzip'}});
  const a=await get('/index.html');const b=await get('/fonts.mjs');
  assert.equal(a.headers.get('etag'),b.headers.get('etag'));
  assert.equal(a.headers.get('content-encoding'),'gzip');assert.equal(b.headers.get('content-encoding'),'gzip');
  assert.equal(await a.text(),html);assert.equal(await b.text(),js);
  assert.equal(await (await get('/index.html')).text(),html);
  assert.equal(await (await get('/fonts.mjs')).text(),js);
});
