import React, { Suspense, lazy } from 'react';
import type { WidgetConfig, WidgetEvent, WidgetEventSource, WidgetType } from '../contract/types';

// Lazy-loadable code-split renderer modules so Browser Source bundles lightly
const AlertsRenderer = lazy(() => import('./renderers/AlertsRenderer').then((m) => ({ default: m.AlertsRenderer })));
const RedeemAlertRenderer = lazy(() => import('./renderers/AlertsRenderer').then((m) => ({ default: m.RedeemAlertRenderer })));
const ChatRenderer = lazy(() => import('./renderers/ChatRenderer').then((m) => ({ default: m.ChatRenderer })));
const GoalRenderer = lazy(() => import('./renderers/GoalRenderer').then((m) => ({ default: m.GoalRenderer })));
const EventLabelsRenderer = lazy(() => import('./renderers/LabelsAndFeedRenderer').then((m) => ({ default: m.EventLabelsRenderer })));
const ActivityFeedRenderer = lazy(() => import('./renderers/LabelsAndFeedRenderer').then((m) => ({ default: m.ActivityFeedRenderer })));
const PinnedMessageRenderer = lazy(() => import('./renderers/LabelsAndFeedRenderer').then((m) => ({ default: m.PinnedMessageRenderer })));
const RecentDonationsMarqueeRenderer = lazy(() => import('./renderers/LabelsAndFeedRenderer').then((m) => ({ default: m.RecentDonationsMarqueeRenderer })));
const EmoteWallRenderer = lazy(() => import('./renderers/EmoteWidgetsRenderer').then((m) => ({ default: m.EmoteWallRenderer })));
const EmoteComboRenderer = lazy(() => import('./renderers/EmoteWidgetsRenderer').then((m) => ({ default: m.EmoteComboRenderer })));
const NowPlayingRenderer = lazy(() => import('./renderers/MediaAndSocialRenderer').then((m) => ({ default: m.NowPlayingRenderer })));
const PollRenderer = lazy(() => import('./renderers/MediaAndSocialRenderer').then((m) => ({ default: m.PollRenderer })));
const ShoutoutRenderer = lazy(() => import('./renderers/MediaAndSocialRenderer').then((m) => ({ default: m.ShoutoutRenderer })));
const ViewerCounterRenderer = lazy(() => import('./renderers/MediaAndSocialRenderer').then((m) => ({ default: m.ViewerCounterRenderer })));
const TheCupRenderer = lazy(() => import('./renderers/InteractiveGamesRenderer').then((m) => ({ default: m.TheCupRenderer })));
const WheelOfFortuneRenderer = lazy(() => import('./renderers/InteractiveGamesRenderer').then((m) => ({ default: m.WheelOfFortuneRenderer })));
const GiveawayWinnerRenderer = lazy(() => import('./renderers/InteractiveGamesRenderer').then((m) => ({ default: m.GiveawayWinnerRenderer })));
const HypeTrainRenderer = lazy(() => import('./renderers/ProgressionTimersRenderer').then((m) => ({ default: m.HypeTrainRenderer })));
const SubathonTimerRenderer = lazy(() => import('./renderers/ProgressionTimersRenderer').then((m) => ({ default: m.SubathonTimerRenderer })));
const CountdownRenderer = lazy(() => import('./renderers/ProgressionTimersRenderer').then((m) => ({ default: m.CountdownRenderer })));
const LeaderboardRenderer = lazy(() => import('./renderers/LeaderboardCreditsRenderer').then((m) => ({ default: m.LeaderboardRenderer })));
const EndCreditsRenderer = lazy(() => import('./renderers/LeaderboardCreditsRenderer').then((m) => ({ default: m.EndCreditsRenderer })));
const ClockRenderer = lazy(() => import('./renderers/InfoUtilityRenderer').then((m) => ({ default: m.ClockRenderer })));
const TickerRenderer = lazy(() => import('./renderers/InfoUtilityRenderer').then((m) => ({ default: m.TickerRenderer })));

export interface WidgetRendererProps {
  config: WidgetConfig;
  eventSource?: WidgetEventSource;
  isPreview?: boolean;
  allowSound?: boolean;
  onReplayEvent?: (ev: WidgetEvent) => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class WidgetErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="px-3 py-2 rounded-lg border border-[#FF5C5C]/40 bg-[#12161C]/90 text-[#F2F5F7] text-xs">
          خطا در رندر ویجت
        </div>
      );
    }
    return this.props.children;
  }
}

export const WidgetRenderer: React.FC<WidgetRendererProps> = ({
  config,
  eventSource,
  isPreview = false,
  allowSound = true,
  onReplayEvent,
}) => {
  const renderInner = () => {
    switch (config.type as WidgetType) {
      case 'alerts':
        return (
          <AlertsRenderer
            config={config as WidgetConfig<'alerts'>}
            eventSource={eventSource}
            isPreview={isPreview}
            allowSound={allowSound}
          />
        );
      case 'redeem-alert':
        return (
          <RedeemAlertRenderer
            config={config as WidgetConfig<'redeem-alert'>}
            eventSource={eventSource}
            isPreview={isPreview}
            allowSound={allowSound}
          />
        );
      case 'chat':
        return <ChatRenderer config={config as WidgetConfig<'chat'>} eventSource={eventSource} isPreview={isPreview} />;
      case 'donation-goal':
      case 'follower-goal':
      case 'subscriber-goal':
      case 'kicks-goal':
        return (
          <GoalRenderer
            config={config as WidgetConfig<'donation-goal' | 'follower-goal' | 'subscriber-goal' | 'kicks-goal'>}
            eventSource={eventSource}
            isPreview={isPreview}
          />
        );
      case 'event-labels':
        return <EventLabelsRenderer config={config as WidgetConfig<'event-labels'>} eventSource={eventSource} isPreview={isPreview} />;
      case 'activity-feed':
        return (
          <ActivityFeedRenderer
            config={config as WidgetConfig<'activity-feed'>}
            eventSource={eventSource}
            isPreview={isPreview}
            onReplay={onReplayEvent}
          />
        );
      case 'pinned-message':
        return <PinnedMessageRenderer config={config as WidgetConfig<'pinned-message'>} eventSource={eventSource} isPreview={isPreview} />;
      case 'recent-donations-marquee':
        return <RecentDonationsMarqueeRenderer config={config as WidgetConfig<'recent-donations-marquee'>} eventSource={eventSource} isPreview={isPreview} />;
      case 'emote-wall':
        return <EmoteWallRenderer config={config as WidgetConfig<'emote-wall'>} eventSource={eventSource} isPreview={isPreview} />;
      case 'emote-combo':
        return <EmoteComboRenderer config={config as WidgetConfig<'emote-combo'>} eventSource={eventSource} isPreview={isPreview} />;
      case 'now-playing':
        return <NowPlayingRenderer config={config as WidgetConfig<'now-playing'>} eventSource={eventSource} isPreview={isPreview} />;
      case 'poll':
        return <PollRenderer config={config as WidgetConfig<'poll'>} eventSource={eventSource} isPreview={isPreview} />;
      case 'shoutout':
        return <ShoutoutRenderer config={config as WidgetConfig<'shoutout'>} eventSource={eventSource} isPreview={isPreview} allowSound={allowSound} />;
      case 'viewer-counter':
        return <ViewerCounterRenderer config={config as WidgetConfig<'viewer-counter'>} eventSource={eventSource} isPreview={isPreview} />;
      case 'the-cup':
        return <TheCupRenderer config={config as WidgetConfig<'the-cup'>} eventSource={eventSource} isPreview={isPreview} />;
      case 'wheel-of-fortune':
        return <WheelOfFortuneRenderer config={config as WidgetConfig<'wheel-of-fortune'>} eventSource={eventSource} allowSound={allowSound} />;
      case 'giveaway-winner':
        return <GiveawayWinnerRenderer config={config as WidgetConfig<'giveaway-winner'>} eventSource={eventSource} isPreview={isPreview} allowSound={allowSound} />;
      case 'hype-train':
        return <HypeTrainRenderer config={config as WidgetConfig<'hype-train'>} eventSource={eventSource} isPreview={isPreview} />;
      case 'subathon-timer':
        return <SubathonTimerRenderer config={config as WidgetConfig<'subathon-timer'>} eventSource={eventSource} />;
      case 'countdown':
        return <CountdownRenderer config={config as WidgetConfig<'countdown'>} />;
      case 'top-donators':
      case 'top-chatters':
      case 'points-streak-leaderboard':
        return (
          <LeaderboardRenderer
            config={config as WidgetConfig<'top-donators' | 'top-chatters' | 'points-streak-leaderboard'>}
            eventSource={eventSource}
            isPreview={isPreview}
          />
        );
      case 'end-credits':
        return <EndCreditsRenderer config={config as WidgetConfig<'end-credits'>} eventSource={eventSource} isPreview={isPreview} />;
      case 'clock':
        return <ClockRenderer config={config as WidgetConfig<'clock'>} />;
      case 'ticker':
        return <TickerRenderer config={config as WidgetConfig<'ticker'>} eventSource={eventSource} isPreview={isPreview} />;
      default:
        return null;
    }
  };

  return (
    <WidgetErrorBoundary>
      <Suspense fallback={null}>{renderInner()}</Suspense>
    </WidgetErrorBoundary>
  );
};
