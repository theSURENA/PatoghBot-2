import React, { useRef, useState } from 'react';
import { Download, RotateCcw, Search, Upload } from 'lucide-react';
import { createDefaultSettings, validateWidgetImport } from '../contract/defaults';
import type {
  ActivityFeedSettings,
  AlertsSettings,
  ChatSettings,
  ClockSettings,
  CountdownSettings,
  EmoteComboSettings,
  EmoteWallSettings,
  EndCreditsSettings,
  EventLabelsSettings,
  FieldValidationError,
  GiveawayWinnerSettings,
  GoalSettings,
  HypeTrainSettings,
  LabelMetricKey,
  LeaderboardSettings,
  NowPlayingSettings,
  PinnedMessageSettings,
  PollSettings,
  RecentDonationsMarqueeSettings,
  RedeemAlertSettings,
  ShoutoutSettings,
  SkinId,
  SubathonTimerSettings,
  TheCupSettings,
  TickerItemKey,
  TickerSettings,
  ViewerCounterSettings,
  WheelOfFortuneSettings,
  WidgetConfig,
  WidgetDesign,
} from '../contract/types';
import { BASE_DESIGN, applySkinToDesign } from '../design-system/skins';
import { getFontOption, getFontWeight } from '../design-system/fonts';
import { FA } from '../i18n/fa';
import { buildExportFilename, downloadJsonFile } from '../store/storage';
import { ColorField, GradientField } from './controls/ColorGradientFields';
import {
  AccordionGroup,
  NumberField,
  SegmentedField,
  SelectField,
  SliderField,
  SwitchField,
  TemplateField,
  TextAreaField,
  TextField,
} from './controls/Fields';
import { CssField, JsonViewer, ListField } from './controls/ListCssJsonFields';
import { MediaField, SoundField } from './controls/MediaSoundFields';
import { AnimationField, FontField, PositionField, SkinGalleryField } from './controls/SkinFontFields';

export type EditorTabId = 'content' | 'design' | 'font' | 'animation' | 'sound' | 'advanced';

export const WidgetSettingsForm: React.FC<{
  config: WidgetConfig;
  activeTab: EditorTabId;
  onTabChange: (tab: EditorTabId) => void;
  onChange: (next: WidgetConfig) => void;
  onImportConfig: (imported: WidgetConfig) => void;
  onOpenChannelPoints: () => void;
  onResetDefaults: () => void;
}> = ({
  config,
  activeTab,
  onTabChange,
  onChange,
  onImportConfig,
  onOpenChannelPoints,
  onResetDefaults,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [importText, setImportText] = useState('');
  const [importErrors, setImportErrors] = useState<FieldValidationError[]>([]);
  const [importSuccess, setImportSuccess] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const updateDesign = (patch: Partial<WidgetDesign>, markCustomized = true) => {
    onChange({
      ...config,
      design: {
        ...config.design,
        ...patch,
        customized: markCustomized ? true : config.design.customized,
      },
    });
  };

  const updateColors = (patch: Partial<WidgetDesign['colors']>) => {
    updateDesign({ colors: { ...config.design.colors, ...patch } });
  };

  const updateTypo = (patch: Partial<WidgetDesign['typography']>) => {
    updateDesign({ typography: { ...config.design.typography, ...patch } });
  };

  const updateShape = (patch: Partial<WidgetDesign['shape']>) => {
    updateDesign({ shape: { ...config.design.shape, ...patch } });
  };

  const updateAnim = (patch: Partial<WidgetDesign['animation']>) => {
    updateDesign({ animation: { ...config.design.animation, ...patch } });
  };

  const updateSettings = (patch: Record<string, unknown>) => {
    onChange({
      ...config,
      settings: {
        ...(config.settings as unknown as Record<string, unknown>),
        ...patch,
      } as unknown as WidgetConfig['settings'],
    });
  };

  const q = searchQuery.trim().toLowerCase();
  const matches = (label: string) => q.length > 0 && label.toLowerCase().includes(q);

  const handleImportSubmit = (rawText: string) => {
    setImportSuccess(false);
    try {
      const parsed = JSON.parse(rawText);
      const res = validateWidgetImport(parsed);
      if (!res.valid) {
        setImportErrors(res.errors);
        return;
      }
      setImportErrors([]);
      const first = res.configs[0];
      onImportConfig({ ...first, id: config.id, token: config.token });
      setImportSuccess(true);
    } catch {
      setImportErrors([{ field: 'JSON', messageFa: 'متن واردشده JSON معتبر نیست؛ نحو (syntax) را بررسی کن.' }]);
    }
  };

  const renderContentTab = () => {
    switch (config.type) {
      case 'alerts': {
        const s = config.settings as AlertsSettings;
        const evNames: Array<{ key: keyof AlertsSettings['events']; label: string }> = [
          { key: 'follow', label: 'هشدار فالو' },
          { key: 'subscribe', label: 'هشدار ساب' },
          { key: 'gift_sub', label: 'ساب هدیه‌ای' },
          { key: 'raid', label: 'رید (Raid)' },
          { key: 'donation', label: 'دونیت' },
          { key: 'redeem', label: 'ریدیم چنل‌پوینت' },
          { key: 'kicks', label: 'هدیه' },
        ];

        return (
          <div className="space-y-3">
            {evNames.map(({ key, label }) => {
              const rule = s.events[key];
              const setRule = (patch: Partial<typeof rule>) =>
                updateSettings({ events: { ...s.events, [key]: { ...rule, ...patch } } });

              return (
                <AccordionGroup key={key} id={`alert_${key}`} title={label} defaultOpen={key === 'donation'}>
                  <SwitchField
                    label={`فعال‌سازی ${label}`}
                    checked={rule.enabled}
                    highlight={matches(label)}
                    onChange={(enabled) => setRule({ enabled })}
                  />
                  <TemplateField
                    label="قالب عنوان"
                    value={rule.titleTemplate}
                    highlight={matches('قالب عنوان')}
                    onChange={(titleTemplate) => setRule({ titleTemplate })}
                  />
                  <TemplateField
                    label="قالب زیرعنوان"
                    value={rule.subtitleTemplate}
                    onChange={(subtitleTemplate) => setRule({ subtitleTemplate })}
                  />
                  <MediaField
                    label="رسانه هشدار"
                    source={rule.mediaSource}
                    customUrl={rule.mediaUrl}
                    onChange={(mediaSource, mediaUrl) => setRule({ mediaSource, mediaUrl })}
                  />
                  <SoundField
                    label="صدای اختصاصی"
                    source={rule.soundSource}
                    customUrl={rule.soundUrl}
                    volume={config.design.sound.volume}
                    onChange={(soundSource, soundUrl, vol) => {
                      setRule({ soundSource, soundUrl });
                      updateDesign({ sound: { ...config.design.sound, volume: vol } });
                    }}
                  />
                  <SliderField
                    label="مدت ماندن"
                    value={Math.round(rule.holdMs / 1000)}
                    min={1}
                    max={60}
                    unit="ثانیه"
                    onChange={(sec) => setRule({ holdMs: sec * 1000 })}
                  />
                  <NumberField
                    label="حداقل مقدار/تعداد برای نمایش کامل"
                    value={rule.minAmountOrCount}
                    min={0}
                    max={50000000}
                    step={key === 'donation' ? 5000 : 1}
                    onChange={(minAmountOrCount) => setRule({ minAmountOrCount })}
                  />
                  <SwitchField
                    label="نمایش نسخه کوچک زیر حداقل"
                    checked={rule.compactBelowMin}
                    onChange={(compactBelowMin) => setRule({ compactBelowMin })}
                  />
                </AccordionGroup>
              );
            })}

            <AccordionGroup id="alert_tiers" title="پله‌های ویژه دونیت" defaultOpen={false}>
              <ListField
                label="پله‌های مبلغ دونیت"
                items={s.tiers}
                minItems={0}
                maxItems={10}
                onAdd={() => ({
                  id: `tier_${Date.now()}`,
                  minAmount: 250000,
                  label: 'پله جدید',
                  mediaSource: 'builtin:trophy',
                  mediaUrl: null,
                  soundSource: 'builtin:victory',
                  soundUrl: null,
                  accentColor: '#B5F23D',
                })}
                onChange={(tiers) => updateSettings({ tiers })}
                renderItem={(tier, _, patch) => (
                  <div className="space-y-2.5">
                    <TextField label="برچسب پله" value={tier.label} onChange={(label) => patch({ label })} />
                    <NumberField
                      label="حداقل مبلغ (تومان)"
                      value={tier.minAmount}
                      min={1000}
                      max={100000000}
                      step={10000}
                      onChange={(minAmount) => patch({ minAmount })}
                    />
                    <ColorField label="رنگ تأکید پله" value={tier.accentColor} onChange={(accentColor) => patch({ accentColor })} />
                    <MediaField
                      label="رسانه پله"
                      source={tier.mediaSource}
                      customUrl={tier.mediaUrl}
                      onChange={(mediaSource, mediaUrl) => patch({ mediaSource, mediaUrl })}
                    />
                    <SoundField
                      label="صدای پله"
                      source={tier.soundSource}
                      customUrl={tier.soundUrl}
                      volume={config.design.sound.volume}
                      onChange={(soundSource, soundUrl) => patch({ soundSource, soundUrl })}
                    />
                  </div>
                )}
              />
            </AccordionGroup>

            <AccordionGroup id="alert_tts" title="خواندن پیام با صدا (TTS) و صف" defaultOpen={false}>
              <SwitchField
                label="فعال‌سازی TTS"
                checked={s.tts.enabled}
                highlight={matches('tts')}
                onChange={(enabled) => updateSettings({ tts: { ...s.tts, enabled } })}
              />
              <SegmentedField
                label="زبان صدا"
                value={s.tts.voiceLang}
                options={[
                  { value: 'fa-IR', label: 'فارسی' },
                  { value: 'en-US', label: 'انگلیسی' },
                ]}
                onChange={(voiceLang) => updateSettings({ tts: { ...s.tts, voiceLang } })}
              />
              <SliderField
                label="سرعت خواندن"
                value={Math.round(s.tts.rate * 10)}
                min={6}
                max={18}
                onChange={(v) => updateSettings({ tts: { ...s.tts, rate: v / 10 } })}
              />
              <SegmentedField
                label="محتوای خوانده‌شده"
                value={s.tts.mode}
                options={[
                  { value: 'name_and_message', label: 'نام + پیام' },
                  { value: 'message_only', label: 'فقط پیام' },
                ]}
                onChange={(mode) => updateSettings({ tts: { ...s.tts, mode } })}
              />
              <SegmentedField
                label="اولویت صف"
                value={s.queuePriority}
                options={[
                  { value: 'donation_amount', label: 'دونیت بزرگ‌تر' },
                  { value: 'fifo', label: 'ترتیب ورود' },
                ]}
                onChange={(queuePriority) => updateSettings({ queuePriority })}
              />
              <SwitchField
                label="ادغام ساب‌های هدیه‌ای سریع"
                checked={s.mergeGiftSubs}
                onChange={(mergeGiftSubs) => updateSettings({ mergeGiftSubs })}
              />
            </AccordionGroup>
          </div>
        );
      }

      case 'chat': {
        const s = config.settings as ChatSettings;
        return (
          <div className="space-y-3">
            <AccordionGroup id="chat_display" title="نمایش پیام و چیدمان" defaultOpen>
              <SliderField
                label="حداکثر پیام هم‌زمان"
                value={s.maxMessages}
                min={1}
                max={30}
                onChange={(maxMessages) => updateSettings({ maxMessages })}
              />
              <SliderField
                label="عمر پیام (۰ = همیشه)"
                value={s.messageLifetimeSec}
                min={0}
                max={120}
                unit="ثانیه"
                onChange={(messageLifetimeSec) => updateSettings({ messageLifetimeSec })}
              />
              <SegmentedField
                label="جهت رشد پیام‌ها"
                value={s.growthDirection}
                options={[
                  { value: 'up', label: 'از پایین به بالا' },
                  { value: 'down', label: 'از بالا به پایین' },
                ]}
                onChange={(growthDirection) => updateSettings({ growthDirection })}
              />
              <SegmentedField
                label="پس‌زمینه پیام‌ها"
                value={s.backgroundScope}
                options={[
                  { value: 'per-message', label: 'هر پیام' },
                  { value: 'container', label: 'کل باکس' },
                  { value: 'none', label: 'بدون کادر' },
                ]}
                onChange={(backgroundScope) => updateSettings({ backgroundScope })}
              />
              <SliderField
                label="فاصله بین پیام‌ها"
                value={s.messageGap}
                min={2}
                max={24}
                unit="px"
                onChange={(messageGap) => updateSettings({ messageGap })}
              />
            </AccordionGroup>
            <AccordionGroup id="chat_filters" title="بج‌ها، ایموت‌ها و فیلترها" defaultOpen>
              <SwitchField label="نمایش بج‌های چت" checked={s.showBadges} onChange={(showBadges) => updateSettings({ showBadges })} />
              <SwitchField label="نمایش ایموت‌های چت" checked={s.showEmotes} onChange={(showEmotes) => updateSettings({ showEmotes })} />
              <SliderField label="اندازه ایموت" value={s.emoteSize} min={16} max={48} unit="px" onChange={(emoteSize) => updateSettings({ emoteSize })} />
              <SwitchField label="نمایش ریپلای‌ها" checked={s.showReplies} onChange={(showReplies) => updateSettings({ showReplies })} />
              <SwitchField label="پنهان‌کردن دستورها (! و /)" checked={s.hideCommands} onChange={(hideCommands) => updateSettings({ hideCommands })} />
              <SwitchField label="پنهان‌کردن ربات‌های شناخته‌شده" checked={s.hideKnownBots} onChange={(hideKnownBots) => updateSettings({ hideKnownBots })} />
              <SegmentedField
                label="رنگ نام کاربران"
                value={s.nameColorMode}
                options={[
                  { value: 'user', label: 'رنگ کاربر' },
                  { value: 'palette', label: 'هماهنگ با قالب' },
                ]}
                onChange={(nameColorMode) => updateSettings({ nameColorMode })}
              />
              <TextField
                label="کلمه‌های ممنوعه (با ویرگول جدا کن)"
                value={s.bannedWords.join('، ')}
                onChange={(raw) =>
                  updateSettings({
                    bannedWords: raw
                      .split(/[،,]/)
                      .map((w) => w.trim())
                      .filter(Boolean),
                  })
                }
              />
              <SegmentedField
                label="رفتار با کلمه ممنوعه"
                value={s.bannedWordsMode}
                options={[
                  { value: 'mask', label: 'ستاره‌دار (***)' },
                  { value: 'hide', label: 'حذف کل پیام' },
                ]}
                onChange={(bannedWordsMode) => updateSettings({ bannedWordsMode })}
              />
            </AccordionGroup>
          </div>
        );
      }

      case 'donation-goal':
      case 'follower-goal':
      case 'subscriber-goal':
      case 'kicks-goal': {
        const s = config.settings as GoalSettings;
        return (
          <div className="space-y-3">
            <AccordionGroup id="goal_main" title="مقادیر و منبع هدف" defaultOpen>
              <TemplateField
                label="عنوان هدف"
                value={s.titleTemplate}
                variables={['goal', 'current', 'percent']}
                onChange={(titleTemplate) => updateSettings({ titleTemplate })}
              />
              <NumberField
                label="مقدار هدف"
                value={s.target}
                min={1}
                max={500000000}
                step={config.type === 'donation-goal' ? 100000 : 10}
                onChange={(target) => updateSettings({ target })}
              />
              <NumberField
                label="مقدار فعلی (نمونه)"
                value={s.current}
                min={0}
                max={500000000}
                step={config.type === 'donation-goal' ? 50000 : 1}
                onChange={(current) => updateSettings({ current })}
              />
              <NumberField
                label="مقدار شروع"
                value={s.startValue}
                min={0}
                max={100000000}
                onChange={(startValue) => updateSettings({ startValue })}
              />
              {config.type === 'donation-goal' && (
                <>
                  <SegmentedField
                    label="منبع دونیت"
                    value={s.source ?? 'donofa'}
                    options={[
                      { value: 'donofa', label: 'دونوفا' },
                      { value: 'reymit', label: 'ریمیت' },
                      { value: 'manual', label: 'دستی' },
                    ]}
                    onChange={(source) => updateSettings({ source })}
                  />
                  <SwitchField
                    label="نمایش برچسب منبع روی ویجت"
                    checked={s.showSourceBadge ?? true}
                    onChange={(showSourceBadge) => updateSettings({ showSourceBadge })}
                  />
                </>
              )}
              {config.type === 'kicks-goal' && (
                <SwitchField
                  label="استفاده از رنگ سبز (#53FC18)"
                  checked={s.useKickBrandColor ?? true}
                  onChange={(useKickBrandColor) => updateSettings({ useKickBrandColor })}
                />
              )}
              <SegmentedField
                label="بازه زمانی"
                value={s.period}
                options={[
                  { value: 'today', label: 'امروز' },
                  { value: 'week', label: 'هفته' },
                  { value: 'month', label: 'ماه' },
                  { value: 'all', label: 'کل' },
                ]}
                onChange={(period) => updateSettings({ period })}
              />
            </AccordionGroup>
            <AccordionGroup id="goal_bar" title="نوار پیشرفت و جشن تکمیل" defaultOpen>
              <SegmentedField
                label="شکل نوار"
                value={s.barStyle}
                options={[
                  { value: 'linear', label: 'خطی' },
                  { value: 'capsule', label: 'کپسولی' },
                  { value: 'wave', label: 'موجی' },
                  { value: 'segmented', label: 'قطعه‌ای' },
                ]}
                onChange={(barStyle) => updateSettings({ barStyle })}
              />
              <SwitchField label="نمایش درصد" checked={s.showPercent} onChange={(showPercent) => updateSettings({ showPercent })} />
              <SwitchField label="نمایش مقدار باقی‌مانده" checked={s.showRemaining} onChange={(showRemaining) => updateSettings({ showRemaining })} />
              <SwitchField label="جشن هنگام کامل‌شدن" checked={s.celebrateOnComplete} onChange={(celebrateOnComplete) => updateSettings({ celebrateOnComplete })} />
              <TextField label="متن جشن تکمیل" value={s.celebrateText} onChange={(celebrateText) => updateSettings({ celebrateText })} />
              <SwitchField label="هدف بعدی خودکار" checked={s.autoNextGoal} onChange={(autoNextGoal) => updateSettings({ autoNextGoal })} />
            </AccordionGroup>
          </div>
        );
      }

      case 'event-labels': {
        const s = config.settings as EventLabelsSettings;
        const allKeys: Array<{ key: LabelMetricKey; title: string }> = [
          { key: 'last_follower', title: 'آخرین فالوور' },
          { key: 'last_subscriber', title: 'آخرین ساب' },
          { key: 'last_gift_sub', title: 'آخرین ساب هدیه‌ای' },
          { key: 'last_donator', title: 'آخرین دونیتور' },
          { key: 'top_donation', title: 'بزرگ‌ترین دونیت' },
          { key: 'last_raid', title: 'آخرین رید' },
          { key: 'last_redeem', title: 'آخرین ریدیم' },
          { key: 'today_top_donator', title: 'تاپ دونیتور امروز' },
        ];
        return (
          <div className="space-y-3">
            <AccordionGroup id="labels_cfg" title="لیبل‌ها و چرخش" defaultOpen>
              <SwitchField label="چرخش خودکار بین لیبل‌ها" checked={s.rotateEnabled} onChange={(rotateEnabled) => updateSettings({ rotateEnabled })} />
              <SliderField label="فاصله تعویض" value={s.rotateIntervalSec} min={2} max={30} unit="ثانیه" onChange={(rotateIntervalSec) => updateSettings({ rotateIntervalSec })} />
              <SwitchField label="برق کوتاه روی مقدار تازه" checked={s.flashOnUpdate} onChange={(flashOnUpdate) => updateSettings({ flashOnUpdate })} />
              {allKeys.map((item) => {
                const active = s.selectedLabels.includes(item.key);
                return (
                  <div key={item.key} className="space-y-1.5 pt-2 border-t border-[#232B36]/60">
                    <SwitchField
                      label={item.title}
                      checked={active}
                      onChange={(on) => {
                        const next = on
                          ? [...s.selectedLabels, item.key]
                          : s.selectedLabels.filter((k) => k !== item.key);
                        updateSettings({ selectedLabels: next });
                      }}
                    />
                    {active && (
                      <TemplateField
                        label={`قالب ${item.title}`}
                        value={s.templates[item.key]}
                        variables={['name', 'amount', 'count', 'reward']}
                        onChange={(tpl) =>
                          updateSettings({ templates: { ...s.templates, [item.key]: tpl } })
                        }
                      />
                    )}
                  </div>
                );
              })}
            </AccordionGroup>
          </div>
        );
      }

      case 'activity-feed': {
        const s = config.settings as ActivityFeedSettings;
        return (
          <div className="space-y-3">
            <AccordionGroup id="feed_cfg" title="تنظیمات فید فعالیت" defaultOpen>
              <SliderField label="حداکثر ردیف" value={s.maxRows} min={2} max={20} onChange={(maxRows) => updateSettings({ maxRows })} />
              <SegmentedField
                label="جهت رشد"
                value={s.growthDirection}
                options={[
                  { value: 'top', label: 'جدیدترین بالا' },
                  { value: 'bottom', label: 'جدیدترین پایین' },
                ]}
                onChange={(growthDirection) => updateSettings({ growthDirection })}
              />
              <SwitchField label="حالت فشرده" checked={s.compactMode} onChange={(compactMode) => updateSettings({ compactMode })} />
              <SwitchField label="نمایش زمان نسبی فارسی" checked={s.showRelativeTime} onChange={(showRelativeTime) => updateSettings({ showRelativeTime })} />
              <SwitchField label="دکمه‌های کنترل در پیش‌نمایش" checked={s.showDockControlsInPreview} onChange={(showDockControlsInPreview) => updateSettings({ showDockControlsInPreview })} />
            </AccordionGroup>
          </div>
        );
      }

      case 'emote-wall': {
        const s = config.settings as EmoteWallSettings;
        return (
          <div className="space-y-3">
            <AccordionGroup id="ew_cfg" title="رفتار دیوار ایموت" defaultOpen>
              <SegmentedField
                label="سبک حرکت"
                value={s.motionStyle}
                options={[
                  { value: 'float', label: 'شناور' },
                  { value: 'rain', label: 'سقوط' },
                  { value: 'bounce', label: 'جهش' },
                  { value: 'spiral', label: 'مارپیچ' },
                ]}
                onChange={(motionStyle) => updateSettings({ motionStyle })}
              />
              <SliderField label="اندازه ایموت" value={s.emoteSize} min={24} max={96} unit="px" onChange={(emoteSize) => updateSettings({ emoteSize })} />
              <SliderField label="حداکثر هم‌زمان" value={s.maxConcurrent} min={10} max={200} onChange={(maxConcurrent) => updateSettings({ maxConcurrent })} />
              <SliderField label="سرعت حرکت" value={Math.round(s.speed * 10)} min={4} max={25} onChange={(v) => updateSettings({ speed: v / 10 })} />
              <SwitchField label="چرخش تصادفی" checked={s.randomRotation} onChange={(randomRotation) => updateSettings({ randomRotation })} />
              <SwitchField label="محو در پایان" checked={s.fadeOut} onChange={(fadeOut) => updateSettings({ fadeOut })} />
              <SegmentedField
                label="منبع ایموت"
                value={s.sourceFilter}
                options={[
                  { value: 'all', label: 'همه ایموت‌ها' },
                  { value: 'channel', label: 'فقط ایموت کانال' },
                ]}
                onChange={(sourceFilter) => updateSettings({ sourceFilter })}
              />
            </AccordionGroup>
          </div>
        );
      }

      case 'emote-combo': {
        const s = config.settings as EmoteComboSettings;
        return (
          <div className="space-y-3">
            <AccordionGroup id="ec_cfg" title="تنظیمات کمبو" defaultOpen>
              <SliderField label="آستانه شروع کمبو" value={s.threshold} min={3} max={50} onChange={(threshold) => updateSettings({ threshold })} />
              <SliderField label="زمان انقضا" value={s.expirySec} min={2} max={30} unit="ثانیه" onChange={(expirySec) => updateSettings({ expirySec })} />
              <NumberField label="سقف شمارنده" value={s.maxDisplayCount} min={10} max={999} onChange={(maxDisplayCount) => updateSettings({ maxDisplayCount })} />
              <TemplateField label="متن کمبو" value={s.comboTemplate} variables={['count']} onChange={(comboTemplate) => updateSettings({ comboTemplate })} />
              <SwitchField label="نمایش رکورد بهترین کمبو" checked={s.showRecord} onChange={(showRecord) => updateSettings({ showRecord })} />
              <SwitchField label="جشن شکستن رکورد" checked={s.celebrateRecord} onChange={(celebrateRecord) => updateSettings({ celebrateRecord })} />
            </AccordionGroup>
          </div>
        );
      }

      case 'now-playing': {
        const s = config.settings as NowPlayingSettings;
        return (
          <AccordionGroup id="np_cfg" title="اجزای کارت موسیقی" defaultOpen>
            <SwitchField label="نمایش کاور آهنگ" checked={s.showCover} onChange={(showCover) => updateSettings({ showCover })} />
            <SwitchField label="نمایش نام درخواست‌کننده" checked={s.showRequester} onChange={(showRequester) => updateSettings({ showRequester })} />
            <SwitchField label="نمایش نوار پیشرفت و زمان" checked={s.showProgress} onChange={(showProgress) => updateSettings({ showProgress })} />
            <SwitchField label="نمایش آهنگ بعدی" checked={s.showNextSong} onChange={(showNextSong) => updateSettings({ showNextSong })} />
            <SwitchField label="اکولایزر متحرک" checked={s.showEqualizer} onChange={(showEqualizer) => updateSettings({ showEqualizer })} />
            <SwitchField label="پنهان‌شدن وقتی صف خالی است" checked={s.hideWhenEmpty} onChange={(hideWhenEmpty) => updateSettings({ hideWhenEmpty })} />
          </AccordionGroup>
        );
      }

      case 'poll': {
        const s = config.settings as PollSettings;
        return (
          <AccordionGroup id="poll_cfg" title="نمایش نظرسنجی" defaultOpen>
            <SwitchField label="نمایش شمار رأی هر گزینه" checked={s.showVoteCount} onChange={(showVoteCount) => updateSettings({ showVoteCount })} />
            <SwitchField label="نمایش تایمر" checked={s.showTimer} onChange={(showTimer) => updateSettings({ showTimer })} />
            <SwitchField label="هایلایت گزینه پیشتاز" checked={s.highlightLeader} onChange={(highlightLeader) => updateSettings({ highlightLeader })} />
            <SwitchField label="انیمیشن گزینه برنده در پایان" checked={s.showFinalWinnerAnimation} onChange={(showFinalWinnerAnimation) => updateSettings({ showFinalWinnerAnimation })} />
          </AccordionGroup>
        );
      }

      case 'shoutout': {
        const s = config.settings as ShoutoutSettings;
        return (
          <AccordionGroup id="so_cfg" title="کارت شات‌اوت" defaultOpen>
            <TemplateField label="متن معرفی" value={s.template} variables={['name']} onChange={(template) => updateSettings({ template })} />
            <SwitchField label="نمایش دسته‌بندی بازی" checked={s.showCategory} onChange={(showCategory) => updateSettings({ showCategory })} />
            <SwitchField label="نمایش تعداد فالوور" checked={s.showFollowers} onChange={(showFollowers) => updateSettings({ showFollowers })} />
            <SliderField label="مدت نمایش" value={s.holdSec} min={2} max={30} unit="ثانیه" onChange={(holdSec) => updateSettings({ holdSec })} />
          </AccordionGroup>
        );
      }

      case 'viewer-counter': {
        const s = config.settings as ViewerCounterSettings;
        return (
          <AccordionGroup id="vc_cfg" title="شمارنده بیننده" defaultOpen>
            <TextField label="برچسب فارسی" value={s.label} onChange={(label) => updateSettings({ label })} />
            <SwitchField label="نمایش آیکون چشم" checked={s.showIcon} onChange={(showIcon) => updateSettings({ showIcon })} />
            <SegmentedField
              label="انیمیشن تغییر عدد"
              value={s.changeAnimation}
              options={[
                { value: 'flash', label: 'برق سبز/قرمز' },
                { value: 'roll', label: 'غلتان' },
                { value: 'none', label: 'بدون' },
              ]}
              onChange={(changeAnimation) => updateSettings({ changeAnimation })}
            />
            <NumberField label="پنهان‌شدن زیر آستانه" value={s.hideBelowThreshold} min={0} max={1000} onChange={(hideBelowThreshold) => updateSettings({ hideBelowThreshold })} />
          </AccordionGroup>
        );
      }

      case 'end-credits': {
        const s = config.settings as EndCreditsSettings;
        return (
          <AccordionGroup id="ecred_cfg" title="محتوای تیتراژ پایانی" defaultOpen>
            <TextField label="عنوان تیتراژ" value={s.title} onChange={(title) => updateSettings({ title })} />
            <TextField label="متن آغاز" value={s.introText} onChange={(introText) => updateSettings({ introText })} />
            <TextField label="متن پایان" value={s.outroText} onChange={(outroText) => updateSettings({ outroText })} />
            <SliderField label="سرعت اسکرول" value={s.scrollSpeed} min={15} max={100} onChange={(scrollSpeed) => updateSettings({ scrollSpeed })} />
          </AccordionGroup>
        );
      }

      case 'the-cup': {
        const s = config.settings as TheCupSettings;
        return (
          <AccordionGroup id="cup_cfg" title="ظرف و فیزیک لیوان" defaultOpen>
            <SegmentedField
              label="شکل ظرف"
              value={s.containerShape}
              options={[
                { value: 'cup', label: 'لیوان' },
                { value: 'trophy', label: 'جام' },
                { value: 'basket', label: 'سبد' },
                { value: 'heart', label: 'قلب' },
              ]}
              onChange={(containerShape) => updateSettings({ containerShape })}
            />
            <SliderField label="اندازه آواتار/ذره" value={s.particleSize} min={16} max={48} unit="px" onChange={(particleSize) => updateSettings({ particleSize })} />
            <SliderField label="گرانش" value={Math.round(s.gravity * 100)} min={15} max={90} onChange={(v) => updateSettings({ gravity: v / 100 })} />
            <SliderField label="جهندگی" value={Math.round(s.bounciness * 100)} min={10} max={90} onChange={(v) => updateSettings({ bounciness: v / 100 })} />
            <SwitchField label="بازنشانی خودکار پس از پر شدن" checked={s.autoResetOnFull} onChange={(autoResetOnFull) => updateSettings({ autoResetOnFull })} />
            <SwitchField label="سرریز جشن‌گونه" checked={s.overflowCelebration} onChange={(overflowCelebration) => updateSettings({ overflowCelebration })} />
          </AccordionGroup>
        );
      }

      case 'wheel-of-fortune': {
        const s = config.settings as WheelOfFortuneSettings;
        return (
          <div className="space-y-3">
            <AccordionGroup id="wheel_cfg" title="تنظیمات چرخش و صدا" defaultOpen>
              <SliderField
                label="مدت چرخش"
                value={Math.round(s.spinDurationMs / 100)}
                min={15}
                max={90}
                unit="دهم‌ث"
                onChange={(v) => updateSettings({ spinDurationMs: v * 100 })}
              />
              <SwitchField label="صدای تیک هنگام چرخش" checked={s.tickSound} onChange={(tickSound) => updateSettings({ tickSound })} />
              <SwitchField label="صدای پیروزی" checked={s.winSound} onChange={(winSound) => updateSettings({ winSound })} />
              <SwitchField label="حذف خودکار برنده از چرخ" checked={s.removeWinnerAfterSpin} onChange={(removeWinnerAfterSpin) => updateSettings({ removeWinnerAfterSpin })} />
            </AccordionGroup>
            <AccordionGroup id="wheel_slices" title="بخش‌های چرخ (۲ تا ۲۴)" defaultOpen>
              <ListField
                label="آیتم‌های چرخ شانس"
                items={s.slices}
                minItems={2}
                maxItems={24}
                onAdd={() => ({
                  id: `sl_${Date.now()}`,
                  label: 'بخش جدید',
                  color: '#B5F23D',
                  weight: 1,
                })}
                onChange={(slices) => updateSettings({ slices })}
                renderItem={(sl, _, patch) => (
                  <div className="space-y-2">
                    <TextField label="برچسب فارسی" value={sl.label} onChange={(label) => patch({ label })} />
                    <div className="grid grid-cols-2 gap-2">
                      <ColorField label="رنگ بخش" value={sl.color} onChange={(color) => patch({ color })} />
                      <NumberField label="وزن/شانس" value={sl.weight} min={1} max={20} onChange={(weight) => patch({ weight })} />
                    </div>
                  </div>
                )}
              />
            </AccordionGroup>
          </div>
        );
      }

      case 'hype-train': {
        const s = config.settings as HypeTrainSettings;
        return (
          <AccordionGroup id="ht_cfg" title="قانون‌های هایپ‌ترین" defaultOpen>
            <SliderField label="مدت راند" value={s.durationSec} min={60} max={900} unit="ثانیه" onChange={(durationSec) => updateSettings({ durationSec })} />
            <NumberField label="امتیاز هر فالو" value={s.pointsPerEvent.follow} min={0} max={500} onChange={(follow) => updateSettings({ pointsPerEvent: { ...s.pointsPerEvent, follow } })} />
            <NumberField label="امتیاز هر ساب" value={s.pointsPerEvent.subscribe} min={10} max={1000} onChange={(subscribe) => updateSettings({ pointsPerEvent: { ...s.pointsPerEvent, subscribe } })} />
            <NumberField label="امتیاز هر ۵۰٬۰۰۰ تومان دونیت" value={s.pointsPerEvent.donationPer50k} min={10} max={1000} onChange={(donationPer50k) => updateSettings({ pointsPerEvent: { ...s.pointsPerEvent, donationPer50k } })} />
            <SwitchField label="جشن رسیدن به سطح بعد" checked={s.celebrateLevelUp} onChange={(celebrateLevelUp) => updateSettings({ celebrateLevelUp })} />
          </AccordionGroup>
        );
      }

      case 'subathon-timer': {
        const s = config.settings as SubathonTimerSettings;
        return (
          <AccordionGroup id="subt_cfg" title="قانون‌های تایمر ساباتون" defaultOpen>
            <SwitchField label="توقف موقت تایمر" checked={s.paused} onChange={(paused) => updateSettings({ paused })} />
            <NumberField label="زمان شروع (دقیقه)" value={Math.round(s.initialSeconds / 60)} min={1} max={720} onChange={(m) => updateSettings({ initialSeconds: m * 60 })} />
            <NumberField label="سقف حداکثر (ساعت)" value={Math.round(s.maxSeconds / 3600)} min={1} max={72} onChange={(h) => updateSettings({ maxSeconds: h * 3600 })} />
            <NumberField label="افزایش به ازای ساب (ثانیه)" value={s.rules.subSeconds} min={0} max={3600} onChange={(subSeconds) => updateSettings({ rules: { ...s.rules, subSeconds } })} />
            <NumberField label="افزایش به ازای هر ۱۰۰٬۰۰۰ تومان دونیت (ثانیه)" value={s.rules.donationPer100kSeconds} min={0} max={3600} onChange={(donationPer100kSeconds) => updateSettings({ rules: { ...s.rules, donationPer100kSeconds } })} />
            <NumberField label="افزایش به ازای فالو (ثانیه)" value={s.rules.followSeconds} min={0} max={600} onChange={(followSeconds) => updateSettings({ rules: { ...s.rules, followSeconds } })} />
            <TextField label="متن پایان" value={s.endText} onChange={(endText) => updateSettings({ endText })} />
          </AccordionGroup>
        );
      }

      case 'pinned-message': {
        const s = config.settings as PinnedMessageSettings;
        return (
          <AccordionGroup id="pm_cfg" title="محتوای پیام سنجاق‌شده" defaultOpen>
            <TextField label="نام فرستنده" value={s.senderName} onChange={(senderName) => updateSettings({ senderName })} />
            <TextAreaField label="متن پیام" value={s.text} onChange={(text) => updateSettings({ text })} />
            <SliderField label="مدت ماندن (۰ = دائمی)" value={s.holdSec} min={0} max={120} unit="ثانیه" onChange={(holdSec) => updateSettings({ holdSec })} />
          </AccordionGroup>
        );
      }

      case 'top-donators':
      case 'top-chatters':
      case 'points-streak-leaderboard': {
        const s = config.settings as LeaderboardSettings;
        return (
          <AccordionGroup id="lb_cfg" title="تنظیمات رتبه‌بندی" defaultOpen>
            <SegmentedField
              label="تعداد نفرات"
              value={String(s.limit) as '3' | '5' | '10'}
              options={[
                { value: '3', label: '۳ نفر' },
                { value: '5', label: '۵ نفر' },
                { value: '10', label: '۱۰ نفر' },
              ]}
              onChange={(v) => updateSettings({ limit: Number(v) as 3 | 5 | 10 })}
            />
            <SegmentedField
              label="بازه زمانی"
              value={s.period}
              options={[
                { value: 'today', label: 'امروز' },
                { value: 'week', label: 'هفته' },
                { value: 'month', label: 'ماه' },
                { value: 'all', label: 'کل' },
              ]}
              onChange={(period) => updateSettings({ period })}
            />
            <SwitchField label="مدال سه نفر اول" checked={s.showMedals} onChange={(showMedals) => updateSettings({ showMedals })} />
            <SwitchField label="هایلایت نفر اول" checked={s.highlightFirst} onChange={(highlightFirst) => updateSettings({ highlightFirst })} />
            {config.type === 'points-streak-leaderboard' && (
              <SwitchField
                label="چرخش بین امتیاز و استریک"
                checked={s.rotateBetweenPointsAndStreak ?? true}
                onChange={(rotateBetweenPointsAndStreak) => updateSettings({ rotateBetweenPointsAndStreak })}
              />
            )}
          </AccordionGroup>
        );
      }

      case 'countdown': {
        const s = config.settings as CountdownSettings;
        return (
          <AccordionGroup id="cd_cfg" title="صحنه و شمارش معکوس" defaultOpen>
            <SegmentedField
              label="حالت فعلی صحنه"
              value={s.mode}
              options={[
                { value: 'starting', label: 'شروع' },
                { value: 'brb', label: 'برمی‌گردم' },
                { value: 'ending', label: 'پایان' },
              ]}
              onChange={(mode) => updateSettings({ mode })}
            />
            <NumberField label="مدت شمارش (دقیقه)" value={Math.round(s.durationSec / 60)} min={1} max={180} onChange={(m) => updateSettings({ durationSec: m * 60 })} />
            <TextField
              label="متن حالت انتخاب‌شده"
              value={s.texts[s.mode]}
              onChange={(txt) => updateSettings({ texts: { ...s.texts, [s.mode]: txt } })}
            />
            <TextField label="پیام فرعی" value={s.subMessage} onChange={(subMessage) => updateSettings({ subMessage })} />
            <SwitchField label="پس‌زمینه متحرک ملایم" checked={s.animatedBackdrop} onChange={(animatedBackdrop) => updateSettings({ animatedBackdrop })} />
            <SwitchField label="نمایش ساعت فعلی" checked={s.showCurrentClock} onChange={(showCurrentClock) => updateSettings({ showCurrentClock })} />
          </AccordionGroup>
        );
      }

      case 'clock': {
        const s = config.settings as ClockSettings;
        return (
          <AccordionGroup id="ck_cfg" title="ظاهر ساعت و تقویم" defaultOpen>
            <SegmentedField
              label="نوع ساعت"
              value={s.style}
              options={[
                { value: 'digital', label: 'دیجیتال' },
                { value: 'analog', label: 'آنالوگ' },
              ]}
              onChange={(style) => updateSettings({ style })}
            />
            <SwitchField label="نمایش تاریخ شمسی" checked={s.showPersianDate} onChange={(showPersianDate) => updateSettings({ showPersianDate })} />
            <SwitchField label="نمایش روز هفته" checked={s.showWeekday} onChange={(showWeekday) => updateSettings({ showWeekday })} />
            <SwitchField label="قالب ۲۴ ساعته" checked={s.use24Hour} onChange={(use24Hour) => updateSettings({ use24Hour })} />
          </AccordionGroup>
        );
      }

      case 'ticker': {
        const s = config.settings as TickerSettings;
        const itemLabels: Array<{ key: TickerItemKey; label: string }> = [
          { key: 'usd', label: 'دلار آزاد' },
          { key: 'usdt', label: 'تتر' },
          { key: 'gold18', label: 'طلای ۱۸ عیار' },
          { key: 'coin', label: 'سکه امامی' },
          { key: 'btc', label: 'بیت‌کوین' },
          { key: 'weather', label: 'آب‌وهوا' },
        ];
        return (
          <AccordionGroup id="tk_cfg" title="آیتم‌ها و حرکت تیکر (داده نمونه)" defaultOpen>
            <SelectField
              label="شهر آب‌وهوا"
              value={s.weatherCity}
              options={['تهران', 'شیراز', 'اصفهان', 'مشهد', 'تبریز', 'رشت'].map((c) => ({ value: c, label: c }))}
              onChange={(weatherCity) => updateSettings({ weatherCity })}
            />
            <SliderField label="سرعت حرکت (px/s)" value={s.speedPxPerSec} min={10} max={200} onChange={(speedPxPerSec) => updateSettings({ speedPxPerSec })} />
            <SegmentedField
              label="جهت حرکت"
              value={s.direction}
              options={[
                { value: 'rtl', label: 'راست به چپ' },
                { value: 'ltr', label: 'چپ به راست' },
              ]}
              onChange={(direction) => updateSettings({ direction })}
            />
            <TextField label="جداکننده" value={s.separator} onChange={(separator) => updateSettings({ separator })} />
            <SwitchField label="رنگ تغییر مثبت/منفی" checked={s.showChangeColors} onChange={(showChangeColors) => updateSettings({ showChangeColors })} />
            <div className="space-y-1.5 pt-2 border-t border-[#232B36]">
              {itemLabels.map((it) => (
                <SwitchField
                  key={it.key}
                  label={it.label}
                  checked={s.items.includes(it.key)}
                  onChange={(on) =>
                    updateSettings({
                      items: on ? [...s.items, it.key] : s.items.filter((k) => k !== it.key),
                    })
                  }
                />
              ))}
            </div>
          </AccordionGroup>
        );
      }

      case 'recent-donations-marquee': {
        const s = config.settings as RecentDonationsMarqueeSettings;
        return (
          <AccordionGroup id="rdm_cfg" title="نوار دونیت‌های اخیر" defaultOpen>
            <SegmentedField
              label="حالت نمایش"
              value={s.mode}
              options={[
                { value: 'marquee', label: 'نوار متحرک' },
                { value: 'cards', label: 'کارت‌های چرخان' },
              ]}
              onChange={(mode) => updateSettings({ mode })}
            />
            <SliderField label="تعداد دونیت‌های اخیر" value={s.count} min={1} max={15} onChange={(count) => updateSettings({ count })} />
            <SliderField label="سرعت حرکت" value={s.speedPxPerSec} min={10} max={200} onChange={(speedPxPerSec) => updateSettings({ speedPxPerSec })} />
            <SwitchField label="نمایش پیام دونیتور" checked={s.showMessage} onChange={(showMessage) => updateSettings({ showMessage })} />
          </AccordionGroup>
        );
      }

      case 'redeem-alert': {
        const s = config.settings as RedeemAlertSettings;
        return (
          <AccordionGroup id="ra_cfg" title="هشدار ریدیم چنل‌پوینت" defaultOpen>
            <TemplateField label="قالب متن" value={s.template} variables={['name', 'reward', 'message']} onChange={(template) => updateSettings({ template })} />
            <SwitchField label="نمایش پیام بیننده" checked={s.showViewerMessage} onChange={(showViewerMessage) => updateSettings({ showViewerMessage })} />
            <SliderField label="مدت ماندن" value={s.holdSec} min={1} max={60} unit="ثانیه" onChange={(holdSec) => updateSettings({ holdSec })} />
            <button
              type="button"
              onClick={onOpenChannelPoints}
              className="w-full py-2.5 px-3 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#B5F23D]/40 text-[13px] font-bold text-[#B5F23D] transition-colors"
            >
              باز کردن سازنده اکشن چنل‌پوینت
            </button>
          </AccordionGroup>
        );
      }

      case 'giveaway-winner': {
        const s = config.settings as GiveawayWinnerSettings;
        return (
          <AccordionGroup id="gw_cfg" title="تنظیمات قرعه‌کشی" defaultOpen>
            <TextField label="نام جایزه" value={s.prizeTitle} onChange={(prizeTitle) => updateSettings({ prizeTitle })} />
            <SegmentedField
              label="سرعت چرخش اسامی"
              value={s.spinSpeed}
              options={[
                { value: 'slow', label: 'آرام' },
                { value: 'normal', label: 'متعادل' },
                { value: 'fast', label: 'تند' },
              ]}
              onChange={(spinSpeed) => updateSettings({ spinSpeed })}
            />
            <SwitchField label="نمایش تعداد شرکت‌کننده‌ها" checked={s.showParticipantsCount} onChange={(showParticipantsCount) => updateSettings({ showParticipantsCount })} />
            <SwitchField label="جشن کنفتی" checked={s.confettiEnabled} onChange={(confettiEnabled) => updateSettings({ confettiEnabled })} />
          </AccordionGroup>
        );
      }
    }
  };

  const tabs: Array<{ id: EditorTabId; label: string }> = [
    { id: 'content', label: FA.editor.tabs.content },
    { id: 'design', label: FA.editor.tabs.design },
    { id: 'font', label: FA.editor.tabs.font },
    { id: 'animation', label: FA.editor.tabs.animation },
    { id: 'sound', label: FA.editor.tabs.sound },
    { id: 'advanced', label: FA.editor.tabs.advanced },
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Search inside settings */}
      <div className="p-3 border-b border-[#232B36] space-y-2.5 shrink-0 bg-[#12161C]">
        <div className="relative">
          <Search className="w-4 h-4 text-[#66727F] absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={FA.editor.settingsSearchPlaceholder}
            className="w-full rounded-lg bg-[#0B0D10] border border-[#232B36] focus:border-[#B5F23D] focus:outline-none pr-9 pl-3 py-2 text-[13px] text-[#F2F5F7] placeholder:text-[#66727F]"
          />
        </div>

        {/* Sticky Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5" role="tablist">
          {tabs.map((t) => {
            const active = t.id === activeTab;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(t.id)}
                className={`px-2.5 py-2 rounded-lg text-[12.5px] font-bold whitespace-nowrap shrink-0 transition-colors min-h-[38px] ${
                  active
                    ? 'bg-[#B5F23D] text-[#0B0D10]'
                    : 'text-[#9AA7B4] hover:text-[#F2F5F7] hover:bg-[#171D26]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable tab body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {activeTab === 'content' && renderContentTab()}

        {activeTab === 'design' && (
          <div className="space-y-4">
            <AccordionGroup id="des_skin" title="اسکین و قالب آماده" defaultOpen>
              <SkinGalleryField
                selectedSkin={config.design.skin}
                customized={config.design.customized}
                onSelect={(skinId: SkinId) => {
                  onChange({
                    ...config,
                    design: applySkinToDesign(config.design, skinId),
                  });
                }}
              />
            </AccordionGroup>

            <AccordionGroup id="des_colors" title="رنگ‌ها و گرادیان" defaultOpen>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    updateColors({
                      background: '#12161C',
                      backgroundOpacity: 0.92,
                      text: '#F2F5F7',
                      muted: '#9AA7B4',
                      accent: '#B5F23D',
                      border: '#B5F23D',
                      progress: '#B5F23D',
                    })
                  }
                  className="text-[12px] font-bold text-[#B5F23D] hover:underline"
                >
                  {FA.editor.alignBrand}
                </button>
              </div>
              <ColorField
                label="رنگ پس‌زمینه"
                value={config.design.colors.background}
                opacity={config.design.colors.backgroundOpacity ?? 0.92}
                onOpacityChange={(backgroundOpacity) => updateColors({ backgroundOpacity })}
                onChange={(background) => updateColors({ background })}
                onReset={() => updateColors({ background: BASE_DESIGN.colors.background, backgroundOpacity: 0.92 })}
              />
              <ColorField
                label="رنگ متن اصلی"
                value={config.design.colors.text}
                contrastAgainst={config.design.colors.background}
                onChange={(text) => updateColors({ text })}
                onReset={() => updateColors({ text: BASE_DESIGN.colors.text })}
              />
              <ColorField
                label="رنگ متن فرعی"
                value={config.design.colors.muted}
                contrastAgainst={config.design.colors.background}
                onChange={(muted) => updateColors({ muted })}
              />
              <ColorField
                label="رنگ تأکید"
                value={config.design.colors.accent}
                onChange={(accent) => updateColors({ accent, progress: accent })}
              />
              <ColorField
                label="رنگ حاشیه"
                value={config.design.colors.border}
                onChange={(border) => updateColors({ border })}
              />
              <GradientField
                label="گرادیان پس‌زمینه"
                value={config.design.gradient}
                onChange={(gradient) => updateDesign({ gradient })}
              />
            </AccordionGroup>

            <AccordionGroup id="des_shape" title="شکل، حاشیه و اندازه" defaultOpen={false}>
              <SliderField
                label="گردی گوشه‌ها"
                value={config.design.shape.radius}
                min={0}
                max={48}
                unit="px"
                onChange={(radius) => updateShape({ radius })}
              />
              <SwitchField
                label="حالت کپسولی کامل"
                checked={Boolean(config.design.shape.pill)}
                onChange={(pill) => updateShape({ pill })}
              />
              <SliderField
                label="ضخامت حاشیه"
                value={config.design.shape.borderWidth}
                min={0}
                max={8}
                unit="px"
                onChange={(borderWidth) => updateShape({ borderWidth })}
              />
              <SliderField
                label="فاصله داخلی"
                value={config.design.shape.padding}
                min={4}
                max={48}
                unit="px"
                onChange={(padding) => updateShape({ padding })}
              />
              <SliderField
                label="شفافیت کلی ویجت"
                value={Math.round(config.design.shape.opacity * 100)}
                min={10}
                max={100}
                unit="٪"
                onChange={(pct) => updateShape({ opacity: pct / 100 })}
              />
              <SegmentedField
                label="جهت چیدمان"
                value={config.design.shape.layoutDirection ?? 'horizontal'}
                options={[
                  { value: 'horizontal', label: 'افقی' },
                  { value: 'vertical', label: 'عمودی' },
                ]}
                onChange={(layoutDirection) => updateShape({ layoutDirection })}
              />
            </AccordionGroup>

            <AccordionGroup id="des_pos" title="موقعیت و مقیاس در صحنه" defaultOpen={false}>
              <PositionField
                position={config.position}
                onChange={(position) => onChange({ ...config, position })}
              />
            </AccordionGroup>
          </div>
        )}

        {activeTab === 'font' && (
          <div className="space-y-4">
            <FontField
              label="خانواده فونت"
              value={config.design.typography.fontFamily}
              onChange={(fontFamily) => updateTypo({ fontFamily, fontWeight:getFontWeight(fontFamily,config.design.typography.fontWeight) })}
            />
            <SliderField
              label="اندازه فونت"
              value={config.design.typography.fontSize}
              min={12}
              max={96}
              unit="px"
              onChange={(fontSize) => updateTypo({ fontSize })}
              onReset={() => updateTypo({ fontSize: 22 })}
            />
            <label className="block text-[13px]">
              سبک قلم
              <select aria-label="سبک قلم" className="block w-full rounded-lg bg-[#0B0D10] border border-[#232B36] px-2 py-2"
                value={getFontWeight(config.design.typography.fontFamily, config.design.typography.fontWeight)}
                onChange={e=>updateTypo({fontFamily:getFontOption(config.design.typography.fontFamily).id,fontWeight:+e.target.value})}>
                {getFontOption(config.design.typography.fontFamily).styles.map(([w,name])=><option key={w} value={w}>{name}</option>)}
              </select>
            </label>
            <SliderField
              label="ارتفاع خط"
              value={Math.round(config.design.typography.lineHeight * 10)}
              min={10}
              max={24}
              onChange={(v) => updateTypo({ lineHeight: v / 10 })}
            />
            <SegmentedField
              label="تراز متن"
              value={config.design.typography.align}
              options={[
                { value: 'right', label: 'راست' },
                { value: 'center', label: 'وسط' },
                { value: 'left', label: 'چپ' },
              ]}
              onChange={(align) => updateTypo({ align })}
            />
            <SwitchField
              label="سایه متن"
              checked={Boolean(config.design.typography.shadow)}
              onChange={(on) =>
                updateTypo({ shadow: on ? { color: '#000000', blur: 8, x: 0, y: 2 } : null })
              }
            />
            <SwitchField
              label="دورخط متن (Outline)"
              checked={Boolean(config.design.typography.outline)}
              onChange={(on) =>
                updateTypo({ outline: on ? { color: '#0B0D10', width: 1 } : null })
              }
            />
            <SwitchField
              label="پس‌زمینه پشت متن"
              checked={Boolean(config.design.typography.textBackground?.enabled)}
              onChange={(enabled) =>
                updateTypo({
                  textBackground: enabled ? { enabled: true, color: '#0B0D10', opacity: 0.75, radius: 10 } : null,
                })
              }
            />
          </div>
        )}

        {activeTab === 'animation' && (
          <div className="space-y-4">
            <AnimationField
              label="انیمیشن ورود"
              value={config.design.animation.enter}
              onChange={(enter) => updateAnim({ enter })}
            />
            <AnimationField
              label="انیمیشن خروج"
              value={config.design.animation.exit}
              onChange={(exit) => updateAnim({ exit })}
            />
            <SliderField
              label="مدت ورود"
              value={config.design.animation.enterMs}
              min={100}
              max={3000}
              step={50}
              unit="ms"
              onChange={(enterMs) => updateAnim({ enterMs })}
            />
            <SliderField
              label="مدت خروج"
              value={config.design.animation.exitMs}
              min={100}
              max={3000}
              step={50}
              unit="ms"
              onChange={(exitMs) => updateAnim({ exitMs })}
            />
            <SliderField
              label="مدت ماندن روی صحنه"
              value={Math.round(config.design.animation.holdMs / 1000)}
              min={1}
              max={60}
              unit="ثانیه"
              onChange={(s) => updateAnim({ holdMs: s * 1000 })}
            />
            <SelectField
              label="منحنی حرکت (Easing)"
              value={config.design.animation.easing}
              options={Object.entries(FA.animations.easing).map(([value, label]) => ({ value, label }))}
              onChange={(easing) => updateAnim({ easing: easing as WidgetDesign['animation']['easing'] })}
            />
            <SegmentedField
              label="رفتار صف"
              value={config.design.animation.queueMode ?? 'sequential'}
              options={[
                { value: 'sequential', label: 'پشت سر هم' },
                { value: 'replace', label: 'جایگزین فوری' },
                { value: 'parallel', label: 'هم‌زمان' },
              ]}
              onChange={(queueMode) => updateAnim({ queueMode })}
            />
            <SelectField
              label="انیمیشن بیکار (Idle)"
              value={config.design.animation.idle}
              options={Object.entries(FA.animations.idle).map(([value, label]) => ({ value, label }))}
              onChange={(idle) => updateAnim({ idle: idle as WidgetDesign['animation']['idle'] })}
            />
          </div>
        )}

        {activeTab === 'sound' && (
          <div className="space-y-4">
            <SwitchField
              label="پخش صدا فعال باشد"
              checked={config.design.sound.enabled}
              onChange={(enabled) => updateDesign({ sound: { ...config.design.sound, enabled } })}
            />
            <SoundField
              label="صدای پیش‌فرض ویجت"
              source={config.design.sound.source}
              customUrl={config.design.sound.url}
              volume={config.design.sound.volume}
              onChange={(source, url, volume) =>
                updateDesign({ sound: { ...config.design.sound, source, url, volume } })
              }
            />
          </div>
        )}

        {activeTab === 'advanced' && (
          <div className="space-y-4">
            <CssField
              label="CSS سفارشی (اسکوپ‌شده)"
              value={config.design.customCss}
              onChange={(customCss) => updateDesign({ customCss })}
            />
            <TextField
              label="کلاس CSS سفارشی"
              value={config.design.customClass ?? ''}
              onChange={(customClass) => updateDesign({ customClass })}
            />

            <div className="pt-2 border-t border-[#232B36] space-y-2.5">
              <div className="text-[13px] font-bold text-[#F2F5F7]">خروجی و وارد کردن تنظیمات (JSON)</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => downloadJsonFile(buildExportFilename(config), { ...config, token: '' })}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12.5px] font-semibold text-[#F2F5F7]"
                >
                  <Download className="w-4 h-4 text-[#B5F23D]" />
                  دانلود JSON
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    file.text().then((txt) => {
                      setImportText(txt);
                      handleImportSubmit(txt);
                    });
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#171D26] hover:bg-[#232B36] border border-[#232B36] text-[12.5px] font-semibold text-[#F2F5F7]"
                >
                  <Upload className="w-4 h-4 text-[#4CC3FF]" />
                  انتخاب فایل JSON
                </button>
              </div>

              <textarea
                dir="ltr"
                rows={4}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder="یا JSON تنظیمات را اینجا بچسبان…"
                className="w-full rounded-lg bg-[#0B0D10] border border-[#232B36] focus:border-[#B5F23D] focus:outline-none p-2.5 text-[12px] font-mono-code text-[#F2F5F7]"
              />
              <button
                type="button"
                disabled={!importText.trim()}
                onClick={() => handleImportSubmit(importText)}
                className="px-3 py-2 rounded-lg bg-[#B5F23D] text-[#0B0D10] text-[12.5px] font-bold disabled:opacity-40"
              >
                اعمال و اعتبارسنجی JSON
              </button>

              {importErrors.length > 0 && (
                <div className="rounded-lg border border-[#FF5C5C]/60 bg-[#FF5C5C]/10 p-2.5 space-y-1 text-[12px] text-[#FF5C5C]">
                  {importErrors.map((er, i) => (
                    <div key={i}>
                      <span className="font-mono-code font-bold">{er.field}:</span> {er.messageFa}
                    </div>
                  ))}
                </div>
              )}
              {importSuccess && (
                <div className="text-[12px] text-[#3DDC84] font-semibold">
                  تنظیمات با موفقیت اعتبارسنجی و جایگزین شد.
                </div>
              )}
            </div>

            <JsonViewer label="خروجی زنده کانفیگ (فقط‌خواندنی)" data={config} />

            <div className="pt-2 border-t border-[#232B36]">
              <button
                type="button"
                onClick={() => {
                  onResetDefaults();
                  createDefaultSettings(config.type);
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border border-[#FF5C5C]/40 bg-[#FF5C5C]/10 hover:bg-[#FF5C5C]/20 text-[13px] font-bold text-[#FF5C5C] transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                {FA.editor.resetDefaults}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
