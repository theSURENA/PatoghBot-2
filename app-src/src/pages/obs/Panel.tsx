import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Activity, Camera, CircleDot, Clapperboard, Cpu, Gauge, HardDrive, Layers,
  Link2, MonitorPlay, Plus, Radio, RefreshCw, Sparkles, Volume2, Wifi,
} from 'lucide-react';
import { requestApi } from '../../api/client';
import { PrivateInput } from '../../components/PrivateInput';
import { AmberButton, GlassButton, GlassCard, StatusBadge } from '../../components/ui/GlassPrimitives';
import { SurfaceState } from '../../components/ui/SurfaceState';
import { usePatogh } from '../../context/PatoghContext';

const input = 'glass-input px-3 py-2 min-w-0 max-w-full text-sm';
const fmt = (n?: number) => (n == null ? '—' : n.toLocaleString('fa-IR', { maximumFractionDigits: 1 }));
const clock = (ms?: number) => ms == null ? '—'
  : [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60]
      .map((n) => String(n).padStart(2, '0')).join(':');

function useObs(open: boolean) {
  const [state, update] = useState<any>();
  const [inventory, load] = useState<any>();
  const [error, fail] = useState('');
  const seq = useRef(0);
  const refresh = useCallback(async (details = false) => {
    const n = ++seq.current;
    const r = await requestApi<any>('/api/obs/status', { cache: 'no-store' });
    if (n !== seq.current) return;
    update(r.ok ? r.data : null);
    fail(!r.ok ? r.error || 'وضعیت قابل دریافت نیست.' : '');
    if (!r.data?.connected || !r.data.browser) { load(null); return; }
    if (details) {
      const info = await requestApi<any>('/api/obs/inventory', { cache: 'no-store' });
      if (n !== seq.current) return;
      if (info.ok && info.data?.scenes) load(info.data);
      else { load(null); fail(info.error || 'فهرست منابع در دسترس نیست.'); }
    }
  }, []);
  useEffect(() => {
    let timer: number; let stopped = false;
    const run = async () => {
      if (!document.hidden) await refresh(open);
      if (!stopped) timer = window.setTimeout(run, open ? 3000 : 12000);
    };
    run();
    return () => { stopped = true; clearTimeout(timer); };
  }, [refresh, open]);
  return { state, inventory, error, refresh };
}

const statusText = (state: any) => !state ? 'در انتظار وضعیت'
  : !state.connected ? 'OBS متصل نیست'
  : !state.browser ? 'فقط رابط اتوماسیون'
  : !state.metrics ? 'متصل · دادهٔ سلامت نرسیده'
  : state.metrics.reconnecting ? 'اتصال پخش در حال بازیابی'
  : state.metrics.live ? 'متصل · در حال پخش' : 'متصل · آمادهٔ پخش';

// Plain-language verdict from the real metrics: what is wrong and
// what to do, instead of leaving the streamer to read raw numbers.
function healthVerdict(m: any, connected: boolean): { tone: 'ok' | 'warn' | 'bad'; text: string } | null {
  if (!connected) return null;
  if (!m) return { tone: 'warn', text: 'OBS وصل است ولی دادهٔ سلامت هنوز نرسیده؛ چند ثانیه صبر کنید.' };
  if (m.reconnecting) return { tone: 'bad', text: 'اتصال پخش قطع شده و OBS در حال وصل‌شدن دوباره است؛ اینترنت و سرور پخش را بررسی کنید.' };
  const problems: string[] = [];
  if (m.live && m.dropped != null && m.duration > 60000 && m.dropped > 100)
    problems.push(`فریم افتاده زیاد است (${fmt(m.dropped)})؛ بیت‌ریت را کمتر یا اتصال را سیمی کنید`);
  if (m.cpu != null && m.cpu > 85) problems.push(`CPU روی ${fmt(m.cpu)}٪ است؛ انکودر سخت‌افزاری یا وضوح کمتر کمک می‌کند`);
  if (m.fps != null && m.target && m.fps < m.target * 0.85)
    problems.push(`FPS به ${fmt(m.fps)} از ${fmt(m.target)} افتاده؛ صحنه یا فیلتر سنگین را سبک کنید`);
  if (m.disk != null && m.disk / 1024 < 5) problems.push('فضای دیسک برای ضبط کم است');
  if (problems.length) return { tone: 'warn', text: problems.join('؛ ') + '.' };
  return { tone: 'ok', text: m.live ? 'پخش سالم است؛ بیت‌ریت، FPS و CPU در محدودهٔ خوب‌اند.' : 'OBS آمادهٔ پخش است و مشکلی دیده نمی‌شود.' };
}

/** Compact summary card on the dashboard; full control lives on the OBS page. */
export function ObsSummaryCard() {
  const { setPage } = usePatogh();
  const { state } = useObs(false);
  const m = state?.metrics;
  return (
    <GlassCard className="flex flex-wrap items-center gap-3">
      <span className={`w-2.5 h-2.5 rounded-full ${m?.live ? 'bg-[var(--danger)] animate-pulse' : state?.connected ? 'bg-[var(--success)]' : 'bg-[var(--text-muted)]'}`} />
      <div className="min-w-0 flex-1">
        <div className="pb-card-head"><h3><MonitorPlay className="w-4 h-4" /> کنترل OBS و سلامت استریم</h3></div>
        <p className="pb-card-sub mt-0.5">
          {statusText(state)}{m?.live ? ` · بیت‌ریت ${fmt(m.kbps)} kbps · ${clock(m.duration)}` : ''}
        </p>
      </div>
      <GlassButton onClick={() => setPage('obs')}>باز کردن کنترل OBS</GlassButton>
    </GlassCard>
  );
}

export default function Panel() {
  const { session, setPage } = usePatogh();
  const demo = session.isDemo;
  const { state, inventory: i, error, refresh } = useObs(!demo);
  const [link, save] = useState('');
  const [busy, lock] = useState(false);
  const [feedback, show] = useState('');
  const [widgets, setWidgets] = useState<any[]>([]);
  const [widgetScene, setWidgetScene] = useState('');
  const [shot, setShot] = useState('');
  const [sampleScene,preview]=useState('بازی');
  const [mixQuery,searchMixer]=useState('');
  const [sampleLive,simulate]=useState(false);
  const [sampleRecord,record]=useState(false);
  const [shotOn, setShotOn] = useState(true);
  const [prevScene, setPrevScene] = useState('');
  const lastScene = useRef('');
  const m = state?.metrics, p = state?.platform;
  const connected = !!state?.connected && !!state?.browser;

  useEffect(() => {
    if (demo) return;
    requestApi<any>('/api/widgets', { cache: 'no-store' })
      .then((r) => { if (r.ok) setWidgets(r.data?.widgets || []); });
  }, [demo]);
  useEffect(() => { if (i?.scene && !widgetScene) setWidgetScene(i.scene); }, [i?.scene, widgetScene]);
  useEffect(() => {
    if (i?.scene && lastScene.current && i.scene !== lastScene.current) setPrevScene(lastScene.current);
    if (i?.scene) lastScene.current = i.scene;
  }, [i?.scene]);
  useEffect(() => { if (!connected) setShot(''); }, [connected]);

  useEffect(()=>{
    if(!shotOn||!connected||demo)return;
    let live=true,timer=0;
    async function read(){
      if(!document.hidden){
        const r=await requestApi<{image:string}>('/api/obs/screenshot',{cache:'no-store'});
        if(!live)return;
        setShot(r.ok?r.data?.image||'':'');
      }
      timer=window.setTimeout(read,5000);
    }
    void read();
    return ()=>{live=false;clearTimeout(timer)};
  },[shotOn,connected,demo,i?.scene]);

  async function send(command: object, question?: string) {
    if (busy || demo || (question && !confirm(question))) return;
    lock(true); show('در انتظار پاسخ OBS…');
    const r = await requestApi<any>('/api/obs/control', { method: 'POST', body: JSON.stringify(command) });
    show(r.ok && r.data?.ok ? 'OBS فرمان را تأیید کرد.' : r.error || 'پاسخ فرمان دریافت نشد.');
    await refresh(true); lock(false);
  }
  async function makeLink(openHere: boolean) {
    if (busy) return;
    if (connected && !confirm('لینک قبلی و اتصال فعلی باطل شوند؟')) return;
    lock(true); save('');
    const r = await requestApi<any>('/api/obs/link', { method: 'POST', body: '{}' });
    if (r.data?.key) {
      const url = location.origin + '/app/#obs-link=' + r.data.key;
      save(url);
      if (openHere) window.open(url, '_blank', 'noopener,noreferrer');
      show(openHere ? 'رابط در برگهٔ تازه باز شد؛ رمز OBS را همان‌جا بزنید و برگه را باز نگه دارید.' : 'لینک ساخته شد؛ در مرورگر رایانهٔ OBS بازش کنید.');
    } else show(r.error || 'ساخت لینک انجام نشد.');
    lock(false); refresh(true);
  }
  async function addWidget(w: any) {
    if (busy || !widgetScene) return;
    if (!confirm(`ویجت «${w.name}» به‌صورت Browser Source به صحنهٔ «${widgetScene}» اضافه شود؟ لینک قبلی این ویجت باطل می‌شود.`)) return;
    lock(true); show('در حال افزودن ویجت به OBS…');
    const r = await requestApi<any>('/api/obs/widget', {
      method: 'POST',
      body: JSON.stringify({ widgetId: w.id, scene: widgetScene, width: 1920, height: 1080 }),
    });
    show(r.ok ? `ویجت «${w.name}» به صحنهٔ «${widgetScene}» اضافه شد.` : r.error || 'افزودن ویجت انجام نشد.');
    await refresh(true); lock(false);
  }

  const btn = (title: string, type: string, props = {}, ask = false, active = false) => (
    <GlassButton key={title} disabled={busy || demo} aria-pressed={active}
      onClick={() => send({ type, ...props }, ask ? title + ' انجام شود؟' : undefined)}>{title}</GlassButton>
  );
  const health: Array<[string, string, any]> = [
    ['بیت‌ریت OBS · kbps', fmt(m?.kbps), Gauge],
    ['مدت پخش', clock(m?.duration), Radio],
    ['FPS', m?.fps == null ? '—' : `${fmt(m.fps)}${m.target ? ' / ' + fmt(m.target) : ''}`, Activity],
    ['فریم افتاده', fmt(m?.dropped), Wifi],
    ['CPU ٪', fmt(m?.cpu), Cpu],
    ['فضای دیسک · GB', m?.disk == null ? '—' : fmt(m.disk / 1024), HardDrive],
    ['تأخیر تقریبی چت', state?.chatMs == null ? '—' : fmt(state.chatMs) + ' ms', Wifi],
    ['بیننده', !p ? 'نامشخص' : p.is_live ? fmt(p.viewers) : 'آفلاین', Radio],
  ];

  return (
    <div className="studio-home ob-obs space-y-5">
      <div className="pb-toolbar">
        <p className="pb-intro">
          {demo
            ? 'این پیش‌نمایش کنترل OBS است؛ برای اتصال واقعی وارد حساب صاحب کانال شوید.'
            : 'سلامت پخش، صحنه‌ها، منابع و میکسر OBS از همین‌جا کنترل می‌شوند.'}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={m?.live ? 'danger' : connected ? 'success' : 'muted'}>
            <span className={`w-2 h-2 rounded-full ${m?.live ? 'bg-[var(--danger)] animate-pulse' : connected ? 'bg-[var(--success)]' : 'bg-[var(--text-muted)]'}`} />
            {demo ? 'پیش‌نمایش' : statusText(state)}
          </StatusBadge>
          <GlassButton disabled={demo} onClick={() => refresh(true)}><RefreshCw className="w-4 h-4" /> بازخوانی وضعیت</GlassButton>
        </div>
      </div>

      {state?.warning && <p role="alert" className="glass-panel px-4 py-3 text-sm text-[var(--accent-ink)]">{state.warning}</p>}
      {error && !demo && <p role="alert" className="glass-panel px-4 py-3 text-sm">{error}</p>}
      {feedback && <p role="status" className="text-xs text-[var(--text-secondary)]">{feedback}</p>}

      <div className="broadcast-line">
        <div><Radio size={20}/><span>خروجی اصلی</span><strong>{demo?sampleLive?'پخش تمرینی':'تمرینی':!connected?'قطع':m?.live?'روی آنتن':'آماده'}</strong></div>
        <div><Clapperboard size={19}/>ضبط<strong>{demo?sampleRecord?'تمرینی':'خاموش':!m?'—':m.paused?'مکث':m.record?'فعال':'خاموش'}</strong></div>
        <div><Layers size={18}/>صحنه<bdi>{demo?sampleScene:i?.scene||'—'}</bdi></div>
        <div><Gauge size={18}/>بیت‌ریت<bdi dir="ltr">{fmt(m?.kbps)} kbps</bdi></div>
      </div>
      <div className="ob-console" data-controls={!!i||demo}>
        <GlassCard className="ob-health space-y-3">
          <div className="pb-card-head"><h3><Activity className="w-4 h-4" /> سلامت استریم</h3></div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {health.filter(([, value]) => value !== '—' && value !== 'نامشخص').map(([name, value, Icon]) => (
              <div key={name} className="glass-panel p-3 space-y-1">
                <small className="flex items-center gap-1 text-[var(--text-muted)]"><Icon className="w-3.5 h-3.5" />{name}</small>
                <strong className="block text-lg"><bdi>{value}</bdi></strong>
              </div>
            ))}
          </div>
          {(() => { const v = healthVerdict(m, connected); return v && (
            <p role="status" className={`glass-panel px-3.5 py-2.5 text-xs leading-6 border ${
              v.tone === 'ok' ? 'border-[var(--success)]/40 text-[var(--success)]'
              : v.tone === 'bad' ? 'border-[var(--danger)]/50 text-[var(--danger)]'
              : 'border-[var(--accent-border)] text-[var(--accent-ink)]'}`}>{v.text}</p>); })()}
          <small className="pb-card-sub block">
            بیت‌ریت از خروجی خود OBS اندازه‌گیری می‌شود و تأخیر چت تخمینی است.
            {p?.updated_at ? ` آخرین وضعیت کانال: ${new Date(p.updated_at).toLocaleString('fa-IR')}` : ''}
            {m?.render != null || m?.encoder != null ? ` فریم ردشدهٔ رندر ${fmt(m?.render)} · انکودر ${fmt(m?.encoder)}.` : ''}
          </small>
        </GlassCard>
        <GlassCard className="ob-view space-y-3">
          <div className="pb-card-head">
            <h3><Camera className="w-4 h-4" /> پیش‌نمایش صحنه</h3>
            <GlassButton disabled={!connected&&!demo} onClick={() => setShotOn(!shotOn)}>{shotOn ? 'توقف پیش‌نمایش' : 'پیش‌نمایش زنده'}</GlassButton>
          </div>
          <div className="studio-monitor">
          {demo && shotOn ? <div className="sample-scene" data-scene={sampleScene}>
            <img src="/app/studio-lake.webp" alt="تصویر نمونهٔ بازی" className="ob-demo-scene"/>
            {sampleScene!=='بازی'&&<strong>{sampleScene==='استراحت'?'کمی دیگه برمی‌گردیم':'تا استریم بعدی'}</strong>}</div> : shot && shotOn
            ? <img src={shot} alt="پیش‌نمایش صحنهٔ فعلی OBS" className="w-full rounded-[14px] border border-[var(--border-subtle)]" />
            : <div className="rounded-[14px] border border-dashed border-[var(--border-subtle)] aspect-video grid place-items-center text-xs text-[var(--text-muted)] px-4 text-center">
                {!shotOn ? 'پیش‌نمایش متوقف است.' : connected ? 'در حال گرفتن تصویر صحنه…' : 'بعد از اتصال OBS، تصویر صحنهٔ فعلی اینجا دیده می‌شود.'}
              </div>}
          {shotOn&&(demo||shot)&&<span className="monitor-id" data-live={!!m?.live||sampleLive}>{demo?'نمونه':m?.live?'روی آنتن':'پیش‌نمایش'} · <bdi>{demo?sampleScene:i?.scene}</bdi></span>}
          </div>
          {i?.scene && <small className="pb-card-sub block">روی آنتن: <bdi>{i.scene}</bdi>{i.studio && i.preview ? <> · پیش‌نمایش: <bdi>{i.preview}</bdi></> : null}</small>}
        </GlassCard>
      <GlassCard className="ob-link space-y-4">
        <div className="pb-card-head"><h3><Link2 className="w-4 h-4" /> اتصال به OBS</h3></div>
        <ol className="grid sm:grid-cols-3 gap-3 text-xs leading-6 text-[var(--text-secondary)]">
          <li className="glass-panel p-3"><strong className="text-[var(--text-primary)]">۱. در OBS</strong><br />از منوی Tools گزینهٔ WebSocket Server Settings را باز کنید، Enable را بزنید و رمز را نگه دارید. درگاه پیش‌فرض 4455 است.</li>
          <li className="glass-panel p-3"><strong className="text-[var(--text-primary)]">۲. رابط پاتوق</strong><br />با دکمهٔ زیر رابط را در همین مرورگر باز کنید؛ اگر OBS روی رایانهٔ دیگری است، لینک را همان‌جا باز کنید.</li>
          <li className="glass-panel p-3"><strong className="text-[var(--text-primary)]">۳. رمز OBS</strong><br />رمز را فقط در همان برگه بزنید و برگه را باز نگه دارید؛ بعد از اینجا یا گوشی کنترل کنید. رمز روی سرور ذخیره نمی‌شود.</li>
        </ol>
        <div className="flex flex-wrap gap-2">
          <AmberButton aria-busy={busy && !connected} disabled={busy || demo} onClick={() => makeLink(true)}>{connected ? 'ساخت لینک تازه و باز کردن رابط' : 'اتصال در همین مرورگر'}</AmberButton>
          <GlassButton disabled={busy || demo} onClick={() => makeLink(false)}>ساخت لینک برای رایانهٔ OBS</GlassButton>
          <GlassButton disabled={demo} onClick={() => refresh(true)}><RefreshCw className="w-4 h-4" /> بازخوانی وضعیت</GlassButton>
        </div>
        {link && (
          <div className="flex flex-wrap gap-2 items-center">
            <PrivateInput value={link} readOnly dir="ltr" className={input + ' flex-1'} onFocus={(e: any) => e.target.select()} />
            <GlassButton onClick={async () => { try { await navigator.clipboard.writeText(link); show('لینک کپی شد.'); } catch { show('کپی نشد؛ از فیلد خصوصی کپی کنید.'); } }}>کپی لینک</GlassButton>
            <GlassButton onClick={() => save('')}>پنهان کردن</GlassButton>
          </div>
        )}
        <small className="pb-card-sub block">لینک و رمز را روی استریم نمایش ندهید؛ ساخت لینک تازه، لینک و اتصال قبلی را باطل می‌کند.</small>
      </GlassCard>

      {demo && <>
        <SampleMixer/>
        <GlassCard className="ob-scenes space-y-3">
          <h3>انتخاب صحنه</h3>
          <div className="scene-bank">{['بازی','استراحت','پایان'].map((scene,index)=>
            <button key={scene} aria-pressed={scene===sampleScene} onClick={()=>preview(scene)}><small>{fmt(index+1)}</small>{scene}</button>)}</div>
        </GlassCard>
        <GlassCard className="ob-controls space-y-3">
          <h3>کنترل تمرینی</h3>
          <div className="flex flex-wrap gap-2">
           <GlassButton aria-pressed={sampleLive} onClick={()=>simulate(v=>!v)}>{sampleLive?'پایان پخش':'شروع پخش'}</GlassButton>
           <GlassButton aria-pressed={sampleRecord} onClick={()=>record(v=>!v)}>{sampleRecord?'توقف ضبط':'شروع ضبط'}</GlassButton>
          </div>
        </GlassCard>
      </>}
      {i && (
        <>
          <GlassCard className="ob-controls space-y-3">
            <div className="pb-card-head"><h3><Clapperboard className="w-4 h-4" /> پخش و ضبط</h3></div>
            <div className="flex flex-wrap gap-2">
              {m && <>
                {btn(m.live ? 'پایان پخش' : 'شروع پخش', 'stream', { on: !m.live }, true, !!m.live)}
                {btn(m.record ? 'توقف ضبط' : 'شروع ضبط', 'record', { on: !m.record }, true, !!m.record)}
                {m.record && <>{btn(m.paused ? 'ادامه ضبط' : 'مکث ضبط', 'pauseRecord', { on: !m.paused })}{btn('تقسیم فایل ضبط', 'split', {}, true)}</>}
              </>}
              {i.replay != null && btn(i.replay ? 'توقف بازپخش' : 'فعال کردن بازپخش', 'replay', { on: !i.replay }, true, !!i.replay)}
              {i.replay && btn('ذخیره بازپخش', 'saveReplay')}
              {i.camera != null && btn(i.camera ? 'قطع دوربین مجازی' : 'دوربین مجازی', 'camera', { on: !i.camera }, true, !!i.camera)}
              {btn(i.studio ? 'خروج از حالت استودیو' : 'حالت استودیو', 'studio', { on: !i.studio }, false, !!i.studio)}
              {i.studio && btn('انتقال به پخش', 'cut')}
            </div>
          </GlassCard>

          <GlassCard className="ob-scenes space-y-3">
            <div className="pb-card-head"><h3><Layers className="w-4 h-4" /> صحنه‌ها</h3></div>
            <div className="scene-bank" role="group" aria-label="صحنه‌ها">
              {i.scenes.map((scene: string,index:number) => {
                const active = scene === (i.studio ? i.preview : i.scene);
                return (
                  <button key={scene} type="button" disabled={busy} aria-pressed={active}
                    className="disabled:opacity-45"
                    onClick={() => send({ type: i.studio ? 'preview' : 'scene', scene })}>
                    <small aria-hidden="true">{fmt(index+1)}</small>{scene === i.scene && <CircleDot className="w-3.5 h-3.5" />}{scene}
                  </button>
                );
              })}
            </div>
            {prevScene && prevScene !== i.scene && (
              <GlassButton disabled={busy} onClick={() => send({ type: i.studio ? 'preview' : 'scene', scene: prevScene })}>
                برگشت به صحنهٔ قبلی: {prevScene}
              </GlassButton>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <select className={input} aria-label="ترنزیشن" value={i.transition} onChange={(e) => send({ type: 'transition', name: e.target.value })}>
                {i.transitions.map((t: string) => <option key={t}>{t}</option>)}
              </select>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send({ type: 'duration', ms: Number(new FormData(e.currentTarget).get('ms')) }); }}>
                <input name="ms" required type="number" min="50" max="20000" placeholder="مدت ترنزیشن · ms" className={input + ' w-40'} />
                <GlassButton type="submit" disabled={busy}>تنظیم مدت</GlassButton>
              </form>
            </div>
            {(i.profiles?.length > 1 || i.collections?.length > 1) && (
              <div className="flex flex-wrap gap-2">
                {i.profiles?.length > 1 && (
                  <label className="text-xs flex items-center gap-2">پروفایل
                    <select className={input} value={i.profile} onChange={(e) => send({ type: 'profile', name: e.target.value }, 'پروفایل OBS عوض شود؟')}>
                      {i.profiles.map((t: string) => <option key={t}>{t}</option>)}
                    </select></label>
                )}
                {i.collections?.length > 1 && (
                  <label className="text-xs flex items-center gap-2">مجموعه صحنه
                    <select className={input} value={i.collection} onChange={(e) => send({ type: 'collection', name: e.target.value }, 'مجموعه صحنه عوض شود؟')}>
                      {i.collections.map((t: string) => <option key={t}>{t}</option>)}
                    </select></label>
                )}
              </div>
            )}
          </GlassCard>

          <GlassCard className="ob-add space-y-3">
            <div className="pb-card-head"><h3><Sparkles className="w-4 h-4" /> افزودن ویجت پاتوق به OBS</h3></div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs flex items-center gap-2">صحنهٔ مقصد
                <select className={input} value={widgetScene} onChange={(e) => setWidgetScene(e.target.value)}>
                  {i.scenes.map((s: string) => <option key={s}>{s}</option>)}
                </select></label>
              <GlassButton onClick={() => setPage('widgets')}>ساخت یا ویرایش ویجت</GlassButton>
            </div>
            {widgets.length === 0
              ? <SurfaceState compact title="هنوز ویجتی نساخته‌اید">از بخش ویجت‌ها بسازید و بعد از همین‌جا به OBS اضافه کنید.</SurfaceState>
              : <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {widgets.map((w) => (
                    <div key={w.id} className="glass-panel p-3 flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <strong className="block text-sm truncate">{w.name}</strong>
                        <small className="text-[var(--text-muted)]" dir="ltr">{w.type}</small>
                      </div>
                      <GlassButton disabled={busy || !widgetScene} onClick={() => addWidget(w)}><Plus className="w-4 h-4" /> افزودن</GlassButton>
                    </div>
                  ))}
                </div>}
            <small className="pb-card-sub block">ویجت با اندازهٔ 1920×1080 به‌صورت Browser Source اضافه می‌شود؛ جایش را در OBS تنظیم کنید. افزودن دوباره، لینک قبلی همان ویجت را باطل می‌کند.</small>
          </GlassCard>

          <GlassCard className="ob-mixer space-y-3">
            <div className="pb-card-head"><h3><Volume2 className="w-4 h-4" /> منابع صحنه و میکسر</h3></div>
            <input type="search" className={input+' w-full'} placeholder="جستجوی منبع یا صدا" aria-label="جستجوی منبع" value={mixQuery} onChange={e=>searchMixer(e.target.value)}/>
            <div className="space-y-2">
              {[...i.items, ...i.mixer].filter(s=>s.name.toLowerCase().includes(mixQuery.trim().toLowerCase())).map((s: any) => (
                <div key={s.id ?? s.name} className="glass-panel p-3 flex flex-wrap gap-2 items-center">
                  <strong className="break-all text-sm flex-1 min-w-32">{s.name}</strong>
                  {s.id != null && <>
                    {btn(s.visible ? 'پنهان کردن' : 'نمایش منبع', 'item', { item: s.id, scene: i.scene, on: !s.visible }, false, !!s.visible)}
                    {btn(s.locked ? 'باز کردن قفل' : 'قفل منبع', 'lock', { item: s.id, scene: i.scene, on: !s.locked }, false, !!s.locked)}
                  </>}
                  {s.mute != null && btn(s.mute ? 'وصل صدا' : 'قطع صدا', 'mute', { source: s.name, on: !s.mute }, false, !!s.mute)}
                  {s.volume != null && (
                    <label className="ob-channel text-xs">صدا · {fmt(s.volume)}٪
                      <VolumeTrack value={s.mute?0:s.volume}/><input key={s.volume} type="range" defaultValue={s.volume} aria-label={`صدای ${s.name}`}
                        onPointerUp={(e) => send({ type: 'volume', source: s.name, volume: +e.currentTarget.value })}
                        onKeyUp={(e) => { if (e.key.startsWith('Arrow')) send({ type: 'volume', source: s.name, volume: +e.currentTarget.value }); }} />
                    </label>
                  )}
                  {s.filters?.map((f: any) => <span key={f.name}>{btn((f.on ? 'خاموش کردن ' : 'روشن کردن ') + f.name, 'filter', { source: s.name, filter: f.name, on: !f.on }, false, !!f.on)}</span>)}
                  {s.media && ['PLAY', 'PAUSE', 'RESTART', 'STOP', 'NEXT', 'PREVIOUS'].map((mode, k) => (
                    <span key={mode}>{btn(['پخش', 'مکث', 'از ابتدا', 'توقف', 'بعدی', 'قبلی'][k], 'media', { source: s.name, mode })}</span>
                  ))}
                </div>
              ))}
            </div>
            <form className="flex gap-2 flex-wrap" onSubmit={(e) => { e.preventDefault(); const name = new FormData(e.currentTarget).get('key'); send({ type: 'hotkey', name }, 'میانبر اجرا شود؟ ' + name); }}>
              <select name="key" className={input} aria-label="میانبر" required>{i.hotkeys.map((k: string) => <option key={k}>{k}</option>)}</select>
              <GlassButton type="submit" disabled={busy}>اجرای میانبر</GlassButton>
            </form>
          </GlassCard>
        </>
      )}

      </div>
      {!i && connected && !demo && (
        <GlassCard><SurfaceState compact kind="loading" title="OBS متصل است؛ در حال خواندن صحنه‌ها و منابع…" /></GlassCard>
      )}
    </div>
  );
}

function VolumeTrack({value}:{value:number}){
  return <span className="ob-volume" aria-hidden="true"><i style={{width:Math.min(100,Math.max(value,0))+'%'}}/></span>
}

function SampleMixer(){
  const [levels,setLevels]=useState([78,52,36]);
  const [mute,setMute]=useState([false,false,false]);
  return <GlassCard className="ob-mixer space-y-3">
    <div className="pb-card-head"><h3><Volume2 size={18}/>میکسر صدا</h3><StatusBadge>تمرینی</StatusBadge></div>
    {['میکروفن','صدای بازی','موسیقی'].map((label,j)=><div className="glass-panel p-3" key={label}>
      <div className="flex items-center justify-between">
        <b>{label} · {fmt(levels[j])}٪</b>
        <GlassButton aria-pressed={mute[j]} onClick={()=>setMute(a=>a.map((v,k)=>j===k?!v:v))}>{mute[j]?'وصل صدا':'قطع صدا'}</GlassButton>
      </div>
      <label className="ob-channel"><VolumeTrack value={mute[j]?0:levels[j]}/>
        <input type="range" aria-label={label} value={levels[j]} onChange={e=>{const next=+e.target.value;setLevels(a=>a.map((v,k)=>j===k?next:v))}}/>
      </label>
    </div>)}
    <small>این نمونه فقط داخل پنل تغییر می‌کند و فرمانی برای OBS نمی‌فرستد.</small>
  </GlassCard>
}
