import type { ChatMessage } from '../types/patogh';

export type ChatDelta = { at: number; message: ChatMessage } | { at: number; id: string; deleted?: boolean; pinned?: boolean };
export const CHAT_LIMIT = 150;

// Keep the pinned item available even if it is older than the rolling feed.
function bounded(rows: ChatMessage[]) {
  const ordered=[...rows].sort((a,b)=>a.timestampMs-b.timestampMs);
  const recent=ordered.slice(-CHAT_LIMIT);
  const pin=ordered.find(m=>m.pinned && !recent.some(n=>n.id===m.id));
  return pin ? [pin,...recent] : recent;
}
export function applyChatDelta(rows: ChatMessage[], delta: ChatDelta): ChatMessage[] {
  if('message' in delta) {
    if(rows.some(m=>m.id===delta.message.id))return rows;
    return bounded([...rows,delta.message]);
  }
  if(delta.deleted)return rows.filter(m=>m.id!==delta.id);
  if(delta.pinned!==undefined)return rows.map(m=>m.id===delta.id
    ? {...m,pinned:delta.pinned}
    : delta.pinned && m.pinned ? {...m,pinned:false} : m);
  return rows;
}
export function reconcileChat(rows: ChatMessage[], snapshotAt: number, pending: ChatDelta[]) {
  let result=bounded([...new Map(rows.map(m=>[m.id,m])).values()].filter(m=>!m.deleted));
  if(!Number.isFinite(snapshotAt))return result;
  // WS's server clock and the SQL snapshot share one clock. Equal
  // timestamps can overlap; operations are idempotent and replay in order.
  for(const delta of pending)if(delta.at>=snapshotAt)result=applyChatDelta(result,delta);
  return result;
}
