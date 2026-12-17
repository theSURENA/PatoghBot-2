// Trusted UI and watchdog. No worker-supplied HTML or styles reach the DOM.
// CSS is parsed on a detached sheet with no fetches; only a few presentation
// properties on #output survive. In particular no filters, fonts or keyframes.
const output = document.getElementById('output');
function applyCss(css) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  for (const rule of sheet.cssRules) {
    if (rule.selectorText !== '#output') continue;
    for (const name of [
      'color',
      'background-color',
      'font-size',
      'font-weight',
      'text-align',
      'border-radius',
      'padding',
    ]) {
      const value = rule.style.getPropertyValue(name);
      if (value) output.style.setProperty(name, value);
    }
  }
}

addEventListener('message', function start({ source, data, ports: [host] }) {
  if (source !== parent || !host || parent === self) return;
  removeEventListener('message', start);
  const { customCss, customJs, initialText, session, settings } = data;
  applyCss(customCss.slice(0, 8192));
  function render(value) {
    if (typeof value === 'string') output.textContent = value.slice(0, 512);
  }
  render(initialText);
  if (!customJs) {
    host.onmessage = ({ data }) => render(data.text);
    host.postMessage({ type: 'ready' });
    return;
  }
  const url = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
  const worker = new Worker(url);
  URL.revokeObjectURL(url);
  const { port1: port, port2 } = new MessageChannel();
  const slow = 'کد سفارشی کند است و متوقف شد';
  let timer,
    watchdog,
    turn,
    busy = true,
    missed = 0;
  let lastAlert = -Infinity;
  const events = [];

  function stop(message) {
    clearTimeout(timer);
    clearTimeout(watchdog);
    worker.terminate();
    port.close();
    host.onmessage = null;
    output.removeAttribute('style');
    output.textContent = message;
    host.postMessage({ type: 'error', message });
    host.close();
  }

  function dispatch(type) {
    clearTimeout(timer);
    turn = type;
    busy = true;
    // If even one call hangs indefinitely, terminate it outside the worker.
    watchdog = setTimeout(() => stop(slow), 3 * 50);
    port.postMessage({ type, event: type === 'event' ? events.shift() : undefined });
  }

  host.onmessage = ({ data }) => {
    if (data.type === 'text') return render(data.text);
    if (events.length >= 50) return stop('رویدادهای کد سفارشی بیش از حد مجاز است.');
    events.push(data);
    if (!busy) dispatch('event');
  };
  worker.onerror = (event) => {
    event.preventDefault();
    stop('اجرای کد سفارشی ناموفق بود.');
  };
  port.onmessage = ({ data }) => {
    clearTimeout(watchdog);
    if (data.ready) {
      host.postMessage({ type: 'ready' });
      return dispatch('start');
    }
    if (data.error) {
      const line =
        Number.isSafeInteger(data.line) && data.line > 0 ? ' در خط ' + data.line.toLocaleString('fa-IR') : '';
      return stop('خطای کد سفارشی' + line + '، کد را بررسی کنید.');
    }
    if (turn === 'tick') missed = data.duration > 50 ? missed + 1 : 0;
    if (missed >= 3) return stop(slow);
    render(data.text);
    const message = data.alerts?.[0];
    if (typeof message === 'string' && performance.now() - lastAlert >= 3000) {
      lastAlert = performance.now();
      host.postMessage({
        type: 'alert',
        alert: { kind: 'custom', payload: { message: message.slice(0, 240) } },
      });
    }
    busy = false;
    if (events.length) dispatch('event');
    else if (data.ticking) timer = setTimeout(() => dispatch('tick'), 34);
    else timer = setTimeout(() => dispatch('ping'), 1000);
  };
  worker.postMessage({ customJs: customJs.slice(0, 16384), session, settings }, [port2]);
});
