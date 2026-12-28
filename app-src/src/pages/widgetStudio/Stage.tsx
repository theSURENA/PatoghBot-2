import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Columns2,
  Expand,
  Image,
  Play,
  Square,
  Repeat,
  VolumeX,
  Volume2,
  Ratio,
  Scan,
  X,
} from 'lucide-react';
import { EDITIONS } from './design/themes.mjs';
import { alerts, applyThemeToConfig, settings, digits, type Config } from './registry';
import type { useStudio } from './useStudio';
type Studio = ReturnType<typeof useStudio>;
export const supportsQuickSetup = (kind: string) =>
  ['W00', 'W01', 'W05', 'W05b', 'W05c', 'W05d', 'W05e', 'W09', 'W17a', 'W38'].includes(kind);
const backgrounds = ['دریاچه', 'شطرنجی', 'روشن', 'تیره', 'غروب'];
const events = {
  follow: 'دنبال‌کننده',
  donation: 'دونیت',
  sub: 'اشتراک',
  giftsub: 'اشتراک هدیه',
  raid: 'رید',
};

// Miniatures stay muted and never copy media, custom code or account data.
function Miniature({ kind, theme, eventType }: { kind: string; theme: any; eventType: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const send = () => {
    const config = applyThemeToConfig(settings(kind), theme);
    frame.current?.contentWindow?.postMessage(
      {
        kind,
        config: { ...config, reducedMotion: 'on' },
        muted: true,
        eventType,
        goalPercent: 68,
      },
      location.origin,
    );
  };
  useEffect(send, [kind, theme, eventType]);
  return (
    <iframe
      loading="lazy"
      aria-hidden="true"
      tabIndex={-1}
      title={theme.nameFa}
      ref={frame}
      onLoad={send}
      src="/widget-engine/?sandbox=demo"
    />
  );
}
export function EditionPicker({ studio: s }: { studio: Studio }) {
  const [page, change] = useState(
    Math.max(0, Math.floor(EDITIONS.findIndex((t) => t.id === s.draft.theme) / 6)),
  );
  useEffect(() => {
    const index = EDITIONS.findIndex((t) => t.id === s.draft.theme);
    if (index >= 0) change(Math.floor(index / 6));
  }, [s.draft.theme]);
  return (
    <div className="ws-collections">
      <div className="ws-line">
        <strong>تم‌های استودیو</strong>
        <div className="pb-segmented" role="group" aria-label="مجموعهٔ تم">
          {['تصویری', 'کلاسیک', 'گرافیکی'].map((name, i) => (
            <button type="button" key={name} onClick={() => change(i)} aria-pressed={page === i}>
              {name}
            </button>
          ))}
        </div>
      </div>
      <div className="ws-editions" role="group" aria-label="تم‌های استودیو">
        {EDITIONS.slice(6 * page, 6 * page + 6).map((t) => (
          <button
            type="button"
            key={t.id}
            title={t.descriptionFa}
            aria-label={t.nameFa}
            aria-pressed={s.draft.theme === t.id}
            onClick={() => s.edit(applyThemeToConfig(s.draft, t))}
          >
            <span className="ws-miniature" data-chat={s.widget.id === 'W09' || s.widget.id === 'W38'}>
              <Miniature theme={t} kind={s.widget.id} eventType={s.eventType} />
            </span>
            <span>
              {t.nameFa}
              {s.draft.theme === t.id && <Check size={14} />}
            </span>
            <small className="ws-art-desc">{t.descriptionFa}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Preview({ studio: s }: { studio: Studio }) {
  const [loop, repeat] = useState(false);
  const [audible, sound] = useState(false);
  const [playing, play] = useState(false);
  const [chatText, setChatText] = useState('');
  const end = useRef<number>(0);
  const [background, setBackground] = useState(0);
  const [full, setFull] = useState(false);
  const [scene, setScene] = useState(false);
  const [compare, setCompare] = useState(false);
  const [percent, setPercent] = useState<number | null>(s.demo ? 68 : null);
  const count = s.draft.options?.count;
  const previousCount = useRef(count);
  useEffect(() => {
    if (previousCount.current !== count) setPercent(null);
    previousCount.current = count;
  }, [count]);
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const original: Config = s.document?.config || s.defaults;
  const config = compare ? original : s.draft;
  const kind = s.widget.id;
  const goal = kind.startsWith('W05');
  const send = (test = false) =>
    frame.current?.contentWindow?.postMessage(
      {
        kind,
        config,
        total: s.status?.total,
        actualGoal: goal && percent === null && !test,
        goalPercent: percent,
        test,
        inherited: s.document?.inherited,
        eventType: s.eventType,
        muted: !test || !audible,
        chatText,
      },
      location.origin,
    );
  const start = () => {
    if (!config.enabled) return;
    send(true);
    play(true);
    window.clearTimeout(end.current);
    end.current = window.setTimeout(() => play(false), 3100);
  };
  const stop = () => {
    window.clearTimeout(end.current);
    play(false);
    repeat(false);
    frame.current?.contentWindow?.postMessage({ kind, relay: true, muted: true }, location.origin);
  };
  useEffect(
    () => () => {
      window.clearTimeout(end.current);
    },
    [],
  );
  useEffect(() => {
    send();
    play(false);
    window.clearTimeout(end.current);
    if (!config.enabled) repeat(false);
    if (loop && config.enabled) {
      const id = window.setInterval(() => {
        if (!document.hidden) start();
      }, 3600);
      return () => window.clearInterval(id);
    }
  }, [config, s.eventType, s.status?.total, s.document?.inherited, percent, full, chatText, loop, audible]);

  useEffect(() => {
    if (full) dialog.current?.showModal();
    else dialog.current?.close();
  }, [full]);
  useEffect(() => {
    setCompare(false);
  }, [s.draft]);
  const chat = kind === 'W09' || kind === 'W38';
  const size = scene
    ? { width: config.width / 19.2 + '%', height: config.height / 10.8 + '%' }
    : chat
      ? { height: chatText.length > 50 || config.layout.separateLine ? '124%' : '170%' }
      : undefined;
  const content = (
    <>
      <div className="ws-line ws-stage-title">
        <h3>
          <span className="ws-lamp" />
          {compare ? (s.demo ? 'پیش‌فرض' : 'نسخهٔ ذخیره‌شده') : 'پیش‌نمایش'}{' '}
          <bdi dir="ltr">{digits(config.width + ' × ' + config.height)}</bdi>
        </h3>
        <div className="ws-actions">
          <button
            className="ws-link"
            aria-pressed={compare}
            disabled={!compare && !s.demo && !s.dirty}
            onClick={() => setCompare(!compare)}
          >
            <Columns2 />
            {compare ? 'بازگشت به ویرایش' : 'مقایسه'}
          </button>
          <button
            className="pb-icon-btn"
            aria-label={full ? 'خروج از تمام‌صفحه' : 'تمام‌صفحه'}
            onClick={() => setFull(!full)}
          >
            {full ? <X /> : <Expand />}
          </button>
        </div>
      </div>
      <div className={'ws-stage ws-screen ws-view-' + background} data-scene={scene}>
        <iframe
          title="پیش‌نمایش ویجت"
          src="/widget-engine/?sandbox=demo"
          ref={frame}
          style={size}
          onLoad={() => send()}
        />
        {!config.enabled && <span>ویجت خاموش است</span>}
        {scene && <small dir="ltr">1920 × 1080</small>}
      </div>
      <div className="ws-line ws-stage-bar">
        <button
          className="ws-button"
          aria-label="تست در پیش‌نمایش"
          disabled={!config.enabled}
          onClick={start}
        >
          <Play />
          {playing ? 'پخش دوباره' : 'پخش نمونه'}
        </button>
        <div className="ws-transport">
          <button
            title="توقف نمونه"
            aria-label="توقف نمونه"
            className="pb-icon-btn"
            onClick={stop}
            disabled={!playing && !loop}
          >
            <Square />
          </button>
          <button
            className="pb-icon-btn"
            aria-label="تکرار نمونه"
            title="تکرار نمونه"
            aria-pressed={loop}
            disabled={!config.enabled}
            onClick={() => repeat(!loop)}
          >
            <Repeat />
          </button>
          <button
            className="pb-icon-btn"
            aria-label="صدای نمونه"
            title="صدای نمونه"
            aria-pressed={audible}
            onClick={() => sound(!audible)}
          >
            {audible ? <Volume2 /> : <VolumeX />}
          </button>
        </div>
        <div className="ws-actions">
          <label>
            <Image />
            <select
              aria-label="پس‌زمینهٔ پیش‌نمایش"
              value={background}
              onChange={(e) => setBackground(+e.target.value)}
            >
              {backgrounds.map((b, i) => (
                <option key={b} value={i}>
                  {b}
                </option>
              ))}
            </select>
          </label>
          <button className="ws-link" aria-pressed={scene} onClick={() => setScene(!scene)}>
            {scene ? <Scan /> : <Ratio />}
            {scene ? 'نمای نزدیک' : 'روی صحنه'}
          </button>
        </div>
      </div>
      {goal && (
        <div className="ws-line ws-scenario">
          <label>
            پیشرفت نمونه
            <input
              type="range"
              aria-label="درصد آزمایشی"
              min="0"
              max="100"
              value={percent ?? 0}
              onChange={(e) => setPercent(+e.target.value)}
            />
            <output>{percent === null ? 'خاموش' : digits(percent) + '٪'}</output>
          </label>
          <button
            className="ws-link"
            aria-pressed={percent === null}
            onClick={() => setPercent(percent === null ? 68 : null)}
          >
            {percent === null ? 'استفاده از نمونه' : 'مقدار ویجت'}
          </button>
        </div>
      )}
      {chat && (
        <label className="ws-demo-text">
          پیام آزمایشی · فقط در این پیش‌نمایش
          <input
            maxLength={180}
            value={chatText}
            placeholder="یک پیام کوتاه یا بلند را امتحان کن"
            onChange={(e) => setChatText(e.target.value)}
          />
        </label>
      )}
      {kind === 'W01' && (
        <div role="group" aria-label="رویداد آزمایشی" className="ws-scenario ws-events">
          {Object.entries(events).map(([k, v]) => (
            <button key={k} aria-pressed={s.eventType === k} onClick={() => s.setEventType(k)}>
              {v}
            </button>
          ))}
          <select
            aria-label="همهٔ رویدادها"
            value={s.eventType}
            onChange={(e) => s.setEventType(e.target.value)}
          >
            {Object.keys(alerts).map((key) => (
              <option key={key} value={key}>
                {alerts[key][0]}
              </option>
            ))}
          </select>
        </div>
      )}
    </>
  );
  return (
    <section className="ws-preview ws-panel glass-card">
      {!full && content}
      <dialog
        className="ws-theatre ws-panel"
        ref={dialog}
        onCancel={() => setFull(false)}
        aria-label="پیش‌نمایش بزرگ"
      >
        {full && content}
      </dialog>
    </section>
  );
}
