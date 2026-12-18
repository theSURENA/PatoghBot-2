import { useEffect, useRef, useState } from 'react';
import { requestApi } from '../../api/client';
import { usePatogh } from '../../context/PatoghContext';
import { registry, settings, type Config, type Snapshot, type Status, type Version } from './registry';

function apiFor(kind: string) {
  return function api<T>(path = '', body?: object) {
    return requestApi<T>('/api/widget-studio/' + kind + path, {
      cache: 'no-store',
      headers: { 'X-Patogh-Widget': '1' },
      ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    });
  };
}
const same = (a: Config, b: Config) => JSON.stringify(a) === JSON.stringify(b);
const message = (reason: string, fallback: string) => (/[آ-ی]/.test(reason || '') ? reason : fallback);

export function useStudio(kind: string) {
  const widget = registry.get(kind) ?? registry.get('W00') ?? {
    id: kind || 'W00',
    title: 'ویجت',
    category: 'عمومی',
    width: 640,
    height: 360,
    portrait: [420, 640],
  };
  const defaults: Config = settings(kind);
  const api = apiFor(kind);
  const [eventType, setEventType] = useState('follow');
  const { session, showToast } = usePatogh();
  const demo = session.isDemo;
  const [document, setDocument] = useState<Snapshot>();
  const [status, setStatus] = useState<Status>();
  const [draft, setDraft] = useState<Config>(defaults);
  const [versions, setVersions] = useState<Version[]>([]);
  const [past, setPast] = useState<Config[]>([]);
  const [future, setFuture] = useState<Config[]>([]);
  const [loadingError, setLoadingError] = useState('');
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [deferred, setDeferred] = useState(false);
  const [offline, setOffline] = useState(false);
  const [conflict, setConflict] = useState<Snapshot>();
  const [manualLink, setManualLink] = useState('');
  const dirty = !!document && !same(draft, document.config);
  const key = 'widget-draft:' + document?.id;
  const writing = useRef(false);
  function accept(data: Snapshot) {
    setDocument(data);
    setStatus(data);
    setDraft(data.config);
    setOffline(false);
    setConflict(undefined);
    setSaveError('');
    setDeferred(false);
  }
  useEffect(() => {
    if (demo) return;
    let active = true;
    setLoadingError('');
    api<Snapshot>('/open', {}).then(({ data, error }) => {
      if (!active) return;
      if (!data?.id || !data?.config)
        return setLoadingError(message(error, 'ویجت بارگذاری نشد. اتصال را بررسی کنید.'));
      accept(data);
      try {
        const stored = JSON.parse(localStorage.getItem('widget-draft:' + data.id) || 'null');
        if (stored?.config && !same(stored.config, data.config)) {
          setDraft(stored.config);
          if (stored.revision !== data.revision) setConflict(data);
          else setSaveError('پیش‌نویس ذخیره‌نشده را برگرداندیم.');
        }
      } catch {
        /* Private browsing can disable the optional cache. */
      }
    });
    return () => {
      active = false;
    };
  }, [demo, retry, session.channel]);

  useEffect(() => {
    if (!document || document.deletedAt) return;
    let active = true;
    async function refresh() {
      if (window.document.hidden || writing.current) return;
      const result = await api<Status & { revision: number }>('/status');
      if (!active || writing.current) return;
      setOffline(!result.ok);
      if (result.data) setStatus(result.data);
      if (result.status === 410 || result.data?.revision > document.revision) {
        const current = await api<Snapshot>();
        if (active && !writing.current && current.data) {
          if (dirty) setConflict(current.data);
          else accept(current.data);
        }
      }
    }
    const interval = setInterval(refresh, 2500);
    window.addEventListener('online', refresh);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener('online', refresh);
    };
  }, [document, dirty]);

  function edit(patch: Partial<Config>) {
    setPast((list) => [...list.slice(-49), draft]);
    setFuture([]);
    setDraft({ ...draft, ...patch });
  }
  function undo(redo = false) {
    const list = redo ? future : past;
    if (!list.length || busy) return;
    (redo ? setPast : setFuture)((items) => [...items.slice(-49), draft]);
    (redo ? setFuture : setPast)(list.slice(0, -1));
    setDraft(list.at(-1));
  }
  function cache() {
    try {
      localStorage.setItem(key, JSON.stringify({ revision: document.revision, config: draft }));
    } catch {
      showToast('این مرورگر اجازهٔ نگه‌داشتن پیش‌نویس را نمی‌دهد. این صفحه را باز نگه دارید.', 'error');
    }
  }
  useEffect(() => {
    if (saveError && dirty) cache();
    if (!dirty && saveError) {
      setSaveError('');
      setDeferred(false);
      try {
        localStorage.removeItem(key);
      } catch {}
    }
  }, [draft, dirty, saveError]);

  function discard() {
    accept(conflict || document);
    try {
      localStorage.removeItem(key);
    } catch {}
  }
  async function save() {
    if (writing.current || !document || conflict) return;
    writing.current = true;
    setBusy(true);
    setDeferred(false);
    try {
      const write = await api<{ revision: number }>('/save', { revision: document.revision, config: draft });
      // A lost response can mean the transaction committed. Confirm before retrying.
      const read = await api<Snapshot>();
      if (!read.data?.config || (!write.ok && !same(read.data.config, draft))) {
        cache();
        if (read.data?.revision > document.revision) setConflict(read.data);
        setSaveError(
          write.ok
            ? 'ذخیره هنوز تأیید نشده. دوباره بررسی کنید.'
            : 'ذخیره نشد. ' + message(write.error, 'اتصال را بررسی کنید.'),
        );
        return;
      }
      const changed =
        !same(read.data.config, draft) || (write.ok && read.data.revision !== write.data.revision);
      accept(read.data);
      try {
        localStorage.removeItem(key);
      } catch {}
      showToast(
        changed ? 'مقدار سرور فرق داشت. نسخهٔ سرور را می‌بینید.' : 'ذخیره شد و از سرور بازخوانی شد.',
        changed ? 'info' : 'success',
      );
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!deferred || !dirty || conflict) return;
    const autosave = () => {
      if (navigator.onLine) void save();
    };
    const timer = setInterval(autosave, 8000);
    window.addEventListener('online', autosave);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', autosave);
    };
  }, [deferred, dirty, draft, conflict]);

  async function command(path: string, body: object) {
    const result = await api<Status>(path, body);
    if (result.ok) {
      setStatus(result.data);
      if (path === '/test')
        showToast(
          result.data.connected && !result.data.queue.paused
            ? 'تست به صف پخش فرستاده شد.'
            : 'تست در صف است. پس از اتصال و شروع پخش نمایش داده می‌شود.',
          'info',
        );
    } else showToast(message(result.error, 'فرمان اجرا نشد.'), 'error');
  }
  async function copy(rotate = false, filtered = false) {
    setManualLink('');
    const result = await api<{ url: string }>(
      filtered ? '/filtered-link' : rotate ? '/rotate' : '/link',
      filtered ? { event: eventType, confirmed: rotate } : rotate ? { confirmed: true } : {},
    );
    if (!result.data?.url) return showToast(message(result.error, 'دریافت لینک ممکن نشد.'), 'error');
    const url = location.origin + result.data.url;
    try {
      await navigator.clipboard.writeText(url);
      showToast(rotate ? 'لینک قبلی باطل و لینک جدید کپی شد.' : 'لینک خصوصی کپی شد.', 'success');
    } catch {
      setManualLink(url);
    }
    const read = await api<Snapshot>();
    if (read.data) {
      setStatus(read.data);
      setDocument((prev) => ({ ...prev, hasLink: read.data.hasLink, copyable: read.data.copyable }));
    }
  }
  async function toggleDelete() {
    const result = await api<Snapshot>(document.deletedAt ? '/restore' : '/delete', {
      revision: document.revision,
    });
    const read = await api<Snapshot>();
    if (result.ok && read.data?.revision === result.data.revision) {
      accept(read.data);
      setManualLink('');
    } else showToast('تغییر تأیید نشد. دوباره تلاش کنید.', 'error');
  }
  async function history() {
    const result = await api<{ versions: Version[] }>('/history');
    if (!result.data) {
      showToast('تاریخچه دریافت نشد.', 'error');
      return false;
    }
    setVersions(result.data.versions);
    return true;
  }
  return {
    demo,
    widget,
    defaults,
    eventType,
    setEventType,
    document,
    status,
    draft,
    dirty,
    edit,
    undo,
    canUndo: !!past.length,
    canRedo: !!future.length,
    versions,
    history,
    loadingError,
    reload: () => setRetry((n) => n + 1),
    busy,
    save,
    saveError,
    offline,
    conflict,
    discard,
    rebase: () => {
      setDocument(conflict);
      setConflict(undefined);
      setSaveError('پیش‌نویس را بررسی و ذخیره کنید.');
    },
    deferred,
    defer: () => {
      cache();
      setDeferred(true);
    },
    copy,
    manualLink,
    hideLink: () => setManualLink(''),
    toggleDelete,
    review: (seq: number, approve: boolean) => command('/review', { seq, approve }),
    control: (action: string) => command('/control', { action, confirmed: action === 'clear' }),
    test: () => command('/test', { id: crypto.randomUUID(), event: eventType }),
  };
}
