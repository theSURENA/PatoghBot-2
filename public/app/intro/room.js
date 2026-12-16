// Isolated landing enhancement. The original hero remains usable until styles load.
(() => {
  const root = document.getElementById('root');
  if (!root) return;
  const base = new URL('.', document.currentScript.src);
  const scenes = [
  { name: 'شروع', Icon: 'House', kicker: 'استریمر هستی؟', title: 'اتاق کنترل', accent: 'استریم', line: 'چت و دونیتت رو همین‌جا، کنار هم داشته باش.' },
  { name: 'چت', Icon: 'MessageSquare', kicker: 'چت شلوغ شده؟', title: 'پیام مهم رو', accent: 'پین کن', line: '«بازی بعدی چیه؟» رو بالای چت نگه دار.' },
  { name: 'حمایت', Icon: 'Gift', kicker: 'وسط بازی کی حمایت کرد؟', title: 'دونیت و', accent: 'گیفت', line: 'حمایت‌ها رو همون لحظه کنار چت ببین.' },
  { name: 'داک', Icon: 'LayoutDashboard', kicker: 'مدام پنجره عوض می‌کنی؟', title: 'چت کنار', accent: 'بازی', line: 'از داک پاتوق توی OBS جواب بده.' },
  { name: 'تلگرام', Icon: 'Send', kicker: 'از میز دوری؟', title: 'پاتوق توی', accent: 'تلگرام', line: 'از گوشی هم حواست به چت استریمت هست.' },
  { name: 'پاتوق', Icon: 'Sparkles', kicker: 'این‌جا پاتوق توئه', title: 'همه‌چی', accent: 'یه‌جا', line: 'تو بازی کن، چت و حمایت‌ها جلوی چشمته.' },
];
  // Lucide icons (ISC, lucide-react) used by the surrounding landing page.
  const paths = {
  "House": "<path d=\"M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8\"></path><path d=\"M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\"></path>",
  "MessageSquare": "<path d=\"M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z\"></path>",
  "Gift": "<rect x=\"3\" y=\"8\" width=\"18\" height=\"4\" rx=\"1\"></rect><path d=\"M12 8v13\"></path><path d=\"M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7\"></path><path d=\"M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5\"></path>",
  "LayoutDashboard": "<rect width=\"7\" height=\"9\" x=\"3\" y=\"3\" rx=\"1\"></rect><rect width=\"7\" height=\"5\" x=\"14\" y=\"3\" rx=\"1\"></rect><rect width=\"7\" height=\"9\" x=\"14\" y=\"12\" rx=\"1\"></rect><rect width=\"7\" height=\"5\" x=\"3\" y=\"16\" rx=\"1\"></rect>",
  "Send": "<path d=\"M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z\"></path><path d=\"m21.854 2.147-10.94 10.939\"></path>",
  "Sparkles": "<path d=\"M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z\"></path><path d=\"M20 2v4\"></path><path d=\"M22 4h-4\"></path><circle cx=\"4\" cy=\"20\" r=\"2\"></circle>",
  "AudioLines": "<path d=\"M2 10v3\"></path><path d=\"M6 6v11\"></path><path d=\"M10 3v18\"></path><path d=\"M14 8v7\"></path><path d=\"M18 5v13\"></path><path d=\"M22 10v3\"></path>",
  "ChevronDown": "<path d=\"m6 9 6 6 6-6\"></path>"
};
  const icon = (name, size=18) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
  const lite = navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType || '') ||
    (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4;

  function display(index) {
    if (!index) return '';
    const glyph = (name,x,y,w) => `<g transform="translate(${x} ${y}) scale(${w/24})" stroke-width="1.6" stroke-linejoin="round">${paths[name]}</g>`;
    const chat = [0,1,2].map(i => `<g transform="translate(222 ${26+i*34})" opacity="${1-i*.24}">
      <circle r="9" fill="${i ? '#aa93fc' : '#ffc966'}" stroke="none"/>
      <path d="M-22 -4 H-${(index===3?75:155)-i*13} M-22 6 H-58"/></g>`).join('');
    const screens = ['',chat,glyph('Gift',83,23,74),
      '<rect x="8" y="10" width="112" height="99" rx="7" fill="#392353" stroke="none"/>'+glyph('AudioLines',32,27,64)+chat,
      glyph('Send',83,23,74), ['MessageSquare','Gift','Send'].map((name,i)=>glyph(name,32+i*66,38,44)).join('')];
    return `<svg class="si-display" viewBox="0 0 240 120" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round">
      <rect width="240" height="120" rx="5" fill="#180f29" stroke="none"/>${screens[index]}</svg>`;
  }

  function mount(hero) {
    const action = hero.querySelector('.lp-cta');
    const track = document.createElement('section');
    track.className = 'si-track';
    track.dataset.lite = String(lite);
    track.setAttribute('aria-label','اتاق کنترل استریم');
    // Templates contain only local, static copy. Account state stays with React.
    track.innerHTML = `<div class="si-stage">
      <div class="si-main">
        <div class="si-copy">
          <div class="si-message" aria-live="polite" aria-atomic="true"></div>
          <div class="si-actions"><button>امتحانش کن${icon('ChevronDown')}</button></div>
        </div>
        <div class="si-art" aria-hidden="true">
          <img width="1050" height="1050" alt="" fetchpriority="high">
          <div class="si-screen"></div>
        </div>
      </div>
      <div class="si-steps" role="group" aria-label="صحنه‌های پاتوق">
        ${scenes.map(s=>`<button>${icon(s.Icon)}${s.name}</button>`).join('')}
      </div>
    </div>`;
    const stage = track.firstElementChild;
    const message = track.querySelector('.si-message');
    const screen = track.querySelector('.si-screen');
    const buttons = [...track.querySelectorAll('.si-steps button')];
    const img = track.querySelector('img');
    const actions = track.querySelector('.si-actions');
    actions.firstElementChild.onclick = () => document.querySelector('#lp-nav button')?.click();
    function syncAction() {
      const button = action.cloneNode(true);
      button.onclick = () => action.click();
      actions.querySelector('.lp-cta')?.remove();
      actions.prepend(button);
    }
    syncAction();
    const observer = new MutationObserver(syncAction);
    observer.observe(action, {childList:true,subtree:true,characterData:true});
    let current = -1;
    let frame = 0;
    function render(index) {
      if (current === index) return;
      current = index;
      const s = scenes[index];
      stage.dataset.scene = String(index);
      message.innerHTML = `<div><p class="si-kicker">${icon('AudioLines',24)}${s.kicker}</p>
        <h1>${s.title} <em>${s.accent}</em></h1><p class="si-line">${s.line}</p></div>`;
      screen.innerHTML = img.hidden ? icon(s.Icon,96) : display(index);
      buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
    }
    img.onerror = () => {
      img.hidden = true;
      screen.classList.add('si-fallback');
      screen.innerHTML = icon(scenes[current].Icon,96);
    };
    img.sizes = '(max-width:759px) 92vw, 48vw';
    if (!lite) img.srcset = base+'studio-540.webp 540w, '+base+'studio-1050.webp 1050w';
    img.src = base+'studio-540.webp';
    render(0);
    hero.before(track);
    hero.hidden = true;
    const range = () => track.offsetHeight - stage.offsetHeight;
    function update() {
      frame = 0;
      const travel = range();
      if (travel > 0) render(Math.min(scenes.length-1,Math.round(stage.offsetTop/travel*(scenes.length-1))));
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    buttons.forEach((button,i) => {
      button.onclick = () => {
        const travel = range();
        if (travel > 0) window.scrollBy({
          top: track.getBoundingClientRect().top - parseFloat(getComputedStyle(stage).top) + travel*i/(scenes.length-1),
          behavior: 'instant'
        });
        render(i);
      };
    });
    update();
    window.addEventListener('scroll',schedule,{passive:true});
    window.addEventListener('resize',schedule);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll',schedule);
      window.removeEventListener('resize',schedule);
      track.remove();
      hero.hidden = false;
    };
  }

  // React replaces the top-level landing node on navigation. Never watch the chat subtree.
  let active, dispose, stylesheet;
  function route() {
    const hero = root.querySelector(':scope > .lp > main > .lp-hero');
    if (hero === active) return;
    dispose?.();
    dispose = undefined;
    active = hero;
    if (!hero) return;
    if (!stylesheet) {
      stylesheet = document.createElement('link');
      stylesheet.rel = 'stylesheet';
      stylesheet.href = base+'room.css';
      stylesheet.onload = () => { if (active && !dispose) dispose = mount(active); };
      document.head.append(stylesheet);
    } else if (stylesheet.sheet) dispose = mount(hero);
  }
  new MutationObserver(route).observe(root,{childList:true});
  route();
})();
