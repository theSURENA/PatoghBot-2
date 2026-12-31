# نتایج قابل تکرار

نسخهٔ کد `c0d551da93b1250a167415d6e96311f782df7628`. [اجرای شاخه](https://github.com/theSURENA/PatoghBot-2/actions/runs/52847565990) و [اجرای PR](https://github.com/theSURENA/PatoghBot-2/actions/runs/52847857182) شواهد مربوط به همین نسخه هستند. نتیجهٔ نسخه‌های بعدی را در بخش Checks همان PR ببینید.

در [اجرای اولیه](https://github.com/theSURENA/PatoghBot-2/actions/runs/52847323303) برای a079a7e، هر ۸۷۶ تست سرور، ۹۱ تست رابط و ۵۴ تست مرورگر و ویجت موفق بود. این اجرا پیش از تکمیل base-uri و افزودن زمان‌سنج انجام شد.

## شش کنترل افزوده

| شناسه | آزمون | مبنا | تغییر | حد شاهد |
|---|---|---|---|---|
| D1 | یک خط در دو مقصد | Fail | Pass | کنسول و درج شبیه‌سازی‌شده |
| D2 | حذف فیلد حساس | Fail | Pass | شش نمونهٔ ساختگی |
| D3 | متن فارسی و دو شناسهٔ کانال | Pass | Pass | سنجش حفظ رفتار و سقف طول |
| D4 | محدودیت جزئیات تشخیص | Fail | Pass | بررسی اتصال متنی و اجرای تابع با process ساختگی |
| D5 | پیش‌فرض پاسخ | Fail | Pass | ترتیب ثبت متنی و اجرای middleware با پاسخ ساختگی |
| D6 | محدودیت CSP | Fail | Pass | بررسی متن و حفظ قسمت‌های پویا |

اجرای مقایسه‌ای با V8 و جایگزین‌های کوچک برای test، assert، خواندن فایل و بارگذاری ماژول انجام شد. پیاده‌سازی node:vm در آن اجرا استفاده نشد. در D4 و D5 رد نسخهٔ مبنا در مرحلهٔ بررسی اتصال رخ داد. رد تست روی متن، شواهد نشت واقعی محسوب نمی‌شود. در D6 علاوه بر آزمون، ۲۹ فایل HTML ثبت‌شده خارج از docs در SHA مبنا با جست‌وجوی تگ base بررسی شد. موردی یافت نشد. تولید پویای سند و مرورگرهای خارج از CI در این شمارش نیستند.

## اجرای مستقل در محیط موقت

در یک کپی جدا از شاخه و با Node 22، بدون فایل محیط واقعی، بدون کلید، بدون حساب واقعی و با دسترسی بیرونی مسدود، شش تست جدید به بستهٔ npm نیاز ندارند.

```sh
node --require ./test-support/offline.cjs --test server/diagnostic-privacy.test.js
```

برای تکرار مقایسه در کپی جداگانهٔ مبنا فقط فایل تست جدید را از PR وارد و همان دستور را اجرا کنید. نتیجهٔ مورد انتظار یک قبولی و پنج رد است. سپس در کپی PR هر شش مورد باید قبول شوند.

در محیط CI با وابستگی‌های آماده و SQLite بومی سازگار، تست بازیابی و مجموعهٔ سرور از این مسیرها اجرا می‌شوند.

```sh
node --require ./test-support/offline.cjs --test server/backup.test.js
npm test
```

اسکریپت scripts/test-server.js فایل‌های server/*.test.js را برمی‌گزیند. test-support/offline.cjs مسیر موقت دیتابیس، محدودیت fetch و سوکت را راه‌اندازی می‌کند. این محدودیت‌ها جایگزین جداسازی شبکهٔ کل ماشین نیستند.

## شاهدهای موجود در مخزن

| شناسه | فایل در server | محدودهٔ تابعی |
|---|---|---|
| S1 | kick-oauth.test.js | شروع ورود، PKCE و تداوم گردش توکن |
| S2 | session.test.js | تمدید و انقضا |
| S3 | settings-backup.test.js | استقلال تنظیمات کانال و حفظ وضعیت در ورودی نامعتبر |
| S4 | telegram-webapp.test.js | هویت Mini App، تفکیک حساب و اتصال |
| S5 | fix-batch7-donations-dedupe.test.js | یکتایی رخداد و حفظ تکرارهای واقعی |
| S6 | admin-deployment.test.js | انطباق وضعیت انتشار با شواهد موجود |
| S7 | backup.test.js | snapshot، استخراج جدا، کلید، رسید و رسانه |

این مجموعه‌ها پیش از PR وجود داشتند. در S7 فقط اندازه‌گیری زمان اضافه شده است. تعداد فایل یا نام سناریو به تنهایی اثبات پذیرش نیست.

## اجرای تأییدشدهٔ نسخهٔ کد

در [job شمارهٔ ۱۶۳۵۹۶۷۱۹۹۴۸](https://github.com/theSURENA/PatoghBot-2/actions/runs/52847565990/job/163596719948) نتیجهٔ نهایی موفق ثبت شد. در این اجرا ۸۷۶ تست سرور، ۹۱ تست رابط، ۵۴ تست مرورگر و ویجت اجرا شد. از ۱۰۲۱ تست، ۱۰۲۱ مورد قبول، صفر رد، صفر پرش و صفر لغو ثبت شد. این اعداد کل تست‌های عملکردی و دفاعی با هم هستند.

زمان بازیابی و بازخوانی fixture طبق خروجی تست **257.01 میلی‌ثانیه** بود. این اندازه‌گیری از پیش از فراخوانی rehearsal تا خواندن مقدار مورد انتظار از SQLite و مقایسهٔ بایت‌های یک فایل رسانه است. فقط یک نمونه در runner لینوکس ثبت شده و شامل تهیهٔ آرشیو یا راه‌اندازی کامل خدمت نیست.

### تطبیق نام تست‌های منتخب با خروجی موفق

| فایل | عنوان‌های ثابت بررسی‌شده | مشاهده‌شده در خروجی قبولی |
|---|---:|---:|
| server/admin-deployment.test.js | 2 | 2 |
| server/admin-health.test.js | 8 | 8 |
| server/admin.test.js | 14 | 14 |
| server/backup.test.js | 7 | 7 |
| server/dashboard-audit.test.js | 2 | 2 |
| server/diagnostic-privacy.test.js | 6 | 6 |
| server/fix-batch31-channel-points.test.js | 8 | 8 |
| server/fix-batch7-donations-dedupe.test.js | 11 | 11 |
| server/fix-batch8-dock.test.js | 5 | 5 |
| server/kick-oauth.test.js | 11 | 11 |
| server/moderator-mode.test.js | 4 | 4 |
| server/moderator.test.js | 3 | 3 |
| server/public-resources.test.js | 1 | 1 |
| server/request-origin.test.js | 2 | 2 |
| server/session.test.js | 3 | 3 |
| server/settings-backup.test.js | 3 | 3 |
| server/telegram-dedupe.test.js | 2 | 2 |
| server/telegram-webapp.test.js | 5 | 5 |
| server/widget-queue.test.js | 8 | 8 |

این تطبیق تعداد عنوان‌های ثابت منتخب را گزارش می‌کند و جایگزین گزارش پوشش خط یا ارزیابی مستقل نیست. کد هفت فایل تغییرکرده در همین SHA از GitHub دوباره خوانده شد و با متن پیشنهادی برابر بود.
