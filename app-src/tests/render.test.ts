import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PatoghProvider } from '../src/context/PatoghContext';
import { LiveSongs, WidgetStudio } from '../src/pages/LiveTools';
import { CommandsPage } from '../src/pages/CommandsPage';
import { TimersPage } from '../src/pages/TimersPage';
import { DonationsPage } from '../src/pages/DonationsPage';
import { LiveCockpitPage } from '../src/pages/LiveCockpitPage';
import { DashboardPage } from '../src/pages/DashboardPage';
import { RafflePollPage } from '../src/pages/RafflePollPage';
import { ChannelPointsPage } from '../src/pages/ChannelPointsPage';
import { ConnectionsPage } from '../src/pages/ConnectionsPage';
import { ObsMonitorDockPage } from '../src/pages/ObsMonitorDockPage';
import { WidgetsPage } from '../src/pages/WidgetsPage';
import { SongPlayer } from '../src/components/MiniPlayer';
import { SongsPage } from '../src/pages/SongsPage';
import { TelegramMiniAppPage } from '../src/pages/TelegramMiniAppPage';

import { AdminPanelPage } from '../src/pages/AdminPanelPage';
import { DockBuilder } from '../src/pages/DockBuilder';
import { ModeratorsPage } from '../src/pages/ModeratorsPage';
import { SettingsPage } from '../src/pages/SettingsPage';
import { TelegramPage } from '../src/pages/TelegramPage';
import { SupportGuidePage } from '../src/pages/SupportGuidePage';
import { BillingPage } from '../src/pages/BillingPage';
import { ReportsPage } from '../src/pages/ReportsPage';
import { GifDonationsPage } from '../src/pages/GifDonationsPage';
import { PointsShopPage } from '../src/pages/PointsShopPage';
import { Raids } from '../src/pages/StreamTools';

const pages = {
  AdminPanelPage, DockBuilder, ModeratorsPage, SettingsPage, TelegramPage, SupportGuidePage,
  BillingPage, ReportsPage, GifDonationsPage, PointsShopPage, Raids,
  LiveSongs, WidgetStudio,
  CommandsPage,
  TimersPage,
  DonationsPage,
  LiveCockpitPage,
  DashboardPage,
  RafflePollPage,
  ChannelPointsPage,
  ConnectionsPage,
  ObsMonitorDockPage,
  WidgetsPage,
  SongsPage,
  TelegramMiniAppPage,
};

for (const [name, Page] of Object.entries(pages)) {
  test(name + ' renders inside the Studio provider', () => {
    const child = createElement(Page);
    const children = Page === SongsPage ? createElement(SongPlayer, {children: child}) : child;
    const markup = renderToStaticMarkup(createElement(PatoghProvider, {children}));
    if (Page === SongsPage) assert.equal(markup.match(/<audio\b/g)?.length, 1);
    assert.match(markup, /[آ-ی]/u);
  });
}

test('loading keeps its readable label and one decorative loop in both sizes', async () => {
  const { SurfaceState } = await import('../src/components/ui/SurfaceState');
  for (const compact of [true, false]) {
    const html = renderToStaticMarkup(createElement(SurfaceState, { compact, kind: 'loading', title: 'در حال دریافت اطلاعات…' }));
    assert.match(html, /aria-busy="true"/);
    assert.match(html, /role="status"/);
    assert.match(html, /در حال دریافت اطلاعات/);
    assert.equal(html.match(/class="studio-loop"/g)?.length, 1);
  }
  assert.doesNotMatch(renderToStaticMarkup(createElement(SurfaceState, { kind: 'error', title: 'خطا' })), /studio-loop/);
});
