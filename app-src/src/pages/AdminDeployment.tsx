import { CheckCircle2, ChevronLeft, CircleAlert, ExternalLink, GitBranch, GitCommitHorizontal, RefreshCw, Rocket, Server, ShieldCheck, Unplug } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePatogh } from '../context/PatoghContext';
import { requestAdmin } from '../api/admin';
import { GlassCard, GlassButton, StatusBadge } from '../components/ui/GlassPrimitives';
import { SurfaceState } from '../components/ui/SurfaceState';

type DeploymentStatus = {
  mode: 'manual_vps'; can_deploy: false;
  local: { index_sha: string | null; asset: string | null; reported_sha: string | null };
  upstream: { state: 'available' | 'unavailable'; sha: string | null; index_sha: string | null; committed_at: number | null; checked_at: number };
  frontend: 'matches' | 'different' | 'unknown';
  revision: 'matches' | 'different' | 'unknown';
  links: { actions: string; main: string; instructions: string };
};
const date = (n: number | null) => n ? new Date(n).toLocaleString('fa-IR', { timeZone: 'Asia/Tehran' }) : 'نامشخص';
const short = (s: string | null) => s ? s.slice(0, 12) : 'نامشخص';
const compare = { matches: 'مطابق', different: 'متفاوت', unknown: 'قابل تأیید نیست' };
function Comparison({ value }: { value: DeploymentStatus['frontend'] }) {
  return <StatusBadge tone={value === 'matches' ? 'success' : value === 'different' ? 'accent' : 'muted'}>{
    value === 'matches' ? <CheckCircle2 size={14}/> : value === 'different' ? <CircleAlert size={14}/> : <Unplug size={14}/>
  }{compare[value]}</StatusBadge>;
}
export function AdminDeployment({ openLogs }: { openLogs: () => void }) {
  const { adminSessionToken } = usePatogh();
  const [data, setData] = useState<DeploymentStatus>();
  const [loading, wait] = useState(true);
  const [error, fail] = useState('');
  const serial = useRef(0);
  const read = useCallback(async () => {
    const id = ++serial.current;
    wait(true); fail('');
    const r = await requestAdmin<DeploymentStatus>('/admin/api/deployment', { cache: 'no-store' }, adminSessionToken);
    if (id !== serial.current) return;
    wait(false);
    if (!r.ok || !r.data?.local || !r.data?.upstream) { setData(undefined); fail(r.error || 'وضعیت انتشار خوانده نشد.'); return; }
    setData(r.data);
  }, [adminSessionToken]);
  useEffect(() => { void read(); return () => { serial.current++; }; }, [read]);
  return <div className="admin-release-grid">
    <GlassCard className="admin-release-main">
      <div className="admin-block-heading"><span className="admin-card-icon"><GitBranch size={20}/></span><div><h2>مقایسهٔ نسخهٔ سایت</h2><p>اطلاعات ساخت در زمان راه‌اندازی سرور و آخرین نسخهٔ شاخهٔ main</p></div><GlassButton className="admin-inline-action" disabled={loading} aria-busy={loading} onClick={() => void read()}><RefreshCw size={15}/> تازه‌سازی</GlassButton></div>
      {error && <SurfaceState kind="error" title={error} onAction={read}/>}
      {!data && loading && <SurfaceState kind="loading" compact title="در حال بررسی نسخه‌ها…"/>}
      {data && <>
        {data.upstream.state !== 'available' && <div className="admin-release-note" role="status"><Unplug size={18}/><p>گیت‌هاب در دسترس سرور نبود؛ آخرین نسخه قابل تأیید نیست. می‌توانید بعداً دوباره بررسی کنید.</p></div>}
        <div className="admin-release-versions">
          <section><div className="admin-release-version-label"><Server size={18}/> ساخت در زمان راه‌اندازی سرور</div><dl><div><dt>نسخهٔ گزارش‌شده</dt><dd><bdi title={data.local.reported_sha || undefined}>{short(data.local.reported_sha)}</bdi></dd></div><div><dt>ورودی داشبورد</dt><dd><bdi>{data.local.asset || 'نامشخص'}</bdi></dd></div></dl></section>
          <section><div className="admin-release-version-label"><GitCommitHorizontal size={18}/> آخرین کامیت main</div><dl><div><dt>شناسهٔ نسخه</dt><dd><bdi title={data.upstream.sha || undefined}>{short(data.upstream.sha)}</bdi></dd></div><div><dt>زمان ثبت</dt><dd>{date(data.upstream.committed_at)}</dd></div></dl></section>
        </div>
        <div className="admin-release-checks">
          <div><div><strong>فایل ورودی داشبورد</strong><p>مقایسهٔ دقیق محتوای HTML؛ این بررسی فقط فایل ورودی داشبورد را تأیید می‌کند.</p></div><Comparison value={data.frontend}/></div>
          <div><div><strong>نسخهٔ گزارش‌شدهٔ سرور</strong><p>برای مقایسهٔ کل نسخه، فرایند انتشار باید شناسهٔ کامیت اجراشده را در سرور ثبت کند.</p></div><Comparison value={data.revision}/></div>
        </div>
        <p className="admin-release-timestamp">آخرین بررسی: {date(data.upstream.checked_at)} · نتیجهٔ گیت‌هاب تا حدود ۹۰ ثانیه کش می‌شود.</p>
      </>}
    </GlassCard>
    <GlassCard className="admin-release-plan">
      <div className="admin-block-heading"><span className="admin-card-icon"><Rocket size={20}/></span><div><h2>انتشار تغییرات</h2><p>مسیر تأییدشدهٔ پروژه</p></div></div>
      <div className="admin-release-warning"><ShieldCheck size={20}/><div><strong>انتشار مستقیم از پنل متصل نیست</strong><p>وب‌سایت فرمان Git، SSH یا ری‌استارت را اجرا نمی‌کند. اتصال یک فرایند انتشار محدود و تأییدشده روی VPS لازم است.</p></div></div>
      <ol className="admin-release-steps">
        <li><span>۱</span><div><strong>بررسی آخرین تغییرات main</strong><p>کامیت و نتیجهٔ تست‌های تأییدشده را بررسی کنید.</p></div></li>
        <li><span>۲</span><div><strong>پشتیبان‌گیری قبل از انتشار</strong><p>از دیتابیس نسخهٔ قابل بازیابی تهیه کنید.</p></div></li>
        <li><span>۳</span><div><strong>انتشار از مسیر VPS</strong><p>براساس راهنمای سرور؛ سپس نسخه و سلامت سرویس را بررسی کنید.</p></div></li>
      </ol>
      <a className="amber-cta admin-release-link" href="https://github.com/theSURENA/PatoghBot-2/actions/workflows/test.yml" target="_blank" rel="noopener noreferrer">باز کردن بررسی انتشار <ExternalLink size={16}/></a>
      <a className="glass-btn admin-release-link" href="https://github.com/theSURENA/PatoghBot-2/commits/main/" target="_blank" rel="noopener noreferrer">تغییرات شاخهٔ main <ExternalLink size={15}/></a>
      <a className="glass-btn admin-release-link" href="https://github.com/theSURENA/PatoghBot-2/blob/main/DEPLOYMENT.md" target="_blank" rel="noopener noreferrer">راهنمای انتشار VPS <ExternalLink size={15}/></a>
      <button className="admin-text-link" onClick={openLogs}>بررسی گزارش‌های سلامت <ChevronLeft size={17}/></button>
    </GlassCard>
  </div>;
}
