import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowUpLeft,
  ChartSpline,
  Crown,
  Eye,
  Gamepad2,
  Gift,
  HeartHandshake,
  MessageSquare,
  Mic,
  MoreHorizontal,
  Pencil,
  TrendingUp,
  Users,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { formatFaNumber as fa, formatToman } from '../utils/formatters';
import { AmberButton } from './ui/GlassPrimitives';
import type { ActivityDay, ChatMessage } from '../types/patogh';

export function DashHeader() {
  const { session, streamMeta, reports, peakViewers, setPage } = usePatogh();
  const values = [
    { Icon: Eye, label: 'بینندهٔ فعلی', val: streamMeta.isLive ? fa(streamMeta.viewers) : 'آفلاین', tone: 'amber' },
    { Icon: TrendingUp, label: 'اوج بیننده', val: peakViewers ? fa(peakViewers) : '—', tone: 'mint' },
    { Icon: Users, label: 'دنبال‌کننده', val: reports.today.followers == null ? '—' : fa(reports.today.followers), tone: 'violet' },
    { Icon: MessageSquare, label: 'فعال در چت', val: fa(reports.today.activeChatters), tone: 'sky' },
  ] as const;

  return (
    <section className="pb-overview glass-card">
      <div className="pb-overview-top">
        <h2>امروز در کانالت</h2>
        <span data-live={streamMeta.isLive}>
          {streamMeta.isLive ? 'در حال پخش' : session.isDemo ? 'نسخهٔ نمایشی' : 'پخش متوقف است'}
        </span>
        <AmberButton onClick={() => setPage('cockpit')}>
          اتاق کنترل <ArrowLeft size={16} />
        </AmberButton>
      </div>
      <dl>
        {values.map(({ Icon, label, val, tone }) => (
          <div key={label} data-tone={tone}>
            <dt>
              <Icon size={16} />
              {label}
            </dt>
            <dd className="tabular-nums">{val}</dd>
          </div>
        ))}
      </dl>
      <img alt="" src="/app/patogh-desk.webp" width="1402" height="1122" />
    </section>
  );
}

export function ActivityPlot({ series }: { series: ActivityDay[] }) {
  const rows = series.slice(-7);
  const peakIdx = useMemo(() => {
    if (!rows.length) return 0;
    let best = rows.length - 1;
    let bestVal = -1;
    rows.forEach((r, i) => {
      if (r.messages > bestVal) {
        bestVal = r.messages;
        best = i;
      }
    });
    return best;
  }, [rows]);

  const [cursor, setCursor] = useState<number | null>(null);
  const id = useId().replace(/:/g, '');

  if (!rows.length) {
    return (
      <section className="pb-plot glass-card">
        <h3>
          <ChartSpline size={19} />
          فعالیت چت
        </h3>
        <p className="text-xs text-[var(--text-muted)] mt-3">
          با دریافت اولین گزارش، روند پیام‌ها اینجا نمایش داده می‌شه.
        </p>
      </section>
    );
  }

  const total = (key: 'messages' | 'commands') => rows.reduce((n, d) => n + d[key], 0);
  const active = cursor === null ? peakIdx : Math.min(cursor, rows.length - 1);
  const rawMax = Math.max(1, ...rows.flatMap((r) => [r.messages, r.commands]));
  const step = Math.max(100, Math.pow(10, Math.floor(Math.log10(rawMax))) / 2);
  const max = Math.ceil(rawMax / step) * step;
  const yTicks = [max, Math.round(max * 0.75), Math.round(max * 0.5), Math.round(max * 0.25), 0];

  const padL = 44;
  const padR = 16;
  const plotW = 600 - padL - padR;
  const x = (i: number) => (rows.length === 1 ? padL + plotW / 2 : padL + (i * plotW) / (rows.length - 1));
  const y = (v: number) => 190 - (v * 168) / max;

  const activeRow = rows[active];
  const tooltipLeftPct = Math.min(72, Math.max(12, (x(active) / 600) * 100));

  return (
    <section className="pb-plot glass-card">
      <div className="pb-plot-head">
        <h3>
          <ChartSpline size={19} />
          فعالیت چت
        </h3>
        <span className="pb-range-pill">{fa(rows.length)} روز اخیر</span>
      </div>

      <div className="pb-legends">
        <span>
          پیام‌ها <b className="tabular-nums">{fa(total('messages'))}</b>
        </span>
        <span>
          دستورها <b className="tabular-nums">{fa(total('commands'))}</b>
        </span>
      </div>

      <div className="pb-graph" dir="ltr">
        {/* Floating Frosted Tooltip matching PatoghBot-Dashboard.jpg */}
        <div
          className="pb-plot-tooltip"
          dir="rtl"
          style={{ left: `${tooltipLeftPct}%` }}
          role="status"
          aria-live="polite"
        >
          <div className="pb-plot-tooltip-date">{activeRow.jalaliDate || activeRow.label}</div>
          <div className="pb-plot-tooltip-row">
            <span className="pb-dot pb-dot--amber" />
            <span>پیام</span>
            <b className="tabular-nums">{fa(activeRow.messages)}</b>
          </div>
          <div className="pb-plot-tooltip-row">
            <span className="pb-dot pb-dot--violet" />
            <span>دستور</span>
            <b className="tabular-nums">{fa(activeRow.commands)}</b>
          </div>
        </div>

        <svg viewBox="0 0 600 206" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <filter id={`${id}glow`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {[22, 64, 106, 148, 190].map((h, idx) => (
            <g key={h}>
              <path
                d={`M${padL} ${h}H${600 - padR}`}
                stroke="currentColor"
                strokeDasharray="3 5"
                opacity=".1"
              />
              <text
                x={padL - 8}
                y={h + 3}
                textAnchor="end"
                fill="currentColor"
                opacity=".38"
                fontSize="10"
              >
                {fa(yTicks[idx])}
              </text>
            </g>
          ))}

          <path
            d={`M${x(active)} 18 V190`}
            stroke="#f5b544"
            strokeDasharray="3 3"
            opacity=".36"
          />

          {(['messages', 'commands'] as const).map((key, index) => {
            const col = index ? '#9b8afb' : '#f5b544';
            const d = rows
              .map((row, i) => {
                if (!i) return `M${x(i)} ${y(row[key])}`;
                const mid = (x(i) + x(i - 1)) / 2;
                return `C${mid} ${y(rows[i - 1][key])} ${mid} ${y(row[key])} ${x(i)} ${y(row[key])}`;
              })
              .join(' ');
            return (
              <g key={key}>
                <defs>
                  <linearGradient id={id + key} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={col} stopOpacity={index ? '.22' : '.30'} />
                    <stop offset="100%" stopColor={col} stopOpacity=".01" />
                  </linearGradient>
                </defs>
                <path d={`${d} V190 H${x(0)}Z`} fill={`url(#${id + key})`} />
                <path
                  d={d}
                  fill="none"
                  stroke={col}
                  strokeWidth="2.4"
                  vectorEffect="non-scaling-stroke"
                />
                {rows.map((r, i) => (
                  <g key={i}>
                    {active === i && (
                      <circle
                        cx={x(i)}
                        cy={y(r[key])}
                        r={10}
                        fill={col}
                        opacity=".24"
                        filter={`url(#${id}glow)`}
                      />
                    )}
                    <circle
                      cx={x(i)}
                      cy={y(r[key])}
                      r={active === i ? 4.5 : 3}
                      fill="var(--bg-surface-solid)"
                      stroke={col}
                      strokeWidth="2"
                    />
                  </g>
                ))}
              </g>
            );
          })}
        </svg>

        <div className="pb-days" style={{ paddingLeft: `${(padL / 600) * 100}%`, paddingRight: `${(padR / 600) * 100}%` }}>
          {rows.map((r, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={active === i}
              onMouseEnter={() => setCursor(i)}
              onFocus={() => setCursor(i)}
              onClick={() => setCursor(i)}
              aria-label={`${r.jalaliDate}، ${fa(r.messages)} پیام و ${fa(r.commands)} دستور`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

const DONOR_AVATAR_TONES = [
  { bg: 'rgba(245, 181, 68, 0.16)', border: 'rgba(245, 181, 68, 0.42)', fg: '#f5b544' },
  { bg: 'rgba(96, 165, 250, 0.16)', border: 'rgba(96, 165, 250, 0.40)', fg: '#7dd3fc' },
  { bg: 'rgba(52, 211, 153, 0.16)', border: 'rgba(52, 211, 153, 0.40)', fg: '#34d399' },
];

export function SupportMix() {
  const { donations, reports, session, topDonors: realTopDonors, donorState, setPage } = usePatogh();
  const sum = (key: string) =>
    donations.reduce((v, d) => v + (!d.currency && d.platform === key ? d.amount : 0), 0);
  const donofaTotal = sum('donofa');
  const reymitTotal = sum('reymit');
  const splitSum = donofaTotal + reymitTotal;
  const donofaPct = splitSum > 0 ? Math.round((100 * donofaTotal) / splitSum) : 50;
  const missing =
    !reports.today.donationsTotal &&
    ['unconfigured', 'public'].includes(reports.donationSource || '');

  const top3 = useMemo(() => {
    if (!session.isDemo) return realTopDonors.slice(0, 3);
    const map = new Map<string, number>();
    for (const d of donations) {
      map.set(d.donorName, (map.get(d.donorName) ?? 0) + d.amount);
    }
    return Array.from(map.entries())
      .map(([name, total]) => ({ name, total, count: 0 }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 3);
  }, [donations, realTopDonors, session.isDemo]);

  return (
    <section className="pb-support glass-card">
      <div className="pb-support-head">
        <h3>
          <HeartHandshake size={19} />
          حمایت‌های امروز
        </h3>
        <button
          type="button"
          className="pb-support-link"
          aria-label="رفتن به دونیت‌ها"
          onClick={() => setPage(missing ? 'connections' : 'donations')}
        >
          <ArrowUpLeft size={16} />
        </button>
      </div>

      <div className="pb-support-total tabular-nums">
        {missing ? '—' : formatToman(reports.today.donationsTotal)}
      </div>

      {splitSum > 0 ? (
        <div className="space-y-2.5">
          <div className="pb-split" aria-label="سهم دونوفا و ریمیت">
            <i style={{ width: `${donofaPct}%` }} />
          </div>
          <div className="pb-split-legend">
            <span>
              <i className="pb-dot pb-dot--amber" />
              دونوفا <b className="tabular-nums">{fa(donofaTotal)}</b>
            </span>
            <span>
              <i className="pb-dot pb-dot--violet" />
              ریمیت <b className="tabular-nums">{fa(reymitTotal)}</b>
            </span>
          </div>
        </div>
      ) : (
        <p className="text-xs text-[var(--text-muted)]">
          {missing ? 'برای نمایش مبلغ امروز، دونوفا یا ریمیت را وصل کن.' : 'هنوز حمایت تومانی ثبت نشده.'}
        </p>
      )}

      {/* Integrated Top Donors block matching PatoghBot-Dashboard.jpg */}
      <div className="pb-top-donors">
        <div className="pb-top-donors-head">
          <span>برترین حامیان</span>
          <small>تومان</small>
        </div>

        {(session.isDemo || donorState === 'ready') && top3.length > 0 ? (
          <div className="space-y-2">
            {top3.map((donor, idx) => {
              const tone = DONOR_AVATAR_TONES[idx % DONOR_AVATAR_TONES.length];
              return (
                <div key={donor.name} className="pb-donor-row">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="pb-donor-avatar"
                      style={{ background: tone.bg, borderColor: tone.border, color: tone.fg }}
                      aria-hidden="true"
                    >
                      {donor.name.slice(0, 2)}
                    </span>
                    <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                      <bdi>{donor.name}</bdi>
                    </span>
                    {idx === 0 && (
                      <Crown className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0" aria-hidden="true" />
                    )}
                  </div>
                  <span className="text-xs font-bold text-[var(--text-secondary)] tabular-nums shrink-0">
                    {fa(donor.total)}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-[11px] text-[var(--text-muted)] py-2">
            {donorState === 'loading' ? 'در حال دریافت حمایت‌ها…' : 'هنوز حامی‌ای ثبت نشده است.'}
          </div>
        )}
      </div>
    </section>
  );
}

export function ChatPulse({ messages }: { messages: ChatMessage[] }) {
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  const buckets = useMemo(() => {
    const arr = new Array<number>(54).fill(0);
    const end = Math.floor(Math.max(clock, Date.now()) / 5000);
    for (const m of messages) {
      const i = 53 - (end - Math.floor(m.timestampMs / 5000));
      if (i >= 0 && i < 54 && !m.deleted) arr[i]++;
    }
    return arr;
  }, [clock, messages]);

  const max = Math.max(1, ...buckets);
  let peakIdx = -1;
  let peakVal = 0;
  buckets.forEach((n, i) => {
    if (n > peakVal) {
      peakVal = n;
      peakIdx = i;
    }
  });

  return (
    <div className="pb-pulse">
      <span>
        <Activity size={15} />
        نبض چت
        <small>پیام در دقیقه</small>
      </span>
      <div
        className="pb-pulse-bars"
        dir="ltr"
        role="img"
        aria-label={`${fa(buckets.reduce((x, y) => x + y, 0))} پیام در پنج دقیقهٔ اخیر`}
      >
        {buckets.map((n, i) => (
          <i
            key={i}
            data-peak={i === peakIdx && n > 0 ? 'true' : undefined}
            style={{
              height: `${Math.max(8, Math.round((n / max) * 100))}%`,
              opacity: n ? 1 : 0.25,
            }}
          />
        ))}
      </div>
      <div className="pb-pulse-axis">
        <span>الان</span>
        <span>۵ دقیقهٔ اخیر</span>
      </div>
    </div>
  );
}

export function LiveStrip({ edit, open }: { edit: () => void; open: boolean }) {
  const { streamMeta: m, reports, chatMessages } = usePatogh();
  return (
    <section className="pb-live-strip glass-card">
      <button
        type="button"
        onClick={edit}
        aria-label="ویرایش عنوان و دستهٔ استریم"
        aria-expanded={open}
        className="pb-strip-meta"
      >
        <small>عنوان پخش</small>
        <div className="pb-strip-title-row">
          <strong dir="auto">{m.title || 'عنوان پخش را تنظیم کن'}</strong>
          <Pencil size={15} className="shrink-0 text-[var(--text-muted)]" />
        </div>
        <span className="pb-strip-cat">
          <Gamepad2 size={14} />
          {m.category || 'انتخاب دسته‌بندی'}
        </span>
      </button>

      <div className="pb-strip-stat">
        <small>
          <Eye size={16} />
          بیننده
        </small>
        <b className="tabular-nums">{m.isLive ? fa(m.viewers) : '—'}</b>
      </div>

      <div className="pb-strip-stat">
        <small>
          <MessageSquare size={16} />
          پیام امروز
        </small>
        <b className="tabular-nums">{fa(reports.today.messages)}</b>
      </div>

      <ChatPulse messages={chatMessages} />
    </section>
  );
}

export function GoalDial() {
  const { donationGoal: g, setPage } = usePatogh();
  const percent =
    g.targetAmount > 0
      ? Math.max(0, Math.min(100, Math.round((100 * g.currentAmount) / g.targetAmount)))
      : null;

  return (
    <button
      type="button"
      className="pb-goal glass-card"
      onClick={() => setPage('donations')}
      aria-label="مدیریت هدف حمایت"
    >
      <span className="pb-goal-info">
        <span className="pb-goal-title-row">
          <b>هدف حمایت</b>
          <MoreHorizontal size={16} className="text-[var(--text-muted)]" />
        </span>
        <span className="pb-goal-name">{g.title || 'هدف تازه بساز'}</span>
        <strong className="tabular-nums">
          {percent === null ? 'تعیین هدف' : formatToman(g.currentAmount)}
        </strong>
        {percent !== null && (
          <small className="tabular-nums">
            {g.targetAmount <= g.currentAmount
              ? 'هدف تکمیل شد'
              : `${formatToman(g.targetAmount - g.currentAmount)} مونده`}
          </small>
        )}
      </span>
      <i style={{ '--fill': `${(percent || 0) * 2.7}deg` } as React.CSSProperties}>
        <span className="tabular-nums">{percent === null ? <Gift size={22} /> : `${fa(percent)}٪`}</span>
        <Mic size={15} />
      </i>
    </button>
  );
}
