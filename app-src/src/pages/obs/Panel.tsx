import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Activity, Camera, CircleDot, Clapperboard, Cpu, Gauge, HardDrive, Layers,
  Link2, MonitorPlay, Plus, Radio, RefreshCw, Sparkles, Video, Volume2, Wifi,
} from 'lucide-react';
import { requestApi } from '../../api/client';
import { PrivateInput } from '../../components/PrivateInput';
import { AmberButton, GlassButton, GlassCard } from '../../components/ui/GlassPrimitives';
import { usePatogh } from '../../context/PatoghContext';

const input = 'glass-input rounded-xl px-3 py-2 min-w-0 max-w-full text-sm';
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
        <h3 className="text-sm font-extrabold flex items-center gap-2"><MonitorPlay className="w-4 h-4 text-[var(--accent-ink)]" /> کنترل OBS و سلامت استریم</h3>
        <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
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

  const grabShot = useCallback(async () => {
    if (!connected || document.hidden) return;
    const r = await requestApi<any>('/api/obs/screenshot', { cache: 'no-store' });
    if (r.ok && r.data?.image) setShot(r.data.image);
  }, [connected]);
  useEffect(() => {
    if (!shotOn || !connected) return;
    grabShot();
    const t = window.setInterval(grabShot, 5000);
    return () => clearInterval(t);
  }, [shotOn, connected, grabShot]);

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
      className={active ? '!border-[var(--accent)] text-[var(--accent-ink)]' : ''}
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
    <div className="studio-home space-y-5">
      <GlassCard className="pb-hero-strip flex flex-wrap items-center justify-between gap-3" padding="p-4">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <span className="pb-icon-badge" aria-hidden="true">
            <MonitorPlay className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="studio-badge" data-tone={m?.live ? 'danger' : connected ? 'success' : 'muted'}>
                <span className={`w-2 h-2 rounded-full ${m?.live ? 'bg-[var(--danger)] animate-pulse' : connected ? 'bg-[var(--success)]' : 'bg-[var(--text-muted)]'}`} />
                {demo ? 'پیش‌نمایش' : statusText(state)}
              </span>
              {i?.scene && (
                <span className="studio-badge" data-tone="accent">
                  صحنهٔ فعال: <bdi>{i.scene}</bdi>
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              مدیریت زندهٔ صحنه‌ها، منابع، میکسر صدا و پایش سلامت پخش مستقیم از مرورگر یا گوشی.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AmberButton disabled={busy || demo} onClick={() => makeLink(true)}>
            <Link2 className="w-4 h-4" />
            {connected ? 'لینک تازه' : 'اتصال سریع'}
          </AmberButton>
          <GlassButton disabled={demo} onClick={() => refresh(true)}>
            <RefreshCw className="w-4 h-4" />
            بازخوانی
          </GlassButton>
        </div>
      </GlassCard>

      {demo && <GlassCard><p className="text-sm text-[var(--text-secondary)]">این پیش‌نمایش بخش کنترل OBS است؛ برای اتصال واقعی وارد حساب صاحب کانال شوید.</p></GlassCard>}
      {state?.warning && <p role="alert" className="glass-panel rounded-2xl px-4 py-3 text-sm text-[var(--accent-ink)]">{state.warning}</p>}
      {error && !demo && <p role="alert" className="glass-panel rounded-2xl px-4 py-3 text-sm">{error}</p>}
      {feedback && <p role="status" className="text-xs text-[var(--text-secondary)]">{feedback}</p>}

      <div className="grid lg:grid-cols-5 gap-4">
        <GlassCard className="lg:col-span-3 space-y-3">
          <h3 className="text-sm font-extrabold flex items-center gap-2"><Activity className="w-4 h-4 text-[var(--accent-ink)]" /> سلامت استریم</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {health.map(([name, value, Icon]) => (
              <div key={name} className="pb-kpi-tile rounded-2xl p-3 space-y-1.5">
                <small className="flex items-center gap-1.5 text-[var(--text-muted)]"><Icon className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0" />{name}</small>
                <strong className="block text-lg tabular-nums"><bdi>{value}</bdi></strong>
              </div>
            ))}
          </div>
          {(() => { const v = healthVerdict(m, connected); return v && (
            <p role="status" className={`rounded-2xl px-3.5 py-2.5 text-xs leading-6 border ${
              v.tone === 'ok' ? 'border-[var(--success)]/40 text-[var(--success)]'
              : v.tone === 'bad' ? 'border-[var(--danger)]/50 text-[var(--danger)]'
              : 'border-[var(--accent-border)] text-[var(--accent-ink)]'}`}>{v.text}</p>); })()}
          <small className="block text-[var(--text-muted)] leading-6">
            بیت‌ریت از خروجی خود OBS اندازه‌گیری می‌شود و تأخیر چت تخمینی است.
            {p?.updated_at ? ` آخرین وضعیت کانال: ${new Date(p.updated_at).toLocaleString('fa-IR')}` : ''}
            {m?.render != null || m?.encoder != null ? ` فریم ردشدهٔ رندر ${fmt(m?.render)} · انکودر ${fmt(m?.encoder)}.` : ''}
          </small>
        </GlassCard>
        <GlassCard className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold flex items-center gap-2"><Camera className="w-4 h-4 text-[var(--accent-ink)]" /> پیش‌نمایش صحنه</h3>
            <GlassButton disabled={!connected} onClick={() => setShotOn(!shotOn)}>{shotOn ? 'توقف پیش‌نمایش' : 'پیش‌نمایش زنده'}</GlassButton>
          </div>
          {shot
            ? <img src={shot} alt="پیش‌نمایش صحنهٔ فعلی OBS" className="w-full rounded-2xl border border-[var(--border-subtle)]" />
            : <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] aspect-video grid place-items-center text-xs text-[var(--text-muted)] px-4 text-center">
                {connected ? 'در حال گرفتن تصویر صحنه…' : 'بعد از اتصال OBS، تصویر صحنهٔ فعلی اینجا دیده می‌شود.'}
              </div>}
          {i?.scene && <small className="block text-[var(--text-muted)]">روی آنتن: <bdi>{i.scene}</bdi>{i.studio && i.preview ? <> · پیش‌نمایش: <bdi>{i.preview}</bdi></> : null}</small>}
        </GlassCard>
      </div>

      <GlassCard className="space-y-4">
        <h3 className="text-sm font-extrabold flex items-center gap-2"><Link2 className="w-4 h-4 text-[var(--accent-ink)]" /> اتصال به OBS</h3>
        <ol className="grid sm:grid-cols-3 gap-3 text-xs leading-6 text-[var(--text-secondary)]">
          <li className="rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-3"><strong className="text-[var(--text-primary)]">۱. در OBS</strong><br />از منوی Tools گزینهٔ WebSocket Server Settings را باز کنید، Enable را بزنید و رمز را نگه دارید. درگاه پیش‌فرض 4455 است.</li>
          <li className="rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-3"><strong className="text-[var(--text-primary)]">۲. رابط پاتوق</strong><br />با دکمهٔ زیر رابط را در همین مرورگر باز کنید؛ اگر OBS روی رایانهٔ دیگری است، لینک را همان‌جا باز کنید.</li>
          <li className="rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-3"><strong className="text-[var(--text-primary)]">۳. رمز OBS</strong><br />رمز را فقط در همان برگه بزنید و برگه را باز نگه دارید؛ بعد از اینجا یا گوشی کنترل کنید. رمز روی سرور ذخیره نمی‌شود.</li>
        </ol>
        <div className="flex flex-wrap gap-2">
          <AmberButton disabled={busy || demo} onClick={() => makeLink(true)}>{connected ? 'ساخت لینک تازه و باز کردن رابط' : 'اتصال در همین مرورگر'}</AmberButton>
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
        <small className="block text-[var(--text-muted)]">لینک و رمز را روی استریم نمایش ندهید؛ ساخت لینک تازه، لینک و اتصال قبلی را باطل می‌کند.</small>
      </GlassCard>

      {i && (
        <>
          <GlassCard className="space-y-3">
            <h3 className="text-sm font-extrabold flex items-center gap-2"><Clapperboard className="w-4 h-4 text-[var(--accent-ink)]" /> پخش و ضبط</h3>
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

          <GlassCard className="space-y-3">
            <h3 className="text-sm font-extrabold flex items-center gap-2"><Layers className="w-4 h-4 text-[var(--accent-ink)]" /> صحنه‌ها</h3>
            <div className="flex flex-wrap gap-2">
              {i.scenes.map((scene: string) => {
                const active = scene === (i.studio ? i.preview : i.scene);
                return (
                  <GlassButton key={scene} disabled={busy} aria-pressed={active}
                    className={active ? '!border-[var(--accent)] text-[var(--accent-ink)]' : ''}
                    onClick={() => send({ type: i.studio ? 'preview' : 'scene', scene })}>
                    {scene === i.scene && <CircleDot className="w-3.5 h-3.5" />}{scene}
                  </GlassButton>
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

          <GlassCard className="space-y-3">
            <h3 className="text-sm font-extrabold flex items-center gap-2"><Sparkles className="w-4 h-4 text-[var(--accent-ink)]" /> افزودن ویجت پاتوق به OBS</h3>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs flex items-center gap-2">صحنهٔ مقصد
                <select className={input} value={widgetScene} onChange={(e) => setWidgetScene(e.target.value)}>
                  {i.scenes.map((s: string) => <option key={s}>{s}</option>)}
                </select></label>
              <GlassButton onClick={() => setPage('widgets')}>ساخت یا ویرایش ویجت</GlassButton>
            </div>
            {widgets.length === 0
              ? <p className="text-xs text-[var(--text-muted)]">هنوز ویجتی نساخته‌اید؛ از بخش ویجت‌ها بسازید و بعد از همین‌جا به OBS اضافه کنید.</p>
              : <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {widgets.map((w) => (
                    <div key={w.id} className="rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-3 flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <strong className="block text-sm truncate">{w.name}</strong>
                        <small className="text-[var(--text-muted)]" dir="ltr">{w.type}</small>
                      </div>
                      <GlassButton disabled={busy || !widgetScene} onClick={() => addWidget(w)}><Plus className="w-4 h-4" /> افزودن</GlassButton>
                    </div>
                  ))}
                </div>}
            <small className="block text-[var(--text-muted)]">ویجت با اندازهٔ 1920×1080 به‌صورت Browser Source اضافه می‌شود؛ جایش را در OBS تنظیم کنید. افزودن دوباره، لینک قبلی همان ویجت را باطل می‌کند.</small>
          </GlassCard>

          <GlassCard className="space-y-3">
            <h3 className="text-sm font-extrabold flex items-center gap-2"><Volume2 className="w-4 h-4 text-[var(--accent-ink)]" /> منابع صحنه و میکسر</h3>
            <div className="space-y-2">
              {[...i.items, ...i.mixer].map((s: any) => (
                <div key={s.id ?? s.name} className="rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-3 flex flex-wrap gap-2 items-center">
                  <strong className="break-all text-sm flex-1 min-w-32">{s.name}</strong>
                  {s.id != null && <>
                    {btn(s.visible ? 'پنهان کردن' : 'نمایش منبع', 'item', { item: s.id, scene: i.scene, on: !s.visible }, false, !!s.visible)}
                    {btn(s.locked ? 'باز کردن قفل' : 'قفل منبع', 'lock', { item: s.id, scene: i.scene, on: !s.locked }, false, !!s.locked)}
                  </>}
                  {s.mute != null && btn(s.mute ? 'وصل صدا' : 'قطع صدا', 'mute', { source: s.name, on: !s.mute }, false, !!s.mute)}
                  {s.volume != null && (
                    <label className="text-xs flex items-center gap-2">صدا · {fmt(s.volume)}٪
                      <input key={s.volume} type="range" defaultValue={s.volume} aria-label={`صدای ${s.name}`}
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

      {!i && connected && !demo && (
        <GlassCard><p className="text-sm text-[var(--text-secondary)] flex items-center gap-2"><Video className="w-4 h-4" /> OBS متصل است؛ در حال خواندن صحنه‌ها و منابع…</p></GlassCard>
      )}
    </div>
  );
}
