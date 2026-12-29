import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, ExternalLink, ShieldAlert, X } from 'lucide-react';
import { requestApi } from '../api/client';
import { AmberButton, GlassButton } from '../components/ui/GlassPrimitives';

type Board = { owner: string | null; stale: boolean; items: { slug: string }[] };
type Phase = 'counting' | 'checking' | 'blocked' | 'chat';
const valid = (slug: string) => /^[a-z0-9_-]{1,60}$/i.test(slug);

export function RaidDialog({
  owner,
  target,
  ready,
  close,
  children,
}: {
  owner: string;
  target: string;
  ready: boolean;
  close: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef(true);
  const [seconds, setSeconds] = useState(5);
  const [phase, setPhase] = useState<Phase>('counting');
  const [copy, setCopy] = useState<'busy' | 'done' | 'manual'>('busy');
  const [history, setHistory] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const command = '/raid ' + target;
  const chat = 'https://kick.com/popout/' + encodeURIComponent(owner) + '/chat';

  const cancel = () => {
    pending.current = false;
    close();
  };

  async function copyCommand() {
    setCopy('busy');
    try {
      await navigator.clipboard.writeText(command);
      setCopy('done');
    } catch {
      // Some browsers require a fresh click after the grace period.
      setCopy('manual');
    }
  }

  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    const start = performance.now();
    let task = 0,
      stopped = false;
    pending.current = true;
    const run = async () => {
      if (stopped || !pending.current) return;
      const left = 5000 - (performance.now() - start);
      if (left > 0) {
        setSeconds(Math.ceil(left / 1000));
        task = window.setTimeout(run, Math.min(100, left));
        return;
      }
      setPhase('checking');
      const result = await requestApi<Board>('/api/raids', { cache: 'no-store' });
      if (stopped || !pending.current) return;
      pending.current = false;
      if (
        !result.ok ||
        result.data?.owner !== owner ||
        result.data.stale !== false ||
        !Array.isArray(result.data.items) ||
        !result.data.items.some((item) => item.slug === target) ||
        !valid(owner) ||
        !valid(target) ||
        owner.toLowerCase() === target.toLowerCase() ||
        performance.now() - start > 20000 ||
        document.hidden ||
        !document.hasFocus()
      ) {
        setPhase('blocked');
        return;
      }
      // Never send a slash command through ordinary chat or infer a raid from a copy.
      void copyCommand();
      setPhase('chat');
    };
    const hide = () => {
      if (document.hidden && pending.current) cancel();
    };
    document.addEventListener('visibilitychange', hide);
    task = window.setTimeout(run, 100);
    return () => {
      stopped = true;
      pending.current = false;
      window.clearTimeout(task);
      document.removeEventListener('visibilitychange', hide);
      node.close();
    };
  }, [owner, target]);

  useEffect(() => {
    if (!ready) {
      pending.current = false;
      setPhase('blocked');
    }
  }, [ready]);

  const record = async () => {
    if (history === 'busy' || history === 'done') return;
    setHistory('busy');
    const result = await requestApi('/api/assistant', {
      method: 'POST',
      body: JSON.stringify({ op: 'add', kind: 'raid', title: target }),
    });
    setHistory(result.ok ? 'done' : 'error');
  };

  return createPortal(
    <dialog
      ref={dialog}
      dir="rtl"
      aria-labelledby="raid-target"
      className="pb-raid-dialog"
      data-phase={phase}
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) cancel();
      }}
    >
      <section>
        {phase === 'counting' && (
          <span
            className="pb-raid-tick"
            aria-label={seconds.toLocaleString('fa-IR')+' ثانیه تا آماده‌سازی رید'}
            style={{ background: 'conic-gradient(var(--accent-ink) ' + seconds * 20 + '%,#ffffff18 0)' }}
          >
            <b>{seconds.toLocaleString('fa-IR')}</b>
          </span>
        )}
        {phase === 'blocked' && <ShieldAlert className="mx-auto" size={30} />}
        <h2 id="raid-target">
          رید به <bdi dir="ltr">@{target}</bdi>
        </h2>
        {phase === 'chat' ? (
          <>
            <button type="button" className="pb-raid-close" onClick={cancel} aria-label="بازگشت به فهرست">
              <X size={20} />
            </button>
            <div className="pb-raid-handoff">
              <div className="pb-raid-instructions">
                <div className="pb-raid-preview">{children}</div>
                <p role="status">
                  {copy === 'done'
                    ? 'فرمان کپی شد. در کادر چت جای‌گذاری کن و Enter بزن.'
                    : copy === 'busy'
                      ? 'در حال کپی فرمان…'
                      : 'مرورگر اجازهٔ کپی نداد. دکمهٔ کپی را بزن یا متن فرمان را انتخاب کن.'}
                </p>
                <div className="pb-raid-command">
                  <code dir="ltr" className="select-all">
                    {command}
                  </code>
                  <GlassButton disabled={copy === 'busy'} onClick={copyCommand}>
                    {copy === 'done' ? <Check size={16} /> : <Copy size={16} />}{' '}
                    {copy === 'done' ? 'کپی دوباره' : 'کپی فرمان'}
                  </GlassButton>
                </div>
                <p>
                  با حساب <bdi dir="ltr">@{owner}</bdi> وارد چت شو و رید را آنجا تأیید کن.
                </p>
                <a
                  href={chat}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline"
                >
                  چت در پنجرهٔ جدا <ExternalLink size={15} />
                </a>
              </div>
              <iframe title="چت رسمی کانال برای رید" referrerPolicy="no-referrer" src={chat} />
            </div>
            <div className="pb-raid-actions">
              <GlassButton onClick={cancel}>بستن</GlassButton>
              <GlassButton disabled={history === 'busy' || history === 'done'} onClick={record}>
                {history === 'done'
                  ? 'در سابقه ثبت شد'
                  : history === 'busy'
                    ? 'در حال ثبت…'
                    : 'ثبت رید انجام‌شده در سابقه'}
              </GlassButton>
            </div>
            {history === 'error' && <p role="alert">ثبت در سابقه انجام نشد. دوباره تلاش کن.</p>}
          </>
        ) : (
          <>
            {phase==='counting'&&<div className="pb-raid-count-preview">{children}</div>}
            <p>
              از کانال <bdi dir="ltr">@{owner}</bdi>
            </p>
            <p role="status">
              {phase === 'blocked'
                ? 'کانال یا پخش زندهٔ مقصد تأیید نشد. از فهرست به‌روز دوباره انتخاب کن.'
                : phase === 'checking'
                  ? 'در حال بررسی کانال و مقصد…'
                  : 'بعد از ۵ ثانیه فرمان کپی می‌شه و چت همین‌جا باز می‌شه. ارسال و تأیید با خودته.'}
            </p>
            <AmberButton autoFocus onClick={cancel}>
              {phase === 'blocked' ? 'بازگشت به فهرست' : 'انصراف از رید'}
            </AmberButton>
          </>
        )}
      </section>
    </dialog>,
    document.body,
  );
}
