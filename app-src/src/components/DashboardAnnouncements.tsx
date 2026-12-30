import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Check } from 'lucide-react';
import { requestApi } from '../api/client';
import { usePatogh } from '../context/PatoghContext';
import { AnnouncementCard, type Announcement } from './AnnouncementCard';
import { AmberButton, GlassButton } from './ui/GlassPrimitives';

type Claim = { ok: true; item: Announcement | null };

function createToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

// Mounted solely inside the authenticated dashboard frame. No requests for
// public, demo, admin impersonation, Telegram Mini App or OBS source pages.
export function DashboardAnnouncements() {
  const { session } = usePatogh();
  const eligible = session.authenticated && !session.isDemo && session.role !== 'admin';
  const token = useRef('');
  // A per-mount token must not be shared between duplicated tabs.
  if (!token.current) token.current = createToken();
  const [notice, setNotice] = useState<Announcement | null>(null);
  const current = useRef<Announcement | null>(null);
  const dismissing = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const alive = useRef(false);
  const delayUntil = useRef(0);
  const locallyClosed = useRef(new Set<number>());
  const acknowledged = useRef<number | null>(null);

  function closeLocal() {
    current.current = null;
    setNotice(null);
    setError('');
    acknowledged.current = null;
    delayUntil.current = Date.now() + 15000;
  }

  useEffect(() => {
    alive.current = true;
    if (!eligible) { closeLocal(); return () => { alive.current = false; }; }
    let cancelled = false;
    let fetching = false;
    const body = () => JSON.stringify({ token: token.current });
    const visible = () => document.visibilityState === 'visible' && document.hasFocus();

    async function seen(item: Announcement) {
      if (acknowledged.current === item.id) return;
      const result = await requestApi<{ ok: boolean }>(`/api/dashboard-announcements/${item.id}/seen`, {
        method: 'POST', body: body(),
      });
      if (!cancelled && result.ok && current.current?.id === item.id) acknowledged.current = item.id;
    }
    async function poll() {
      if (cancelled || fetching || dismissing.current || !visible() || Date.now() < delayUntil.current) return;
      // Do not cover an existing confirmation, editor, raid dialog or tutorial.
      if (!current.current && document.querySelector('dialog[open]')) return;
      fetching = true;
      try {
        const r = await requestApi<Claim>('/api/dashboard-announcements/claim', { method: 'POST', body: body() });
        if (cancelled || dismissing.current || Date.now() < delayUntil.current || !r.ok || !r.data?.ok) return;
        if (current.current && r.data.item?.id !== current.current.id) { closeLocal(); return; }
        if (!r.data.item || !visible() || locallyClosed.current.has(r.data.item.id)) return;
        if (!current.current && document.querySelector('dialog[open]')) return;
        if (!current.current) {
          current.current = r.data.item;
          setNotice(r.data.item);
        } else {
          await seen(current.current);
        }
      } finally { fetching = false; }
    }
    // A delayed first check means the dashboard layout is already rendered.
    const first = window.setTimeout(poll, 1000);
    const timer = window.setInterval(poll, 30000);
    window.addEventListener('focus', poll);
    document.addEventListener('visibilitychange', poll);
    return () => {
      cancelled = true; alive.current = false;
      window.clearTimeout(first); window.clearInterval(timer);
      window.removeEventListener('focus',poll);
      document.removeEventListener('visibilitychange',poll);
    };
  }, [eligible, session.channel, session.role]);

  useEffect(() => {
    if (!notice || !eligible || !dialog.current) return;
    const node = dialog.current;
    previouslyFocused.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    try { if (!node.open) node.showModal(); } catch { closeLocal(); return; }
    // Count an opened popup, not just a backend claim. Failed reads retry on poll.
    let active = true;
    void requestApi<{ ok: boolean }>(`/api/dashboard-announcements/${notice.id}/seen`, {
      method: 'POST', body: JSON.stringify({token:token.current}),
    }).then(r => { if (active && r.ok) acknowledged.current = notice.id; });
    const expires = window.setTimeout(closeLocal, Math.max(0,notice.expires_at-Date.now()));
    return () => {
      active=false;
      window.clearTimeout(expires);
      if(node.open)node.close();
      if(previouslyFocused.current?.isConnected)previouslyFocused.current.focus({ preventScroll: true });
    };
  }, [notice?.id,eligible]);

  async function dismiss() {
    const item = current.current;
    if (!item || dismissing.current) return;
    dismissing.current=true; setBusy(true); setError('');
    const r = await requestApi<{ ok: boolean }>(`/api/dashboard-announcements/${item.id}/dismiss`, {
      method: 'POST', body: JSON.stringify({token:token.current}),
    });
    dismissing.current=false;
    if (!alive.current) return;
    setBusy(false);
    // An expired lease can mean another tab has already taken over.
    if (r.ok || r.status===409 || r.status===404) closeLocal();
    else setError(r.error || 'ثبت خواندن پیام انجام نشد. دوباره تلاش کن.');
  }

  if (!eligible || !notice) return null;
  return createPortal(
    <dialog dir="rtl" ref={dialog} className="pa-dialog" aria-labelledby={titleId} onCancel={e => {e.preventDefault(); void dismiss();}}>
      <button className="pa-close" type="button" aria-label="بستن اطلاعیه" disabled={busy} onClick={()=>void dismiss()}><X size={20}/></button>
      <AnnouncementCard item={notice} titleId={titleId}/>
      <div className="pa-actions">
        {error && <>
          <p className="text-xs text-[var(--danger)]" role="alert">{error}</p>
          <GlassButton onClick={()=>{locallyClosed.current.add(notice.id);closeLocal();}}>بستن موقت (بدون ثبت)</GlassButton>
        </>}
        <AmberButton disabled={busy} onClick={()=>void dismiss()}><Check size={17}/>{busy?'در حال ثبت…':'متوجه شدم'}</AmberButton>
        <small>این پیام پس از خواندن دوباره نمایش داده نمی‌شود.</small>
      </div>
    </dialog>,document.body,
  );
}
