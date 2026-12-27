export const remoteStyles = /* css */ `
:root {
  color-scheme: dark;
  --bg: #111415;
  --text: #f7faf9;
  --muted: #becac6;
  --mint: #b6f3df;
  --line: #ffffff20;
}
:root[data-theme='light'] {
  color-scheme: light;
  --bg: #f5faf8;
  --text: #162624;
  --muted: #435752;
  --mint: #14624d;
  --line: #14251e26;
}
* { box-sizing: border-box }
body, h1, p { margin: 0 }
body {
  font: 15px/1.65 Dastkhat, Tahoma, sans-serif;
  background: radial-gradient(ellipse at 90% 0%, #59cba320, transparent 65%), var(--bg);
  color: var(--text);
}
.player-remote {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 9px;
  min-height: 100dvh;
  padding: 18px 22px;
}
h1, p { overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden }
h1 { font-size: 21px; line-height: 1.5 }
p,small { color: var(--muted) }
small { border-top: 1px solid var(--line); padding-top: 9px }
progress { width: 100%; height: 7px; accent-color: var(--mint); direction: ltr }
.remote-heading, .remote-controls { display: flex; align-items: center; gap: 10px; color: var(--mint); font-weight: 700 }
.remote-heading button, .remote-controls bdi { margin-inline-start: auto }
.remote-controls bdi { font-variant-numeric: tabular-nums }
button {
  background: transparent;
  cursor: pointer;
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  border: 1px solid var(--line);
  color: inherit;
}
button:hover { border-color: var(--mint) }
button:disabled { opacity: .5; cursor: default }
button.amber-cta { background: var(--mint); color: var(--bg); width: 44px; height: 44px }
`;
