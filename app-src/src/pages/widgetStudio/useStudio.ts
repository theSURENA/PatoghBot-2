import { useEffect, useRef, useState } from 'react';
import { artFor } from '../../../../public/widget-engine/collection.mjs';
import { applyThemeToConfig } from './design/themes.mjs';
import { requestApi } from '../../api/client';
import { usePatogh } from '../../context/PatoghContext';
import {
  registry,
  settings,
  migrateConfig,
  type Config,
  type CustomTheme,
  type Snapshot,
  type Status,
  type Version,
} from './registry';

const STORAGE_V2_KEY = 'patogh-widgets-v2';
const STORAGE_V1_KEY = 'patogh-widgets-v1';
const CUSTOM_THEMES_KEY = 'patogh-widget-custom-themes';
const FAV_SKINS_KEY = 'patogh-widget-fav-skins';

function apiFor(kind: string) {
  return function api<T>(path = '', body?: object) {
    return requestApi<T>('/api/widget-studio/' + kind + path, {
      cache: 'no-store',
      headers: { 'X-Patogh-Widget': '1' },
      ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    });
  };
}
// Server normalization can change property order, especially inside saved layers.
const canonical = (config:Config) => JSON.stringify(config,(_key,value)=>
  value && typeof value==='object' && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(k=>[k,value[k]])) : value);
const same = (a:Config,b:Config) => canonical(a)===canonical(b);
const message = (reason: string, fallback: string) => (/[آ-ی]/.test(reason || '') ? reason : fallback);

export function readDemoStore(): Record<string, Config> {
  try {
    const v2 = localStorage.getItem(STORAGE_V2_KEY);
    if (v2) return JSON.parse(v2) || {};
    const v1 = localStorage.getItem(STORAGE_V1_KEY);
    if (v1) {
      const parsed = JSON.parse(v1) || {};
      const migrated: Record<string, Config> = {};
      for (const [k, v] of Object.entries(parsed)) {
        migrated[k] = migrateConfig(v, k);
      }
      localStorage.setItem(STORAGE_V2_KEY, JSON.stringify(migrated));
      return migrated;
    }
  } catch {
    /* مرورگر ممکن است localStorage را محدود کند */
  }
  return {};
}

function writeDemoStore(store: Record<string, Config>) {
  try {
    localStorage.setItem(STORAGE_V2_KEY, JSON.stringify(store));
  } catch {
    /* نادیده گرفتن محدودیت ذخیره‌سازی */
  }
}

export function loadCustomThemes(): CustomTheme[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_THEMES_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function saveCustomThemes(list: CustomTheme[]) {
  try {
    const payload=JSON.stringify(list);
    localStorage.setItem(CUSTOM_THEMES_KEY, payload);
    return localStorage.getItem(CUSTOM_THEMES_KEY)===payload;
  } catch {return false}
}

export function loadFavoriteSkins(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(FAV_SKINS_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function saveFavoriteSkins(list: string[]) {
  try {
    localStorage.setItem(FAV_SKINS_KEY, JSON.stringify(list));
  } catch {}
}

export function stripGeometry(cfg: Config): Partial<Config> {
  // Never transport credentials, scripts, channel data or event rules as styling.
  const {theme,skin,colors,style,mode,font,accent,textColor,bgColor,bgOpacity,radius,padding,
    shadow,textSize,frame,texture,decor,backgroundGradient,progressGradient,typography,shape}=cfg;
  return {theme,skin,colors,style,mode,font,accent,textColor,bgColor,bgOpacity,radius,padding,
    shadow,textSize,frame,texture,decor,backgroundGradient,progressGradient,typography,shape};

}

export function useStudio(kind: string) {
  const widget = registry.get(kind) ?? registry.get('W00') ?? {
    id: kind || 'W00',
    title: 'ویجت',
    category: 'عمومی',
    width: 640,
    height: 360,
    portrait: [420, 640],
  };
  const defaults: Config = settings(kind);
  const api = apiFor(kind);
  const [eventType, setEventType] = useState('follow');
  const { session, showToast } = usePatogh();
  const demo = session.isDemo;
  const [document, setDocument] = useState<Snapshot>();
  const [status, setStatus] = useState<Status>();
  const [draft, setDraft] = useState<Config>(() => {
    if (demo) {
      const store = readDemoStore();
      if (store[kind]) return settings(kind, store[kind]);
    }
    return defaults;
  });
  const [demoSaved,setDemoSaved] = useState<Config | undefined>(() => demo ? readDemoStore()[kind] : undefined);
  const [versions, setVersions] = useState<Version[]>([]);
  const [past, setPast] = useState<Config[]>([]);
  const [future, setFuture] = useState<Config[]>([]);
  const [loadingError, setLoadingError] = useState('');
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [deferred, setDeferred] = useState(false);
  const [offline, setOffline] = useState(false);
  const [conflict, setConflict] = useState<Snapshot>();
  const [manualLink, setManualLink] = useState('');
  const [customThemes, setCustomThemes] = useState<CustomTheme[]>(() => loadCustomThemes());
  const [favoriteSkins, setFavoriteSkins] = useState<string[]>(() => loadFavoriteSkins());
  const dirty = demo ? !same(draft, demoSaved || defaults) : !!document && !same(draft, document.config);
  useEffect(()=>{
    if (!dirty) return;
    const leave=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
    window.addEventListener('beforeunload',leave);
    return ()=>window.removeEventListener('beforeunload',leave);
  },[dirty]);
  const key = 'widget-draft:' + document?.id;
  const writing = useRef(false);

  function accept(data: Snapshot) {
    const migrated = settings(kind, data.config);
    setDocument({ ...data, config: migrated });
    setStatus(data);
    setDraft(migrated);
    setOffline(false);
    setConflict(undefined);
    setSaveError('');
    setDeferred(false);
  }
  useEffect(() => {
    if (demo) return;
    let active = true;
    setLoadingError('');
    api<Snapshot>('/open', {}).then(({ data, error }) => {
      if (!active) return;
      if (!data?.id || !data?.config)
        return setLoadingError(message(error, 'ویجت بارگذاری نشد. اتصال را بررسی کنید.'));
      accept(data);
      try {
        const stored = JSON.parse(localStorage.getItem('widget-draft:' + data.id) || 'null');
        if (stored?.config && !same(stored.config, data.config)) {
          setDraft(settings(kind, stored.config));
          if (stored.revision !== data.revision) setConflict(data);
          else setSaveError('پیش‌نویس ذخیره‌نشده را برگرداندیم.');
        }
      } catch {
        /* Private browsing can disable the optional cache. */
      }
    });
    return () => {
      active = false;
    };
  }, [demo, retry, session.channel]);

  useEffect(() => {
    if (!document || document.deletedAt) return;
    let active = true;
    async function refresh() {
      if (window.document.hidden || writing.current) return;
      const result = await api<Status & { revision: number }>('/status');
      if (!active || writing.current) return;
      setOffline(!result.ok);
      if (result.data) setStatus(result.data);
      if (result.status === 410 || result.data?.revision > document.revision) {
        const current = await api<Snapshot>();
        if (active && !writing.current && current.data) {
          if (dirty) setConflict(current.data);
          else accept(current.data);
        }
      }
    }
    const interval = setInterval(refresh, 2500);
    window.addEventListener('online', refresh);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener('online', refresh);
    };
  }, [document, dirty]);

  function edit(patch: Partial<Config>) {
    setPast((list) => [...list.slice(-49), draft]);
    setFuture([]);
    setSaveError('');
    setDeferred(false);
    setDraft((prev) => ({ ...prev, ...patch }));
  }

  function applyStyleToAll(sameCategoryOnly = false) {
    if (!demo) return;
    const store = readDemoStore();
    const style = stripGeometry(draft);
    let count = 0;
    for (const [id, meta] of registry.entries() as any) {
      if (['W24','W26','scene','W17e'].includes(id) || (draft.theme.startsWith('art-')&&!artFor(id,draft.theme))) continue;
      if (sameCategoryOnly && meta.category !== widget.category) continue;
      const existing = store[id] ? settings(id, store[id]) : settings(id);
      store[id] = { ...existing, ...style };
      count++;
    }
    writeDemoStore(store);
    showToast(`استایل روی ${count} ویجت اعمال شد (اندازه و جایگاه دست نخورد).`, 'success');
  }

  async function copyStyleFrom(sourceKind: string) {
    const copy=(cfg:Config)=>{
      if(cfg.theme.startsWith('art-')&&!artFor(kind,cfg.theme))return showToast('این تم با ویجت فعلی سازگار نیست.', 'error');
      edit(stripGeometry(cfg));
    };
    if (!demo) {
      const response=await apiFor(sourceKind)<Snapshot>();
      if (!response.data?.config || response.data.deletedAt)
        return showToast('این ویجت هنوز تنظیمات ذخیره‌شده ندارد.', 'error');
      copy(settings(sourceKind,response.data.config));
      return;
    }
    const store = readDemoStore();
    const sourceCfg = store[sourceKind] ? settings(sourceKind, store[sourceKind]) : settings(sourceKind);
    copy(sourceCfg);
  }

  function addCustomTheme(nameFa: string) {
    const clean = nameFa.trim().slice(0, 40);
    if (!clean) return;
    const id = 'custom-' + crypto.randomUUID();
    const c = draft.colors;
    const bg = c?.background || draft.bgColor || '#14101C';
    const text = c?.text || draft.textColor || '#F4F1EA';
    const accent = c?.accent || draft.accent || '#2A5C42';
    const secondary = c?.secondary || accent;
    const entry: CustomTheme = {
      kind,baseTheme:draft.theme,
      id,
      slug: id,
      name: clean,
      nameFa: clean,
      descriptionFa: 'تم شخصی ساخته‌شده در استودیو',
      family: 'minimal',
      isCustom: true,
      skin: draft.skin,
      soundPack: draft.sound?.pack || 'patogh',
      tags: ['شخصی'],
      dark: { ...c, bg, text, accent, secondary },
      light: { ...c, bg, text, accent, secondary },
      accent,
      bgColor: bg,
      textColor: text,
      preview: { bg, surface: bg, accent, text, secondary },
      decor: { ...(draft.decor || {}) },
      design: {
        model:draft.layout.model,typography:draft.typography,textSize:draft.textSize,
        mode: draft.mode,
        style: draft.style,
        font: draft.font,
        radius: draft.radius,
        padding: draft.padding,
        bgOpacity: draft.bgOpacity,
        frame: draft.frame,
        texture: draft.texture,
        shape: draft.shape,
        animation: draft.animation,
        backgroundGradient: draft.backgroundGradient,
        progressGradient: draft.progressGradient,
      },
    };
    const next = [entry, ...customThemes];
    if(!saveCustomThemes(next))return showToast('ذخیره در این مرورگر ممکن نشد.','error');
    setCustomThemes(next);

    showToast(`تم «${clean}» فقط در کتابخانهٔ شخصی این مرورگر ذخیره شد.`, 'success');
  }

  function deleteCustomTheme(id: string) {
    const next = customThemes.filter((t) => t.id !== id);
    if(!saveCustomThemes(next))return showToast('ذخیره در این مرورگر ممکن نشد.','error');
    setCustomThemes(next);
    showToast('تم شخصی حذف شد.', 'info');
  }

  function importCustomTheme(raw: any): boolean {
    if (!raw || typeof raw !== 'object' || !(raw.nameFa || raw.name)) return false;
    const id = 'custom-' + crypto.randomUUID();
    const item: CustomTheme = {
      ...raw,
      id,
      slug: id,
      isCustom: true,
      nameFa: String(raw.nameFa || raw.name).slice(0, 40),
      name: String(raw.name || raw.nameFa).slice(0, 40),
      tags: Array.isArray(raw.tags) ? raw.tags : ['شخصی'],
    };
    if(typeof item.baseTheme!=='undefined'&&typeof item.baseTheme!=='string')return false;
    item.descriptionFa=String(raw.descriptionFa||'تم شخصی').slice(0,120);
    item.tags=item.tags.map(String).slice(0,10);
    if(!item.dark || typeof item.dark!=='object' || !item.dark.bg || !item.dark.accent || !item.dark.text)return false;
    const target=item.kind || kind;
    if(!registry.has(target)|| (item.baseTheme?.startsWith('art-')&&!artFor(target,item.baseTheme)))return false;
    try{settings(target,applyThemeToConfig(settings(target),item),true)}catch{return false}
    const next=[item,...loadCustomThemes()];
    if(!saveCustomThemes(next))return false;
    setCustomThemes(next);
    showToast(`تم «${item.nameFa}» وارد شد.`, 'success');
    return true;
  }

  function toggleFavoriteSkin(skinId: string) {
    const next = favoriteSkins.includes(skinId)
      ? favoriteSkins.filter((s) => s !== skinId)
      : [...favoriteSkins, skinId];
    setFavoriteSkins(next);
    saveFavoriteSkins(next);
  }

  function undo(redo = false) {
    const list = redo ? future : past;
    if (!list.length || busy) return;
    (redo ? setPast : setFuture)((items) => [...items.slice(-49), draft]);
    (redo ? setFuture : setPast)(list.slice(0, -1));
    setDraft(list.at(-1));
  }
  function cache() {
    try {
      localStorage.setItem(key, JSON.stringify({ revision: document.revision, config: draft }));
    } catch {
      showToast('این مرورگر اجازهٔ نگه‌داشتن پیش‌نویس را نمی‌دهد. این صفحه را باز نگه دارید.', 'error');
    }
  }
  useEffect(() => {
    if (document && dirty) cache();
    if (document && !dirty) {
      // A rejected explicit save of an unchanged initial config is still an
      // error. Only a later edit, explicit discard, or verified save clears it.
      setDeferred(false);
      try { localStorage.removeItem(key); } catch {}
    }
  }, [draft, dirty, document?.id]);

  function discard() {
    accept(conflict || document);
    try {
      localStorage.removeItem(key);
    } catch {}
  }
  async function save() {
    if (demo) {
      try {
        const payload = JSON.stringify({...readDemoStore(), [kind]: draft});
        localStorage.setItem(STORAGE_V2_KEY,payload);
        if (localStorage.getItem(STORAGE_V2_KEY)!==payload) throw Error();
        setDemoSaved(draft);setSaveError('');
        showToast('نسخهٔ آزمایشی در این مرورگر ذخیره شد؛ روی OBS اثری ندارد.','success');
        return true;
      } catch {
        setSaveError('ذخیرهٔ آزمایشی در این مرورگر ممکن نشد.');
        return false;
      }
    }
    if (writing.current || !document || conflict) return false;
    writing.current = true;
    setBusy(true);
    setDeferred(false);
    try {
      let desired:Config;
      try { desired=settings(kind,draft,true) }
      catch {
        cache();
        setSaveError('مقدار یکی از تنظیمات معتبر نیست. متن، رنگ و اندازه‌ها را بررسی کنید.');
        return false;
      }
      const changedGoalSource=kind.startsWith('W05')&&desired.options.source!=='دستی'&&desired.options.source!==document.config.options.source;
      const write = await api<{ revision: number }>('/save', { revision: document.revision, config: desired,
        ...(changedGoalSource?{goalExpectedTotal:desired.options.baseline}:{}) });
      const read = await api<Snapshot>();
      const advanced=!!read.data?.config && read.data.revision > document.revision;
      const verified=advanced && same(settings(kind,read.data.config),desired) &&
        (!write.ok || read.data.revision === write.data?.revision);
      if (!verified) {
        cache();
        if (advanced) setConflict(read.data);
        setSaveError(advanced ? 'نسخهٔ سرور با پیش‌نویس فرق دارد.'
          : write.ok ? 'ذخیره هنوز تأیید نشده. دوباره بررسی کنید.'
          : 'ذخیره نشد. ' + message(write.error, 'اتصال را بررسی کنید.'));
        return false;
      }
      accept(read.data);
      try {
        localStorage.removeItem(key);
      } catch {}
      showToast(
        'ذخیره شد و از سرور بازخوانی شد.', 'success',
      );
      return true;
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!deferred || !dirty || conflict) return;
    const autosave = () => {
      if (navigator.onLine) void save();
    };
    const timer = setInterval(autosave, 8000);
    window.addEventListener('online', autosave);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', autosave);
    };
  }, [deferred, dirty, draft, conflict]);

  const [testing,setTesting]=useState(false);
  const [testNote,note]=useState('');
  const sending=useRef(false);
  const canTest=!!document?.config.enabled && !demo && !offline && !dirty && !conflict && !busy && !testing;
  async function test(){
    if(!canTest || sending.current)return;
    if(!confirm('این آزمایش در خروجی واقعی OBS برای بینندگان نمایش داده می‌شود. ارسال شود؟'))return;
    sending.current=true;
    setTesting(true);
    note('در حال ارسال نمونه به صف پخش…');
    try {
      const result=await api<Status>('/test',{id:crypto.randomUUID(),event:eventType});
      if(!result.ok || !result.data){
        const error=message(result.error,'تست ارسال نشد. اتصال را بررسی کن.');
        note(error);
        showToast(error,'error');
        return;
      }
      const state=result.data;
      setStatus(state);
      const text=!state.connected?'نمونه در صف است. منبع مرورگر را در نرم‌افزار پخش باز کن.':
        state.queue.paused?'نمونه در صف است. برای نمایش، پخش صف را ادامه بده.':
        'نمونه به صف پخش فرستاده شد. نشان TEST را روی تصویر بررسی کن.';
      note(text);
      showToast(text,'info');
    } finally {sending.current=false;setTesting(false)}
  }
  useEffect(()=>{note('')},[draft,eventType,status?.connected,status?.queue?.paused]);

  async function command(path: string, body: object) {
    const result = await api<Status>(path, body);
    if (result.ok) {
      setStatus(result.data);
    } else showToast(message(result.error, 'فرمان اجرا نشد.'), 'error');
  }
  async function copy(rotate = false, filtered = false, fullCanvas = false) {
    setManualLink('');
    const result = await api<{ url: string }>(
      filtered ? '/filtered-link' : rotate ? '/rotate' : '/link',
      filtered ? { event: eventType, confirmed: rotate } : rotate ? { confirmed: true } : {},
    );
    if (!result.data?.url) return showToast(message(result.error, 'دریافت لینک ممکن نشد.'), 'error');
    const sourceUrl = new URL(location.origin + result.data.url);
    if(fullCanvas && !filtered && !rotate) sourceUrl.searchParams.set('canvas','1');
    const url = sourceUrl.href;
    try {
      await navigator.clipboard.writeText(url);
      showToast(rotate ? 'لینک قبلی باطل و لینک جدید کپی شد.' : fullCanvas ? 'لینک خصوصی تمام‌بوم کپی شد.' : 'لینک خصوصی کپی شد.', 'success');
    } catch {
      setManualLink(url);
    }
    const read = await api<Snapshot>();
    if (read.data) {
      setStatus(read.data);
      setDocument((prev) => ({ ...prev, hasLink: read.data.hasLink, copyable: read.data.copyable }));
    }
  }
  async function toggleDelete() {
    const result = await api<Snapshot>(document.deletedAt ? '/restore' : '/delete', {
      revision: document.revision,
    });
    const read = await api<Snapshot>();
    if (result.ok && read.data?.revision === result.data.revision) {
      accept(read.data);
      setManualLink('');
    } else showToast('تغییر تأیید نشد. دوباره تلاش کنید.', 'error');
  }
  async function history() {
    const result = await api<{ versions: Version[] }>('/history');
    if (!result.data) {
      showToast('تاریخچه دریافت نشد.', 'error');
      return false;
    }
    setVersions(result.data.versions);
    return true;
  }
  return {
    demo,
    saved: demo ? !!demoSaved : !!document && (document.revision>1 || !same(document.config,defaults) || document.hasLink),
    widget,
    defaults,
    eventType,
    setEventType,
    document,
    status,
    draft,
    dirty,
    edit,
    undo,
    canUndo: !!past.length,
    canRedo: !!future.length,
    versions,
    history,
    loadingError,
    reload: () => setRetry((n) => n + 1),
    busy,
    save,
    saveError,
    offline,
    conflict,
    discard,
    rebase: () => {
      setDocument(conflict);
      setConflict(undefined);
      setSaveError('پیش‌نویس را بررسی و ذخیره کنید.');
    },
    deferred,
    defer: () => {
      cache();
      setDeferred(true);
    },
    copy,
    manualLink,
    hideLink: () => setManualLink(''),
    toggleDelete,
    review: (seq: number, approve: boolean) => command('/review', { seq, approve }),
    control: (action: string) => command('/control', { action, confirmed: action === 'clear' }),
    test,canTest,testNote,
    // ابزارهای حرفه‌ای نسخه ۲
    customThemes,
    addCustomTheme,
    deleteCustomTheme,
    importCustomTheme,
    favoriteSkins,
    toggleFavoriteSkin,
    applyStyleToAll,
    copyStyleFrom,

  };
}
