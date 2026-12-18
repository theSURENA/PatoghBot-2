import { flipLayers, alignLayers, snapDelta } from './layout.mjs';
import React, { useState, useRef, useEffect } from 'react';
import { requestApi } from '../../api/client';
import { registry, settings, digits, type Layer } from './registry';
import type { useStudio } from './useStudio';

type Studio = ReturnType<typeof useStudio>;
const sources = Array.from(registry.values()).filter((w: any) => w.id !== 'scene' && !w.legacy) as any[];
export function Scene({ studio: s }: { studio: Studio }) {
  const { draft: c, edit } = s,
    items = c.layers;
  const [kind, setKind] = useState('W05'),
    [index, pick] = useState(0),
    [snap, grid] = useState(true),
    [zoom, scale] = useState(100);
  const [selected, select] = useState<number[]>([]),
    [locked, ratio] = useState(true),
    [error, warn] = useState('');
  const canvas = useRef<HTMLDivElement>(null);
  const layer = items[index];
  const [clip, copy] = useState<Layer>();
  const [multiple, multi] = useState(false);
  const marquee = useRef<HTMLSpanElement>(null);
  const [dragged, drag] = useState<number | null>(null);
  const toggleIndex = (i: number) => {
    if (i !== index) select(selected.includes(i) ? selected.filter((j) => j !== i) : [...selected, i]);
  };
  function paste() {
    if (!clip || items.length >= 12) return;
    add({
      ...clip,
      group: 0,
      locked: false,
      x: Math.round((c.width - clip.w) / 2),
      y: Math.round((c.height - clip.h) / 2),
    });
  }
  function selectBox(e: React.PointerEvent<HTMLDivElement>) {
    if (e.target !== canvas.current) return;
    const area = canvas.current,
      rect = area.getBoundingClientRect();
    const x0 = e.clientX - rect.left,
      y0 = e.clientY - rect.top;
    const box = marquee.current;
    let indices: number[] = [];
    area.setPointerCapture(e.pointerId);
    area.onpointermove = (ev) => {
      const x1 = ev.clientX - rect.left,
        y1 = ev.clientY - rect.top;
      const x = Math.min(x0, x1),
        y = Math.min(y0, y1),
        w = Math.abs(x1 - x0),
        h = Math.abs(y1 - y0);
      Object.assign(box.style, {
        display: 'block',
        top: y + 'px',
        left: x + 'px',
        width: w + 'px',
        height: h + 'px',
      });
      indices = items.flatMap((l, i) =>
        (l.x / c.width) * rect.width <= x + w &&
        ((l.x + l.w) / c.width) * rect.width >= x &&
        (l.y / c.height) * rect.height <= y + h &&
        ((l.y + l.h) / c.height) * rect.height >= y
          ? [i]
          : [],
      );
    };
    area.onlostpointercapture = () => {
      box.style.display = 'none';
      area.onpointermove = null;
      area.onlostpointercapture = null;
      if (indices.length) pick(indices[0]);
      select(indices.slice(1));
    };
  }
  function reorder(from: number, to: number) {
    if (from === to || items[from]?.locked || !items[from]) return;
    const layers = items.slice();
    layers.splice(to, 0, ...layers.splice(from, 1));
    edit({ layers });
    choose(to);
  }

  const group = items
    .map((it, i) => (i === index || selected.includes(i) || (it.group && it.group === layer?.group) ? i : -1))
    .filter((i) => i >= 0);
  function change(patch: Partial<Layer>) {
    edit({ layers: items.map((l, i) => (i === index ? { ...l, ...patch } : l)) });
  }
  function choose(i: number) {
    pick(i);
    select([]);
  }
  function add(l: Layer) {
    if (items.length >= 12) return;
    edit({ layers: [...items, l] });
    choose(items.length);
  }
  async function insert() {
    const w = registry.get(kind);
    warn('');
    let config = settings(kind);
    if (!s.demo) {
      const result = await requestApi<any>('/api/widget-studio/' + kind, { cache: 'no-store' });
      if (result.data?.deletedAt) return warn('ابتدا ویجت حذف‌شده را بازیابی کنید.');
      if (result.data?.config) config = result.data.config;
      else if (result.status !== 404) return warn('خواندن تنظیمات ممکن نشد.');
    }
    const width = Math.min(c.width, config.width),
      height = Math.min(c.height, config.height);
    add({
      kind,
      name: w.title,
      config,
      x: Math.round((c.width - width) / 2),
      y: Math.round(Math.min(c.height - height, (c.height - height) / 2 + items.length * (height + 16))),
      w: width,
      h: height,
      locked: false,
      hidden: false,
      group: 0,
    });
  }
  function duplicate() {
    if (layer)
      add({
        ...layer,
        name: layer.name.slice(0, 45) + ' دوم',
        group: 0,
        locked: false,
        x: Math.min(c.width - 30, layer.x + 30),
        y: Math.min(c.height - 30, layer.y + 30),
      });
  }
  function remove() {
    if (!layer || layer.locked || (s.status?.connected && !confirm('این لایه روی استریم است. حذف شود؟')))
      return;
    edit({ layers: items.filter((_, i) => i !== index) });
    choose(0);
  }
  function groupLayers() {
    const id = selected.length ? Date.now() : 0;
    edit({ layers: items.map((l, i) => (group.includes(i) ? { ...l, group: id } : l)) });
    select([]);
  }
  function order(to: number) {
    reorder(index, to);
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select,dialog')) return;
      if (e.ctrlKey || e.metaKey) {
        if (s.busy || !['z', 'd', 'g', 'c', 'v'].includes(e.key.toLowerCase())) return;
        if (e.key === 'c' && window.getSelection()?.toString()) return;
        if (e.key === 'v' && !clip) return;
        e.preventDefault();
        if (e.key.toLowerCase() === 'z') s.undo(e.shiftKey);
        else if (e.key === 'c') copy(layer);
        else if (e.key === 'v') paste();
        else if (e.key === 'd') duplicate();
        else groupLayers();
      } else if (e.key === 'Delete') remove();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  function start(e: React.PointerEvent<HTMLButtonElement>, i: number) {
    if (e.shiftKey || multiple) {
      toggleIndex(i);
      return;
    }
    const moved = group.includes(i)
      ? group
      : items
          .map((v, j) => (j === i || (v.group && v.group === items[i].group) ? j : -1))
          .filter((j) => j >= 0);
    if (!group.includes(i)) choose(i);
    if (items[i].locked) return;
    const el = e.currentTarget,
      rect = canvas.current.getBoundingClientRect();
    el.setPointerCapture(e.pointerId);
    const origin = items[i];
    let dx = 0,
      dy = 0;
    el.onpointermove = (evt) => {
      dx = snapDelta(origin.x, origin.w, c.width, ((evt.clientX - e.clientX) / rect.width) * c.width, snap);
      dy = snapDelta(
        origin.y,
        origin.h,
        c.height,
        ((evt.clientY - e.clientY) / rect.height) * c.height,
        snap,
      );
      moved.forEach((j) => {
        if (!items[j].locked)
          (canvas.current.children[j] as HTMLElement).style.transform =
            'translate(' + (dx / c.width) * rect.width + 'px,' + (dy / c.height) * rect.height + 'px)';
      });
    };
    el.onlostpointercapture = () => {
      el.onpointermove = null;
      el.onlostpointercapture = null;
      moved.forEach((j) => {
        if (canvas.current?.children[j]) (canvas.current.children[j] as HTMLElement).style.transform = '';
      });
      if (dx || dy)
        edit({
          layers: items.map((l, j) =>
            !l.locked && moved.includes(j)
              ? {
                  ...l,
                  x: Math.min(c.width - 10, Math.max(10 - l.w, l.x + dx)),
                  y: Math.min(c.height - 10, Math.max(10 - l.h, l.y + dy)),
                }
              : l,
          ),
        });
    };
  }
  function resize(k: string, v: number) {
    const n = Math.max(k === 'w' || k === 'h' ? 20 : -3840, Math.min(3840, Math.round(v)));
    const patch: any = { [k]: n };
    if (locked && k === 'w') patch.h = Math.max(20, Math.min(3840, Math.round((n * layer.h) / layer.w)));
    if (locked && k === 'h') patch.w = Math.max(20, Math.min(3840, Math.round((n * layer.w) / layer.h)));
    change(patch);
  }
  function flip() {
    edit({
      width: c.height,
      height: c.width,
      layers: flipLayers(items, c.width, c.height),
    });
  }
  return (
    <>
      <div className="ws-pair">
        <button className="ws-button" onClick={flip}>
          {c.width > c.height ? 'چیدمان عمودی' : 'چیدمان افقی'}
        </button>
        <button className="ws-button" onClick={() => grid(!snap)}>
          شبکه {snap ? 'روشن' : 'خاموش'}
        </button>
      </div>
      <label>
        ویجت لایه
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          {sources.map((w) => (
            <option key={w.id} value={w.id}>
              {w.title}
            </option>
          ))}
        </select>
      </label>
      <button className="ws-button" disabled={items.length >= 12} onClick={insert}>
        افزودن لایه از تنظیمات ذخیره‌شده
      </button>
      <small>
        هر لایه تنظیمات ویجت تکی را در پخش دنبال می‌کند. جای آن را روی بوم بکشید. با نگه داشتن شیفت چند لایه
        انتخاب کنید.
      </small>
      {error && <p role="alert">{error}</p>}
      <div className="ws-canvas-wrap">
        <div
          ref={canvas}
          onPointerDown={selectBox}
          className="ws-canvas"
          dir="ltr"
          style={{
            aspectRatio: c.width + '/' + c.height,
            width: zoom + '%',
            backgroundSize: snap ? 1000 / c.width + '% ' + 1000 / c.height + '%' : '0 0',
          }}
        >
          {items.map((l, i) => (
            <button
              key={i}
              onPointerDown={(e) => start(e, i)}
              aria-pressed={group.includes(i)}
              style={{
                left: (l.x / c.width) * 100 + '%',
                top: (l.y / c.height) * 100 + '%',
                width: (l.w / c.width) * 100 + '%',
                height: (l.h / c.height) * 100 + '%',
                opacity: l.hidden ? 0.35 : Math.max(0.3, (l.opacity ?? 100) / 100),
                rotate: (l.angle ?? 0) + 'deg',
              }}
            >
              {l.name}
            </button>
          ))}
          <span className="ws-select-area" ref={marquee} />
        </div>
      </div>
      <label>
        بزرگ‌نمایی {digits(zoom)}٪
        <input type="range" min={25} max={200} value={zoom} onChange={(e) => scale(Number(e.target.value))} />
      </label>
      {items.length > 0 && (
        <>
          <button className="ws-button" aria-pressed={multiple} onClick={() => multi(!multiple)}>
            {multiple ? 'پایان انتخاب چندتایی' : 'انتخاب چند لایه'} · {digits(group.length)}
          </button>
          <div className="ws-layer-list">
            {items.map((l, i) => (
              <button
                className="ws-button"
                key={i}
                draggable={!l.locked}
                aria-pressed={group.includes(i)}
                onDragStart={() => drag(i)}
                onDragEnd={() => drag(null)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragged !== null) reorder(dragged, i);
                  drag(null);
                }}
                onClick={(e) => (e.shiftKey || multiple ? toggleIndex(i) : choose(i))}
              >
                {digits(i + 1)} · {l.name}
                {l.locked ? ' · قفل' : ''}
                {l.hidden ? ' · پنهان' : ''}
              </button>
            ))}
          </div>
          <details>
            <summary>هم‌ترازی روی بوم</summary>
            <div className="ws-pair">
              {Object.entries({
                left: 'چپ',
                x: 'وسط افقی',
                right: 'راست',
                top: 'بالا',
                y: 'وسط عمودی',
                bottom: 'پایین',
                spaceX: 'فاصلهٔ افقی',
                spaceY: 'فاصلهٔ عمودی',
              }).map(([action, label]) => (
                <button
                  key={action}
                  className="ws-button"
                  disabled={action.startsWith('space') && group.length < 3}
                  onClick={() => edit({ layers: alignLayers(items, group, action, c.width, c.height) })}
                >
                  {label}
                </button>
              ))}
            </div>
          </details>
        </>
      )}
      {clip && (
        <button className="ws-button" onClick={paste} disabled={items.length >= 12}>
          چسباندن {clip.name}
        </button>
      )}
      {layer && (
        <>
          <label>
            لایه‌ها
            <select aria-label="لایه‌ها" value={index} onChange={(e) => choose(Number(e.target.value))}>
              {items.map((l, i) => (
                <option key={i} value={i}>
                  {digits(i + 1)} · {l.name}
                  {l.locked ? ' (قفل)' : ''}
                </option>
              ))}
            </select>
          </label>
          <label>
            نام لایه
            <input maxLength={50} value={layer.name} onChange={(e) => change({ name: e.target.value })} />
          </label>
          <div className="ws-pair">
            <button className="ws-button" onClick={() => change({ locked: !layer.locked })}>
              {layer.locked ? 'باز کردن قفل' : 'قفل لایه'}
            </button>
            <button className="ws-button" onClick={() => change({ hidden: !layer.hidden })}>
              {layer.hidden ? 'نمایش' : 'پنهان کردن'}
            </button>
            {['x', 'y', 'w', 'h'].map((k, i) => (
              <label key={k}>
                {['افقی', 'عمودی', 'عرض', 'ارتفاع'][i]}
                <input
                  dir="ltr"
                  disabled={layer.locked}
                  type="number"
                  value={layer[k]}
                  onChange={(e) => resize(k, Number(e.target.value))}
                />
              </label>
            ))}
            <button className="ws-button" onClick={() => ratio(!locked)}>
              {locked ? 'نسبت ثابت' : 'نسبت آزاد'}
            </button>
            <button
              className="ws-button"
              disabled={layer.locked}
              onClick={() => change({ w: layer.config.width, h: layer.config.height })}
            >
              اندازهٔ اصلی
            </button>
            <button
              className="ws-button"
              disabled={layer.locked || index === items.length - 1}
              onClick={() => order(index + 1)}
            >
              جلوتر
            </button>
            <button className="ws-button" disabled={layer.locked || !index} onClick={() => order(index - 1)}>
              عقب‌تر
            </button>
            <label>
              زاویه
              <input
                type="number"
                min={-180}
                max={180}
                disabled={layer.locked}
                value={layer.angle ?? 0}
                onChange={(e) =>
                  change({ angle: Math.round(Math.min(180, Math.max(-180, +e.target.value))) })
                }
              />
            </label>
            <label>
              کدری {digits(layer.opacity ?? 100)}٪
              <input
                type="range"
                disabled={layer.locked}
                min={0}
                max={100}
                value={layer.opacity ?? 100}
                onChange={(e) => change({ opacity: Number(e.target.value) })}
              />
            </label>
            <button
              className="ws-button"
              disabled={layer.locked || index === items.length - 1}
              onClick={() => order(items.length - 1)}
            >
              بالاترین
            </button>
            <button className="ws-button" disabled={layer.locked || !index} onClick={() => order(0)}>
              پایین‌ترین
            </button>
            <button className="ws-button" onClick={() => copy(layer)}>
              کپی لایه
            </button>
            <button className="ws-button" onClick={duplicate}>
              تکثیر
            </button>
            <button className="ws-button" disabled={layer.locked} onClick={remove}>
              حذف لایه
            </button>
            <button className="ws-button" onClick={groupLayers}>
              {selected.length ? 'گروه‌بندی' : 'جداسازی گروه'}
            </button>
            <button
              className="ws-button"
              onClick={() =>
                edit({
                  layers: items.map((l, i) =>
                    group.includes(i) && !l.locked ? { ...l, x: Math.round((c.width - l.w) / 2) } : l,
                  ),
                })
              }
            >
              وسط‌چین
            </button>
          </div>
        </>
      )}
    </>
  );
}
