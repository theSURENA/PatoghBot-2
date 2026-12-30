// Editor labels and suggested dimensions; never transferred to an OBS source.
export const themeFlows = {
  reply:['گفت‌وگو','حباب از دو طرف'],
  rail:['خط زمان','رشد شاخه از نقطهٔ اتصال'],
  strip:['افقی','ورود از کنار و عقب رفتن صف'],
  code:['کنسول','نمایان شدن واژه‌ها از راست'],
  focus:['پیام آخر','تمرکز روی تازه‌ترین پیام'],
  comic:['کمیک','فرود ضربه‌ای و جهش کوتاه'],
  label:['برچسب','اول نام، بعد متن'],
  clear:['بدون قاب','محو نرم روی تصویر'],
  ticket:['برگه','باز شدن از لبهٔ بالا'],
};
export const flows = {
  ...themeFlows,
  stack:['عمودی','کپسول‌های افقی، این بار در ستون؛ ورود از بالا یا پایین و عقب رفتن صف'],
  tiles:['کاشی‌ها','کارت‌های دو ستونه؛ در ابعاد باریک یک ستون'],
  splitcard:['کارت تفکیک','نام، نشان و ساعت در ستون جدا از متن؛ در ابعاد باریک روی هم'],
};
export const flowSizes = {
  strip:{width:1200,height:164,label:'عریض'},
  stack:{width:400,height:800,label:'عمودی'},
  tiles:{width:760,height:560,label:'دو ستونه'},
  splitcard:{width:680,height:560,label:'کارت تفکیک'},
};
