import { useEffect, useState } from 'react';
import { requestApi } from '../api/client';
import { usePatogh } from '../context/PatoghContext';

type Links = {donofa: string; reymit: string};
import { PrivateInput } from './PrivateInput';
const url = '/api/donations/links';
export function SupportLinks() {
  const {showToast} = usePatogh();
  const [links,setLinks] = useState<Links>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  useEffect(() => {
    requestApi<Links>(url).then(r => {
      if (r.ok && r.data) setLinks(r.data);
      else setError(r.error || 'لینک‌ها خوانده نشدند.');
    });
  }, []);
  return <form className="glass-panel rounded-3xl p-5 space-y-3 text-sm" onSubmit={async e => {
    e.preventDefault();
    if (!links || busy) return;
    setBusy(true);
    const save = await requestApi<Links>(url, {method:'PUT', body:JSON.stringify(links)});
    const read = save.ok ? await requestApi<Links>(url, {cache:'no-store'}) : save;
    setBusy(false);
    if (!save.ok || !read.data || read.data.donofa !== save.data?.donofa || read.data.reymit !== save.data?.reymit)
      return setError(read.error || 'بازخوانی لینک‌ها تأیید نشد.');
    setLinks(read.data);
    setError('');
    showToast('لینک‌های حمایت ذخیره شد.', 'success');
  }}>
    <h2 className="font-bold">لینک عمومی دستور و تایمر حمایت</h2>
    <p>فقط آدرس عمومی صفحهٔ حمایت را وارد کنید. جای خالی از پیام حذف می‌شود.</p>
    {error && <p role="alert">{error}</p>}
    {links && <div className="flex flex-wrap items-end gap-3">
      {(['donofa','reymit'] as const).map(k => <label key={k} className="grid flex-1 gap-2">
        {k === 'donofa' ? 'دونوفا' : 'ریمیت'}
        <PrivateInput dir="ltr" disabled={busy} placeholder={'https://' + k + '.ir/…'} className="glass-input rounded-xl p-2"
          value={links[k]} onChange={e => setLinks({...links,[k]:e.target.value})}/>
      </label>)}
      <button disabled={busy} className="amber-cta px-5 py-2 rounded-full">ذخیرهٔ لینک‌ها</button>
    </div>}
  </form>;
}
