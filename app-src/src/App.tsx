import {miniSession} from './api/miniSession';
import { PublicChrome } from './components/ui/PublicChrome';
import { SetupGate } from './components/SetupGate';
import { SurfaceState } from './components/ui/SurfaceState';
import React, { Suspense } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { getInitialPage, PatoghProvider, usePatogh } from './context/PatoghContext';
import { AuroraBackdrop } from './components/ui/AuroraBackdrop';
import { ToastViewport } from './components/ui/ToastViewport';
import { YaldaAtmosphere } from './components/ui/YaldaAtmosphere';
import { lockedPage } from './access';
// Start the initial route's chunks immediately rather than waiting for its
// Suspense boundary. Other route code/styles stay off the cold entry path.
function chunk<P extends object>(loader: () => Promise<{default: React.ComponentType<P>}>) {
  let pending: ReturnType<typeof loader> | undefined;
  const load = () => pending ??= loader().catch(error => { pending = undefined; throw error; });
  return Object.assign(React.lazy(load), { preload: () => { void load().catch(() => {}); } });
}
const LandingPage = chunk(() => import('./pages/LandingPage').then(m => ({default:m.LandingPage})));
const LoginPage = chunk(() => import('./pages/LoginPage').then(m => ({default:m.LoginPage})));
const CommandPalette = chunk(() => import('./components/ui/CommandPalette').then(m => ({default:m.CommandPalette})));
const SupportChatWidget = chunk(() => import('./components/ui/SupportChatWidget').then(m => ({default:m.SupportChatWidget})));
const DashboardFrame = chunk(() => Promise.all([import('./components/DashboardFrame'),import('./components/announcements.css')]).then(([m])=>m));
const SongsPage = chunk(() => Promise.all([import('./pages/SongsPage'), import('./pages/songs.css')]).then(([m])=>m));
const Automations = chunk(() => Promise.all([import('./pages/automations'), import('./pages/assistant/style.css')]).then(([m])=>m));
const Raids = chunk(() => import('./pages/StreamTools').then(m => ({default:m.Raids})));
const PublicPages = chunk(() => Promise.all([import('./pages/PublicPages'),import('./pages/public-resources.css'),import('./pages/assistant/style.css'),import('./pages/assistant/calendar.css')]).then(([m])=>({default:m.PublicPages})));
const LiveCockpitPage = chunk(() => Promise.all([import('./pages/LiveCockpitPage'), import('./components/ui/live-pulse.css'),import('./pages/assistant/style.css'),import('./pages/assistant/story.css')]).then(([m]) => ({ default: m.LiveCockpitPage })));
const DashboardPage = chunk(() => import('./pages/DashboardPage').then(m => ({ default: m.DashboardPage })));
const ObsPage = chunk(() => import('./pages/obs/Panel'));
const CommandsPage = chunk(() => import('./pages/CommandsPage').then(m => ({ default: m.CommandsPage })));
const TimersPage = chunk(() => import('./pages/TimersPage').then(m => ({ default: m.TimersPage })));
const PointsShopPage = chunk(() => import('./pages/PointsShopPage').then(m => ({ default: m.PointsShopPage })));
const ChannelPointsPage = chunk(() => Promise.all([import('./pages/ChannelPointsPage'), import('./components/action-chain/redeem-stage.css'), import('../../public/js/redeem-render.js')]).then(([m])=>({default:m.ChannelPointsPage})));
const GifDonationsPage = chunk(() => Promise.all([import('./pages/GifDonationsPage'), import('./components/action-chain/redeem-stage.css'), import('../../public/js/redeem-render.js')]).then(([m])=>({default:m.GifDonationsPage})));
const RafflePollPage = chunk(() => import('./pages/RafflePollPage').then(m => ({ default: m.RafflePollPage })));
const DonationsPage = chunk(() => import('./pages/DonationsPage').then(m => ({ default: m.DonationsPage })));
const WidgetStudioPage = chunk(() => import('./pages/widgetStudio/WidgetStudioPage'));
const DockBuilder = chunk(() => Promise.all([import('./pages/DockBuilder'), import('./pages/dock.css')]).then(([m]) => ({ default: m.DockBuilder })));
const ConnectionsPage = chunk(() => import('./pages/ConnectionsPage').then(m => ({ default: m.ConnectionsPage })));
const Assistant=chunk(()=>Promise.all([import('./pages/assistant/Studio'), import('./pages/assistant/style.css'),import('./pages/assistant/story.css'),import('./pages/assistant/calendar.css')]).then(([m])=>m));
const ReportsPage = chunk(() => import('./pages/ReportsPage').then(m => ({ default: m.ReportsPage })));
const TelegramPage = chunk(() => import('./pages/TelegramPage').then(m => ({ default: m.TelegramPage })));
const SettingsPage = chunk(() => import('./pages/SettingsPage').then(m => ({ default: m.SettingsPage })));
const BillingPage = chunk(() => import('./pages/BillingPage').then(m => ({ default: m.BillingPage })));
const SupportGuidePage = chunk(() => import('./pages/SupportGuidePage').then(m => ({ default: m.SupportGuidePage })));
const TelegramMiniAppPage = chunk(() => Promise.all([import('./pages/TelegramMiniAppPage'), import('./components/ui/live-pulse.css'),import('./pages/assistant/style.css'),import('./pages/assistant/story.css'),import('./pages/assistant/calendar.css')]).then(([m])=>({ default: m.TelegramMiniAppPage })));
const AdminPanelPage = chunk(() => Promise.all([import('./pages/AdminPanelPage'),import('./pages/admin-office.css'),import('./components/announcements.css')]).then(([m])=>({default:m.AdminPanelPage})));
const NotFoundPage = chunk(() => import('./pages/NotFoundPage').then(m => ({ default: m.NotFoundPage })));
const ObsMonitorDockPage = chunk(() => Promise.all([import('./pages/ObsMonitorDockPage'), import('./pages/dock.css')]).then(([m])=>({ default: m.ObsMonitorDockPage })));
const RaffleOverlayPage = chunk(() => import('./pages/RaffleOverlayPage').then(m => ({ default: m.RaffleOverlayPage })));

const entry = getInitialPage();
const initialViews = {
  landing: LandingPage, login: LoginPage, public: PublicPages,
  'obs-monitor': ObsMonitorDockPage, 'raffle-overlay': RaffleOverlayPage,
  miniapp: TelegramMiniAppPage, admin: AdminPanelPage, 'not-found': NotFoundPage,
} as const;
if (entry in initialViews) initialViews[entry as keyof typeof initialViews].preload();

function Loading() {
  return <div className="studio-progress-view">
    <SurfaceState kind="loading" title="در حال دریافت اطلاعات…"/>
  </div>;
}

function AppRouter() {
  const { page, setPage, publicTab, loadingSession, sessionUnavailable, hasActiveSession, session, connections, onboarding, reportsUnavailable, boardUnavailable, paletteOpen, supportChatOpen } = usePatogh();

  const isStandaloneOverlay = page === 'obs-monitor' || page === 'raffle-overlay';
  React.useEffect(() => {
    if (!session.authenticated || !hasActiveSession || isStandaloneOverlay || page==='miniapp' || page==='admin') return;
    if (['landing','login','public','not-found'].includes(page)) return;
    DashboardFrame.preload();
    if (page==='cockpit') LiveCockpitPage.preload();
    if (page==='dashboard') DashboardPage.preload();
  },[session.authenticated, hasActiveSession, page, isStandaloneOverlay]);
  const [paletteLoaded, setPaletteLoaded] = React.useState(false);
  const [supportLoaded, setSupportLoaded] = React.useState(false);
  React.useEffect(() => { if (paletteOpen) setPaletteLoaded(true); }, [paletteOpen]);
  React.useEffect(() => {
    if (supportChatOpen || (!isStandaloneOverlay && !['landing','admin','not-found'].includes(page))) setSupportLoaded(true);
  }, [page, supportChatOpen, isStandaloneOverlay]);
  const isChromeless =
    page === 'landing' ||
    page === 'login' ||
    page === 'public' ||
    page === 'miniapp' ||
    page === 'admin' ||
    page === 'not-found' ||
    isStandaloneOverlay;

  // A click on the landing page can precede the session response. Resolve
  // the route only after bootstrap, preserving explicit QR and OAuth flows.
  const loginParams = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
  const normalLogin = page === 'login' && !loginParams.has('code') && loginParams.get('auth') !== 'failed';
  const redirectLogin = normalLogin && !loadingSession && !sessionUnavailable &&
    hasActiveSession && session.authenticated && !session.isDemo;
  React.useEffect(() => {
    if (!redirectLogin) return;
    window.history.replaceState(null, '', '/app/#/dashboard');
    setPage('dashboard');
  }, [redirectLogin, setPage]);
  if (sessionUnavailable && (normalLogin || !isChromeless)) {
    return <div className="studio-wait"><SurfaceState kind="error"
      title="بررسی نشست انجام نشد. اتصال به سرور را دوباره امتحان کنید." onAction={() => location.reload()}/></div>;
  }

  // Never flash preview names and chat while resolving the channel.
  if (redirectLogin || (loadingSession && (normalLogin || !isChromeless || page === 'miniapp' || (page === 'public' && publicTab === 'leaderboard')))) {
    return <div className="studio-wait"><Loading /></div>;
  }

  if(page==='miniapp'){
    // Only the in-site preview can use sample data. Native entry points must
    // never fall back to a stale browser demo after Telegram rejects a launch.
    const preview=location.pathname==='/app/' && location.hash==='#/miniapp?preview=1'
      && !miniSession.init && !miniSession.error && !window.Telegram?.WebApp?.initData
      && window.localStorage.getItem('patogh_demo_session')==='1';
    if((session.isDemo && !preview) || (!session.isDemo && (!miniSession.channel || !hasActiveSession || !session.authenticated)))
      return <div className="studio-mini studio-wait" dir="rtl"><SurfaceState kind={miniSession.error?'error':'empty'}
        title={miniSession.error || 'اتصال تلگرام لازم است'} onAction={()=>location.reload()}>
        در سایت از بخش اتصال‌ها، تلگرام را به کانال وصل کنید. سپس «اتاق کنترل» را از داخل ربات باز کنید.
      </SurfaceState></div>;
    return <><ToastViewport/><Suspense fallback={<Loading/>}><TelegramMiniAppPage/></Suspense></>;
  }
  const setupRequired = session.authenticated && !session.isDemo && session.role === 'streamer' &&
    (!connections.kickConnected || !onboarding.modVerified);
  if (!isChromeless && (!hasActiveSession || setupRequired)) {
    return <>
      <AuroraBackdrop/><ToastViewport/>
      {page === 'support' ? <PublicChrome>
        <Suspense fallback={<Loading />}><SupportGuidePage readOnly/></Suspense>
        <Suspense fallback={null}><SupportChatWidget/></Suspense>
      </PublicChrome> : setupRequired ? <SetupGate/> : <Suspense fallback={<Loading/>}><LoginPage/></Suspense>}
    </>;
  }

  const renderDashboardView = () => {
    if (lockedPage(session,page)) return <SurfaceState kind="empty" title="این بخش برای نقش شما قفل است">
      برای تغییر دسترسی با استریمر کانال هماهنگ کنید.
      <button className="glass-btn px-4 py-2 block mx-auto" onClick={()=>setPage('dashboard')}>بازگشت به داشبورد</button>
    </SurfaceState>;
    if (!session.isDemo && ((reportsUnavailable && ['reports','dashboard'].includes(page)) || (boardUnavailable && page==='points'))) {
      return <SurfaceState kind="error" title="دریافت آمار انجام نشد." onAction={()=>location.reload()}/>;
    }
    switch (page) {
      case 'assistant': return <Assistant key={session.channel}/>;
      case 'cockpit':
        return <LiveCockpitPage />;
      case 'dashboard':
        return <DashboardPage />;
      case 'obs':
        return <ObsPage />;
      case 'commands':
        return <CommandsPage />;
      case 'automations': return <Automations/>;
      case 'raids': return <Raids/>;
      case 'timers':
        return <TimersPage />;
      case 'points':
        return <PointsShopPage />;
      case 'channel-points':
        return <ChannelPointsPage />;
      case 'gif-donations':
        return <GifDonationsPage />;
      case 'raffle':
        return <RafflePollPage />;
      case 'songs':
        return <SongsPage />;
      case 'donations':
        return <DonationsPage />;
      case 'widgets':
        return <WidgetStudioPage />;
      case 'moderators':
        return <SettingsPage initialTab="moderators" />;
      case 'dock': return <DockBuilder/>;
      case 'connections':
        return <ConnectionsPage />;
      case 'reports':
        return <ReportsPage />;
      case 'telegram':
        return <TelegramPage />;
      case 'settings':
        return <SettingsPage />;
      case 'billing':
        return <BillingPage />;
      case 'support':
        return <SupportGuidePage />;
      default:
        return <NotFoundPage />;
    }
  };

  return (
    <>
      {!isStandaloneOverlay && <AuroraBackdrop />}
      <YaldaAtmosphere />
      {(paletteOpen || paletteLoaded) && <Suspense fallback={null}><CommandPalette /></Suspense>}
      <ToastViewport />
      {!isStandaloneOverlay &&
        page !== 'not-found' &&
        page !== 'admin' && (page!=='landing' || supportChatOpen || supportLoaded) && <Suspense fallback={null}><SupportChatWidget /></Suspense>}

      {page === 'landing' && <Suspense fallback={<Loading/>}><LandingPage /></Suspense>}
      {page === 'login' && <Suspense fallback={<Loading/>}><LoginPage /></Suspense>}
      {page === 'public' && <Suspense fallback={<Loading />}><PublicPages /></Suspense>}

      {page === 'admin' && <Suspense fallback={<Loading />}><AdminPanelPage /></Suspense>}
      {page === 'obs-monitor' && <Suspense fallback={<Loading />}><ObsMonitorDockPage /></Suspense>}
      {page === 'raffle-overlay' && <Suspense fallback={<Loading />}><RaffleOverlayPage /></Suspense>}
      {page === 'not-found' && <Suspense fallback={<Loading />}><NotFoundPage /></Suspense>}
      {!isChromeless && (
        <Suspense fallback={<Loading/>}><DashboardFrame key={session.channel}>
          <AnimatePresence mode="wait">
            <motion.div
              key={page}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
            >
              <Suspense fallback={<Loading />}>{renderDashboardView()}</Suspense>
            </motion.div>
          </AnimatePresence>
        </DashboardFrame></Suspense>
      )}
    </>
  );
}

const ObsLink=chunk(()=>import('./pages/obs/Link'));
const obsToken=location.hash.match(/^#obs-link=([\w-]{43})$/)?.[1];
if(obsToken)history.replaceState(null,'',location.pathname);
export default function App() {
  if(obsToken)return <Suspense fallback={<Loading/>}><ObsLink token={obsToken}/></Suspense>;
  return (
    <MotionConfig reducedMotion="user">
      <PatoghProvider>
        <AppRouter />
      </PatoghProvider>
    </MotionConfig>
  );
}
