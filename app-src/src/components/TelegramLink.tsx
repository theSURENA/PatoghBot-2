import { useState } from 'react';
import { requestApi } from '../api/client';
import { usePatogh } from '../context/PatoghContext';
import { AmberButton, GlassButton } from './ui/GlassPrimitives';

export function TelegramLink() {
  const { session, showToast, sendTelegramTest } = usePatogh();
  const [url, setUrl] = useState('');
  async function link() {
    setUrl('');
    const result = await requestApi<{ url: string }>(session.role==='moderator'?'/api/moderator/telegram-link':'/api/telegram/link', { method: 'POST' });
    if (!result.ok || !result.data?.url?.startsWith('https://t.me/')) {
      showToast(result.error || 'لینک اتصال دریافت نشد.', 'error');
      return;
    }
    setUrl(result.data.url);
  }
  return <div className="space-y-3 text-xs">
    <p>لینک یک‌بارمصرف بسازید، ربات را در تلگرام باز کنید و Start را بزنید. سپس پیام تست را بفرستید.</p>
    <div className="flex flex-wrap gap-2 items-center">
      <GlassButton onClick={link}>ساخت لینک اتصال</GlassButton>
      {url && <a href={url} target="_blank" rel="noreferrer" className="underline">باز کردن ربات در تلگرام</a>}
      <AmberButton onClick={() => void sendTelegramTest('')}>ارسال پیام تست</AmberButton>
    </div>
  </div>;
}
