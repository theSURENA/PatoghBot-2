import React from 'react';
import {
  Clock,
  Eye,
  Flame,
  Gift,
  HeartHandshake,
  MessageSquare,
  Music2,
  Pin,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import type { WidgetItem } from '../../types/patogh';
import { formatFaNumber, formatJalaliDate, formatToman } from '../../utils/formatters';
import { Bdi } from '../ui/Bdi';

interface WidgetRendererProps {
  widget: WidgetItem;
  compact?: boolean;
}

function getThemeFrameStyles(widget: WidgetItem): React.CSSProperties {
  const alpha = Math.max(0.2, Math.min(0.95, widget.glassOpacity / 100));
  const isLight = widget.themePack === 'warm-light';
  const bg =
    widget.themePack === 'warm-light'
      ? `rgba(255, 252, 245, ${alpha})`
      : widget.themePack === 'purple-glass'
      ? `rgba(24, 18, 42, ${alpha})`
      : widget.themePack === 'minimal-dark'
      ? `rgba(12, 10, 18, ${Math.min(0.92, alpha + 0.1)})`
      : `rgba(24, 19, 32, ${alpha})`;

  return {
    backgroundColor: bg,
    backdropFilter: `blur(${widget.blurPx}px) saturate(140%)`,
    WebkitBackdropFilter: `blur(${widget.blurPx}px) saturate(140%)`,
    borderRadius: `${widget.radius}px`,
    fontSize: `${widget.fontSize}px`,
    color: isLight ? '#18141C' : '#F4F1EA',
    border: isLight
      ? '1px solid rgba(24, 20, 28, 0.14)'
      : '1px solid rgba(255, 255, 255, 0.14)',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.16), 0 16px 36px -18px rgba(0,0,0,0.7)',
  };
}

export function WidgetRenderer({ widget, compact = false }: WidgetRendererProps) {
  const style = getThemeFrameStyles(widget);
  const accent = widget.accentColor || '#F5B544';
  const pad = compact ? 'p-3' : 'p-4';

  return (
    <div style={style} className={`${pad} w-full transition-all`}>
      {widget.kind === 'stream-chat' && (
        <div className="space-y-1.5 text-[0.85em]">
          <div className="flex items-center justify-between pb-1.5 border-b border-white/10">
            <span className="font-bold" style={{ color: accent }}>
              چت زنده
            </span>
            <MessageSquare className="w-3.5 h-3.5 opacity-70" />
          </div>
          <div>
            <strong style={{ color: accent }}>سارا:</strong> درود به همه‌ی بچه‌ها!
          </div>
          <div>
            <strong className="text-[#C4B5FD]">نیما:</strong> کیفیت تصویر امشب عالیه.
          </div>
          <div>
            <strong className="text-emerald-400">demo_mod:</strong> !شرکت یادتون نره
          </div>
        </div>
      )}

      {widget.kind === 'event-alerts' && (
        <div className="text-center space-y-1.5">
          <div className="inline-flex items-center gap-1.5 font-extrabold" style={{ color: accent }}>
            <HeartHandshake className="w-4 h-4" />
            <span>دونیت جدید از ممد_کلان</span>
          </div>
          <div className="text-[1.15em] font-black">{formatToman(250000)}</div>
          <div className="text-[0.82em] opacity-80">«دمت گرم امیر، اینم سهم میکروفون!»</div>
        </div>
      )}

      {widget.kind === 'donation-goal' && (
        <div className="space-y-2 text-[0.88em]">
          <div className="flex items-center justify-between font-bold">
            <span>تامین میکروفون استودیویی</span>
            <span style={{ color: accent }}>۶۵٪</span>
          </div>
          <div className="h-2.5 rounded-full bg-white/15 overflow-hidden">
            <div className="h-full w-[65%] rounded-full" style={{ backgroundColor: accent }} />
          </div>
          <div className="flex justify-between text-[0.8em] opacity-75">
            <span>۶٬۴۵۰٬۰۰۰ تومان</span>
            <span>۱۰٬۰۰۰٬۰۰۰ تومان</span>
          </div>
        </div>
      )}

      {widget.kind === 'follower-goal' && (
        <div className="space-y-2 text-[0.88em]">
          <div className="flex items-center justify-between font-bold">
            <span>هدف ۵٬۰۰۰ فالوور</span>
            <span style={{ color: accent }}>۴٬۸۲۰ / ۵٬۰۰۰</span>
          </div>
          <div className="h-2.5 rounded-full bg-white/15 overflow-hidden">
            <div className="h-full w-[96%] rounded-full" style={{ backgroundColor: accent }} />
          </div>
        </div>
      )}

      {widget.kind === 'latest-donation' && (
        <div className="flex items-center justify-between gap-3 text-[0.88em]">
          <div>
            <div className="text-[0.78em] opacity-70">آخرین حامی استریم</div>
            <div className="font-bold">ممد_کلان</div>
          </div>
          <span className="font-black" style={{ color: accent }}>
            {formatToman(250000)}
          </span>
        </div>
      )}

      {widget.kind === 'top-donors' && (
        <div className="space-y-1.5 text-[0.84em]">
          <div className="font-bold pb-1 border-b border-white/10" style={{ color: accent }}>
            برترین دونیت‌کننده‌های ماه
          </div>
          <div className="flex justify-between">
            <span>۱. سارا</span>
            <span className="font-bold">{formatToman(500000)}</span>
          </div>
          <div className="flex justify-between">
            <span>۲. ممد_کلان</span>
            <span className="font-bold">{formatToman(250000)}</span>
          </div>
          <div className="flex justify-between">
            <span>۳. آریا_گیمر</span>
            <span className="font-bold">{formatToman(150000)}</span>
          </div>
        </div>
      )}

      {widget.kind === 'points-leaderboard' && (
        <div className="space-y-1.5 text-[0.84em]">
          <div className="font-bold flex items-center gap-1.5 pb-1 border-b border-white/10" style={{ color: accent }}>
            <Trophy className="w-3.5 h-3.5" />
            لیدربورد امتیاز پاتوق
          </div>
          <div className="flex justify-between">
            <span>۱. sara_gg</span>
            <span className="font-bold">{formatFaNumber(14850)}</span>
          </div>
          <div className="flex justify-between">
            <span>۲. demo_mod</span>
            <span className="font-bold">{formatFaNumber(12400)}</span>
          </div>
          <div className="flex justify-between">
            <span>۳. nima_dev</span>
            <span className="font-bold">{formatFaNumber(9820)}</span>
          </div>
        </div>
      )}

      {widget.kind === 'now-playing' && (
        <div className="flex items-center gap-3 text-[0.86em]">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: `${accent}25`, color: accent }}
          >
            <Music2 className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-bold truncate">شب‌های تهران (Lo-Fi)</div>
            <div className="text-[0.8em] opacity-75 truncate">Kourosh Beats · درخواست سارا</div>
          </div>
        </div>
      )}

      {widget.kind === 'countdown-timer' && (
        <div className="text-center space-y-1">
          <div className="text-[0.8em] opacity-75">تا شروع مسابقه‌ی اصلی</div>
          <div className="text-[1.45em] font-black tabular-nums" style={{ color: accent }}>
            ۰۴:۳۲
          </div>
        </div>
      )}

      {widget.kind === 'hype-train' && (
        <div className="space-y-1.5 text-[0.86em]">
          <div className="flex items-center justify-between font-bold">
            <span className="inline-flex items-center gap-1" style={{ color: accent }}>
              <Flame className="w-4 h-4" />
              قطار هیجان سطح ۳
            </span>
            <span>۸۲٪</span>
          </div>
          <div className="h-2.5 rounded-full bg-white/15 overflow-hidden">
            <div className="h-full w-[82%] rounded-full" style={{ backgroundColor: accent }} />
          </div>
        </div>
      )}

      {widget.kind === 'raffle-winner' && (
        <div className="text-center space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[0.85em] font-bold" style={{ color: accent }}>
            <Gift className="w-4 h-4" />
            برنده‌ی قرعه‌کشی
          </div>
          <div className="text-[1.2em] font-black">kian_fps</div>
          <div className="text-[0.8em] opacity-75">جایزه: گیفت کارت ۵ دلاری استیم</div>
        </div>
      )}

      {widget.kind === 'pinned-message' && (
        <div className="flex items-center gap-2 text-[0.86em]">
          <Pin className="w-4 h-4 shrink-0" style={{ color: accent }} />
          <span className="truncate">
            <strong style={{ color: accent }}>demo_mod:</strong> درود بچه‌ها! امشب کاستوم‌روم داریم.
          </span>
        </div>
      )}

      {widget.kind === 'live-viewers' && (
        <div className="flex items-center justify-between text-[0.88em] font-bold">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            زنده
          </span>
          <span className="inline-flex items-center gap-1.5" style={{ color: accent }}>
            <Eye className="w-3.5 h-3.5" />
            {formatFaNumber(348)}
          </span>
        </div>
      )}

      {widget.kind === 'jalali-clock' && (
        <div className="flex items-center justify-between text-[0.88em]">
          <Clock className="w-4 h-4" style={{ color: accent }} />
          <span className="font-bold">۲۱:۱۴ — {formatJalaliDate()}</span>
        </div>
      )}

      {widget.kind === 'static-text' && (
        <div className="text-center text-[0.88em] font-bold">
          سرور اختصاصی تیم‌اسپیک و دیسکورد: <Bdi>!دیسکورد</Bdi>
        </div>
      )}

      {widget.kind === 'rotating-banner' && (
        <div className="flex items-center justify-between gap-2 text-[0.85em]">
          <span className="font-bold" style={{ color: accent }}>
            اطلاعیه
          </span>
          <span className="truncate">برای شرکت در قرعه‌کشی در چت !شرکت بنویسید</span>
        </div>
      )}

      {widget.kind === 'live-poll' && (
        <div className="space-y-1.5 text-[0.84em]">
          <div className="font-bold">بازی بعدی کدام باشد؟ (!رای)</div>
          <div className="space-y-1">
            <div className="flex justify-between text-[0.8em]">
              <span>۱. CS2</span>
              <span style={{ color: accent }}>۵۲٪</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div className="h-full w-[52%] rounded-full" style={{ backgroundColor: accent }} />
            </div>
          </div>
        </div>
      )}

      {widget.kind === 'viewer-queue' && (
        <div className="space-y-1 text-[0.84em]">
          <div className="font-bold inline-flex items-center gap-1.5" style={{ color: accent }}>
            <Users className="w-3.5 h-3.5" />
            صف بازی با استریمر
          </div>
          <div>۱. kian_fps · ۲. nima_dev · ۳. armin_k</div>
        </div>
      )}

      {widget.kind === 'shoutout-card' && (
        <div className="flex items-center justify-between gap-2 text-[0.86em]">
          <div>
            <div className="text-[0.78em] opacity-75">معرفی کانال مهمان</div>
            <div className="font-bold" style={{ color: accent }}>
              <Bdi>kick.com/pardis_play</Bdi>
            </div>
          </div>
          <Sparkles className="w-4 h-4" style={{ color: accent }} />
        </div>
      )}

      {widget.kind === 'game-counter' && (
        <div className="flex items-center justify-around text-center text-[0.88em]">
          <div>
            <div className="text-[0.78em] opacity-70">برد</div>
            <div className="font-black text-emerald-400">۷</div>
          </div>
          <div className="h-6 w-px bg-white/15" />
          <div>
            <div className="text-[0.78em] opacity-70">باخت</div>
            <div className="font-black text-rose-400">۲</div>
          </div>
        </div>
      )}

      {widget.kind === 'active-prediction' && (
        <div className="space-y-1.5 text-[0.84em]">
          <div className="font-bold" style={{ color: accent }}>
            پیش‌بینی فعال: برد این مچ؟
          </div>
          <div className="flex justify-between text-[0.8em]">
            <span>بله: ۶۲٪ (۱۸٬۴۰۰ سکه)</span>
            <span>خیر: ۳۸٪</span>
          </div>
        </div>
      )}

      {widget.kind === 'channel-points-stage' && (
        <div className="text-center space-y-1 text-[0.86em]">
          <div className="font-bold" style={{ color: accent }}>
            صحنه‌ی اجرای چنل‌پوینت
          </div>
          <div className="opacity-80">پخش نوبتی صدا + GIF + متن بدون تداخل</div>
        </div>
      )}

      {widget.kind === 'gif-donation-stage' && (
        <div className="text-center space-y-1 text-[0.86em]">
          <div className="font-bold" style={{ color: accent }}>
            صحنه‌ی گیف دونیت (دونوفا / ریمیت)
          </div>
          <div className="opacity-80">اجرای خودکار بر اساس سقف مبلغ و خوانش TTS</div>
        </div>
      )}

      {widget.kind === 'socials-bar' && (
        <div className="flex items-center justify-between gap-2 text-[0.84em]">
          <span className="font-bold" style={{ color: accent }}>
            دیسکورد و اینستاگرام
          </span>
          <Bdi mono className="opacity-90">
            @demo_streamer
          </Bdi>
        </div>
      )}
    </div>
  );
}
