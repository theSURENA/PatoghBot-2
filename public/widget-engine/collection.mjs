import {instrumentThemes} from '../widget-gaming/instruments.mjs';
import { familyOf } from './catalog.mjs';
import {flowFor} from '../widget-flow/presets.mjs';

export const artworks = [
  ["cherry", "چری‌کت", "W00 W01 W05 W09 W10 W17 W23 W38", "کاوایی", "هدست صورتی و پیام‌های پنجه‌ای", "FFF1E9", "AF184B", "17664B", "pop", "462034", "دخترونه کیوت گربه kawaii cat cute cozy pink"],
  ["luna", "لونا", "W00 W01 W05 W09 W10 W17 W23 W38", "گوتیک", "پروانهٔ شب با آویز کریستالی", "1B1030", "FFDC94", "CFA6FF", "fade", "FFF5E3", "دخترونه پروانه گوتیک بنفش moth goth celestial dark"],
  ["crush", "کراش Y2K", "W00 W01 W05 W09 W10 W17 W23 W38", "پاپ", "قلب بال‌دار و لبهٔ کرومی", "30082E", "FF94D0", "C2DEFF", "tilt", "FFF6FA", "دخترونه قلب صورتی کروم y2k heart pop"],
  ["frost", "فراست", "W00 W01 W05 W09 W10 W17 W23 W38", "رقابتی", "گرگ مکانیکی و خط سرعت", "0B1624", "51EFFF", "FF9C61", "slide-right", "F2FBFF", "fps mecha esports wolf"],
  ["boba", "بوبا تی", "W09 W38", "کاوایی", "خرگوش و حباب‌های چای شیری", "FFF1D6", "984024", "90405A", "bounce", "49281F", "دخترونه خرگوش بوبا boba bunny cozy"],
  ["sakura", "ساکورا", "W09 W38", "انیمه", "شاخهٔ شکوفه و کاغذ ژاپنی", "FFF3F5", "982449", "364B85", "slide-down", "462134", "دخترونه شکوفه anime sakura pink"],
  ["hex", "جادوی نیمه‌شب", "W09 W38", "گوتیک", "گربهٔ جادوگر و گرد ستاره", "211333", "E2ABFF", "FFCC68", "swing", "FCF3FF", "دخترونه جادوگر witch cat purple"],
  ["jelly", "ژلهٔ دریایی", "W09 W38", "آرام", "حباب شفاف و موج‌های آبی", "082B50", "8EEBFF", "E2C0FF", "slide-up", "F1FBFF", "دخترونه دریا jellyfish ocean cozy"],
  ["ribbon", "پاپیون", "W09 W38", "کوکت", "مروارید و روبان ساتن", "FFF1F6", "9F2255", "95531C", "unfold", "461E38", "دخترونه روبان صورتی bow coquette pink"],
  ["jade", "اژدهای یشم", "W09 W38", "فانتزی", "فلس یشمی و شاخ طلایی", "092A2A", "88F9D7", "FFCE71", "slide-left", "EAFEF7", "dragon fantasy jade"],
  ["moss", "قارچ و خزه", "W09 W38", "آرام", "قورباغه و برگ‌های جنگلی", "F0F7CD", "256336", "B33529", "pop", "223A1D", "دخترونه جنگل frog cozy"],
  ["arcade", "یک جان دیگر", "W09 W38", "رترو", "جوی‌استیک و سایهٔ پیکسلی", "220D47", "FFDD4D", "FF86D1", "drop", "FFFFFF", "retro arcade pixel gaming"],
  ["kitsune", "کیتسونه", "W09 W38", "انیمه", "ماسک روباه و برش کاغذ", "210F19", "FF837D", "F8D89A", "slide-right", "FFF2E5", "anime fox japan"],
  ["orbitx", "مدار صفر", "W09 W38", "فضایی", "فضانورد و مسیر مداری چت", "10152F", "B9BDFF", "70E2FF", "scale", "F6F5FF", "space astronaut"],
  ["blaze", "ققنوس", "W09 W38", "رقابتی", "شعلهٔ دوباله و زبانه‌های آتش", "300E10", "FFAD57", "FFE98B", "slide-up", "FFF7EB", "fire phoenix fps"],
  ["summit", "قله", "W09 W38", "مینیمال", "خط‌الرأس و پیام‌های یخی", "102137", "A0DEFF", "DFEEFA", "fade", "F7FCFF", "snow ice mountain minimal"],
  ["rewind", "نوار نارنجی", "W09 W38", "رترو", "نوار کاست و اکولایزر", "301A16", "FFC35A", "FFAA87", "slide-left", "FFF5D4", "tape music retro"],
  ["twin", "گیلاس دوتایی", "W09 W38", "پاپ", "برچسب‌های دوطرفهٔ گیلاسی", "FFF8E8", "B21244", "416121", "tilt", "4F1829", "دخترونه cherry red summer"],
  ["royal", "تاج یاقوت", "W09 W38", "لوکس", "قاب سلطنتی و نشان تاج", "291024", "FFD28A", "FF92AD", "unfold", "FFF7E5", "دخترونه royal queen king"],
  ["toranj", "ترنج", "W09 W38", "ایرانی", "ترنج فیروزه‌ای و کاشی زرین", "062B35", "FFDA89", "79F0DF", "fade", "FFF8EB", "persian iran tile"],

  ['orchard','باغ زنده','W05','آرام','درخت‌ها با هر مرحله جان می‌گیرند','102F32','A7EEAD','FFC67C','slide-up'],
  ['elixir','معجون','W05 W21','فانتزی','سطح مایع با مقدار واقعی بالا می‌آید','211534','D2A9FF','55EEE2','scale'],
  ['constellation','صورت فلکی','W05','آرام','رد ستاره‌ها تا مقصد','101832','FFE6A5','9B9FFF','fade'],
  ['railway','قطار شب','W05','رترو','حرکت لوکوموتیو روی مسیر هدف','202638','FFAA67','9EE8E5','slide-left'],
  ['girih','شمسه','W05','ایرانی','روشن شدن تدریجی کاشی‌های هشت‌پر','073F50','FFD480','65F4D6','unfold'],
  ['post','پیام‌رسان','W09 W38','گفت‌وگو','حباب‌های دوطرفه با نشان فرستنده','241D36','F0B0D5','A5D5FF','slide-up'],
  ['voice','روی تصویر','W09 W38 W30 W10','مینیمال','متن آزاد با سایهٔ خوانا','13141C','ACFFC9','FFA684','fade'],
  ['desktop','پنجره ۹۸','W01 W02 W04 W00 W09 W38 W10 W23 W17','رترو','نوار ابزار پیکسلی و لبهٔ برجسته','242043','C6B3FF','FFAADB','pop'],
  ['burst','ضربه','W01 W02 W00','رقابتی','چاپ نقطه‌ای و برش کمیک','241638','FFE454','FF6794','pop'],
  ['slip','رسید چاپی','W01 W02 W07 W25 W06','رترو','لبهٔ دندانه‌دار و بارکد چاپی','FFF4D7','933D2D','CA7241','unfold','332A26'],
  ['patch','برچسب','W00 W01 W02 W10','فانتزی','مهر برجسته با دوربُری کاغذی','413498','FFDB64','FF92AA','tilt'],
  ['hello','خوش‌آمد','W00 W01 W04','مینیمال','نشان گرد کنار پیام کوتاه','15262D','64E9C0','A9BAFF','slide-right'],
  ['station','ساعت ایستگاه','W17','رترو','ورق خوردن فقط رقم‌های تغییرکرده','181922','FFBE66','CABFAF','fade'],
  ['record','صفحهٔ وینیل','W23','موسیقی','صفحهٔ شیاردار و بازوی پخش','26202D','FF986F','E6D6AF','slide-right'],
  ['curtain','تئاتر کاغذی','W11 W41','هنری','پرده‌های چندلایه و نور صحنه','281626','FFDDA2','C3445F','fade'],
  ['deck','پشتهٔ رویداد','W07 W25 W06','گفت‌وگو','عمق و تأکید روی اولین ردیف','191A2D','9ACDFF','E9ADFF','slide-up'],
  ['stand','سکوی رتبه','W06','رقابتی','سه رتبهٔ اول روی سکو و بقیه در فهرست','13243E','FFCC6D','78BFFF','slide-up'],
  ['ballot','رأی زنده','W19','گفت‌وگو','نوار جدا برای هر پاسخ','171933','BAABFF','77DFDC','slide-right'],
  ['derby','دربی','W26','رقابتی','دو سمت زمین و نتیجهٔ مرکزی در حالت نتیجه','121928','65E4C1','FF9F85','slide-left'],
  ['signal','خط پخش','W26 W18 W30 W10 W23 W08 W00 W15','مینیمال','نشان سیگنال و تیتر باریک','191D25','FF805C','F8D38F','slide-right'],
  ...instrumentThemes,
  ['aperture','فوکوس','W12','رقابتی','چهار گوشهٔ فوکوس و مرکز شفاف','171C22','A4FADC','FFFFF0','fade'],
].map(([key,nameFa,kinds,group,descriptionFa,bg,a,b,enter,text='FFF9EF',search=''])=>({
  key,id:'art-'+key,companion:!!search,tags:search.split(' '),nameFa,kinds:kinds.split(' '),group,descriptionFa,enter,
  dark:{bg:'#'+bg,accent:'#'+a,secondary:'#'+b,text:'#'+text,muted:'#'+text,border:'#'+a,onAccent:'#'+bg},
  motion:enter==='fade'?'quiet':/pop|tilt/.test(enter)?'bold':'soft',
}));

const clocks = new Set(['clutch','zone','beacon','ops','rank','pit','lab','abyss','solar','lan']);
export const gameEditions = (
  'clutch protocol zone beacon ops rank impact vault duel pit ember blizzard storm obsidian lab mirage abyss solar ronin shonen noir spirit rune guild zur santur lan'
).split(' ').map(key=>({
  key, id:'art-game-'+key, gaming:true,
  kinds:['W09','W38','W01','W05',...(clocks.has(key)?['W17']:[]),...(key==='santur'?['W23']:[])],
}));

export function artFor(kind,id) {
  const dedicated={'art-countface':['W17','W17a','W17f'],'art-splits':['W17','W17c'],'art-clockwork':['W17','W17d'],'art-marathon':['W17','W17b']};
  if(Object.hasOwn(dedicated,id) && !dedicated[id].includes(kind))return;
  if (kind==='W17g' || kind==='W17e') return;
  return (id?.startsWith?.('art-game-') ? gameEditions : artworks).find(t=>t.id===id && t.kinds.includes(familyOf(kind)));
}

export const finishes = {
  original:'اصلی', satin:'ساتن', print:'چاپ ریز', prism:'لبهٔ نور', linen:'بوم پارچه‌ای',
};
export function finishesFor(id){
  if (['studio-line','art-voice','art-aperture'].includes(id)) return ['original','prism'];
  return ['original', /cherry|sakura|ribbon|toranj|moss|girih|slip|orchard|tile|paper|folio|curtain|ruby|patch/.test(id)?'linen':'satin',
    /frost|arcade|rewind|burst|desktop|slip|record|console|pixel|tape|ticket|station/.test(id)?'print':'prism'];
}
export function finishFor(config){
  const key = String(config.skin).replace(/^finish-/, '');
  return config.skin==='finish-'+key && finishesFor(config.theme).includes(key) ? key : 'original';
}

export function liquidCompatible(kind,c){
  return c.style!=='bare'&&!['art-voice','art-aperture','art-station','studio-line'].includes(c.theme)&&
    (!['W09','W38'].includes(kind)||(!c.layout.noBubble&&flowFor(c.theme,c.layout.chatFlow||(c.layout.model&&!c.theme.startsWith('art-')?'original':''))!=='clear'));
}
