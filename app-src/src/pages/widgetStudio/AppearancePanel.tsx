// پنل حرفه‌ای ظاهر ویجت‌ها: ۲۱ تم، ۸۴ اسکین، مدل چیدمان، قاب/بافت/ذرات، رنگ و کنتراست، تایپوگرافی و ابزارهای کپی/اعمال
import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Download,
  Heart,
  Layers,
  Palette,
  RefreshCw,
  Search,
  Shuffle,
  Sparkles,
  Type,
  Upload,
} from 'lucide-react';
import {
  ALL_SKINS,
  ALL_THEMES,
  EDGES,
  FONT_GROUPS,
  FONTS,
  FRAMES,
  GLOWS,
  PATTERNS,
  PARTICLE_TEXTURES,
  RAIL_EDGES,
  RAILS,
  STYLE_FAMILIES,
  TEXTURES,
  applySkinToConfig,
  applyThemeToConfig,
  contrastRatio,
  defaultModelFor,
  digits,
  ensureFont,
  modelsFor,
  registry,
  getTheme,
  type Config,
} from './registry';
import { EditionPicker } from './Stage';
import { SkinPreview, ThemePreview } from './Previews';
import type { useStudio } from './useStudio';

type Studio = ReturnType<typeof useStudio>;

const COLOR_ROLES = [
  ['background', 'پس‌زمینه'],
  ['text', 'متن اصلی'],
  ['muted', 'متن کم‌رنگ'],
  ['accent', 'رنگ تأکید'],
  ['secondary', 'رنگ دوم'],
  ['tertiary', 'رنگ سوم'],
  ['onAccent', 'متن روی تأکید'],
  ['border', 'حاشیه'],
  ['progress', 'نوار پیشرفت'],
  ['glow', 'رنگ هاله'],
  ['shadow', 'سایه'],
] as const;

export function AppearancePanel({ studio: s }: { studio: Studio }) {
  const { draft: c, edit, widget } = s;
  const [themeQuery, setThemeQuery] = useState('');
  const [themeFamily, setThemeFamily] = useState('');
  const [skinQuery, setSkinQuery] = useState('');
  const [skinFamily, setSkinFamily] = useState('');
  const [skinTab, setSkinTab] = useState<'all' | 'fav'>('all');
  const [newThemeName, setNewThemeName] = useState('');
  const [copySource, setCopySource] = useState('W01');
  const [themeError, setThemeError] = useState('');
  const themeFileRef = useRef<HTMLInputElement>(null);

  const colors = c.colors || {
    background: c.bgColor || '#14101C',
    text: c.textColor || '#F4F1EA',
    muted: '#B6AEC4',
    accent: c.accent || '#2A5C42',
    border: '#3D314F',
    progress: c.accent || '#2A5C42',
    shadow: '#000000',
    secondary: '#C084FC',
    tertiary: '#FFE099',
    onAccent: '#1F1304',
    glow: c.accent || '#2A5C42',
  };
  const frame = c.frame || { style: 'none', color: null, thickness: 2, inset: 0, corners: false, animated: false };
  const texture = c.texture || { style: 'none', opacity: 0.14, scale: 1, color: null, animated: false, speed: 1, amount: 0 };
  const layout = c.layout || { model: defaultModelFor(widget.id), density: 'normal' as const, flip: false, mediaPosition: 'start' as const, mediaSize: 1 };
  const shape = c.shape || { borderStyle: 'solid' as const, borderWidth: 1, corners: null, clip: 0, hardShadow: null };
  const typography = c.typography || { weight: 700, lineHeight: 1.5, letterSpacing: 0, align: 'start' as const, transform: 'none' as const, outline: false, shadow: true, textBg: false, fill: null, glow: null };
  const decor = c.decor || { pattern: 'none', edge: 'none', rail: 'none', railEdge: 'start', glow: 'soft', backdropBlur: 12 };
  const bgGrad = c.backgroundGradient || { enabled: false, angle: 135, from: colors.background, to: colors.secondary };
  const progGrad = c.progressGradient || { enabled: false, angle: 90, from: colors.accent, to: colors.secondary };

  const allThemes = useMemo(() => [...s.customThemes, getTheme('amber'), ...ALL_THEMES.filter(t=>t.family!=='studio')], [s.customThemes, widget.id]);
  const filteredThemes = useMemo(
    () =>
      allThemes.filter(
        (t: any) =>
          (!themeFamily || t.family === themeFamily) &&
          (!themeQuery.trim() ||
            `${t.nameFa || t.name} ${(t.tags || []).join(' ')} ${t.family}`
              .toLowerCase()
              .includes(themeQuery.trim().toLowerCase())),
      ),
    [allThemes, themeFamily, themeQuery],
  );

  const filteredSkins = useMemo(
    () =>
      ALL_SKINS.filter((sk: any) => {
        if (skinTab === 'fav' && !s.favoriteSkins.includes(sk.id)) return false;
        if (skinFamily && sk.family !== skinFamily) return false;
        if (skinQuery.trim() && !`${sk.nameFa} ${sk.family}`.toLowerCase().includes(skinQuery.trim().toLowerCase()))
          return false;
        return true;
      }),
    [skinTab, skinFamily, skinQuery, s.favoriteSkins],
  );

  const widgetModels = modelsFor(widget.id);
  const bgContrast = contrastRatio(colors.background, colors.text);
  const accentContrast = contrastRatio(colors.accent, colors.onAccent);
  const num = (v: number) => digits(String(v), c.numerals);

  const updateColors = (patch: Partial<typeof colors>) => {
    const next = { ...colors, ...patch };
    edit({
      colors: next,
      bgColor: next.background,
      textColor: next.text,
      accent: next.accent,
    });
  };

  const applyRandomSkin = () => {
    const pool = filteredSkins.length ? filteredSkins : ALL_SKINS;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) edit(applySkinToConfig(c, pick.id));
  };

  const exportCustomThemes = () => {
    const blob = new Blob([JSON.stringify({ version: 2, themes: s.customThemes }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'patogh-custom-themes.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const onImportTheme = async (file?: File) => {
    if (!file) return;
    setThemeError('');
    try {
      const parsed = JSON.parse(await file.text());
      const list = Array.isArray(parsed.themes) ? parsed.themes : [parsed];
      let added = 0;
      for (const item of list) {
        if (s.importCustomTheme(item)) added++;
      }
      if (!added) setThemeError('ساختار فایل تم معتبر نیست.');
    } catch {
      setThemeError('خواندن فایل JSON تم ناموفق بود.');
    }
  };

  return (
    <div className="ws-pro-appearance">
      {widget.id!=='scene' && <EditionPicker studio={s}/>}
      <details className="ws-acc">
        <summary>
          <Sparkles size={15} />
          کتابخانهٔ تم‌ها ({num(allThemes.length)})
        </summary>
        <div className="ws-acc-body">
          <div className="ws-search-sm">
            <Search size={14} />
            <input
              value={themeQuery}
              onChange={(e) => setThemeQuery(e.target.value)}
              placeholder="جست‌وجوی تم (تاکتیکال، ووکسل، ایرانی…)"
            />
          </div>
          <div className="pb-segmented ws-filter-strip" role="group">
            <button
              type="button"
              className="ws-chip"
              aria-pressed={!themeFamily}
              onClick={() => setThemeFamily('')}
            >
              همه
            </button>
            {STYLE_FAMILIES.slice(0, 12).map((f) => (
              <button
                key={f.id}
                type="button"
                className="ws-chip"
                aria-pressed={themeFamily === f.id}
                onClick={() => setThemeFamily(themeFamily === f.id ? '' : f.id)}
              >
                {f.nameFa}
              </button>
            ))}
          </div>
          <div className="ws-mini-grid">
            {filteredThemes.map((t: any) => (
              <ThemePreview
                key={t.id || t.slug}
                item={t}
                active={c.theme === (t.id || t.slug)}
                onSelect={() => {
                  const next = applyThemeToConfig(c, t);
                  if (t.design?.font) ensureFont(t.design.font);
                  edit(next);
                }}
                onDelete={t.isCustom ? () => s.deleteCustomTheme(t.id) : undefined}
              />
            ))}
          </div>

          <div className="ws-save-theme">
            <input
              value={newThemeName}
              onChange={(e) => setNewThemeName(e.target.value)}
              placeholder="نام تم شخصی جدید…"
              maxLength={40}
            />
            <button
              type="button"
              className="ws-button"
              disabled={!newThemeName.trim()}
              onClick={() => {
                s.addCustomTheme(newThemeName);
                setNewThemeName('');
              }}
            >
              ذخیره تم من
            </button>
          </div>
          <div className="ws-pair">
            <button
              type="button"
              className="ws-button"
              disabled={!s.customThemes.length}
              onClick={exportCustomThemes}
            >
              <Download size={14} />
              خروجی تم‌ها
            </button>
            <button type="button" className="ws-button" onClick={() => themeFileRef.current?.click()}>
              <Upload size={14} />
              واردکردن تم
            </button>
            <input
              ref={themeFileRef}
              hidden
              type="file"
              accept=".json"
              onChange={(e) => {
                onImportTheme(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
          {themeError && <small role="alert">{themeError}</small>}
        </div>
      </details>

      {/* ===== ۲. کتابخانه ۸۴ اسکین ===== */}
      <details className="ws-acc">
        <summary>
          <Palette size={15} />
          اسکین‌ها ({num(ALL_SKINS.length)})
        </summary>
        <div className="ws-acc-body">
          <div className="ws-line">
            <div className="pb-segmented ws-filter-strip" role="group">
              <button
                type="button"
                className="ws-chip"
                aria-pressed={skinTab === 'all'}
                onClick={() => setSkinTab('all')}
              >
                همه ({num(ALL_SKINS.length)})
              </button>
              <button
                type="button"
                className="ws-chip"
                aria-pressed={skinTab === 'fav'}
                onClick={() => setSkinTab('fav')}
              >
                <Heart size={12} /> علاقه‌مندی‌ها ({num(s.favoriteSkins.length)})
              </button>
            </div>
            <div className="ws-actions">
              <button type="button" className="ws-chip" onClick={applyRandomSkin} title="اسکین تصادفی">
                <Shuffle size={12} /> تصادفی
              </button>
              <button
                type="button"
                className="ws-chip"
                onClick={() => edit(applySkinToConfig(c, c.skin || 'glass-amber'))}
                title="بازگشت به ظاهر اسکین"
              >
                <RefreshCw size={12} /> بازنشانی
              </button>
            </div>
          </div>
          <div className="ws-search-sm">
            <Search size={14} />
            <input
              value={skinQuery}
              onChange={(e) => setSkinQuery(e.target.value)}
              placeholder="جست‌وجوی اسکین…"
            />
          </div>
          <div className="pb-segmented ws-filter-strip" role="group">
            <button
              type="button"
              className="ws-chip"
              aria-pressed={!skinFamily}
              onClick={() => setSkinFamily('')}
            >
              همه خانواده‌ها
            </button>
            {STYLE_FAMILIES.map((f) => (
              <button
                key={f.id}
                type="button"
                className="ws-chip"
                aria-pressed={skinFamily === f.id}
                onClick={() => setSkinFamily(skinFamily === f.id ? '' : f.id)}
              >
                {f.nameFa}
              </button>
            ))}
          </div>
          <div className="ws-mini-grid ws-mini-grid--skins">
            {filteredSkins.map((sk: any) => (
              <SkinPreview
                key={sk.id}
                skin={sk}
                active={c.skin === sk.id}
                favorite={s.favoriteSkins.includes(sk.id)}
                onSelect={() => edit(applySkinToConfig(c, sk.id))}
                onToggleFavorite={() => s.toggleFavoriteSkin(sk.id)}
              />
            ))}
          </div>
          {!filteredSkins.length && <small>اسکینی با این فیلتر پیدا نشد.</small>}
        </div>
      </details>

      {/* ===== ۳. مدل چیدمان ===== */}
      <details className="ws-acc">
        <summary>
          <Layers size={15} />
          مدل چیدمان ({num(widgetModels.length)} مدل)
        </summary>
        <div className="ws-acc-body">
          <div className="ws-model-grid">
            <button type="button" className="ws-model-card" aria-pressed={!c.layout?.model} onClick={()=>edit({layout:{...layout,model:''}})}>چیدمان خود تم</button>
            {widgetModels.map((m: any) => (
              <button
                key={m.id}
                type="button"
                className={'ws-model-card' + (c.layout?.model === m.id ? ' is-active' : '')}
                aria-pressed={c.layout?.model === m.id}
                onClick={() => edit({ layout: { ...layout, model: m.id } })}
              >
                <strong>{m.nameFa}</strong>
                <small>{m.hint}</small>
              </button>
            ))}
          </div>
          <div className="ws-pair">
            <label>
              تراکم
              <select
                value={layout.density}
                onChange={(e) => edit({ layout: { ...layout, density: e.target.value as any } })}
              >
                <option value="compact">فشرده</option>
                <option value="normal">معمولی</option>
                <option value="roomy">جادار</option>
              </select>
            </label>
            <label>
              جایگاه آیکون / رسانه
              <select
                value={layout.mediaPosition}
                onChange={(e) => edit({ layout: { ...layout, mediaPosition: e.target.value as any } })}
              >
                <option value="start">شروع (راست)</option>
                <option value="end">پایان (چپ)</option>
                <option value="top">بالا (مرکزی)</option>
              </select>
            </label>
          </div>
          <label className="ws-slider">
            اندازه رسانه
            <input
              type="range"
              min={0.6}
              max={2}
              step={0.1}
              value={layout.mediaSize}
              onChange={(e) => edit({ layout: { ...layout, mediaSize: +e.target.value } })}
            />
            <span className="ws-val">{num(layout.mediaSize)}×</span>
          </label>
          <div className="ws-line">
            <button
              type="button"
              className="ws-chip"
              aria-pressed={layout.flip}
              onClick={() => edit({ layout: { ...layout, flip: !layout.flip } })}
            >
              قرینه‌سازی جهت (Flip)
            </button>
            <button
              type="button"
              className="ws-link"
              onClick={() => edit({ layout: { ...layout, model: defaultModelFor(widget.id) } })}
            >
              بازگشت به پیش‌فرض
            </button>
          </div>
        </div>
      </details>

      {/* ===== ۴. قاب، بافت و ذرات ===== */}
      <details className="ws-acc">
        <summary>قاب، بافت و تزئینات سطح</summary>
        <div className="ws-acc-body">
          <div className="ws-pair">
            <label>
              قاب (Frame)
              <select
                value={frame.style}
                onChange={(e) => edit({ frame: { ...frame, style: e.target.value } })}
              >
                {FRAMES.map((f) => (
                  <option key={f.id} value={f.id}>{f.nameFa}</option>
                ))}
              </select>
            </label>
            <label>
              بافت (Texture)
              <select
                value={texture.style}
                onChange={(e) => edit({ texture: { ...texture, style: e.target.value } })}
              >
                {TEXTURES.map((t) => (
                  <option key={t.id} value={t.id}>{t.nameFa}</option>
                ))}
              </select>
            </label>
          </div>
          {frame.style !== 'none' && (
            <>
              <div className="ws-pair">
                <label>
                  ضخامت قاب ({num(frame.thickness)})
                  <input
                    type="range"
                    min={1}
                    max={8}
                    value={frame.thickness}
                    onChange={(e) => edit({ frame: { ...frame, thickness: +e.target.value } })}
                  />
                </label>
                <label>
                  فاصله از لبه ({num(frame.inset)}px)
                  <input
                    type="range"
                    min={0}
                    max={24}
                    value={frame.inset}
                    onChange={(e) => edit({ frame: { ...frame, inset: +e.target.value } })}
                  />
                </label>
              </div>
              <div className="ws-chip-row">
                <button
                  type="button"
                  className="ws-chip"
                  aria-pressed={frame.corners}
                  onClick={() => edit({ frame: { ...frame, corners: !frame.corners } })}
                >
                  گوشواره چهارگوشه
                </button>
                <button
                  type="button"
                  className="ws-chip"
                  aria-pressed={frame.animated}
                  onClick={() => edit({ frame: { ...frame, animated: !frame.animated } })}
                >
                  قاب متحرک / نئون
                </button>
              </div>
            </>
          )}
          {texture.style !== 'none' && (
            <>
              <div className="ws-pair">
                <label>
                  شفافیت بافت ({num(Math.round(texture.opacity * 100))}٪)
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={texture.opacity}
                    onChange={(e) => edit({ texture: { ...texture, opacity: +e.target.value } })}
                  />
                </label>
                <label>
                  مقیاس ({num(texture.scale)}×)
                  <input
                    type="range"
                    min={0.5}
                    max={3}
                    step={0.1}
                    value={texture.scale}
                    onChange={(e) => edit({ texture: { ...texture, scale: +e.target.value } })}
                  />
                </label>
              </div>
              {PARTICLE_TEXTURES.has(texture.style) && (
                <div className="ws-pair">
                  <label>
                    تعداد ذرات ({num(texture.amount)})
                    <input
                      type="range"
                      min={0}
                      max={6}
                      step={1}
                      value={texture.amount}
                      onChange={(e) => edit({ texture: { ...texture, amount: +e.target.value } })}
                    />
                  </label>
                  <label>
                    سرعت ({num(texture.speed)}×)
                    <input
                      type="range"
                      min={0.2}
                      max={3}
                      step={0.1}
                      value={texture.speed}
                      onChange={(e) => edit({ texture: { ...texture, speed: +e.target.value } })}
                    />
                  </label>
                </div>
              )}
              <button
                type="button"
                className="ws-chip"
                aria-pressed={texture.animated}
                onClick={() => edit({ texture: { ...texture, animated: !texture.animated } })}
              >
                بافت متحرک
              </button>
            </>
          )}
          <div className="ws-pair">
            <label>
              الگوی سطح (Pattern)
              <select
                value={decor.pattern}
                onChange={(e) => edit({ decor: { ...decor, pattern: e.target.value } })}
              >
                {PATTERNS.map((p) => (
                  <option key={p.id} value={p.id}>{p.nameFa}</option>
                ))}
              </select>
            </label>
            <label>
              لبه بیرونی (Edge)
              <select
                value={decor.edge}
                onChange={(e) => edit({ decor: { ...decor, edge: e.target.value } })}
              >
                {EDGES.map((ed) => (
                  <option key={ed.id} value={ed.id}>{ed.nameFa}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="ws-pair">
            <label>
              هاله (Glow)
              <select
                value={decor.glow}
                onChange={(e) => edit({ decor: { ...decor, glow: e.target.value } })}
              >
                {GLOWS.map((g) => (
                  <option key={g.id} value={g.id}>{g.nameFa}</option>
                ))}
              </select>
            </label>
            <label>
              ریل کناری
              <select
                value={decor.rail}
                onChange={(e) => edit({ decor: { ...decor, rail: e.target.value } })}
              >
                {RAILS.map((r) => (
                  <option key={r.id} value={r.id}>{r.nameFa}</option>
                ))}
              </select>
            </label>
          </div>
          {decor.rail !== 'none' && (
            <label>
              جایگاه ریل
              <select
                value={decor.railEdge || 'start'}
                onChange={(e) => edit({ decor: { ...decor, railEdge: e.target.value } })}
              >
                {RAIL_EDGES.map((re) => (
                  <option key={re.id} value={re.id}>{re.nameFa}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      </details>

      {/* ===== ۵. رنگ‌ها، گرادیان و کنتراست ===== */}
      <details className="ws-acc">
        <summary>
          رنگ‌ها و گرادیان (۱۱ نقش)
          {(bgContrast < 4.5 || accentContrast < 4.5) && (
            <span className="ws-warn-dot" title="کنتراست یکی از جفت‌های رنگ پایین است">
              <AlertTriangle size={13} />
            </span>
          )}
        </summary>
        <div className="ws-acc-body">
          <div className="ws-contrast-bar">
            <span className={bgContrast < 4.5 ? 'is-low' : 'is-ok'}>
              متن/زمینه: {num(bgContrast)}:۱
            </span>
            <span className={accentContrast < 4.5 ? 'is-low' : 'is-ok'}>
              روی تأکید: {num(accentContrast)}:۱
            </span>
          </div>
          <div className="ws-color-grid">
            {COLOR_ROLES.map(([key, label]) => (
              <label key={key} className="ws-color-cell">
                <span>{label}</span>
                <input
                  type="color"
                  value={colors[key]?.startsWith('#') ? colors[key].slice(0, 7) : '#2A5C42'}
                  onChange={(e) => updateColors({ [key]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <div className="ws-pair">
            <button
              type="button"
              className="ws-button"
              onClick={() => edit(applyThemeToConfig(c, c.theme || 'amber'))}
            >
              هماهنگ با تم
            </button>
            <button
              type="button"
              className="ws-button"
              onClick={() => updateColors({ accent: '#2A5C42', glow: '#2A5C42', secondary: '#C084FC', onAccent: '#1F1304' })}
            >
              هماهنگ با برند پاتوق
            </button>
          </div>
          <div className="ws-grad-box">
            <button
              type="button"
              className="ws-chip"
              aria-pressed={bgGrad.enabled}
              onClick={() => edit({ backgroundGradient: { ...bgGrad, enabled: !bgGrad.enabled } })}
            >
              گرادیان پس‌زمینه
            </button>
            {bgGrad.enabled && (
              <div className="ws-pair">
                <label>شروع <input type="color" value={bgGrad.from} onChange={(e) => edit({ backgroundGradient: { ...bgGrad, from: e.target.value } })} /></label>
                <label>پایان <input type="color" value={bgGrad.to} onChange={(e) => edit({ backgroundGradient: { ...bgGrad, to: e.target.value } })} /></label>
              </div>
            )}
            <button
              type="button"
              className="ws-chip"
              aria-pressed={progGrad.enabled}
              onClick={() => edit({ progressGradient: { ...progGrad, enabled: !progGrad.enabled } })}
            >
              گرادیان نوار پیشرفت
            </button>
            {progGrad.enabled && (
              <div className="ws-pair">
                <label>شروع <input type="color" value={progGrad.from} onChange={(e) => edit({ progressGradient: { ...progGrad, from: e.target.value } })} /></label>
                <label>پایان <input type="color" value={progGrad.to} onChange={(e) => edit({ progressGradient: { ...progGrad, to: e.target.value } })} /></label>
              </div>
            )}
          </div>
        </div>
      </details>

      {/* ===== ۶. تایپوگرافی و فونت‌های گوگل ===== */}
      <details className="ws-acc">
        <summary>
          <Type size={15} />
          تایپوگرافی و فونت‌ها ({num(FONTS.length)})
        </summary>
        <div className="ws-acc-body">
          <label>
            قلم (همیشه با fallback فارسی)
            <select
              value={c.font}
              onChange={(e) => {
                ensureFont(e.target.value);
                edit({ font: e.target.value });
              }}
            >
              {FONT_GROUPS.map((g) => (
                <optgroup key={g.id} label={g.nameFa}>
                  {FONTS.filter((f) => f.group === g.id).map((f) => (
                    <option key={f.id} value={f.id}>{f.nameFa}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <div className="ws-pair">
            <label>
              وزن ({num(typography.weight)})
              <input
                type="range"
                min={400}
                max={900}
                step={100}
                value={typography.weight}
                onChange={(e) => edit({ typography: { ...typography, weight: +e.target.value } })}
              />
            </label>
            <label>
              چینش
              <select
                value={typography.align}
                onChange={(e) => edit({ typography: { ...typography, align: e.target.value as any } })}
              >
                <option value="start">راست (شروع)</option>
                <option value="center">وسط</option>
                <option value="end">چپ (پایان)</option>
              </select>
            </label>
          </div>
          <div className="ws-chip-row">
            <button
              type="button"
              className="ws-chip"
              aria-pressed={typography.outline}
              onClick={() => edit({ typography: { ...typography, outline: !typography.outline } })}
            >
              دورخط متن
            </button>
            <button
              type="button"
              className="ws-chip"
              aria-pressed={typography.textBg}
              onClick={() => edit({ typography: { ...typography, textBg: !typography.textBg } })}
            >
              کادر پشت متن
            </button>
            <button
              type="button"
              className="ws-chip"
              aria-pressed={!!typography.fill?.enabled}
              onClick={() =>
                edit({
                  typography: {
                    ...typography,
                    fill: typography.fill?.enabled
                      ? null
                      : { enabled: true, angle: 90, from: colors.accent, to: colors.secondary },
                  },
                })
              }
            >
              گرادیان متن
            </button>
            <button
              type="button"
              className="ws-chip"
              aria-pressed={!!typography.glow}
              onClick={() =>
                edit({
                  typography: {
                    ...typography,
                    glow: typography.glow ? null : { color: colors.glow, blur: 12 },
                  },
                })
              }
            >
              هاله متن
            </button>
          </div>
        </div>
      </details>

      {/* ===== ۷. شکل مدرن و سایه سخت ===== */}
      <details className="ws-acc">
        <summary>شکل، برش گوشه و سایه سخت</summary>
        <div className="ws-acc-body">
          <div className="ws-pair">
            <label>
              نوع خط حاشیه
              <select
                value={shape.borderStyle}
                onChange={(e) => edit({ shape: { ...shape, borderStyle: e.target.value as any } })}
              >
                <option value="solid">یکپارچه</option>
                <option value="dashed">خط‌چین</option>
                <option value="dotted">نقطه‌چین</option>
                <option value="double">دوبل</option>
              </select>
            </label>
            <label>
              ضخامت حاشیه ({num(shape.borderWidth)}px)
              <input
                type="range"
                min={0}
                max={8}
                value={shape.borderWidth}
                onChange={(e) => edit({ shape: { ...shape, borderWidth: +e.target.value } })}
              />
            </label>
          </div>
          <label>
            برش هندسی گوشه ({num(shape.clip)}px)
            <input
              type="range"
              min={0}
              max={48}
              value={shape.clip}
              onChange={(e) => edit({ shape: { ...shape, clip: +e.target.value } })}
            />
          </label>
          <div className="ws-chip-row">
            <button
              type="button"
              className="ws-chip"
              aria-pressed={!!shape.hardShadow}
              onClick={() =>
                edit({
                  shape: {
                    ...shape,
                    hardShadow: shape.hardShadow ? null : { color: '#000000CC', x: 5, y: 5, blur: 0 },
                  },
                })
              }
            >
              سایه سخت (Hard Shadow)
            </button>
            <button
              type="button"
              className="ws-chip"
              aria-pressed={Array.isArray(shape.corners)}
              onClick={() =>
                edit({
                  shape: {
                    ...shape,
                    corners: shape.corners ? null : [c.radius, c.radius, 4, 4],
                  },
                })
              }
            >
              گوشه‌های نامتقارن
            </button>
          </div>
        </div>
      </details>

      {/* ===== ۸. عملیات حرفه‌ای: کپی استایل و اعمال به همه ===== */}
      <details className="ws-acc">
        <summary>
          <Copy size={15} />
          کپی و اعمال استایل
        </summary>
        <div className="ws-acc-body">
          <div className="ws-save-theme">
            <select value={copySource} onChange={(e) => setCopySource(e.target.value)}>
              {Array.from(registry.values())
                .filter((w: any) => w.id !== 'scene' && w.id !== widget.id)
                .map((w: any) => (
                  <option key={w.id} value={w.id}>{w.title}</option>
                ))}
            </select>
            <button type="button" className="ws-button" onClick={() => s.copyStyleFrom(copySource)}>
              کپی استایل
            </button>
          </div>
          {s.demo && <div className="ws-pair">
            <button
              type="button"
              className="ws-button"
              onClick={() => {
                if (confirm('استایل این ویجت روی همه ویجت‌های هم‌دسته اعمال شود؟ (اندازه و جایگاه محفوظ می‌ماند)'))
                  s.applyStyleToAll(true);
              }}
            >
              اعمال به هم‌دسته
            </button>
            <button
              type="button"
              className="ws-button"
              onClick={() => {
                if (confirm('استایل این ویجت روی همه ویجت‌ها اعمال شود؟ (اندازه و جایگاه محفوظ می‌ماند)'))
                  s.applyStyleToAll(false);
              }}
            >
              اعمال به همه ویجت‌ها
            </button>
          </div>}
        </div>
      </details>
    </div>
  );
}
