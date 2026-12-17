// This file runs only in the sandbox worker. Hold the port, clock and loader
// in a private closure, separate from the script's global scope.
self.onmessage = ({ ports: [port], data: { customJs, settings, session } }) => {
  self.onmessage = null;
  const now = performance.now.bind(performance);
  const send = port.postMessage.bind(port);
  const load = importScripts.bind(self);
  const revoke = URL.revokeObjectURL.bind(URL);
  // Subworkers cannot be allowed to outlive the budget. The CSP on the
  // creator also applies to its blob worker and denies all connections.
  for (const name of [
    'Worker',
    'SharedWorker',
    'importScripts',
    'postMessage',
    'setInterval',
    'setTimeout',
    'requestAnimationFrame',
  ]) {
    for (let obj = self; obj; obj = Object.getPrototypeOf(obj)) {
      if (Object.hasOwn(obj, name)) delete obj[name];
    }
  }

  const counters = new Map(Object.entries(session.counters || {}));
  const get = (name) => Number(counters.get(name)) || 0;
  const listeners = [];
  let tick;
  let text;
  let alerts = [];
  self.Patogh = {
    session,
    settings: { get: () => settings },
    on(name, fn) {
      if (name === 'event' && typeof fn === 'function') listeners.push(fn);
    },
    counter: {
      get,
      increment: (name) => counters.set(name, get(name) + 1).get(name),
      reset: (name) => counters.set(name, 0).get(name),
    },
    alerts: {
      push({ kind, payload }) {
        if (kind === 'custom' && alerts.length < 3 && typeof payload?.message === 'string') {
          alerts.push(payload.message.slice(0, 240));
        }
      },
    },
    render: {
      tick(fn) {
        tick = typeof fn === 'function' ? fn : undefined;
      },
      text(value) {
        text = String(value).slice(0, 512);
      },
    },
  };

  const url = URL.createObjectURL(new Blob([customJs], { type: 'text/javascript' }));
  function report(error) {
    const line = String(error?.stack || '')
      .split(url + ':')[1]
      ?.split(':')[0];
    send({ error: true, line: Number(line) || 0 });
  }
  self.addEventListener('unhandledrejection', (event) => report(event.reason));

  async function run({ data }) {
    const start = now();
    try {
      if (data.type === 'start') {
        try {
          load(url);
        } finally {
          revoke(url);
        }
      } else if (data.type === 'tick') {
        await tick?.(start);
      } else if (data.type === 'event') {
        for (const listener of listeners) await listener(data.event);
      }
      // At most one reply per turn even if text() is called very often.
      send({ text, alerts, duration: now() - start, ticking: !!tick });
      text = undefined;
      alerts = [];
    } catch (error) {
      report(error);
    }
  }
  port.onmessage = run;
  send({ ready: true });
};
