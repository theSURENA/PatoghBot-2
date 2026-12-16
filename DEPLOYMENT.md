# Deployment (Fly.io)

- Fly.io app: `patoghbot` (region `fra`, Frankfurt)
- Live URL: https://patoghbot.fly.dev
- Every push to `main` deploys automatically via the `Fly Deploy` GitHub Actions workflow (`.github/workflows/fly.yml`), using the `FLY_API_TOKEN` repository secret.
- Configuration lives in `fly.toml`: Docker build, internal port 3000, `shared-cpu-1x` / 512 MB, one machine always running.
- App secrets (Kick, Telegram, Donofa keys) are set in Fly.io, not in this repository.

### ورودی مدیریت

مسیر خصوصی پنل در اولین راه‌اندازی در SQLite ایجاد می‌شود و بعد از راه‌اندازی مجدد ثابت می‌ماند. مالک می‌تواند با درخواست احرازشدهٔ `GET /admin/api/entry` و کلید مدیریت در سربرگ `X-Admin-Key` مسیر را از فیلد `path` بخواند. مسیر را می‌توان با متغیر سروری `ADMIN_PANEL_PATH` جایگزین کرد. مقدار آن یک قطعهٔ تصادفی ۲۰ تا ۹۶ کاراکتری از حروف انگلیسی، رقم، خط تیره یا زیرخط است. کلید را در آدرس وارد نکنید. ورود به پنل و ابزارهای تکمیلی همچنان به کلید نیاز دارد.
