import { BellRing, Sparkles, Wrench, TriangleAlert } from 'lucide-react';

export const ANNOUNCEMENT_TONES = {
  news: { label: 'اطلاعیه', icon: BellRing },
  update: { label: 'تازه‌های پاتوق', icon: Sparkles },
  maintenance: { label: 'نگهداری سرویس', icon: Wrench },
  warning: { label: 'مهم', icon: TriangleAlert },
} as const;
export type AnnouncementTone = keyof typeof ANNOUNCEMENT_TONES;
export type Announcement = {
  id: number;
  title: string;
  message: string;
  tone: AnnouncementTone;
  created_at: number;
  expires_at: number;
};
export function AnnouncementCard({ item, titleId }: { item: Pick<Announcement, 'title' | 'message' | 'tone'>; titleId?: string }) {
  const { label, icon: Icon } = ANNOUNCEMENT_TONES[item.tone] || ANNOUNCEMENT_TONES.news;
  return (
    <div dir="rtl" className="pa-card" data-tone={item.tone}>
      <div className="pa-hero">
        <span className="pa-medallion" aria-hidden="true"><Icon strokeWidth={1.65} size={28} /></span>
        <div className="pa-kicker"><span aria-hidden="true" />{label}<span className="pa-divider" aria-hidden="true"/> پاتوق</div>
      </div>
      <h2 id={titleId} dir="auto">{item.title || 'عنوان اطلاعیه'}</h2>
      <p className="pa-copy" dir="auto">{item.message || 'متن پیام شما در همین قاب برای کاربران نمایش داده می‌شود.'}</p>
    </div>
  );
}
