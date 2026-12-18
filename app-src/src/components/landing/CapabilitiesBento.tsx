import React, { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Coins, HeartHandshake, LayoutPanelLeft, ShieldCheck, Smartphone } from 'lucide-react';

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

const TELEGRAM_EVENTS = [
  { id: 'live', label: 'شروع پخش', body: 'استریم آغاز شد · اتاق کنترل آماده است.' },
  { id: 'donate', label: 'دونیت', body: 'پیام حمایت از دونوفا در گوشی نمایش داده شد.' },
  { id: 'reply', label: 'پاسخ', body: 'پیام تشکر مستقیم از تلگرام ارسال شد.' },
];

const CHAIN_NODES = [
  { id: 'redeem', title: 'خرج سکه', detail: 'انتخاب پاداش توسط بیننده' },
  { id: 'check', title: 'تأیید قانون', detail: 'بررسی خودکار مجوز و کانال' },
  { id: 'run', title: 'اجرای واکنش', detail: 'پیام، صدا یا اعلان زنده' },
];

export function CapabilitiesBento() {
  const shouldReduceMotion = useReducedMotion();
  const [tgIndex, setTgIndex] = useState(0);
  const [chainIndex, setChainIndex] = useState(0);

  return (
    <section className="lp-section" id="lp-features" aria-labelledby="lp-features-title" tabIndex={-1}>
      <motion.div
        className="lp-section-head"
        initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.25 }}
        transition={{ duration: 0.45, ease: EASE }}
      >
        <p className="lp-eyebrow">امکانات کلیدی</p>
        <h2 id="lp-features-title">طراحی‌شده برای جریان واقعی استریم.</h2>
      </motion.div>

      <div className="lp-bento">
        {/* Card 01: Dock schematic */}
        <motion.article
          className="lp-bento-card lp-bento-wide lp-bento-surface"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.18 }}
          transition={{ duration: 0.48, ease: EASE }}
        >
          <div className="lp-bento-graphic" aria-hidden="true">
            <div className="lp-schem-dock">
              <div className="lp-schem-bar">
                <i />
                <i />
                <i />
              </div>
              <div className="lp-schem-cols">
                <div className="lp-schem-chat">
                  <span className="w-3/4" />
                  <span className="w-1/2 is-amber" />
                  <span className="w-4/5" />
                </div>
                <div className="lp-schem-events">
                  <span className="is-amber" />
                  <span />
                  <span />
                </div>
              </div>
            </div>
          </div>
          <div className="lp-bento-content">
            <div className="lp-bento-head-row">
              <span className="lp-bento-num tabular-nums">۰۱.</span>
              <LayoutPanelLeft size={15} aria-hidden="true" className="lp-bento-icon" />
            </div>
            <h3>داک خصوصی کنار بازی</h3>
            <p>
              لینک خصوصی را مستقیم در <bdi dir="ltr">OBS</bdi> یا <bdi dir="ltr">Meld Studio</bdi> باز کن؛
              چت و رویدادها یک‌جا و مرتب کنار دست تو می‌مانند.
            </p>
          </div>
        </motion.article>

        {/* Card 02: Dual donation meter */}
        <motion.article
          className="lp-bento-card lp-bento-narrow lp-bento-surface"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.18 }}
          transition={{ duration: 0.48, delay: 0.05, ease: EASE }}
        >
          <div className="lp-bento-graphic" aria-hidden="true">
            <div className="lp-schem-donations">
              <div className="lp-schem-don-row">
                <span>دونوفا</span>
                <div className="lp-schem-track"><i style={{ width: '74%' }} /></div>
              </div>
              <div className="lp-schem-don-row">
                <span>ریمیت</span>
                <div className="lp-schem-track"><i style={{ width: '48%' }} /></div>
              </div>
            </div>
          </div>
          <div className="lp-bento-content">
            <div className="lp-bento-head-row">
              <span className="lp-bento-num tabular-nums">۰۲.</span>
              <HeartHandshake size={15} aria-hidden="true" className="lp-bento-icon" />
            </div>
            <h3>دونوفا و ریمیت، یک‌جا</h3>
            <p>حمایت‌های ریالی را هم‌زمان ببین و پیام تشکر خودکار بفرست.</p>
          </div>
        </motion.article>

        {/* Card 03: Telegram mobile companion */}
        <motion.article
          className="lp-bento-card lp-bento-narrow lp-bento-surface"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.18 }}
          transition={{ duration: 0.48, delay: 0.04, ease: EASE }}
        >
          <div className="lp-bento-content">
            <div className="lp-bento-head-row">
              <span className="lp-bento-num tabular-nums">۰۳.</span>
              <Smartphone size={15} aria-hidden="true" className="lp-bento-icon" />
            </div>
            <h3>همراه تلگرام</h3>
            <p>حتی دور از میز، وضعیت استریم و اعلان‌ها را دنبال کن.</p>

            <div className="lp-mini-switch" role="group" aria-label="حالت‌های همراه تلگرام">
              {TELEGRAM_EVENTS.map((ev, i) => (
                <button
                  key={ev.id}
                  type="button"
                  aria-pressed={tgIndex === i}
                  onClick={() => setTgIndex(i)}
                >
                  {ev.label}
                </button>
              ))}
            </div>
            <div className="lp-mini-output" aria-live="polite">
              <AnimatePresence mode="wait">
                <motion.p
                  key={TELEGRAM_EVENTS[tgIndex].id}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: EASE }}
                >
                  {TELEGRAM_EVENTS[tgIndex].body}
                </motion.p>
              </AnimatePresence>
            </div>
          </div>
        </motion.article>

        {/* Card 04: Channel points action chain */}
        <motion.article
          className="lp-bento-card lp-bento-wide lp-bento-surface"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.18 }}
          transition={{ duration: 0.48, delay: 0.08, ease: EASE }}
        >
          <div className="lp-bento-content">
            <div className="lp-bento-head-row">
              <span className="lp-bento-num tabular-nums">۰۴.</span>
              <div className="lp-bento-icons">
                <Coins size={15} aria-hidden="true" />
                <ShieldCheck size={15} aria-hidden="true" />
              </div>
            </div>
            <h3>چنل‌پوینت و مدیریت مادریتورها</h3>
            <p>
              پاداش‌ها را به واکنش‌های پیاپی وصل کن و دسترسی مدیریت ربات را با مادریتورهایت شریک شو.
            </p>

            <div className="lp-chain-diagram" role="group" aria-label="مراحل اجرای زنجیرهٔ چنل‌پوینت">
              {CHAIN_NODES.map((node, i) => {
                const active = chainIndex >= i;
                return (
                  <button
                    key={node.id}
                    type="button"
                    aria-pressed={chainIndex === i}
                    onClick={() => setChainIndex(i)}
                    className={`lp-chain-node ${active ? 'is-lit' : ''}`}
                  >
                    <span className="lp-chain-dot" aria-hidden="true">
                      {active ? (
                        <Check size={11} />
                      ) : (
                        <span className="tabular-nums">{(i + 1).toLocaleString('fa-IR')}</span>
                      )}
                    </span>
                    <strong>{node.title}</strong>
                    <small>{node.detail}</small>
                  </button>
                );
              })}
            </div>
          </div>
        </motion.article>
      </div>

      <p className="lp-closed-note">
        ویجت‌های روی تصویر و صف پخش موسیقی
        <span aria-hidden="true"> · </span>
        <span>درحال ساخت</span>
      </p>
    </section>
  );
}
