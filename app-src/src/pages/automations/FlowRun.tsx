import React, { useEffect, useState } from 'react';
import { ArrowRight, FlaskConical, RefreshCw, TriangleAlert } from 'lucide-react';
import { Flow, fa, steps } from './FlowEditor';
import { Run, Trace, api, config, root, stamp, statusText } from './catalog';

const labels = {
  ...steps,
  and: 'همهٔ شرط‌ها',
  or: 'یکی از شرط‌ها',
  not: 'نقیض شرط',
  member: 'عضویت در فهرست',
  moderator: 'ماد یا استریمر',
  broadcaster: 'استریمر',
  subscriber: 'مشترک',
  vip: 'ویژه',
  og: 'قدیمی',
  edit_commands: 'مجوز ویرایش فرمان',
  manage_raffle: 'مجوز مدیریت قرعه‌کشی',
};
const fields = { amount: 'مبلغ', length: 'طول پیام', count: 'شمارنده', points: 'موجودی', viewers: 'بیننده' };
function title(text: string) {
  return labels[text] || text.replace(/^(amount|length|count|points|viewers) /, (_, k) => fields[k] + ' ');
}
function Details({ trace }: { trace: Trace[] }) {
  return (
    <ol className="fl-trace">
      {trace.map((t, i) => (
        <li key={i}>
          <span className={t.ok ? 'fl-good' : 'fl-bad'}>{t.ok ? '✓' : '×'}</span>
          <div>
            <bdi>{title(t.label)}</bdi>
            {t.note != null && t.note !== t.label && (
              <p>{typeof t.note === 'number' ? fa(t.note) : t.note}</p>
            )}
            {t.reason && <p>{t.reason}</p>}
            {t.amount && <p>{fa(t.amount)} سکه</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
export function RunHistory({ flow, back }: { flow: Flow; back: () => void }) {
  const [rows, set] = useState<Run[]>();
  const [failure, fail] = useState(''),
    [reload, refresh] = useState(0);
  useEffect(() => {
    let closed = false,
      timer: number;
    async function poll() {
      try {
        const { items } = await api<{ items: Run[] }>(root + '/' + flow.id + '/log');
        if (closed) return;
        set(items);
        fail('');
        if (items.some((i) => ['sending', 'queued'].includes(i.status)))
          timer = window.setTimeout(poll, 2500);
      } catch (err) {
        if (!closed) fail(err.message);
      }
    }
    void poll();
    return () => {
      closed = true;
      clearTimeout(timer);
    };
  }, [flow.id, reload]);
  return (
    <>
      <div className="fl-row fl-header">
        <strong>گزارش اجرا · {flow.name}</strong>
        <button className="fl-plain" onClick={back}>
          <ArrowRight />
          بازگشت
        </button>
        <button className="fl-plain" onClick={() => refresh((v) => v + 1)}>
          <RefreshCw />
          به‌روزرسانی
        </button>
      </div>
      <p className="pb-intro">تا ۵۰ اجرای اخیر به وقت تهران. هر ردیف را برای دیدن نتیجهٔ شرط‌ها و مراحل باز کنید.</p>
      {failure && <p role="alert">{failure}</p>}
      {!rows && !failure && <div className="fl-pane"><p>در حال خواندن گزارش…</p></div>}
      {rows?.length === 0 && <div className="fl-pane">هنوز اجرایی ثبت نشده است.</div>}
      {rows?.map((r, i) => (
        <details key={r.id} open={i === 0} className="fl-log">
          <summary>
            <span className={'fl-status ' + r.status}>{statusText[r.status]}</span>　{stamp(r.created)}
            　·　اجرای {fa(r.id)}
          </summary>
          <Details trace={r.trace} />
        </details>
      ))}
    </>
  );
}
export function TestPanel({
  flow,
  real,
  close,
}: {
  flow: Flow;
  real?: (run: number) => void;
  close: () => void;
}) {
  const t = flow.trigger;
  const [sample, change] = useState({
    message: t.text || (t.type === 'link' ? 'https://example.org' : 'درود'),
    reward: t.reward || 'جایزه',
    amount: Math.max(t.type==='raid'?0:t.minimum || 0,t.type==='donation'?50000:1),
    viewers: Math.max(t.minimum && t.type === 'raid' ? t.minimum : 0, 10),
    role: 'viewer',
    live: true,
  });
  const [trace, show] = useState<Trace[]>();
  const [busy, wait] = useState(false),
    [error, fail] = useState('');
  const [key] = useState(() => crypto.randomUUID());
  function update(k: string, v: any) {
    change({ ...sample, [k]: v });
    show(undefined);
    fail('');
  }
  async function test(actual: boolean) {
    if (
      actual &&
      !confirm(
        'تست واقعی می‌تواند پیام بفرستد، ضبط را تغییر دهد و روی کانال اثر ماندگار بگذارد. با تنظیمات ذخیره‌شده اجرا شود؟',
      )
    )
      return;
    wait(true);
    fail('');
    try {
      if (actual) {
        const result = await api<{ run: number }>(root + '/' + flow.id + '/test', {
          real: true,
          key,
          confirmation: 'EXECUTE',
          message: sample.message,
          viewers: sample.viewers,
          amount: sample.amount,
        });
        if (!result.run) throw Error('این درخواست قبلاً ثبت شد. گزارش اجرا را بررسی کنید.');
        real?.(result.run);
      } else {
        const result = await api<{ trace: Trace[] }>(root + '/preview', {
          draft: { ...config(flow), name: flow.name.trim() || 'پیش‌نمایش' },
          sample,
        });
        show(result.trace);
      }
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="fl-pane">
      <div className="pb-card-head">
        <h3>پیش‌نمایش امن</h3>
        <button className="fl-plain" onClick={close} disabled={busy}>
          <ArrowRight />
          بازگشت به ویرایش
        </button>
      </div>
      <p>
        با رویداد نمونه، شرط‌ها و مسیر فلو را بررسی کنید. پیش‌نمایش پیامی نمی‌فرستد و وضعیت را تغییر نمی‌دهد.
        برای سکه به کاربر واقعی نیاز است.
      </p>
      <fieldset className="fl-sample" disabled={busy}>
        <label>
          پیام نمونه
          <input value={sample.message} onChange={(e) => update('message', e.target.value)} />
        </label>
        <label>
          جایزه در پیش‌نمایش
          <input value={sample.reward} onChange={(e) => update('reward', e.target.value)} />
        </label>
        <label>
          {t.type==='donation'?'مبلغ به تومان':t.type==='redeem'?'هزینهٔ چنل‌پوینت':t.type==='kicks'?'تعداد Kicks':['sub','renew'].includes(t.type)?'مدت اشتراک به ماه':'تعداد'}
          <input
            type="number"
            min={0}
            value={sample.amount}
            onChange={(e) => update('amount', +e.target.value)}
          />
        </label>
        <label>
          بیننده
          <input
            type="number"
            min={0}
            value={sample.viewers}
            onChange={(e) => update('viewers', +e.target.value)}
          />
        </label>
        <label>
          نقش در پیش‌نمایش
          <select value={sample.role} onChange={(e) => update('role', e.target.value)}>
            <option value="viewer">بیننده</option>
            <option value="moderator">ماد</option>
            <option value="subscriber">مشترک</option>
            <option value="vip">ویژه</option>
            <option value="og">قدیمی</option>
            <option value="broadcaster">استریمر</option>
          </select>
        </label>
        <label>
          <input type="checkbox" checked={sample.live} onChange={(e) => update('live', e.target.checked)} />
          فرض پخش زنده
        </label>
      </fieldset>
      <button className="fl-save" onClick={() => test(false)} disabled={busy}>
        <FlaskConical />
        بررسی بدون اجرا
      </button>
      {error && <p role="alert">{error}</p>}
      {trace && (
        <div role="status" className="fl-set">
          <Details trace={trace} />
          <p>این نتیجه شبیه‌سازی است. اتصال سرویس‌ها بررسی نشده است.</p>
        </div>
      )}
      {real ? (
        <details className="fl-log">
          <summary>تست واقعی با تأیید من</summary>
          <p>
            این کار عملیات واقعی انجام می‌دهد و می‌تواند برای دیگران پیام بفرستد. نقش و پخش زندهٔ فرضی در این
            آزمایش اعمال نمی‌شوند.
          </p>
          <button className="fl-danger" disabled={busy} onClick={() => test(true)}>
            <TriangleAlert />
            تست واقعی
          </button>
        </details>
      ) : (
        <p>تست واقعی پس از ذخیره و بازخوانی فلو در دسترس است.</p>
      )}
    </section>
  );
}
