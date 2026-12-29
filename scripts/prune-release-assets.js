/*
 * Conservative pruning of Vite's immutable, content-hashed JS/CSS only.
 * Never remove an HTML entry, font, image, legacy JS, stable OBS/widget URL,
 * upload, data file, or untracked file. Full history is mandatory.
 *
 * The graph includes Vite's static/dynamic imports, preload dependency
 * maps, CSS references, and filenames referenced by non-bundle public
 * code. Unknown/ambiguous references protect all matching paths.
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');

const ROOTS = ['public/app/index.html', 'public/widgets/index.html'];
const DIRS = ['public/app/assets', 'public/widgets/assets'];
const HASH_NAME = /^[\w-]+-[A-Za-z0-9_-]{8}\.(?:js|css)$/;
const HASH_REFERENCE = /[\w-]+-[A-Za-z0-9_-]{8}\.(?:js|css)(?![\w.-])/g;
const KEEP_DAYS = 30;
const KEEP_GENERATIONS = 12;
const ORPHAN_GRACE_DAYS = 3;
const DAY_MS = 864e5;

function isCandidate(name) {
  return DIRS.some(dir => path.posix.dirname(name) === dir) && HASH_NAME.test(path.posix.basename(name));
}
function references(text) {
  return new Set(String(text).match(HASH_REFERENCE) || []);
}
function reach(edges, roots) {
  const visited = new Set(roots);
  const stack = [...roots];
  while (stack.length) {
    for (const dep of edges.get(stack.pop()) || []) {
      if (!visited.has(dep)) { visited.add(dep); stack.push(dep); }
    }
  }
  return visited;
}
function retainedGenerationRoots(generations, nowMs, keepDays = KEEP_DAYS, keepGenerations = KEEP_GENERATIONS) {
  const result = new Set();
  const all = new Set();
  for (const list of generations) {
    let count = 0;
    let retainedBoundary = false;
    const seen = new Set();
    for (const generation of list) {
      for (const ref of generation.refs) all.add(ref);
      if (seen.has(generation.key)) continue;
      seen.add(generation.key);
      count++;
      // The first older generation may have been active inside the window,
      // so preserve it too even when the asset's creation predates the cutoff.
      const recent = nowMs - generation.time <= keepDays * DAY_MS;
      const boundary = !recent && !retainedBoundary;
      if (recent || boundary || count <= keepGenerations)
        for (const ref of generation.refs) result.add(ref);
      if (boundary) retainedBoundary = true;
    }
  }
  return { retained: result, all };
}
function git(root,args,opts={}) {
  return execFileSync('git',args,{cwd:root,maxBuffer:64*1024*1024,...opts});
}
function lines(buffer) {
  return buffer.toString('utf8').trimEnd().split('\n').filter(Boolean);
}
function getObjects(root,paths) {
  return lines(git(root,['rev-list','--objects','HEAD','--',...paths])).flatMap(line=>{
    const cut=line.indexOf(' ');
    return cut === -1 ? [] : [{oid:line.slice(0,cut),name:line.slice(cut+1)}];
  });
}
function getAssetObjects(root) {
  // rev-list --objects reports only one path for each blob. Different
  // historical filenames can share an identical blob: reconstruct the
  // name aliases from every changed asset tree so their edges aren't lost.
  const commits=new Set(['HEAD',...lines(git(root,['log','--full-history','--format=%H','HEAD','--',...DIRS]))]);
  const byOid=new Map();
  for(const commit of commits) {
    for(const entry of git(root,['ls-tree','-r','-z',commit,'--',...DIRS]).toString().split('\0').filter(Boolean)){
      const tab=entry.indexOf('\t');
      const [mode,type,oid]=entry.slice(0,tab).split(' ');
      const name=entry.slice(tab+1);
      if(!isCandidate(name)) continue;
      if(type!=='blob' || !/^100(?:644|755)$/.test(mode)) throw Error('Unexpected non-file historical asset: '+name);
      if(!byOid.has(oid)) byOid.set(oid,{oid,name,names:new Set()});
      byOid.get(oid).names.add(name);
    }
  }
  return [...byOid.values()];
}
function readObjects(root,objects,visit) {
  // Bounded batches; parse byte lengths, not delimiters inside minified JS.
  for(let offset=0;offset<objects.length;offset+=64){
    const batch=objects.slice(offset,offset+64);
    const output=git(root,['cat-file','--batch'],{input:batch.map(x=>x.oid+'\n').join('')});
    let start=0;
    for(const obj of batch){
      const end=output.indexOf(10,start);
      if(end<0) throw Error('Incomplete Git object batch');
      const [oid,type,len]=output.subarray(start,end).toString().split(' ');
      const size=Number(len);
      if(oid!==obj.oid || type!=='blob' || !Number.isSafeInteger(size) || size<0 || output[end+1+size]!==10)
        throw Error('Cannot read Git blob safely: '+obj.name);
      visit(obj,output.subarray(end+1,end+1+size).toString('utf8'));
      start=end+size+2;
    }
    if(start!==output.length) throw Error('Unexpected Git object batch data');
  }
}
function union(set,items){for(const item of items)set.add(item);}

function plan(root, nowMs=Date.now()) {
  if(git(root,['rev-parse','--is-shallow-repository']).toString().trim()!=='false')
    throw Error('Full Git ancestry required; run git fetch --unshallow before pruning.');
  const tracked = new Set(git(root,['ls-files','-z']).toString().split('\0').filter(Boolean));
  const dirty=new Set(git(root,['status','--porcelain=v1','-z','--no-renames','--',...DIRS]).toString().split('\0').filter(Boolean).map(line=>line.slice(3)));
  const graph = new Map();
  const currentGraph = new Map();
  const currentFiles = new Map();
  const roots = new Set();
  const historicExternal = new Set();
  const allCurrentEntry = new Set();
  const historicObjects=getObjects(root,['public']);
  const historicAssets = getAssetObjects(root);
  const historicPublic = historicObjects.filter(obj=>!isCandidate(obj.name) &&
    !ROOTS.includes(obj.name) && /\.(?:html?|js|mjs|cjs|css|json)$/i.test(obj.name));
  // Union by basename deliberately preserves both directories if a hashed
  // filename was reused, or object contents were somehow changed under it.
  readObjects(root,historicAssets,(obj,body)=>{
    const deps=references(body);
    for(const name of obj.names){
      const base=path.posix.basename(name);
      if(!graph.has(base)) graph.set(base,new Set());
      union(graph.get(base),deps);
    }
  });
  readObjects(root,historicPublic,(_,body)=>union(historicExternal,references(body)));

  for (const dir of DIRS) {
    for(const file of fs.readdirSync(path.join(root,dir),{withFileTypes:true})){
      const name=dir+'/'+file.name;
      if(!file.isFile() || !isCandidate(name)) continue;
      const abs=path.join(root,name);
      const body=fs.readFileSync(abs,'utf8');
      if(!graph.has(file.name)) graph.set(file.name,new Set());
      if(!currentGraph.has(file.name)) currentGraph.set(file.name,new Set());
      const deps=references(body);
      union(graph.get(file.name),deps);
      union(currentGraph.get(file.name),deps);
      currentFiles.set(name,{base:file.name,bytes:fs.statSync(abs).size});
      if(!tracked.has(name)||dirty.has(name)) roots.add(file.name); // pending/uncommitted release
    }
  }
  const generations=[];
  for(const entry of ROOTS){
    const currentText=fs.readFileSync(path.join(root,entry),'utf8');
    const currentRefs=references(currentText);
    if(!currentRefs.size) throw Error('No hashed entry assets found in '+entry);
    union(roots,currentRefs); union(allCurrentEntry,currentRefs);
    const history=lines(git(root,['log','--full-history','--format=%H %ct','--date-order','HEAD','--',entry]));
    const records=[];
    for(const line of history){
      const [commit,seconds]=line.split(' ');
      const treeLine=git(root,['ls-tree',commit,'--',entry]).toString().trim();
      if(!treeLine) continue; // entry was not present yet
      const blob=treeLine.split(/\s+/)[2];
      if(!blob || !Number.isFinite(Number(seconds))) throw Error('Cannot read generation metadata');
      records.push({oid:blob,name:entry,time:Number(seconds)*1000});
    }
    const list=[];
    readObjects(root,records,(obj,body)=>list.push({
      key:crypto.createHash('sha256').update(body).digest('hex'),
      refs:references(body),time:obj.time,
    }));
    generations.push(list);
  }
  // Existing stable public code, tests and authored source references must
  // remain valid. Ignore generated hash assets, already covered by graph.
  for(const name of tracked){
    if(isCandidate(name) || ROOTS.includes(name) || !/\.(?:html?|js|mjs|cjs|css|json|ts|tsx|md|ya?ml)$/i.test(name)) continue;
    const abs=path.join(root,name);
    if(!fs.existsSync(abs) || !fs.statSync(abs).isFile()) continue;
    union(roots,references(fs.readFileSync(abs,'utf8')));
  }

  // Verify every known generated import reachable from the *current* entries
  // is present before even planning deletions. Old generations may already
  // have been partial in past releases, so don't assume their files existed.
  const active=reach(currentGraph,allCurrentEntry);
  const present=new Set([...currentFiles.values()].map(item=>item.base));
  for (const ref of active) {
    if(!present.has(ref)) throw Error('Current entry references missing hashed asset: '+ref);
  }
  const historyRoots=retainedGenerationRoots(generations,nowMs);
  const allHistorical=reach(graph,new Set([...historyRoots.all,...historicExternal]));
  const protectedAssets=reach(graph,new Set([...roots,...historyRoots.retained,...historicExternal]));
  // For never-referenced intermediate builds, retain a short grace period
  // measured from the tracked addition commit (not checkout file mtime).
  // Ambiguous/no addition metadata means retain.
  const additions=new Map();
  const log=lines(git(root,['log','--full-history','--format=@@%ct','--name-only','--diff-filter=A','--no-renames','HEAD','--',...DIRS]));
  let seconds=NaN;
  for(const line of log){
    if(line.startsWith('@@')) seconds=Number(line.slice(2));
    else if(isCandidate(line)&&Number.isFinite(seconds)) additions.set(line,Math.max(additions.get(line)||0,seconds*1000));
  }
  const remove=[];
  let kept=0,bytes=0,orphans=0,aged=0;
  for(const [name,item] of currentFiles){
    const knownHistorical=allHistorical.has(item.base);
    const addition=additions.get(name);
    if (!tracked.has(name) || dirty.has(name) || protectedAssets.has(item.base) ||
        !addition || nowMs-addition<ORPHAN_GRACE_DAYS*DAY_MS) { kept++; continue; }
    // Known historical entries have already passed the 30-day + 12-generation
    // policy above; never-referenced artifacts can be removed after grace.
    remove.push({name,bytes:item.bytes,reason:knownHistorical?'aged-release':'orphan'});
    bytes+=item.bytes;
    if(knownHistorical) aged++; else orphans++;
  }
  return {remove,kept,bytes,orphans,aged,active:active.size,historical:allHistorical.size,total:currentFiles.size};
}
function main(){
  const root=path.resolve(__dirname,'..');
  const result=plan(root);
  for(const item of result.remove) console.log(item.reason,item.name,item.bytes);
  console.log(JSON.stringify({total:result.total,kept:result.kept,remove:result.remove.length,orphans:result.orphans,aged:result.aged,bytes:result.bytes,active:result.active,historical:result.historical}));
  if(process.argv.includes('--write')){
    for(const item of result.remove) fs.unlinkSync(path.join(root,item.name));
    console.log('Removed only the listed tracked hashed assets. Review git diff and run release:check before committing.');
  } else console.log('Dry run. To apply, run npm run release:prune -- --write');
}
if(require.main===module) main();
module.exports={plan,isCandidate,references,reach,retainedGenerationRoots};
