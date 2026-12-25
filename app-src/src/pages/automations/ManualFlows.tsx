import React, { useRef, useState } from 'react';
import { Play } from 'lucide-react';
import { requestApi } from '../../api/client';
import { statusText } from './catalog';

type Trigger = { id: number; name: string };
type Access = { token: string } | { initData: string } | { dashboard: true };

// Fetch only on demand. The monitor and Telegram keep their own auth boundaries.
export function ManualFlows(access: Access) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [list, setList] = useState<Trigger[]>([]);
  const [selection, choose] = useState<Trigger>();
  const [busy, setBusy] = useState(false);
  const [message, show] = useState('');
  const [error, fail] = useState('');
  const dock = 'token' in access;
  async function submit(flow?: Trigger) {
    if (busy) return;
    setBusy(true);
    fail('');
    show('');
    try {
      const body = flow ? { id: flow.id, key: crypto.randomUUID() } : undefined;
      const result = await requestApi<{ items?: Trigger[]; status?: string }>(
        dock
          ? '/api/monitor/flows'
          : 'initData' in access
            ? '/api/tg/automations/buttons'
            : '/api/automations/buttons',
        {
          method: dock || flow ? 'POST' : 'GET',
          headers: 'initData' in access ? { 'X-Telegram-Init-Data': access.initData } : {},
          body: JSON.stringify(dock ? { token: access.token, ...body } : body),
          cache: 'no-store',
        },
      );
      if (!result.ok) throw Error(result.error || 'درخواست انجام نشد.');
      if (flow) {
        if (!statusText[result.data?.status]) throw Error('وضعیت نامشخص است. گزارش اجرا را بررسی کنید.');
        show(flow.name + ' · ' + statusText[result.data.status]);
        choose(undefined);
      } else if (Array.isArray(result.data?.items)) {
        setList(result.data.items);
        if (!result.data.items.length)
          show('فلوی دستی فعال ندارید. از بخش اتوماسیون یک فلو با رویداد «دکمهٔ دستی» بسازید.');
      } else throw Error('فهرست فلوها دریافت نشد.');
    } catch (e) {
      fail(e.message);
    } finally {
      setBusy(false);
    }
  }
  function open() {
    setList([]);
    choose(undefined);
    dialog.current?.showModal();
    void submit();
  }
  return (
    <>
      <button
        type="button"
        onClick={open}
        disabled={busy}
        aria-label="فلوهای دستی"
        title="فلوهای دستی"
        className="glass-btn inline-flex min-h-[38px] items-center justify-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-45"
      >
        <Play className="w-4 h-4" />
        {'dashboard' in access && 'فلوهای دستی'}
      </button>
      <dialog
        dir="rtl"
        aria-label="فلوهای دستی"
        ref={dialog}
        className="m-auto w-[90vw] max-w-sm max-h-[85vh] rounded-[21px] border border-[var(--glass-border)] p-5 bg-[var(--bg-canvas)] text-[var(--text-primary)] shadow-2xl backdrop:bg-black/60"
      >
        <div className="flex flex-col gap-3 text-sm break-words">
          <div className="pb-card-head">
            <h3><Play size={16} />فلوهای دستی</h3>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className="glass-btn inline-flex min-h-[34px] items-center rounded-full px-3 py-1 text-xs font-semibold"
            >
              {dock ? 'بازگشت به داک' : 'بازگشت به اتاق کنترل'}
            </button>
          </div>
          {error && (
            <p role="alert" className="text-[var(--danger)]">
              {error}
            </p>
          )}
          <p role="status" className="text-[13px] text-[var(--text-secondary)]">{busy ? 'در حال ارتباط با سرور…' : message}</p>
          {selection ? (
            <>
              <p className="glass-panel p-3.5">«{selection.name}» روی کانال اجرا شود؟</p>
              <button
                type="button"
                className="amber-cta min-h-[38px] rounded-full px-4 py-2 text-sm font-bold disabled:opacity-45"
                disabled={busy}
                onClick={() => submit(selection)}
              >
                تأیید اجرا
              </button>
              <button
                type="button"
                className="glass-btn min-h-[38px] rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-45"
                disabled={busy}
                onClick={() => {
                  choose(undefined);
                  fail('');
                }}
              >
                لغو و بازگشت به فهرست
              </button>
            </>
          ) : (
            list.map((flow) => (
              <button
                key={flow.id}
                type="button"
                className="glass-panel flex min-h-[48px] items-center gap-3 p-3.5 text-start text-[13.5px] font-bold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-border)] disabled:opacity-45"
                disabled={busy}
                onClick={() => {
                  choose(flow);
                  show('');
                  fail('');
                }}
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-ink)]">
                  <Play className="h-3.5 w-3.5" />
                </span>
                {flow.name}
              </button>
            ))
          )}
          {!selection && (
            <button
              type="button"
              className="glass-btn min-h-[34px] rounded-full px-3 py-1 text-xs font-semibold disabled:opacity-45"
              disabled={busy}
              onClick={() => submit()}
            >
              تازه‌سازی فهرست
            </button>
          )}
        </div>
      </dialog>
    </>
  );
}
