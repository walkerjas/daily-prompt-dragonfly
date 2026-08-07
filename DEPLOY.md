# Daily Prompt — Dragonfly Production Deployment

Live site: **https://daily-prompt.app** (Cloudflare tunnel → `:4000` → this service).

## What runs
- `daily-prompt-prod.service` (systemd user service) starts the Node/Express server in
  `/home/mcqueen/daily-prompt-prod/server`, serving the built `dist/` and the **real
  production data** at `/home/mcqueen/daily-prompt-premium/data`.
- Port `4000`. Public hostname `daily-prompt.app` reaches it via the existing
  `coffee-cloudflare` tunnel (no tunnel config change was needed).

## Source of truth
- Code lives in Forgejo: `mcqueen/daily-prompt-dragonfly` (branch `master`).
- This deploy dir is a built copy of that repo + `node_modules`. It is NOT a git repo.
  To redeploy: `git clone` the Forgejo repo, `npm ci`, `npm run build`, copy `server/`,
  `dist/`, `node_modules/` into `/home/mcqueen/daily-prompt-prod/`, restart the service.

## Environment (set in the unit file)
- `PORT=4000`
- `ADMIN_PASSWORD=spinenadm`
- `DATA_DIR=/home/mcqueen/daily-prompt-premium/data`  (real prod DB + uploads)
- TMDB/provider keys are sourced from `/home/mcqueen/coffee-talk-host/secrets.env`
  via `ExecStartPre` (sets `VITE_TMDB_API_KEY` / `TMDB_API_KEY`).

## Operations
```bash
# status / logs
systemctl --user status daily-prompt-prod.service
journalctl --user -u daily-prompt-prod.service -f

# restart after a rebuild
systemctl --user restart daily-prompt-prod.service

# rollback to the previous premium app
systemctl --user stop daily-prompt-prod.service
systemctl --user start daily-prompt-premium.service   # backed-up unit
# (then repoint tunnel if premium was on a different port — not needed here, both use :4000)
```
The previous `daily-prompt-premium.service` unit is preserved at
`/home/mcqueen/.config/systemd/user/daily-prompt-premium.service.bak` for rollback.

## Notes / decisions
- The dragonfly server sets **no Content-Security-Policy** (the old premium server did).
  If a strict CSP is wanted later, add one to `server/index.js` — the build is CSP-clean
  (Vite emits external JS/CSS, no inline scripts), so `script-src 'self'` would be safe.
- The dragonfly DB schema is identical to premium; sharing the prod `DATA_DIR` is safe.
- `node_modules/`, `dist/`, and `data/` are gitignored in the Forgejo repo (source only).
