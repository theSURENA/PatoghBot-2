# Deployment (Fly.io)

- Fly.io app: `patoghbot-2` (region `fra`, Frankfurt)
- Live URL: https://patoghbot-2.fly.dev
- Every push to `main` deploys automatically via the `Fly Deploy` GitHub Actions workflow (`.github/workflows/fly.yml`), using the `FLY_API_TOKEN` repository secret.
- Configuration lives in `fly.toml`: Docker build, internal port 3000, `shared-cpu-1x` / 512 MB, one machine always running.
- App secrets (Kick, Telegram, Donofa keys) are set in Fly.io, not in this repository.
