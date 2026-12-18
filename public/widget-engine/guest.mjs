import { attachPen, brushes } from './ink.mjs';
const $ = (v) => document.querySelector(v);
const token = location.hash.slice(1);
history.replaceState(null, '', location.pathname);
const status = $('[role=status]');
const select = $('select');
for (const brush of brushes) select.add(new Option(brush, brush));
let pending = Promise.resolve();
function send(line) {
  pending = pending
    .then(async () => {
      const res = await fetch('/api/widget-source/ink', {
        method: 'POST',
        credentials: 'omit',
        cache: 'no-store',
        headers: { Authorization: 'Ink ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(line),
      });
      status.textContent = res.ok
        ? 'فرستاده شد.'
        : res.status === 401
          ? 'لینک معتبر نیست یا زمان آن تمام شده است.'
          : res.status === 403
            ? 'اجازهٔ پاک کردن ندارید.'
            : 'ارسال نشد. دوباره تلاش کنید.';
    })
    .catch(() => (status.textContent = 'ارتباط برقرار نشد.'));
}
if (/^[a-zA-Z0-9_-]{43}$/.test(token)) {
  const pen = attachPen(
    $('canvas'),
    () => ({
      tool: select.value,
      color: $('[type=color]').value,
      thickness: +$('[type=range]').value,
      opacity: 0.8,
    }),
    send,
  );
  $('button').onclick = () => {
    if (confirm('همهٔ خطوط روی پخش پاک شوند؟')) pen.clear();
  };
} else status.textContent = 'لینک معتبر نیست یا زمان آن تمام شده است.';
