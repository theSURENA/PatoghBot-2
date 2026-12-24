// Coordinates are integers on a fixed grid, independent of the device pixel ratio.
export const brushes = ['قلم', 'ماژیک', 'پیکان', 'دایره', 'ضربدر', 'پاک‌کن'];
export function validStroke(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  if (data.clear === true) return Object.keys(data).length === 1;
  const { tool, color, thickness, opacity, points } = data;
  return (
    Object.keys(data).length === 5 &&
    brushes.includes(tool) &&
    typeof color === 'string' &&
    /^#[0-9a-f]{6}$/i.test(color) &&
    Number.isInteger(thickness) &&
    thickness >= 1 &&
    thickness <= 48 &&
    Number.isFinite(opacity) &&
    opacity >= 0.05 &&
    opacity <= 1 &&
    Array.isArray(points) &&
    points.length >= 4 &&
    points.length <= 512 &&
    points.length % 2 === 0 &&
    points.every((v) => Number.isInteger(v) && v >= 0 && v <= 10000)
  );
}
function draw(ctx, line) {
  const { width, height } = ctx.canvas;
  const { tool, color, thickness, opacity, points } = line;
  const p = points.map((v, i) => (v * (i % 2 ? height : width)) / 10000);
  const [x, y] = p,
    [u, v] = p.slice(-2);
  const size = (thickness * Math.max(width, height)) / 1920;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.lineWidth = size * (tool === 'ماژیک' ? 4 : 1);
  ctx.strokeStyle = color;
  ctx.globalAlpha = tool === 'ماژیک' ? opacity * 0.5 : opacity;
  if (tool === 'پاک‌کن') {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = 1;
  }
  if (tool === 'دایره') {
    ctx.beginPath();
    ctx.ellipse((x + u) / 2, (y + v) / 2, Math.abs(u - x) / 2, Math.abs(v - y) / 2, 0, 0, 2 * Math.PI);
  } else if (tool === 'ضربدر') {
    ctx.lineTo(u, v);
    ctx.moveTo(x, v);
    ctx.lineTo(u, y);
  } else if (tool === 'پیکان') {
    ctx.lineTo(u, v);
    const a = Math.atan2(v - y, u - x);
    for (const b of [a + 0.5, a - 0.5]) {
      ctx.moveTo(u, v);
      ctx.lineTo(u - Math.cos(b) * size * 4, v - Math.sin(b) * size * 4);
    }
  } else for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.stroke();
  ctx.restore();
}
export function inkSurface(canvas) {
  const ctx = canvas.getContext('2d');
  let strokes = [],
    timer;
  function repaint() {
    clearTimeout(timer);
    const now = Date.now();
    strokes = strokes.filter((item) => !item.until || item.until > now);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let next = Infinity;
    for (const item of strokes) {
      draw(ctx, item.line);
      if (item.until) next = Math.min(next, item.until);
    }
    if (next !== Infinity) timer = setTimeout(repaint, next - now);
  }
  return function apply(line, fade = 0) {
    if (line.clear) strokes = [];
    else strokes = [...strokes.slice(-119), { line, until: fade ? Date.now() + fade * 1000 : 0 }];
    repaint();
  };
}
export function attachPen(canvas, settings, send) {
  const apply = inkSurface(canvas);
  const ctx = canvas.getContext('2d');
  const temp = document.createElement('canvas');
  temp.width = canvas.width;
  temp.height = canvas.height;
  let current, pointer;
  const point = (e) => {
    const r = canvas.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height].map((n) =>
      Math.round(Math.min(1, Math.max(0, n)) * 10000),
    );
  };
  canvas.onpointerdown = (e) => {
    if (current || e.button !== 0) return;
    const { tool, color, thickness, opacity } = settings();
    pointer = e.pointerId;
    canvas.setPointerCapture(pointer);
    temp.getContext('2d').clearRect(0, 0, temp.width, temp.height);
    temp.getContext('2d').drawImage(canvas, 0, 0);
    current = { tool, color, thickness, opacity, points: point(e) };
  };
  function move(e) {
    if (!current || pointer !== e.pointerId) return;
    if (current.points.length >= 512) current.points.splice(-2);
    current.points.push(...point(e));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(temp, 0, 0);
    draw(ctx, current);
  }
  canvas.onpointermove = move;
  canvas.onpointerup = (e) => {
    if (!current || pointer !== e.pointerId) return;
    move(e);
    const line = current;
    current = null;
    apply(line, settings().fadeAfter);
    send(line);
  };
  canvas.onpointercancel = () => {
    current = null;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(temp, 0, 0);
  };
  return {
    clear: () => {
      current = null;
      apply({ clear: true });
      send({ clear: true });
    },
    destroy: () => {
      canvas.onpointerdown = canvas.onpointermove = canvas.onpointerup = canvas.onpointercancel = null;
      apply({ clear: true });
    },
  };
}
