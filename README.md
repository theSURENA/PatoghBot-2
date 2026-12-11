# PatoghBot / پاتوق‌بات

> A Persian-language bot and live cockpit for Kick streamers — an alternative to BotRix and KickBot, built for Persian-speaking channels.
>
> **Live site:** <https://patoghbot-2.fly.dev>
> **Kick bot:** [PATOGHbot](https://kick.com/PATOGHbot) (moderate it with `/mod PATOGHbot`)
> **Telegram bot:** [@PatoghKickBot](https://t.me/PatoghKickBot)
>
> **Persian version of this document:** [README-fa.md](README-fa.md)

PatoghBot (پاتوق‌بات, "the hangout bot") is a streamer bot for [Kick](https://kick.com) channels, with a Persian (Farsi) interface and a Persian-speaking chat bot. A streamer connects their Kick channel once, moderates the bot in chat, and gets a live cockpit: the channel's chat with badges and emotes, built-in commands, points and loyalty, raffles and polls, donation goals via Donofa, and control from Telegram — all in Persian, right-to-left.

The project started on 2026-12-05. It is in **active development** (status as of 2026-12-11 — see [Project status](#project-status)). This document is a complete reference for the project: what it is, what is built, what is planned, how it is put together, and what is still open. It is kept separate from the live site on purpose, so that anyone (or any AI) reading the repository files can understand the project without opening the site.

---

## Table of contents

- [What it does](#what-it-does)
- [How it works (3 steps)](#how-it-works-3-steps)
- [Features](#features)
- [Command reference](#command-reference)
  - [Kick chat commands](#kick-chat-commands)
  - [Telegram commands](#telegram-commands)
- [Plans](#plans)
- [Architecture](#architecture)
- [Configuration (environment variables)](#configuration-environment-variables)
- [Project status](#project-status)
- [Known open issues](#known-open-issues)
- [Roadmap](#roadmap)
- [Security notes](#security-notes)
- [Links](#links)

---

## What it does

PatoghBot is two things at once:

1. **A chat bot** that lives in a Kick channel's chat. It answers commands (weather, exchange rates, gold price, time and date, points, stream status), runs raffles and polls, tracks points, XP, streaks and watch time, and can thank donors and welcome viewers — in Persian.
2. **A live cockpit (dashboard)** where the streamer sees the chat as the biggest panel, plus the donation goal, stream status, category and title controls, timers, custom commands, moderators, and reports — and can control the bot from Telegram through a Mini App cockpit.

Design priorities, in order:

- **The chat is the most important part of the dashboard.** It is the biggest panel and must be large and readable.
- **Complete, not a demo.** The product must actually replace BotRix for a Persian streamer, including watch time, points, and donations.
- **Server-side, no VPN for PatoghBot itself.** All calls to Kick, Telegram, Donofa and AI models run from the server, so the bot, songs, TTS and donations work server-side without a VPN. Honest limit: Kick and Telegram are filtered in Iran, so anything the streamer's own browser opens directly to Kick or Telegram still needs a VPN. The site never claims "everything works without a VPN".
- **No invented numbers.** Every number shown comes from Kick, Donofa, or the product's own database. An unsure answer is silence or "I don't know", never a guess.
- **Persian first.** Interface, bot replies and documentation are Persian, RTL. Greetings use «درود», not «سلام».

---

## How it works (3 steps)

1. **Log in with Kick (or QR).** The streamer logs in on the site with their Kick account, or scans a QR code from their phone so the desktop logs in without a VPN. One complete connection, once: a single Kick login that requests all needed scopes at once, with tokens stored in persistent storage and refreshed automatically. The streamer should never be asked to reconnect.
2. **Moderate the bot.** In their own channel's chat, the streamer sends `/mod PATOGHbot`, and enters the channel's `chatroom_id` manually in the connections page (Kick's official API does not expose it). The bot then answers commands in chat.
3. **Complete the connections wizard.** A 4-step wizard checks Kick, the bot, Telegram (private chat or mods group) and the Donofa key, with live status for each.

Moderators of other channels can also use the cockpit in **moderator mode**: a list of channels where the logged-in user is a moderator, one click to enter that channel's cockpit with limited rights, without reconnecting each time.

---

## Features

Status labels: ✅ Built · 🟡 Partial / in progress · 🔜 Coming soon. A feature is only marked Built when it works on the live site; anything uncertain is marked Coming soon.

### Cockpit and dashboard

| Feature | Status |
|---|---|
| Live cockpit: chat as the biggest panel, badges (streamer, mod, VIP, sub, gift-sub, OG, bot), Kick emotes, emote picker, pin, reply, message filters, look/control modes | ✅ Built |
| Dashboard: overview, reports, commands, timers, moderators, OBS alerts | ✅ Built |
| AI support chat and notifications (bell beside the streamer name; admin can send messages to streamers) | ✅ Built |
| Login hub: Kick login, QR login (scan with phone, desktop logs in), and moderator login | ✅ Built |
| Persistent login (no re-login on every visit; account name and avatar shown instead of a "connect with Kick" button) | ✅ Built |
| Full dashboard stats: followers, viewers, chat activity, donations, points, watch time, recent events, connection-status card | 🟡 Partial — in progress |
| Social-links settings: streamer enters Instagram / X / Telegram / YouTube IDs; the site auto-creates `!insta`, `!x`, `!تلگرام`, `!یوتیوب` commands and shows those pages' follower counts on the dashboard when available (never invented numbers) | ✅ Built |
| Moderator mode for other streamers' channels (list of channels where you are a moderator, one-click entry) | ✅ Built |
| "Patogh-e-Hooshmand" (پاتوق باهوش, "Smart Patogh") teaser section: a "coming soon" page with a looping animation of a robot working, for the future AI section | ✅ Built (teaser) |
| Admin panel (owner-only `/admin`: streamers, plans, feature flags, health, announcements, AI-support knowledge base) | 🔜 Coming soon |
| Custom logo (chat bubble + play triangle, Persian «پ» as the tail, lime `#B5F23D` on near-black `#0B0D10`) | 🔜 Coming soon |

### Chat bot

| Feature | Status |
|---|---|
| Info commands: weather, rates, gold, time, date | ✅ Built |
| Points, XP, levels, shop, streaks, tickets, watch time, public watch page, leaderboards | ✅ Built |
| Raffle (`!شرکت`) and poll (`!رای`) in chat | ✅ Built |
| Custom commands and timers (dashboard-managed, per-channel toggles) | 🟡 Partial — management in the dashboard is inconsistent |
| Song requests (`!play`, `!song`, `!queue`, `!skip`) with a streamer playlist | 🔜 Coming soon — deferred |
| Moderation in chat: pin, delete, timeout, ban | 🟡 Partial — moderation scopes are being enabled in the Kick developer portal; until then ban/timeout actions may fail |
| Donofa goal display (goal ring/bar, latest donations) and live donation alerts — Donofa v2 API, realtime WebSocket with REST polling only as fallback; the streamer enters only the bare API key (the server adds the `Api ` prefix itself) | ✅ Built |
| TTS (text-to-speech) | 🔜 Coming soon — deferred |
| Clip creation (`!clip`) — Kick has no official VOD/clip API, so this needs the project's own server-side stream recording; the most expensive part of the product | 🔜 Coming soon — deferred |
| Viewer voice messages (Telegram voice → OBS, mod-approved) | 🔜 Coming soon |
| Duel and chat games, predictions with points (`!bet`) | 🔜 Coming soon |
| AI chat (Ultra plan) | 🔜 Coming soon — AI is deferred; the first build is fully rule-based |

### Telegram

| Feature | Status |
|---|---|
| Telegram bot [@PatoghKickBot](https://t.me/PatoghKickBot) with 18 commands (see below) | ✅ Built (menu set; whether each command answers depends on the bot code) |
| Telegram Mini App cockpit: hidden page, opened only from the Telegram bot's Mini App button; mobile-first live cockpit (chat, donations + goal, stream status, quick actions) with Telegram theme colours and dark mode | ✅ Built |
| Night/week reports to the streamer's Telegram DM | 🟡 Partial |
| AI support: help chat on the site and inside [@PatoghKickBot](https://t.me/PatoghKickBot) (`/help`), grounded in the guide/FAQ/command list, never invents prices or features | ✅ Built |

### OBS

| Feature | Status |
|---|---|
| Public overlays as OBS Browser Sources: donation goal bar, chat on screen, follow/donate/sub/gift alerts, live event feed (per-channel read-only display token, from PatoghBot's own domain) | ✅ Built |
| Private streamer-only monitor in OBS: an OBS Custom Browser Dock (a panel inside OBS itself), activated by a private link. It is **never** in the stream output — only the streamer sees it. Compact readable chat, viewer count, live category, title, donation goal, and the streamer can send chat from the dock as themselves | ✅ Built |
| OBS control from the cockpit via obs-websocket (scene/source/mute) | 🔜 Coming soon (after overlays) |
| Native OBS plugin | ❌ Not planned — Browser Sources and docks cover it |

### What is NOT in version 1

AI chat and language-model replies, streamer voice cloning, Twitch/YouTube support, heavy graphical chat games (slots/roulette visuals), a native mobile app, foreign card donations and Stripe. OBS comes before Ultra; Ultra is not on the plan for now.

---

## Command reference

Commands are per-channel: each can be toggled on/off, and access can be limited (everyone / subs / VIP / mods / streamer). A disabled command gets no reply and no explanation. Persian and English forms of one action share one logic, not two implementations. No two bots in one channel should fight over one command — in Parham's channel, for example, `!so` and `!sr` belong to BotRix, so PatoghBot does not answer them.

### Kick chat commands

Built-in commands, as listed in the live guide (docs) on 2026-12-09:

| Group | Commands |
|---|---|
| Market, weather, time | `!دلار` / `!usd`, `!یورو` / `!eur`, `!ارز`, `!سکه` / `!طلا`, `!هوا [شهر]`, `!ساعت`, `!تاریخ` |
| General and help | `!راهنما` / `!help` / `!دستورات` |
| Stream | `!عنوان` / `!title`, `!کتگوری` / `!category`, `!بیننده` / `!viewers`, `!uptime` |
| Loyalty and leaderboard | `!امتیاز`, `!سطح` / `!level`, `!xp`, `!استریک` / `!streak`, `!بلیت` / `!tickets`, `!تماشا` / `!watchtime`, `!top`, `!topxp`, `!topstreak`, `!topwatchtime`, `!give @user amount`, `!فروشگاه` / `!shop`, `!خرید number` / `!buy` |
| Fun | `!8ball`, `!جوک` / `!joke`, `!معما` |
| Raffle and poll | `!شرکت` (join a raffle), `!رای number` (vote in a poll) |
| Social links (planned) | `!اینستا` / `!insta`, `!ایکس` / `!x`, `!تلگرام`, `!یوتیوب` — auto-created from the streamer's social IDs |

Commands defined in the full product spec (§12) that are planned or partial, not all live yet: `!commands`, `!followage`, `!followers`, `!lurk`, `!socials`, `!links`, `!schedule`, `!discord`, `!game`, `!joinq` / `!leaveq` / `!posq` / `!queue` / `!openq` / `!closeq` / `!nextq` (game queue), `!play` / `!sr` / `!song` / `!skip` / `!wrongsong` / `!playstop` (music), `!tts`, `!clip`, `!bet`, `!poll`, `!enter`, `!duel`, `!rps`, `!guess`, `!so` / `!shoutout`, `!addcom` / `!editcom` / `!delcom` (custom commands from chat), `!points add` / `!points remove`, `!timer`, `!permit`, and the owner-control pattern `!دستور …` (silence, speak, say text, restart, full stop) and `!استاپ` (restart + self-diagnosis). The category picker uses name-only preset cards with search, favourites and most-used suggestions, max three clicks, confirm inline — no images.

### Telegram commands

The 18 commands on [@PatoghKickBot](https://t.me/PatoghKickBot), set 2026-12-09 (Persian descriptions):

| Command | Purpose |
|---|---|
| `/start` | Start and connect |
| `/help` | Guide and command list |
| `/live` | Live stream status |
| `/title` | Stream title |
| `/category` | Stream category |
| `/chat` | Live chat |
| `/addsong` | Add a song |
| `/queue` | Song queue |
| `/skip` | Skip a song |
| `/top` | Top chatters |
| `/watch` | Watch time |
| `/report` | Stream report |
| `/week` | Weekly report |
| `/status` | Bot, stream and connection status |
| `/say` | Send a message in Kick chat |
| `/delete` | Delete a message |
| `/pause` | Pause the bot temporarily |
| `/resume` | Resume the bot |
| `/stats` | Stream statistics |

Whether each Telegram command actually answers depends on the bot's server code, not on the menu setting. Management commands are accepted only from the admin chat defined in the configuration; other Telegram users are rejected for management commands and the attempt is logged.

---

## Plans

Three plans were decided on 2026-12-05: **Free / Pro / Ultra**. **Ultra is the only plan with AI**, and Ultra's launch is deferred: the launch is **Free + Pro only**; Ultra comes later, after the site is up and some time has passed.

- **Free** — Kick + QR login, live cockpit with chat/badges/emotes, basic info commands, donation goal display, basic dashboard and simple reports, moderator login, bot on/off and free-command toggles, basic OBS widgets, basic AI support. (Proposed split, awaiting final approval.)
- **Pro** — everything in Free, plus Telegram bot and Mini App cockpit, song requests and streamer playlist, TTS and redeem sounds, points/shop/XP/streaks, watch time and leaderboards with Top Chatter badge, fun and game commands with unlimited custom commands, timers and auto messages, full detailed reports and a weekly Telegram report, full OBS alerts and OBS control, full Donofa, unlimited moderators and roles, priority support. (Proposed split, awaiting final approval.)
- **Ultra** — AI chat, auto title/category. Deferred.

**Prices are not decided.** No price is stated anywhere in this document on purpose. Any price shown on the live site is a placeholder invented by an earlier builder and must not be treated as real. Prices and the exact Free/Pro feature split are decided one by one by the product owner.

AI cost notes (checked 2026-12-05, for the future Ultra plan): Gemini 2.5 Flash costs $0.30 input / $2.50 output per 1M tokens; Groq `gpt-oss-120b` is free at 30 requests/min, 1,000 requests/day, 200k tokens/day, and paid at $0.15 / $0.60 per 1M tokens. A small channel (~400 LLM replies a night) costs about $0 on free tiers; a large channel (~2,160 replies a night) costs about $10/month on Groq paid or about $25/month on Gemini. That is why a large-channel plan or a usage cap will be needed before Ultra launches.

---

## Architecture

### Live build

- **This repository is the live build.** The live site is <https://patoghbot-2.fly.dev>, hosted on Fly.io (region `fra`) on an always-on machine, with auto-deploy on every push to `main` via GitHub Actions. There is no final custom domain yet.

### Stack

- **Node.js application** (Express), hosted on Fly.io (region `fra`, always-on machine); every push to `main` auto-deploys via GitHub Actions.
- **Kick:** official public API at `api.kick.com/public/v1`, OAuth 2.1 with PKCE at `id.kick.com`. Redirect URI `https://patoghbot-2.fly.dev/auth/kick/callback`, webhook `https://patoghbot-2.fly.dev/webhooks/kick`. Scopes: `user:read`, `channel:read`, `channel:write`, `chat:write`, `events:subscribe`; moderation scopes (`moderation:ban`, `moderation:chat_message:manage`) are being enabled in the Kick developer portal — until then ban/timeout actions may fail. Chat is received via Centrifugo realtime plus `chat.message.sent` webhooks (Ed25519 signature verification, dedupe); the streamer enters the `chatroom_id` manually in the connections page because Kick's official API does not expose it. Chat is sent with `POST /public/v1/chat` using the bot account's own token — command replies only ever come from the PATOGHbot account. Categories: `GET /public/v2/categories` (no auth), change via `PATCH /public/v1/channels` with `category_id` (needs `channel:write`). Kick has no official watch-time endpoint (watch time is tracked bot-side from chat presence) and no official VOD/clip endpoint.
- **Donofa:** API v2. Iran base `https://api.donofa.ir`, global base `https://api.donofa.com`. Authentication on every HTTP endpoint: header `Authorization: Api <API_KEY>`, server-side only, never in client code. Endpoints: `GET /api/v2/goals`, `GET /api/v2/goals/default`, `GET /api/v2/donates`, `GET /api/v2/donates/last`, `GET /api/v2/donates/top`. Live donations over WebSocket `wss://ws.donofa.com/app/AF5Ed2JK` (Laravel Reverb/Pusher), channel `user.<API_KEY>`, events `.donate.created`, `.goal.updated`, `.goal.completed`, `.timer.updated`, `.tts.created`. Errors: 401 = invalid key, 403 = plan limit or another user's goal, 404 = no goal exists, 422 = validation, 429 = rate limit. Each streamer supplies their own Donofa API key. Realtime WebSocket with REST polling only as fallback. The streamer enters only the bare API key in the connections page; the server adds the `Api ` prefix itself when sending the Authorization header.
- **Telegram:** bot [@PatoghKickBot](https://t.me/PatoghKickBot) (ID 9249475872). The Mini App cockpit is a hidden page (`/cockpit-tg.html`): no link anywhere on the site, opened only from the Telegram bot's Mini App button. Auth via Telegram WebApp `initData` validated server-side with the bot token (HMAC-SHA256 + fresh `auth_date`); direct browser access is rejected with a clear message and no data. The Mini App opens the streamer's own linked channel; linked moderators get limited rights.
- **Database:** SQLite via `better-sqlite3` on a persistent Fly volume mounted at `/app/data` (`DB_PATH=/app/data/patoghbot.db`). Data, tokens, sessions and settings survive restarts and deploys — after any deploy, no streamer redoes their connections (the no-reset rule).
- **OAuth state:** the `state` and PKCE verifier are carried in a signed `pb_oauth` cookie (HMAC-SHA256, 10-minute life).
- **Layers (target architecture):** Kick connection, Donofa connection, Telegram connection, data, commands (each command a module with name, access level, cooldown and test), moderation, points/loyalty, and a message queue — all separated, so changing one API means changing one layer. Per-channel data is fully isolated: no channel ever sees another channel's data.
- **Support is AI-only.** There is no human support team planned; support is an AI help chat on the site and inside the Telegram bot, grounded in the guide, FAQ and command list. It never invents prices, features or commands, and says "I don't know" when unsure.

### Identity and brand

- Product name: PatoghBot / پاتوق‌بات (not fully confirmed; alternatives considered: ToghBot, PatogBot).
- Kick bot username: **PATOGHbot**. Telegram: **@PatoghKickBot** (the name @PatoghBot was already taken).
- Logo (specified, not yet built): chat bubble + play triangle, with the Persian letter «پ» as the tail; lime `#B5F23D` on near-black `#0B0D10`; flat vector; icon-only, icon + wordmark, and monochrome variants; readable at 64px.
- Colours: lime `#B5F23D` on near-black `#0B0D10` (brand spec). The live site currently uses a Kick-green accent; the brand colour is not finally locked.
- Fonts: Vazirmatn for Persian, Anton for Latin headings and numbers. All fonts and files are served from the product's own domain — no blocked CDN.

---

## Configuration (environment variables)

Secrets belong only in the hosting platform's secret settings — never in chat, never in the repository, never in a prompt. The variables below are described here; no real values are included in this document (or anywhere in the repo).

| Variable | Purpose |
|---|---|
| `KICK_CLIENT_ID` | Kick app client ID for this site |
| `KICK_CLIENT_SECRET` | Kick app client secret (server-side only) |
| `OAUTH_STATE_SECRET` | The site's own signing key for the `pb_oauth` login cookie (random string, at least 32 chars). Falls back to `ADMIN_KEY`, then `KICK_CLIENT_SECRET` if unset |
| `TELEGRAM_BOT_TOKEN` | Token of [@PatoghKickBot](https://t.me/PatoghKickBot) from @BotFather (server-side only) |
| `TELEGRAM_MINI_APP_URL` | URL of the hidden Mini App cockpit, `https://patoghbot-2.fly.dev/cockpit-tg.html` |
| `TELEGRAM_ADMIN_CHAT_ID` | Telegram chat ID of the product owner, for admin-only commands and reports |
| `ADMIN_KEY` | Owner-only key for the `/admin` panel (at least 32 chars) |

Donofa keys are per-streamer: each streamer enters their own Donofa API key in the connections page; it is stored server-side only and never in client code.

---

## Project status

**As of 2026-12-11. The live site is the current state — check it before trusting anything written here.**

- Active development. This repository is the live build, hosted on Fly.io at <https://patoghbot-2.fly.dev> (region `fra`, always-on machine, auto-deploy on every push to `main` via GitHub Actions). The round-4 feature set is implemented and live on Fly: one complete Kick connection, moderator mode, persistent login, Donofa v2 realtime, the private OBS monitor dock, public OBS overlays, Telegram bot + Mini App cockpit, points/shop/streaks/watch time, full Persian/English chat commands, AI support chat, notifications, and the login hub (Kick / QR / moderator).
- Data lives in SQLite on a persistent Fly volume at `/app/data`, so connections, tokens, sessions and settings survive restarts and deploys.
- No final custom domain yet. No subscription payments yet; plans/prices are not finalized. No native OBS plugin (by decision, not by omission).

## Known open issues

As of 2026-12-11:

1. **Final live command proof is still open.** The last end-to-end proof on a test channel needs the streamer to enter the `chatroom_id` in the connections page and test a command in chat.
2. **Fly trial limit.** The Fly machine restarts roughly every 5 minutes until a card is added to the Fly account; each restart briefly interrupts the bot.
3. **Moderation scopes pending.** `moderation:ban` and `moderation:chat_message:manage` are being enabled in the Kick developer portal; until then ban/timeout actions may fail.
4. **Plans and prices not finalized.** The Free/Pro split and prices are still being decided one by one.
5. **Deferred features.** TTS, song requests and clip creation are deferred.

---

## Roadmap

Order as decided by the owner:

1. **Final live verification** — end-to-end command proof on a test channel, moderation scopes enabled in the Kick portal, and a card on the Fly account so the machine stops restarting.
2. **OBS control** — obs-websocket control from the cockpit (scene/source/mute), after the overlays and monitor dock that are already live. OBS comes before Ultra.
3. **Admin panel and logo.**
4. **Free + Pro launch** (Ultra deferred). Prices decided one by one.
5. **Ultra (AI)** — AI chat, auto title/category. Only after the site is up and some time has passed.

The full product specification lives in the repository's spec folder (see below). The roadmap file is `patogh-roadmap-2026-12-05.md` in the project workspace.

---

## Security notes

- Secrets (Kick client secret, Telegram bot token, Donofa keys, admin key) are server-side only, in the hosting platform's secrets — never in client code, never in the repository, never in chat.
- The Donofa API key must never appear in a widget URL; overlay URLs carry only a per-channel read-only display token, revocable from the dashboard.
- The privacy page of the live site currently states the Donofa key is stored without encryption at rest. That must be fixed: keys and tokens must be encrypted at rest.
- Chat messages are sent with the token of their owner: bot replies with PATOGHbot's token, a human's cockpit messages with that human's own token. The two must never be mixed.
- The Telegram Mini App cockpit validates `initData` server-side (HMAC-SHA256 + fresh `auth_date`); direct browser access is rejected.
- Kick login is OAuth 2.1 with PKCE; the Gmail used for the Kick account must stay private and must not appear anywhere public.

---

## Links

- **Live site:** <https://patoghbot-2.fly.dev>
- **Telegram bot:** <https://t.me/PatoghKickBot>
- **Kick bot:** <https://kick.com/PATOGHbot>
- **This repository (the live build):** <https://github.com/theSURENA/PatoghBot-2>
- **Donofa docs:** <https://donofa.ir/docs>
- **Kick developer docs:** <https://docs.kick.com>

---

*PatoghBot is in active development. This document describes the project as of 2026-12-11. The live site is the current state — if this document and the site disagree, the site is newer, and this document should be updated.*
