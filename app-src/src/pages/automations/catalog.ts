import { requestApi } from '../../api/client';
import type { Flow } from './FlowEditor';

export type Recipe = { key: string; description: string; flow: Flow };
export type Library = {
  recipes: Recipe[];
  items: Flow[];
  obs: boolean;
  telegram: boolean;
  donofa: boolean;
  reymit: boolean;
};
export type Trace = { label: string; ok: boolean; note?: string | number; reason?: string; amount?: number };
export type Run = { id: number; status: string; created: number; trace: Trace[] };
export const statusText: Record<string, string> = {
  queued: 'در صف',
  sending: 'در حال ارسال',
  skipped: 'شرط برقرار نبود',
  failed: 'ناموفق',
  done: 'انجام شد',
  duplicate: 'تکراری',
};
export const root = '/api/automations/flows';
export async function api<T>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST') {
  const r = await requestApi<T>(path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  if (!r.ok || !r.data) throw Error(r.error || 'سرور پاسخی برنگرداند.');
  return r.data;
}
export const getLibrary = () => api<Library>(root);
export function config(f: Flow): Flow {
  const { last, recipe, on, count, hasKey, size, requestKey, version, ...body } = f;
  return { ...body, name: f.name.trim() };
}
export function verify(saved: Flow, expected: Flow) {
  // Validate every submitted field after the independent read, allowing
  // server-added defaults and runtime state.
  const actual = config(saved);
  const ok = Object.entries(config(expected)).every(
    ([k, v]) => v === undefined || JSON.stringify(actual[k]) === JSON.stringify(v),
  );
  if (!ok) throw Error('نسخهٔ خوانده‌شده از سرور با ویرایش شما یکی نیست. تغییرها را دوباره بررسی کنید.');
}
export function needsHook(f: Flow) {
  return (
    ['raid', 'webhook'].includes(f.trigger.type) ||
    (f.trigger.type === 'donation' && ['all', 'foreign'].includes(f.trigger.provider || 'all'))
  );
}
export function warnings(f: Flow, lib: Library) {
  const t = f.trigger;
  const kinds = f.actions.flatMap((a) => (a.type === 'random' ? a.choices.map((x) => x.type) : [a.type]));
  const tips: string[] = [];
  if (
    !lib.obs &&
    (kinds.some((k) => ['scene', 'source', 'filter', 'volume', 'mute', 'record', 'hotkey', 'saveReplay', 'obsText'].includes(k)) ||
      ['scene', 'obs'].includes(t.type))
  )
    tips.push('رابط OBS قطع است.');
  if (!lib.telegram && kinds.includes('telegram')) tips.push('تلگرام متصل نیست.');
  if (kinds.some((k) => ['image', 'gif', 'sound', 'tts', 'text'].includes(k)))
    tips.push('پخش از منبع ریدیم در OBS');
  if (['raid', 'webhook'].includes(t.type) && !f.hasKey)
    tips.push(
      t.type === 'raid' ? 'رید مستقیم در دسترس نیست. وب‌هوک وصل کنید.' : 'هنوز کلید وب‌هوک نساخته‌اید.',
    );
  if (t.type === 'donation') {
    const p = t.provider || 'all';
    if (p === 'foreign' && !f.hasKey) tips.push('ورودی ارزی به وب‌هوک نیاز دارد.');
    if (
      (p === 'donofa' && !lib.donofa) ||
      (p === 'reymit' && !lib.reymit) ||
      (p === 'all' && !lib.donofa && !lib.reymit && !f.hasKey)
    )
      tips.push('منبع حمایت متصل نیست.');
  }
  if (f.on === false) tips.push('سوییچ خاموش است. برای ادامه وضعیت را بازنشانی کنید.');
  return tips;
}
export function stamp(at: number) {
  return new Date(at).toLocaleString('fa-IR', {
    timeZone: 'Asia/Tehran',
    dateStyle: 'short',
    timeStyle: 'short',
  });
}
export function download(template: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(template, null, 2)], { type: 'application/json' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = 'patogh-flow.json';
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
