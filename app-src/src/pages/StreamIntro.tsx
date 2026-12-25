import { useState, type ReactNode } from 'react';
import { AudioLines, ChevronDown, Gift, House, LayoutDashboard, MessageSquare, Send, Sparkles } from 'lucide-react';
import './stream-intro.css';

const scenes = [
  { name: 'شروع', Icon: House, kicker: 'از اولین پیام تا آخرین رید', title: 'اتاق کنترل', accent: 'استریم', line: 'چت رو مدیریت کن، حمایت‌ها رو ببین و با بیننده‌هات بازی کن.' },
  { name: 'چت', Icon: MessageSquare, kicker: 'چت شلوغ شده؟', title: 'پیام مهم رو', accent: 'پین کن', line: '«بازی بعدی چیه؟» رو بالای چت نگه دار.' },
  { name: 'حمایت', Icon: Gift, kicker: 'وسط بازی کی حمایت کرد؟', title: 'دونیت و', accent: 'گیفت', line: 'حمایت‌ها رو همون لحظه کنار چت ببین.' },
  { name: 'داک', Icon: LayoutDashboard, kicker: 'مدام پنجره عوض می‌کنی؟', title: 'چت کنار', accent: 'بازی', line: 'از داک پاتوق توی OBS یا Meld Studio جواب بده.' },
  { name: 'تلگرام', Icon: Send, kicker: 'از میز دوری؟', title: 'پاتوق توی', accent: 'تلگرام', line: 'از گوشی هم حواست به چت استریمت هست.' },
  { name: 'پاتوق', Icon: Sparkles, kicker: 'این‌جا پاتوق توئه', title: 'همه‌چی', accent: 'یه‌جا', line: 'تو بازی کن، چت و حمایت‌ها جلوی چشمته.' },
];

function Display({scene}: {scene: number}) {

  const Icon = scenes[scene].Icon;
  return <svg className="si-display" viewBox="0 0 240 120" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round">
    <rect width="240" height="120" rx="5" fill="#180f29" stroke="none" />
    {scene === 0 && Array.from({length: 17}, (_,i) => <path key={i} className="signal-line" style={{animationDelay: (-i*.31)+'s'}} d={`M${24+i*12} 32v56`} stroke={i%3 ? '#F3EBD6' : '#ad91ff'} />)}
    {scene === 3 && <>
      <rect x="8" y="10" width="112" height="99" rx="7" fill="#392353" stroke="none"/>
      <AudioLines x={32} y={27} size={64}/>
    </>}
    {(scene === 1 || scene === 3) && [0,1,2].map(i => (
      <g key={i} transform={`translate(222 ${26 + i * 34})`} opacity={1 - i * .24}>
        <circle r="9" fill={i ? '#aa93fc' : '#F3EBD6'} stroke="none"/>
        <path d={`M-22 -4 H-${(scene === 3 ? 75 : 155) - i * 13} M-22 6 H-58`}/>
      </g>
    ))}
    {(scene === 2 || scene === 4) && <Icon x={83} y={23} size={74}/>}
    {scene === 5 && [MessageSquare, Gift, Send].map((Glyph, i) => <Glyph key={i} x={32 + i * 66} y={38} size={44}/>)}
  </svg>;
}

export function StreamIntro({cta, preview}: {cta: ReactNode; preview: () => void}) {
  const [scene, setScene] = useState(0);
  const [imageFailed, setImageFailed] = useState(false);
  const {Icon, kicker, title, accent, line} = scenes[scene];
  return <section className="si-track" aria-label="اتاق کنترل استریم">
    <div className="si-stage" data-scene={scene}>
      <div className="si-main">
        <div className="si-copy">
          <div className="si-message" aria-live="polite" aria-atomic="true">
            <div key={scene}>
              <p className="si-kicker"><AudioLines size={24}/>{kicker}</p>
              <h1>{title} <em>{accent}</em></h1>
              <p className="si-line">{line}</p>
            </div>
          </div>
          <div className="si-actions">
            {cta}
            <button onClick={preview}>امتحانش کن<ChevronDown size={18}/></button>
          </div>
        </div>
        <div className="si-art" aria-hidden="true">
          {imageFailed ? <Icon className="si-fallback"/> : <>
            <img width="1050" height="1050" alt="" fetchPriority="high" onError={() => setImageFailed(true)}
              sizes="(max-width:759px) 92vw, 48vw" src="/app/intro/studio-540.webp"
              srcSet="/app/intro/studio-540.webp 540w, /app/intro/studio-1050.webp 1050w"/>
            <Display key={scene} scene={scene}/>
          </>}
        </div>
      </div>
      <div className="si-steps" role="group" aria-label="صحنه‌های پاتوق">
        {scenes.map((s, i) => <button key={s.name} aria-pressed={scene === i} onClick={() => setScene(i)}>
          <s.Icon size={18}/>{s.name}
        </button>)}
      </div>
    </div>
  </section>;
}
