import { sounds } from './catalog.mjs';
let ctx;
export function chime(name, volume) {
  const i = sounds.indexOf(name) - 1;
  if (i < 0 || !volume || !window.AudioContext) return;
  ctx ??= new AudioContext();
  ctx.resume().catch(() => {});
  const base = [392, 523.25, 659.25, 440, 587.33, 329.63][Math.floor(i / 4)];
  const notes = [
    [0, 4],
    [7, 12, 16],
    [12, 7, 0],
    [0, 7, 12, 19],
  ][i % 4];
  notes.forEach((note, n) => {
    const osc = ctx.createOscillator(),
      env = ctx.createGain(),
      at = ctx.currentTime + n * 0.105;
    osc.type = i > 15 ? 'triangle' : 'sine';
    osc.frequency.value = base * 2 ** (note / 12);
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(Math.max(0.001, volume * 0.16), at + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.47);
    osc.connect(env).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.5);
  });
}
