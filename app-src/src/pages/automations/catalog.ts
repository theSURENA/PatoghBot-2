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
// Preview/test mode: every automation screen stays open with local fictional
// data. Nothing here touches a real channel or the server.
const demoMode = () => { try { return localStorage.getItem('patogh_demo_session') === '1'; } catch { return false; } };
const demoFlow = (id: number, name: string, type: string, text: string): Flow => ({
  id, name, enabled: true, on: true, count: id * 3, size: 0, hasKey: false,
  trigger: { type, text }, actions: [{ type: 'chat', text: 'درود {user}، خوش آمدی به پاتوق!' }],
});
let demoItems: Flow[] = [
  { ...demoFlow(1, 'جشن دونیت نمایشی', 'donation', ''), trigger: { type: 'donation', provider: 'all' }, actions: [{ type: 'text', text: 'سپاس {name} بابت {amount} تومان' }] },
  demoFlow(2, 'پاسخ فرمان نمایشی', 'command', '!درود'),
  demoFlow(3, 'شروع پخش نمایشی', 'live', ''),
];
const demoRecipes: Recipe[] = [
  ['welcome-donation','با هر حمایت دونوفا، ریمیت یا حمایت ارزی، در چت از حامی با نام و مبلغ تشکر کن. متن و حداقل مبلغ قابل ویرایش‌اند.',{ ...demoFlow(0,'تشکر دونیت در چت','donation',''), trigger: { type: 'donation', provider: 'all' }, actions: [{ type: 'chat', text: '{name} عزیز، ممنون بابت حمایت {amount} تومانی‌ات! 💚' }] }],
  ['first-message','خوش‌آمد اولین پیام',demoFlow(0,'خوش‌آمد تازه‌وارد','first','')],
  ['live-start','اعلان شروع پخش',demoFlow(0,'شروع پخش','live','')],
  ['follow-thanks','تشکر از فالو',demoFlow(0,'تشکر از فالو','follow','')],
  ['raid-welcome','خوش‌آمد رید',demoFlow(0,'خوش‌آمد رید','raid','')],
  ['song-change','اعلان تغییر آهنگ',demoFlow(0,'تغییر آهنگ','song','')],
].map(([key,description,flow]:any)=>({key,description,flow:{...flow,id:undefined}}));
let demoNextId = 100, demoRun = 0;
const clone = (v:any)=>JSON.parse(JSON.stringify(v));
async function demoApi<T>(path: string, body: any, method: string): Promise<T> {
  const id = Number(path.match(/\/flows\/(\d+)/)?.[1] || 0);
  if (path === root && method === 'GET')
    return clone({ items: demoItems, recipes: demoRecipes, obs: true, telegram: true, donofa: true, reymit: true }) as T;
  if (path === root && method === 'POST') {
    const existing = demoItems.find((x) => x.id === body.id || (body.fromRecipe && x.recipe === body.fromRecipe));
    if (!body.id && existing) return { id: existing.id } as T;
    const saved = { ...clone(body), recipe: body.fromRecipe || existing?.recipe, id: body.id || demoNextId++, on: true, count: 0, size: 0, hasKey: false };
    demoItems = [...demoItems.filter((x) => x.id !== saved.id), saved];
    return { id: saved.id } as T;
  }
  if (path.startsWith(root + '/recipes/')) {
    const recipe = demoRecipes.find((r) => r.key === path.split('/').pop());
    const existing = demoItems.find((x) => x.recipe && x.recipe === recipe?.key);
    if (existing) return { id: existing.id } as T;
    const saved = { ...clone(recipe?.flow || demoFlow(0,'قالب نمایشی','manual','')), id: demoNextId++, recipe: recipe?.key, on: true, count: 0, size: 0 };
    demoItems = [...demoItems, saved];
    return { id: saved.id } as T;
  }
  if (path === root + '/import') return { draft: { ...clone(body), id: undefined, enabled: false } } as T;
  if (path === root + '/preview')
    return { trace: (body?.draft?.actions || []).map((a:any)=>({ label: a.type, ok: true, note: 'پیش‌نمایش نمایشی' })) } as T;
  if (path === '/api/automations/buttons' || path.endsWith('/test')) return { run: ++demoRun } as T;
  if (path.endsWith('/log'))
    return { items: [{ id: Math.max(demoRun,1), status: 'done', created: Date.now(), trace: [{ label: 'chat', ok: true, note: 'اجرای نمایشی' }] }] } as T;
  if (path.endsWith('/export')) return clone(demoItems.find((x)=>x.id===id) || {}) as T;
  if (path.endsWith('/key')) { demoItems = demoItems.map((x)=>x.id===id?{...x,hasKey:true}:x); return { key: 'demo-preview-key' } as T; }
  if (path.endsWith('/reset')) { demoItems = demoItems.map((x)=>x.id===id?{...x,count:0,size:0,on:true}:x); return {} as T; }
  if (method === 'DELETE') { demoItems = demoItems.filter((x)=>x.id!==id); return {} as T; }
  return {} as T;
}
export async function api<T>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST') {
  if (demoMode()) return demoApi<T>(path, body, method);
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
    // Settings-level thank-you already stands down when a donation chat flow
    // queues a reply. Independent custom chat flows can still overlap.
    if (kinds.includes('chat') && lib.items.some((other) =>
      other.id !== f.id && other.enabled && other.on !== false && other.trigger.type === 'donation'
      && (p === 'all' || (other.trigger.provider || 'all') === 'all' || other.trigger.provider === p)
      && other.actions.some((a) => a.type === 'chat' || (a.type === 'random' && a.choices.some((x) => x.type === 'chat'))),
    )) tips.push('فلوی دونیت دیگری هم پیام چت دارد. برای جلوگیری از پاسخ تکراری، فلوی هم‌پوشان را بررسی کنید.');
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
