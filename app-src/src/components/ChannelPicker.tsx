import { SurfaceState } from '../components/ui/SurfaceState';
import { useState } from 'react';
import { requestApi } from '../api/client';
import { usePatogh } from '../context/PatoghContext';

type Channel = { slug: string; is_live?: boolean };
type Options = { items: Channel[]; own_channel?: Channel };

export function ChannelPicker() {
  const { session, switchToModeratedChannel } = usePatogh();
  const [options, setOptions] = useState<Options>();
  const [error, setError] = useState('');
  if (session.isDemo || session.role === 'admin') return null;
  return <details className="p-2 text-sm" onToggle={async e => {
    if (!e.currentTarget.open) return;
    setOptions(undefined);
    setError('');
    const result = await requestApi<Options>('/api/moderator/channels');
    if (result.data?.items) setOptions(result.data);
    else setError(result.error || 'دریافت کانال‌ها انجام نشد.');
  }}>
    <summary className="cursor-pointer text-[var(--accent-ink)]">حالت مادریتوری استریمر</summary>
    <div className="grid gap-2 py-2 max-h-52 overflow-auto">
      {!options && (error || <SurfaceState compact kind="loading" title="در حال دریافت…"/>)}
      {session.role === 'moderator' && options?.own_channel &&
        <button onClick={() => switchToModeratedChannel(options.own_channel!.slug)}>بازگشت به کانال خودم</button>}
      {options?.items.length === 0 && 'هنوز به کانالی اضافه نشده‌اید.'}
      {options?.items.map(c => <button className="glass-btn rounded-xl p-2" key={c.slug}
        disabled={session.channel === c.slug} onClick={() => switchToModeratedChannel(c.slug)}>
        <bdi>{c.slug}</bdi> {c.is_live && '· زنده'} {session.channel === c.slug && '· فعال'}
      </button>)}
    </div>
  </details>;
}
