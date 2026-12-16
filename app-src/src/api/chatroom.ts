import { requestApi } from './client';

type Channel = { id: number; slug: string };
const validId = (value: unknown) => /^[1-9]\d*$/.test(String(value)) && Number.isSafeInteger(Number(value));

export async function saveRoom(channel: Channel, room: string, automatic = false) {
  if (!validId(room)) throw new Error('شناسهٔ عددی اتاق چت معتبر نیست.');
  const result = await requestApi<any>('/api/chat/chatroom', {
    method: 'POST', body: JSON.stringify({ chatroom_id: room, channel_id: channel.id, automatic }),
  });
  // A restart can lose the acknowledgment after SQLite committed the write.
  if (!result.ok && result.status && result.status < 500) throw new Error(result.error);
  const read = await requestApi<any>('/api/chat/status', { cache: 'no-store' });
  if (!read.ok || read.data?.channel_id !== channel.id || String(read.data?.chatroom_id) !== room)
    throw new Error(result.error || read.error || 'ثبت شناسهٔ چت تأیید نشد. اتصال را دوباره بررسی کنید.');
  return room;
}

export async function discoverRoom(channel: Channel, signal: AbortSignal, followersOnly = false) {
  const response = await fetch('https://kick.com/api/v2/channels/' + encodeURIComponent(channel.slug), {
    credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
  });
  if (!response.ok) throw new Error('دریافت شناسه از سرویس پخش ممکن نشد.');
  const data = await response.json();
  const room = data?.chatroom?.id ?? data?.chatroom_id;
  // Kick's channel id is distinct from the broadcaster's user id.
  if (data?.slug?.toLowerCase() !== channel.slug.toLowerCase() ||
      (data.user_id != null && Number(data.user_id) !== channel.id) ||
      (data.chatroom?.channel_id != null && Number(data.chatroom.channel_id) !== Number(data.id)) ||
      !validId(room)) throw new Error('اطلاعات اتاق با کانال مطابقت ندارد.');
  signal.throwIfAborted();
  const avatar = data.user?.profile_pic || data.profile_picture;
  const avatar_url = typeof avatar === 'string' && avatar.startsWith('https://') ? avatar : undefined;
  if(avatar_url && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('patogh:avatar',{detail:{slug:channel.slug,avatar_url}}));
  const count = data.followers_count ?? data.followersCount;
  if (/^\d+$/.test(String(count)) && Number.isSafeInteger(Number(count))) {
    await requestApi('/api/chat/followers', {method:'POST',body:JSON.stringify({channel_id:channel.id, followers_count:Number(count),avatar_url})});
  }
  if (followersOnly) return String(room);
  return saveRoom(channel, String(room), true);
}
