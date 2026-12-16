import React, { useState } from 'react';
import {
  Clock,
  Globe,
  Image as ImageIcon,
  MessageSquare,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Video,
  Volume2,
} from 'lucide-react';
import type { ChannelPointReward, RewardAction, RewardActionType } from '../contract/types';
import { BuiltinMediaArtwork } from '../design-system/media';
import { playWidgetSound, speakTts } from '../design-system/sound';
import { filterProfanity, formatFaNumber, hexToRgba, interpolateTemplate } from '../utils/format';
import { NumberField, SegmentedField, SwitchField, TextField } from './controls/Fields';
import { MediaField, SoundField } from './controls/MediaSoundFields';

const ACTION_LABELS: Record<RewardActionType, { label: string; icon: React.FC<{ className?: string }> }> = {
  play_sound: { label: 'پخش صدا', icon: Volume2 },
  show_video: { label: 'نمایش ویدیو', icon: Video },
  show_image: { label: 'نمایش عکس / GIF', icon: ImageIcon },
  text_alert: { label: 'هشدار متنی', icon: Sparkles },
  tts: { label: 'خواندن با صدا (TTS)', icon: MessageSquare },
  chat_message: { label: 'پیام در چت', icon: MessageSquare },
  webhook: { label: 'وب‌هوک (پیشرفته)', icon: Globe },
};

export const ChannelPointsBuilder: React.FC<{
  rewards: ChannelPointReward[];
  onChangeRewards: (next: ChannelPointReward[]) => void;
  onBack?: () => void;
}> = ({ rewards, onChangeRewards, onBack }) => {
  const [selectedId, setSelectedId] = useState<string>(rewards[0]?.id ?? '');
  const [testMessage, setTestMessage] = useState('سلام پاتوق! این یک پیام نمونه است');
  const [runningStepId, setRunningStepId] = useState<string | null>(null);
  const [previewOverlay, setPreviewOverlay] = useState<{
    text?: string;
    mediaSource?: string;
    mediaUrl?: string | null;
    chatMsg?: string;
    webhookNote?: string;
  } | null>(null);

  const selected = rewards.find((r) => r.id === selectedId) ?? rewards[0] ?? null;

  const updateSelected = (patch: Partial<ChannelPointReward>) => {
    if (!selected) return;
    onChangeRewards(rewards.map((r) => (r.id === selected.id ? { ...r, ...patch } : r)));
  };

  const addNewReward = () => {
    const newRw: ChannelPointReward = {
      id: `rw_${Date.now().toString(36)}`,
      title: 'جایزه جدید',
      cost: 500,
      color: '#B5F23D',
      icon: 'sparkles',
      enabled: true,
      inputRequirement: 'optional',
      globalCooldownSec: 30,
      userCooldownSec: 60,
      maxPerStream: 0,
      allowedRoles: ['everyone'],
      requireManualApproval: false,
      actions: [
        {
          id: `act_${Date.now()}`,
          type: 'text_alert',
          delayMs: 0,
          durationMs: 3500,
          config: { template: '{name} جایزه «{reward}» را اجرا کرد!' },
        },
      ],
    };
    onChangeRewards([...rewards, newRw]);
    setSelectedId(newRw.id);
  };

  const deleteReward = (id: string) => {
    const next = rewards.filter((r) => r.id !== id);
    onChangeRewards(next);
    if (selectedId === id) {
      setSelectedId(next[0]?.id ?? '');
    }
  };

  const runActionChain = (actionsToRun: RewardAction[]) => {
    if (!selected) return;
    const filtered = filterProfanity(testMessage, ['تبلیغ', 'فحش'], 'mask');
    const ctx = {
      name: 'سارا_گیمر',
      reward: selected.title,
      message: filtered.text,
    };

    actionsToRun.forEach((act) => {
      window.setTimeout(() => {
        setRunningStepId(act.id);
        if (act.type === 'play_sound') {
          playWidgetSound(act.config.soundSource ?? 'builtin:horn', act.config.soundUrl, act.config.volume ?? 0.85);
        } else if (act.type === 'show_image') {
          setPreviewOverlay({
            mediaSource: act.config.mediaSource ?? 'builtin:heart',
            mediaUrl: act.config.mediaUrl ?? null,
          });
        } else if (act.type === 'text_alert') {
          setPreviewOverlay({
            text: interpolateTemplate(act.config.template ?? '{name} جایزه گرفت!', ctx),
          });
        } else if (act.type === 'tts') {
          const spoken = interpolateTemplate(act.config.template ?? '{message}', ctx);
          speakTts(spoken, act.config.ttsVoice ?? 'fa-IR', act.config.ttsRate ?? 1);
          setPreviewOverlay({ text: `TTS: ${spoken}` });
        } else if (act.type === 'chat_message') {
          setPreviewOverlay({
            chatMsg: interpolateTemplate(act.config.template ?? '', ctx),
          });
        } else if (act.type === 'show_video') {
          setPreviewOverlay({
            text: 'پخش ویدیوی جایزه (پیش‌نمایش نمایشی)',
          });
        } else if (act.type === 'webhook') {
          setPreviewOverlay({
            webhookNote: `شبیه‌سازی وب‌هوک به ${act.config.webhookUrl || 'آدرس تنظیم‌نشده'} (در محصول اصلی ارسال می‌شود)`,
          });
        }

        window.setTimeout(() => {
          setRunningStepId((curr) => (curr === act.id ? null : curr));
          setPreviewOverlay(null);
        }, Math.max(1000, act.durationMs));
      }, act.delayMs);
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full min-h-[540px]">
      {/* Right column (RTL start): Rewards list */}
      <div className="lg:col-span-3 rounded-xl border border-[#232B36] bg-[#12161C] p-3 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-[14px] font-extrabold text-[#F2F5F7]">جایزه‌های چنل‌پوینت</h3>
            <p className="text-[11.5px] text-[#66727F]">جایزه‌های واقعی کانال تو از سرویس پخش</p>
          </div>
          <button
            type="button"
            onClick={addNewReward}
            aria-label="افزودن جایزه جدید"
            className="p-2 rounded-lg bg-[#B5F23D] text-[#0B0D10] hover:bg-[#C4F661] transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5 overflow-y-auto flex-1">
          {rewards.length === 0 && (
            <div className="text-center py-8 px-3 space-y-1.5">
              <div className="text-[13px] font-bold text-[#F2F5F7]">هنوز جایزه‌ای نداری</div>
              <p className="text-[11.5px] leading-5 text-[#9AA7B4]">
                برای این کانال جایزه چنل‌پوینتی از سرویس پخش نیامد. اول در پنل کانال جایزه بساز، یا با دکمه + یک جایزه تازه همین‌جا شروع کن.
              </p>
            </div>
          )}
          {rewards.map((rw) => {
            const active = selected?.id === rw.id;
            return (
              <div
                key={rw.id}
                className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border transition-colors ${
                  active
                    ? 'border-[#B5F23D] bg-[#B5F23D]/10'
                    : 'border-[#232B36] bg-[#0B0D10] hover:border-[#323D4D]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(rw.id)}
                  className="flex-1 text-right min-w-0"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: rw.color }} />
                    <span className="text-[13px] font-bold text-[#F2F5F7] truncate">{rw.title}</span>
                  </div>
                  <div className="text-[11.5px] text-[#9AA7B4] tabular-nums mt-0.5">
                    {formatFaNumber(rw.cost)} امتیاز · {formatFaNumber(rw.actions.length)} اکشن
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => deleteReward(rw.id)}
                  aria-label={`حذف ${rw.title}`}
                  className="p-1.5 rounded text-[#66727F] hover:text-[#FF5C5C]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Center: Live preview + Timeline */}
      <div className="lg:col-span-5 rounded-xl border border-[#232B36] bg-[#12161C] p-4 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-[14px] font-extrabold text-[#F2F5F7]">پیش‌نمایش و خط زمانی اکشن‌ها</h3>
          <div className="flex items-center gap-2">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="px-3 py-2 rounded-lg border border-[#232B36] bg-[#171D26] hover:bg-[#232B36] text-[12.5px] font-bold text-[#F2F5F7]"
              >
                بازگشت به تنظیمات
              </button>
            )}
            {selected && (
              <button
                type="button"
                onClick={() => runActionChain(selected.actions)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#B5F23D] text-[#0B0D10] text-[12.5px] font-bold hover:bg-[#C4F661]"
              >
                <Play className="w-3.5 h-3.5" />
                اجرای آزمایشی زنجیره
              </button>
            )}
          </div>
        </div>

        {/* Mini Stage */}
        <div className="relative h-52 rounded-xl border border-[#232B36] bg-checkerboard flex items-center justify-center p-4 overflow-hidden">
          {previewOverlay ? (
            <div className="rounded-xl bg-[#12161C]/95 border border-[#B5F23D] px-5 py-4 text-center space-y-2 max-w-sm">
              {previewOverlay.mediaSource && (
                <div className="flex justify-center">
                  <BuiltinMediaArtwork source={previewOverlay.mediaSource} customUrl={previewOverlay.mediaUrl} size={64} />
                </div>
              )}
              {previewOverlay.text && <div className="text-[15px] font-extrabold text-[#F2F5F7]">{previewOverlay.text}</div>}
              {previewOverlay.chatMsg && (
                <div className="text-[13px] text-[#B5F23D]">ربات چت: {previewOverlay.chatMsg}</div>
              )}
              {previewOverlay.webhookNote && (
                <div className="text-[12px] text-[#4CC3FF]">{previewOverlay.webhookNote}</div>
              )}
            </div>
          ) : (
            <div className="text-center space-y-1">
              <div className="text-[13px] text-[#9AA7B4]">برای دیدن نتیجه، «اجرای آزمایشی زنجیره» را بزن</div>
              <div className="text-[11.5px] text-[#66727F]">پیام تست بیننده: «{testMessage}»</div>
            </div>
          )}
        </div>

        <TextField
          label="پیام تست بیننده (فیلتر کلمه ممنوعه اعمال می‌شود)"
          value={testMessage}
          onChange={setTestMessage}
        />

        {/* Visual Timeline */}
        {selected && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[12.5px] font-bold text-[#9AA7B4]">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                خط زمانی اجرا (Timeline)
              </span>
              <span className="tabular-nums">
                مجموع: {formatFaNumber(Math.max(...selected.actions.map((a) => a.delayMs + a.durationMs), 0) / 1000)} ثانیه
              </span>
            </div>
            <div className="space-y-1.5">
              {selected.actions.map((act, idx) => {
                const maxTotal = Math.max(...selected.actions.map((a) => a.delayMs + a.durationMs), 4000);
                const leftPct = Math.min(85, (act.delayMs / maxTotal) * 100);
                const widthPct = Math.max(12, Math.min(100 - leftPct, (act.durationMs / maxTotal) * 100));
                const active = runningStepId === act.id;
                return (
                  <div key={act.id} className="space-y-1">
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="text-[#F2F5F7] font-semibold">
                        {idx + 1}. {ACTION_LABELS[act.type].label}
                      </span>
                      <span className="text-[#66727F] tabular-nums">
                        تأخیر {formatFaNumber(act.delayMs)}ms · مدت {formatFaNumber(act.durationMs)}ms
                      </span>
                    </div>
                    <div className="h-3 rounded bg-[#0B0D10] border border-[#232B36] relative overflow-hidden">
                      <div
                        className="h-full rounded transition-colors"
                        style={{
                          marginRight: `${leftPct}%`,
                          width: `${widthPct}%`,
                          backgroundColor: active ? '#B5F23D' : hexToRgba(selected.color, 0.55),
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Left column: Reward settings & Action chain editor */}
      <div className="lg:col-span-4 rounded-xl border border-[#232B36] bg-[#12161C] p-3 overflow-y-auto space-y-4">
        {!selected ? (
          <div className="text-center py-8 text-[13px] text-[#9AA7B4]">یک جایزه انتخاب کن یا بساز</div>
        ) : (
          <>
            <div className="space-y-3 border-b border-[#232B36] pb-3">
              <TextField label="نام جایزه" value={selected.title} onChange={(title) => updateSelected({ title })} />
              <div className="grid grid-cols-2 gap-2">
                <NumberField label="هزینه امتیاز" value={selected.cost} min={10} max={1000000} step={50} onChange={(cost) => updateSelected({ cost })} />
                <NumberField label="کول‌داون کلی (ث)" value={selected.globalCooldownSec} min={0} max={3600} onChange={(globalCooldownSec) => updateSelected({ globalCooldownSec })} />
              </div>
              <SegmentedField
                label="پیام بیننده"
                value={selected.inputRequirement}
                options={[
                  { value: 'none', label: 'بدون پیام' },
                  { value: 'optional', label: 'اختیاری' },
                  { value: 'required', label: 'اجباری' },
                ]}
                onChange={(inputRequirement) => updateSelected({ inputRequirement })}
              />
              <SwitchField
                label="نیاز به تأیید دستی قبل از اجرا"
                checked={selected.requireManualApproval}
                onChange={(requireManualApproval) => updateSelected({ requireManualApproval })}
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold text-[#F2F5F7]">اکشن‌های زنجیره‌ای</span>
                <select
                  aria-label="افزودن نوع اکشن"
                  defaultValue=""
                  onChange={(e) => {
                    const type = e.target.value as RewardActionType;
                    if (!type) return;
                    const nextAct: RewardAction = {
                      id: `act_${Date.now().toString(36)}`,
                      type,
                      delayMs: selected.actions.length * 400,
                      durationMs: 3000,
                      config: {
                        soundSource: 'builtin:spark',
                        mediaSource: 'builtin:star',
                        template: '{name} جایزه «{reward}» را فعال کرد!',
                      },
                    };
                    updateSelected({ actions: [...selected.actions, nextAct] });
                    e.target.value = '';
                  }}
                  className="rounded-lg bg-[#171D26] border border-[#B5F23D]/50 px-2.5 py-1.5 text-[12px] font-bold text-[#B5F23D]"
                >
                  <option value="">+ افزودن اکشن</option>
                  {(Object.keys(ACTION_LABELS) as RewardActionType[]).map((k) => (
                    <option key={k} value={k}>
                      {ACTION_LABELS[k].label}
                    </option>
                  ))}
                </select>
              </div>

              {selected.actions.map((act, idx) => {
                const updateAct = (patch: Partial<RewardAction>) =>
                  updateSelected({
                    actions: selected.actions.map((a) => (a.id === act.id ? { ...a, ...patch } : a)),
                  });
                const updateActCfg = (cfgPatch: Partial<RewardAction['config']>) =>
                  updateAct({ config: { ...act.config, ...cfgPatch } });

                return (
                  <div key={act.id} className="rounded-xl border border-[#232B36] bg-[#0B0D10] p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[12.5px] font-bold text-[#F2F5F7]">
                        {idx + 1}. {ACTION_LABELS[act.type].label}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => runActionChain([{ ...act, delayMs: 0 }])}
                          aria-label="اجرای این اکشن"
                          className="p-1.5 rounded text-[#B5F23D] hover:bg-[#171D26]"
                        >
                          <Play className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateSelected({ actions: selected.actions.filter((a) => a.id !== act.id) })
                          }
                          aria-label="حذف اکشن"
                          className="p-1.5 rounded text-[#66727F] hover:text-[#FF5C5C]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <NumberField label="تأخیر (ms)" value={act.delayMs} min={0} max={30000} step={100} onChange={(delayMs) => updateAct({ delayMs })} />
                      <NumberField label="مدت (ms)" value={act.durationMs} min={300} max={30000} step={200} onChange={(durationMs) => updateAct({ durationMs })} />
                    </div>

                    {act.type === 'play_sound' && (
                      <SoundField
                        label="فایل صدا"
                        source={act.config.soundSource ?? 'builtin:horn'}
                        customUrl={act.config.soundUrl ?? null}
                        volume={act.config.volume ?? 0.85}
                        onChange={(soundSource, soundUrl, volume) =>
                          updateActCfg({ soundSource, soundUrl: soundUrl ?? undefined, volume })
                        }
                      />
                    )}

                    {act.type === 'show_image' && (
                      <MediaField
                        label="تصویر / GIF"
                        source={act.config.mediaSource ?? 'builtin:heart'}
                        customUrl={act.config.mediaUrl ?? null}
                        onChange={(mediaSource, mediaUrl) =>
                          updateActCfg({ mediaSource, mediaUrl: mediaUrl ?? undefined })
                        }
                      />
                    )}

                    {(act.type === 'text_alert' || act.type === 'tts' || act.type === 'chat_message') && (
                      <TextField
                        label="قالب متن"
                        value={act.config.template ?? ''}
                        onChange={(template) => updateActCfg({ template })}
                      />
                    )}

                    {act.type === 'show_video' && (
                      <TextField
                        label="آدرس ویدیو (MP4/WebM)"
                        value={act.config.mediaUrl ?? ''}
                        isUrl
                        onChange={(mediaUrl) => updateActCfg({ mediaUrl })}
                      />
                    )}

                    {act.type === 'webhook' && (
                      <div className="space-y-2">
                        <TextField
                          label="آدرس وب‌هوک (تست نمایشی)"
                          value={act.config.webhookUrl ?? ''}
                          isUrl
                          onChange={(webhookUrl) => updateActCfg({ webhookUrl })}
                        />
                        <TextField
                          label="بدنه JSON"
                          value={act.config.webhookBody ?? '{"user":"{name}"}'}
                          onChange={(webhookBody) => updateActCfg({ webhookBody })}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
