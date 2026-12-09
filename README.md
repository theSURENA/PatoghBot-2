# PatoghBot / پاتوق‌بات

> A Persian-language bot and live cockpit for Kick streamers — an alternative to BotRix and KickBot, built for Persian-speaking channels.
>
> **Live site:** <https://patoghbot.ai.studio>
> **Kick bot:** [PATOGHbot](https://kick.com/PATOGHbot) (moderate it with `/mod PATOGHbot`)
> **Telegram bot:** [@PatoghKickBot](https://t.me/PatoghKickBot)
>
> **Persian version of this document:** [README-fa.md](README-fa.md)

PatoghBot (پاتوق‌بات, "the hangout bot") is a streamer bot for [Kick](https://kick.com) channels, with a Persian (Farsi) interface and a Persian-speaking chat bot. A streamer connects their Kick channel once, moderates the bot in chat, and gets a live cockpit: the channel's chat with badges and emotes, built-in commands, points and loyalty, raffles and polls, donation goals via Donofa, and control from Telegram — all in Persian, right-to-left.

The project started on 2026-12-05. It is in **active development** (status as of 2026-12-09 — see [Project status](#project-status)). This document is a complete reference for the project: what it is, what is built, what is planned, how it is put together, and what is still open. It is kept separate from the live site on purpose, so that anyone (or any AI) reading the repository files can understand the project without opening the site.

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
2. **Moderate the bot.** In their own channel's chat, the streamer sends `/mod PATOGHbot`. The bot must then accept that it is a moderator — this is currently an open issue (see [Known open issues](#known-open-issues)).
3. **Complete the connections wizard.** A 4-step wizard checks Kick, the bot, Telegram (private chat or mods group) and the Donofa key, with live status for each.

Moderators of other channels can also use the cockpit in **moderator mode**: a list of channels where the logged-in user is a moderator, one click to enter that channel's cockpit with limited rights, without reconnecting each time. (Planned — see [Roadmap](#roadmap).)

---

## Features

Status labels: ✅ Built · 🟡 Partial / in progress · 🔜 Coming soon. A feature is only marked Built when it works on the live site; anything uncertain is marked Coming soon.

### Cockpit and dashboard

| Feature | Status |
|---|---|
| Live cockpit: chat as the biggest panel, badges (streamer, mod, VIP, sub, gift-sub, OG, bot), Kick emotes, emote picker, pin, reply, message filters, look/control modes | ✅ Built |
| Dashboard: overview, reports, commands, timers, moderators, OBS alerts | ✅ Built |
| Kick login + QR login (scan with phone, desktop logs in) | ✅ Built |
| Persistent login (no re-login on every visit; account name and avatar shown instead of a "connect with Kick" button) | 🟡 Partial — in progress |
| Full dashboard stats: followers, viewers, chat activity, donations, points, watch time, recent events, connection-status card | 🟡 Partial — in progress |
| Social-links settings: streamer enters Instagram / X / Telegram / YouTube IDs; the site auto-creates `!insta`, `!x`, `!تلگرام`, `!یوتیوب` commands and shows those pages' follower counts on the dashboard | 🔜 Coming soon |
| Moderator mode for other streamers' channels | 🔜 Coming soon |
| "Patogh-e-Hooshmand" (پاتوق باهوش, "Smart Patogh") teaser section: a "coming soon" page with a looping animation of a robot working, for the future AI section | 🔜 Coming soon |
| Admin panel (owner-only `/admin`: streamers, plans, feature flags, health, announcements, AI-support knowledge base) | 🔜 Coming soon |
| Custom logo (chat bubble + play triangle, Persian «پ» as the tail, lime `#B5F23D` on near-black `#0B0D10`) | 🔜 Coming soon |

### Chat bot

| Feature | Status |
|---|---|
| Info commands: weather, rates, gold, time, date | ✅ Built |
| Points, XP, levels, streaks, tickets, watch time, leaderboards | ✅ Built |
| Raffle (`!شرکت`) and poll (`!رای`) in chat | ✅ Built |
| Custom commands and timers (dashboard-managed, per-channel toggles) | 🟡 Partial — management in the dashboard is inconsistent |
| Song requests (`!play`, `!song`, `!queue`, `!skip`) with a streamer playlist | 🟡 Partial — Telegram `/addsong` exists; playback/player status is not confirmed |
| Moderation in chat: pin, delete, timeout, ban | 🟡 Partial — works only when the bot is accepted as moderator, which is currently broken |
| Donofa goal display (goal ring/bar, latest donations) and live donation alerts | 🟡 Partial — goal display exists; live donations do not yet work end-to-end |
| TTS (text-to-speech) | 🔜 Coming soon |
| Clip creation (`!clip`) — Kick has no official VOD/clip API, so this needs the project's own server-side stream recording; the most expensive part of the product | 🔜 Coming soon |
| Viewer voice messages (Telegram voice → OBS, mod-approved) | 🔜 Coming soon |
| Duel and chat games, predictions with points (`!bet`) | 🔜 Coming soon |
| AI chat (Ultra plan) | 🔜 Coming soon — AI is deferred; the first build is fully rule-based |

### Telegram

| Feature | Status |
|---|---|
| Telegram bot [@PatoghKickBot](https://t.me/PatoghKickBot) with 18 commands (see below) | ✅ Built (menu set; whether each command answers depends on the bot code) |
| Telegram Mini App cockpit: hidden page, opened only from the Telegram bot's Mini App button; mobile-first live cockpit (chat, donations + goal, stream status, quick actions) with Telegram theme colours and dark mode | 🟡 Partial — page exists; richer design and dark mode in progress |
| Night/week reports to the streamer's Telegram DM | 🟡 Partial |
| AI support: help chat on the site and inside [@PatoghKickBot](https://t.me/PatoghKickBot) (`/help`), grounded in the guide/FAQ/command list, free-tier models only, never invents prices or features | 🔜 Coming soon |

### OBS

| Feature | Status |
|---|---|
| Public overlays as OBS Browser Sources: donation goal bar, chat on screen, follow/donate/sub/gift alerts, live event feed (per-channel read-only display token, from PatoghBot's own domain) | 🔜 Coming soon |
| Private streamer-only monitor in OBS: the cockpit "look" mode as an OBS Custom Browser Dock (a panel inside OBS itself), activated by a private link or a short pairing code. It is **never** in the stream output — only the streamer sees it. Compact readable chat, viewer count, live category, title, donation goal | 🔜 Coming soon |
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

### Builds

- **Main build: AI Studio** — the live site <https://patoghbot.ai.studio>. This is the version the owner likes and the one under active development. Its repository is `botiggg-lab/PatoghBot_AIStudio-Hydrogen-`.
- **Shelved build: FreeMilk / GitHub** — repository `botiggg-lab/patoghbot`, site `https://patoghbot-kick-live-87mx.freemilk.app`. Dropped for now by the owner on 2026-12-08 ("the FreeMilk version is on hold for now; I will use it if needed"). Do not treat it as the current build. Its PR #1 (audit fixes) was merged on 2026-12-07; PR #2 (persistent DB + signed OAuth cookie) is open and unmerged.

### Stack

- **Node.js application** (Express). The AI Studio build runs as a hosted app; the final launch host is a VPS with a domain and SSL (deferred — hosting discussion is parked).
- **Kick:** official public API at `api.kick.com/public/v1`, OAuth 2.1 with PKCE at `id.kick.com`. Redirect URI `https://patoghbot.ai.studio/auth/kick/callback`, webhook `https://patoghbot.ai.studio/webhooks/kick`. Kick allows only one redirect URI per app, so a second Kick app was created for the AI Studio site; the original app stays with the FreeMilk build. Scopes: `user:read`, `channel:read`, `channel:write`, `chat:write`, `events:subscribe`, plus moderation scopes (`moderation:ban`, `moderation:chat_message:manage`). Chat arrives as `chat.message.sent` webhooks (Ed25519 signature verification, dedupe); chat is sent with `POST /public/v1/chat` using the bot's own token. Categories: `GET /public/v2/categories` (no auth), change via `PATCH /public/v1/channels` with `category_id` (needs `channel:write`). Kick has no official watch-time endpoint (watch time is tracked bot-side from chat presence) and no official VOD/clip endpoint.
- **Donofa:** API v2. Iran base `https://api.donofa.ir`, global base `https://api.donofa.com`. Authentication on every HTTP endpoint: header `Authorization: Api <API_KEY>`, server-side only, never in client code. Endpoints: `GET /api/v2/goals`, `GET /api/v2/goals/default`, `GET /api/v2/donates`, `GET /api/v2/donates/last`, `GET /api/v2/donates/top`. Live donations over WebSocket `wss://ws.donofa.com/app/AF5Ed2JK` (Laravel Reverb/Pusher), channel `user.<API_KEY>`, events `.donate.created`, `.goal.updated`, `.goal.completed`, `.timer.updated`, `.tts.created`. Errors: 401 = invalid key, 403 = plan limit or another user's goal, 404 = no goal exists, 422 = validation, 429 = rate limit. Each streamer supplies their own Donofa API key. Fallback when the WebSocket is down: poll the streamer's public Donofa page every 60 seconds (about the last 20 donations, dedupe by ID).
- **Telegram:** bot [@PatoghKickBot](https://t.me/PatoghKickBot) (ID 9249475872). The Mini App cockpit is a hidden page (`/cockpit-tg.html`): no link anywhere on the site, opened only from the Telegram bot's Mini App button. Auth via Telegram WebApp `initData` validated server-side with the bot token (HMAC-SHA256 + fresh `auth_date`); direct browser access is rejected with a clear message and no data. The Mini App opens the streamer's own linked channel; linked moderators get limited rights.
- **Database:** currently SQLite via `better-sqlite3`, file at `/tmp/patoghbot.db` in the AI Studio container — **ephemeral**: it is wiped when the container is recreated, so tokens, sessions, settings, points and chat can be lost on deploy. **Planned migration: Cloud Firestore** (Spark free tier: 1 GiB stored, 50,000 reads/day, 20,000 writes/day, no card). Firestore does not fix the Kick login or any hanging request by itself; it only fixes persistence. The no-reset rule applies throughout: after any deploy, no streamer redoes their connections; everything persists in durable storage, not the container filesystem.
- **OAuth state fix (2026-12-08):** the `state` and PKCE verifier are carried in a signed `pb_oauth` cookie (HMAC-SHA256, 10-minute life), because storing them only in the ephemeral SQLite file broke the callback when start and callback landed on different containers.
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
| `KICK_CLIENT_ID` | Kick app client ID for the AI Studio site (second Kick app) |
| `KICK_CLIENT_SECRET` | Kick app client secret (server-side only) |
| `OAUTH_STATE_SECRET` | The site's own signing key for the `pb_oauth` login cookie (random string, at least 32 chars). Falls back to `ADMIN_KEY`, then `KICK_CLIENT_SECRET` if unset |
| `TELEGRAM_BOT_TOKEN` | Token of [@PatoghKickBot](https://t.me/PatoghKickBot) from @BotFather (server-side only) |
| `TELEGRAM_MINI_APP_URL` | URL of the hidden Mini App cockpit, `https://patoghbot.ai.studio/cockpit-tg.html` |
| `TELEGRAM_ADMIN_CHAT_ID` | Telegram chat ID of the product owner, for admin-only commands and reports |
| `ADMIN_KEY` | Owner-only key for the `/admin` panel (at least 32 chars) |

Donofa keys are per-streamer: each streamer enters their own Donofa API key in the connections page; it is stored server-side only and never in client code.

---

## Project status

**As of 2026-12-09. The live site is the current state — check it before trusting anything written here.**

- The AI Studio build is the main build and is under active daily development. Kick login works (since 2026-12-08 ~16:01 Tehran) after a second Kick app was created for the AI Studio site.
- Round-2 prompt applied (partly, most fixes unverified live). Round-3 prompt was given to AI Studio on 2026-12-09; whether it is applied is not yet confirmed. Round-4 prompt is written and will be given to AI Studio on 2026-12-10 (the daily request limit was hit on 2026-12-09 evening).
- The first streamer testing PatoghBot is Parham (Kick: [arhamepa](https://kick.com/arhamepa)). He planned to activate PatoghBot on his stream on the evening of 2026-12-09.
- Two independent AI reviews of the live site (a friend's, 2026-12-09) found the site is mostly a demo shell: the dashboard/cockpit preview runs on sample data, the bot does not answer commands in the cockpit preview, raffle join and poll voting do not work from chat, and the Donofa sync adds to the goal total instead of re-reading it. Their curated top findings are folded into the round-4 prompt.
- The older FreeMilk/GitHub build is shelved for now. No final VPS host, domain, or SSL yet. No subscription payments yet. No native OBS plugin (by decision, not by omission).

## Known open issues

As of 2026-12-09, in the owner's words and in the round-4 prompt:

1. **Moderator detection is broken.** PATOGHbot is moderated in the channel (`/mod PATOGHbot`), but the site does not accept it, so commands go unanswered and the bot does not work in chat. The fix is bot-side self-detection (the always-on bot sees its own moderator badge the moment it is modded) plus a BotRix-style "connect to chat" wizard.
2. **Too many Kick connections.** The site keeps asking to connect. There must be one complete connection, once, with all scopes, tokens in durable storage and automatic refresh.
3. **Donofa does not work end-to-end.** Donations do not load or refresh; the goal and donation list must come from the Donofa v2 API and live WebSocket, with the key validated the moment it is entered.
4. **Login does not persist.** Opening the site asks to log in again; it must show the account name and avatar instead.
5. **No moderator mode for other streams.** There must be a list of streams where the user is a moderator, with one-click entry and no reconnecting each time.
6. **Identity mix-up (serious).** On 2026-12-09, in Parham's chat, the site treated the owner (Shimizu) as the bot and sent command replies with his account. Bot replies must only ever be sent with PATOGHbot's own token; a human's account must never be used for bot replies, and a human must never be mistaken for the bot account.
7. **Commands must work flawlessly.** All commands must answer with the site closed and the stream offline, from the always-on server-side bot.
8. **Dashboard is incomplete.** It must show all important things: followers, viewers, chat, donations, points, watch time, recent events.
9. **Mini App is too plain.** It needs a richer, more attractive design with dark mode.
10. **Category: name only, no images.** (This supersedes the earlier requirement for category images.)
11. **No resets.** After any deploy, no streamer redoes connections or settings; everything persists in Firestore, not the container's ephemeral filesystem.
12. **Demo data is presented as real.** The preview uses sample data that changes between pages and loads, and the dashboard demo shows green "connected" pills while nothing is connected. The fix is one consistent sample dataset, clearly labelled "demo", never shown as real status.

---

## Roadmap

Order as decided by the owner:

1. **Round-3 / round-4 fixes** — moderator detection, one complete connection, Donofa end-to-end, persistent login, moderator mode, identity fix, full dashboard, social links, Mini App, category name-only, no-reset, Firestore migration.
2. **OBS** — public overlays first (Browser Sources), then the private OBS monitor dock, then OBS control via obs-websocket. OBS comes before Ultra.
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

- **Live site:** <https://patoghbot.ai.studio>
- **Telegram bot:** <https://t.me/PatoghKickBot>
- **Kick bot:** <https://kick.com/PATOGHbot>
- **AI Studio build repo:** <https://github.com/botiggg-lab/PatoghBot_AIStudio-Hydrogen->
- **Shelved FreeMilk/GitHub build repo:** <https://github.com/botiggg-lab/patoghbot>
- **Donofa docs:** <https://donofa.ir/docs>
- **Kick developer docs:** <https://docs.kick.com>

---

*PatoghBot is in active development. This document describes the project as of 2026-12-09. The live site is the current state — if this document and the site disagree, the site is newer, and this document should be updated.*
