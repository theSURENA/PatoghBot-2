// Batch 15 part 1: persistence moved to the server API (store/api.ts).
// Only the JSON export helpers remain here — no localStorage store.
import type { WidgetConfig } from '../contract/types';

export function buildExportFilename(config: WidgetConfig): string {
  const safeName = config.name
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9\u0600-\u06FF_-]/g, '');
  return `patogh-widget-${config.type}-${safeName || 'custom'}.json`;
}

export function downloadJsonFile(filename: string, data: unknown): void {
  if (typeof window === 'undefined') return;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
