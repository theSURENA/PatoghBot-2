# PatoghBot / پاتوق‌بات

Persian stream control room («اتاق کنترل استریم») for Persian-speaking streamers: live chat, commands, points, donations, widgets, automation, OBS tools and a Telegram companion — Persian RTL throughout.

## Repository map (read this first)

| Path | What it is | Runtime? |
|---|---|---|
| `server/` | Real Node backend: API, bot, webhooks, SQLite, tests (`*.test.js`) | **Yes — production entry `server/index.js`** |
| `app-src/` | React SPA source (dashboard, landing, admin) | Built into `public/app/` |
| `widgets-src/` | Widget studio source | Built into `public/widgets/` |
| `public/` | Static site, overlays, widget engine, built bundles | **Yes — served as-is** |
| `scripts/` | Test runner, release check, aria check | Tooling only |
| `docs/` | Specs and plans; `docs/archive/` is historical, never runtime | No |
| `.agents/skills/` | Project skills for coding agents | No |

There is **no** `server.ts` demo backend in production. If a tool generates one (or a `metadata.json`, or a duplicate `src/` tree), do not commit it — it breaks the real server. See `AGENTS.md` for the hard rules.

## Commands

```bash
npm install                 # root (real server) dependencies
npm start                   # run the real server (server/index.js)
npm run check               # syntax-check every server/public JS file
npm test                    # server test suite
npm run build:app           # build the SPA (vite, root vite.config.ts)
npm --prefix app-src run lint
npm --prefix app-src test
npm run release:check       # release gate
npm run release:prune       # full-history dry run for obsolete hashed assets
```

## Compiled asset retention

A release build keeps earlier immutable, hashed chunks so a streamer with
an open dashboard or OBS dock can continue loading lazy modules across
updates. This is separate from network page-load optimization: older chunks
are not downloaded by the current page.

Periodically, on a full-history development checkout (not the running VPS),
use `npm run release:prune` to review the proposed cleanup, then
`npm run release:prune -- --write` if appropriate. It follows current and
historical HTML entry points, transitive module/preload/CSS references and
stable public references. Keep current output, all release generations for
at least 30 days, at least the 12 most recent distinct generations per bundle
and the preceding boundary release. Tracked, never-referenced intermediate
hashed JS/CSS may be removed after a three-day grace period. Untracked
or modified files are protected; shallow Git history aborts pruning.
Browser tabs not refreshed for more than this retention window may need
a reload; stable OBS, widget and overlay URLs remain unchanged.

Review the deletion diff, run `npm run release:check` and the test suite,
then commit the cleanup with the normal release/CI workflow. Do not remove
HTML, fonts, media, tokenized routes, uploads, data, or handwritten legacy
scripts from the deployed site. The cleanup does not rewrite Git history.

## Deploy

Production runs on the project VPS (Node 22, systemd service `patoghbot`, SQLite on persistent storage, nightly backup). Deploy = update `main` on the server (`patoghbot-update`: backup → pull → install → restart → health check). Secrets live only in the server environment file, never in this repo. Details: `DEPLOYMENT.md`.

## Rules that matter

- Privacy absolute: no real person's handle/ID as sample/demo/fixture anywhere.
- Public site text: slogan «اتاق کنترل استریم», no platform name, no «بدون VPN».
- «ذخیره شد» is not evidence — every save must round-trip and be verified live.
- UI: amber on plum-black, liquid-glass, Dastkhat, RTL. One theme everywhere, admin included.

Copyright © PatoghBot Team.
