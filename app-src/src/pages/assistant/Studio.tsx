import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  CalendarDays,
  Clapperboard,
  Clock3,
  Radio,
  Settings2,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { SegmentedTabs } from '../../components/ui/GlassPrimitives';
import { usePatogh } from '../../context/PatoghContext';
import { Panel, Row, Note, Inbox, Controls, Modal, call, date, clock, fa, download } from './shared';
import { Planner, Vote } from './Planner';
import { Story, Viewer } from './Story';
const tabs = [
  { id: 'now', label: 'همین حالا', icon: Radio },
  { id: 'plan', label: 'برنامه و قول‌ها', icon: Clock3 },
  { id: 'vote', label: 'انتخاب چت', icon: Sparkles },
  { id: 'network', label: 'تقویم و همکاری', icon: CalendarDays },
  { id: 'recap', label: 'مرور پخش', icon: Clapperboard },
  { id: 'settings', label: 'تنظیمات', icon: Settings2 },
];
const fields = {
  safe: 'صحنهٔ امن',
  mic: 'نام ورودی میکروفون',
  brb: 'صحنهٔ استراحت',
  guest: 'صحنهٔ مهمان',
  game: 'صحنهٔ بازی',
  notice: 'متن عمومی هنگام نجات',
  spoilers: 'واژه‌های اسپویل با ویرگول',
  pronounce: 'تلفظ گفتار فارسی فلوها، هر خط نام=تلفظ',
  language: 'زبان پخش',
  mood: 'سبک پخش',
};
const flags = {
  finglish: 'فرمان‌های فینگلیش مانند ghol، rahnama و seke',
  guard: 'هشدارهای نگهبان',
  telegram: 'ارسال هشدار و یادآوری به تلگرام متصل',
  coach: 'افزودن پیشنهادها به گزارش تلگرام',
  recover: 'اتصال خودکار دو پخش با فاصلهٔ کمتر از ۵ دقیقه و تأخیر گزارش پایانی',
  autoFocus: 'مرور خودکار با ورود و خروج از صحنهٔ بازی',
  autoClip: 'ذخیرهٔ بازپخش در اوج چت با Replay Buffer روشن',
  pauseMusic: 'مکث آهنگ در استراحت و نجات',
  review: 'بررسی متن حمایت در صف اعلان استودیوی ویجت و پنهان‌سازی در اورلی قدیمی',
  privacy: 'پوشاندن شماره و ایمیل در متن رویدادهای ویجت',
  maskSpoilers: 'علامت‌گذاری اسپویل و جلوگیری از نمایش در ویجت چت',
  allowPromises: 'پذیرش پیشنهاد با فرمان !قول',
};
function Preferences({ d, send }: any) {
  const [p, update] = useState({ ...d.prefs }),
    [rev, setRev] = useState(d.rev);
  const field = (k: string) => (
    <label key={k}>
      {fields[k]}
      {k === 'pronounce' ? (
        <textarea value={p[k] || ''} onChange={(e) => update({ ...p, [k]: e.target.value })} />
      ) : (
        <input value={p[k] || ''} onChange={(e) => update({ ...p, [k]: e.target.value })} />
      )}
    </label>
  );
  return (
    <form
      className="as-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await send({ op: 'prefs', prefs: p, rev });
        if (r) {
          update(r.prefs);
          setRev(r.rev);
        }
      }}
    >
      <div className="as-grid">
        <Panel title="نگهبان و پیگیری">
          {Object.entries(flags).map(([k, label]) => (
            <label className="as-toggle" key={k}>
              <input
                type="checkbox"
                checked={!!p[k]}
                onChange={(e) => update({ ...p, [k]: e.target.checked })}
              />
              {label}
            </label>
          ))}
          {['spoilers', 'pronounce'].map(field)}
          <small>فیلترها تقریبی‌اند. برای بررسی متن حمایت، صف بررسی ویجت هشدار را باز کن.</small>
        </Panel>
        <div className="as-stack">
          <Panel title="کنترل OBS">
            <p>
              نام‌ها را دقیقاً از OBS وارد کن. نجات فقط ورودی و صحنهٔ تعیین‌شده را تغییر می‌دهد. بدون اتصال،
              توقف رویدادهای پاتوق همچنان فعال می‌شود.
            </p>
            {['safe', 'mic', 'brb', 'game', 'guest', 'notice'].map(field)}
          </Panel>
          <Panel title="نمایهٔ همکاری">
            <select
              aria-label="وضعیت همکاری"
              value={p.availability || ''}
              onChange={(e) => update({ ...p, availability: e.target.value })}
            >
              <option value="">خصوصی</option>
              <option>همکاری</option>
              <option>هم‌تیمی</option>
              <option>مهمان</option>
            </select>
            {['language', 'mood'].map(field)}
            <p>با انتخاب حالت عمومی، زبان و سبک پخش کنار نام کانال منتشر می‌شوند.</p>
          </Panel>
        </div>
      </div>
      <button className="as-primary">ذخیره و بررسی تنظیمات</button>
    </form>
  );
}
export default function Studio() {
  const { session, setPage } = usePatogh();
  const [phase, setPhase] = useState(0);
  const [d, update] = useState<any>(),
    [busy, lock] = useState(false),
    [tab, select] = useState('now'),
    [mini, compact] = useState(false),
    [error, fail] = useState(''),
    [note, info] = useState(''),
    [uid, view] = useState<number>();
  const seq = useRef(0);
  async function pull() {
    const i = ++seq.current;
    const r = await call();
    if (!r.recap) throw Error('پاسخ دستیار کامل نیست.');
    if (seq.current === i) update(r);
    return r;
  }
  useEffect(() => {
    if (session.isDemo) return;
    const sync = () => pull().catch((e) => fail(e.message));
    sync();
    const id = setInterval(() => {
      if (!document.hidden && !busy) sync();
    }, 15000);
    return () => clearInterval(id);
  }, [session.channel, session.isDemo]);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => info(''), 3600);
    return () => clearTimeout(t);
  }, [note]);
  async function send(b: any) {
    if (busy) return false;
    lock(true);
    fail('');
    info('');
    try {
      const { result } = await call('', b);
      const fresh = await pull();
      if (
        b.op === 'prefs' &&
        (result.rev !== fresh.rev || JSON.stringify(result.prefs) !== JSON.stringify(fresh.prefs))
      )
        throw Error('ذخیرهٔ تنظیمات تأیید نشد.');
      if (b.op === 'add' && !fresh.cards.some((x) => x.id === result.id))
        throw Error('ثبت مورد هنوز تأیید نشده است.');
      info(
        b.op === 'show'
          ? 'در صف اورلی قرار گرفت.'
          : b.op === 'replay'
            ? 'فرمان ذخیره به تأیید OBS رسید.'
            : b.op === 'prefs'
              ? 'تنظیمات ذخیره و بازخوانی شد.'
              : 'وضعیت به‌روز شد.',
      );
      return result || true;
    } catch (e) {
      fail(e.message);
      await pull().catch(() => {});
      return false;
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (d?.owner && e.altKey && e.shiftKey && e.code === 'KeyP' && !e.repeat) {
        e.preventDefault();
        send({ op: 'mode', mode: 'panic' });
      }
      if (e.key === 'Escape') compact(false);
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [d?.owner, busy]);
  if (session.isDemo)
    return (
      <div className="assistant">
        <Panel title="دستیار استریم">
          <p>تمرین محلی · هیچ پیامی به کانال ارسال نمی‌شود.</p>
          <div className="flex flex-wrap gap-2">
            {['پیش از پخش','حین پخش','پس از پخش'].map((label, i) =>
              <button key={label} type="button" aria-pressed={phase===i} onClick={() => setPhase(i)}>{label}</button>)}
          </div>
          <p aria-live="polite">{[
            'تمرین آماده‌سازی · عنوان، دستهٔ بازی و دسترسی ربات را در اتاق کنترل بررسی کن.',
            'تمرین نگهبان · دو پیام مشابه رسیده است. متن را مرور کن و پیش از هر اقدام دربارهٔ نویسنده تصمیم بگیر.',
            'تمرین مرور · از بین رویدادهای نمونه، یک لحظهٔ مهم را برای برنامهٔ بعدی یادداشت کن.'
          ][phase]}</p>
          <p>برای مرور رویدادهای واقعی، تنظیم نگهبان و مدیریت برنامه، با حساب کانال وارد شو.</p>
          <button onClick={() => setPage('login')}>ورود</button>
        </Panel>
      </div>
    );
  if (!d)
    return (
      <div className="assistant">
        <p>{error || 'در حال دریافت برنامهٔ کانال…'}</p>
        {error && <button onClick={() => pull().catch((e) => fail(e.message))}>تلاش دوباره</button>}
      </div>
    );
  const { health: h, recap: r, owner } = d;
  const args = { d, send };
  const inbox = (
    <Panel title={d.state.focus ? 'در حال جمع‌آوری اتفاقات بازی' : 'چی رو از دست دادم؟'}>
      <Inbox {...args} person={view} />
      <Note send={send} />
    </Panel>
  );
  return (
    <div dir="rtl" className="assistant">
      <div className="as-line">
        <div>
          <h1>{h.live ? 'پخش زنده' : 'آماده‌سازی پخش'}</h1>
          <p>
            <bdi>{session.channel}</bdi> · {owner ? 'استریمر' : 'مادریتور'} · {h.live ? 'روی آنتن' : 'آفلاین'}
          </p>
        </div>
        <div className="as-tools">
          <button onClick={() => compact(true)}>تک‌مانیتور</button>
          <button
            aria-label="دریافت دوباره"
            onClick={() => {
              fail('');
              pull().catch((e) => fail(e.message));
            }}
          >
            <RefreshCw size={17} />
          </button>
        </div>
      </div>
      <SegmentedTabs
        items={owner ? tabs : tabs.slice(0, 1)}
        value={tab}
        onChange={select}
        layoutId="assistant-scenes"
        className="as-scroll"
        ariaLabel="بخش‌های دستیار"
      />
      {(error || note) && (
        <div className="as-feedback" role={error ? 'alert' : 'status'}>
          {error || note}
        </div>
      )}
      <fieldset disabled={busy}>
        {tab === 'now' && (
          <>
            <div className="as-hero">
              <div className="as-line">
                <h2>{h.scene || 'کنترل سریع'}</h2>
                <small>
                  {owner ? 'نجات در این صفحه و اتاق کنترل · Alt + Shift + P' : 'فقط پیام‌های تیم'}
                </small>
              </div>
              <Controls {...args} />
            </div>
            {owner && d.cards.some((x) => x.kind === 'proposal') && (
              <button onClick={() => select('plan')}>پیشنهاد تازه از چت · بررسی قول‌ها</button>
            )}
            {owner && r.session?.canJoin && (
              <Row title="پخش قبلی کمتر از ۱۵ دقیقه پیش تمام شد" detail="هر دو بخش در یک گزارش دیده می‌شوند.">
                <button onClick={() => send({ op: 'join', id: r.session.id })}>ادامهٔ همان پخش</button>
              </Row>
            )}
            <div className="as-grid">
              {inbox}
              <div className="as-stack">
                <Panel title="بررسی قبل از پخش" side={<Activity size={20} />}>
                  {Object.entries(h.checks).map(([label, v]) => (
                    <Row
                      key={label}
                      title={
                        <>
                          <i className={'as-check ' + (v === null ? '' : v ? 'good' : 'bad')} />
                          {label}
                        </>
                      }
                    >
                      <small>{v === null ? 'نامشخص' : v ? 'برقرار' : 'بررسی کن'}</small>
                    </Row>
                  ))}
                  {h.delay != null && <p>تأخیر دریافت چت · {fa(h.delay)} میلی‌ثانیه</p>}
                  {owner && (
                    <div className="as-tools">
                      <button onClick={() => setPage('connections')}>اتصال‌ها</button>
                      <button onClick={() => setPage('obs')}>کنترل OBS</button>
                      <button onClick={() => select('settings')}>تنظیم نگهبان</button>
                    </div>
                  )}
                </Panel>
                {owner && (
                  <Panel title="لحظه‌ها">
                    <p>اگر بافر بازپخش فعال نباشد فقط زمان را ثبت می‌کنیم.</p>
                    <button onClick={() => send({ op: 'replay' })}>علامت‌گذاری و ذخیرهٔ بازپخش</button>
                    <button onClick={() => select('recap')}>مشاهدهٔ تایم‌کدها</button>
                  </Panel>
                )}
              </div>
            </div>
          </>
        )}
        {tab === 'plan' && <Planner key="plan" {...args} />}
        {tab === 'network' && <Planner key="network" network {...args} />}
        {tab === 'vote' && <Vote {...args} />}
        {tab === 'settings' && <Preferences {...args} />}
        {tab === 'recap' && (
          <div className="as-grid">
            <div className="as-stack">
              <Panel title="مربی پخش">
                {r.summary && (
                  <p>
                    {fa(r.summary.messages)} پیام · {fa(r.summary.people)} نفر ·{' '}
                    {fa(Math.round(r.summary.duration / 60000))} دقیقه پخش ·{' '}
                    {fa(Math.round(r.session.gap / 1000))} ثانیه وقفه
                  </p>
                )}
                {r.coach.map((t) => (
                  <Row key={t} title={t} />
                ))}
              </Panel>
              <Panel title="لحظه‌های پیشنهادی">
                {d.state.clipFailed && <p>آخرین خطای بازپخش · {date(d.state.clipFailed)}</p>}
                {!r.moments.length && (
                  <p>
                    فعلاً لحظه‌ای در این بازه ثبت نشده. با <bdi>!کلیپ</bdi> زمان ثبت کن.
                  </p>
                )}
                {r.moments.map((x, i) => (
                  <Row key={i} title={x.label || 'درخواست کلیپ'} detail={date(x.at)}>
                    <bdi>{clock(x.offset)}</bdi>
                  </Row>
                ))}
                {!!r.moments.length && (
                  <button
                    onClick={() =>
                      download(
                        new Blob([
                          r.moments.map((x) => clock(x.offset) + ' ' + (x.label || 'کلیپ')).join('\n'),
                        ]),
                        'Moments.txt',
                      )
                    }
                  >
                    دریافت تایم‌کدها
                  </button>
                )}
              </Panel>
            </div>
            <Story />
          </div>
        )}
      </fieldset>
      {uid && (
        <Modal close={() => view(undefined)}>
          <Viewer uid={uid} close={() => view(undefined)} />
        </Modal>
      )}
      {mini && (
        <Modal close={() => compact(false)}>
          <Controls {...args} />
          {error && <p role="alert">{error}</p>}
          {inbox}
        </Modal>
      )}
    </div>
  );
}
