import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import type { ChannelPointReward, WidgetConfig, WidgetType } from './contract/types';
// Gallery/editor/simulator are lazy: the OBS renderer page must not
// download the editor to show one widget.
const EditorPage = lazy(() => import('./editor/EditorPage').then((m) => ({ default: m.EditorPage })));
const GalleryPage = lazy(() => import('./gallery/GalleryPage').then((m) => ({ default: m.GalleryPage })));
import { PatoghLogo } from './design-system/Logo';
import { FA } from './i18n/fa';
import { PureRenderPage } from './render/PureRenderPage';
const SimulatorPanel = lazy(() => import('./simulator/SimulatorPanel').then((m) => ({ default: m.SimulatorPanel })));
import {
  createWidget,
  deleteWidget,
  duplicateWidget,
  isMaskedToken,
  listChannelPointRewards,
  listWidgets,
  rotateWidgetToken,
  sendWidgetTest,
  updateWidget,
} from './store/api';

// Route editor bookmarks to the dashboard. Do not redirect OBS hashes.
// Both existing OBS link formats continue through PureRenderPage.
const GALLERY_CLOSED = true;

type RouteState =
  | { view: 'gallery' }
  | { view: 'editor'; instanceId: string }
  | { view: 'render'; type: WidgetType; token: string };

function parseRoute(): RouteState {
  if (typeof window === 'undefined') return { view: 'gallery' };
  // OBS Browser Source: /widget/<type>?token=<token> (public, no session)
  const pathMatch = window.location.pathname.match(/^\/widget\/([^/]+)$/);
  if (pathMatch) {
    const params = new URLSearchParams(window.location.search);
    return { view: 'render', type: decodeURIComponent(pathMatch[1]) as WidgetType, token: params.get('token') ?? '' };
  }
  const hash = window.location.hash || '#/widgets';
  const renderMatch = hash.match(/^#\/widget\/([^?]+)(?:\?(.*))?$/);
  if (renderMatch) {
    const params = new URLSearchParams(renderMatch[2] ?? '');
    return { view: 'render', type: renderMatch[1] as WidgetType, token: params.get('token') ?? '' };
  }
  const editorMatch = hash.match(/^#\/widgets\/([^/?]+)$/);
  if (editorMatch) {
    return { view: 'editor', instanceId: decodeURIComponent(editorMatch[1]) };
  }
  return { view: 'gallery' };
}

export default function App() {
  const [route, setRoute] = useState<RouteState>(() => parseRoute());
  const [widgets, setWidgets] = useState<WidgetConfig[]>([]);
  // Batch 18: start empty and always take the real list (even when it
  // is empty). Seeding sample rewards meant a channel with no rewards
  // saw invented ones in the builder as if they were theirs.
  const [rewards, setRewards] = useState<ChannelPointReward[]>([]);
  const [loading, setLoading] = useState(route.view !== 'render');
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState('');
  const [deletedUndo, setDeletedUndo] = useState<{ widget: WidgetConfig; index: number } | null>(null);
  const saveTimers = useRef(new Map<string, number>());
  const toastTimer = useRef(0);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 4200);
  }, []);

  useEffect(() => {
    const onHashChange = () => setRoute(parseRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (route.view === 'render') return;
    if (GALLERY_CLOSED) { window.location.replace('/app/#/widgets'); return; }
    let alive = true;
    listWidgets()
      .then((items) => {
        if (!alive) return;
        setWidgets(items);
        setLoading(false);
      })
      .catch((e: Error) => {
        if (!alive) return;
        setLoadError(e.message || 'بارگذاری ویجت‌ها ناموفق بود');
        setLoading(false);
      });
    listChannelPointRewards().then((real) => {
      if (alive) setRewards(real);
    });
    return () => {
      alive = false;
    };
    // Load once on entry; route changes inside the SPA keep the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const navigateTo = (hash: string) => {
    window.location.hash = hash;
    setRoute(parseRoute());
  };

  // Keep a raw token we just received (create/rotate) in memory: the
  // server only ever returns it masked afterwards.
  const mergeServerWidget = useCallback((server: WidgetConfig, local?: WidgetConfig): WidgetConfig => {
    if (local && !isMaskedToken(local) && isMaskedToken(server)) {
      return { ...server, token: local.token, token_masked: false } as WidgetConfig;
    }
    return server;
  }, []);

  const handleCreateWidget = useCallback(
    async (cfg: WidgetConfig) => {
      try {
        const out = await createWidget(cfg);
        setWidgets((prev) => [out.widget, ...prev]);
        navigateTo(`#/widgets/${encodeURIComponent(out.widget.id)}`);
        showToast('ویجت ساخته شد؛ لینک OBS را همین حالا کپی کنید، توکن فقط یک بار نمایش داده می‌شود.');
      } catch (e) {
        showToast((e as Error).message);
      }
    },
    [showToast],
  );

  const handleUpdateWidget = useCallback(
    (updated: WidgetConfig) => {
      setWidgets((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      const timers = saveTimers.current;
      window.clearTimeout(timers.get(updated.id));
      timers.set(
        updated.id,
        window.setTimeout(() => {
          updateWidget(updated)
            .then((server) => {
              setWidgets((prev) =>
                prev.map((w) => (w.id === server.id ? mergeServerWidget(server, w) : w)),
              );
            })
            .catch((e: Error) => showToast(`ذخیره ویجت ناموفق بود: ${e.message}`));
        }, 600),
      );
    },
    [mergeServerWidget, showToast],
  );

  const handleDuplicateWidget = useCallback(
    async (source: WidgetConfig) => {
      try {
        const out = await duplicateWidget(source.id);
        setWidgets((prev) => [out.widget, ...prev]);
        showToast('کپی ساخته شد؛ لینک OBS کپی توکن تازه خودش را دارد.');
      } catch (e) {
        showToast((e as Error).message);
      }
    },
    [showToast],
  );

  const handleDeleteWidget = useCallback(
    async (id: string) => {
      const idx = widgets.findIndex((w) => w.id === id);
      if (idx === -1) return;
      const removed = widgets[idx];
      setWidgets((prev) => prev.filter((w) => w.id !== id));
      try {
        await deleteWidget(id);
        setDeletedUndo({ widget: removed, index: idx });
        window.setTimeout(() => {
          setDeletedUndo((curr) => (curr?.widget.id === id ? null : curr));
        }, 5200);
      } catch (e) {
        setWidgets((prev) => {
          const next = [...prev];
          next.splice(Math.min(idx, next.length), 0, removed);
          return next;
        });
        showToast((e as Error).message);
      }
    },
    [widgets, showToast],
  );

  const handleUndoDelete = useCallback(async () => {
    if (!deletedUndo) return;
    const { widget, index } = deletedUndo;
    setDeletedUndo(null);
    try {
      // Undo recreates the config as a new instance (new id + token);
      // the old OBS link stays dead, which the toast says plainly.
      const out = await createWidget({ ...widget, token: '' });
      setWidgets((prev) => {
        const next = [...prev];
        next.splice(Math.min(index, next.length), 0, out.widget);
        return next;
      });
      showToast('ویجت برگشت، اما با لینک OBS تازه؛ لینک قبلی دیگر کار نمی‌کند.');
    } catch (e) {
      showToast((e as Error).message);
    }
  }, [deletedUndo, showToast]);

  const handleImportWidgets = useCallback(
    async (imported: WidgetConfig[]) => {
      const created: WidgetConfig[] = [];
      for (const cfg of imported) {
        try {
          const out = await createWidget({ ...cfg, token: '' });
          created.push(out.widget);
        } catch (e) {
          showToast((e as Error).message);
        }
      }
      if (created.length > 0) {
        setWidgets((prev) => [...created, ...prev]);
        showToast(`${created.length.toLocaleString('fa-IR')} ویجت وارد شد.`);
      }
    },
    [showToast],
  );

  const handleRotateToken = useCallback(
    async (id: string): Promise<WidgetConfig | null> => {
      try {
        const out = await rotateWidgetToken(id);
        setWidgets((prev) => prev.map((w) => (w.id === id ? out.widget : w)));
        showToast('توکن تازه ساخته شد؛ لینک قبلی OBS دیگر کار نمی‌کند.');
        return out.widget;
      } catch (e) {
        showToast((e as Error).message);
        return null;
      }
    },
    [showToast],
  );

  const handleTestEvent = useCallback(
    async (id: string) => {
      try {
        await sendWidgetTest(id);
        showToast('رویداد تست به همین ویجت در OBS فرستاده شد.');
      } catch (e) {
        showToast((e as Error).message);
      }
    },
    [showToast],
  );

  if (route.view === 'render') {
    return <PureRenderPage type={route.type} token={route.token} />;
  }

  if (GALLERY_CLOSED) {
    return (
      <main dir="rtl" style={{ minHeight: '100dvh', display: 'grid', placeContent: 'center', textAlign: 'center', color: '#F5B544', background: '#0C0A12' }}>
        <h1>ویجت‌ها</h1>
        <p>در حال باز کردن ویرایشگر…</p>
        <a href="/app/#/widgets" style={{color: 'inherit'}}>بازگشت به داشبورد</a>
      </main>
    );
  }

  const editingWidget =
    route.view === 'editor' ? widgets.find((w) => w.id === route.instanceId) ?? null : null;

  return (
    <div dir="rtl" className="min-h-screen bg-[#0B0D10] text-[#F2F5F7]">
      {loading ? (
        <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-[14px] text-[#9AA7B4]">
          <PatoghLogo size={38} showBeta />
          <span>در حال بارگذاری ویجت‌ها…</span>
        </div>
      ) : loadError ? (
        <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center">
          <PatoghLogo size={38} showBeta />
          <div className="text-[16px] font-extrabold text-[#FF5C5C]">بارگذاری ویجت‌ها ناموفق بود</div>
          <div className="text-[13px] text-[#9AA7B4]">{loadError}</div>
          <div className="flex items-center gap-2">
            <a href="/login.html" className="px-4 py-2 rounded-xl bg-[#B5F23D] text-[#0B0D10] text-[13px] font-extrabold">
              ورود با حساب استریم
            </a>
            <a href="/" className="px-4 py-2 rounded-xl border border-white/15 bg-white/5 text-[#F2F5F7] text-[13px] font-bold">
              خانه
            </a>
          </div>
        </div>
      ) : route.view === 'editor' && editingWidget ? (
        <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-[14px] text-[#9AA7B4]">در حال بارگذاری ویرایشگر…</div>}>
        <EditorPage
          widget={editingWidget}
          rewards={rewards}
          onChangeWidget={handleUpdateWidget}
          onChangeRewards={setRewards}
          onBack={() => navigateTo('#/widgets')}
          onRotateToken={handleRotateToken}
          onTestEvent={handleTestEvent}
        />
        </Suspense>
      ) : (
        <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-[14px] text-[#9AA7B4]">در حال بارگذاری گالری…</div>}>
        <GalleryPage
          widgets={widgets}
          onCreateWidget={handleCreateWidget}
          onUpdateWidget={handleUpdateWidget}
          onDeleteWidget={handleDeleteWidget}
          onDuplicateWidget={handleDuplicateWidget}
          onOpenEditor={(id) => navigateTo(`#/widgets/${encodeURIComponent(id)}`)}
          onImportWidgets={handleImportWidgets}
          onRotateToken={handleRotateToken}
        />
        </Suspense>
      )}

      {deletedUndo && (
        <div
          role="status"
          className="fixed bottom-20 right-4 z-50 flex items-center gap-3 rounded-xl border border-white/15 bg-[#0E1216]/94 backdrop-blur-xl px-4 py-3 shadow-[0_20px_56px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)]"
        >
          <span className="text-[13px] font-semibold text-[#F2F5F7]">
            {FA.gallery.deletedToast} ({deletedUndo.widget.name})
          </span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="px-3 py-1.5 rounded-lg bg-[#B5F23D] text-[#0B0D10] text-[12.5px] font-extrabold"
          >
            {FA.gallery.undoBtn}
          </button>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 left-4 sm:left-auto z-50 max-w-md rounded-xl border border-white/15 bg-[#0E1216]/94 backdrop-blur-xl px-4 py-3 shadow-[0_20px_56px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)] text-[13px] font-semibold text-[#F2F5F7]"
        >
          {toast}
        </div>
      )}

      <Suspense fallback={null}><SimulatorPanel activeWidgetType={editingWidget?.type} /></Suspense>
    </div>
  );
}
