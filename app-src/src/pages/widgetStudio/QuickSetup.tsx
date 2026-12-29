import { flows,flowFor } from '../../../../public/widget-flow/presets.mjs';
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
  const chatFlow=flowFor(c.theme,c.layout.chatFlow||(!c.theme.startsWith('art-')&&c.layout.model?'original':''));

  const fields = isGoal ? ['target', 'count'] : id === 'W09' || id === 'W38' ? ['limit'] : [];
  return (
    <div className="quick-setup">

      {(id==='W09'||id==='W38')&&<section className="wh-flow">
        <div className="wh-head"><strong>چیدمان و ورود پیام</strong>
          <button type="button" className="ws-link" aria-pressed={!c.layout.chatFlow} onClick={()=>s.edit({layout:{...c.layout,chatFlow:''}})}>خودکار</button>
        </div>
        <div role="group" aria-label="چیدمان و ورود پیام">
          {[...Object.keys(flows),'original'].map(k=><button type="button" key={k}
            aria-pressed={k==='original'?c.layout.chatFlow==='original':chatFlow===k}
            onClick={()=>s.edit({layout:{...c.layout,chatFlow:k}})}>
            {k==='original'?'حالت قبلی':flows[k][0]}</button>)}
        </div>
        <small>{flows[chatFlow]?.[1]||'چیدمان اصلی تم'}</small>
        {(chatFlow==='strip'||(c.width===1200&&c.height===164))&&<div className="wh-head">
          <button type="button" aria-pressed={c.width===1200&&c.height===164} onClick={()=>s.edit({width:1200,height:164})}>عریض · <bdi dir="ltr">۱۲۰۰ × ۱۶۴</bdi></button>
          <button type="button" onClick={()=>s.edit({width:s.defaults.width,height:s.defaults.height})}>ابعاد پیش‌فرض</button>
          <small>بعد از ذخیره، ابعاد منبع را در OBS هم تنظیم کن.</small>
        </div>}
      </section>}
      {(c.theme.startsWith('art-game-')||id==='W09'||id==='W38') && (
        <label>شدت حرکت
          <select value={c.layout.intensity||'standard'}
            onChange={e=>s.edit({layout:{...c.layout,intensity:e.target.value as NonNullable<Config['layout']>['intensity']}})}>
            <option value="clean">ساده</option><option value="standard">استاندارد</option>
            <option value="cinematic">سینمایی</option><option value="low">کم‌حرکت</option>
            <option value="static">ثابت</option>
          </select>
        </label>
      )}
      {id==='W01' && c.theme.startsWith('art-game-') && s.eventType==='donation' &&
        <label>تأکید بیشتر از مبلغ (هزار تومان)
          <input type="number" min={1} max={10000} value={c.layout.bigTip??500}
            onChange={e=>s.edit({layout:{...c.layout,bigTip:Math.min(10000,Math.max(1,+e.target.value))}})}/>
        </label>}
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
            {!c.theme.startsWith('art-')&&!c.layout.chatFlow&&<label>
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
          {<>
            <div className="ws-pair">
              {(['nameColor','badgeColor'] as const).map(field=><label key={field}>
                {field==='nameColor'?'رنگ نام':'رنگ نشان'}
                <input type="color" value={c.layout[field]||(field==='nameColor'?c.accent:c.colors.secondary)}
                  onChange={e=>s.edit({layout:{...c.layout,[field]:e.target.value}})}/>
              </label>)}
            </div>
            <label>فاصلهٔ پیام‌ها (پیکسل)
              <input type="range" min={0} max={32} value={c.layout.chatGap??10}
                onChange={e=>s.edit({layout:{...c.layout,chatGap:+e.target.value}})}/>
            </label>
            <button type="button" className="ws-toggle" role="switch" aria-checked={!!c.layout.noBubble}
              onClick={()=>s.edit({layout:{...c.layout,noBubble:!c.layout.noBubble}})}>بدون قاب پیام<i/></button>
          </>}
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
              ['hideBot','پنهان کردن ربات‌ها'],
              ['hideSystem','پنهان کردن پیام‌های سیستمی'],
              ['showTips','نمایش نام و مبلغ حمایت در چت مستقل'],
              ['hideLinks','پنهان کردن پیام‌های دارای لینک'],
              ['timestamps','ساعت پیام'],
              ['roles','نشان نقش‌ها'],
              ['highlightRole','برجسته کردن نقش ویژه'],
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
      {isGoal&&<div className="ws-pair">
        <button type="button" className="ws-toggle" role="switch" aria-checked={!!c.options.percent}
          onClick={()=>s.edit({options:{...c.options,percent:!c.options.percent}})}>درصد<i/></button>
        <button type="button" className="ws-toggle" role="switch" aria-checked={!!c.options.remaining}
          onClick={()=>s.edit({options:{...c.options,remaining:!c.options.remaining}})}>باقی‌مانده<i/></button>
      </div>}
      {isGoal && !c.theme.startsWith('art-') && !c.layout.instrument && (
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
