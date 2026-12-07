const env = process.env;
const rawPublicUrl = String(env.PUBLIC_URL || '').trim().replace(/\/$/, '');
const publicUrl = /freemilk\.app$/i.test(rawPublicUrl) ? '' : rawPublicUrl;

const FULL_SCOPES = 'user:read channel:read channel:write chat:write events:subscribe moderation:chat_message:manage moderation:ban';
const BASIC_SCOPES = 'user:read channel:read channel:write chat:write events:subscribe';

module.exports = {
  port: Number(env.PORT) || 3000,
  // Uses configured PUBLIC_URL if explicitly set, otherwise request-derived origin in routes/QR.
  publicUrl,
  dbPath: env.DB_PATH || './data/patoghbot.db',
  adminKey: env.ADMIN_KEY || '',
  kick: {
    clientId: String(env.KICK_CLIENT_ID || '').trim(),
    clientSecret: String(env.KICK_CLIENT_SECRET || '').trim(),
    redirectUri: String(env.KICK_REDIRECT_URI || '').trim(),
    authUrl: 'https://id.kick.com/oauth/authorize',
    tokenUrl: 'https://id.kick.com/oauth/token',
    apiBase: 'https://api.kick.com',
    scopes: FULL_SCOPES,
    basicScopes: BASIC_SCOPES,
  },
  donofa: {
    base: 'https://api.donofa.ir',
    wsUrl: 'wss://ws.donofa.com/app/AF5Ed2JK',
  },
  telegram: {
    token: env.TELEGRAM_BOT_TOKEN || '',
  },
};
