// Only display fields belong in this interface. The host link, account and
// adapter.raw stay outside the sandbox, including on the first render.
export function mountSandbox(
  container,
  { customJs = '', customCss = '', initialText = '', settings = {}, session = {}, onError, onAlert } = {},
) {
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.referrerPolicy = 'no-referrer';
  frame.title = 'نمایش کد سفارشی';
  frame.src = '/widget-engine/sandbox.html';
  Object.assign(frame.style, { width: '100%', height: '100%', border: '0', display: 'block' });

  // Use a new channel per mount. Other frames cannot forge errors or alerts
  // by sending window messages. An opaque receiver requires targetOrigin '*'.
  const { port1, port2 } = new MessageChannel();
  let closed = false;
  function destroy() {
    closed = true;
    clearTimeout(startup);
    port1.close();
    frame.remove();
  }
  const startup = setTimeout(() => {
    destroy();
    onError?.('نمایش کد سفارشی بارگذاری نشد.');
  }, 15000);
  port1.onmessage = ({ data }) => {
    if (closed) return;
    clearTimeout(startup);
    if (data.type === 'error') onError?.(data.message);
    if (data.type === 'alert') onAlert?.(data.alert);
  };
  frame.addEventListener(
    'load',
    () => {
      if (closed) return;
      const { startedAt, uptime, counters, goals } = session;
      frame.contentWindow.postMessage(
        {
          customJs,
          customCss,
          initialText,
          settings,
          session: { startedAt, uptime, counters, goals },
        },
        '*',
        [port2],
      );
    },
    { once: true },
  );
  container.append(frame);
  function setText(text) {
    if (!closed) port1.postMessage({ type: 'text', text });
  }
  return {
    destroy,
    setText,
    emit({ kind, at, actor, amount, months, count, message, reward, target, source }, text) {
      if (closed) return;
      if (text !== undefined) setText(text);
      if (!customJs) return;
      const { displayName, color, badges, tier } = actor ?? {};
      const { value, currency, convertedIrt } = amount ?? {};
      port1.postMessage({
        kind,
        at,
        months,
        count,
        message,
        reward,
        target,
        source,
        actor: { displayName, color, badges, tier },
        amount: amount && { value, currency, convertedIrt },
      });
    },
  };
}
