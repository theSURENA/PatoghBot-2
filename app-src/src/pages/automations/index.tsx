import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  FolderOpen,
  LayoutGrid,
  Plus,
  RefreshCw,
  ScrollText,
  Search,
  Upload,
} from 'lucide-react';
import { usePatogh } from '../../context/PatoghContext';
import { FlowEditor, Flow, action, events, fa, steps } from './FlowEditor';
import { FlowList, Guide, ListAction, Notices, Recipes } from './FlowLibrary';
import { RunHistory, TestPanel } from './FlowRun';
import { Library, Recipe, api, config, download, getLibrary, needsHook, root, verify } from './catalog';
import {Builder} from '../assistant/Builder';
import { ManualFlows } from './ManualFlows';
import { SegmentedTabs } from '../../components/ui/GlassPrimitives';
import './flows.css';

type Screen = 'items' | 'recipes' | 'guide' | 'editor' | 'history';
function fresh(): Flow {
  return { name: '', enabled: false, trigger: { type: 'manual' }, actions: [action('chat')] };
}
function normalize(text: string) {
  return text.toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\s‌]/g, '');
}
function matches(flow: Flow, q: string) {
  return normalize(
    [flow.name, events[flow.trigger.type], flow.trigger.text, ...flow.actions.map((a) => steps[a.type])].join(
      ' ',
    ),
  ).includes(normalize(q));
}
function Secret({ value, close }: { value: string; close: () => void }) {
  const [note, set] = useState('');
  return (
    <div className="fl-pane">
      <div className="pb-card-head">
        <h3>کلید محرمانه</h3>
      </div>
      <p>این کلید فقط یک‌بار نمایش داده می‌شود. آن را در جایی امن نگه دارید.</p>
      <input
        aria-label="کلید محرمانه"
        dir="ltr"
        type="password"
        readOnly
        value={value}
        onFocus={(e) => e.target.select()}
      />
      <div className="fl-row">
        <button
          className="fl-save"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              set('کلید کپی شد.');
            } catch {
              set('کپی خودکار ممکن نشد. کلید را در کادر انتخاب و کپی کنید.');
            }
          }}
        >
          کپی کلید
        </button>
        <button className="fl-plain" onClick={close}>بستن و بازگشت</button>
      </div>
      <small role="status">{note}</small>
    </div>
  );
}
function Workspace() {
  const [lib, store] = useState<Library>();
  const [screen, go] = useState<Screen>('items');
  const [query, search] = useState('');
  const [draft, change] = useState<Flow>();
  const [dirty, mark] = useState(false);
  const [testing, test] = useState(false);
  const [history, log] = useState<Flow>();
  const [secret, reveal] = useState('');
  const [error, fail] = useState(''),
    [notice, notify] = useState('');
  const [busy, wait] = useState(false);
  const seq = useRef(0),
    lock = useRef(false),
    top = useRef<HTMLDivElement>(null);
  const entry = useRef<Screen>('items');
  const file = useRef<HTMLInputElement>(null);
  const [requestKey, renew] = useState('');
  function scroll() {
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start' }));
  }
  function navigate(next: Screen) {
    go(next);
    test(false);
    search('');
    notify('');
    fail('');
    reveal('');
    scroll();
  }
  function edit(f: Flow) {
    entry.current = screen;
    change({ ...f });
    mark(!f.id);
    renew(crypto.randomUUID());
    navigate('editor');
  }
  function back() {
    if (dirty && !confirm('تغییرات ثبت‌نشده کنار گذاشته شود؟')) return;
    change(undefined);
    mark(false);
    navigate(entry.current);
  }
  async function load() {
    const id = ++seq.current;
    const data = await getLibrary();
    if (!Array.isArray(data.items) || !Array.isArray(data.recipes)) throw Error('فهرست فلوها در دسترس نیست.');
    if (seq.current === id) store(data);
    return data;
  }
  async function run(task: () => Promise<unknown>) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail('');
    notify('');
    try {
      await task();
    } catch (e) {
      fail(e.message || 'درخواست انجام نشد.');
      scroll();
    } finally {
      wait(false);
      lock.current = false;
    }
  }
  useEffect(() => {
    void run(async () => {
      const initial = await load();
      if (!initial.items.length) go('recipes');
    });
    return () => {
      seq.current++;
    };
  }, []);
  useEffect(() => {
    if (!lib || !['items', 'recipes'].includes(screen)) return;
    const id = setInterval(() => {
      if (!document.hidden && !lock.current)
        void load().catch(() => fail('تازه‌سازی خودکار انجام نشد. دوباره تلاش کنید.'));
    }, 30000);
    return () => clearInterval(id);
  }, [screen, !!lib]);
  useEffect(() => {
    if (!dirty) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [dirty]);
  async function readAfter(id: number, expected?: Flow) {
    const data = await load();
    const saved = data.items.find((x) => x.id === id);
    if (!saved) throw Error('ثبت فلو در بازخوانی سرور تأیید نشد.');
    if (expected) verify(saved, expected);
    return saved;
  }
  async function save(f: Flow, key?: string) {
    if (!f.name.trim()) throw Error('نام فلو را وارد کنید.');
    const { id } = await api<{ id: number }>(root, {
      ...config(f),
      requestKey: key,
      fromRecipe: f.id ? undefined : f.recipe,
    });
    // An acknowledged creation remains an edit if its read-back fails.
    if (key && !f.id) change({ ...f, id });
    return readAfter(id, f);
  }
  function saved(f: Flow) {
    change(undefined);
    mark(false);
    navigate('items');
    notify('«' + f.name + '» از سرور بازخوانی شد و ' + (f.enabled ? 'فعال است.' : 'متوقف است.'));
  }
  function install(r: Recipe) {
    void run(async () => {
      const { id } = await api<{ id: number }>(root + '/recipes/' + r.key, {});
      const current = await readAfter(id);
      if (current.recipe !== r.key) throw Error('اتصال قالب به فلو تأیید نشد.');
      saved(current);
    });
  }
  function report(f: Flow) {
    log(f);
    navigate('history');
  }
  function act(cmd: ListAction, f: Flow) {
    const url = root + '/' + f.id;
    if (cmd === 'log') return report(f);
    if (cmd === 'copy')
      return edit({ ...config(f), id: undefined, name: ('کپی ' + f.name).slice(0, 80), enabled: false });
    if (cmd === 'delete' && !confirm('فلوی «' + f.name + '» به همراه وضعیت و گزارش آن حذف شود؟')) return;
    void run(async () => {
      switch (cmd) {
        case 'toggle':
          return saved(await save({ ...f, enabled: !f.enabled }));
        case 'delete':
          await api(url, undefined, 'DELETE');
          if ((await load()).items.some((i) => i.id === f.id)) throw Error('حذف فلو در سرور تأیید نشد.');
          notify('حذف «' + f.name + '» در فهرست سرور تأیید شد.');
          scroll();
          break;
        case 'manual': {
          const result = await api<{ run: number }>('/api/automations/buttons', {
            id: f.id,
            key: crypto.randomUUID(),
          });
          if (!result.run) throw Error('درخواست تکراری است. گزارش اجرا را بررسی کنید.');
          report(f);
          break;
        }
        case 'export':
          download(await api(url + '/export'));
          notify('نسخهٔ اشتراک بدون کلید، نشانی‌های شخصی و متن‌های اختصاصی آماده شد.');
          scroll();
          break;
      }
    });
  }
  function importFile(upload?: File) {
    if (!upload) return;
    void run(async () => {
      if (upload.size > 32000) throw Error('حجم فایل بیش از ۳۲ کیلوبایت است.');
      let data;
      try {
        data = JSON.parse(await upload.text());
      } catch {
        throw Error('فایل JSON خوانده نشد.');
      }
      const result = await api<{ draft: Flow }>(root + '/import', data);
      edit(result.draft);
      notify('قالب به‌صورت پیش‌نویس خاموش باز شد. متن‌ها و مقصدهای شخصی را دوباره وارد کنید.');
    });
  }
  function rotate(path: string) {
    if (!confirm('کلید قبلی از اعتبار می‌افتد. کلید تازه بسازم؟')) return;
    void run(async () => {
      const { key } = await api<{ key: string }>(root + path, {});
      reveal(key);
      scroll();
      if (draft) change({ ...draft, hasKey: true });
      await load();
    });
  }
  function reset() {
    if (!confirm('شمارنده، محدودیت‌ها و فهرست این فلو پاک و سوییچ روشن شود؟')) return;
    void run(async () => {
      await api(root + '/' + draft.id + '/reset', {});
      const after = await readAfter(draft.id);
      if (after.count || after.size || !after.on) throw Error('بازنشانی کامل وضعیت تأیید نشد.');
      change(after);
      notify('شمارنده و فهرست خالی‌اند و سوییچ روشن است.');
      scroll();
    });
  }
  const tabs = screen === 'items' || screen === 'recipes';
  const filtered = lib?.items.filter((x) => matches(x, query)) || [];
  const recipes =
    lib?.recipes.filter(
      (r) => matches(r.flow, query) || normalize(r.description).includes(normalize(query)),
    ) || [];
  return (
    <div className="fl" ref={top} dir="rtl">
      {error && (
        <div className="fl-alert" role="alert">
          {error} <button onClick={() => run(load)}>تازه‌سازی</button>
        </div>
      )}
      {notice && (
        <p role="status" className="fl-note">
          {notice}
        </p>
      )}
      {!lib && !error && <div className="fl-pane"><p>در حال دریافت فلوها…</p></div>}
      {secret && <Secret value={secret} close={() => reveal('')} />}
      {lib && !secret && (
        <fieldset className="fl-content" disabled={busy} aria-busy={busy}>
          {tabs && (
            <>
              <div className="pb-toolbar">
                <p className="pb-intro">
                  رویداد انتخاب کن، شرط بگذار و مرحله‌ها را بچین؛ فلوها خودکار روی کانال اجرا می‌شوند.
                </p>
                <div className="fl-row">
                <button className="fl-plain" onClick={() => navigate('guide')}>
                  <BookOpen />
                  راهنما
                </button>
                <button onClick={() => file.current?.click()}>
                  <Upload />
                  ورود JSON
                </button>
                <input
                  hidden
                  ref={file}
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => {
                    importFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button className="fl-save" onClick={() => edit(fresh())}>
                  <Plus />
                  فلوی تازه
                </button>
                </div>
              </div>
              <div className="fl-row fl-tabs">
                <SegmentedTabs
                  layoutId="automation-main-tabs"
                  ariaLabel="بخش‌های اتوماسیون"
                  value={screen === 'recipes' ? 'recipes' : 'items'}
                  onChange={(v) => navigate(v)}
                  items={[
                    { id: 'items', label: 'فلوهای من', icon: FolderOpen, count: lib.items.length },
                    { id: 'recipes', label: 'قالب‌های آماده', icon: LayoutGrid, count: lib.recipes.length },
                  ]}
                />
                <label className="fl-search">
                  <Search />
                  <input
                    type="search"
                    aria-label="جستجو"
                    placeholder="جستجوی نام یا رویداد"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
                <button className="pb-icon-btn" aria-label="تازه‌سازی" title="تازه‌سازی" onClick={() => run(load)}>
                  <RefreshCw size={17} />
                </button>
              </div>
              <Builder items={lib.items} edit={edit} notify={notify}/>
              {screen === 'items' ? (
                filtered.length ? (
                  <FlowList lib={lib} items={filtered} act={act} edit={edit} />
                ) : lib.items.length ? (
                  <div className="fl-pane"><p>فلویی با این عبارت پیدا نشد.</p></div>
                ) : (
                  <div className="fl-pane">
                    <h3>اولین فلو را بسازید</h3>
                    <p>یک قالب انتخاب کنید یا با یک رویداد و یک پیام شروع کنید.</p>
                    <button className="fl-save" onClick={() => navigate('recipes')}>دیدن قالب‌ها</button>
                  </div>
                )
              ) : (
                <>
                  <p className="pb-intro">
                    هر قالب را با یک کلیک روشن کنید یا ابتدا تنظیماتش را تغییر دهید. اگر برای همان رویداد پاسخ
                    دیگری دارید، آن را هم بررسی کنید.
                  </p>
                  {recipes.length ? (
                    <Recipes items={recipes} lib={lib} install={install} edit={edit} />
                  ) : (
                    <div className="fl-pane"><p>قالبی با این عبارت پیدا نشد.</p></div>
                  )}
                </>
              )}
            </>
          )}
          {screen === 'guide' && (
            <Guide lib={lib} back={() => navigate('items')} obsKey={() => rotate('/obs-key')} />
          )}
          {screen === 'history' && (
            <RunHistory
              flow={history}
              back={() => {
                navigate(draft ? 'editor' : 'items');
                void run(load);
              }}
            />
          )}
          {screen === 'editor' && draft && (
            <>
              {' '}
              {testing && (
                <TestPanel
                  flow={draft}
                  real={draft.id && !dirty ? () => report(draft) : undefined}
                  close={() => {
                    test(false);
                    scroll();
                  }}
                />
              )}
              <div className="fl-content" hidden={testing}>
                <div className="fl-row fl-header">
                  <strong>{draft.name || 'فلوی تازه'}</strong>
                  <button className="fl-plain" onClick={back}>
                    <ArrowRight />
                    بازگشت
                  </button>
                  <button
                    className="fl-save"
                    onClick={() => run(async () => saved(await save(draft, requestKey)))}
                  >
                    ذخیرهٔ فلو
                  </button>
                </div>
                <div className="fl-row fl-name">
                  <label>
                    نام فلو
                    <input
                      value={draft.name}
                      maxLength={80}
                      placeholder="مثلاً خوشامد به بیننده"
                      onChange={(e) => {
                        change({ ...draft, name: e.target.value });
                        mark(true);
                      }}
                    />
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={draft.enabled}
                      onChange={(e) => {
                        change({ ...draft, enabled: e.target.checked });
                        mark(true);
                      }}
                    />
                    فعال پس از ذخیره
                  </label>
                  <button
                    onClick={() => {
                      test(true);
                      scroll();
                    }}
                  >
                    پیش‌نمایش امن
                  </button>
                  {draft.id && (
                    <button onClick={() => report(draft)}>
                      <ScrollText />
                      گزارش اجرا
                    </button>
                  )}
                </div>
                <Notices flow={draft} lib={lib} />
                <FlowEditor
                  value={draft}
                  set={(v) => {
                    change(v);
                    mark(true);
                  }}
                  flows={lib.items}
                />
                {draft.id && (
                  <div className="fl-row">
                    <small>
                      شمارنده {fa(draft.count || 0)}　·　فهرست {fa(draft.size || 0)} نفر
                    </small>
                    <button disabled={dirty} onClick={reset}>
                      بازنشانی وضعیت
                    </button>
                  </div>
                )}
                {needsHook(draft) && (
                  <div className="fl-pane">
                    <h3>وب‌هوک ورودی</h3>
                    {!draft.id || dirty ? (
                      <p>برای دریافت کلید، فلو را ذخیره و دوباره باز کنید.</p>
                    ) : (
                      <>
                        <p>
                          درخواست POST را با شناسهٔ یکتای رشته‌ای <bdi>id</bdi> در بدنهٔ JSON و سربرگ{' '}
                          <bdi>Authorization: Bearer</bdi> همراه کلید بفرستید.
                        </p>
                        <code dir="ltr">
                          {location.origin}/webhooks/flows/{draft.id}
                        </code>
                        {draft.trigger.type === 'raid' && (
                          <p>
                            تعداد بیننده را در <bdi>viewers</bdi> بفرستید.
                          </p>
                        )}
                        {draft.trigger.type === 'donation' && (
                          <p>
                            برای حمایت ارزی، <bdi>amount</bdi> و <bdi>currency</bdi> را با یکی از مقادیر{' '}
                            <bdi>usd، eur، usdt</bdi> بفرستید. معادل تومان تقریبی است.
                          </p>
                        )}
                        <button className="fl-plain" onClick={() => rotate('/' + draft.id + '/key')}>
                          {draft.hasKey ? 'تعویض کلید' : 'ساخت کلید'}
                        </button>
                      </>
                    )}
                  </div>
                )}
                <button className="fl-plain" onClick={scroll}>
                  ↑ بازگشت به بالای ویرایشگر
                </button>
              </div>
            </>
          )}
        </fieldset>
      )}
    </div>
  );
}
export default function Automations() {
  const { session } = usePatogh();
  if (!session.isDemo && session.role === 'moderator')
    return (
      <>
        <p className="pb-intro mb-4">ویرایش فلوها و کلیدها در اختیار صاحب کانال است.</p>
        <ManualFlows dashboard />
      </>
    );
  return <>
    {session.isDemo && <p className="pb-intro mb-4">تغییرات آزمایشی هستند و رویدادی برای کانال ارسال نمی‌شود.</p>}
    <Workspace key={session.isDemo?'demo':session.channel} />
  </>;
}
