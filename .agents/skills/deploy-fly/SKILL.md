---
name: deploy-fly
description: Use when deploying PatoghBot to Fly.io, merging a branch to main, or checking whether the live site actually serves the new code — covers auto-deploy, trial restarts, bundle/status verification, and rollback thinking.
---

# Deploying PatoghBot on Fly.io

## Facts
- Live: https://patoghbot-2.fly.dev — Fly app `patoghbot-2`, region fra,
  shared-cpu-1x, 512MB, Node 22, port 3000. SQLite on a 1GB volume at
  `/app/data` (`DB_PATH=/app/data/patoghbot.db`). Do not delete this app;
  the plain name `patoghbot` belongs to another Fly org.
- **Push/merge to `main` of `theSURENA/PatoghBot-2` auto-deploys** via
  GitHub Actions. A branch alone deploys nothing. Deploy lag is ~1–2 min
  after merge.
- **No card on the Fly account yet:** the trial machine stops every ~5 min
  and returns in ~12s. During that window the site/bot are cut and requests
  can die mid-flight. This is not a code bug; code must retry saves and
  surface honest errors. A timeout on first check usually means "retry",
  not "site down".
- Secrets (Kick, Telegram, admin, Gemini, encryption) live in Fly secrets
  only — never in code, files, chat, or logs.

## Before merging to main
1. Work arrived on a separate branch; you reviewed the diff against the
   standing rules (`builder-prompt-checklist`), especially: widgets/song
   queue still closed, OBS token URLs unchanged, no real handles as samples,
   no Studio traces (firebase/ai.studio), existing data untouched.
2. Reconcile with current `main` first — if `main` just moved (e.g. a fresh
   save-path fix), your branch must not regress it. Resolve conflicts
   preserving both behaviours, then re-run checks.
3. `npm test` and `npm run check` green locally, and CI green on the exact
   commit that will ship. UI change → desktop + mobile screenshots compared
   against the reference.
4. Save paths touched → round-trip verified (see
   `verify-fix-on-live-state`).

## After merge: verify live, don't assume
1. Wait for deploy, then `GET /api/status` — expect ok, kick/telegram ready,
   sealing active. Retry through a trial restart before declaring failure.
2. Confirm the live bundle hash changed to the new build (fetch the page and
   check the asset name); a green deploy with a stale bundle is not live.
3. Exercise the changed surface on the live site. Live mutation tests only
   on the owner's own/test channel, reversible, restored afterwards. Never
   mutate a real streamer's rewards/settings to test.
4. Report: commit, tests, live bundle/status, what you verified live, and
   what remains untested (e.g. owner confirmation pending).

## If something breaks live
- Say so plainly and immediately; revert the merge commit rather than
  patching blind on `main` while streamers are live.
- A streamer mid-stream outranks a clean history: restore the working
  surface first (especially the OBS dock — every entry point needs a way
  back), then diagnose.
- Distinguish code failure from Fly trial restart and from Kick-side 403s
  (missing `/mod PATOGHbot`, datacenter-IP blocks) before "fixing" anything.
