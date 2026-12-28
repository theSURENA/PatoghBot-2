import React, { useEffect, useState } from 'react';
import { requestApi } from '../../api/client';
import { miniSession } from '../../api/miniSession';
import { GlassCard } from '../../components/ui/GlassPrimitives';
import { createPortal } from 'react-dom';
import { usePatogh } from '../../context/PatoghContext';
import { AudioLines, X } from 'lucide-react';
export const fa = (n: number) => Number(n || 0).toLocaleString('fa-IR');
export const date = (n: number) =>
  n
    ? new Date(n).toLocaleString('fa-IR', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Tehran',
      })
    : '';
export const clock = (n: number) =>
  [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60].map((x) => String(x).padStart(2, '0')).join(':');
export async function call(path = '', body?: any) {
  const mini = miniSession.init;
  const r = await requestApi<any>((mini ? '/api/tg' : '/api') + '/assistant' + path, {
    ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    headers: mini ? { 'X-Telegram-Init-Data': mini } : {},
    cache: 'no-store',
  });
  if (!r.ok || !r.data) throw Error(r.error || 'اطلاعات دستیار دریافت نشد.');
  return r.data;
}
export function Panel({ title, children, side = null }: any) {
  return (
    <GlassCard className="as-panel">
      <div className="as-line">
        <h2>{title}</h2>
        {side}
      </div>
      {children}
    </GlassCard>
  );
}
export function Row({ title, detail, children }: any) {
  return (
    <div className="as-row">
      <div>
        <strong>{title}</strong>
        {detail && <small>{detail}</small>}
      </div>
      <div className="as-tools">{children}</div>
    </div>
  );
}
export function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export function Modal({ close, children }: any) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  return createPortal(
    <div className="assistant as-modal" dir="rtl" onClick={close}>
      <div role="dialog" aria-modal="true" aria-label="دستیار استریم" onClick={(e) => e.stopPropagation()}>
        <button autoFocus onClick={close}>
          <X size={16} /> بستن
        </button>
        {children}
      </div>
    </div>,
    document.body,
  );
}
export function Quick({ mini = false }: { mini?: boolean }) {
  const { session, setPage } = usePatogh();
  const [open, toggle] = useState(false),
    [d, update] = useState<any>(),
    [error, fail] = useState(''),
    [busy, lock] = useState(false);
  const owner = session.role === 'streamer';
  const live = !session.isDemo && (owner || session.permissions?.chat);
  async function pull() {
    if (!live) return;
    try {
      const next = await call();
      if (next.health) update(next);
    } catch (e) {
      fail(e.message);
    }
  }
  async function send(b: any) {
    if (busy) return;
    lock(true);
    fail('');
    try {
      await call('', b);
      return true;
    } catch (e) {
      fail(e.message);
    } finally {
      await pull();
      lock(false);
    }
  }
  useEffect(() => {
    if (!open) return;
    pull();
    const t = setInterval(pull, 12000);
    return () => clearInterval(t);
  }, [open, session.channel]);
  useEffect(() => {
    if (!live || !owner || mini) return;
    const key = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.code === 'KeyP' && !e.repeat) {
        e.preventDefault();
        toggle(true);
        send({ op: 'mode', mode: 'panic' });
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [live, owner, mini, session.channel, busy]);
  if (!live) return null;
  return (
    <>
      <button
        className="glass-btn inline-flex items-center gap-1 p-2"
        title="دستیار استریم"
        aria-label="دستیار استریم"
        onClick={() => toggle(true)}
      >
        <AudioLines size={18} />
        {!mini && 'دستیار'}
      </button>
      {open && (
        <Modal close={() => toggle(false)}>
          <h2>کنترل سریع</h2>
          {error && <p role="alert">{error}</p>}
          {d?.health && (
            <fieldset disabled={busy}>
              <Controls {...{ d, send }} />
              {d.owner && <button onClick={() => send({ op: 'replay' })}>ذخیرهٔ بازپخش</button>}
              {d.manual.map((f) => (
                <button key={f.id} onClick={() => send({ op: 'manual', id: f.id, key: crypto.randomUUID() })}>
                  {f.name}
                </button>
              ))}
              <Inbox {...{ d, send }} compact />
              <Note send={send} />
            </fieldset>
          )}
          {!mini && (
            <button
              onClick={() => {
                toggle(false);
                setPage('assistant');
              }}
            >
              همهٔ امکانات دستیار
            </button>
          )}
        </Modal>
      )}
    </>
  );
}
export function Controls({ d, send }: any) {
  const { state: s, health: h, owner } = d;
  return (
    <>
      <div className="as-tools">
        {owner && (
          <>
            <button className="as-primary" onClick={() => send({ op: 'focus', on: !s.focus })}>
              {s.focus ? 'برگشتم، چی شد؟' : 'رفتم تو بازی'}
            </button>
            {s.back && <button onClick={() => send({ op: 'clear' })}>نمایش کل پخش</button>}
            {s.mode || s.panic ? (
              <button
                onClick={() =>
                  confirm('تنظیمات قبلی صحنه و صدا را برگردانم؟') && send({ op: 'mode', mode: 'restore' })
                }
              >
                بازگردانی وضعیت
              </button>
            ) : (
              <>
                <button onClick={() => send({ op: 'mode', mode: 'brb' })}>استراحت</button>
                <button onClick={() => send({ op: 'mode', mode: 'guest' })}>مهمان</button>
              </>
            )}
            {!s.panic && (
              <button className="as-danger" onClick={() => send({ op: 'mode', mode: 'panic' })}>
                نجات
              </button>
            )}
          </>
        )}
      </div>
      {s.panic && <p role="alert">حالت نجات روشن است. پخش صحنه و صدای OBS را هم جداگانه بررسی کن.</p>}
      {h.alerts.map((x) => (
        <p role="alert" key={x}>
          {x}
        </p>
      ))}
      {s.deliveryError && <small>آخرین خطای ارسال به تلگرام · {date(s.deliveryError)}</small>}
    </>
  );
}
export function Note({ send }: any) {
  const [text, set] = useState('');
  return (
    <form
      className="as-tools"
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await send({ op: 'add', kind: 'note', title: text });
        if (ok) set('');
      }}
    >
      <input
        required
        maxLength={240}
        placeholder="پیام خصوصی برای تیم پخش"
        value={text}
        onChange={(e) => set(e.target.value)}
      />
      <button>بفرست</button>
    </form>
  );
}
export function Inbox({ d, send, person, compact = false }: any) {
  const r = d.recap;
  const [last, remember] = useState('');
  const mark = async (ref: string, later = false) => {
    if (await send({ op: 'mark', ref, later })) remember(ref);
  };
  const notes = d.cards.filter(
    (x) => x.kind === 'note' || (x.extra.at && ['cue', 'promise', 'sponsor'].includes(x.kind)),
  );
  return (
    <>
      <div className="as-line">
        <h2>{d.state.back ? 'وقتی نبودی' : 'صف پیگیری'}</h2>
        <small>
          {date(r.from)} تا {date(r.to)}
        </small>
      </div>
      <div className="as-numbers">
        {[
          [r.messages, 'پیام'],
          [r.questions.length, 'سؤال'],
          [r.thanks.length, 'تشکر'],
          [r.moments.length, 'لحظه'],
        ].map(([n, label]) => (
          <div key={label}>
            <b>{fa(n)}</b>
            <small>{label}</small>
          </div>
        ))}
      </div>
      {r.capped && <small>مرور بر پایهٔ ۳۰۰۰ پیام آخر است.</small>}
      {r.issues.map((x) => (
        <Row key={x.label} title={x.label} detail={fa(x.count) + ' گزارش از کاربران مختلف'} />
      ))}
      {last && (
        <button
          onClick={async () => {
            if (await send({ op: 'mark', ref: last, undo: true })) remember('');
          }}
        >
          برگرداندن آخرین مورد
        </button>
      )}
      {notes.map((x) => (
        <Row key={x.id} title={x.title} detail={x.kind === 'note' ? 'فقط برای تیم پخش' : 'موعد رسیده'}>
          {x.kind === 'cue' && <button onClick={() => send({ op: 'run', id: x.id })}>اجرا</button>}
          <button onClick={() => send({ op: 'finish', id: x.id })}>انجام شد</button>
        </Row>
      ))}
      {![...notes, ...r.thanks, ...r.questions].length && <p>همه‌چیز رو به راهه. موردی برای پیگیری نیست.</p>}
      {[...r.thanks, ...r.questions].slice(0, compact ? 10 : 100).map((x) => {
        const q = !!x.text;
        return (
          <Row
            key={x.ref}
            title={
              q ? (
                x.text
              ) : (
                <>
                  <bdi>{x.donor}</bdi> · {x.type || fa(x.amount) + ' تومان'}
                </>
              )
            }
            detail={q ? x.name + ' · ' + fa(x.count) + ' نفر' : x.message}
          >
            {q && person && d.owner && <button onClick={() => person(x.uid)}>کارت بیننده</button>}
            <button onClick={() => mark(x.ref)}>{q ? 'جواب دادم' : 'تشکر کردم'}</button>
            <button onClick={() => mark(x.ref, true)}>۵ دقیقه بعد</button>
            {d.owner && !x.type && (
              <button
                onClick={() =>
                  confirm('متن روی اورلی عمومی نمایش داده شود؟') &&
                  send({ op: 'show', kind: q ? 'question' : 'donation', id: x.id })
                }
              >
                نمایش روی پخش
              </button>
            )}
          </Row>
        );
      })}
    </>
  );
}
