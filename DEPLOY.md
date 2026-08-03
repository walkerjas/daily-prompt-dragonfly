# Daily Prompt Premium — Deploy Notes

Self-hosted "favorite thing" voting board. Node + Express + better-sqlite3 backend,
React (Vite) SPA frontend. TMDB powers poster art, metadata, and where-to-watch.

## Access URLs (this tower)
- App (UI + API): `http://100.122.128.43:4000`
- Forgejo repo: `http://100.122.128.43:3000/mcqueen/daily-prompt-premium-v2`
- Admin: open the app → "Settings & Admin" (top-right) → sign in with password `spinenadm`
  (re-auth required on every visit by design).

## Persistent paths (do NOT delete)
- App root: `/home/mcqueen/daily-prompt-premium`
- Runtime data (sqlite DB + uploaded images): `/home/mcqueen/daily-prompt-premium/data`
  - `data/daily-prompt.db` — the database
  - `data/uploads/` — images attached to comments (shouts)
- TMDB / provider API keys are NOT in this repo — they are sourced at launch from
  `/home/mcqueen/coffee-talk-host/secrets.env` (vars: `VITE_TMDB_API_KEY`, etc.).
  Keep that file in place or the app runs without poster art / where-to-watch.

## Run
```bash
cd /home/mcqueen/daily-prompt-premium/server
# source the keys, then start:
set -a; [ -f /home/mcqueen/coffee-talk-host/secrets.env ] && . /home/mcqueen/coffee-talk-host/secrets.env; set +a
ADMIN_PASSWORD=spinenadm PORT=4000 DATA_DIR=/home/mcqueen/daily-prompt-premium/data node index.js
```
The server binds `0.0.0.0:4000` and serves both the API and the built SPA from `dist/`.

## Rebuild (after frontend changes)
```bash
cd /home/mcqueen/daily-prompt-premium
npm install
npm run build          # emits dist/ (served statically by the server)
```

## Verify (smoke test)
```bash
curl -sS -o /dev/null -w "live  %{http_code}\n" http://localhost:4000/api/questions/live
curl -sS -o /dev/null -w "watch %{http_code}\n" http://localhost:4000/api/watch/tmdb-movie-693134
curl -sS -o /dev/null -w "favic %{http_code}\n" http://localhost:4000/deer.png
```
All three should return `200`.

## Features
- Hearted cards float to the front; the most-heart card is the large featured card.
- Card: clean poster, title in footer; action row = Like | Comment | Info.
- Streaming-service logo shown in the card footer (TMDB watch/providers).
- Info (ⓘ) modal shows overview + where-to-watch on-site; only external exit is the TMDB link.
- Comments (shouts) support images (uploaded to `/uploads`, served at `/uploads/...`).
- Animated gradient shine on the live slot prompt title (respects reduced-motion).
- Deer PNG logo in header + empty state, used as the favicon (`public/deer.png`).

## Restore point
- Tag `baseline` = the polished rebuild before the feature work in this session.
  `git checkout baseline` to roll back; current work is on `master`.
