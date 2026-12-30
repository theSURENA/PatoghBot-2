import { useEffect,useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { requestAdmin } from '../api/admin';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';

export function AdminSecondFactor() {
  const [secret, show] = useState('');
  const [code, edit] = useState('');
  const [recovery, setRecovery] = useState<string[]>([]);
  const [error, fail] = useState('');
  const [busy, wait] = useState(false);
  const [enabled,setEnabled]=useState<boolean|null>(null);
  const [devices,setDevices]=useState(0);
  const [confirmForget,setConfirmForget]=useState(false);
  async function loadStatus(){
    const r=await requestAdmin<{enabled:boolean;trusted_devices:number}>('/admin/api/totp/status');
    if(r.ok&&r.data){setEnabled(r.data.enabled);setDevices(r.data.trusted_devices||0);}
    else fail(r.error||'وضعیت امنیت خوانده نشد.');
  }
  useEffect(()=>{void loadStatus();},[]);
  async function forget(){
    if(!confirmForget){setConfirmForget(true);return;}
    wait(true);fail('');
    try{
      const r=await requestAdmin<{ok:boolean}>('/admin/api/totp/forget-devices',{method:'POST',body:'{}'});
      if(!r.ok||!r.data?.ok)return fail(r.error||'لغو اعتماد انجام نشد.');
      await loadStatus();setConfirmForget(false);
    }finally{wait(false);}
  }
  async function setup() {
    if (busy) return;
    wait(true);
    fail('');
    try {
      const r = await requestAdmin<{ secret: string }>('/admin/api/totp/setup', {
        method: 'POST',
        body: '{}',
      });
      if (!r.ok || !r.data?.secret) return fail(r.error || 'کلید راه‌اندازی دریافت نشد.');
      show(r.data.secret);
      edit('');
    } finally {
      wait(false);
    }
  }
  async function enable() {
    if (busy || !secret || !/^\d{6}$/.test(code)) return;
    wait(true);
    fail('');
    try {
      const r = await requestAdmin<{ ok: boolean; recovery_codes: string[] }>('/admin/api/totp/enable', {
        method: 'POST',
        body: JSON.stringify({ totp_code: code }),
      });
      if (!r.ok || !r.data?.ok || !r.data.recovery_codes?.length)
        return fail(r.error || 'فعال‌سازی تأیید نشد.');
      setRecovery(r.data.recovery_codes);
      await loadStatus();
      show('');
      edit('');
    } finally {
      wait(false);
    }
  }
  return (
    <GlassCard className="space-y-3">
      <h3 className="flex items-center gap-2 font-bold">
        <ShieldCheck size={18} />
        امنیت ورود و دستگاه‌های مورد اعتماد
      </h3>
      {recovery.length > 0 ? (
        <div className="space-y-3">
          <p role="status">
            ورود دومرحله‌ای فعال شد. قبل از خروج از این بخش کدهای بازیابی را در جای امن نگه دارید.
          </p>
          <div dir="ltr" className="grid grid-cols-2 sm:grid-cols-4 gap-2 select-all">
            {recovery.map((value) => (
              <code key={value} className="glass-panel text-center p-2 text-xs">
                {value}
              </code>
            ))}
          </div>
          <GlassButton onClick={() => setRecovery([])}>کدها را نگه داشتم</GlassButton>
        </div>
      ) : secret ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void enable();
          }}
        >
          <p>کلید خصوصی را در Google Authenticator وارد کنید و کد شش‌رقمی را بنویسید.</p>
          <code dir="ltr" className="block glass-panel select-all break-all p-3">
            {secret}
          </code>
          <div className="flex flex-wrap gap-2">
            <input
              aria-label="کد شش‌رقمی"
              autoComplete="one-time-code"
              placeholder="کد شش‌رقمی"
              className="glass-input px-3 py-2"
              dir="ltr"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) =>
                edit(
                  e.target.value.replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) % 16)).replace(/\D/g, ''),
                )
              }
            />
            <AmberButton type="submit" disabled={busy || code.length !== 6}>
              فعال‌سازی
            </AmberButton>
            <GlassButton
              disabled={busy}
              onClick={() => {
                show('');
                edit('');
                fail('');
              }}
            >
              انصراف
            </GlassButton>
          </div>
        </form>
      ) : enabled===true ? (
        <div className="space-y-2">
          <p role="status">Authenticator فعال است. در دستگاه جدید یک‌بار رمز و کد؛ پس از تأیید دستگاه، یکی از دو روش کافی است.</p>
          <p className="text-sm">دستگاه‌های مورد اعتماد: {devices.toLocaleString('fa-IR')}</p>
          <GlassButton disabled={busy||!devices} onClick={forget}>{confirmForget?'تأیید لغو اعتماد و خروج سایر دستگاه‌ها':'لغو اعتماد و خروج سایر دستگاه‌ها'}</GlassButton>
          {confirmForget&&<GlassButton onClick={()=>setConfirmForget(false)} disabled={busy}>انصراف</GlassButton>}
        </div>
      ) : (
        <>
          <p className="text-sm text-[var(--text-secondary)]">برای ورود امن با Google Authenticator، کلید راه‌اندازی و کد تأیید لازم است.</p>
          <GlassButton disabled={busy||enabled===null} onClick={setup}>شروع راه‌اندازی</GlassButton>
        </>
      )}
      {error && (
        <p role="alert" className="text-[var(--danger)]">
          {error}
        </p>
      )}
    </GlassCard>
  );
}
