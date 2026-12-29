import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  BellRing,
  Clock3,
  Copy,
  Download,
  Gift,
  HandHeart,
  Hash,
  Megaphone,
  MessagesSquare,
  Monitor,
  Pencil,
  Play,
  Power,
  Radio,
  ScrollText,
  Send,
  Trophy,
  Trash2,
} from 'lucide-react';
import { Flow, events, fa, steps } from './FlowEditor';
import { Recipe, Library, stamp, statusText, warnings } from './catalog';

const icons = {
  welcome: MessagesSquare,
  'welcome-donation': HandHeart,
  hype: AudioLines,
  third: Gift,
  voice: HandHeart,
  raid: Megaphone,
  raffle: Trophy,
  break: Monitor,
  telegram: Send,
  social: Clock3,
  deaths: Hash,
  wins: Trophy,
};
const caption = (f: Flow) => (f.trigger.type === 'command' ? f.trigger.text : events[f.trigger.type]);
export function Notices({ flow, lib }: { flow: Flow; lib: Library }) {
  const hints = warnings(flow, lib);
  return hints.length ? (
    <div className="fl-notices">
      {hints.map((h) => (
        <small key={h}>{h}</small>
      ))}
    </div>
  ) : null;
}
type Base = { lib: Library; edit: (f: Flow) => void };
export function Recipes({
  items,
  lib,
  install,
  edit,
}: Base & { items: Recipe[]; install: (r: Recipe) => void }) {
  return (
    <div className="fl-grid">
      {items.map((r) => {
        const Icon = icons[r.key] || BellRing;
        const installed = lib.items.find((x) => x.recipe === r.key);
        return (
          <article className="fl-recipe" key={r.key}>
            <div className="fl-row">
              <div className="fl-icon">
                <Icon />
              </div>
              <span className="fl-status">
                <bdi dir={r.flow.trigger.type === 'command' ? 'ltr' : 'auto'}>{caption(r.flow)}</bdi>
              </span>
            </div>
            <h3>{r.flow.name}</h3>
            <p>{r.description}</p>
            <Notices flow={installed || r.flow} lib={lib} />
            <div className="fl-row fl-bottom">
              {installed ? (
                <button className="fl-plain" onClick={() => edit(installed)}>
                  <Pencil />
                  ویرایش فلو · {installed.enabled ? 'فعال' : 'متوقف'}
                </button>
              ) : (
                <>
                  <button className="fl-start" onClick={() => install(r)}>
                    <Power />
                    فعال‌سازی
                  </button>
                  <button
                    className="fl-plain"
                    onClick={() => edit({ ...r.flow, recipe: r.key, enabled: false })}
                  >
                    شخصی‌سازی
                    <ArrowLeft />
                  </button>
                </>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
export type ListAction = 'toggle' | 'copy' | 'delete' | 'log' | 'manual' | 'export';
export function FlowList({
  lib,
  items,
  edit,
  act,
}: { items: Flow[]; act: (cmd: ListAction, f: Flow) => void } & Base) {
  return (
    <div className="fl-list">
      {items.map((f) => {
        const Icon = icons[f.recipe] || Radio;
        return (
          <article className="fl-item" key={f.id}>
            <div className="fl-row">
              <div className="fl-icon">
                <Icon />
              </div>
              <h3>{f.name}</h3>
              <span className={f.enabled ? 'fl-status done' : 'fl-status'}>
                {f.enabled ? 'فعال' : 'متوقف'}
              </span>
            </div>
            <div className="fl-path">
              <bdi dir={f.trigger.type === 'command' ? 'ltr' : 'auto'}>{caption(f)}</bdi>
              {f.condition && (
                <>
                  <ArrowLeft />
                  شرط
                </>
              )}
              {f.actions.slice(0, 4).map((a, i) => (
                <React.Fragment key={i}>
                  <ArrowLeft />
                  {steps[a.type]}
                </React.Fragment>
              ))}
              {f.actions.length > 4 && ' و ' + fa(f.actions.length - 4) + ' مرحلهٔ دیگر'}
            </div>
            <Notices flow={f} lib={lib} />
            <div className="fl-row">
              <small>
                شمارنده {fa(f.count)}
                {f.target ? ' از ' + fa(f.target) : ''}　·　فهرست {fa(f.size)} نفر
              </small>
              {f.last ? (
                <span className="pb-card-sub">
                  آخرین اجرا　{stamp(f.last.created)}　
                  <b className={'fl-status ' + f.last.status}>{statusText[f.last.status]}</b>
                </span>
              ) : (
                <span className="pb-card-sub">هنوز اجرا نشده</span>
              )}
            </div>
            <div className="fl-row fl-tools">
              {f.trigger.type === 'manual' && f.enabled && (
                <button className="fl-save" onClick={() => act('manual', f)}>
                  <Play />
                  اجرا
                </button>
              )}
              <button onClick={() => edit(f)}>
                <Pencil />
                ویرایش
              </button>
              <button onClick={() => act('toggle', f)}>
                <Power />
                {f.enabled ? 'توقف' : 'فعال‌سازی'}
              </button>
              <button onClick={() => act('log', f)}>
                <ScrollText />
                گزارش اجرا
              </button>
              <button onClick={() => act('copy', f)}>
                <Copy />
                کپی
              </button>
              <button onClick={() => act('export', f)}>
                <Download />
                خروجی JSON
              </button>
              <button className="fl-danger" onClick={() => act('delete', f)}>
                <Trash2 />
                حذف
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
export function Guide({ back, lib, obsKey }: { back: () => void; lib: Library; obsKey: () => void }) {
  return (
    <div className="fl-pane">
      <div className="pb-card-head">
        <h3>راهنمای فلو</h3>
        <button className="fl-plain" onClick={back}>
          <ArrowRight />
          بازگشت به فلوها
        </button>
      </div>
      <h3>از کجا شروع کنم؟</h3>
      <p>
        در «قالب‌های آماده» یک نمونه انتخاب کنید. «فعال‌سازی» آن را برای رویدادهای بعدی روشن می‌کند. با
        «شخصی‌سازی» یک پیش‌نویس خاموش باز می‌شود. اگر برای همان رویداد قانون قبلی دارید، آن را بررسی کنید تا
        دو بار پاسخ ندهید.
      </p>
      <h3>رویداد، شرط و عملیات</h3>
      <p>
        در فرم ساده از بالا به پایین پیش بروید. در نمای گره‌ای روی هر مرحله بزنید تا تنظیمات آن باز شود. برای
        تغییر ترتیب، مرحله را بکشید یا از پیکان‌ها استفاده کنید. نمونهٔ هر گره با ویرایش شما تغییر می‌کند.
      </p>
      <p>
        مثلاً «فرمان چت» را روی <bdi dir="ltr">!برد</bdi> بگذارید، شرط نقش ماد را اضافه کنید و در پیام از{' '}
        <bdi>{'{count}'}</bdi> استفاده کنید. برای چند شرط هم‌زمان «همهٔ شرط‌ها» و برای چند راه جایگزین «یکی از
        شرط‌ها» را انتخاب کنید. «نقیض» نتیجه را برعکس می‌کند.
      </p>
      <p>
        زمان‌بندی به وقت تهران است. سوییچ خاموش مانع اجرای بعدی می‌شود. بازنشانی دستی سوییچ را روشن و شمارنده،
        محدودیت‌ها و فهرست بیننده‌ها را پاک می‌کند. توقف فلو جلوی ورودی تازه را می‌گیرد. زنجیره‌ای که قبلاً
        شروع شده ادامه پیدا می‌کند.
      </p>
      <h3>چطور مطمئن شوم؟</h3>
      <p>
        پیش‌نمایش امن را با پیام نمونه انجام دهید. بعد از ذخیره، فلو را دوباره باز کنید و نتیجه را در «گزارش
        اجرا» ببینید. تست واقعی می‌تواند پیام بفرستد یا وضعیت کانال را تغییر دهد. خروجی JSON شامل ساختار،
        تنظیمات عمومی و متن‌های پیش‌فرض است. پس از ورود فایل، متن شخصی، نشانی‌ها و مقصدها را دوباره وارد کنید.
      </p>
      <h3>پخش رسانه و گفتار فارسی</h3>
      <p>
        منبع پخش ریدیم را از چنل‌پوینت در OBS باز کنید. آماده شدن فایل در سرور به معنی پخش آن در استریم نیست.
        صداهای فارسی دست‌کم ۱۵ ثانیه با هم فاصله دارند.
      </p>
      <h3>رابط OBS · {lib.obs ? 'متصل' : 'قطع'}</h3>
      <p>
        در داشبورد «کنترل و اتصال» را باز کنید. رابط مرورگر برای فرمان‌ها و سلامت پخش کافی است. رابط خط فرمان فقط اتوماسیون را اجرا می‌کند.
        برای کنترل صحنه، ضبط و منابع، وب‌سوکت نسخهٔ ۵ را روی درگاه ۴۴۵۵ فعال کنید. روی رایانهٔ استریم با Node.js
        22 و وابستگی‌های پروژه، <bdi>FLOW_SERVER</bdi> را روی نشانی HTTPS سایت بگذارید. کلید این بخش را در{' '}
        <bdi>FLOW_OBS_TOKEN</bdi> و رمز محلی را در <bdi>OBS_PASSWORD</bdi> تنظیم کنید. سپس{' '}
        <bdi>node scripts/flow-obs.js</bdi> را اجرا کنید. کلید را در چت یا روی استریم نشان ندهید.
      </p>
      <button className="fl-plain" onClick={obsKey}>ساخت یا تعویض کلید رابط OBS</button>
    </div>
  );
}
