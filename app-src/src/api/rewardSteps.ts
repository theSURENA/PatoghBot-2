import type { ActionStep } from '../types/patogh';

// --- Channel-points action-step mapping (SPA editor <-> server contract) ---
// The editor speaks {kind, content, delaySec}; the server/overlay contract
// is {type, template/source, delay_ms}. Sending editor steps raw made every
// action-chain save fail validation (400) while the UI toasted success.
const SERVER_POS: Record<string, string> = {
  'top-right': 'top-end', 'top-center': 'top', 'top-left': 'top-start',
  center: 'center', 'bottom-right': 'bottom-end', 'bottom-center': 'bottom', 'bottom-left': 'bottom-start',
};
const SPA_POS: Record<string, ActionStep['position']> = {
  'top-end': 'top-right', top: 'top-center', 'top-start': 'top-left',
  center: 'center', 'bottom-end': 'bottom-right', bottom: 'bottom-center', 'bottom-start': 'bottom-left',
};
export function spaStepsToServer(steps: ActionStep[]) {
  return steps.map((st) => {
    const type = st.kind === 'audio' ? 'sound' : st.kind;
    const base: any = {
      ...st.original, id: st.id, type, title: st.title, enabled: st.enabled !== false,
      delay_ms: Math.round((st.delaySec || 0) * 1000),
      duration_ms: Math.round((st.durationSec || 4) * 1000),
      duration_mode: st.durationMode ?? st.original?.duration_mode,
      media_layout: st.mediaLayout === null ? undefined : st.mediaLayout ?? st.original?.media_layout,
      position: SERVER_POS[st.position] || 'center',
      animation_in: st.animation === 'glass-bloom' ? (st.original?.animation_in || 'pop') : st.animation,
      animation_out: st.animationOut ?? st.original?.animation_out ?? 'fade',
      ...(st.volume !== undefined ? { volume: st.volume } : {}),
      ...(st.size !== undefined ? { size: st.size } : {}),
      ...(st.style !== undefined ? { style: st.style } : {}),
    };
    if (['text', 'tts', 'chat'].includes(type)) base.template = st.content;
    else if (type === 'webhook') base.url = st.content;
    else if (st.source) base.source = st.source;
    else if (st.original?.source?.value === st.content) base.source = st.original.source;
    else if (type === 'sound' && !/^https:\/\//.test(st.content || '')) {
      base.source = { kind: 'builtin', value: st.content };
    } else base.source = { kind: 'url', value: st.content };
    return base;
  });
}
export function serverStepsToSpa(action: any): ActionStep[] {
  const steps = Array.isArray(action?.steps) ? action.steps : [];
  return steps.map((st: any, i: number) => ({
    id: String(st.id || `step-${i + 1}`),
    kind: (st.type === 'sound' ? 'audio' : st.type) as ActionStep['kind'],
    original: st, enabled: st.enabled !== false,
    title: st.title || st.template || st.source?.value || st.url || st.type || '',
    content: st.template || st.source?.value || st.url || '',
    delaySec: (st.delay_ms || 0) / 1000,
    durationSec: (st.duration_ms || 4000) / 1000,
    durationMode: st.duration_mode, mediaLayout: st.media_layout ?? undefined,
    position: SPA_POS[st.position] || 'center',
    scalePercent: 100,
    animation: (['fade','slide','pop','bounce','none'].includes(st.animation_in) ? st.animation_in : 'glass-bloom') as ActionStep['animation'],
    animationOut: st.animation_out, source: st.source ?? undefined, volume: st.volume, size: st.size, style: st.style,
  }));
}
