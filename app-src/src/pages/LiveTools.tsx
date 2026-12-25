import { SurfaceState } from '../components/ui/SurfaceState';
import React, { useEffect, useRef, useState } from 'react';
import { requestApi } from '../api/client';
import { usePatogh } from '../context/PatoghContext';
import { AmberButton, GlassButton, GlassCard, StatusBadge } from '../components/ui/GlassPrimitives';
import { formatFaNumber } from '../utils/formatters';

export function WidgetStudio() {
  const { widgets } = usePatogh();
  return <GlassCard className="space-y-4">
    <div className="pb-card-head">
      <h2>ویجت‌های OBS</h2>
      <a href="/widgets/" className="amber-cta min-h-[38px] px-4 py-2 rounded-full font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap">باز کردن ویرایشگر ویجت‌ها</a>
    </div>
    <p className="pb-card-sub">در ویرایشگر، ویجت بسازید، پیش‌نمایش را ببینید و لینک Browser Source را بگیرید.</p>
    {!widgets.length && <SurfaceState compact title="هنوز ویجتی ساخته نشده است." />}
    {widgets.map(w => <div key={w.id} className="glass-panel flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
      <bdi className="min-w-0 truncate font-bold text-[var(--text-primary)]">{w.name}</bdi>
      <StatusBadge tone={w.enabled ? 'success' : 'muted'}>{w.enabled ? 'فعال' : 'غیرفعال'}</StatusBadge>
    </div>)}
  </GlassCard>;
}

type Song = { id: number; title: string; requested_by: string };
type View = { enabled: boolean; current: Song | null; paused: boolean; queue: Song[]; player: {active: boolean} };

export function LiveSongs() {
  const { showToast } = usePatogh();
  const [view, setView] = useState<View>();
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const serial = useRef(0);
  const saving = useRef(false);

  async function load() {
    if (saving.current) return;
    const ticket = ++serial.current;
    const res = await requestApi<View>('/api/songs');
    if (ticket !== serial.current) return;
    if (!res.ok || !Array.isArray(res.data?.queue)) {
      setError(res.error || 'دریافت صف آهنگ انجام نشد.');
      return;
    }
    setView(res.data!);
    setError('');
  }
  useEffect(() => {
    void load();
    const timer = setInterval(() => { if (!document.hidden) void load(); }, 15000);
    return () => { clearInterval(timer); serial.current++; };
  }, []);

  async function submit(path: string, body: object) {
    if (saving.current) return;
    saving.current = true;
    serial.current++;
    setBusy(true);
    const res = await requestApi<any>('/api/songs' + path, { method: 'POST', body: JSON.stringify(body) });
    saving.current = false;
    setBusy(false);
    if (!res.ok || !res.data?.ok) {
      showToast(res.error || 'تغییر صف آهنگ انجام نشد.', 'error');
      return;
    }
    if (!path) setQuery('');
    if (res.data.view) setView(res.data.view);
    else await load();
    showToast('صف آهنگ به‌روز شد.', 'success');
  }
  return <div className="space-y-5">
    {error && <SurfaceState kind="error" title={error} onAction={load} />}
    {!view && !error && <SurfaceState compact kind="loading" title="در حال دریافت صف آهنگ…"/>}
    {view && <>
      <GlassCard className="space-y-4">
        <div className="pb-card-head">
          <h2>پخش آهنگ</h2>
          <StatusBadge tone={!view.enabled ? 'muted' : view.player?.active ? 'success' : 'danger'}>
            {!view.enabled ? 'غیرفعال' : view.player?.active ? 'پخش‌کننده متصل' : 'پخش‌کننده جدا'}
          </StatusBadge>
        </div>
        <p className="pb-card-sub">{!view.enabled ? 'صف آهنگ برای این کانال غیرفعال است.' :
          view.player?.active ? 'پخش‌کننده متصل است.' : 'پخش‌کننده متصل نیست. برای شنیدن آهنگ، صف آهنگ را در سایت باز کنید.'}</p>
        <bdi className="block font-bold text-[var(--accent-ink)]">{view.current?.title || 'آهنگی برای پخش نیست'}</bdi>
        <fieldset disabled={busy || !view.enabled} className="space-y-4 min-w-0">
          {view.current && <div className="flex flex-wrap gap-2">
            <GlassButton onClick={() => submit('/control', { action: view.paused ? 'resume' : 'pause' })}>{view.paused ? 'ادامهٔ پخش' : 'مکث'}</GlassButton>
            <GlassButton onClick={() => submit('/control', { action: 'skip' })}>آهنگ بعدی</GlassButton>
          </div>}
          <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); if (query.trim()) void submit('', { query: query.trim() }); }}>
            <input value={query} dir="auto" maxLength={200} aria-label="نام یا لینک آهنگ" onChange={e => setQuery(e.target.value)}
              className="glass-input min-w-0 flex-auto min-h-[38px] px-4 py-2" placeholder="نام یا لینک آهنگ" />
            <AmberButton type="submit" disabled={!query.trim()}>{busy ? 'در حال ثبت…' : 'افزودن به صف'}</AmberButton>
          </form>
        </fieldset>
      </GlassCard>
      <GlassCard className="space-y-3">
        <div className="pb-card-head">
          <h2>صف انتظار</h2>
          <StatusBadge tone="accent">{formatFaNumber(view.queue.length)} آهنگ</StatusBadge>
        </div>
        {!view.queue.length && <SurfaceState compact title="صف انتظار خالی است." />}
        {view.queue.map((song, index) => <div key={song.id} className="glass-panel flex flex-wrap items-center gap-2 px-3.5 py-2.5">
          <div className="flex-1 min-w-0"><bdi className="font-bold text-[var(--text-primary)]">{song.title}</bdi><p className="text-xs text-[var(--text-muted)]"><bdi>{song.requested_by}</bdi></p></div>
          {index > 0 && <GlassButton disabled={busy || !view.enabled} onClick={() => {
            const ids = view.queue.map(s => s.id);
            [ids[index], ids[index - 1]] = [ids[index - 1], ids[index]];
            return submit('/reorder', { ids });
          }}>بالاتر</GlassButton>}
          <button type="button" className="pb-btn-danger" disabled={busy || !view.enabled} onClick={() => submit('/' + song.id + '/remove', {})}>حذف</button>
        </div>)}
      </GlassCard>
    </>}
  </div>;
}
