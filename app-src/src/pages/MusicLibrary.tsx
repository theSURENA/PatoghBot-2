import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Disc3, FolderOpen, ListMusic, Plus, Trash2, Upload } from 'lucide-react';
import type { Board } from '../components/MiniPlayer';
import { requestApi } from '../api/client';
import { AmberButton, GlassButton } from '../components/ui/GlassPrimitives';
import { usePatogh } from '../context/PatoghContext';

type Entry = { audio_id: string; title: string; channel_title?: string; duration_sec: number };
type Playlist = { id: number; name: string; revision: number; items: Entry[] };
type Library = { files: Entry[]; lists: Playlist[] };
const resource = '/api/songs/library';
const fa = (n: number) => n.toLocaleString('fa-IR');
const load = () => requestApi<Library>(resource, { cache: 'no-store' });
const blank: Library = { files: [], lists: [] };
function duration(file: File) {
  return new Promise<number>((resolve, reject) => {
    const media = document.createElement('audio');
    const url = URL.createObjectURL(file);
    const timeout = setTimeout(done, 10000);
    function done() {
      const seconds = Math.ceil(media.duration);
      clearTimeout(timeout);
      media.onloadedmetadata = media.onerror = null;
      media.removeAttribute('src');
      media.load();
      URL.revokeObjectURL(url);
      if (Number.isFinite(seconds) && seconds > 0) resolve(seconds);
      else reject(Error('این فایل در مرورگر قابل خواندن نیست.'));
    }
    media.preload = 'metadata';
    media.onloadedmetadata = done;
    media.onerror = done;
    media.src = url;
  });
}
export function MusicLibrary({
  board,
  demo,
  busy,
  add,
  enqueue,
}: {
  board: Board;
  demo: boolean;
  busy: boolean;
  add: (data: Record<string, unknown>) => Promise<void>;
  enqueue: (list: Playlist) => Promise<boolean>;
}) {
  const { showToast, session } = usePatogh();
  const [tab, open] = useState<'lists' | 'files' | ''>('');
  const [data, set] = useState<Library>(blank);
  const [selected, select] = useState(0);
  const [title, name] = useState('');
  const [pending, wait] = useState(false);
  const [ready, loaded] = useState(demo);
  const [error, fail] = useState('');
  const [refresh, reload] = useState(0);
  const [file, pick] = useState<File | null>(null);
  const [fileTitle, edit] = useState('');
  const [artist, credit] = useState('');
  const [choice, choose] = useState('');
  const list = data.lists.find((l) => l.id === selected) ?? data.lists[0];
  const locked = pending || busy || !ready;
  useEffect(() => {
    if (demo) return;
    loaded(false);
    set(blank);
    fail('');
    let live = true;
    void load().then((r) => {
      if (!live) return;
      if (r.ok && r.data && Array.isArray(r.data.lists) && Array.isArray(r.data.files)) {
        set(r.data);
        loaded(true);
      } else fail(r.error || 'دریافت کتابخانه انجام نشد.');
    });
    return () => {
      live = false;
    };
  }, [demo, refresh, session.channel]);
  const tracks = [board.current, ...board.queue, ...board.history]
    .filter((t) => t && (demo || t.audio_id))
    .map((t) => ({
      key: 'song-' + t!.id,
      song: t!.id,
      title: t!.title,
      audio_id: t!.audio_id || 'sample-' + t!.id,
      duration_sec: t!.duration_sec || 0,
      channel_title: t!.channel_title || '',
      file: undefined as string | undefined,
    }));
  const options = [
    ...tracks,
    ...data.files.map((t) => ({ ...t, key: 'file-' + t.audio_id, file: t.audio_id, song: undefined })),
  ].filter(
    (t, i, all) =>
      all.findIndex((v) => v.audio_id === t.audio_id) === i &&
      !list?.items.some((v) => v.audio_id === t.audio_id),
  );
  const track = options.find((t) => t.key === choice) ?? options[0];
  async function change(action: string, key?: string, to?: number) {
    if (locked) return;
    if (action === 'delete' && !confirm('پلی‌لیست «' + list.name + '» حذف شود؟ قطعه‌های صف باقی می‌مانند.'))
      return;
    if (action === 'create' && !title.trim()) return;
    if (action === 'add' && !track) return;
    const label = action === 'rename' ? prompt('نام تازهٔ پلی‌لیست', list.name) : title;
    if (action === 'rename' && !label?.trim()) return;
    const next = {
      ...(action === 'create' ? { id: Date.now(), name: '', revision: 0, items: [] } : list),
      revision: action === 'create' ? 1 : list.revision + 1,
    };
    next.items = [...next.items];
    if (action === 'create' || action === 'rename') next.name = label!.trim().replace(/\s+/g, ' ');
    if (action === 'add') next.items.push(track);
    if (action === 'remove') next.items = next.items.filter((t) => t.audio_id !== key);
    if (action === 'move')
      next.items.splice(
        to!,
        0,
        ...next.items.splice(
          next.items.findIndex((t) => t.audio_id === key),
          1,
        ),
      );
    wait(true);
    fail('');
    try {
      if (demo) {
        set({
          ...data,
          lists:
            action === 'create'
              ? [next, ...data.lists]
              : action === 'delete'
                ? data.lists.filter((l) => l.id !== next.id)
                : data.lists.map((l) => (l.id === next.id ? next : l)),
        });
      } else {
        const r = await requestApi<{ id: number }>(resource + '/playlists', {
          method: 'POST',
          body: JSON.stringify({
            id: list?.id,
            revision: list?.revision,
            action,
            name: next.name,
            song: track?.song,
            file: track?.file,
            key,
            to,
          }),
        });
        if (!r.ok || !r.data?.id) {
          if (r.status === 409 && action !== 'create') reload((n) => n + 1);
          return fail(r.error || 'تغییر فهرست ثبت نشد.');
        }
        next.id = r.data.id;
        const read = await load();
        const saved = read.data?.lists.find((l) => l.id === next.id);
        if (
          !read.ok ||
          !read.data ||
          (action === 'delete'
            ? !!saved
            : !saved ||
              saved.revision !== next.revision ||
              saved.name !== next.name ||
              saved.items.map((t) => t.audio_id).join(',') !== next.items.map((t) => t.audio_id).join(','))
        ) {
          reload((n) => n + 1);
          return fail('ذخیرهٔ تغییر تأیید نشد. فهرست را دوباره بررسی کن.');
        }
        set(read.data);
        showToast('تغییر پلی‌لیست ثبت شد.', 'success');
      }
      if (action === 'create') name('');
      select(action === 'delete' ? 0 : next.id);
      choose('');
    } finally {
      wait(false);
    }
  }
  async function updateFile(remove?: Entry) {
    if (locked || demo) return;
    if (remove && !confirm('فایل «' + remove.title + '» از کتابخانه حذف شود؟')) return;
    wait(true);
    fail('');
    try {
      let key = remove?.audio_id;
      if (remove) {
        const r = await requestApi(resource + '/files/' + key, { method: 'DELETE' });
        if (!r.ok) return fail(r.error || 'حذف انجام نشد.');
      } else {
        if (!file || !fileTitle.trim()) return fail('فایل و نام آهنگ را انتخاب کن.');
        if (file.size > 15 * 1024 * 1024) return fail('حجم فایل باید حداکثر ۱۵ مگابایت باشد.');
        const seconds = await duration(file);
        if (seconds > board.settings.max_duration_sec) return fail('قطعه از سقف زمانی کانال بلندتر است.');
        const meta = encodeURIComponent(
          JSON.stringify({ title: fileTitle.trim(), artist: artist.trim(), duration: seconds }),
        );
        const r = await requestApi<{ item: Entry }>(resource + '/files', {
          method: 'POST',
          body: file,
          headers: { 'Content-Type': 'application/octet-stream', 'X-Music-Metadata': meta },
        });
        if (!r.ok || !r.data?.item) return fail(r.error || 'بارگذاری انجام نشد.');
        key = r.data.item.audio_id;
      }
      const read = await load();
      if (!read.ok || !read.data || read.data.files.some((t) => t.audio_id === key) === !!remove) {
        reload((n) => n + 1);
        return fail('تغییر کتابخانه تأیید نشد.');
      }
      set(read.data);
      if (!remove) {
        pick(null);
        edit('');
        credit('');
      }
      showToast(remove ? 'فایل حذف شد.' : 'قطعه به کتابخانه اضافه شد.', 'success');
    } catch {
      fail('فایل خوانده نشد. قالب و اتصال را بررسی کن.');
    } finally {
      wait(false);
    }
  }
  const msg = (t: Entry) => (
    <div className="music-title">
      <strong dir="auto">{t.title}</strong>
      <small>
        {t.channel_title}{' '}
        {t.duration_sec
          ? fa(Math.floor(t.duration_sec / 60)) + ' دقیقه و ' + fa(t.duration_sec % 60) + ' ثانیه'
          : ''}
      </small>
    </div>
  );
  return (
    <section className="music-library" aria-label="کتابخانهٔ موسیقی کانال">
      <div className="music-nav">
        <button aria-expanded={tab === 'lists'} onClick={() => open(tab === 'lists' ? '' : 'lists')}>
          <ListMusic size={17} />
          پلی‌لیست‌ها <span>{fa(data.lists.length)}</span>
        </button>
        {!demo && (
          <button aria-expanded={tab === 'files'} onClick={() => open(tab === 'files' ? '' : 'files')}>
            <FolderOpen size={17} />
            فایل‌های من <span>{fa(data.files.length)}</span>
          </button>
        )}
      </div>
      {tab && (
        <div className="music-body">
          {error && (
            <div role="alert">
              {error}{' '}
              <button
                onClick={() => {
                  fail('');
                  reload((v) => v + 1);
                }}
              >
                بازخوانی
              </button>
            </div>
          )}
          {tab === 'lists' ? (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void change('create');
                }}
              >
                <input
                  className="glass-input"
                  aria-label="نام پلی‌لیست"
                  placeholder="نام پلی‌لیست جدید"
                  maxLength={60}
                  value={title}
                  onChange={(e) => name(e.target.value)}
                />
                <GlassButton type="submit" disabled={locked || !title.trim()}>
                  <Plus size={16} />
                  ساخت
                </GlassButton>
              </form>
              {list ? (
                <>
                  <div className="music-line">
                    <select
                      className="glass-input"
                      aria-label="پلی‌لیست فعال"
                      value={list.id}
                      onChange={(e) => {
                        select(+e.target.value);
                        choose('');
                        fail('');
                      }}
                      disabled={locked}
                    >
                      {data.lists.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name} · {fa(l.items.length)} قطعه
                        </option>
                      ))}
                    </select>
                    <button disabled={locked} onClick={() => change('rename')}>
                      تغییر نام
                    </button>
                    <button disabled={locked} aria-label="حذف پلی‌لیست" onClick={() => change('delete')}>
                      <Trash2 size={16} />
                    </button>
                  </div>
                  {track ? (
                    <div className="music-line">
                      <select
                        className="glass-input"
                        aria-label="قطعه برای پلی‌لیست"
                        value={track.key}
                        onChange={(e) => choose(e.target.value)}
                      >
                        {options.map((t) => (
                          <option key={t.key} value={t.key}>
                            {t.title}
                            {t.channel_title ? ' · ' + t.channel_title : ''}
                          </option>
                        ))}
                      </select>
                      <GlassButton disabled={locked} onClick={() => change('add')}>
                        افزودن به فهرست
                      </GlassButton>
                    </div>
                  ) : (
                    <p>قطعه‌ای از صف، تاریخچه یا فایل‌های خودت به این فهرست اضافه کن.</p>
                  )}
                  <div className="music-tracks">
                    {list.items.map((t, i) => (
                      <div className="music-line" key={t.audio_id}>
                        <span>{fa(i + 1)}</span>
                        {msg(t)}
                        <button
                          disabled={locked || i === 0}
                          aria-label="بالا بردن قطعه"
                          onClick={() => change('move', t.audio_id, i - 1)}
                        >
                          <ArrowUp size={16} />
                        </button>
                        <button
                          disabled={locked || i === list.items.length - 1}
                          aria-label="پایین بردن قطعه"
                          onClick={() => change('move', t.audio_id, i + 1)}
                        >
                          <ArrowDown size={16} />
                        </button>
                        <button
                          disabled={locked}
                          aria-label="حذف از پلی‌لیست"
                          onClick={() => change('remove', t.audio_id)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    ))}
                  </div>
                  {!!list.items.length && (
                    <AmberButton disabled={locked} onClick={() => void enqueue(list)}>
                      <ListMusic size={17} />
                      افزودن پلی‌لیست به صف
                    </AmberButton>
                  )}
                </>
              ) : (
                <p>فهرست بساز و قطعه‌های صف یا تاریخچه رو برای استریم بعدی نگه دار.</p>
              )}
            </>
          ) : (
            <>
              <p>
                فایل مجاز خودت رو اضافه کن تا با درخواست اسمش در چت، اول همین نسخه انتخاب بشه. هر فایل تا ۱۵
                مگابایت و کل کتابخانه تا ۱۰۰ مگابایت.
              </p>
              <label className="music-upload">
                <Upload size={16} />
                <span>{file?.name || 'انتخاب فایل صوتی'}</span>
                <input
                  type="file"
                  aria-label="فایل صوتی"
                  accept=".mp3,.wav,.ogg,.flac,.m4a"
                  disabled={locked}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    pick(f);
                    edit(f.name.replace(/\.[^.]+$/, '').slice(0, 180));
                    e.target.value = '';
                  }}
                />
              </label>
              {file && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void updateFile();
                  }}
                >
                  <input
                    className="glass-input"
                    required
                    aria-label="عنوان فایل"
                    maxLength={180}
                    value={fileTitle}
                    onChange={(e) => edit(e.target.value)}
                  />
                  <input
                    className="glass-input"
                    placeholder="خواننده (اختیاری)"
                    aria-label="خواننده"
                    maxLength={120}
                    value={artist}
                    onChange={(e) => credit(e.target.value)}
                  />
                  <AmberButton type="submit" disabled={locked}>
                    {pending ? 'در حال ثبت…' : 'ثبت فایل'}
                  </AmberButton>
                </form>
              )}
              <div className="music-tracks">
                {data.files.map((t) => (
                  <div className="music-line" key={t.audio_id}>
                    <Disc3 size={18} />
                    {msg(t)}
                    <button disabled={locked} onClick={() => add({ audio_id: t.audio_id })}>
                      افزودن به صف
                    </button>
                    <button aria-label="حذف فایل" disabled={locked} onClick={() => updateFile(t)}>
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
