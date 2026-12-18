# مجوز دارایی‌های ویجت‌ها در فاز صفر

| دارایی | منبع و مجوز |
| --- | --- |
| قلم پیش‌فرض دست‌خط، نسخهٔ ۱٫۲۲۰ | [نسخهٔ محلی](public/fonts/Dastkhat-widget.woff2) از قلم متغیر موجود در `app-src/src/index.css` تهیه شده است. حقوق قلم متعلق به پدیدآورندگان وزیرمتن (۲۰۱۵) و دست‌خط (۲۰۲۶) است. [مجوز کامل SIL OFL 1.1](public/fonts/OFL-Dastkhat.txt) همراه قلم توزیع می‌شود. |
| وزیرمتن، قلم پشتیبان | پرونده‌های [معمولی](public/fonts/Vazirmatn-Regular.woff2) و [سیاه](public/fonts/Vazirmatn-Black.woff2) از پدیدآورندگان وزیرمتن (۲۰۱۵) با [مجوز SIL OFL 1.1](public/fonts/OFL-Vazirmatn.txt) در خود پروژه قرار دارند. |
| آیکون‌های رابط کاربری | بستهٔ محلی `lucide-react` با مجوز ISC و بخش‌های برگرفته از Feather با مجوز MIT. [متن هر دو مجوز](app-src/public/intro/lucide-LICENSE.txt) در [خروجی داشبورد](public/app/intro/lucide-LICENSE.txt) نیز قرار دارد. |
| طرح‌های برداری اختصاصی ویجت | ساخته‌شده برای پاتوق‌بات و تابع شرایط خود پروژه. |

## بازتولید زیرمجموعهٔ دست‌خط

برای حفظ شکل‌دهی فارسی، ویژگی‌های چیدمان و وزن‌های ۱۰۰ تا ۹۰۰ نگه داشته شده‌اند. نسخهٔ وب فقط نویسه‌های فارسی، لاتین، اعداد و علائم پرکاربرد را دارد. برای ساخت دوباره با FontTools 4.61.1 و Brotli از ریشهٔ پروژه اجرا کنید.

```sh
python - <<'PY'
import base64, pathlib, re
css = pathlib.Path('app-src/src/index.css').read_text()
data = re.search(r"font-family:'Dastkhat';src:url\(data:font/woff2;base64,([A-Za-z0-9+/=]+)", css)[1]
pathlib.Path('Dastkhat-source.woff2').write_bytes(base64.b64decode(data))
PY
pyftsubset Dastkhat-source.woff2 --flavor=woff2 \
  --output-file=public/fonts/Dastkhat-widget.woff2 \
  --unicodes='U+0020-007E,U+00A0-00FF,U+060C,U+061B,U+061F,U+0621-063A,U+0640-065B,U+0660-0671,U+067E,U+0686,U+0698,U+06A9,U+06AF,U+06C0,U+06CC,U+06F0-06F9,U+2000-203F,U+20AC,U+2212,U+FDFC,U+FEFF' \
  --name-IDs='*' --layout-features='*' --no-hinting
```
| ۲۴ صدای کوتاه | فرکانس‌ها و توالی نت‌های تألیفی در `public/widget-engine/audio.mjs` با Web Audio در دستگاه کاربر تولید می‌شوند. فایل یا نمونهٔ صوتی شخص ثالث استفاده نمی‌شود. تابع شرایط خود پروژه. |
| طرح‌های ۲۲ خانواده | پالت‌ها و نقش‌های CSS تألیفی پروژه‌اند. شکلک‌های متنی با قلم دستگاه نمایش داده می‌شوند. |
| ساخت رمزینه روی دستگاه | کتابخانهٔ محلی `qrcode` با [مجوز MIT](public/widget-engine/qrcode-LICENSE.txt). |
