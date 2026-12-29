import {simpleBars} from '../widget-flow/presets.mjs';
export const instruments={
  W05:{...Object.fromEntries(Object.entries(simpleBars).map(([k,[name]])=>[k,name])),arcgoal:'درجه‌شمار هلالی',thread:'خط مینیمال',wavegoal:'گوی مایع',seeds:'انار دانه‌دانه',orbital:'مدار کامل',ridge:'موج ارتفاع'},
  W17:{countface:'حلقهٔ زمان',splits:'کرنومتر مسابقه',digits:'عدد بدون قاب',flipdigits:'رقم ورقی',marathon:'وقت اضافه'},
  W18:{crawl:'نوار پیوسته',flipper:'نمایش نوبتی',poster:'فقط تصویر'},
  W23:{deckmix:'دیسک متحرک',vinyl:'موج مینیمال',tapeplayer:'کاست'},
  W21:{goblet:'جام بلور',flask:'تنگ گرد',stack:'ستون سکه'},
  W16:{shower:'بارش از بالا',confetti:'فواره',bounce:'برخورد با زمین'},
  W25:{trail:'خط زمان',podium:'آخرین رویداد بزرگ',ledger:'دفتر رویدادها'},
  W34:{board:'مهره‌های رنگی',chalk:'تختهٔ گچی'},
};
instruments.W07=instruments.W25;
const timers={'شمارش معکوس':'countface','ساعت':'clockwork','کرنومتر':'splits','دوناتون':'marathon','تمرکز و استراحت':'countface'};
const defaults={W16:'shower',W18:'crawl',W23:'deckmix',W25:'trail',W34:'board',W21:'goblet'};
export function instrument(kind,c,design) {
  const f=kind.slice(0,3),modes=instruments[f];
  if(!modes || (f==='W17' && !Object.hasOwn(timers,c.options.timer)))return '';
  if(Object.hasOwn(modes,c.layout.instrument))return c.layout.instrument;
  if(Object.hasOwn(modes,design))return design;
  if(f==='W17'){
    if(['station','lan','ops'].includes(design))return 'flipdigits';
    if(['pit','rank'].includes(design) && c.options.timer!=='ساعت')return 'splits';
    if(design==='lab')return 'digits';
    return timers[c.options.timer];
  }
  if(f==='W05' && c.theme==='studio-ruby')return 'seeds';
  if(f==='W21' && design==='elixir')return '';
  if(f==='W23' && design==='record')return '';
  if(f==='W25' && ['slip','deck'].includes(design))return '';
  return defaults[f]||'';
}

export const instrumentThemes=[
  ...Object.entries(simpleBars).map(([key,[name,label,color]])=>[key,name,'W05','ساده',label,'12171E',color,color,'fade']),
  ['arcgoal','هلال','W05','مینیمال','درجه‌شمار نیم‌دایره بدون قاب','0A202B','63F9D0','9BDBFF','scale'],
  ['thread','خط نازک','W05','مینیمال','مسیر پیوسته با یک نشان متحرک','151421','FFE897','FFAC88','fade'],
  ['wavegoal','موج آب','W05','عناصر','سطح آب در گوی شیشه‌ای','061C36','6AE5FF','83B4FF','slide-up'],
  ['countface','دایرهٔ شمارش','W17','زمان','حلقهٔ زمان با ارقام درشت','0C1928','4EE9C0','B0E8FF','scale'],
  ['splits','پیست زمان','W17','رقابتی','دقیقه و ثانیه روی خط مسابقه','17181D','EEFF51','FFFFFE','slide-right'],
  ['clockwork','ساعت عقربه‌ای','W17','زمان','صفحهٔ مدرج و تاریخ شمسی','2E1B1A','FFD78F','FFF2DA','fade'],
  ['marathon','وقت اضافه','W17','رقابتی','مدت باقی‌مانده و زمان اضافه','27182C','FF92AA','FFE193','slide-up'],
  ['deckmix','میز میکس','W23','موسیقی','دیسک، نام آهنگ و میله‌های ریتم','0A2329','6AFDC3','FFCE72','slide-left'],
  ['vinyl','روی موج','W23','مینیمال','نوار پخش و موج خطی بدون قاب','171127','DAAAFF','FFDBA4','fade'],
  ['crawl','تریبون','W18','تکنولوژیک','حرکت پیوستهٔ نوشته و تصویر','111827','FFD45F','FE9878','slide-left'],
  ['flipper','تابلوی نوبتی','W18','مینیمال','تعویض سطری جمله‌ها با محو کوتاه','14232E','88EDFA','DFB9FC','fade'],
  ['goblet','جام بلور','W21','فانتزی','جام پایه‌دار و نشان‌های جمع‌شده','14102A','FFC578','A8E6FF','scale'],
  ['trail','رد رویداد','W07 W25','مینیمال','خط زمان با نشان نوع رویداد','191B26','FFA483','AAEEDB','slide-down'],
  ['board','خانه‌های بازی','W34','رترو','شبکهٔ بازی با حرکت مهره‌ها','161637','65FCE9','FFAFCD','pop'],
  ['digits','ثانیه','W17','مینیمال','فقط رقم‌های بزرگ و خوانا','161821','FAFAFF','F4C696','fade'],
  ['tapeplayer','کاست شب','W23','رترو','قرقره‌های نوار با موج موسیقی','26131C','FFACBC','FFE39B','fade'],
  ['flask','تنگ','W21','عناصر','تنگ گرد با سطح متغیر','162634','86ECFF','B7E9CB','slide-up'],
  ['stack','ستون سکه','W21','رترو','مخزن مستقیم برای امتیازها','131522','FBE881','FC9376','pop'],
  ['ledger','دفتر رویداد','W25 W07','مینیمال','ستون نام و مقدار در یک سطر','191720','EBC6FF','B8E8FF','fade'],
  ['podium','اتفاق تازه','W25 W07','هنری','تمرکز روی آخرین رویداد','221628','FFD6A3','F5B4CF','slide-up'],
  ['chalk','تختهٔ گچی','W34','هنری','خطوط گچی و مهره‌های متحرک','0C3127','F3EDBD','E3A994','fade'],
];
export const hasEmotes=text=>/\[emote:\d{1,20}:[^\[\]:\s]{1,100}\]|\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3/u.test(text);
