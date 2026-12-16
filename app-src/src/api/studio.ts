export interface CommandRow {
  id: number;
  name: string;
  response: string;
  aliases: string[];
  enabled: boolean;
  live_only: boolean;
  cooldown_sec: number;
  user_cooldown_sec: number;
  min_messages: number;
  required_role: string;
  uses: number;
}

export interface TimerRow {
  live_only?: boolean;
  id: number;
  name: string;
  message: string;
  interval_sec: number;
  enabled: boolean;
  min_messages: number;
  last_sent: number | null;
}

export type StudioList<T> = { items: T[]; limit: number };
export type StudioSave<T> = { ok: true; item: T };
