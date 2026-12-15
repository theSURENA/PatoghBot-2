import React, { Suspense } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { PatoghProvider, usePatogh } from './context/PatoghContext';
import { AuroraBackdrop } from './components/ui/AuroraBackdrop';
import { ToastViewport } from './components/ui/ToastViewport';
import { CommandPalette } from './components/ui/CommandPalette';
import { SupportChatWidget } from './components/ui/SupportChatWidget';
import { YaldaAtmosphere } from './components/ui/YaldaAtmosphere';
import { FloatingNowPlayingWidget } from './components/ui/FloatingNowPlayingWidget';
import { LayoutShell } from './components/LayoutShell';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
const PublicPages = React.lazy(() => import('./pages/PublicPages').then(m => ({ default: m.PublicPages })));
const LiveCockpitPage = React.lazy(() => import('./pages/LiveCockpitPage').then(m => ({ default: m.LiveCockpitPage })));
const DashboardPage = React.lazy(() => import('./pages/DashboardPage').then(m => ({ default: m.DashboardPage })));
const CommandsPage = React.lazy(() => import('./pages/CommandsPage').then(m => ({ default: m.CommandsPage })));
const TimersPage = React.lazy(() => import('./pages/TimersPage').then(m => ({ default: m.TimersPage })));
const PointsShopPage = React.lazy(() => import('./pages/PointsShopPage').then(m => ({ default: m.PointsShopPage })));
const ChannelPointsPage = React.lazy(() => import('./pages/ChannelPointsPage').then(m => ({ default: m.ChannelPointsPage })));
const GifDonationsPage = React.lazy(() => import('./pages/GifDonationsPage').then(m => ({ default: m.GifDonationsPage })));
const RafflePollPage = React.lazy(() => import('./pages/RafflePollPage').then(m => ({ default: m.RafflePollPage })));
const SongsPage = React.lazy(() => import('./pages/SongsPage').then(m => ({ default: m.SongsPage })));
const DonationsPage = React.lazy(() => import('./pages/DonationsPage').then(m => ({ default: m.DonationsPage })));
const WidgetsPage = React.lazy(() => import('./pages/WidgetsPage').then(m => ({ default: m.WidgetsPage })));
const ModeratorsPage = React.lazy(() => import('./pages/ModeratorsPage').then(m => ({ default: m.ModeratorsPage })));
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

const LiveSongs = React.lazy(() => import('./pages/LiveTools').then(m => ({ default: m.LiveSongs })));
const WidgetStudio = React.lazy(() => import('./pages/LiveTools').then(m => ({ default: m.WidgetStudio })));

function Loading() {
  return <div role="status" className="p-8 text-center text-sm text-[var(--text-secondary)]">در حال دریافت اطلاعات…</div>;
}

function AppRouter() {
  const { page, session, hasActiveSession, loadingSession } = usePatogh();

  const isStandaloneOverlay = page === 'obs-monitor' || page === 'raffle-overlay';
  const isChromeless =
    page === 'landing' ||
    page === 'login' ||
    page === 'public' ||
    page === 'miniapp' ||
    page === 'admin' ||
    page === 'not-found' ||
    isStandaloneOverlay;

  if (!isChromeless || page === 'miniapp' || (page === 'obs-monitor' && !new URLSearchParams(location.search).get('token'))) {
    if (loadingSession) return <Loading />;
    if (!hasActiveSession) return <><ToastViewport /><LoginPage /></>;
  }

  const renderDashboardView = () => {
    switch (page) {
      case 'cockpit':
        return <LiveCockpitPage />;
      case 'dashboard':
        return <DashboardPage />;
      case 'commands':
        return <CommandsPage />;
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
        return session.isDemo ? <SongsPage /> : <LiveSongs />;
      case 'donations':
        return <DonationsPage />;
      case 'widgets':
        return session.isDemo ? <WidgetsPage /> : <WidgetStudio />;
      case 'moderators':
        return <ModeratorsPage />;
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
      <FloatingNowPlayingWidget />
      <CommandPalette />
      <ToastViewport />
      {!isStandaloneOverlay &&
        page !== 'not-found' &&
        page !== 'miniapp' &&
        page !== 'admin' && <SupportChatWidget />}

      {page === 'landing' && <LandingPage />}
      {page === 'login' && <LoginPage />}
      {page === 'public' && <Suspense fallback={<Loading />}><PublicPages /></Suspense>}
      {page === 'miniapp' && <Suspense fallback={<Loading />}><TelegramMiniAppPage /></Suspense>}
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

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <PatoghProvider>
        <AppRouter />
      </PatoghProvider>
    </MotionConfig>
  );
}
