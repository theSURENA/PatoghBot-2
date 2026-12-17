import { SurfaceState } from '../components/ui/SurfaceState';
import React, { useEffect, useRef, useState } from 'react';
import { requestApi } from '../api/client';
import { usePatogh } from '../context/PatoghContext';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';
import { formatFaNumber } from '../utils/formatters';

export function WidgetStudio() {
  const { widgets } = usePatogh();
  return <GlassCard className="space-y-4">
    <h2 className="font-bold">ویجت‌های OBS</h2>
    <p className="text-sm">در ویرایشگر، ویجت بسازید، پیش‌نمایش را ببینید و لینک Browser Source را بگیرید.</p>
    <a href="/widgets/" className="amber-cta inline-flex rounded-full px-5 py-3 font-bold">باز کردن ویرایشگر ویجت‌ها</a>
    {widgets.map(w => <div key={w.id} className="flex justify-between gap-3 border-t border-white/10 pt-3">
      <bdi>{w.name}</bdi><span>{w.enabled ? 'فعال' : 'غیرفعال'}</span>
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
  return <div className="space-y-4">
    {error && <div role="alert">{error} <GlassButton onClick={load}>تلاش دوباره</GlassButton></div>}
    {!view && !error && <SurfaceState compact kind="loading" title="در حال دریافت صف آهنگ…"/>}
    {view && <>
      <GlassCard className="space-y-4">
        <h2 className="font-bold">پخش آهنگ</h2>
        <p className="text-sm">{!view.enabled ? 'صف آهنگ برای این کانال غیرفعال است.' :
          view.player?.active ? 'پخش‌کننده متصل است.' : 'پخش‌کننده متصل نیست. برای شنیدن آهنگ، صف آهنگ را در سایت باز کنید.'}</p>
        <bdi className="block font-bold text-[var(--accent-ink)]">{view.current?.title || 'آهنگی برای پخش نیست'}</bdi>
        <fieldset disabled={busy || !view.enabled} className="space-y-4 min-w-0">
          {view.current && <div className="flex flex-wrap gap-2">
            <GlassButton onClick={() => submit('/control', { action: view.paused ? 'resume' : 'pause' })}>{view.paused ? 'ادامهٔ پخش' : 'مکث'}</GlassButton>
            <GlassButton onClick={() => submit('/control', { action: 'skip' })}>آهنگ بعدی</GlassButton>
          </div>}
          <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); if (query.trim()) void submit('', { query: query.trim() }); }}>
            <input value={query} dir="auto" maxLength={200} aria-label="نام یا لینک آهنگ" onChange={e => setQuery(e.target.value)}
              className="glass-input min-w-0 flex-auto px-4 py-2 rounded-xl" placeholder="نام یا لینک آهنگ" />
            <AmberButton type="submit" disabled={!query.trim()}>{busy ? 'در حال ثبت…' : 'افزودن به صف'}</AmberButton>
          </form>
        </fieldset>
      </GlassCard>
      <GlassCard className="space-y-3">
        <h2 className="font-bold">صف انتظار ({formatFaNumber(view.queue.length)})</h2>
        {!view.queue.length && <p className="text-sm">صف انتظار خالی است.</p>}
        {view.queue.map((song, index) => <div key={song.id} className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
          <div className="flex-1 min-w-0"><bdi>{song.title}</bdi><p className="text-xs"><bdi>{song.requested_by}</bdi></p></div>
          {index > 0 && <GlassButton disabled={busy || !view.enabled} onClick={() => {
            const ids = view.queue.map(s => s.id);
            [ids[index], ids[index - 1]] = [ids[index - 1], ids[index]];
            return submit('/reorder', { ids });
          }}>بالاتر</GlassButton>}
          <GlassButton disabled={busy || !view.enabled} onClick={() => submit('/' + song.id + '/remove', {})}>حذف</GlassButton>
        </div>)}
      </GlassCard>
    </>}
  </div>;
}
