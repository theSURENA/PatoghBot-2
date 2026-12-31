import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Download,
  Layers,
  Palette,
  RefreshCw,
  Sparkles,
  Type,
  Upload,
} from 'lucide-react';
import {
  FONTS,
  FRAMES,
  PARTICLE_TEXTURES,
  TEXTURES,
  applyThemeToConfig,
  defaultModelFor,
  digits,
  ensureFont,
  getFontDef,
  fontWeight,
  modelsFor,
  registry,
  getTheme,
  type Config,
} from './registry';
import { Materials } from './Gallery';
import {GradientControls,HexColorControl,minimumContrast,readableText,stops} from './GradientControls';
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

export function AppearancePanel({ studio: s, section = 'appearance' }: { studio: Studio; section?: 'appearance' | 'layout' }) {
  const { draft: c, edit, widget } = s;
  const [newThemeName, setNewThemeName] = useState('');
  const [copySource, setCopySource] = useState('W01');
  const [themeError, setThemeError] = useState('');
  const themeFileRef = useRef<HTMLInputElement>(null);
  const [fontError,setFontError]=useState('');
  const fontRequest=useRef(0);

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
  const layout = c.layout || { direction:'rtl' as const, model: defaultModelFor(widget.id), density: 'normal' as const, flip: false, mediaPosition: 'start' as const, mediaSize: 1 };
  const shape = c.shape || { borderStyle: 'solid' as const, borderWidth: 1, corners: null, clip: 0, hardShadow: null };
  const typography = c.typography || { weight: 700, lineHeight: 1.5, letterSpacing: 0, align: 'start' as const, transform: 'none' as const, outline: false, shadow: true, textBg: false, fill: null, glow: null };

  const font=getFontDef(c.font);
  const weight=fontWeight(c.font,typography.weight);
  function selectFont(id:string,requested:number){
    const chosen=fontWeight(id,requested);
    edit({font:id,typography:{...typography,weight:chosen}});
    setFontError('');
    const request=++fontRequest.current;
    void ensureFont(id,document,chosen).then(ok=>{if(request===fontRequest.current&&!ok)setFontError('بارگیری قلم تأیید نشد؛ منبع پشتیبان فارسی نمایش داده می‌شود.');});
  }
  const bgGrad = c.backgroundGradient || { enabled: false, angle: 135, from: colors.background, to: colors.secondary };
  const progGrad = c.progressGradient || { enabled: false, angle: 90, from: colors.accent, to: colors.secondary };

  const widgetModels = c.theme.startsWith('art-')||widget.id.startsWith('W05')||['W09','W38'].includes(widget.id)?[]:modelsFor(widget.id);
  const meterWidget = widget.id.startsWith('W05')||['W19','W22','W35'].includes(widget.id);
  const textGrad = typography.fill || {enabled:false,angle:90,from:colors.text,to:colors.secondary};
  const roles = COLOR_ROLES.filter(([key]) =>
    ['background','text','accent'].includes(key) ||
    (key==='secondary'&&(c.theme.startsWith('art-')||c.theme.startsWith('studio-'))) ||
    (key==='progress'&&meterWidget&&!progGrad.enabled) ||
    (key==='glow'&&!!typography.glow));
  const bgStops=stops(c.style==='bare'?null:bgGrad,colors.background);
  const bgContrast = minimumContrast(bgStops,[colors.text]);
  const titleContrast = minimumContrast(bgStops,stops(textGrad,colors.text));
  const poorContrast=Math.min(bgContrast,titleContrast)<4.5;
  const num = (v: number) => digits(String(v), c.numerals);

  const updateColors = (patch: Partial<typeof colors>) => {
    const next = { ...colors, ...patch };
    edit({
      colors: next,
      ...(patch.background?{bgColor:patch.background}:{}),
      ...(patch.text?{textColor:patch.text}:{}),
      ...(patch.accent?{accent:patch.accent}:{}),
      ...(patch.glow&&typography.glow?{typography:{...typography,glow:{...typography.glow,color:patch.glow}}}:{}),
    });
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
      if(file.size>1048576)throw Error();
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

  if(section==='layout')return <div className="ws-pro-appearance">
      {/* ===== ۳. مدل چیدمان ===== */}
      <details className="ws-acc" open>
        <summary>
          <Layers size={15} />
          چیدمان داخل ویجت
        </summary>
        <div className="ws-acc-body">
          {widgetModels.length>0&&<div className="ws-model-grid">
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
          </div>}
          <label>جهت نوشته
            <select value={layout.direction||'rtl'} onChange={e=>edit({layout:{...layout,direction:e.target.value as 'rtl'|'ltr'|'auto'}})}>
              <option value="auto">خودکار بر اساس زبان</option>
              <option value="rtl">راست به چپ</option><option value="ltr">چپ به راست</option>
            </select>
          </label>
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
              قرینه‌سازی جهت
            </button>

          </div>
        </div>
      </details>

  </div>;

  return (
    <div className="ws-pro-appearance">
      {widget.id!=='scene'&&<Materials studio={s}/>}
      {/* ===== ۵. رنگ‌ها، گرادیان و کنتراست ===== */}
      <details className="ws-acc">
        <summary>
          <Palette size={15}/> رنگ‌ها و گرادیان
          {poorContrast && (
            <span className="ws-warn-dot" title="کنتراست یکی از جفت‌های رنگ پایین است">
              <AlertTriangle size={13} />
            </span>
          )}
        </summary>
        <div className="ws-acc-body">
          <div className="ws-contrast-bar">
            <span className={bgContrast < 4.5 ? 'is-low' : 'is-ok'}>متن/زمینه: {num(bgContrast)}:۱</span>
            {textGrad.enabled&&<span className={titleContrast<4.5?'is-low':'is-ok'}>عنوان: {num(titleContrast)}:۱</span>}
          </div>
          {poorContrast&&<div className="ws-gradient-note" role="status">در بعضی بخش‌های رنگی کنتراست پایین است؛ برای خوانایی بهتر رنگ‌ها را تنظیم کنید.
            <button type="button" className="ws-button" onClick={()=>updateColors({text:readableText(bgStops)})}>متن خواناتر</button>
          </div>}
          {(c.bgOpacity<1||c.style==='bare'||c.style==='glass'||(bgGrad.enabled&&[bgGrad.fromOpacity,bgGrad.middleOpacity,bgGrad.toOpacity].some(v=>v!==undefined&&v<100)))&&<small className="ws-gradient-note">خوانایی روی زمینهٔ شفاف به تصویر استریم هم بستگی دارد.</small>}
          <div className="ws-color-grid ws-hex-grid">
            {roles.map(([key,label])=><HexColorControl key={key} label={label} value={colors[key]} onChange={value=>updateColors({[key]:value})}/>)}
          </div>
          <div className="ws-pair">
            <button
              type="button"
              className="ws-button"
              disabled={!getTheme(c.theme)}
              onClick={() => updateColors(applyThemeToConfig(c,c.theme).colors)}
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
            {c.style!=='bare'&&<GradientControls label="پس‌زمینه" value={bgGrad} solid={colors.background}
              palette={[colors.background,colors.secondary,colors.accent]} onChange={backgroundGradient=>edit({backgroundGradient})}/>}
            {meterWidget&&<GradientControls label="پیشرفت" value={progGrad} solid={colors.progress}
              palette={[colors.accent,colors.secondary,colors.tertiary]} onChange={progressGradient=>edit({progressGradient})}
              note="در تم‌های تصویری، نقش‌ها و جزئیات ثابت طراحی حفظ می‌شوند."/>}
            {!['W09','W38','scene'].includes(widget.id)&&<GradientControls label="عنوان" value={textGrad} solid={colors.text}
              palette={[colors.text,colors.accent,colors.secondary]} onChange={fill=>edit({typography:{...typography,fill}})}/>}
          </div>
        </div>
      </details>

      {/* ===== ۶. تایپوگرافی ===== */}
      <details className="ws-acc">
        <summary>
          <Type size={15} />
          تایپوگرافی و فونت‌ها ({num(FONTS.length)})
        </summary>
        <div className="ws-acc-body">
          <label>
            قلم فارسی
            <select aria-label="قلم فارسی" value={font.id} onChange={e=>selectFont(e.target.value,weight)}>
              {FONTS.map(f=><option key={f.id} value={f.id}>{f.nameFa}</option>)}
            </select>
          </label>
          {c.font!==font.id&&c.font!=='Dastkhat'&&<><small>قلم قدیمی در فهرست فعلی نیست؛ نمایش با {font.nameFa} ادامه دارد.</small><button type="button" className="ws-chip" onClick={()=>selectFont(font.id,weight)}>جایگزینی با {font.nameFa}</button></>}
          {fontError&&<small role="alert">{fontError}</small>}
          <div className="ws-pair">
            <label>
              سبک قلم ({font.nameFa})
              <select aria-label="سبک قلم" value={weight} disabled={font.styles.length===1} onChange={e=>selectFont(font.id,+e.target.value)}>
                {font.styles.map(([w,label])=><option key={w} value={w}>{label}</option>)}
              </select>
            </label>
            <label>
              چینش
              <select
                value={typography.align}
                onChange={(e) => edit({ typography: { ...typography, align: e.target.value as any } })}
              >
                <option value="start">پیش‌فرض تم (شروع)</option>
                <option value="right">راست</option>
                <option value="center">وسط</option>
                <option value="left">چپ</option>
                <option value="end">پایان جهت نوشته (قدیمی)</option>
              </select>
            </label>
          </div>
          <div className="ws-pair">
            {(['faAlign','enAlign'] as const).map(key=><label key={key}>
              {key==='faAlign'?'چینش متن فارسی':'چینش متن انگلیسی'}
              <select aria-label={key==='faAlign'?'چینش متن فارسی':'چینش متن انگلیسی'} value={typography[key]||'default'} onChange={e=>edit({typography:{...typography,[key]:e.target.value}})}>
                <option value="default">مطابق چینش عمومی</option><option value="right">راست</option>
                <option value="center">وسط</option><option value="left">چپ</option>
              </select>
            </label>)}
          </div>
          <small>متن ترکیبی بر اساس نخستین حرف جهت‌دار چینش می‌شود؛ ترتیب حروف و اعداد تغییر نمی‌کند.</small>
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

      <details className="ws-acc"><summary><Sparkles/>نسخه‌های شخصی این مرورگر</summary>
        <div className="ws-acc-body">

          <p>الگوی ظاهری فقط در این مرورگر ذخیره می‌شود؛ برای ذخیرهٔ تنظیمات و خروجی OBS از دکمهٔ «ذخیرهٔ ویجت» بالای صفحه استفاده کنید.</p>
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
              ذخیرهٔ الگوی شخصی (محلی)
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

      {/* ===== ۴. قاب، بافت و ذرات ===== */}
      <details className="ws-acc">
        <summary>پیشرفته: قاب، بافت و تزئینات</summary>
        <div className="ws-acc-body">
          <div className="ws-pair">
            <label>
              قاب (Frame)
              <select
                value={frame.style}
                onChange={(e) => edit({ frame: { ...frame, style: e.target.value } })}
              >
                {FRAMES.filter(f=>['none','double','neon','hud',frame.style].includes(f.id)).map((f) => (
                  <option key={f.id} value={f.id}>{f.nameFa}</option>
                ))}
              </select>
            </label>
            <label>
              بافت (Texture)
              <select
                disabled={['art-desktop','art-curtain','art-record','art-slip'].includes(c.theme)}
                value={texture.style}
                onChange={(e) => edit({ texture: { ...texture, style: e.target.value } })}
              >
                {TEXTURES.filter(t=>['none','grain','scanlines','halftone','stars','snow',texture.style].includes(t.id)).map((t) => (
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
        </div>
      </details>

      {/* ===== ۷. شکل مدرن و سایه سخت ===== */}
      <details className="ws-acc">
        <summary>پیشرفته: شکل و برش گوشه‌ها</summary>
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
          {!c.theme.startsWith('art-')&&<label>
            برش هندسی گوشه ({num(shape.clip)}px)
            <input
              type="range"
              min={0}
              max={48}
              value={shape.clip}
              onChange={(e) => edit({ shape: { ...shape, clip: +e.target.value } })}
            />
          </label>}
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
            {!c.theme.startsWith('art-')&&<button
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
            </button>}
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
          <p>الگوی ظاهری فقط در این مرورگر ذخیره می‌شود؛ برای ذخیرهٔ تنظیمات و خروجی OBS از دکمهٔ «ذخیرهٔ ویجت» بالای صفحه استفاده کنید.</p>
          <div className="ws-save-theme">
            <select value={copySource} onChange={(e) => setCopySource(e.target.value)}>
              {Array.from(registry.values())
                .filter((w: any) => !['W24','W26','scene','W17e'].includes(w.id) && w.id !== widget.id)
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
