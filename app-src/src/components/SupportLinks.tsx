import { useEffect, useState } from 'react';
import { requestApi } from '../api/client';
import { usePatogh } from '../context/PatoghContext';
import { PrivateInput } from './PrivateInput';

type Links = { donofa: string; reymit: string };
type Platform = keyof Links;
const url = '/api/donations/links';
const LABEL: Record<Platform, string> = { donofa: 'دونوفا', reymit: 'ریمیت' };

// Recognise a public Donofa/Reymit page link anywhere in pasted text
// (a bare slug, a full URL, or a sentence containing one) and normalise it
// to the exact shape the server accepts. Returns null when nothing matches.
export function detectSupportLink(raw: string): { platform: Platform; link: string } | null {
  const text = String(raw || '').trim();
  const match = /(?:https?:\/\/)?(?:www\.)?(donofa\.(?:ir|com)|reymit\.ir)\/([\w.-]{1,80})/i.exec(text);
  if (!match) return null;
  const host = match[1].toLowerCase();
  const slug = match[2].replace(/\.+$/, '');
  if (!slug || /^\.+$/ .test(slug)) return null;
  return { platform: host.startsWith('reymit') ? 'reymit' : 'donofa', link: `https://${host}/${slug}` };
}

export function SupportLinks() {
  const { showToast } = usePatogh();
  const [links, setLinks] = useState<Links>();
  const [saved, setSaved] = useState<Links>();
  const [paste, setPaste] = useState('');
  const [suggestion, setSuggestion] = useState<{ platform: Platform; link: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    requestApi<Links>(url).then((r) => {
      if (r.ok && r.data) { setLinks(r.data); setSaved(r.data); }
      else setError(r.error || 'لینک‌ها خوانده نشدند.');
    });
  }, []);

  const dirty = !!links && !!saved && (links.donofa !== saved.donofa || links.reymit !== saved.reymit);

  const onPaste = (value: string) => {
    setPaste(value);
    setSuggestion(detectSupportLink(value));
  };
  const applySuggestion = () => {
    if (!suggestion || !links) return;
    setLinks({ ...links, [suggestion.platform]: suggestion.link });
    setPaste('');
    setSuggestion(null);
    showToast(`لینک ${LABEL[suggestion.platform]} در فیلد خودش نشست؛ بررسی و ذخیره کنید.`, 'info');
  };
  // Typing/pasting into a field auto-detects too: a Reymit link dropped in
  // the Donofa field is offered for its real home instead of failing save.
  const onField = (platform: Platform, value: string) => {
    if (!links) return;
    const detected = detectSupportLink(value);
    if (detected && detected.platform !== platform && value.trim().length > 8) {
      setSuggestion(detected);
      setPaste(value);
      return;
    }
    setLinks({ ...links, [platform]: detected && value.trim() !== detected.link && /https?:|www\./i.test(value) ? detected.link : value });
  };

  return (
    <form className="glass-panel rounded-3xl p-4 sm:p-5 space-y-3 text-sm" onSubmit={async (e) => {
      e.preventDefault();
      if (!links || busy) return;
      setBusy(true);
      const save = await requestApi<Links>(url, { method: 'PUT', body: JSON.stringify(links) });
      const read = save.ok ? await requestApi<Links>(url, { cache: 'no-store' }) : save;
      setBusy(false);
      if (!save.ok || !read.data || read.data.donofa !== save.data?.donofa || read.data.reymit !== save.data?.reymit)
        return setError(read.error || 'بازخوانی لینک‌ها تأیید نشد.');
      setLinks(read.data); setSaved(read.data); setError('');
      showToast('لینک‌های حمایت ذخیره شد.', 'success');
    }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">لینک عمومی حمایت</h2>
        <span className="text-[11px] text-[var(--text-muted)]">برای دستور و تایمر حمایت در چت</span>
      </div>
      <p className="text-xs leading-6 text-[var(--text-secondary)]">
        لینک صفحهٔ دونوفا یا ریمیت را همین‌جا بچسبانید؛ خودمان تشخیص می‌دهیم مال کدام است و
        قبل از ذخیره برای تأیید نشانش می‌دهیم. فیلدها هم مستقیم قابل ویرایش‌اند و جای خالی از پیام حذف می‌شود.
      </p>
      {error && <p role="alert" className="text-xs text-[var(--danger)]">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <PrivateInput dir="ltr" disabled={busy || !links} value={paste}
          placeholder="لینک دونوفا یا ریمیت را بچسبانید…"
          className="glass-input rounded-xl px-3 py-2 flex-1 min-w-[220px] text-left"
          onChange={(e) => onPaste(e.target.value)} />
        {paste && !suggestion && <span className="text-[11px] text-[var(--accent-ink)]">لینک دونوفا/ریمیت در این متن پیدا نشد.</span>}
      </div>
      {suggestion && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2 text-xs" role="status">
          <span>تشخیص دادیم: لینک <strong>{LABEL[suggestion.platform]}</strong></span>
          <bdi dir="ltr" className="font-mono font-bold text-[var(--accent-ink)]">{suggestion.link}</bdi>
          <button type="button" onClick={applySuggestion} className="amber-cta px-3 py-1.5 rounded-full font-extrabold">تأیید و نشاندن در فیلد {LABEL[suggestion.platform]}</button>
          <button type="button" onClick={() => { setSuggestion(null); setPaste(''); }} className="glass-btn px-3 py-1.5 rounded-full">رد کردن</button>
        </div>
      )}
      {links && (
        <div className="flex flex-wrap items-end gap-3">
          {(['donofa', 'reymit'] as const).map((k) => (
            <label key={k} className="grid flex-1 min-w-[200px] gap-1.5 text-xs font-semibold">
              {LABEL[k]}
              <PrivateInput dir="ltr" disabled={busy} placeholder={'https://' + k + '.ir/…'}
                className="glass-input rounded-xl px-3 py-2 text-left"
                value={links[k]} onChange={(e) => onField(k, e.target.value)} />
            </label>
          ))}
          <button disabled={busy || !dirty} className="amber-cta px-5 py-2 rounded-full font-extrabold disabled:opacity-45">
            {dirty ? 'ذخیرهٔ لینک‌ها' : 'ذخیره شده'}
          </button>
        </div>
      )}
    </form>
  );
}
