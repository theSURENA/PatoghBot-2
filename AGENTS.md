# PatoghBot — operating rules for coding agents

PatoghBot (پاتوق‌بات) is a Persian bot + live control room («اتاق کنترل») for Kick
streamers, a Persian alternative to BotRix/KickBot. Its core advantage: the
dashboard/dock/overlays work **without a VPN** for streamers in Iran, with full
Persian RTL, Persian donations (Donofa + Reymit), and Jalali dates.
Kick bot account: `PATOGHbot` (replies get 403 until the streamer runs
`/mod PATOGHbot`). Telegram bot: `@PatoghKickBot` + Mini App.

Live: https://patoghbot-2.fly.dev (Fly.io app `patoghbot-2`, region fra,
Node 22, port 3000, SQLite on a 1GB volume at `/app/data`).
**Push to `main` auto-deploys.** A separate branch does not deploy until merged.
Fly has no card yet: the trial machine stops every ~5 min and returns in ~12s,
so saves must survive a restart mid-request (retry, honest errors).

Read the project skills in `.agents/skills/` before working:
`patoghbot-rules`, `verify-fix-on-live-state`, `builder-prompt-checklist`,
`deploy-fly`, `persian-rtl-ui`.

## Hard rules (violating these = work rejected)

1. **Privacy is absolute.** No private chats, personal information, or the
   separate «خمسه» bot anywhere in the site/product. **No real person's
   handle/ID as a sample, example, default, fixture, or demo — anywhere.**
   Streamer-directory data is read at runtime from the DB in the admin panel
   only, never hardcoded.
2. **Widgets and the song queue are CLOSED** behind a «درحال ساخت» badge until
   the owner says what he wants. Do not reopen or touch them. Existing OBS
   widget token URLs stay untouched.
3. **Donofa key:** the streamer enters only the bare key; the server prepends
   `Api ` itself. Strip the prefix if pasted (never `Api Api`), trim whitespace.
4. **Base UI is the Studio new UI** — amber `#F5B544` on plum-black `#0C0A12`,
   liquid-glass, minimal, Dastkhat font, «اتاق کنترل» not «کاکپیت». Never
   deliver a recolor/reskin of the old UI as the new UI. Missing old features
   are added in the new style. Keep Studio's own additions; the owner judges
   them on the live site.
5. **Never wipe existing data** in a port, merge, or migration.
6. **Fly/Studio separation:** the Fly version contains no trace of the Studio
   version (no firebase, no ai.studio). Streamers only ever get the Fly link.
7. **First login requests all Kick scopes** (full access) so new features
   never need a re-login. Login is persistent; asking to log in again is a bug.
8. **Identity:** command messages only from the `patoghbot` Kick account;
   human chat only from the logged-in streamer/moderator's own account.
   Moderators have full bot + Telegram Mini App access.
9. **Badges/directory:** the owner is excluded from the streamer list and
   never badged; logging in does not grant a streamer tick (only real live
   evidence); a known streamer in another channel gets the purple
   «استریمر مهمان» badge; the bot account is excluded from directory, points,
   streaks, and leaderboards, and its commands are not executed.
10. **«ذخیره شد» is not evidence.** This project has repeatedly shipped saves
    that silently failed while the UI claimed success. Every save must
    round-trip: change → save → refresh → read back from server → trigger the
    downstream thing it feeds (command/action/alert). Server errors surface
    to the user in plain Persian, never masked as success.
11. **Green tests are not done.** Verify on live state and pre-existing data,
    a second account, the exact surface the user sees, desktop + mobile
    screenshots for UI. Check the exact commit's CI before calling it ready.
12. No secret/key/token in chat, code, files, or logs. Secrets live only in
    Fly secrets / secure panels. Never ask the owner to paste a key in chat.

## Decisions (do not reopen unless the owner says so)

- Plans: **Free + Pro at launch; Ultra (AI) deferred** until after launch and
  first revenue. OBS before Ultra. The Free/Pro split is proposed, not final;
  plan gating is not really enforced yet.
- **Pricing is undecided. No prices anywhere on the site** until the owner
  decides. (390k Toman/month for Pro was only a proposal.)
- Rial payment not started. Critical chain, in order: domain → eNamad →
  payment gateway (ZarinPal recommended). No custom domain yet.
- Host is Fly.io. Figma is for mockups/design system only, not live code.
- Direction: make the existing pillars flawless enough to tempt Persian
  streamers to switch — fast no-VPN dock/control room, Donofa+Reymit
  donations, channel-point action chains, Telegram companion, 2-minute
  Persian onboarding — plus P0 stability, Rial payment, beta launch.
- Parked until after launch/revenue: full Automation Studio, OBS control,
  CRM, AI copilot, chat games, international expansion. Do not start these
  without an explicit order.
- Support is AI-only by owner decision; no human support hire.

## Workflow

- **Branch → review → merge.** Work on a separate branch, push it, report the
  branch name. Never push/deploy straight to `main` without review, especially
  when `main` just moved and your work could land on top of a fresh fix.
- Before each batch, diff your plan against the standing rules above and the
  `builder-prompt-checklist` skill (hidden key-only admin, Yalda theme,
  badge rules, closed widgets…). Forgotten items are the recurring failure.
- Architecture: Node server (bot + API + `/ws`) in one process; SPA source in
  `app-src/`, build in `public/app/`; command catalog `BUILTIN_CATALOG` in
  `server/bot.js`. Surfaces that must not break: OBS monitor dock (private,
  write-capable link), overlays, song player, Telegram Mini App, widget token
  URLs, hidden key-only admin (no site link). Chat realtime is Centrifugo
  only (Pusher is retired). `chatroom_id` has no official source and the
  channel API 403s from datacenter IPs, so chatroom resolution must happen in
  the streamer's own browser. Kick-dashboard-created rewards are not
  API-editable (name/cost only via Kick); Kick has no reward cooldown.
- Khamseh (خمسه) is a separate bot for one streamer's chat and is **not** part
  of this product. Event reactions (donations, raids, gifted subs, follows,
  streaks) belong to PatoghBot; Khamseh stays silent on them and on shared
  commands so nothing is sent twice. Do not break that boundary.

## Working with the owner (سورنا)

- He writes short, direct Persian; reply **short and in Persian**. When he says
  «فقط فیکس کن وارد جزئیات نشو» — just fix it and report the result, no
  interrogation.
- He has given full permission for ordinary work: do it, don't ask first.
  Big decisions (pricing, plan split, hosting, reopening widgets) are his.
- When he asks for an opinion, give a verdict with numbers, not a menu.
  Own mistakes plainly and immediately. Never repeat the same news twice.
- UI order: visual mockup first, his approval, then apply.
- Call ChatGPT «داتس». In bot/site text greet with «درود», never «سلام», and
  prefer Persian words. Remind him of forgotten items as work progresses.
- Do not pressure the main live tester streamer for access or fixes; he is in
  Iran and his VPN disrupts redemptions/game speed — everything must work
  without a VPN.
