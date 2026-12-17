const engine = require('./engine');
function start() {
  engine.recover();
  const cleanup = () =>
    require('../db')
      .prepare('DELETE FROM flow_audio WHERE created<?')
      .run(Date.now() - 300000);
  require('./actions');
  cleanup();
  setInterval(cleanup, 60000).unref();
  setInterval(() => {
    try {
      require('./triggers').timers();
    } catch {
      console.warn('flow clock failed');
    }
  }, 5000).unref();
  const triggers = require('./triggers');
  function pump() {
    try {
      for (let i = 0; i < 8; i++) if (!triggers.dispatchChat()) return;
      setImmediate(pump);
    } catch {
      console.warn('flow inbox failed');
    }
  }
  setInterval(pump, 250).unref();
  let active = 0;
  function drain() {
    while (active < 4) {
      active++;
      engine
        .tick(require('./actions'))
        .then((work) => {
          if (work) setImmediate(drain);
        })
        .catch(() => console.warn('flow worker failed'))
        .finally(() => active--);
    }
  }
  setInterval(drain, 500).unref();
}
module.exports = { start };
