import React from 'react';
import { Palette } from 'lucide-react';
import { applyThemeToConfig, modelsFor, settings, type Config } from './registry';
import type { ScenePack } from './scenePacks';
import type { useStudio } from './useStudio';

type Studio = ReturnType<typeof useStudio>;

// A pack is a draft of ONE source. Never write to the channel's individual sources.
export function packDraft(pack: ScenePack): Partial<Config> {
  return {
    theme: pack.theme,
    width: 1920,
    height: 1080,
    layers: pack.items.map(({ kind, nameFa, model, ...rect }) => {
      const config = applyThemeToConfig(settings(kind), pack.theme);
      return {
        kind,
        preset: true,
        name: nameFa,
        ...rect,
        hidden: false,
        locked: false,
        group: 0,
        config: { ...config, layout: { ...config.layout, model } },
      };
    }),
  };
}
export function QuickSetup({ studio: s }: { studio: Studio }) {
  const c = s.draft,
    id = s.widget.id;
  const isGoal = id.startsWith('W05');
  const fields = isGoal ? ['target', 'count'] : id === 'W09' || id === 'W38' ? ['limit'] : [];
  return (
    <div className="quick-setup">

      {id !== 'W01' && (
        <label>
          عنوان روی تصویر
          <input value={c.title} maxLength={64} onChange={(e) => s.edit({ title: e.target.value })} />
        </label>
      )}
      {id === 'W00' && (
        <label>
          متن کوتاه
          <input value={c.subtitle} maxLength={100} onChange={(e) => s.edit({ subtitle: e.target.value })} />
        </label>
      )}
      {fields.map(
        (key) =>
          typeof c.options?.[key] === 'number' && (
            <label key={key}>
              {key === 'target' ? 'هدف' : key === 'count' ? 'اصلاح دستی' : 'تعداد پیام‌ها'}
              <input
                dir="ltr"
                inputMode="numeric"
                type="number"
                min={key === 'count' ? -1e12 : 1}
                max={key === 'limit' ? 30 : 1e12}
                value={c.options[key] ?? ''}
                onChange={(e) => s.edit({ options: { ...c.options, [key]: Number(e.target.value) } })}
              />
            </label>
          ),
      )}
      {(id === 'W09' || id === 'W38') && (
        <>
          <div className="ws-pair">
            {!c.theme.startsWith('art-')&&<label>
              قالب پیام‌ها
              <select
                value={c.layout.model}
                onChange={(e) => s.edit({ layout: { ...c.layout, model: e.target.value } })}
              >
                <option value="">هماهنگ با تم</option>
                {modelsFor(id).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nameFa}
                  </option>
                ))}
              </select>
            </label>}
            <label>
              پیشوند پیام
              <input
                maxLength={20}
                value={c.options.prefix}
                onChange={(e) => s.edit({ options: { ...c.options, prefix: e.target.value } })}
              />
            </label>
          </div>
          <label>ماندگاری پیام به ثانیه (صفر یعنی بدون محدودیت)
            <input type="number" min={0} max={600} value={c.layout.lifetime||0}
              onChange={e=>s.edit({layout:{...c.layout,lifetime:Math.min(600,Math.max(0,+e.target.value))}})}/>
          </label>
          <button
            type="button"
            className="ws-toggle"
            role="switch"
            aria-checked={!!c.options.hideCommands}
            onClick={() => s.edit({ options: { ...c.options, hideCommands: !c.options.hideCommands } })}
          >
            پنهان کردن فرمان‌ها
            <i />
          </button>
          {(
            [
              ['hideBot','پنهان کردن پیام پاتوق‌بات'],
              ['hideLinks','پنهان کردن پیام‌های دارای لینک'],
              ['timestamps','ساعت پیام'],
              ['roles','نشان مدیر'],
              ['hideAuthor', 'پنهان کردن نام فرستنده'],
              ['newestFirst', 'پیام تازه در بالا'],
              ['separateLine', 'نام و پیام در دو سطر'],
            ] as const
          ).map(([field, label]) => (
            <button
              type="button"
              className="ws-toggle"
              role="switch"
              key={field}
              aria-checked={c.layout[field] === true}
              onClick={() => s.edit({ layout: { ...c.layout, [field]: !c.layout[field] } })}
            >
              {label}
              <i />
            </button>
          ))}
        </>
      )}
      {id === 'W01' && c.rules?.[s.eventType] && (
        <label>
          متن رویداد
          <input
            value={c.rules[s.eventType].line1}
            maxLength={120}
            onChange={(e) =>
              s.edit({
                rules: { ...c.rules, [s.eventType]: { ...c.rules[s.eventType], line1: e.target.value } },
              })
            }
          />
        </label>
      )}
      {isGoal && !c.theme.startsWith('art-') && (
        <label>
          نمودار هدف
          <select
            value={c.layout.model}
            onChange={(e) => s.edit({ layout: { ...c.layout, model: e.target.value } })}
          >
            <option value="">هماهنگ با تم</option>
            {modelsFor(id).map((m) => (
              <option key={m.id} value={m.id}>
                {m.nameFa}
              </option>
            ))}
          </select>
        </label>
      )}
      {id === 'W17a' && (
        <>
          <label>
            مدت شمارش (ثانیه)
            <input
              type="number"
              dir="ltr"
              min={1}
              max={86400}
              inputMode="numeric"
              value={c.options.seconds || ''}
              onChange={(e) => s.edit({ options: { ...c.options, seconds: Number(e.target.value) } })}
            />
          </label>
          <div className="pb-segmented" role="group" aria-label="مدت شمارش">
            {[60, 300, 600, 900].map((seconds) => (
              <button
                type="button"
                key={seconds}
                aria-pressed={c.options.seconds === seconds}
                onClick={() =>
                  s.edit({
                    options: { ...c.options, seconds, start: 0, elapsed: 0, trigger: 'باز شدن منبع' },
                  })
                }
              >
                {(seconds / 60).toLocaleString('fa-IR')} دقیقه
              </button>
            ))}
          </div>
          <label>
            شروع شمارش
            <select
              value={c.options.trigger}
              onChange={(e) =>
                s.edit({ options: { ...c.options, trigger: e.target.value, elapsed: 0, start: 0 } })
              }
            >
              <option>باز شدن منبع</option>
              <option>دستی</option>
              {c.options.trigger === 'ساعت هدف' && <option>ساعت هدف</option>}
            </select>
          </label>
          {c.options.trigger === 'دستی' && (
            <button
              className="ws-button"
              type="button"
              onClick={() => s.edit({ options: { ...c.options, start: Date.now(), elapsed: 0 } })}
            >
              شروع مجدد از الان
            </button>
          )}
          <label>
            پایان شمارش
            <input
              value={c.options.finish}
              maxLength={90}
              onChange={(e) => s.edit({ options: { ...c.options, finish: e.target.value } })}
            />
          </label>
        </>
      )}
      <div className="ws-line ws-color-size">
        <label>
          <Palette />
          رنگ اصلی
          <input
            type="color"
            value={c.accent === 'inherit' ? c.colors?.accent || '#F5B544' : c.accent}
            onChange={(e) =>
              s.edit({
                accent: e.target.value,
                colors: { ...c.colors!, accent: e.target.value, progress: e.target.value },
                progressGradient: { ...c.progressGradient!, from: e.target.value },
              })
            }
          />
        </label>
        <label>
          اندازهٔ متن
          <input
            type="range"
            min={12}
            max={72}
            value={c.textSize}
            onChange={(e) => s.edit({ textSize: +e.target.value })}
          />
        </label>
      </div>
    </div>
  );
}
