import {miniSession} from './api/miniSession';
import { PublicChrome } from './components/ui/PublicChrome';
import { SetupGate } from './components/SetupGate';
import { SurfaceState } from './components/ui/SurfaceState';
import React, { Suspense } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { PatoghProvider, usePatogh } from './context/PatoghContext';
import { AuroraBackdrop } from './components/ui/AuroraBackdrop';
import { ToastViewport } from './components/ui/ToastViewport';
import { CommandPalette } from './components/ui/CommandPalette';
import { SupportChatWidget } from './components/ui/SupportChatWidget';
import { YaldaAtmosphere } from './components/ui/YaldaAtmosphere';
import { LayoutShell } from './components/LayoutShell';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
const SongsPage = React.lazy(() => import('./pages/SongsPage'));
const Automations = React.lazy(() => import('./pages/automations'));
const Raids = React.lazy(() => import('./pages/StreamTools').then(m => ({default:m.Raids})));
const PublicPages = React.lazy(() => import('./pages/PublicPages').then(m => ({ default: m.PublicPages })));
const LiveCockpitPage = React.lazy(() => import('./pages/LiveCockpitPage').then(m => ({ default: m.LiveCockpitPage })));
const DashboardPage = React.lazy(() => import('./pages/DashboardPage').then(m => ({ default: m.DashboardPage })));
const CommandsPage = React.lazy(() => import('./pages/CommandsPage').then(m => ({ default: m.CommandsPage })));
const TimersPage = React.lazy(() => import('./pages/TimersPage').then(m => ({ default: m.TimersPage })));
const PointsShopPage = React.lazy(() => import('./pages/PointsShopPage').then(m => ({ default: m.PointsShopPage })));
const ChannelPointsPage = React.lazy(() => import('./pages/ChannelPointsPage').then(m => ({ default: m.ChannelPointsPage })));
const GifDonationsPage = React.lazy(() => import('./pages/GifDonationsPage').then(m => ({ default: m.GifDonationsPage })));
const RafflePollPage = React.lazy(() => import('./pages/RafflePollPage').then(m => ({ default: m.RafflePollPage })));
const DonationsPage = React.lazy(() => import('./pages/DonationsPage').then(m => ({ default: m.DonationsPage })));
const WidgetsPage = React.lazy(() => import('./pages/WidgetsPage').then(m => ({ default: m.WidgetsPage })));
const ModeratorsPage = React.lazy(() => import('./pages/ModeratorsPage').then(m => ({ default: m.ModeratorsPage })));
const DockBuilder = React.lazy(() => import('./pages/DockBuilder').then(m => ({ default: m.DockBuilder })));
const ConnectionsPage = React.lazy(() => import('./pages/ConnectionsPage').then(m => ({ default: m.ConnectionsPage })));
const ReportsPage = React.lazy(() => import('./pages/ReportsPage').then(m => ({ default: m.ReportsPage })));
const TelegramPage = React.lazy(() => import('./pages/TelegramPage').then(m => ({ default: m.TelegramPage })));
const SettingsPage = React.lazy(() => import('./pages/SettingsPage').then(m => ({ default: m.SettingsPage })));
const BillingPage = React.lazy(() => import('./pages/BillingPage').then(m => ({ default: m.BillingPage })));
const SupportGuidePage = React.lazy(() => import('./pages/SupportGuidePage').then(m => ({ default: m.SupportGuidePage })));
const TelegramMiniAppPage = React.lazy(() => import('./pages/TelegramMiniAppPage').then(m => ({ default: m.TelegramMiniAppPage })));
const AdminPanelPage = React.lazy(() => import('./pages/AdminPanelPage').then(m => ({ default: m.AdminPanelPage })));
const NotFoundPage = React.lazy(() => import('./pages/NotFoundPage').then(m => ({ default: m.NotFoundPage })));
const ObsMonitorDockPage = React.lazy(() => import('./pages/ObsMonitorDockPage').then(m => ({ default: m.ObsMonitorDockPage })));
const RaffleOverlayPage = React.lazy(() => import('./pages/RaffleOverlayPage').then(m => ({ default: m.RaffleOverlayPage })));

// Temporarily closed sections (batch 28): widgets show a
// coming-soon state; existing OBS widget token URLs are server routes and
// keep working untouched.
function ComingSoonSection({ title }: { title: string }) {
  return (
    <div className="glass-panel rounded-3xl px-6 py-16 text-center space-y-3">
      <span className="inline-flex px-3 py-1 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] text-xs font-extrabold">
        درحال ساخت
      </span>
      <h2 className="text-lg font-extrabold text-[var(--text-primary)]">{title}</h2>
      <p className="text-sm text-[var(--text-secondary)] leading-7 max-w-md mx-auto">
        این بخش موقتاً بسته است و داریم نسخه‌ی بهترش را می‌سازیم؛ به‌زودی برمی‌گردد.
      </p>
    </div>
  );
}


function Loading() {
  return <div className="studio-progress-view">
    <SurfaceState kind="loading" title="در حال دریافت اطلاعات…"/>
  </div>;
}

function AppRouter() {
  const { page, setPage, publicTab, loadingSession, sessionUnavailable, hasActiveSession, session, connections, onboarding, reportsUnavailable, boardUnavailable } = usePatogh();

  const isStandaloneOverlay = page === 'obs-monitor' || page === 'raffle-overlay';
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
    window.history.replaceState(null, '', '/#/dashboard');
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
    if(!miniSession.channel || !hasActiveSession || !session.authenticated || session.isDemo)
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
        <SupportChatWidget/>
      </PublicChrome> : setupRequired ? <SetupGate/> : <LoginPage/>}
    </>;
  }

  const renderDashboardView = () => {
    if (!session.isDemo && ((reportsUnavailable && ['reports','dashboard'].includes(page)) || (boardUnavailable && page==='points'))) {
      return <SurfaceState kind="error" title="دریافت آمار انجام نشد." onAction={()=>location.reload()}/>;
    }
    switch (page) {
      case 'cockpit':
        return <LiveCockpitPage />;
      case 'dashboard':
        return <DashboardPage />;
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
        return <ComingSoonSection title="ویجت‌ها" />;
      case 'moderators':
        return <ModeratorsPage />;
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
      {!isStandaloneOverlay && page !== 'landing' && <AuroraBackdrop />}
      <YaldaAtmosphere />
      {/* The player lives only on the song page to avoid duplicate audio. */}
      <CommandPalette />
      <ToastViewport />
      {!isStandaloneOverlay &&
        page !== 'not-found' &&
        page !== 'admin' && <SupportChatWidget />}

      {page === 'landing' && <LandingPage />}
      {page === 'login' && <LoginPage />}
      {page === 'public' && <Suspense fallback={<Loading />}><PublicPages /></Suspense>}

      {page === 'admin' && <Suspense fallback={<Loading />}><AdminPanelPage /></Suspense>}
      {page === 'obs-monitor' && <Suspense fallback={<Loading />}><ObsMonitorDockPage /></Suspense>}
      {page === 'raffle-overlay' && <Suspense fallback={<Loading />}><RaffleOverlayPage /></Suspense>}
      {page === 'not-found' && <Suspense fallback={<Loading />}><NotFoundPage /></Suspense>}
      {!isChromeless && (
        <LayoutShell>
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
        </LayoutShell>
      )}
    </>
  );
}

const ObsLink=React.lazy(()=>import('./pages/obs/Link'));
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
