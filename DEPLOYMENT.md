# Deployment (VPS)

- Live domain: https://patoghbot.ir on the project VPS (Ubuntu, Node 22, port 3000).
- Deploy: pull `main` on the VPS, install, build the app bundle, restart the service.
- SQLite lives on persistent storage (`DB_PATH`); back it up before deploys.
- App secrets (Kick, Telegram, Donofa, Gemini keys) live in the host environment, not in this repository.
- Copyright: © PatoghBot Team.
