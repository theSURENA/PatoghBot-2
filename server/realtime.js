const { WebSocketServer } = require('ws');
const session = require('./session');

// One WebSocket per logged-in cockpit tab. Messages are pushed the moment the server knows about them.
const clients = new Set();

function attach(server) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    if (!req.url.startsWith('/ws')) return socket.destroy();
    const channelId = session.channelIdOf(req);
    if (!channelId) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      return socket.destroy();
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      const client = { ws, channelId, alive: true };
      clients.add(client);
      ws.on('pong', () => { client.alive = true; });
      ws.on('close', () => clients.delete(client));
      ws.on('error', () => clients.delete(client));
    });
  });

  setInterval(() => {
    for (const c of clients) {
      if (!c.alive) { c.ws.terminate(); clients.delete(c); continue; }
      c.alive = false;
      c.ws.ping();
    }
  }, 30e3).unref();
}

function publish(channelId, type, data) {
  const msg = JSON.stringify({ type, data, at: Date.now() });
  for (const c of clients) {
    if (c.channelId === channelId && c.ws.readyState === 1) c.ws.send(msg);
  }
}

module.exports = { attach, publish };
