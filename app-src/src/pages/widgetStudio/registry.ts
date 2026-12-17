// The same dependency-free modules are consumed by Node and by the Browser Source.
import { registry, settings, theme } from '../../../../public/widget-engine/registry.mjs';
export { digits, formatDateTime } from '../../../../public/widget-engine/format.mjs';

export type Config = {
  title: string;
  subtitle: string;
  enabled: boolean;
  style: string;
  mode: string;
  font: string;
  accent: string;
  textColor: string;
  bgColor: string;
  textSize: number;
  radius: number;
  padding: number;
  bgOpacity: number;
  shadow: string;
  numerals: string;
  timeZone: string;
  width: number;
  height: number;
  anchor: string;
  offsetX: number;
  offsetY: number;
  lightMode: boolean;
  reducedMotion: string;
  animIn: string;
  animOut: string;
  animSpeed: number;
  showEmptyState: boolean;
  autoHideWhenEmpty: boolean;
  customCss: string;
  customJs: string;
};
export type Version = { revision: number; config: Config; at: number };
export type Status = {
  connected: boolean;
  lastSeen: number;
  stream: { live: boolean | null; at?: number };
  queue: {
    playing: boolean;
    paused: boolean;
    muted: boolean;
    pending: number;
    sending: number;
    stale: number;
    overflow: number;
  };
};
export type Snapshot = Status & {
  id: string;
  kind: string;
  revision: number;
  config: Config;
  deletedAt: number | null;
  hasLink: boolean;
  copyable: boolean;
};
export const widget = registry.get('W00');
export const defaults: Config = settings(widget.id);
export { theme };
