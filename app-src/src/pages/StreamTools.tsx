import {RaidDialog} from './RaidDialog';
import {
  ArrowUpLeft,
  LayoutGrid,
  Radio,
  Search,
  RefreshCw,
  Eye,
  Layers,
  X,
  Gamepad2,
  Headphones,
  MessagesSquare,
  Palette,
  Globe,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { requestApi } from '../api/client';
import { usePatogh } from '../context/PatoghContext';
import { GlassButton, GlassCard, StatusBadge } from '../components/ui/GlassPrimitives';
import { SurfaceState } from '../components/ui/SurfaceState';

type Destination = {
  reasons?:string[];
  mood?:string;
  language?:string;
  slug: string;
  category: string | null;
  title: string | null;
  thumbnail: string | null;
  avatar: string | null;
  viewers: number;
  pro: boolean;
};
type Board = { owner?: string | null; items: Destination[]; stale: boolean; checked_at: number | null };
const fa = (n: number) => n.toLocaleString('fa-IR');
const date = (n: number) => new Date(n).toLocaleString('fa-IR', { timeZone: 'Asia/Tehran' });

function useBoard() {
  const { session } = usePatogh();
  const [data, set] = useState<Board>();
  const [error, fail] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const seq = React.useRef(0);
  const read = React.useCallback(async () => {
    if (session.isDemo) {
      const examples: [string, string, string, number][] = [
        ['demo_streamer_1', 'گفت‌وگو', 'گپ شبانه با بچه‌های چت', 96],
        ['demo_streamer_2', 'بازی', 'مسابقهٔ تیمی با بیننده‌ها', 84],
        ['demo_streamer_3', 'موسیقی', 'ساخت یک قطعه از صفر', 68],
        ['demo_streamer_4', 'هنر', 'طراحی دیجیتال با موضوع پیشنهادی چت', 51],
        ['demo_streamer_5', 'بازی', 'چالش آخرین دور', 39],
        ['demo_streamer_6', 'گردش', 'قدم‌زدن در شهر', 17],
      ];
      set({
        stale: false,
        checked_at: null,
        items: examples.map(([slug, category, title, viewers]) => ({
          slug,
          title,
          category,
          viewers,
          pro: false,
          avatar: null,
          thumbnail: null,
        })),
      });
      return;
    }
    setRefreshing(true);
    const count = ++seq.current;
    const res = await requestApi<Board>('/api/raids', { cache: 'no-store' });
    if (count !== seq.current) return;
    setRefreshing(false);
    if (res.ok && res.data) {
      set(res.data);
      fail('');
    } else fail(res.error || 'دریافت اطلاعات انجام نشد.');
  }, [session.isDemo]);
  useEffect(() => {
    void read();
    if (session.isDemo) return;
    const timer = setInterval(() => {
      if (!document.hidden) void read();
    }, 15000);
    const onFocus = () => {
      if (!document.hidden) void read();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
      seq.current++;
    };
  }, [read, session.isDemo]);
  const state = error ? (
    <SurfaceState kind="error" title={error} onAction={read} />
  ) : !data ? (
    <SurfaceState kind="loading" title="در حال دریافت…" />
  ) : null;
  return { data, state, read, refreshing };
}

function normalize(text: string) {
  return text
    .trim()
    .toLowerCase()
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\s‌]+/g, ' ');
}
const categoryIcons = new Map<string,typeof Radio>([
  ['بازی',Gamepad2],['گفت‌وگو',MessagesSquare],['موسیقی',Headphones],['هنر',Palette],['گردش',Globe],
]);

function RaidPreview({ stream }: { stream: Destination }) {
  const [failed, setFailed] = useState('');
  const Icon = categoryIcons.get(stream.category || '') || Radio;
  const hue = Array.from(stream.slug).reduce((v, c) => (v * 31 + c.charCodeAt(0) * 83) % 360, 0);
  return (
    <div
      style={{ '--hue': hue } as React.CSSProperties}
      className="raid-screen relative aspect-video overflow-hidden bg-[var(--bg-elevated)] rounded-[14px] grid place-items-center"
    >
      {stream.thumbnail && failed !== stream.thumbnail ? (
        <img
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover absolute inset-0"
          alt={'پیش‌نمایش ' + stream.slug}
          src={stream.thumbnail}
          onError={() => setFailed(stream.thumbnail!)}
        />
      ) : (
        <div className="raid-fallback" aria-label="تصویر پخش در دسترس نیست">
          <Icon size={36} />
          <bdi>{stream.category || stream.slug}</bdi>
        </div>
      )}
      <span className="raid-eye">
        <Eye size={14} />
        {fa(stream.viewers)} بیننده
      </span>
      {stream.pro && (
        <StatusBadge tone="accent" className="absolute top-2 left-2">
          Pro
        </StatusBadge>
      )}
    </div>
  );
}

export function Raids() {
  const { session } = usePatogh();
  const { data, state, read, refreshing } = useBoard();
  const [term, findCategory]=useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState<'smart'|'most' | 'least' | 'category'>('most');
  const [destination,setDestination]=useState('');
  const [search, filter] = useState('');
  useEffect(() => {
    if (
      data &&
      !data.stale &&
      category &&
      !data.items.some((d) => normalize(d.category?.trim() || 'بدون دسته') === category)
    )
      setCategory('');
  }, [data, category]);
  if (state || !data) return state;
  const groups = new Map<string, number>();
  const categoryOf = (d: Destination) => d.category?.trim() || 'بدون دسته';
  const names=new Map<string,string>();
  for(const d of data.items){
    const name=categoryOf(d),key=normalize(name);
    if(!names.has(key))names.set(key,name);
    groups.set(key,(groups.get(key)||0)+1);
  }
  const categories = [...groups.keys()].sort(
    (a, b) => groups.get(b)! - groups.get(a)! || a.localeCompare(b, 'fa'),
  );
  const active = groups.has(category) ? category : '';
  const query = normalize(search);
  const visible = data.items
    .filter(
      (d) =>
        (!active || normalize(categoryOf(d)) === active) &&
        normalize([d.slug,d.title,d.category,d.language,d.mood,...(d.reasons||[])].join(' ')).includes(query),
    )
    .slice()
    .sort((a, b) =>
      sort==='smart'? (b.reasons?.length||0)-(a.reasons?.length||0)||a.viewers-b.viewers :sort === 'category'
        ? String(a.category || '').localeCompare(String(b.category || ''), 'fa') ||
          (b.viewers || 0) - (a.viewers || 0)
        : sort === 'least'
          ? (a.viewers || 0) - (b.viewers || 0)
          : (b.viewers || 0) - (a.viewers || 0),
    );
  const current = data.items.find(d => d.slug === destination);
  const canRaid = !data.stale && !session.isDemo && session.role==='streamer' && data.owner===session.channel;
  return (
    <div className="raid-board">
      <div className="raid-head">
        <div>
          <h2>
            <Radio size={20} />
            پخش‌های فارسی زنده
          </h2>
          <p>
            {session.isDemo ? (
              'پیش‌نمایش با کانال‌های ساختگی · رید اجرا نمی‌شود'
            ) : data.stale ? (
              'داده‌ها به‌روز نیستند'
            ) : (
              <>
                به‌روزرسانی هر ۱۵ ثانیه{' '}
                {data.checked_at && (
                  <time title={date(data.checked_at)}>
                    {' '}
                    ·{' '}
                    {new Date(data.checked_at).toLocaleTimeString('fa-IR', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                      timeZone: 'Asia/Tehran',
                    })}
                  </time>
                )}
              </>
            )}
          </p>
        </div>
        <div className="raid-totals">
          <strong>{fa(data.items.length)}</strong> پخش <i />{' '}
          <strong>{fa(data.items.reduce((n, d) => n + d.viewers, 0))}</strong> بینندهٔ زنده
        </div>
        {!session.isDemo && (
          <GlassButton aria-label="به‌روزرسانی فهرست زنده" disabled={refreshing} onClick={read}>
            <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
          </GlassButton>
        )}
      </div>
      {destination && <RaidDialog owner={session.channel} target={destination}
        ready={canRaid && !!current} close={()=>setDestination('')}>
        {current && <RaidPreview stream={current} />}
      </RaidDialog>}
      {data.stale && (
        <SurfaceState
          compact
          kind="error"
          title="تا دریافت اطلاعات تازه، انتخاب مقصد متوقف است."
          onAction={read}
        />
      )}
      <div className="raid-layout">
        <aside className="raid-rail">
          <h3>
            <Layers size={17} />
            دسته‌بندی‌ها
          </h3>
          <label className="category-search"><Search size={16}/>
            <input type="search" value={term} onChange={e=>findCategory(e.target.value)} aria-label="جستجوی دسته‌ها" placeholder="جستجوی دسته‌ها"/>
          </label>
          <div className="overflow-y-auto" role="group" aria-label="فیلتر دسته‌بندی">
            {['',...categories.filter(key=>key.includes(normalize(term))||key===active)].map(key=>{
              const label=names.get(key)||'همهٔ دسته‌ها';
              const Icon=!key?LayoutGrid:categoryIcons.get(label)||Gamepad2;
              return <button key={key} type="button" aria-label={label} title={label} aria-pressed={active===key}
                onClick={()=>{setCategory(key===active?'':key);findCategory('')}}>
                <Icon size={16}/><bdi dir="auto">{label}</bdi>
                <span>{fa(key?groups.get(key)!:data.items.length)}</span>
              </button>
            })}
            {term&&!categories.some(k=>k.includes(normalize(term)))&&<p role="status">دسته‌ای پیدا نشد</p>}
          </div>
        </aside>
        <section className="min-w-0">
          <div className="raid-filters">
            <label className="glass-input">
              <Search size={17} />
              <input
                aria-label="جست‌وجوی پخش"
                value={search}
                onChange={(e) => filter(e.target.value)}
                placeholder="جست‌وجوی کانال، عنوان یا بازی"
              />
              {search && (
                <button aria-label="پاک کردن جست‌وجو" onClick={() => filter('')}>
                  <X size={16} />
                </button>
              )}
            </label>
            <select
              aria-label="مرتب‌سازی فهرست زنده"
              className="glass-input"
              value={sort}
              onChange={(e) => setSort(e.target.value as typeof sort)}
            >
              <option value="smart">امشب کی رو خوشحال کنیم؟</option>
              <option value="most">بیشترین بیننده</option>
              <option value="least">کمترین بیننده</option>
              <option value="category">دسته‌بندی</option>
            </select>
          </div>
          <div className="raid-meta">
            <span role="status">
              {fa(visible.length)} پخش · <bdi>{names.get(active) || 'همهٔ دسته‌ها'}</bdi>
            </span>
            <details>
              <summary>راهنمای رید</summary>
              <p>
                مقصد را انتخاب کن. ۵ ثانیه فرصت لغو داری. بعد از بررسی مقصد، پاتوق فرمان را کپی می‌کند و چت کانالت را باز می‌کند. فرمان را در چت جای‌گذاری کن و رید را تأیید کن.
              </p>
            </details>
          </div>
          {!visible.length && !data.stale && (
            <SurfaceState
              title={query || active ? 'مقصدی پیدا نشد.' : 'پخش زندهٔ فارسی پیدا نشد.'}
              action={query || active ? 'حذف فیلترها' : undefined}
              onAction={
                query || active
                  ? () => {
                      setCategory('');findCategory('');
                      filter('');
                    }
                  : undefined
              }
            />
          )}
          <div className="raid-grid" aria-label="فهرست پخش‌های زنده">
            {visible.map((d) => (
              <GlassCard key={d.slug} padding="p-2" className="raid-tile">
                <RaidPreview stream={d} />
                <div className="raid-id">
                  <span>
                    {d.slug[0]?.toUpperCase()}
                    {d.avatar && (
                      <img
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        src={d.avatar}
                        alt=""
                        onError={(e) => {
                          e.currentTarget.hidden = true;
                        }}
                      />
                    )}
                  </span>
                  <div className="min-w-0">
                    <h3 className="truncate">
                      <bdi>{d.slug}</bdi>
                    </h3>
                    <p className="truncate">
                      <bdi>{categoryOf(d)}</bdi>
                    </p>
                  </div>
                </div>
                {sort==='smart'&&<small>{[...(d.reasons||[]),d.language,d.mood].filter(Boolean).join(' · ')||'پخش زنده'}</small>}
                <p title={d.title || ''} className="line-clamp-2">
                  <bdi>{d.title || 'بدون عنوان'}</bdi>
                </p>
                <GlassButton
                  disabled={!canRaid}
                  onClick={() => setDestination(d.slug)}
                >
                  انتخاب مقصد رید <ArrowUpLeft size={17} />
                </GlassButton>
              </GlassCard>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
