import React, { useEffect, useState } from 'react';
import { requestApi } from '../../api/client';
import { Panel, Row, date, fa, download, clock } from './shared';
const names = {
  promise: 'قول و یادآوری',
  cue: 'بخش برنامه',
  note: 'پیام تیم',
  proposal: 'پیشنهاد چت',
  profile: 'پروفایل بازی',
  calendar: 'پخش عمومی',
  collab: 'درخواست همکاری',
  sponsor: 'اسپانسر',
  vote: 'انتخاب چت',
};
const actions = {
  reminder: 'یادآوری',
  scene: 'رفتن به صحنه',
  title: 'تغییر عنوان پخش',
  flow: 'اجرای فلوی دستی',
  raffle: 'شروع قرعه‌کشی',
  queue: 'باز کردن صف بازی',
};
export function Calendar({ d, send }: any) {
  const [board, update] = useState<any>(),
    [error, fail] = useState(''),
    [search, filter] = useState('');
  useEffect(() => {
    if (!d)
      requestApi<any>('/api/calendar').then((r) =>
        r.ok ? update(r.data) : fail(r.error || 'برنامه دریافت نشد.'),
      );
  }, []);
  const data = d?.board || board;
  if (!data?.profiles || !data?.items) return <p>{error || 'در حال دریافت تقویم…'}</p>;
  const matches = (x) => Object.values(x).join(' ').toLowerCase().includes(search.trim().toLowerCase());
  return (
    <div dir="rtl" className="assistant">
      <Panel title="تقویم پخش‌های فارسی">
        <p>زمان‌ها به وقت تهران هستند. برنامه‌ها را خود استریمرها منتشر می‌کنند.</p>
        <input
          placeholder="جستجوی بازی، زبان یا کانال"
          value={search}
          onChange={(e) => filter(e.target.value)}
        />
        {!data.items.filter(matches).length && <p>برنامه‌ای پیدا نشد.</p>}
        {data.items.filter(matches).map((x) => {
          const on = d?.reminders?.includes(x.id);
          return (
            <Row key={x.id} title={x.title} detail={date(x.due) + ' · ' + names[x.kind]}>
              <a
                className="as-link"
                target="_blank"
                rel="noreferrer"
                href={'https://kick.com/' + encodeURIComponent(x.slug)}
              >
                <bdi>{x.slug}</bdi>
              </a>
              {send && (
                <button onClick={() => send({ op: 'remind', id: x.id, on: !on })}>
                  {on ? 'لغو یادآوری' : 'یادآوری تلگرام'}
                </button>
              )}
            </Row>
          );
        })}
      </Panel>
      <Panel title="پیدا کردن هم‌تیمی">
        {!data.profiles.filter(matches).length && <p>در حال حاضر کسی آمادگی خود را ثبت نکرده است.</p>}
        {data.profiles.filter(matches).map((x) => (
          <Row
            key={x.slug}
            title={<bdi>{x.slug}</bdi>}
            detail={[x.availability, x.mood, x.language].filter(Boolean).join(' · ')}
          >
            <a
              className="as-link"
              rel="noreferrer"
              target="_blank"
              href={'https://kick.com/' + encodeURIComponent(x.slug)}
            >
              دیدن کانال
            </a>
          </Row>
        ))}
      </Panel>
    </div>
  );
}
function Form({ kinds, d, send }: any) {
  const [kind, pick] = useState(kinds[0]),
    [action, select] = useState('reminder'),
    [time, setTime] = useState('');
  const pub = ['collab', 'calendar'].includes(kind);
  const due = time ? Date.parse(time + ':00+03:30') : null;
  return (
    <Panel title={pub ? 'انتشار در تقویم عمومی' : 'افزودن به برنامه'}>
      <form
        className="as-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const fields = Object.fromEntries(new FormData(form)) as any;
          const ok = await send({
            ...fields,
            kind,
            op: 'add',
            action,
            due,
            flow: Number(fields.flow) || 0,
            auto: !!fields.auto,
            gameId: Number(fields.gameId) || 0,
            confirm: !!fields.confirm,
          });
          if (ok) {
            form.reset();
            setTime('');
            select('reminder');
          }
        }}
      >
        <select aria-label="نوع برنامه" value={kind} onChange={(e) => pick(e.target.value)}>
          {kinds.map((k) => (
            <option key={k} value={k}>
              {names[k]}
            </option>
          ))}
        </select>
        <input
          name="title"
          placeholder={pub ? 'نام بازی، ساعت و توضیح برنامه' : 'عنوان یا یادداشت'}
          required
          maxLength={140}
        />
        {kind !== 'profile' && (
          <label>
            زمان به وقت تهران {pub ? '' : '· اختیاری'}
            <input
              type="datetime-local"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              required={pub}
              dir="ltr"
            />
            {due && <small>{date(due)}</small>}
          </label>
        )}
        {kind === 'cue' && (
          <>
            <select aria-label="اقدام" value={action} onChange={(e) => select(e.target.value)}>
              {Object.entries(actions).map(([v, label]) => (
                <option value={v} key={v}>
                  {label}
                </option>
              ))}
            </select>
            {['title', 'scene', 'raffle'].includes(action) && (
              <input
                name="value"
                required
                placeholder={
                  action === 'scene' ? 'نام دقیق صحنه' : action === 'title' ? 'عنوان جدید' : 'کلمهٔ شرکت'
                }
              />
            )}
            {action === 'flow' && (
              <select required name="flow" aria-label="فلوی دستی">
                <option value="">انتخاب فلو</option>
                {d.manual.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            )}
            {action !== 'reminder' && time && (
              <label className="as-toggle">
                <input type="checkbox" name="auto" />
                اجرای خودکار در این ساعت حتی اگر پنل بسته باشد
              </label>
            )}
          </>
        )}
        {kind === 'profile' && (
          <>
            <input name="scene" placeholder="نام صحنهٔ OBS" />
            <input name="streamTitle" placeholder="عنوان پخش" />
            <input type="number" min="1" name="gameId" placeholder="شناسهٔ دسته‌بندی بازی" />
            <input name="category" placeholder="نام دسته‌بندی" />
          </>
        )}
        {kind === 'sponsor' && (
          <>
            <input name="logo" type="url" placeholder="پیوند امن لوگو" />
            <input name="link" type="url" placeholder="پیوند اسپانسر" />
          </>
        )}
        {pub && (
          <label className="as-toggle">
            <input required type="checkbox" name="confirm" />
            نام کانال و این برنامه در دسترس عموم باشد
          </label>
        )}
        <button className="as-primary">{pub ? 'انتشار برنامه' : 'افزودن'}</button>
      </form>
    </Panel>
  );
}
export function Planner({ d, send, network = false }: any) {
  const kinds = network ? ['calendar', 'collab'] : ['promise', 'cue', 'profile', 'sponsor'];
  const cards = d.cards.filter((r) => [...kinds, ...(!network ? ['proposal'] : [])].includes(r.kind));
  const [minutes, set] = useState(15);
  return (
    <div className="as-grid">
      <div className="as-stack">
        <Panel title={network ? 'برنامه‌های منتشرشده' : 'حافظه و کارگردان پخش'}>
          {!network && (
            <p>
              قول‌ها تا زمان انجام باقی می‌مانند. با روشن کردن پیشنهادهای چت در تنظیمات، بیننده با{' '}
              <bdi>!قول</bdi> پیشنهاد می‌دهد.
            </p>
          )}
          {cards.some((x) => x.kind === 'cue' && x.due) && (
            <div className="as-tools">
              <input
                type="number"
                aria-label="دقیقه"
                value={minutes}
                onChange={(e) => set(+e.target.value)}
              />
              <button
                onClick={() =>
                  confirm('زمان تمام بخش‌های اجرا نشده تغییر کند؟') && send({ op: 'move', minutes })
                }
              >
                جابه‌جایی به دقیقه
              </button>
            </div>
          )}
          {!cards.length && <p>هنوز چیزی برای پیگیری نداری.</p>}
          {cards.map((x) => (
            <Row
              key={x.id}
              title={x.title}
              detail={[
                names[x.kind],
                date(x.due || x.extra.at),
                actions[x.extra.action],
                x.extra.value,
                x.extra.auto ? 'خودکار' : '',
                x.status === 'failed' ? 'اجرای ناموفق' : '',
                x.status === 'running' ? 'در حال اجرا' : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            >
              {x.kind === 'proposal' && (
                <button onClick={() => send({ op: 'approve', id: x.id })}>تأیید قول</button>
              )}
              {['profile', 'cue'].includes(x.kind) && x.extra.action !== 'reminder' && (
                <button
                  disabled={x.status === 'running'}
                  onClick={() => confirm('این بخش حالا اجرا شود؟') && send({ op: 'run', id: x.id })}
                >
                  اجرا
                </button>
              )}
              {x.kind === 'sponsor' && (
                <button onClick={() => send({ op: 'sponsor', id: x.id })}>
                  {x.status === 'active' ? 'پایان نمایش' : 'شروع نمایش'}
                </button>
              )}
              {x.status === 'active' ? (
                <a className="as-link" href="/assistant-sponsor.html" target="_blank" rel="noreferrer">
                  نمایش در پنجره
                </a>
              ) : (
                <button disabled={x.status === 'running'} onClick={() => send({ op: 'finish', id: x.id })}>
                  {network ? 'لغو انتشار' : x.kind === 'promise' ? 'انجام شد' : 'بستن'}
                </button>
              )}
            </Row>
          ))}
        </Panel>
        {network ? (
          <Calendar {...{ d, send }} />
        ) : (
          <Panel title="آخرین فعالیت‌ها">
            {!d.history.length && <p>موارد بسته‌شده اینجا دیده می‌شوند.</p>}
            {d.history.map((x) => (
              <Row
                title={x.title}
                key={x.id}
                detail={[names[x.kind], x.extra.winner, date(x.extra.ran || x.created)]
                  .filter(Boolean)
                  .join(' · ')}
              >
                {['note', 'promise'].includes(x.kind) && (
                  <button onClick={() => send({ op: 'reopen', id: x.id })}>بازگردانی</button>
                )}
                {x.kind === 'sponsor' && x.extra.end && (
                  <>
                    <bdi>{clock(Math.round((x.extra.end - x.extra.start) / 1000))}</bdi>
                    <button
                      onClick={() =>
                        download(
                          new Blob(
                            [
                              'گزارش نمایش ثبت‌شده\n' +
                                x.title +
                                '\n' +
                                date(x.extra.start) +
                                ' — ' +
                                date(x.extra.end) +
                                '\nمدت ثبت‌شده به ثانیه ' +
                                Math.round((x.extra.end - x.extra.start) / 1000) +
                                '\nپیام‌ها ' +
                                x.extra.stats.messages +
                                '\nمشارکت‌کنندگان ' +
                                x.extra.stats.people +
                                '\nاین گزارش تأیید مشاهدهٔ تبلیغ توسط مخاطب نیست.',
                            ],
                            { type: 'text/plain;charset=utf-8' },
                          ),
                          'Sponsor.txt',
                        )
                      }
                    >
                      گزارش اسپانسر
                    </button>
                  </>
                )}
              </Row>
            ))}
          </Panel>
        )}
      </div>
      <div className="as-stack">
        <Form {...{ kinds, d, send }} />
        {network ? (
          <Panel title="دعوت از استریمرها">
            <p>
              در تنظیمات، وضعیت همکاری و سبک پخش را انتخاب کن. با ثبت برنامه، نام کانال و توضیحاتت برای همه
              نمایش داده می‌شود.
            </p>
            <a className="as-link" href="/#/public?tab=calendar" target="_blank" rel="noreferrer">
              باز کردن تقویم عمومی
            </a>
          </Panel>
        ) : (
          <Panel title="نمایش اسپانسر">
            <p>
              پنجرهٔ نمایش را با Window Capture وارد OBS کن. زمان‌سنج، بازهٔ بین شروع و پایان دستی را ثبت
              می‌کند. گزارش را از آخرین فعالیت‌ها بگیر.
            </p>
          </Panel>
        )}
      </div>
    </div>
  );
}
export function Vote({ d, send }: any) {
  const active = d.cards.find((r) => r.kind === 'vote'),
    [n, count] = useState(2);
  return (
    <Panel title="انتخاب با چت">
      <p>
        هر گزینه می‌تواند یک فلوی دستیِ صحنه، فیلتر، کلیپ یا افکت داشته باشد. با پایان زمان، فقط برندهٔ قطعی
        اجرا می‌شود. در تساوی هیچ اقدامی انجام نمی‌شود.
      </p>
      {active ? (
        <>
          <Row title={active.title} detail={'پایان · ' + date(active.due)}>
            <button onClick={() => send({ op: 'stop', id: active.id })}>توقف بدون اجرا</button>
          </Row>
          {active.poll?.options.map((x) => (
            <Row key={x.index} title={x.label} detail={fa(x.votes) + ' رأی'} />
          ))}
        </>
      ) : (
        <form
          className="as-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const options = Array.from({ length: n }, (_, i) => ({
              label: f.get('o' + i),
              flow: Number(f.get('f' + i)),
            }));
            if (confirm('رأی‌گیری شروع شود و فلوی برنده در پایان اجرا شود؟'))
              await send({ op: 'vote', title: f.get('title'), seconds: +f.get('seconds'), options });
          }}
        >
          <input name="title" placeholder="چت برای دور بعد چه تصمیمی بگیره؟" required />
          {Array.from({ length: n }, (_, i) => (
            <div className="as-tools" key={i}>
              <input name={'o' + i} placeholder={'گزینهٔ ' + fa(i + 1)} required />
              <select name={'f' + i} aria-label="عملیات برنده">
                <option value="">فقط نمایش نتیجه</option>
                {d.manual.map((f) => (
                  <option value={f.id} key={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          ))}
          <div className="as-tools">
            <button type="button" disabled={n === 6} onClick={() => count(n + 1)}>
              افزودن گزینه
            </button>
            {n > 2 && (
              <button type="button" onClick={() => count(n - 1)}>
                کاهش
              </button>
            )}
            <label>
              زمان به ثانیه
              <input required type="number" name="seconds" min="20" max="900" defaultValue="90" />
            </label>
          </div>
          <button>شروع رأی‌گیری</button>
        </form>
      )}
      {d.history
        .filter((x) => x.kind === 'vote')
        .slice(0, 3)
        .map((x) => (
          <Row key={x.id} title={x.title} detail={x.extra.winner + ' · ' + fa(x.extra.votes) + ' رأی'} />
        ))}
    </Panel>
  );
}
