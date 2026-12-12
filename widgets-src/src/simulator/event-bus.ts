import { BUILTIN_EMOTES } from '../design-system/media';
import type { WidgetEvent, WidgetEventSource, WidgetEventType } from '../contract/types';
import {
  INITIAL_SAMPLE_POLL,
  SAMPLE_CHANNEL,
  SAMPLE_CHAT_MESSAGES,
  SAMPLE_DONATION_MESSAGES,
  SAMPLE_SONGS,
  SAMPLE_VIEWERS,
  pickRandom,
} from './sample-data';

export type AutoDemoIntensity = 'calm' | 'busy' | 'storm';

export interface EventBusOptions {
  seedInitial?: boolean;
}

export class SimulatorEventBus implements WidgetEventSource {
  private listeners = new Set<(event: WidgetEvent) => void>();
  private log: WidgetEvent[] = [];
  private logListeners = new Set<(log: WidgetEvent[]) => void>();
  private demoTimer: number | null = null;
  private demoRunning = false;
  private demoIntervalSec = 4;
  private demoIntensity: AutoDemoIntensity = 'busy';
  private demoStateListeners = new Set<(state: { running: boolean; intervalSec: number; intensity: AutoDemoIntensity }) => void>();
  private songIdx = 0;

  subscribe(listener: (event: WidgetEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  subscribeLog(listener: (log: WidgetEvent[]) => void): () => void {
    this.logListeners.add(listener);
    listener(this.log);
    return () => {
      this.logListeners.delete(listener);
    };
  }

  subscribeDemoState(listener: (state: { running: boolean; intervalSec: number; intensity: AutoDemoIntensity }) => void): () => void {
    this.demoStateListeners.add(listener);
    listener(this.getDemoState());
    return () => {
      this.demoStateListeners.delete(listener);
    };
  }

  getRecentEvents(): WidgetEvent[] {
    return this.log;
  }

  getDemoState() {
    return {
      running: this.demoRunning,
      intervalSec: this.demoIntervalSec,
      intensity: this.demoIntensity,
    };
  }

  emit(event: WidgetEvent): void {
    this.log = [event, ...this.log].slice(0, 60);
    for (const l of this.listeners) {
      l(event);
    }
    for (const ll of this.logListeners) {
      ll(this.log);
    }
  }

  replayEvent(event: WidgetEvent): void {
    const cloned: WidgetEvent = {
      ...event,
      id: `ev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      at: new Date().toISOString(),
    };
    this.emit(cloned);
  }

  dismissCurrentAlert(): void {
    this.emit({
      id: `sig_${Date.now().toString(36)}`,
      type: 'control_signal',
      at: new Date().toISOString(),
      channel: SAMPLE_CHANNEL,
      actor: SAMPLE_VIEWERS[0],
      data: { action: 'dismiss_alert' },
    });
  }

  clearScene(): void {
    this.emit({
      id: `sig_${Date.now().toString(36)}`,
      type: 'control_signal',
      at: new Date().toISOString(),
      channel: SAMPLE_CHANNEL,
      actor: SAMPLE_VIEWERS[0],
      data: { action: 'clear_scene' },
    });
  }

  private buildEvent(type: WidgetEventType, custom?: Record<string, unknown>): WidgetEvent {
    const actor = pickRandom(SAMPLE_VIEWERS);
    const id = `ev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const at = new Date().toISOString();

    switch (type) {
      case 'follow':
        return { id, type, at, channel: SAMPLE_CHANNEL, actor, data: { ...custom } };
      case 'subscribe':
        return {
          id,
          type,
          at,
          channel: SAMPLE_CHANNEL,
          actor,
          data: { months: 1 + Math.floor(Math.random() * 14), tier: '1', ...custom },
        };
      case 'gift_sub': {
        const count = typeof custom?.count === 'number' ? custom.count : [1, 3, 5, 10][Math.floor(Math.random() * 4)];
        const recipients = SAMPLE_VIEWERS.slice(0, Math.min(count, 4)).map((v) => v.displayName);
        return { id, type, at, channel: SAMPLE_CHANNEL, actor, data: { count, recipients, ...custom } };
      }
      case 'raid':
        return {
          id,
          type,
          at,
          channel: SAMPLE_CHANNEL,
          actor,
          data: { viewers: 12 + Math.floor(Math.random() * 140), ...custom },
        };
      case 'donation': {
        const amount = typeof custom?.amount === 'number'
          ? custom.amount
          : [25000, 50000, 150000, 350000, 1000000][Math.floor(Math.random() * 5)];
        return {
          id,
          type,
          at,
          channel: SAMPLE_CHANNEL,
          actor,
          data: {
            amount,
            currency: 'IRT',
            message: pickRandom(SAMPLE_DONATION_MESSAGES),
            source: Math.random() > 0.4 ? 'donofa' : 'reymit',
            ...custom,
          },
        };
      }
      case 'redeem':
        return {
          id,
          type,
          at,
          channel: SAMPLE_CHANNEL,
          actor,
          data: {
            rewardId: 'rw_msg_stream',
            rewardTitle: pickRandom(['پخش صدای بوق', 'نمایش عکس گربه', 'هایدرات', 'انتخاب بازی', 'پیام روی استریم']),
            cost: 500,
            message: 'این جایزه برای انرژی گرفتن استریم!',
            ...custom,
          },
        };
      case 'kicks':
        return {
          id,
          type,
          at,
          channel: SAMPLE_CHANNEL,
          actor,
          data: { count: [100, 250, 500, 1000][Math.floor(Math.random() * 4)], message: 'برای حمایت از پاتوق!', ...custom },
        };
      case 'chat_message': {
        const msg = pickRandom(SAMPLE_CHAT_MESSAGES);
        return {
          id,
          type,
          at,
          channel: SAMPLE_CHANNEL,
          actor,
          data: {
            id,
            text: msg.text,
            emotes: msg.emotes,
            replyTo: msg.replyTo,
            isCommand: msg.isCommand,
            isBot: msg.isBot,
            ...custom,
          },
        };
      }
      case 'emote': {
        const em = pickRandom(BUILTIN_EMOTES);
        return {
          id,
          type,
          at,
          channel: SAMPLE_CHANNEL,
          actor,
          data: { emoteId: em.id, name: em.name, url: em.svgDataUri, channelOnly: em.channelOnly, ...custom },
        };
      }
      case 'poll_update': {
        const opt = pickRandom(INITIAL_SAMPLE_POLL.options);
        return {
          id,
          type,
          at,
          channel: SAMPLE_CHANNEL,
          actor,
          data: { optionId: opt.id, deltaVotes: 1 + Math.floor(Math.random() * 4), ...custom },
        };
      }
      case 'song_update': {
        this.songIdx = (this.songIdx + 1) % SAMPLE_SONGS.length;
        const song = SAMPLE_SONGS[this.songIdx];
        return {
          id,
          type,
          at,
          channel: SAMPLE_CHANNEL,
          actor: { ...actor, displayName: song.requester },
          data: { ...song, elapsedSec: 10, ...custom },
        };
      }
      case 'viewer_count':
        return {
          id,
          type,
          at,
          channel: SAMPLE_CHANNEL,
          actor,
          data: { count: 140 + Math.floor(Math.random() * 95), ...custom },
        };
      case 'shoutout':
        return {
          id,
          type,
          at,
          channel: SAMPLE_CHANNEL,
          actor,
          data: { category: 'Valorant · شوتر رقابتی', followers: 4280 + Math.floor(Math.random() * 1200), ...custom },
        };
      case 'wheel_spin':
        return { id, type, at, channel: SAMPLE_CHANNEL, actor, data: { ...custom } };
      case 'giveaway_winner':
        return {
          id,
          type,
          at,
          channel: SAMPLE_CHANNEL,
          actor,
          data: { participantsCount: 84 + Math.floor(Math.random() * 40), ...custom },
        };
      default:
        return { id, type, at, channel: SAMPLE_CHANNEL, actor, data: { ...custom } };
    }
  }

  trigger(type: WidgetEventType, custom?: Record<string, unknown>): WidgetEvent {
    const ev = this.buildEvent(type, custom);
    this.emit(ev);
    return ev;
  }

  triggerEmoteWave(count = 14): void {
    const emote = pickRandom(BUILTIN_EMOTES);
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        const chosen = i < Math.ceil(count * 0.65) ? emote : pickRandom(BUILTIN_EMOTES);
        this.trigger('emote', {
          emoteId: chosen.id,
          name: chosen.name,
          url: chosen.svgDataUri,
          channelOnly: chosen.channelOnly,
        });
      }, i * 95);
    }
  }

  triggerTestForWidgetType(widgetType: string): void {
    switch (widgetType) {
      case 'alerts':
        this.trigger(pickRandom(['follow', 'subscribe', 'donation', 'raid', 'gift_sub'] as WidgetEventType[]));
        break;
      case 'redeem-alert':
        this.trigger('redeem');
        break;
      case 'chat':
        this.trigger('chat_message');
        break;
      case 'donation-goal':
        this.trigger('donation', { amount: 250000 });
        break;
      case 'follower-goal':
        this.trigger('follow');
        break;
      case 'subscriber-goal':
        this.trigger('subscribe');
        break;
      case 'kicks-goal':
        this.trigger('kicks', { count: 500 });
        break;
      case 'emote-wall':
      case 'emote-combo':
        this.triggerEmoteWave(12);
        break;
      case 'now-playing':
        this.trigger('song_update');
        break;
      case 'poll':
        this.trigger('poll_update');
        break;
      case 'shoutout':
        this.trigger('shoutout');
        break;
      case 'viewer-counter':
        this.trigger('viewer_count');
        break;
      case 'wheel-of-fortune':
        this.trigger('wheel_spin');
        break;
      case 'giveaway-winner':
        this.trigger('giveaway_winner');
        break;
      case 'hype-train':
      case 'subathon-timer':
      case 'the-cup':
        this.trigger('subscribe');
        setTimeout(() => this.trigger('donation', { amount: 150000 }), 350);
        break;
      case 'end-credits':
        this.trigger('control_signal', { action: 'restart_credits' });
        break;
      case 'pinned-message':
        this.trigger('pinned_message', { text: 'لینک دیسکورد و قوانین جدید در چت سنجاق شد!', senderName: 'امیررضا' });
        break;
      default:
        this.trigger('donation', { amount: 100000 });
        break;
    }
  }

  setDemoConfig(config: { intervalSec?: number; intensity?: AutoDemoIntensity }): void {
    if (typeof config.intervalSec === 'number') {
      this.demoIntervalSec = Math.max(2, Math.min(10, config.intervalSec));
    }
    if (config.intensity) {
      this.demoIntensity = config.intensity;
    }
    if (this.demoRunning) {
      this.stopAutoDemo();
      this.startAutoDemo();
    } else {
      this.notifyDemoState();
    }
  }

  startAutoDemo(): void {
    if (this.demoRunning) return;
    this.demoRunning = true;
    this.notifyDemoState();

    const fireBurst = () => {
      const pool: WidgetEventType[] = [
        'chat_message',
        'chat_message',
        'follow',
        'donation',
        'subscribe',
        'emote',
        'poll_update',
        'viewer_count',
        'kicks',
        'redeem',
      ];
      const count = this.demoIntensity === 'calm' ? 1 : this.demoIntensity === 'busy' ? 2 : 4;
      for (let i = 0; i < count; i++) {
        const chosen = pickRandom(pool);
        if (chosen === 'emote' && this.demoIntensity !== 'calm') {
          this.triggerEmoteWave(this.demoIntensity === 'storm' ? 10 : 5);
        } else {
          this.trigger(chosen);
        }
      }
    };

    fireBurst();
    this.demoTimer = window.setInterval(fireBurst, this.demoIntervalSec * 1000);
  }

  stopAutoDemo(): void {
    if (this.demoTimer !== null) {
      window.clearInterval(this.demoTimer);
      this.demoTimer = null;
    }
    if (this.demoRunning) {
      this.demoRunning = false;
      this.notifyDemoState();
    }
  }

  private notifyDemoState(): void {
    const state = this.getDemoState();
    for (const l of this.demoStateListeners) {
      l(state);
    }
  }
}

export const simulatorBus = new SimulatorEventBus();
