import React, { useEffect, useState } from 'react';
import { CloudSun, TrendingDown, TrendingUp } from 'lucide-react';
import type { ClockSettings, TickerSettings, WidgetConfig, WidgetEventSource } from '../../contract/types';
import { SAMPLE_TICKER_RATES, SAMPLE_WEATHER_BY_CITY } from '../../simulator/sample-data';
import { formatPersianDate, formatTimeClock, hexToRgba } from '../../utils/format';
import { WidgetFrame } from '../shared/WidgetFrame';

export const ClockRenderer: React.FC<{
  config: WidgetConfig<'clock'>;
}> = ({ config }) => {
  const settings = config.settings as ClockSettings;
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const fullDate = formatPersianDate(now);
  const weekday = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday: 'long' }).format(now);
  const dateOnly = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);

  const secDeg = now.getSeconds() * 6;
  const minDeg = now.getMinutes() * 6 + now.getSeconds() * 0.1;
  const hourDeg = (now.getHours() % 12) * 30 + now.getMinutes() * 0.5;

  return (
    <WidgetFrame design={config.design}>
      <div className="flex flex-col items-center gap-1.5 text-center">
        {settings.style === 'analog' ? (
          <svg width="92" height="92" viewBox="0 0 100 100" aria-label="ساعت آنالوگ">
            <circle cx="50" cy="50" r="45" fill="none" stroke={config.design.colors.border} strokeWidth="3" />
            <line
              x1="50" y1="50" x2="50" y2="26"
              stroke={config.design.colors.text} strokeWidth="3.5" strokeLinecap="round"
              transform={`rotate(${hourDeg} 50 50)`}
            />
            <line
              x1="50" y1="50" x2="50" y2="17"
              stroke={config.design.colors.text} strokeWidth="2.4" strokeLinecap="round"
              transform={`rotate(${minDeg} 50 50)`}
            />
            <line
              x1="50" y1="50" x2="50" y2="14"
              stroke={config.design.colors.accent} strokeWidth="1.6" strokeLinecap="round"
              transform={`rotate(${secDeg} 50 50)`}
            />
            <circle cx="50" cy="50" r="3.5" fill={config.design.colors.accent} />
          </svg>
        ) : (
          <div className="font-black text-[1.7em] tabular-nums leading-none">
            {formatTimeClock(now, settings.use24Hour)}
          </div>
        )}

        {(settings.showPersianDate || settings.showWeekday) && (
          <div className="text-[0.68em] font-medium" style={{ color: config.design.colors.muted }}>
            {settings.showPersianDate && settings.showWeekday
              ? fullDate
              : settings.showPersianDate
                ? dateOnly
                : weekday}
          </div>
        )}
      </div>
    </WidgetFrame>
  );
};

interface TickerLiveItem { key: string; label: string; value: string; delta: string; up: boolean }

export const TickerRenderer: React.FC<{
  config: WidgetConfig<'ticker'>;
  eventSource?: WidgetEventSource;
  isPreview?: boolean;
}> = ({ config, eventSource, isPreview = false }) => {
  const settings = config.settings as TickerSettings;
  const [live, setLive] = useState<{ items: TickerLiveItem[]; weather: { temp: string; cond: string } | null } | null>(null);

  useEffect(() => {
    if (!eventSource) return;
    return eventSource.subscribe((ev) => {
      if (ev.type === 'control_signal' && ev.data.action === 'ticker_snapshot') {
        setLive({
          items: Array.isArray(ev.data.items) ? (ev.data.items as TickerLiveItem[]) : [],
          weather: (ev.data.weather as { temp: string; cond: string } | null) ?? null,
        });
      }
    });
  }, [eventSource]);

  // Preview shows labeled sample rates; OBS shows only real server data.
  const rates = isPreview
    ? SAMPLE_TICKER_RATES.filter((r) => settings.items.includes(r.key))
    : (live?.items ?? []);
  const includeWeather = settings.items.includes('weather');
  const weather = isPreview
    ? (SAMPLE_WEATHER_BY_CITY[settings.weatherCity] ?? SAMPLE_WEATHER_BY_CITY['تهران'])
    : live?.weather;

  const durationSec = Math.max(8, Math.round(950 / Math.max(10, settings.speedPxPerSec)));
  const animName = settings.direction === 'ltr' ? 'pb-marquee-ltr' : 'pb-marquee-rtl';

  return (
    <WidgetFrame design={config.design} style={{ width: 680, maxWidth: '94vw', overflow: 'hidden' }}>
      <div className="flex items-center gap-3">
        {isPreview && (
          <span
            className="text-[0.6em] font-bold px-2 py-0.5 rounded shrink-0"
            style={{
              backgroundColor: hexToRgba(config.design.colors.accent, 0.14),
              color: config.design.colors.accent,
            }}
          >
            نمونه
          </span>
        )}
        {!isPreview && rates.length === 0 && !weather && (
          <span className="text-[0.72em]" style={{ color: config.design.colors.muted }}>
            در حال دریافت نرخ زنده…
          </span>
        )}
        <div className="overflow-hidden whitespace-nowrap flex-1">
          <div
            className="inline-flex items-center gap-4 text-[0.76em]"
            style={{ animation: `${animName} ${durationSec}s linear infinite` }}
          >
            {rates.map((r, i) => (
              <span key={r.key} className="inline-flex items-center gap-1.5">
                {i > 0 && <span style={{ color: config.design.colors.muted }}>{settings.separator}</span>}
                <span style={{ color: config.design.colors.muted }}>{r.label}:</span>
                <span className="font-bold tabular-nums">{r.value}</span>
                {settings.showChangeColors && (
                  <span
                    className="inline-flex items-center gap-0.5 text-[0.86em] font-bold tabular-nums"
                    style={{ color: r.up ? '#3DDC84' : '#FF5C5C' }}
                  >
                    {r.up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                    {r.delta}
                  </span>
                )}
              </span>
            ))}

            {includeWeather && weather && (
              <span className="inline-flex items-center gap-1.5">
                {rates.length > 0 && <span style={{ color: config.design.colors.muted }}>{settings.separator}</span>}
                <CloudSun className="w-3.5 h-3.5" style={{ color: config.design.colors.accent }} />
                <span>هوای {settings.weatherCity}:</span>
                <span className="font-bold tabular-nums">{weather.temp}</span>
                <span style={{ color: config.design.colors.muted }}>({weather.cond})</span>
              </span>
            )}
          </div>
        </div>
      </div>
    </WidgetFrame>
  );
};
