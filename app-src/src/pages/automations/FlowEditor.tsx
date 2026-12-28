import React, { useId, useState } from 'react';
import { SegmentedTabs } from '../../components/ui/GlassPrimitives';
export const events: Record<string, string> = {
  manual: 'دکمهٔ دستی',
  command: 'فرمان چت',
  keyword: 'کلمهٔ کلیدی',
  exact: 'پیام دقیق',
  regex: 'عبارت منظم',
  chat: 'هر پیام',
  first: 'اولین پیام بیننده',
  link: 'پیام دارای لینک',
  donation: 'دونیت',
  redeem: 'ریدیم چنل‌پوینت',
  follow: 'فالو',
  sub: 'اشتراک',
  renew: 'تمدید اشتراک',
  gift: 'اشتراک هدیه',
  kicks: 'هدیهٔ Kicks',
  raid: 'رید با وب‌هوک',
  live: 'شروع پخش',
  offline: 'پایان پخش',
  scene: 'تغییر صحنهٔ OBS',
  obs: 'وضعیت OBS',
  song: 'تغییر آهنگ',
  timer: 'تایمر تکراری',
  daily: 'ساعت روزانه',
  webhook: 'وب‌هوک ورودی',
};
export const steps: Record<string, string> = {
  chat: 'پیام در چت',
  text: 'متن روی اورلی',
  sound: 'پخش صدا',
  image: 'تصویر روی اورلی',
  gif: 'گیف روی اورلی',
  tts: 'گفتار فارسی',
  points: 'تغییر سکه و پوینت',
  raffle: 'شروع قرعه‌کشی',
  poll: 'شروع نظرسنجی',
  title: 'تغییر عنوان',
  game: 'تغییر بازی',
  skip: 'آهنگ بعدی',
  pause: 'مکث آهنگ',
  resume:'ادامهٔ آهنگ',
  queue: 'افزودن آهنگ',
  telegram: 'پیام تلگرام',
  webhook: 'وب‌هوک خروجی',
  scene: 'تغییر صحنهٔ OBS',
  source: 'نمایش منبع OBS',
  filter: 'فیلتر OBS',
  volume: 'بلندی صدا در OBS',
  mute: 'قطع صدا در OBS',
  obsText: 'متن منبع OBS',
  record: 'ضبط OBS',
  hotkey: 'میانبر OBS',
  saveReplay: 'ذخیره بازپخش OBS',
  delay: 'تأخیر',
  random: 'انتخاب تصادفی',
  flow: 'تغییر وضعیت فلوی دیگر',
  add: 'افزودن به فهرست',
  remove: 'حذف از فهرست',
  draw: 'انتخاب از فهرست',
  switch: 'سوییچ اجرا',
  reset: 'بازنشانی وضعیت',
};
const ops = {
  and: 'همهٔ شرط‌ها',
  or: 'یکی از شرط‌ها',
  not: 'نقیض شرط',
  role: 'نقش کاربر',
  grant: 'دسترسی ماد',
  time: 'بازهٔ ساعت تهران',
  chance: 'احتمال',
  member: 'عضو فهرست',
  number: 'مقایسهٔ عددی',
};
const fields = {
  amount: 'مبلغ',
  viewers: 'بیننده',
  count: 'شمارنده',
  length: 'طول پیام',
  points: 'موجودی سکه',
};
const limits = {
  target: 'اجرا پس از چند رویداد',
  cooldown: 'فاصلهٔ همه (ثانیه)',
  perUser: 'فاصلهٔ هر نفر (ثانیه)',
  minute: 'سقف در دقیقه',
  hour: 'سقف در ساعت',
  session: 'سقف در جلسه',
};
const roles = {
  moderator: 'ماد و استریمر',
  broadcaster: 'فقط استریمر',
  vip: 'ویژه و بالاتر',
  subscriber: 'مشترک و بالاتر',
  og: 'قدیمی',
};
const providers = { all: 'همهٔ منابع', donofa: 'دونفا', reymit: 'ریمیت', foreign: 'ارزی با وب‌هوک' };
export const fa = (n: number) => n.toLocaleString('fa-IR');
type NodeData = { type?: string; op?: string; [key: string]: any };
export type Flow = {
  name: string;
  enabled: boolean;
  trigger: NodeData;
  actions: NodeData[];
  condition?: NodeData;
  id?: number;
  [key: string]: any;
};
type Edit = { v: NodeData; set: (value: NodeData) => void };
function inputs({ v, set }: Edit) {
  const patch = (k: string, x: any) => set({ ...v, [k]: x });
  function select(label: string, key: string, items: Record<string, string>, choose?: (val: string) => void) {
    return (
      <label>
        {label}
        <select
          value={v[key] ?? ''}
          onChange={(e) => (choose ? choose(e.target.value) : patch(key, e.target.value))}
        >
          {Object.entries(items).map(([k, name]) => (
            <option key={k} value={k}>
              {name}
            </option>
          ))}
        </select>
      </label>
    );
  }
  function field(label: string, key: string, kind = 'text', hint = '') {
    return (
      <label>
        {label}
        {kind === 'area' ? (
          <textarea
            rows={3}
            placeholder={hint}
            value={v[key] ?? ''}
            onChange={(e) => patch(key, e.target.value)}
          />
        ) : (
          <input
            type={kind}
            dir={kind === 'text' && !['command', 'regex'].includes(v.type) ? 'auto' : 'ltr'}
            placeholder={hint}
            value={v[key] ?? (kind === 'number' ? 0 : '')}
            onChange={(e) => patch(key, kind === 'number' ? Number(e.target.value) : e.target.value)}
          />
        )}
      </label>
    );
  }
  function toggle(label, key) {
    return (
      <label className="fl-check">
        <input type="checkbox" checked={!!v[key]} onChange={(e) => patch(key, e.target.checked)} />
        {label}
      </label>
    );
  }
  return { patch, select, field, toggle };
}
const Destinations = React.createContext<Flow[]>([]);
const role = () => ({ op: 'role', role: 'moderator' });

export function defaultCondition(op: string): NodeData {
  return { op, ...(op === 'number' ? { compare: '>=', field: 'amount', value: 1000 }
    : op === 'time' ? { from: '18:00', to: '23:00' }
    : op === 'role' ? role()
    : op === 'grant' ? { grant: 'edit_commands' }
    : op === 'chance' ? { value: 50 }
    : op === 'member' ? {} : { items: [role()] }) };
}
// Plain-Persian one-liner for a condition tree: node + panel summary.
export function describeCondition(v: NodeData | null | undefined): string {
  if (!v) return 'بدون شرط؛ همیشه اجرا می‌شود';
  switch (v.op) {
    case 'and': return (v.items || []).map(describeCondition).join(' و ');
    case 'or': return (v.items || []).map(describeCondition).join(' یا ');
    case 'not': return 'نقیضِ (' + describeCondition(v.items?.[0]) + ')';
    case 'role': return 'نقش کاربر «' + (roles[v.role] || v.role || '—') + '» باشد';
    case 'grant': return 'کاربر مجوز «' + (v.grant === 'manage_raffle' ? 'مدیریت قرعه' : 'ویرایش فرمان‌ها') + '» داشته باشد';
    case 'time': return 'ساعت تهران بین ' + (v.from || '—') + ' تا ' + (v.to || '—') + ' باشد';
    case 'chance': return 'با احتمال ' + fa(v.value ?? 50) + '٪';
    case 'member': return 'کاربر عضو فهرست این فلو باشد';
    case 'number': {
      const cmp = { '>=': 'حداقل', '<=': 'حداکثر', '=': 'برابر', '!=': 'نابرابر با', '>': 'بیشتر از', '<': 'کمتر از' }[v.compare] || v.compare;
      return (fields[v.field] || v.field) + ' ' + cmp + ' ' + fa(v.value ?? 0) + ' باشد';
    }
    default: return ops[v.op] || 'شرط';
  }
}
const CONDITION_PRESETS: Array<[string, string]> = [
  ['role', 'فقط ماد و استریمر'], ['number', 'مبلغ یا عدد حداقل'],
  ['chance', 'احتمال درصدی'], ['time', 'بازهٔ ساعت تهران'],
  ['member', 'عضو فهرست'], ['grant', 'مجوز ماد'],
];
function Condition({ v, set, depth = 0 }: Edit & { depth?: number }) {
  const { patch, select, field } = inputs({ v, set });
  const [addOp, setAddOp] = useState('role');
  const tabsId = useId();
  const group = ['and', 'or', 'not'].includes(v.op);
  const items: NodeData[] = v.items || [];
  const setItems = (next: NodeData[]) => patch('items', next);
  const moveChild = (i: number, j: number) => {
    const next = items.slice();
    next.splice(j, 0, next.splice(i, 1)[0]);
    setItems(next);
  };
  return (
    <div className={'fl-set fl-cond' + (group ? ' fl-cond-group' : '')}>
      <div className="fl-cond-head">
        <span className="fl-if-badge">{depth === 0 ? 'اگر' : 'زیرشرط'}</span>
        <p className="fl-cond-summary">{describeCondition(v)}</p>
      </div>
      {depth < 5 && (
        <SegmentedTabs
          layoutId={'flow-cond-kind-' + tabsId}
          ariaLabel="نوع شرط"
          value={group ? v.op : 'leaf'}
          onChange={(kind) => {
            if (kind === 'leaf') return;
            // Wrapping keeps the current condition as first child.
            set({ op: kind, items: group ? items : [v] });
          }}
          items={[
            { id: 'leaf', label: 'یک شرط' },
            { id: 'and', label: 'همه با هم (و)' },
            { id: 'or', label: 'یکی کافی است (یا)' },
            { id: 'not', label: 'نقیض (نه)' },
          ]}
        />
      )}
      {!group && select('شرط', 'op', Object.fromEntries(Object.entries(ops).slice(3)),
        (op) => set(defaultCondition(op)))}
      {group && (
        <>
          <p className="fl-cond-hint">
            {v.op === 'and' ? 'همهٔ زیرشرط‌ها باید درست باشند تا مراحل اجرا شوند.'
              : v.op === 'or' ? 'درست بودن یکی از زیرشرط‌ها برای اجرا کافی است.'
              : 'مراحل فقط وقتی اجرا می‌شوند که زیرشرط نادرست باشد.'}
          </p>
          {items.map((child, i) => (
            <div key={i} className="fl-cond-child">
              <Condition v={child} depth={depth + 1}
                set={(next) => setItems(items.map((x, j) => (i === j ? next : x)))} />
              <div className="fl-row fl-cond-tools">
                {i > 0 && <button type="button" onClick={() => moveChild(i, i - 1)}>↑ بالاتر</button>}
                {i < items.length - 1 && <button type="button" onClick={() => moveChild(i, i + 1)}>↓ پایین‌تر</button>}
                {v.op !== 'not' && items.length < 16 && (
                  <button type="button" onClick={() => setItems([...items.slice(0, i + 1), structuredClone(child), ...items.slice(i + 1)])}>تکثیر زیرشرط</button>
                )}
                {items.length > 1 && (
                  <button type="button" className="fl-danger" onClick={() => setItems(items.filter((_, j) => j !== i))}>حذف زیرشرط</button>
                )}
              </div>
            </div>
          ))}
          {v.op !== 'not' && depth < 5 && items.length < 16 && (
            <div className="fl-row fl-cond-add">
              <select aria-label="نوع زیرشرط تازه" value={addOp} onChange={(e) => setAddOp(e.target.value)}>
                {Object.entries(ops).slice(3).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
              </select>
              <button type="button" onClick={() => setItems([...items, defaultCondition(addOp)])}>＋ افزودن زیرشرط</button>
            </div>
          )}
        </>
      )}
      {v.op === 'number' && (
        <>
          {select('فیلد', 'field', fields)}
          {select('مقایسه', 'compare', {
            '>=': 'حداقل (≥)', '<=': 'حداکثر (≤)', '=': 'برابر (=)',
            '!=': 'نابرابر (≠)', '>': 'بیشتر (>)', '<': 'کمتر (<)',
          })}
          {field('مقدار', 'value', 'number')}
          <p className="fl-cond-hint">مبلغ برای حمایت، بیننده برای رید، شمارنده برای تعداد اجرای همین فلو و طول پیام برای فرمان و کلمهٔ کلیدی کاربرد دارد.</p>
        </>
      )}
      {v.op === 'role' && (
        <>
          {select('نقش', 'role', roles)}
          <p className="fl-cond-hint">نقش بالاتر هم قبول است؛ مثلاً «مشترک و بالاتر» ماد و استریمر را هم شامل می‌شود.</p>
        </>
      )}
      {v.op === 'time' && (
        <>
          {field('از', 'from', 'time')}
          {field('تا', 'to', 'time')}
          <p className="fl-cond-hint">به وقت تهران سنجیده می‌شود؛ بازه‌ای که از نیمه‌شب رد شود هم درست کار می‌کند.</p>
        </>
      )}
      {v.op === 'grant' && select('مجوز لازم', 'grant', { edit_commands: 'ویرایش فرمان‌ها', manage_raffle: 'مدیریت قرعه' })}
      {v.op === 'chance' && (
        <>
          <label>
            درصد احتمال اجرا · {fa(v.value ?? 50)}٪
            <input type="range" min={1} max={100} value={v.value ?? 50}
              onChange={(e) => patch('value', Number(e.target.value))} />
          </label>
          {field('درصد دقیق', 'value', 'number')}
          <p className="fl-cond-hint">هر بار که رویداد رخ دهد قرعهٔ تازه‌ای کشیده می‌شود؛ ۱۰۰ یعنی همیشه و ۱ یعنی تقریباً هیچ‌وقت.</p>
        </>
      )}
      {v.op === 'member' && (
        <p className="fl-cond-hint">فهرست همین فلو با مرحله‌های «افزودن به فهرست» و «حذف از فهرست» پر و خالی می‌شود؛ این شرط عضویت کاربرِ رویداد را در همان فهرست می‌سنجد.</p>
      )}
    </div>
  );
}
function Trigger(props: Edit) {
  const { field, select } = inputs(props),
    { v, set } = props,
    t = v.type;
  return (
    <>
      {select('نوع رویداد', 'type', events, (type) =>
        set({
          type,
          ...(type === 'timer'
            ? { interval: 1200 }
            : type === 'daily'
              ? { at: '20:00' }
              : type === 'command'
                ? { text: '!درود' }
                : {}),
        }),
      )}
      {['command', 'keyword', 'exact', 'regex', 'scene', 'obs'].includes(t) &&
        field(
          t === 'command'
            ? 'فرمان همراه پیشوند'
            : t === 'regex'
              ? 'الگوی RE2'
              : t === 'scene' || t === 'obs'
                ? 'نام یا وضعیت مشخص (اختیاری)'
                : 'متن',
          'text',
        )}
      {t === 'donation' && (
        <>
          {select('منبع حمایت', 'provider', providers)}
          {field('حداقل مبلغ به تومان', 'minimum', 'number')}
        </>
      )}
      {t === 'redeem' && field('عنوان یا شناسهٔ جایزه (خالی برای همه)', 'reward')}
      {t === 'kicks' && field('حداقل تعداد Kicks','minimum','number')}
      {t === 'gift' && field('حداقل تعداد اشتراک هدیه','minimum','number')}
      {['sub','renew'].includes(t) && field('حداقل مدت اشتراک به ماه','minimum','number')}
      {t === 'redeem' && field('حداقل هزینهٔ چنل‌پوینت','minimum','number')}
      {t === 'raid' && field('حداقل تعداد بیننده', 'minimum', 'number')}
      {t === 'timer' && field('هر چند ثانیه (حداقل ۱۰)', 'interval', 'number')}
      {t === 'daily' && field('زمان به وقت تهران', 'at', 'time')}
      {['daily', 'timer'].includes(t) &&
        field('پس از چند ثانیه سکوت چت ارسال نشود؟ صفر یعنی همیشه', 'quiet', 'number')}
      {['raid', 'webhook'].includes(t) || (t === 'donation' && v.provider === 'foreign') ? (
        <p>
          این رویداد به اتصال فرستندهٔ معتبر با کلید وب‌هوک نیاز دارد. رید به‌صورت مستقیم دریافت نمی‌شود. معادل
          ارزی تقریبی است.
        </p>
      ) : null}
      <div className="fl-tip">نمونهٔ رویداد</div>
      <p>
        {{
          manual: 'دکمهٔ اجرا در اتاق کنترل فشرده شد.',
          command: <bdi dir="ltr">{v.text || '!هایپ'}</bdi>,
          keyword: 'درود ' + (v.text || 'پاتوق'),
          exact: v.text || 'درود',
          regex: <bdi dir="ltr">{v.text || '^درود'}</bdi>,
          chat: 'چه پخش خوبی!',
          follow: 'یک بیننده کانال را دنبال کرد.',
          sub: 'بیننده عضو کانال شد.',
          renew: 'بیننده عضویت خود را تمدید کرد.',
          gift: 'بیننده یک اشتراک هدیه داد.',
          kicks: fa(v.minimum || 1) + ' Kicks دریافت شد.',
          live: 'پخش زندهٔ تازه شروع شد.',
          offline: 'پخش زنده تمام شد.',
          first: 'بیننده برای اولین بار پیام فرستاد.',
          link: 'https://example.org',
          donation: 'بیننده ' + fa(v.minimum || 50000) + ' تومان حمایت کرد.',
          redeem: v.reward || 'یک جایزه دریافت شد.',
          raid: fa(v.minimum || 5) + ' بیننده وارد شدند.',
          scene: v.text || 'استراحت',
          obs: v.text || 'RecordStateChanged:OBS_WEBSOCKET_OUTPUT_STARTED',
          timer: 'هر ' + fa(v.interval || 10) + ' ثانیه',
          daily: v.at,
          song: 'آهنگ تازه پخش شد.',
          webhook: 'یک درخواست معتبر دریافت شد.',
        }[t] || events[t] + ' ثبت شد.'}
      </p>
    </>
  );
}
export const action = (type: string): NodeData => ({
  type,
  ...(type === 'random'
    ? { choices: [action('sound'), action('text')] }
    : type === 'sound'
      ? { url: 'ding' }
      : type === 'poll'
        ? { text: 'ادامه بدهیم؟', options: ['آری', 'خیر'] }
        : type === 'raffle'
          ? { keyword: 'شرکت', text: 'قرعهٔ پاتوق' }
          : type === 'delay'
            ? { seconds: 5 }
            : type === 'points'
              ? { delta: 1 }
              : type === 'webhook'
                ? { body: '{"message":"{message}"}' }
                : ['chat', 'text', 'tts'].includes(type)
                  ? { text: 'درود {name}' }
                  : ['record', 'source', 'filter', 'mute', 'flow', 'switch'].includes(type)
                    ? { on: true }
                    : type === 'volume'
                      ? { volume: 70 }
                      : {}),
});
function Action({ v, set, nested = false }: Edit & { nested?: boolean }) {
  const destinations = React.useContext(Destinations);
  const t = v.type,
    { patch, select, field, toggle } = inputs({ v, set });
  const text = [
    'chat',
    'telegram',
    'text',
    'tts',
    'title',
    'queue',
    'obsText',
    'raffle',
    'poll',
    'game',
  ].includes(t);
  const example = {
    name: 'بیننده',
    message: 'درود',
    amount: '۵۰٬۰۰۰',
    count: '۳',
    viewers: '۱۰',
    reward: 'جایزه',
  };
  return (
    <>
      {select(
        'نوع عملیات',
        'type',
        nested ? Object.fromEntries(Object.entries(steps).filter(([k]) => k !== 'random')) : steps,
        (type) => set(action(type)),
      )}
      {text && (
        <>
          {field(
            t === 'chat'
              ? 'پیام‌ها، هر خط یک انتخاب تصادفی'
              : t === 'poll'
                ? 'پرسش'
                : t === 'queue'
                  ? 'نام آهنگ'
                  : t === 'game'
                    ? 'نام بازی'
                    : 'متن',
            'text',
            'area',
          )}
          <div className="fl-vars">
            {Object.keys(example).map((k) => (
              <button key={k} dir="ltr" onClick={() => patch('text', (v.text || '') + '{' + k + '}')}>
                {'{' + k + '}'}
              </button>
            ))}
          </div>
        </>
      )}
      {t === 'poll' && (
        <label>
          هر گزینه در یک سطر
          <textarea
            value={v.options?.join('\n') || ''}
            onChange={(e) => patch('options', e.target.value.split('\n'))}
          />
        </label>
      )}
      {t === 'raffle' && field('کلمهٔ ورود', 'keyword')}
      {t === 'delay' && field('زمان انتظار به ثانیه', 'seconds', 'number')}
      {t === 'tts' &&
        field('حداقل مبلغ این مرحله به تومان (صفر برای استفاده از شرط رویداد)', 'minimum', 'number')}
      {t === 'points' && field('مقدار سکه (منفی برای برداشت)', 'delta', 'number')}
      {t === 'sound' && (
        <>
          <label>
            صدای پخش
            <select
              value={['ding', 'coin', 'pop', 'fanfare', 'alert', 'chime'].includes(v.url) ? v.url : 'custom'}
              onChange={(e) => patch('url', e.target.value === 'custom' ? '' : e.target.value)}
            >
              <option value="ding">زنگ</option>
              <option value="coin">سکه</option>
              <option value="pop">حباب</option>
              <option value="fanfare">جشن</option>
              <option value="alert">هشدار</option>
              <option value="chime">آوا</option>
              <option value="custom">لینک دلخواه</option>
            </select>
          </label>
          {!['ding', 'coin', 'pop', 'fanfare', 'alert', 'chime'].includes(v.url) &&
            field('نشانی صدا', 'url', 'url', 'https://')}
        </>
      )}
      {['image', 'gif', 'webhook'].includes(t) && field('نشانی امن', 'url', 'url', 'https://')}
      {t === 'webhook' && field('بدنهٔ JSON', 'body', 'area')}
      {['scene', 'source'].includes(t) && field('نام صحنه', 'scene')}
      {['source', 'filter', 'volume', 'mute', 'obsText'].includes(t) && field('نام منبع', 'source')}
      {t === 'hotkey' && field('نام میانبر OBS', 'name')}
      {t === 'filter' && field('نام فیلتر', 'filter')}
      {t === 'volume' && field('درصد صدا', 'volume', 'number')}
      {t === 'game' && field('شناسهٔ بازی', 'id', 'number')}
      {t === 'flow' && (
        <label>
          فلوی مقصد
          <select value={v.id || ''} onChange={(e) => patch('id', Number(e.target.value))}>
            <option value="">انتخاب فلو</option>
            {destinations.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {['source', 'filter', 'record', 'mute', 'flow', 'switch'].includes(t) && toggle('روشن باشد', 'on')}
      {t === 'random' && (
        <>
          {v.choices.map((x, i) => (
            <div className="fl-set" key={i}>
              <Action
                nested
                v={x}
                set={(y) =>
                  patch(
                    'choices',
                    v.choices.map((z, j) => (i === j ? y : z)),
                  )
                }
              />
              {v.choices.length > 2 && (
                <button
                  className="fl-danger"
                  onClick={() =>
                    patch(
                      'choices',
                      v.choices.filter((_, j) => i !== j),
                    )
                  }
                >
                  حذف گزینه
                </button>
              )}
            </div>
          ))}
          <button
            disabled={v.choices.length >= 12}
            onClick={() => patch('choices', [...v.choices, action('chat')])}
          >
            افزودن گزینه
          </button>
        </>
      )}
      <div className="fl-tip">نمونهٔ عملیات</div>
      <p>
        {text
          ? String(
              v.text ||
                {
                  title: 'شب بازی با پاتوق',
                  game: 'بازی گروهی',
                  queue: 'آهنگ درخواستی',
                  telegram: 'پخش شروع شد!',
                  obsText: '{viewers} بیننده',
                }[t] ||
                'درود {name}',
            )
              .split('\n')[0]
              .replace(/\{(\w+)\}/g, (_, k) => example[k] || '')
          : steps[t] +
            ' · ' +
            ({
              scene: v.scene || 'استراحت',
              source:
                (v.source || 'دوربین') +
                ' در ' +
                (v.scene || 'استراحت') +
                (v.on ? ' نمایش داده می‌شود' : ' پنهان می‌شود'),
              filter:
                (v.filter || 'کاهش نویز') +
                ' روی ' +
                (v.source || 'میکروفون') +
                (v.on ? ' روشن می‌شود' : ' خاموش می‌شود'),
              mute: (v.source || 'میکروفون') + (v.on ? ' بی‌صدا می‌شود' : ' دوباره شنیده می‌شود'),
              volume: (v.source || 'میکروفون') + ' روی ' + fa(v.volume ?? 70) + ' درصد تنظیم می‌شود',
              record: v.on ? 'ضبط شروع می‌شود' : 'ضبط متوقف می‌شود',
              flow:
                (destinations.find((f) => f.id === v.id)?.name || 'فلوی انتخابی') +
                (v.on ? ' فعال می‌شود' : ' متوقف می‌شود'),
            }[t] ||
              (v.seconds && fa(v.seconds) + ' ثانیه') ||
              (v.delta && fa(v.delta)) ||
              (t === 'webhook'
                ? 'ارسال JSON به مقصد ثبت‌شده'
                : t === 'image' || t === 'gif'
                  ? 'نمایش روی اورلی'
                  : t === 'sound'
                    ? { ding: 'زنگ', coin: 'سکه', pop: 'حباب', fanfare: 'جشن', alert: 'هشدار', chime: 'آوا' }[
                        v.url
                      ] || 'صدای سفارشی'
                    : null) ||
              {
                random: 'یکی از گزینه‌ها',
                add: 'بیننده وارد فهرست می‌شود',
                remove: 'بیننده از فهرست خارج می‌شود',
                draw: 'برنده در متغیر نام قرار می‌گیرد',
                reset: 'شمارنده و فهرست پاک می‌شوند',
                skip: 'پخش آهنگ بعد',
                pause: 'توقف موقت پخش',
              }[t] ||
              (v.on ? 'روشن' : 'خاموش'))}
      </p>
      {['text', 'sound', 'image', 'gif', 'tts'].includes(t) && (
        <p>نمایش و شنیدن به منبع پخش ریدیم نیاز دارد. فاصلهٔ گفتار فارسی حداقل ۱۵ ثانیه است.</p>
      )}
    </>
  );
}
export function FlowEditor({ value: f, set, flows }: { value: Flow; set: (v: Flow) => void; flows: Flow[] }) {
  const board = React.useRef<HTMLDivElement>(null);
  const [graph, mode] = useState(true),
    [i, pick] = useState(0);
  const patch = (x: Partial<Flow>) => set({ ...f, ...x });
  const { field, toggle, select } = inputs({ v: f, set: (x) => set(x as Flow) });
  const nodes = [
    events[f.trigger.type],
    f.target
      ? 'هر ' + fa(f.target) + ' بار'
      : f.condition
        ? describeCondition(f.condition)
        : f.live
          ? 'فقط هنگام پخش زنده'
          : 'بدون شرط؛ همیشه اجرا می‌شود',
    ...f.actions.map((a) => steps[a.type]),
  ];
  function focusNode(n: number) {
    pick(n);
    requestAnimationFrame(() => {
      const node = board.current?.querySelector('.fl-chosen');
      if (!node) return;
      const bounds = node.getBoundingClientRect();
      if (bounds.top < 86 || bounds.bottom > innerHeight - 130) node.scrollIntoView({ block: 'start' });
    });
  }
  function move(j, k) {
    const list = f.actions.slice();
    list.splice(k, 0, list.splice(j, 1)[0]);
    patch({ actions: list });
    focusNode(k + 2);
  }
  const add = () => {
    patch({ actions: [...f.actions, action('chat')] });
    focusNode(nodes.length);
  };
  function controls(n: number) {
    return (
      n >= 2 && (
        <div className="fl-row">
          {n > 2 && (
            <button aria-label="بالا بردن" onClick={() => move(n - 2, n - 3)}>
              ↑
            </button>
          )}
          {n < nodes.length - 1 && (
            <button aria-label="پایین بردن" onClick={() => move(n - 2, n - 1)}>
              ↓
            </button>
          )}
          <button aria-label="تکثیر مرحله" title="تکثیر مرحله" disabled={f.actions.length >= 24}
            onClick={() => {
              const list = f.actions.slice();
              list.splice(n - 1, 0, structuredClone(f.actions[n - 2]));
              patch({ actions: list });
              focusNode(n + 1);
            }}>⧉</button>
        </div>
      )
    );
  }
  const panel = (n: number) => (
    <aside className="fl-pane" key={n}>
      <div className="pb-card-head">
        <h3>{n === 0 ? 'تنظیم رویداد' : n === 1 ? 'شرط و محدودیت' : 'عملیات ' + fa(n - 1)}</h3>
        <span className="w-6 h-6 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-ink)] text-xs font-extrabold flex items-center justify-center">{fa(n + 1)}</span>
      </div>
      {n === 0 ? (
        <Trigger v={f.trigger} set={(trigger) => patch({ trigger })} />
      ) : n === 1 ? (
        <>
          <p className="fl-ifthen">
            <strong>اگر</strong> {describeCondition(f.condition)}
            {f.live ? ' و پخش زنده باشد' : ''}، <strong>آنگاه</strong> مرحله‌های بعدی به ترتیب اجرا می‌شوند؛
            وگرنه هیچ مرحله‌ای اجرا نمی‌شود.
          </p>
          {toggle('فقط هنگام پخش زنده', 'live')}
          {f.condition ? (
            <>
              <Condition v={f.condition} set={(condition) => patch({ condition })} />
              <div className="fl-row">
                <button onClick={() => patch({
                  condition: f.condition.op === 'and'
                    ? { ...f.condition, items: [...(f.condition.items || []), role()] }
                    : { op: 'and', items: [f.condition, role()] },
                })}>＋ شرط دوم با «و»</button>
                <button className="fl-danger" onClick={() => patch({ condition: null })}>حذف همهٔ شرط‌ها</button>
              </div>
            </>
          ) : (
            <>
              <p>شرط آماده انتخاب کنید یا بدون شرط بگذارید تا فلو همیشه اجرا شود:</p>
              <div className="fl-row fl-presets">
                {CONDITION_PRESETS.map(([op, label]) => (
                  <button key={op} type="button" onClick={() => patch({ condition: defaultCondition(op) })}>{label}</button>
                ))}
              </div>
            </>
          )}
          <p>صفر یعنی محدودیت غیرفعال است.</p>
          <div className="fl-limits">
            {Object.entries(limits).map(([k, label]) => (
              <div key={k}>{field(label, k, 'number')}</div>
            ))}
          </div>
          {select('بازنشانی وضعیت', 'reset', { manual: 'دستی', day: 'روزانه', session: 'هر پخش' })}
        </>
      ) : (
        <>
          <Action
            v={f.actions[n - 2]}
            set={(a) => patch({ actions: f.actions.map((x, j) => (j === n - 2 ? a : x)) })}
          />
          {!graph && controls(n)}
          {f.actions.length > 1 && (
            <button
              className="fl-danger"
              onClick={() => {
                patch({ actions: f.actions.filter((_, j) => j !== n - 2) });
                pick(n - 1);
              }}
            >
              حذف مرحله
            </button>
          )}
        </>
      )}
    </aside>
  );
  return (
    <Destinations.Provider value={flows.filter((x) => x.id !== f.id)}>
      <div className="fl-row">
        <SegmentedTabs layoutId="flow-editor-view" ariaLabel="نمای ویرایشگر فلو"
          value={graph ? 'graph' : 'form'} onChange={(v) => mode(v === 'graph')}
          items={[{ id: 'graph', label: 'نمای گره‌ای' }, { id: 'form', label: 'فرم ساده' }]} />
        <span className="pb-card-sub ms-auto">رویداد ← اگر ← آنگاه مرحله‌ها</span>
      </div>
      <div className={graph ? 'fl-layout' : 'fl-simple'}>
        {graph ? (
          <>
            <div className="fl-board" ref={board}>
              {nodes.map((name, n) => (
                <React.Fragment key={n}>
                  <div
                    className={'fl-node ' + (n === i ? 'fl-chosen' : '')}
                    onDragOver={(e) => n > 1 && e.preventDefault()}
                    onDrop={(e) => {
                      const from = e.dataTransfer.getData('application/x-flow-node');
                      if (/^\d+$/.test(from) && n >= 2 && Number(from) < f.actions.length)
                        move(Number(from), n - 2);
                    }}
                  >
                    <button
                      aria-pressed={n === i}
                      draggable={n >= 2}
                      onDragStart={(e) => e.dataTransfer.setData('application/x-flow-node', String(n - 2))}
                      onClick={() => focusNode(n)}
                    >
                      <b>{fa(n + 1)}</b>
                      <div>
                        <small>{n === 0 ? 'رویداد' : n === 1 ? 'شرط و محدودیت' : 'عملیات'}</small>
                        {name}
                      </div>
                    </button>
                    {n === 0 && f.trigger.type === 'donation' && (
                      <span>{providers[f.trigger.provider || 'all']}</span>
                    )}
                    {controls(n)}
                  </div>
                  {n < nodes.length - 1 && (
                    <div className="fl-connector" aria-hidden="true">
                      {n === 0 ? 'اگر ↓' : n === 1 ? 'آنگاه ↓' : 'سپس ↓'}
                    </div>
                  )}
                  {n === i && <div className="fl-phone">{panel(n)}</div>}
                </React.Fragment>
              ))}
            </div>
            <div className="fl-wide">{panel(i)}</div>
          </>
        ) : (
          nodes.map((_, n) => panel(n))
        )}
      </div>
      <button disabled={f.actions.length >= 24} onClick={add}>
        ＋ افزودن مرحله
      </button>
    </Destinations.Provider>
  );
}
