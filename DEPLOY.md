# DEPLOY.md — Daily Prompt Premium (live tower)

This documents the running production instance on the tower (`racetrack`), so a clean clone is self-sufficient.

## Live access
- **URL:** http://100.122.128.43:4000  (tower Tailscale IP, bound 0.0.0.0)
- **Admin:** click the Settings gear (top-right) → password `spinenadm`
- Forgejo mirror: http://100.122.128.43:3000/mcqueen/daily-prompt-premium.git

## Where things live
| Path | Purpose |
|------|---------|
| `/home/mcqueen/daily-prompt-premium/` | project root (this clone) |
| `/home/mcqueen/daily-prompt-premium/server/` | backend (Node + Express + better-sqlite3) |
| `/home/mcqueen/daily-prompt-premium/server/index.js` | API + SPA fallback server |
| `/home/mcqueen/daily-prompt-premium/src/` | React frontend source |
| `/home/mcqueen/daily-prompt-premium/dist/` | built SPA (served by backend) |
| `/home/mcqueen/daily-prompt-premium/data/` | SQLite DB (`daily-prompt.db`) + uploads |
| `/home/mcqueen/daily-prompt-premium/server.log` | runtime log |

## Run (manual)
```bash
cd /home/mcqueen/daily-prompt-premium/server
ADMIN_PASSWORD=spinenadm PORT=4000 DATA_DIR=/home/mcqueen/daily-prompt-premium/data node index.js
```
Server listens on `0.0.0.0:4000`, serves both `/api/*` and the built SPA (dist/).

## Rebuild frontend (after editing src/)
```bash
cd /home/mcqueen/daily-prompt-premium
npm install
npm run build      # outputs to dist/ ; no server restart needed for static, but restart to be safe
```

## Restart after code changes
```bash
pkill -f "node index.js"
cd /home/mcqueen/daily-prompt-premium/server
ADMIN_PASSWORD=spinenadm PORT=4000 DATA_DIR=/home/mcqueen/daily-prompt-premium/data nohup node index.js > /home/mcqueen/daily-prompt-premium/server.log 2>&1 &
```

## Verify (live E2E)
```bash
curl -sS http://100.122.128.43:4000/api/health          # {"status":"ok"}
curl -sS http://100.122.128.43:4000/                     # SPA HTML (200)
curl -sS -X POST http://100.122.128.43:4000/api/admin/verify -H 'Content-Type: application/json' -d '{"password":"spinenadm"}'  # {"ok":true}
```

## Notes
- Original `cloudflare-daily-prompt` repo is **untouched** — this is a separate from-scratch build.
- No external DB; SQLite file lives in `DATA_DIR`. Back up `data/` to preserve prompts/answers/brackets.
- TMDB/RAWG API keys are optional env vars; without TMDB_API_KEY, film/TV *search* won't return results
  but existing image.tmdb.org artwork still renders.
- Both ports (4000 API + the original Cloudflare Worker) are independent; this does not affect the original.
