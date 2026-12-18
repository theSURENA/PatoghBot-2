// Restored minimal ES module stub (original file truncated during GitHub import)
export function attachPen(canvas, getOptions, onStroke) {
  const ctx = canvas.getContext('2d');
  let drawing = false;
  let points = [];

  const getPos = (e) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
  };

  const down = (e) => {
    drawing = true;
    points = [getPos(e)];
    if (ctx) {
      const opts = getOptions?.() || {};
      ctx.strokeStyle = opts.color || '#f5b544';
      ctx.lineWidth = Number(opts.width || 4);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
    }
  };

  const move = (e) => {
    if (!drawing) return;
    const p = getPos(e);
    points.push(p);
    if (ctx) {
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
  };

  const up = () => {
    if (!drawing) return;
    drawing = false;
    if (points.length > 1) {
      const opts = getOptions?.() || {};
      onStroke?.({ points, color: opts.color || '#f5b544', width: Number(opts.width || 4) });
    }
    points = [];
  };

  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);

  return {
    clear() {
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    },
    destroy() {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    },
  };
}
