---
name: patogh-obsidian
description: Use when building, reviewing or extending the Persian PatoghBot Studio dashboard, a sidebar page or nested tab, sign-in, admin, pending actions, brand, charts or transitions. Preserve the shared Obsidian design and its accessible motion.
---

# Patogh Studio · Obsidian

## Start from the running product

Open the matching route in a desktop demo. Identify the closest existing task
and reuse its controls. Read `app-src/src/obsidian.css` last in the stylesheet
cascade. Keep that import after `jade-snow.css` in `main.tsx`. Update these
instructions alongside any approved visual change. Keep the guide in the repo.

- `components/LayoutShell.tsx` owns the right rail, active item, sticky toolbar,
  channel, quick search and support. Add a destination once to
  `SIDEBAR_NAV_GROUPS`. Keep active items visible in the scrolling rail. The
  compact rail needs named buttons, a keyboard focus ring and a way to expand.
- Use `GlassCard` for a task, `glass-panel` for its rows, `glass-input` for
  fields, `AmberButton` for the primary action and `GlassButton` for secondary
  actions. AmberButton is a historical API name. Its studio fill is mint.
  Use `SegmentedTabs` with a stable, unique layoutId and a Persian ariaLabel
  for peers. A selected tab has a raised pill and a short mint line.
- Scope extensions under the matching route. Preserve custom overlay palettes,
  OBS output, Telegram surfaces, public landing artwork and private token URLs.
  A modal rendered through a portal needs the same inherited theme. Keep
  administrator routes private and out of public navigation.

## Visual contract

| Element | Desktop value |
| --- | --- |
| Canvas / solid card / elevated | #090B0B / #141617 / #212425 |
| Primary / secondary / muted text | #F2F5F4 / #C2C8C7 / #A2A9A8 |
| Accent / accent ink / primary button ink | #ACF3DB / #ADEDD7 / #0E251E |
| Hairline / strong outline | white at 7% / 16% |
| Light canvas / text / accent ink | #EDF2F0 / #14221F / #126149 |
| Card / panel / field radius | 22 / 15 / 13 px |
| Rail / compact / outer inset | 244 / 82 / 16 px |
| Card gap / typical padding | 16 / 20–24 px |
| Heading / card title / controls / caption | 28 / 19 / 15 / 14 px |

Use CSS variables. Reuse `--ob-card`, `--ob-inner`, `--ob-input`,
`--ob-selected` and `--ob-primary`. Keep most of the screen neutral. Reserve
mint for focus, the selection, a chart series and one important action per
task. Keep danger and warning semantic. Use one faint glow at the edge of a
key card. Avoid stacked blur, colorful shadows and repeated decorative badges.

Use the existing self-hosted Dastkhat via `--font-sans`. Keep Persian RTL and
Jalali dates. Isolate URLs, commands and countdowns with Bdi or dir=ltr.
Use `PatoghLogo` from `components/ui/PatoghLogo.tsx` for the supplied pixel
wordmark. Preserve the three dots, open counters and viewBox. The rendered
widths are 92, 106 and 132 px. Keep the mark separate from channel avatars.

## Choose the right layout

1. Dashboard — use `StudioSignals.tsx` and `Obsidian.tsx` for real totals,
   traces, accessible day controls and a segmented goal. Show the empty state
   when data is missing. Keep monetary amounts in their source currency.
2. Timers — pair the filtered list with one create/edit inspector. Preserve
   drafts on failure. The one-hour pattern assumes simultaneous starts.
   A countdown measures the end of the cooldown from last_sent in milliseconds.
   Stream state and chat thresholds still gate dispatch.
3. OBS — keep the preview and mixer adjacent, scenes and controls below.
   The lake and local sliders belong exclusively to the demo. Real sessions
   use the connected inventory and its actual preview. Label unavailable data.
4. Other tools — put tabs and search above the working area. Group settings
   by task. Keep actions reachable and preserve all existing nested tabs,
   visibility rules, keyboard paths and destructive-action confirmations.
5. Login — center the wordmark and account/QR tabs. Preserve OAuth URLs,
   the demo entry, QR handoff and failure states. Reset navigation feedback
   on pageshow. Never log codes or use real handles in examples.

## Motion and loading

The diffuse background drifts over 18 seconds, alternating with a phase
offset. Keep it noninteractive. Buttons lift 1 px over 220 ms and press to
0.97 scale. Card entry moves 12 px over 440 ms with cubic-bezier(.2,.74,.3,1)
and at most 120 ms stagger. Draw the chart over 960 ms. Fade SVG gauge ticks
with 8 ms offsets, preserving each rotation. Use transform only on the bars.
Honor reduced motion with static indicators and immediate, legible state.
No random movement of clickable targets.

Use `SurfaceState kind="loading"` for a region. For a pending action use
`<AmberButton disabled={saving} aria-busy={saving}>…</AmberButton>`.
The shared five bars pulse over 1050 ms, offset 105 ms each. Keep a text label.
Prevent duplicate submits and reset in finally. Report failure in Persian,
retain input and verify saved changes by reading back the server state.

## Verification

- Run app lint, tests and build with npm --prefix app-src, then run
  `npm run release:check` from the repository root. Include the matching
  public/app build and the source. Preserve unrelated assets.
- On desktop, compare the built routes with dashboard, timers, OBS and login.
  Check the active rail while scrolling, nested tabs, compact mode, light
  and dark, long RTL labels, form focus and reduced motion. Check high-motion
  elements during the first second as well as after settling.
- Use synthetic demo data in screenshots. Document which checks were local
  and which used an authorized live account. Keep credentials, private chat
  and OBS links out of screenshots and logs.
