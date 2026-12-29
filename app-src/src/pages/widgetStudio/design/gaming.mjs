// Art direction stays in Studio. The browser source only needs stable IDs.
import { gameEditions } from '../../../../../public/widget-engine/collection.mjs';

const briefs = [
  ['clutch','نقطهٔ حساس','Clutch Intel','101923 FFB63F BCD4EA F8FAFC','ورزش الکترونیک','دارک مینیمال fps','نوار تیمی، مختصات و ساعت','اسکن نقشه','راند','slide-left'],
  ['protocol','کد سرخ','Protocol Red','1C1017 FF6474 FFD8D8 FFF7F1','اکشن','دارک esports','دو تیغهٔ مات و پلاک معکوس نام','قفل دو نیمه','مثلث','slide-right'],
  ['zone','منطقهٔ امن','Safe Zone','20291F F5DD70 C0DEA3 FFF9D8','تاکتیکی','دارک fps','طلق زیتونی و کانتور رادیو','موج رادار','حلقه','fade'],
  ['beacon','پینگ تیم','Squad Beacon','F7F1E7 A53308 274259 1F2130','تکنولوژیک','اکشن esports','ماژول سرامیکی و پینگ مجزا','همگرایی سه پیکان','سه‌پَر','slide-up'],
  ['ops','دفتر عملیات','Black Ops Board','0D1917 A3EDB9 BAD6CE F2FFF4','تکنولوژیک','دارک مینیمال','گزارش سطری و لیبل پرونده','چاپ پرونده','خانهٔ داده','fade'],
  ['rank','صعود','Rank Rush','101210 DAFF30 EAEFDE FFFFFF','ورزش الکترونیک','دارک اکشن esports','ستون رتبه با شانه‌های پلکانی','ترفیع نشان','پله','pop'],
  ['impact','نقطهٔ ضربه','Impact Glyph','201C2B FFC03D FFEBC7 FFFFFF','اکشن','هنری دارک','جوهر پاشیده و چاپ نقطه‌ای','بازشدن شعاع‌ها','ضربه','pop'],
  ['vault','خزانه','Loot Vault','202129 FFC556 89E2D9 F9FBFF','تاکتیکی','دارک تکنولوژیک','قفل فلزی و برچسب ارزش','بالا رفتن درپوش','محفظه','unfold'],
  ['duel','دوئل','Arena Duel','12152B 7BDDFF FF8295 F7FBFF','ورزش الکترونیک','رترو اکشن esports','دو سوی میدان آرکید','برخورد دو جناح','انرژی','slide-right'],
  ['pit','خط پیست','Pit Lane','15171B FF7777 F4F7FF FFFFFF','ورزش الکترونیک','مسابقه دارک esports','کربن، خط پایان و زمان تفکیکی','عبور شطرنجی','بخش پیست','slide-left'],
  ['ember','آهن گداخته','Ember Forge','23100E FF9742 FFE18B FFF5E5','عناصر','دارک آتش fire','سنگ داغ با حاشیهٔ شعله','صعود اخگر','شکاف مذاب','slide-up'],
  ['blizzard','کولاک سیاه','Black Blizzard','09182E B1E9FF 8AB9FF F5FCFF','عناصر','دارک برف ice snow','پوستهٔ بلور شکسته و برف','تبلور از مرکز','یخچال','unfold'],
  ['storm','قلب طوفان','Storm Core','18142D C2A1FF 8EEDFF F8F6FF','عناصر','دارک اکشن','خط ولتاژ روی سرب تیره','تخلیهٔ موجی','سلول','slide-down'],
  ['obsidian','شیشهٔ آتشفشان','Volcanic Obsidian','170F19 FF7160 FFB89A FFF6ED','عناصر','دارک آتش','وجوه سنگ سیاه و درز ماگما','شکافتن سنگ','رگه','scale'],
  ['lab','منشور یخی','Glacier Lab','F0FBFF 005397 28488A 0B2241','عناصر','تکنولوژیک مینیمال یخ','پلاک شفاف با خط‌کش عمودی','چیدن منشورها','ستون بلور','fade'],
  ['mirage','سراب','Desert Mirage','F8E3B6 81330C 614224 2A1E14','عناصر','هنری کویر','کاغذ شنی با لایه‌های منحنی','عبور غبار','تپه','fade'],
  ['abyss','ژرفا','Deep Abyss','03212C 59FFD8 96D3FC E2FFF7','عناصر','دارک اقیانوس','بالهٔ زیست‌تاب و عمق‌سنج','شناوری حباب','عمق','slide-up'],
  ['solar','شراره','Solar Flare','17111B FFCD50 FFA378 FFF8ED','عناصر','دارک فضایی','قوس خورشید روی فلز مشکی','بازشدن مدار','مدار','scale'],
  ['ronin','رونین','Ronin Ink','F7EBD4 A91B1B 50332B 221819','انیمه','هنری شمشیر','خط‌قلم روی کاغذ کرم و مهر لاکی','کشش قلم','مهر','slide-right'],
  ['shonen','ضرباهنگ مانگا','Shonen Impact','FFD941 291D37 6A132E 161422','انیمه','هنری اکشن کمیک','پنل مورب و پره‌های سرعت','پرتاب پنل','هاشور','pop'],
  ['noir','مرکب شب','Ink Noir','FFFFFF 161616 373737 090909','انیمه','هنری مینیمال مانگا','گفت‌وگوی سیاه‌وسفید با سایه‌چاپ','سه فریم چاپ','فصل','fade'],
  ['spirit','تیغ روح','Spirit Slash','091A37 5EFFF3 B7C6FF EFFCFF','انیمه','فانتزی اکشن شمشیر','روبان نور و برش منحنی','دو قوس متقاطع','تیغه','slide-left'],
  ['rune','سنگ‌نشان','Rune Forge','1D1A19 F2C984 DBC5A8 FDF6E7','فانتزی','دارک rpg','حکاکی برنز روی سنگ و لوزی','حک شدن طلسم','رون','scale'],
  ['guild','درفش','Guild Banner','082D29 FAD580 8BE2AB FFF6E4','فانتزی','دارک rpg','درفش بافته و حاشیهٔ زری','گشودن پارچه','سپر','unfold'],
  ['zur','گود پهلوان','Zur Circuit','281526 F9BB7E FFDBB5 FFF7E9','ایرانی','هنری ورزش الکترونیک','طاق آجری و ضرب زورخانه','گردش میل و ضرب','طاق','pop'],
  ['santur','سیم و صدا','Santur Sessions','101A27 6FF3DE FFD590 F0FCFF','ایرانی','موسیقی مینیمال','خرک، سیم و مضراب روی چوب تیره','طنین سیم‌ها','خرک','fade'],
  ['lan','شب گیم‌نت','Night Shift LAN','222037 FFA8D0 83FFFF FFF6ED','ایرانی','رترو تکنولوژیک','بلیت پانچ و مهر گیم‌نت','پیشروی پرفراژ','پانچ','slide-down'],
];

export const gaming = briefs.map(([key,nameFa,english,palette,group,keywords,descriptionFa,gesture,gauge,enter])=>{
  const edition=gameEditions.find(t=>t.key===key);
  if(!edition)throw new Error(key);
  const [bg,accent,secondary,text]=palette.split(' ').map(hex=>'#'+hex);
  return {...edition,nameFa,english,gesture,gauge,group,descriptionFa,enter,companion:false,
    tags:['گیمینگ','gaming',english,gesture,...keywords.split(' ')],
    motion:enter==='fade'?'quiet':/pop|unfold/.test(enter)?'bold':'soft',
    dark:{bg,accent,secondary,text,muted:text,border:accent,onAccent:bg}};
});
