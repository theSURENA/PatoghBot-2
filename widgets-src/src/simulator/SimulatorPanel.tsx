import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Coins,
  Flame,
  Gift,
  Heart,
  MessageSquare,
  Music,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Square,
  Star,
  Trash2,
  Users,
  Vote,
  Zap,
} from 'lucide-react';
import type { WidgetEvent } from '../contract/types';
import { FA } from '../i18n/fa';
import { simulatorBus, type AutoDemoIntensity } from './event-bus';
import { formatFaCurrency, formatFaNumber, formatRelativeTimeFa } from '../utils/format';

export const SimulatorPanel: React.FC<{
  activeWidgetType?: string;
}> = ({ activeWidgetType }) => {
  const [open, setOpen] = useState(false);
  const [log, setLog] = useState<WidgetEvent[]>(() => simulatorBus.getRecentEvents());
  const [demoState, setDemoState] = useState(() => simulatorBus.getDemoState());
  const [customAmount, setCustomAmount] = useState(150000);

  useEffect(() => {
    const u1 = simulatorBus.subscribeLog(setLog);
    const u2 = simulatorBus.subscribeDemoState(setDemoState);
    return () => {
      u1();
      u2();
    };
  }, []);

  const eventLabelFa = (ev: WidgetEvent): string => {
    switch (ev.type) {
      case 'follow': return `فالو · ${ev.actor.displayName}`;
      case 'subscribe': return `ساب · ${ev.actor.displayName}`;
      case 'gift_sub': return `ساب هدیه‌ای (${formatFaNumber(Number(ev.data.count ?? 1))}) · ${ev.actor.displayName}`;
      case 'raid': return `رید (${formatFaNumber(Number(ev.data.viewers ?? 10))}) · ${ev.actor.displayName}`;
      case 'donation': return `دونیت ${formatFaCurrency(Number(ev.data.amount ?? 0))} · ${ev.actor.displayName}`;
      case 'redeem': return `ریدیم · ${String(ev.data.rewardTitle ?? '')}`;
      case 'kicks': return `${formatFaNumber(Number(ev.data.count ?? 100))} هدیه · ${ev.actor.displayName}`;
      case 'chat_message': return `چت · ${ev.actor.displayName}`;
      case 'emote': return `ایموت · ${String(ev.data.name ?? '')}`;
      case 'poll_update': return `رأی نظرسنجی`;
      case 'song_update': return `درخواست آهنگ`;
      default: return ev.type;
    }
  };

  return (
    <div className="fixed bottom-4 left-4 z-40 max-w-[calc(100vw-2rem)]" dir="rtl">
      {!open ? (
        <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#0E1216]/90 backdrop-blur-xl p-1.5 shadow-[0_20px_56px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)]">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-[13px] font-bold text-[#F2F5F7] hover:bg-white/5 transition-colors min-h-[40px]"
          >
            <Zap className="w-4 h-4 text-[#B5F23D]" />
            <span>{FA.simulator.title}</span>
            <ChevronUp className="w-4 h-4 text-[#9AA7B4]" />
          </button>

          {activeWidgetType && (
            <button
              type="button"
              onClick={() => simulatorBus.triggerTestForWidgetType(activeWidgetType)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#B5F23D] text-[#0B0D10] text-[12.5px] font-bold hover:bg-[#C4F661] transition-colors min-h-[40px]"
            >
              <Play className="w-3.5 h-3.5" />
              تست سریع
            </button>
          )}

          <button
            type="button"
            onClick={() => (demoState.running ? simulatorBus.stopAutoDemo() : simulatorBus.startAutoDemo())}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-[12.5px] font-bold transition-colors min-h-[40px] ${
              demoState.running
                ? 'bg-[#FF5C5C]/20 text-[#FF5C5C] border border-[#FF5C5C]/40'
                : 'bg-white/5 text-[#F2F5F7] hover:bg-white/10 border border-white/15'
            }`}
          >
            {demoState.running ? (
              <>
                <span className="w-2 h-2 rounded-full bg-[#FF5C5C] animate-pulse" />
                <Square className="w-3 h-3" />
                {FA.simulator.autoDemoStop}
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5 text-[#B5F23D]" />
                {FA.simulator.autoDemoStart}
              </>
            )}
          </button>
        </div>
      ) : (
        <div className="w-[420px] max-w-[calc(100vw-2rem)] rounded-2xl border border-white/15 bg-[#0E1216]/94 backdrop-blur-xl shadow-[0_24px_64px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.12)] overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10 bg-white/[0.03]">
            <div>
              <div className="text-[14px] font-extrabold text-[#F2F5F7] flex items-center gap-2">
                <Zap className="w-4 h-4 text-[#B5F23D]" />
                <span>{FA.simulator.title}</span>
              </div>
              <div className="text-[11.5px] text-[#9AA7B4]">{FA.simulator.subtitle}</div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="بستن پنل شبیه‌ساز"
              className="p-2 rounded-lg text-[#9AA7B4] hover:text-[#F2F5F7] hover:bg-[#232B36]"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3.5 space-y-3.5 max-h-[70vh] overflow-y-auto">
            {/* Event trigger grid */}
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => simulatorBus.trigger('follow')}
                className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12px] font-semibold text-[#F2F5F7] min-h-[40px]"
              >
                <Heart className="w-3.5 h-3.5 text-[#FF5C7A]" />
                فالو
              </button>
              <button
                type="button"
                onClick={() => simulatorBus.trigger('subscribe')}
                className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12px] font-semibold text-[#F2F5F7] min-h-[40px]"
              >
                <Star className="w-3.5 h-3.5 text-[#FFC24B]" />
                ساب
              </button>
              <button
                type="button"
                onClick={() => simulatorBus.trigger('gift_sub', { count: 5 })}
                className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12px] font-semibold text-[#F2F5F7] min-h-[40px]"
              >
                <Gift className="w-3.5 h-3.5 text-[#B5F23D]" />
                ساب هدیه‌ای
              </button>
              <button
                type="button"
                onClick={() => simulatorBus.trigger('raid')}
                className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12px] font-semibold text-[#F2F5F7] min-h-[40px]"
              >
                <Users className="w-3.5 h-3.5 text-[#4CC3FF]" />
                رید
              </button>
              <button
                type="button"
                onClick={() => simulatorBus.trigger('redeem')}
                className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12px] font-semibold text-[#F2F5F7] min-h-[40px]"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#3DDC84]" />
                ریدیم
              </button>
              <button
                type="button"
                onClick={() => simulatorBus.trigger('chat_message')}
                className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12px] font-semibold text-[#F2F5F7] min-h-[40px]"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[#9AA7B4]" />
                پیام چت
              </button>
              <button
                type="button"
                onClick={() => simulatorBus.triggerEmoteWave(14)}
                className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12px] font-semibold text-[#F2F5F7] min-h-[40px]"
              >
                <Flame className="w-3.5 h-3.5 text-[#FF7849]" />
                موج ایموت
              </button>
              <button
                type="button"
                onClick={() => simulatorBus.trigger('poll_update')}
                className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12px] font-semibold text-[#F2F5F7] min-h-[40px]"
              >
                <Vote className="w-3.5 h-3.5 text-[#4CC3FF]" />
                رأی نظرسنجی
              </button>
              <button
                type="button"
                onClick={() => simulatorBus.trigger('song_update')}
                className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12px] font-semibold text-[#F2F5F7] min-h-[40px]"
              >
                <Music className="w-3.5 h-3.5 text-[#B5F23D]" />
                آهنگ بعدی
              </button>
            </div>

            {/* Donation amounts */}
            <div className="rounded-xl border border-[#232B36] bg-[#0B0D10] p-2.5 space-y-2">
              <div className="text-[12px] font-bold text-[#9AA7B4] flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5 text-[#B5F23D]" />
                <span>ارسال دونیت نمونه</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[10000, 50000, 200000, 1000000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => simulatorBus.trigger('donation', { amount: amt })}
                    className="py-1.5 px-1 rounded-lg bg-[#171D26] hover:bg-[#B5F23D] hover:text-[#0B0D10] text-[11.5px] font-bold text-[#F2F5F7] tabular-nums transition-colors"
                  >
                    {amt === 1000000 ? '۱ میلیون' : `${formatFaNumber(amt / 1000)} هزار`}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1000}
                  step={5000}
                  dir="ltr"
                  value={customAmount}
                  onChange={(e) => setCustomAmount(Math.max(1000, Number(e.target.value) || 10000))}
                  aria-label="مبلغ دونیت دلخواه"
                  className="flex-1 rounded-lg bg-[#12161C] border border-[#232B36] px-2.5 py-1.5 text-[12.5px] text-[#F2F5F7] tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => simulatorBus.trigger('donation', { amount: customAmount })}
                  className="px-3 py-1.5 rounded-lg bg-[#B5F23D] text-[#0B0D10] text-[12px] font-bold shrink-0"
                >
                  ارسال دلخواه
                </button>
              </div>
            </div>

            {/* Auto-demo controls */}
            <div className="rounded-xl border border-[#232B36] bg-[#0B0D10] p-2.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => (demoState.running ? simulatorBus.stopAutoDemo() : simulatorBus.startAutoDemo())}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-[12.5px] font-bold transition-colors ${
                    demoState.running ? 'bg-[#FF5C5C] text-[#0B0D10]' : 'bg-[#B5F23D] text-[#0B0D10]'
                  }`}
                >
                  {demoState.running ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {demoState.running ? FA.simulator.autoDemoStop : FA.simulator.autoDemoStart}
                </button>
                <button
                  type="button"
                  onClick={() => simulatorBus.dismissCurrentAlert()}
                  title={FA.simulator.dismissAlert}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12px] text-[#F2F5F7]"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  رد هشدار
                </button>
                <button
                  type="button"
                  onClick={() => simulatorBus.clearScene()}
                  title={FA.simulator.clearScene}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12px] text-[#F2F5F7]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  پاک‌کردن
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="text-[#9AA7B4]">{FA.simulator.intervalSec}:</span>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={2}
                    max={10}
                    value={demoState.intervalSec}
                    onChange={(e) => simulatorBus.setDemoConfig({ intervalSec: Number(e.target.value) })}
                    className="w-24 accent-[#B5F23D]"
                  />
                  <span className="tabular-nums text-[#F2F5F7] w-6">{formatFaNumber(demoState.intervalSec)}ث</span>
                </div>
                <select
                  value={demoState.intensity}
                  aria-label="شدت دموی خودکار"
                  onChange={(e) => simulatorBus.setDemoConfig({ intensity: e.target.value as AutoDemoIntensity })}
                  className="rounded bg-[#171D26] border border-[#232B36] px-2 py-1 text-[12px] text-[#F2F5F7]"
                >
                  <option value="calm">{FA.simulator.intensityCalm}</option>
                  <option value="busy">{FA.simulator.intensityBusy}</option>
                  <option value="storm">{FA.simulator.intensityStorm}</option>
                </select>
              </div>
            </div>

            {/* Event log */}
            <div className="space-y-1.5">
              <div className="text-[12px] font-bold text-[#9AA7B4]">{FA.simulator.logTitle}</div>
              {log.length === 0 ? (
                <div className="text-[12px] text-[#66727F] py-3 text-center border border-dashed border-[#232B36] rounded-lg">
                  {FA.simulator.emptyLog}
                </div>
              ) : (
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {log.slice(0, 15).map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0B0D10] border border-[#232B36] text-[11.5px]"
                    >
                      <span className="truncate text-[#F2F5F7] bidi-isolate">{eventLabelFa(ev)}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[#66727F] tabular-nums">{formatRelativeTimeFa(ev.at)}</span>
                        <button
                          type="button"
                          onClick={() => simulatorBus.replayEvent(ev)}
                          aria-label="پخش دوباره رویداد"
                          className="p-1 rounded text-[#B5F23D] hover:bg-[#171D26]"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
