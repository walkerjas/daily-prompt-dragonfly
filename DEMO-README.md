# Daily/Prompt — Dragonfly-style DEMO

A **styling and motion demo** of Daily Prompt Premium, restyled in the design
language of [dragonfly.xyz](https://www.dragonfly.xyz/).

> **This is a throwaway copy.** It does not touch, modify, or push to the
> original repo `mcqueen/daily-prompt-premium-v2`.

## Access

| | |
|---|---|
| **Tailscale** | http://100.122.128.43:4100 |
| **LAN** | http://10.0.1.111:4100 |
| Admin | `/admin` — password `spinenadm` |

## Isolation guarantees

- Cloned to `/home/mcqueen/dp-dragonfly-demo` — a **separate directory**.
- **`git remote` was removed.** There is no `origin`; this copy physically
  cannot push to the original Forgejo repo.
- Runs on **port 4100**; production stays on 4000 and keeps serving
  `https://daily-prompt.app`.
- Uses its **own database** at `dp-dragonfly-demo/data/daily-prompt.db`,
  created with `sqlite3 .backup` from a **read-only** (`mode=ro`) handle on
  production. Writes in the demo never reach production data.
- Own systemd unit `dp-dragonfly-demo.service`.

## Design language applied

Palette and easing curves were taken from the **live** dragonfly stylesheet
(`_nuxt/style.DuqeMWQf.css`), not invented:

| Token | Value |
|---|---|
| Background | `#000` true black (flat — no gradient wash) |
| Surface | `#0f0f0f` |
| Muted | `#7d7d7d` |
| Foreground | `#f2f2f2` |
| Accent — orange | `#fa4c14` |
| Accent — pink | `#ec39b6` |
| Accent — purple | `#5014fa` |
| Primary easing | `cubic-bezier(0.77, 0, 0.175, 1)` |

Applied characteristics:
- **Flat black, zero glassmorphism.** All `backdrop-blur` / rounded-3xl removed.
- **Hard edges** — `border-radius: 0` throughout.
- **Hairline borders** (`rgba(242,242,242,0.14)`) instead of shadows.
- **Oversized display type** — `clamp(2.5rem, 7vw, 6.5rem)`, line-height `0.92`,
  letter-spacing `-0.045em`.
- **Rotating accent** — `--theme-contrast` changes per route, the way dragonfly
  shifts accent section to section.
- Faint 80px grid + SVG grain overlay.
- Monospace uppercase eyebrows with wide tracking.
- Marquee ticker under the header.
- Cards: 1px gap grid, accent border + slow scale on hover.

## Motion (GSAP + Lenis — dragonfly's own stack)

`src/lib/motion.js`:
- **Masked line reveals** for headlines (`data-anim="line"` inside `.df-line-mask`).
- **Rise + fade** (`data-anim="up"`) and **scale-in** (`data-anim="scale"`) on scroll.
- **Lenis smooth scroll**.
- ScrollTrigger, `once: true`.

### Safety contract (important)

Elements are hidden pre-animation **only** when `<html>` carries `.df-ready`,
which JS adds. Therefore:
- If GSAP fails to load or throws → `revealAll()` strips the class → **content
  is visible**, just unanimated.
- A **3-second failsafe** scans for any `[data-anim]` still at `opacity: 0` and
  force-reveals it.
- `prefers-reduced-motion` disables everything and reveals immediately.
- An `ErrorBoundary` in `main.jsx` catches render crashes.

A broken animation can never produce a blank page.

## Verified

```
routes      board / leaderboard / bracket / submit
JS errors   0 on every route
stuck-hidden 0 of 19 animated elements
accent      #fa4c14 → #ec39b6 → #fa4c14 → #5014fa (rotates per route)
API         /api/health ok, /api/questions/live returns 19 real responses
prod        :4000 healthy, daily-prompt.app 200, prod DB mtime unchanged
```

## Operate

```bash
systemctl --user restart dp-dragonfly-demo
journalctl --user -u dp-dragonfly-demo -f

# rebuild after src/ edits
cd /home/mcqueen/dp-dragonfly-demo && npm run build && systemctl --user restart dp-dragonfly-demo
```

## Teardown

```bash
systemctl --user disable --now dp-dragonfly-demo
rm /home/mcqueen/.config/systemd/user/dp-dragonfly-demo.service
systemctl --user daemon-reload
rm -rf /home/mcqueen/dp-dragonfly-demo
```

## Pitfalls hit while building

- `secrets.env` sets `PORT=3001`, and systemd applies `EnvironmentFile` **after**
  `Environment=`, so it clobbered the port. Fixed by sourcing it in a `sh -c`
  wrapper and exporting `PORT` last.
- Node is at `/home/mcqueen/.local/bin/node`, **not** `/usr/bin/node`.
- Backend deps live in `server/package.json` (separate `npm install`).
- `better-sqlite3`'s native binary didn't rebuild; copied the working
  `better_sqlite3.node` from production (read-only copy).
