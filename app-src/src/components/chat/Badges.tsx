import { Bot, Crown, ShieldCheck, Star, Gem, BadgeCheck, Award, Gift, Radio, MessageCircle, UserCheck, Sparkles, TrendingUp } from 'lucide-react';
import type { ChatBadge } from '../../types/patogh';
import { usePatogh } from '../../context/PatoghContext';

const badges = {
  streamer: ['استریمر', Crown, '#ffbf4c'],
  guest: ['استریمر مهمان', Radio, '#c697ff'],
  mod: ['مادریتور', ShieldCheck, '#45e5a3'],
  bot: ['ربات', Bot, '#66d5ff'],
  vip: ['VIP', Gem, '#fa8bc6'],
  og: ['OG', Award, '#ff985e'],
  sub: ['ساب', Star, '#a0b7ff'],
  founder: ['بنیان‌گذار', Sparkles, '#f8e196'],
  top_chatter: ['تاپ‌چتر', MessageCircle, '#4ce7de'],
  sub_gifter: ['اهدای ساب', Gift, '#ff99ab'],
  verified: ['تأییدشده', BadgeCheck, '#80c4ff'],
  staff: ['تیم پلتفرم', UserCheck, '#9de4ce'],
  level: ['لول', TrendingUp, '#ffd166'],
} as const;

export function Badges({items, hidden, level, endorsed}: {endorsed?:boolean; items: ChatBadge[]; hidden?: ChatBadge[]; level?: number | null}) {
  return <>{items.map(key => {
    if (key==='level' && (!Number.isSafeInteger(level) || !(level>0))) return null;
    if (!badges[key] || hidden?.includes(key)) return null;
    const [label, Icon, color] = badges[key];
    return <span key={key} style={{color, borderColor: color+'77', background: key==='guest' ? '#4a2670' : '#191520'}}
      className="inline-flex items-center gap-1 border rounded-full px-1.5 text-[10px] leading-5 font-bold mx-0.5">
      {key==='guest' && endorsed
        ? <span title="نشان استریمر از پشتیبانی پاتوق" aria-label="تأیید پاتوق"><BadgeCheck size={15} color="#F3EBD6"/></span>
        : <Icon size={13}/>}{key==='level' && level ? `لول ${level.toLocaleString('fa-IR')}` : label}
    </span>;
  })}</>;
}

export function BadgePicker({onUpdate}:{onUpdate?:(patch:{hiddenBadges:ChatBadge[]})=>void}={}) {
  const {obsDockConfig, updateObsDockConfig} = usePatogh();
  const hidden = obsDockConfig.hiddenBadges || [];
  return <details className="text-xs">
    <summary className="cursor-pointer text-[var(--accent-ink)]">نمایش بج‌ها در چت و داک</summary>
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2">
      {(Object.keys(badges) as ChatBadge[]).map(key => <label className="flex gap-1" key={key}>
        <input type="checkbox" checked={!hidden.includes(key)} onChange={e => (onUpdate ?? updateObsDockConfig)({
          hiddenBadges: e.target.checked ? hidden.filter(b => b!==key) : [...hidden,key],
        })}/>{key==='level' ? 'لول Kick' : <Badges items={[key]}/>}
      </label>)}
    </div>
  </details>;
}
