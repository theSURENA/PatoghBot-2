import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, GraduationCap, Search } from 'lucide-react';
import { requestApi } from '../api/client';
import { publicResourceRoute } from '../utils/publicResourceRoutes';
import { GlassCard } from '../components/ui/GlassPrimitives';
import { SurfaceState } from '../components/ui/SurfaceState';

interface Article {id:number; title:string; category:string; keywords:string; content:string; updated_at:number;}
const normalize = (value: string) => value.normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u064B-\u065F\u0670]/g,'').replace(/\u200c/g,' ').toLocaleLowerCase('fa').trim();
const short = (text: string) => text.length > 145 ? text.slice(0,142).trimEnd() + '…' : text;
const day = (ms: number) => Number.isFinite(ms) && ms > 0 ? new Date(ms).toLocaleDateString('fa-IR', {year:'numeric',month:'long',day:'numeric',timeZone:'Asia/Tehran'}) : '';

function ArticleText({text}: {text:string}) {
  // Curated content is rendered as plain text (not HTML). Commands and
  // handles get an LTR island without disturbing Persian punctuation.
  return <>{text.split(/(\/mod PATOGHbot|\/start|PATOGHbot|!addcom|\$\(\w+\))/g).map((part,i)=>i%2?<bdi dir="ltr" key={i}>{part}</bdi>:part)}</>;
}
export function PublicBlog() {
  const articleId = publicResourceRoute(location.pathname)?.articleId;
  const [items, setItems] = useState<Article[]>();
  const [failure,setFailure] = useState('');
  const [retry,setRetry] = useState(0);
  const [query, setQuery] = useState('');
  const [category,setCategory] = useState('');
  useEffect(()=>{
    let stopped=false;
    setFailure('');
    requestApi<{items: Article[]}>('/api/help-faq',{cache:'no-store'}).then(r=>{
      if(stopped) return;
      if(r.ok && Array.isArray(r.data?.items)) {
        // Published records come from the existing admin help-article CRUD.
        setItems(r.data.items.filter(x=>Number.isSafeInteger(x.id)&& x.id>0 && typeof x.title==='string' && typeof x.content==='string' && typeof x.category==='string'));
      } else setFailure(r.error || 'نوشته‌های آموزشی در دسترس نیستند.');
    });
    return ()=>{stopped=true};
  },[retry]);
  const categories = useMemo(()=>Array.from(new Set(items?.map(x=>x.category)??[])),[items]);
  const matches = useMemo(()=>items?.filter(x=>(!category||x.category===category)&&normalize([x.title,x.category,x.content,x.keywords].join(' ')).includes(normalize(query)))??[],[items,query,category]);
  const selected=items?.find(x=>x.id===articleId);
  if (articleId) return <section className="resource-blog" aria-label="نوشتهٔ آموزشی">
    <a className="resource-back" href="/blog"><ArrowRight size={17}/> همهٔ آموزش‌ها</a>
    {failure?<SurfaceState compact kind="error" title={failure} onAction={()=>setRetry(x=>x+1)}/>:!items?<SurfaceState compact kind="loading" title="در حال دریافت نوشته…"/>:selected?
      <article className="resource-article">
        <span className="resource-kicker"><BookOpen size={16}/> {selected.category}</span>
        <h1>{selected.title}</h1>
        {day(selected.updated_at)&&<p className="resource-date">به‌روزرسانی: {day(selected.updated_at)}</p>}
        <div className="resource-content">{selected.content.split(/\n+/).filter(Boolean).map((paragraph,i)=><p key={i}><ArticleText text={paragraph}/></p>)}</div>
        <a className="resource-back" href="/blog">بازگشت به مرکز آموزش <ArrowLeft size={16}/></a>
      </article>:<SurfaceState compact kind="empty" title="این نوشته در دسترس نیست." >ممکن است نوشته حذف شده یا از انتشار خارج شده باشد.</SurfaceState>}
  </section>;
  return <section className="resource-blog" aria-label="مرکز آموزش">
    <div className="resource-hero">
      <div><span className="resource-kicker"><GraduationCap size={18}/> آکادمی پاتوق</span><h1>هر پخش، یک قدم حرفه‌ای‌تر</h1><p>راهنمای کار با ابزارها، از راه‌اندازی کانال تا مدیریت اتاق کنترل. نوشته‌ها مستقیماً از مرکز آموزش پاتوق منتشر می‌شوند.</p></div>
      <div className="resource-hero-icon" aria-hidden="true"><BookOpen size={74} strokeWidth={1.3}/></div>
    </div>
    <div className="resource-filter">
      <label><Search size={17}/><input type="search" placeholder="دنبال چه آموزشی می‌گردی؟" aria-label="جست‌وجوی نوشته‌های آموزشی" value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <div className="resource-chips" aria-label="دستهٔ آموزش">
        {['',...categories].map(c=><button key={c} type="button" aria-pressed={category===c} onClick={()=>setCategory(c)}>{c||'همهٔ نوشته‌ها'}</button>)}
      </div>
    </div>
    {failure?<SurfaceState compact kind="error" title={failure} onAction={()=>setRetry(x=>x+1)}/>:!items?<SurfaceState compact kind="loading" title="در حال دریافت نوشته‌ها…"/>:matches.length?
      <div className="resource-grid">
        {matches.map(a=><GlassCard key={a.id} className="resource-tile">
          <span className="resource-kicker"><BookOpen size={15}/>{a.category}</span>
          <h2>{a.title}</h2>
          <p><ArticleText text={short(a.content)}/></p>
          <div className="resource-tile-foot"><small>{day(a.updated_at)}</small><a href={'/blog/'+a.id} aria-label={'مطالعهٔ '+a.title}>مطالعه <ArrowLeft size={15}/></a></div>
        </GlassCard>)}
      </div>:<SurfaceState compact kind="empty" title={items.length?'آموزشی با این فیلتر پیدا نشد.':'هنوز نوشته‌ای منتشر نشده است.'} onAction={items.length?()=>{setQuery('');setCategory('')}:undefined}/>}
    <GlassCard className="resource-note"><div><h2>می‌خواهی همین حالا ابزارها را امتحان کنی؟</h2><p>قالب دستورها و راهنمای شروع سریع همچنان در بخش راهنما قرار دارند.</p></div><a href="/#/public?tab=guide">راهنما و قالب‌ها <ArrowLeft size={15}/></a></GlassCard>
  </section>;
}
