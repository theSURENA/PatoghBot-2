import { flowFor } from '../../../../public/widget-flow/presets.mjs';
import { flows,flowSizes } from './chatFlowCatalog.mjs';
import React from 'react';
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
  const effectiveFlow = c.layout.chatFlow || (!c.theme.startsWith('art-') && c.layout.model ? 'original' : '');
  const chatFlow=flowFor(c.theme,effectiveFlow);
  const automatic = !effectiveFlow;
  const size=flowSizes[chatFlow]||((c.width===1200&&c.height===164)&&flowSizes.strip);
  const forcedSplit=['reply','label','strip','stack','tiles','splitcard','code'].includes(chatFlow);

  const fields = isGoal ? ['target', 'count'] : id === 'W09' || id === 'W38' ? ['limit'] : [];
  return (
    <div className="quick-setup">

      {(id==='W09'||id==='W38')&&<section className="wh-flow">
        <div className="wh-head"><strong>چیدمان و ورود پیام</strong>
          <button type="button" className="ws-link" aria-pressed={automatic} onClick={()=>s.edit({layout:{...c.layout,chatFlow:'',model:''}})}>خودکار</button>
        </div>
        <div role="group" aria-label="چیدمان و ورود پیام">
          {[...Object.keys(flows),'original'].map(k=><button type="button" key={k}
            aria-pressed={k==='original'?effectiveFlow==='original':!automatic&&chatFlow===k}
            onClick={()=>s.edit({layout:{...c.layout,chatFlow:k}})}>
            {k==='original'?'حالت قبلی':flows[k][0]}</button>)}
        </div>
        <small>{flows[chatFlow]?.[1]||'چیدمان اصلی تم'}</small>
        {size&&<div className="wh-head">
          <button type="button" aria-pressed={c.width===size.width&&c.height===size.height} onClick={()=>s.edit({width:size.width,height:size.height})}>{size.label} · <bdi dir="ltr">{size.width.toLocaleString('fa-IR',{useGrouping:false})} × {size.height.toLocaleString('fa-IR',{useGrouping:false})}</bdi></button>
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
      {['W09','W38'].includes(id)&&<button type="button" className="ws-toggle" role="switch" aria-checked={c.layout.showTitle!==false}
        onClick={()=>s.edit({layout:{...c.layout,showTitle:c.layout.showTitle===false}})}>نمایش عنوان چت<i/></button>}
      {id !== 'W01' && (!['W09','W38'].includes(id)||c.layout.showTitle!==false) && (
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
            {!c.theme.startsWith('art-')&&effectiveFlow==='original'&&<label>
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
              ['roles','نشان نقش‌ها'],
              ['highlightRole','برجسته کردن نقش ویژه'],
              ['newestFirst', 'پیام تازه در بالا'],
              ['separateLine', 'نام و پیام در دو سطر'],
            ] as const
          ).map(([field, label]) => (
            <button
              type="button"
              className="ws-toggle"
              role="switch"
              key={field}
              aria-checked={field==='separateLine'&&forcedSplit ? true : c.layout[field] === true}
              disabled={field==='separateLine'&&forcedSplit}
              title={field==='separateLine'&&forcedSplit?'این چیدمان نام و متن را جدا نمایش می‌دهد.':undefined}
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
                    options: { ...c.options, seconds, start: 0, elapsed: 0 },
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
              <option>ساعت هدف</option>
            </select>
          </label>
          {c.options.trigger === 'ساعت هدف' && (
            <label>ساعت هدف (۲۴ ساعته)
              <input value={c.options.clock} maxLength={5} placeholder="20:00"
                onChange={e=>s.edit({options:{...c.options,clock:e.target.value}})}/>
            </label>
          )}
          {c.options.trigger === 'دستی' && (
            <div className="ws-pair">
              <button className="ws-button" type="button" onClick={()=>s.edit({options:{...c.options,
                ...(c.options.start ? {elapsed:c.options.elapsed+Math.max(0,Math.floor((Date.now()-c.options.start)/1000)),start:0} : {start:Date.now()})}})}>
                {c.options.start?'مکث زمان‌سنج':c.options.elapsed?'ادامهٔ زمان‌سنج':'شروع زمان‌سنج'}
              </button>
              <button className="ws-button" type="button" onClick={()=>s.edit({options:{...c.options,start:0,elapsed:0}})}>بازنشانی زمان</button>
            </div>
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
    </div>
  );
}
