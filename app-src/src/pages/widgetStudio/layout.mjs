// Geometry is kept per orientation. Content and layer order are shared.
export function flipLayers(items, width, height) {
  return items.map((l) => {
    const { x, y, w, h, angle = 0, opacity = 100 } = l;
    const scale = Math.min(height / width, width / height);
    const nextW = Math.max(20, Math.round(w * scale)),
      nextH = Math.max(20, Math.round(h * scale));
    const other = l.other || {
      x: Math.round(((x + w / 2) * height) / width - nextW / 2),
      y: Math.round(((y + h / 2) * width) / height - nextH / 2),
      w: nextW,
      h: nextH,
      angle,
      opacity,
    };
    return { ...l, ...other, other: { x, y, w, h, angle, opacity } };
  });
}
export function alignLayers(items, selected, action, width, height) {
  const horizontal = ['left', 'right', 'x', 'spaceX'].includes(action);
  const coord = horizontal ? 'x' : 'y',
    size = horizontal ? 'w' : 'h';
  const list = selected.filter((i) => items[i] && !items[i].locked);
  const extent = horizontal ? width : height;
  const out = items.slice();
  if (action.startsWith('space')) {
    if (list.length < 3) return out;
    list.sort((a, b) => items[a][coord] - items[b][coord]);
    let cursor = items[list[0]][coord];
    const last = items[list[list.length - 1]];
    const gap =
      (last[coord] + last[size] - cursor - list.reduce((sum, i) => sum + items[i][size], 0)) /
      (list.length - 1);
    for (const i of list) {
      out[i] = { ...items[i], [coord]: Math.round(cursor) };
      cursor += items[i][size] + gap;
    }
  } else {
    const factor = ['left', 'top'].includes(action) ? 0 : ['right', 'bottom'].includes(action) ? 1 : 0.5;
    for (const i of list) out[i] = { ...items[i], [coord]: Math.round((extent - items[i][size]) * factor) };
  }
  return out;
}
export function snapDelta(pos, size, extent, delta, snap) {
  if (!snap) return Math.round(delta);
  const n = pos + delta;
  for (const target of [0, (extent - size) / 2, extent - size])
    if (Math.abs(target - n) <= 6) return Math.round(target - pos);
  return Math.round(n / 10) * 10 - pos;
}
