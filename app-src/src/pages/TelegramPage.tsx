import { useEffect, useState } from 'react';
import { ArrowUpLeft, Copy, Send, Smartphone, Terminal } from 'lucide-react';
import { requestApi } from '../api/client';
import { TelegramLink } from '../components/TelegramLink';
import { TelegramPreferences } from '../components/TelegramPreferences';
import { usePatogh } from '../context/PatoghContext';
import { GlassButton, GlassCard, StatusBadge } from '../components/ui/GlassPrimitives';

const commands = [
  ['/status', 'وضعیت کانال'],
  ['/live', 'پخش زنده'],
  ['/stats', 'آمار استریم'],
  ['/goal', 'هدف حمایت'],
  ['/week', 'گزارش هفته'],
  ['/queue', 'صف آهنگ'],
  ['/musicpause', 'توقف آهنگ'],
  ['/musicresume', 'ادامهٔ پخش'],
  ['/skip', 'آهنگ بعدی'],
];

export function TelegramPage() {
  const { telegramConfig, session, setPage, showToast } = usePatogh();
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (session.isDemo) return;
    let active = true;
    void requestApi<{ url: string }>('/api/telegram/launch').then((r) => {
      if (active && r.ok && r.data?.url?.startsWith('https://t.me/')) setUrl(r.data.url);
    });
    return () => {
      active = false;
    };
  }, [session.isDemo]);
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      showToast('کپی شد.', 'success');
    } catch {
      showToast('کپی خودکار انجام نشد. متن را دستی کپی کنید.', 'error');
    }
  };
  return (
    <div className="tg-hub">
      <GlassCard className="tg-connect">
        <div className="pb-card-head">
          <h2>
            <Send size={18} />
            اتصال تلگرام
          </h2>
          {session.isDemo ? (
            <StatusBadge>پیش‌نمایش</StatusBadge>
          ) : (
            session.role !== 'moderator' && (
              <StatusBadge tone={telegramConfig.connected ? 'success' : 'accent'}>
                {telegramConfig.connected ? 'متصل' : 'اتصال لازم است'}
              </StatusBadge>
            )
          )}
        </div>
        {session.isDemo ? (
          <p>
            بعد از ورود به پنل، کد یک‌بارمصرف بگیر و در تلگرام روی Start بزن. در پیش‌نمایش هیچ پیامی ارسال
            نمی‌شود.
          </p>
        ) : (
          <TelegramLink />
        )}
        <div className="tg-launch">
          <Smartphone size={30} />
          <h3>اتاق کنترل روی گوشی</h3>
          <p>از داخل تلگرام به چت جواب بده، عنوان پخش رو عوض کن و قرعه‌کشی رو اجرا کن.</p>
          {session.isDemo ? (
            <GlassButton onClick={() => setPage('miniapp')}>
              پیش‌نمایش مینی‌اپ <ArrowUpLeft size={17} />
            </GlassButton>
          ) : url ? (
            <div className="flex flex-wrap gap-2">
              <a className="amber-cta" href={url} rel="noreferrer" target="_blank">
                باز کردن مینی‌اپ <ArrowUpLeft size={17} />
              </a>
              <GlassButton onClick={() => void copy(url)}>
                <Copy size={15} />
                کپی لینک
              </GlassButton>
            </div>
          ) : (
            <p>از منوی ربات، اتاق کنترل را باز کنید.</p>
          )}
        </div>
      </GlassCard>
      <TelegramPreferences key={session.channel} />
      <GlassCard className="tg-commands">
        <div className="pb-card-head">
          <h2>
            <Terminal size={18} />
            دستورهای ربات
          </h2>
        </div>
        <p>
          {telegramConfig.allowBotQuickCommands === false
            ? 'دستورهای سریع خاموش‌اند.'
            : 'برای کپی، روی دستور بزن و در چت ربات بفرست.'}
        </p>
        <div className="tg-list">
          {commands.map(([cmd, title]) => (
            <button type="button" key={cmd} onClick={() => void copy(cmd)} aria-label={'کپی ' + cmd}>
              <span>{title}</span>
              <code dir="ltr">{cmd}</code>
              <Copy size={14} />
            </button>
          ))}
        </div>
      </GlassCard>
    </div>
  );
}
