# Daily Prompt · Premium

A polished, self-hosted rebuild of [cloudflare-daily-prompt](http://100.122.128.43:3000/mcqueen/cloudflare-daily-prompt.git).
Built from scratch as a clean, production-grade web app — the original repo is left **completely untouched**.

## What it is
A "daily prompt" board where people answer a live question with a media pick (film, TV, music, book,
game, sport, food, podcast, comic, audiobook, concert). Picks show real artwork; users like and comment;
admins run bracket tournaments.

## Stack
- **Frontend:** Vite + React 18 + React Router + TailwindCSS (premium dark theme, glass surfaces, wide responsive board)
- **Backend:** Node + Express + better-sqlite3 (single-file native SQLite, no external DB)
- **Search/artwork:** TMDB (film/TV), Deezer + iTunes + MusicBrainz (music), Open Library (books),
  iTunes (audiobooks/podcasts), RAWG (games), ESPN (sports) — all client-callable, TMDB images served from image.tmdb.org
- **Serves both API and built SPA from one port** (no separate static host needed)

## Features
- **Wide board** that uses the full viewport (extended left/right gutters) with a stats strip and "On Air" hero
- **Desktop Answer drawer** (side panel, not a mobile modal) with comments + likes + TMDB link
- **Settings gear** in the top bar → `/admin` (password-gated, admin password `spinenadm`)
- **Submit flow** with live search across providers and one-tap pick
- **Leaderboard** (most liked / most discussed)
- **Bracket tournament** (4/8/16/32 single-elimination, public voting, admin round control)
- **Local image uploads** for comments

## Run it
```bash
# backend
cd server && npm install
ADMIN_PASSWORD=spinenadm PORT=4000 DATA_DIR=./data node index.js
# frontend (dev)
npm install && npm run dev        # proxies /api to :4000
# production build
npm run build && node server/index.js   # serves dist/ + /api on :4000
```

## Config (env)
| Var | Default | Notes |
|-----|---------|-------|
| `PORT` | 4000 | HTTP port for API + SPA |
| `ADMIN_PASSWORD` | spinenadm | Gate for /admin |
| `DATA_DIR` | ./data | SQLite + uploads location |
| `TMDB_API_KEY` | — | Enables TMDB film/TV search (images show without it; search needs it) |
| `RAWG_API_KEY` | — | Enables game search |

## Deploy
See `DEPLOY.md` for the live tower setup (systemd-style run, ports, restore from clone).
