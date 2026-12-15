import React from 'react';
import { ArrowLeft, BookOpen } from 'lucide-react';
import { usePatogh } from '../../context/PatoghContext';
import fruitArtwork from '../../assets/yalda-still-life.webp';
import './YaldaHero.css';

const YALDA_NIGHT = Date.parse('2026-12-21T16:00:00+03:30');

export function YaldaHero() {
  const { yaldaEnabled } = usePatogh();
  // The existing, server-owned Yalda flag stays authoritative, including its
  // Tehran cutoff and the administrator's choice. Only the greeting is local.
  if (!yaldaEnabled) return null;
  const greeting = Date.now() < YALDA_NIGHT ? 'یلدا پیشاپیش مبارک' : 'یلدا مبارک';

  return (
    <section className="yalda-hero" aria-labelledby="yalda-hero-title" dir="rtl">
      <div className="yalda-hero-copy">
        <div className="yalda-hero-kicker"><span aria-hidden="true" /> شب چله در پاتوق · ۱۴۰۵</div>
        <h2 id="yalda-hero-title">{greeting}</h2>
        <p>بلندترین شب سال، گرم‌ترین پاتوق ماست.</p>
        <button
          type="button"
          className="yalda-hero-fal"
          onClick={() => window.dispatchEvent(new CustomEvent('patogh:yalda-fal'))}
        >
          <BookOpen size={17} aria-hidden="true" />
          <span>یک فال حافظ بگیر</span>
          <ArrowLeft size={15} aria-hidden="true" />
        </button>
      </div>
      <div className="yalda-hero-art" aria-hidden="true">
        <svg className="yalda-hero-arch" viewBox="0 0 360 280" fill="none" focusable="false">
          <path d="M48 272V144C48 70 130 45 180 8C230 45 312 70 312 144V272" stroke="currentColor" />
          <path d="M65 272V146C65 84 135 63 180 28C225 63 295 84 295 146V272" stroke="currentColor" opacity=".44" />
          <path d="M180 56v16m-8-8h16M91 118v12m-6-6h12M269 118v12m-6-6h12" stroke="currentColor" strokeLinecap="round" />
        </svg>
        <img src={fruitArtwork} alt="" width={900} height={660} draggable={false} />
      </div>
    </section>
  );
}
