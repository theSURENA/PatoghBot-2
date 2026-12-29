const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync }=require('node:child_process');
const { plan, isCandidate, references, reach, retainedGenerationRoots }=require('../scripts/prune-release-assets');

const DAY=864e5;
const now=Date.parse('2026-12-29T00:00:00Z');
const app='public/app/assets/';
const widget='public/widgets/assets/';
function fixture(t) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'asset-retention-test-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const git=(args,env={})=>execFileSync('git',args,{cwd:root,env:{...process.env,...env},stdio:'pipe'}).toString();
  git(['init','-q']);
  git(['config','user.name','asset fixture']);
  git(['config','user.email','fixture@example.test']);
  const put=(name,text)=>{fs.mkdirSync(path.dirname(path.join(root,name)),{recursive:true});fs.writeFileSync(path.join(root,name),text)};
  const commit=(days,title='fixture')=>{
    const time=new Date(now-days*DAY).toISOString();
    git(['add','.']);
    git(['commit','-qm',title],{GIT_COMMITTER_DATE:time,GIT_AUTHOR_DATE:time});
  };
  return {root,put,commit,git};
}

test('hashed asset graph follows dynamic imports, preload maps, CSS and transitive shared deps only',()=>{
  assert.equal(isCandidate(app+'view-Abcd1234.js'),true);
  assert.equal(isCandidate(widget+'index-Ab_cd123.css'),true);
  for(const name of ['public/monitor.html','public/widget-engine/index-Abcd1234.js','public/app/fonts/font-Abcd1234.js',app+'banner-Abcd1234.webp',app+'manual.js',app+'nested/a-Abcd1234.js'])
    assert.equal(isCandidate(name),false,name);
  const a='index-ABCD1234.js', b='DockPage-PB_12345.js', c='theme-Abcd1234.css', d='shared-Qwerty12.js';
  assert.deepEqual([...references(`import("./${b}"); ["assets/${c}"]; import "./${d}";`)], [b,c,d]);
  assert.deepEqual(reach(new Map([[a,new Set([b,c])],[b,new Set([d])],[c,new Set([d])]]),new Set([a])),new Set([a,b,c,d]));
});

test('release retention includes current, recent, latest distinct generations and a prior boundary',()=>{
  const gens=Array.from({length:16},(_,i)=>({key:String(i),refs:new Set(['gen'+i]),time:now-i*5*DAY}));
  gens.splice(1,0,gens[0]); // duplicate HTML should not count as another release
  const p=retainedGenerationRoots([gens],now,30,12);
  for(let i=0;i<12;i++) assert.ok(p.retained.has('gen'+i));
  assert.equal(p.retained.has('gen12'),false);
  assert.equal(p.all.size,16);
  const long=retainedGenerationRoots([gens],now,40,2);
  assert.ok(long.retained.has('gen9'),'boundary release');
  assert.equal(long.retained.has('gen10'),false);
});

test('prune removes only old never-referenced tracked hashes; protects historical entries, legacy source aliases and current dynamic assets',t=>{
  const {root,put,commit}=fixture(t);
  const old='index-Old12345.js', oldDep='chat-Chat1234.js', orphan='stray-Lost1234.js';
  const keep='legacy-Link1234.js', alias='alias-Alias123.js', aliasOther='alias-Same1234.js', aliasDep='alias-Deep1234.js';
  const main='index-New12345.js', lazy='dock-Lazy1234.js', css='dock-Csss1234.css', widgetMain='index-Widg1234.js';
  put('public/app/index.html',`<script src="/app/assets/${old}"></script><script src="/app/assets/${alias}"></script>`);
  put('public/widgets/index.html',`<script src="/widgets/assets/${widgetMain}"></script>`);
  put(app+old,`import "./${oldDep}"`);
  put(app+oldDep,'export const a=1;');
  put(app+alias,`import "./${aliasDep}"`); put(app+aliasOther,`import "./${aliasDep}"`);
  put(app+aliasDep,'export const a=2;');
  put(app+orphan,'orphan');
  put(app+keep,'legacy reference');
  put(widget+widgetMain,'export {}');
  put('public/monitor.html',`<script src="/app/assets/${keep}"></script>`);
  put(app+'manual.js','must never delete');
  commit(10,'first');
  // Historical asset removed before current release; its dependency remains
  // protected through an alias file sharing the identical Git object.
  fs.unlinkSync(path.join(root,app+alias));fs.unlinkSync(path.join(root,app+aliasOther));
  put('public/app/index.html',`<script src="/app/assets/${main}"></script>`);
  put(app+main,`import("./${lazy}"); ["assets/${css}"]`);
  put(app+lazy,'export {};');put(app+css,'body{}');
  put(app+'new-Newr1234.js','recent orphan');
  put('public/monitor.html','stable URL no longer embeds hashed script');
  commit(1,'second');
  put(app+'dirty-Untr1234.js','untracked');
  const result=plan(root,now);
  assert.deepEqual(result.remove.map(x=>x.name),[app+orphan]);
  assert.equal(result.orphans,1);
  assert.equal(result.aged,0);
  assert.equal(result.bytes,6);
  assert.ok(fs.existsSync(path.join(root,app+orphan)),'plan must not delete files');
});

test('missing current imports abort the whole prune rather than deleting anything',t=>{
  const {root,put,commit}=fixture(t);
  put('public/app/index.html','<script src="/app/assets/index-Fail1234.js"></script>');
  put('public/widgets/index.html','<script src="/widgets/assets/index-Widg1234.js"></script>');
  put(app+'index-Fail1234.js','import "./missing-Miss1234.js"');
  put(widget+'index-Widg1234.js','export {}');
  commit(1);
  assert.throws(()=>plan(root,now),/Current entry references missing hashed asset/);
});
