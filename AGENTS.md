# PatoghBot — operating rules for coding agents

Persian stream control room («اتاق کنترل استریم») for Persian-speaking
streamers. Kick bot `PATOGHbot` (needs `/mod PATOGHbot`), Telegram
`@PatoghKickBot` + Mini App. Production: project VPS, Node 22, systemd
`patoghbot`, SQLite persistent, deploy via `patoghbot-update` from `main`.
Temporary HTTPS host exists until `patoghbot.ir` registration completes.

Read `.agents/skills/` first: `patoghbot-rules`, `verify-fix-on-live-state`,
`builder-prompt-checklist`, `persian-rtl-ui`.

## Repository map

- `server/` — **real backend**, entry `server/index.js`; tests `server/*.test.js`.
- `app-src/` — React SPA source; `widgets-src/` — widget studio source.
- `public/` — static site + overlays + widget engine + built bundles (served).
- `scripts/` — test/release tooling. `docs/archive/` — historical, never runtime.
- **Never commit** a generated demo backend (`server.ts`), `metadata.json`, or a
  duplicate `src/` tree from an AI studio export. They shadow the real server
  and have already broken production scripts once. Merge UI changes only;
  keep root `package.json` scripts/deps serving `server/index.js` + SPA build.

## Hard rules

1. Privacy absolute: no private chats/personal info; **no real handle/ID as
   sample/example/default/fixture/demo anywhere**. Directory data runtime-only.
2. Donofa key: bare key only; server prepends `Api `, strips pasted prefix.
3. UI one theme everywhere (admin included): amber `#F5B544` on plum-black
   `#0C0A12`, liquid-glass, Dastkhat, RTL, «اتاق کنترل» not «کاکپیت».
   Public text: slogan «اتاق کنترل استریم», no platform name, no «بدون VPN».
4. Never wipe data. Existing widget/OBS token URLs stay untouched.
5. Full-scope login once, persistent; re-login prompts are bugs.
6. Identity: bot messages only from `PATOGHbot`; human chat from the
   streamer's own account. Moderators get full bot + Mini App access.
7. «ذخیره شد» is not evidence: save → refresh → read back → trigger downstream.
   Green tests are not done: verify live, second account, desktop + mobile,
   exact-commit CI (CI runs on `main` pushes too).
8. No secrets in chat/code/files/logs; host env only. Never ask owner to paste keys.
9. Support is AI (Gemini) with full site knowledge, human tone, typing delay;
   unknown/stuck → ticket in support + admin panel.

## Decisions

- Free + Pro at launch; Ultra (AI) deferred. Pricing undecided — no prices on site.
- Widgets/automation/song queue are open and actively built (owner order);
  Ramadan widgets removed, Nowruz/Yalda packs are structural, not recolors.
- Rial chain: domain → eNamad → gateway (ZarinPal). Support AI-only.
- Khamseh (خمسه) is a separate bot, not part of this product; event reactions
  belong to PatoghBot only, never duplicated.

## Workflow

- Owner writes short direct Persian; reply short, in Persian. Full permission
  for ordinary work; pricing/plan/hosting decisions are his.
- UI: mockup first, approval, then apply — unless he says push all.
- Before a batch, diff the plan against these rules; forgotten items are the
  recurring failure. Report only what was verified; list untested checks.
