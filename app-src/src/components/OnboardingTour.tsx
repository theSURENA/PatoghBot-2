import React, { useEffect, useId, useRef, useState } from 'react';
import { channelPost } from '../api/client';
import { HelpCircle, X, Compass, ChevronLeft } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import type { AppPage } from '../types/patogh';

// راهنمای هر بخش: یک توضیح کوتاه + قدم‌های عملی. کلیدها همان شناسهٔ صفحه‌ها هستند.
export const SECTION_HELP: Partial<Record<AppPage, { title: string; body: string; steps: string[] }>> = {
  cockpit: { title: 'اتاق کنترل', body: 'چت زنده، رویدادها و کنترل سریع استریم از همین‌جا انجام می‌شود.', steps: ['پیام‌ها را زنده ببینید و با حساب خودتان پاسخ دهید.', 'روی پیام، حذف/تایم‌اوت/پین را از منوی همان پیام انجام دهید.', 'وضعیت زنده و بیننده بالای صفحه به‌روز می‌شود.'] },
  dashboard: { title: 'داشبورد', body: 'نمای کلی کانال: آمار امروز، رویدادهای اخیر و وضعیت اتصال‌ها.', steps: ['کارت وضعیت اتصال را بررسی کنید؛ سبز یعنی اتصال واقعی.', 'برای جزئیات هر بخش از منوی کنار وارد شوید.'] },
  obs: { title: 'کنترل OBS', body: 'سلامت استریم، صحنه‌ها، منابع، میکسر و افزودن ویجت‌های پاتوق به OBS از همین بخش.', steps: ['در OBS وب‌سوکت را از Tools فعال کنید.', 'رابط پاتوق را در مرورگر رایانهٔ OBS باز کنید و رمز را بزنید.', 'صحنه و ویجت را از همین صفحه کنترل کنید.'] },
  commands: { title: 'دستورات چت', body: 'دستورهای آماده و سفارشی ربات در چت.', steps: ['دستور را روشن/خاموش کنید و متن پاسخ را ویرایش کنید.', 'دستور سفارشی با نام فارسی یا انگلیسی بسازید.', 'بعد از ذخیره، در چت تست کنید تا پاسخ واقعی را ببینید.'] },
  automations: { title: 'اتوماسیون', body: 'وقتی رویدادی رخ داد، خودکار پیام یا متن روی استریم بفرستید.', steps: ['رویداد (فالو، ساب، دونیت…) را انتخاب کنید.', 'متن پیام را با {user} و {amount} بنویسید.', 'فاصلهٔ اجرا را بگذارید تا اسپم نشود.'] },
  raids: { title: 'رید و استریمرها', body: 'پخش‌های فارسی زنده را ببینید و مقصد رید انتخاب کنید؛ فهرست خودش به‌روز می‌شود.', steps: ['با جست‌وجو، دسته‌بندی یا مرتب‌سازی بیننده، مقصد را پیدا کنید.', '«انتخاب مقصد رید» را بزنید؛ فرمان کپی و چت باز می‌شود.', 'در چت پیست و Enter بزنید و رید را تأیید کنید.'] },
  timers: { title: 'تایمرها', body: 'پیام‌های دوره‌ای خودکار در چت.', steps: ['متن و فاصلهٔ زمانی را مشخص کنید.', 'برای پیام‌های تبلیغاتی فاصله را زیاد بگذارید.'] },
  points: { title: 'سکه و فروشگاه', body: 'بیننده‌ها با حضور در چت سکه می‌گیرند و از فروشگاه خرید می‌کنند.', steps: ['آیتم فروشگاه با قیمت سکه بسازید.', 'خریدهای منتظر تحویل را تأیید کنید.'] },
  'channel-points': { title: 'چنل‌پوینت', body: 'جایزه‌های چنل‌پوینت و زنجیرهٔ اکشن هنگام ریدیم.', steps: ['جایزه بسازید یا از جایزه‌های موجود انتخاب کنید.', 'مرحله‌های پخش (متن/گیف/صدا) را به زنجیره اضافه کنید.', 'لینک منبع ریدیم را یک بار در OBS بگذارید.'] },
  'gif-donations': { title: 'گیف دونیت', body: 'نمایش گیف و رسانه همراه دونیت روی استریم.', steps: ['منبع پخش ریدیم را در OBS روشن نگه دارید.', 'حداقل مبلغ نمایش را تنظیم کنید.'] },
  raffle: { title: 'قرعه‌کشی و نظرسنجی', body: 'قرعه‌کشی بین بیننده‌ها و نظرسنجی زنده در چت.', steps: ['قرعه‌کشی را شروع کنید تا بیننده‌ها با دستور وارد شوند.', 'برنده را از همین صفحه اعلام کنید.'] },
  songs: { title: 'صف آهنگ', body: 'بیننده‌ها با !آهنگ درخواست می‌دهند و پخش در سایت انجام می‌شود.', steps: ['نام آهنگ را وارد کنید تا به صف اضافه شود؛ کنار هر آهنگ نوشته شده چه کسی اضافه‌اش کرده.', 'با رفتن به بخش‌های دیگر، مینی‌پلیر پایین صفحه پخش را ادامه می‌دهد.', 'مکث، آهنگ بعدی و بلندی صدا از همین صفحه یا مینی‌پلیر است.'] },
  donations: { title: 'دونیت‌ها', body: 'حمایت‌های ثبت‌شده، هدف دونیت و تاریخچه.', steps: ['کلید دونوفا را فقط به‌صورت خام (بدون Api) در اتصال‌ها وارد کنید.', 'هدف دونیت را اینجا تنظیم کنید.'] },
  widgets: { title: 'ویجت‌ها', body: 'ویجت‌های روی استریم برای OBS و Meld.', steps: ['ویجت را بسازید، پیش‌نمایش بگیرید و لینک Browser Source را کپی کنید.', 'لینک‌ها خصوصی‌اند؛ روی استریم نشانشان ندهید.'] },
  moderators: { title: 'مدیران چت', body: 'به مادریتورها دسترسی پنل بدهید و مجوز هرکدام را جدا تنظیم کنید.', steps: ['نام کاربری مادریتور را اضافه و مجوزها را انتخاب کنید.', 'مادریتور با ورود خودش، کانال شما را از «حالت مادریتوری» انتخاب می‌کند و هر وقت خواست با دکمهٔ خروج بالای صفحه برمی‌گردد.'] },
  dock: { title: 'داک OBS و Meld', body: 'لینک خصوصی داک مانیتور برای کنار پیش‌نمایش پخش.', steps: ['لینک را در Custom Browser Docks وارد کنید.', 'داک را به صحنهٔ پخش اضافه نکنید و لینکش را به کسی ندهید.'] },
  connections: { title: 'اتصال‌ها', body: 'اتصال کانال، ربات، دونوفا و تلگرام از اینجا بررسی و کامل می‌شود.', steps: ['اگر ربات مادریتور نیست، در چت کانال /mod PATOGHbot را بزنید.', 'کلید دونوفا را خام وارد کنید؛ پیشوند را سرور خودش اضافه می‌کند.'] },
  reports: { title: 'گزارش‌ها', body: 'آمار پیام، فالوور، دونیت و رشد کانال در بازه‌های مختلف.', steps: ['بازه را عوض کنید و خروجی بگیرید.'] },
  telegram: { title: 'تلگرام', body: 'ربات تلگرام و مینی‌اپ اتاق کنترل روی گوشی.', steps: ['تلگرام را به کانال وصل کنید و مینی‌اپ را از داخل ربات باز کنید.'] },
  settings: { title: 'تنظیمات', body: 'تنظیمات کانال، پیام‌ها و رفتار ربات.', steps: ['بعد از هر ذخیره، صفحه را تازه کنید و مقدار را دوباره ببینید تا از ثبتش مطمئن شوید.'] },
  billing: { title: 'تعرفه‌ها و اشتراک', body: 'پلن فعلی و امکانات هر پلن.', steps: ['پلن و امکانات هر بخش را همین‌جا ببینید.'] },
  support: { title: 'راهنما و پشتیبانی', body: 'راهنمای تنظیم، پاسخ هوشمند و تیکت پشتیبانی انسانی.', steps: ['اول از پشتیبانی هوشمند بپرسید؛ اگر جواب کافی نبود، همان‌جا تیکت انسانی ثبت کنید.'] },
};

const TOUR: { page: AppPage; title: string; body: string }[] = [
  { page: 'cockpit', title: 'اتاق کنترل', body: 'چت زنده و کنترل استریم اینجاست. از اینجا شروع کنید.' },
  { page: 'connections', title: 'اتصال‌ها', body: 'اول مطمئن شوید ربات مادریتور کانال است و دونوفا وصل است.' },
  { page: 'commands', title: 'دستورات چت', body: 'دستورهای ربات را روشن و شخصی‌سازی کنید.' },
  { page: 'songs', title: 'صف آهنگ', body: 'درخواست آهنگ بیننده‌ها و پخش در سایت؛ با مینی‌پلیر در همهٔ بخش‌ها ادامه پیدا می‌کند.' },
  { page: 'raids', title: 'رید و استریمرها', body: 'پخش‌های فارسی زنده و انتخاب مقصد رید.' },
  { page: 'support', title: 'راهنما و پشتیبانی', body: 'هر بخش دکمهٔ راهنما دارد؛ پشتیبانی هوشمند و تیکت انسانی هم اینجاست.' },
];

const tourKey = (channel: string) => `patogh:tour:v1:${channel.toLowerCase()}`;

export function SectionHelpButton() {
  const { page, session, setPaletteOpen } = usePatogh();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const restore = useRef(true);
  const outsideDown = useRef(false);
  const id=useId();
  const help = SECTION_HELP[page];
  // The old fixed overlay was a child of the sticky / backdrop-filtered
  // header and its "viewport" was only the height of the header. A native
  // modal lives in the top layer, so it cannot be obscured by that header,
  // sidebar or the mobile dock. It also makes background controls inert.
  const hide=(focus=true)=>{
    restore.current=focus;
    if(dialog.current?.open)dialog.current.close();
    setOpen(false);
  };
  useEffect(() => { hide(false); }, [page]);
  if (!help) return null;
  const tourAvailable=session.authenticated&&!session.isDemo&&!!session.channel;
  const show=()=>{
    const el=dialog.current;
    if(!el||el.open)return;
    restore.current=true;
    el.showModal();setOpen(true);closeButton.current?.focus({preventScroll:true});
  };
  const isOutside=(e:React.PointerEvent<HTMLDialogElement>|React.MouseEvent<HTMLDialogElement>)=>{
    const r=e.currentTarget.getBoundingClientRect();
    return e.target===e.currentTarget&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom);
  };
  return <>
    <button ref={trigger} type="button" onClick={show} aria-label={`راهنمای بخش ${help.title}`} aria-haspopup="dialog"
      aria-expanded={open} aria-controls={id} className="glass-btn w-9 h-9 rounded-full flex items-center justify-center shrink-0" title="راهنمای این بخش">
      <HelpCircle className="w-4 h-4" />
    </button>
    <dialog ref={dialog} id={id} className="pb-section-help-dialog" aria-labelledby={id+'-heading'} aria-describedby={id+'-body'} aria-modal="true"
      onCancel={e=>{e.preventDefault();hide();}}
      onClose={()=>{if(dialog.current?.open)return;setOpen(false);if(restore.current)trigger.current?.focus({preventScroll:true});}}
      onPointerDown={e=>{outsideDown.current=isOutside(e);}}
      onClick={e=>{if(outsideDown.current&&isOutside(e))hide();outsideDown.current=false;}}
      onKeyDown={e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();e.stopPropagation();hide(false);setPaletteOpen(true);}}}>
      <section className="pb-section-help-body">
        <div className="pb-section-help-heading"><span className="pb-section-help-icon"><HelpCircle size={23}/></span><div><small>راهنمای بخش</small><h2 id={id+'-heading'}>راهنمای {help.title}</h2></div>
          <button ref={closeButton} type="button" aria-label="بستن راهنما" onClick={()=>hide()} className="glass-btn pb-section-help-close"><X size={20}/></button>
        </div>
        <p id={id+'-body'} className="pb-section-help-description">{help.body}</p>
        <ol className="pb-section-help-steps">{help.steps.map((step,i)=><li key={step}><span aria-hidden="true">{(i+1).toLocaleString('fa-IR')}</span><p>{step}</p></li>)}</ol>
        {tourAvailable ? <button type="button" className="amber-cta pb-section-help-tour" onClick={()=>{hide(false);window.dispatchEvent(new CustomEvent('patogh:start-tour'));}}><Compass size={17}/> شروع تور آشنایی از اول <ChevronLeft size={17}/></button>
          : <p className="pb-section-help-demo">تور آشنایی پس از ورود به حساب در دسترس است.</p>}
      </section>
    </dialog>
  </>;
}

// تور اولین ورود: دقیقاً یک بار برای هر کانال. ادعای نمایش روی سرور ثبت
// می‌شود (تنظیمات کانال) تا روی دستگاه تازه یا بعد از پاک‌کردن حافظهٔ مرورگر
// دوباره نیاید؛ localStorage هم نسخهٔ محلی همان پرچم است. شروع دستی از
// راهنمای هر بخش همیشه ممکن است و این پرچم را دور می‌زند.
export function OnboardingTour() {
  const { session, setPage } = usePatogh();
  const [step, setStep] = useState<number | null>(null);
  const claimedFor = useRef<string | null>(null);
  const channel = session.channel;
  const eligible = session.authenticated && !session.isDemo && !!channel;
  // فقط اولین ورود خود استریمر؛ مادریتور/ادمین تور صاحب کانال را نمی‌سوزانند.
  const autoEligible = eligible && session.role === 'streamer';
  useEffect(() => {
    if (!autoEligible || claimedFor.current === channel) return;
    claimedFor.current = channel;
    let localSeen = false;
    try { localSeen = !!localStorage.getItem(tourKey(channel)); } catch { /* storage blocked */ }
    // ادعای سروری: اولین دستگاه claimed می‌گیرد و تور را نشان می‌دهد؛
    // بقیه seen می‌گیرند و چیزی نشان نمی‌دهند. اگر قبلاً محلی دیده شده،
    // همین ادعا پرچم سرور را برای دستگاه‌های دیگر هم کامل می‌کند.
    channelPost('/onboarding-tour/seen').then((result) => {
      if (result.ok && result.data?.claimed && !localSeen) {
        try { localStorage.setItem(tourKey(channel), '1'); } catch { /* ignore */ }
        setStep(0);
      } else if (result.ok) {
        try { localStorage.setItem(tourKey(channel), '1'); } catch { /* ignore */ }
      } else if (!localSeen) {
        // سرور در دسترس نیست: پرچم محلی جلوی تکرار روی همین دستگاه را می‌گیرد.
        try { localStorage.setItem(tourKey(channel), '1'); } catch { /* ignore */ }
        setStep(0);
      }
    }).catch(() => { /* channelPost خودش خطا را برمی‌گرداند */ });
  }, [autoEligible, channel]);
  useEffect(() => {
    const start = () => setStep(0);
    window.addEventListener('patogh:start-tour', start);
    return () => window.removeEventListener('patogh:start-tour', start);
  }, []);
  useEffect(() => { if (step !== null) setPage(TOUR[step].page); }, [step, setPage]);
  if (step === null || !eligible) return null;
  const finish = () => {
    try { localStorage.setItem(tourKey(channel), '1'); } catch { /* ignore */ }
    setStep(null);
  };
  const item = TOUR[step];
  return <div className="fixed z-[80] bottom-24 lg:bottom-8 inset-x-3 sm:inset-x-auto sm:right-6 sm:w-[380px]" role="dialog" aria-label="تور آشنایی پاتوق‌بات">
    <div className="glass-card p-5 space-y-3 text-sm leading-7 border border-[var(--accent-border)] shadow-2xl">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-[var(--accent-ink)] font-bold">تور آشنایی · {(step + 1).toLocaleString('fa-IR')} از {TOUR.length.toLocaleString('fa-IR')}</span>
        <button type="button" onClick={finish} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] text-xs">رد کردن تور</button>
      </div>
      <h2 className="font-extrabold text-base">{item.title}</h2>
      <p className="text-[var(--text-secondary)]">{item.body}</p>
      <div className="flex gap-1.5" aria-hidden="true">{TOUR.map((t, i) => <span key={t.page} className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-[var(--accent)]' : 'bg-[var(--bg-elevated)]'}`} />)}</div>
      <div className="flex gap-2">
        {step > 0 && <button type="button" className="glass-btn rounded-xl px-4 py-2" onClick={() => setStep(step - 1)}>قبلی</button>}
        <button type="button" className="amber-cta rounded-xl px-4 py-2 flex-1 font-bold"
          onClick={() => (step === TOUR.length - 1 ? finish() : setStep(step + 1))}>
          {step === TOUR.length - 1 ? 'تمام شد، شروع کنیم' : 'بعدی'}
        </button>
      </div>
    </div>
  </div>;
}
