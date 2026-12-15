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
import { SongsPage } from '../src/pages/SongsPage';
import { TelegramMiniAppPage } from '../src/pages/TelegramMiniAppPage';

const pages = {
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
    const markup = renderToStaticMarkup(createElement(PatoghProvider, { children: createElement(Page) }));
    assert.match(markup, /[آ-ی]/u);
  });
}
