# Landing Page

Personal site for Hunter Baisden. Live at [hxr.life](https://hxr.life).

Flask app rendered server-side with vanilla JS on top — no framework, no
build step. The look is brutalist-terminal: IBM Plex Mono everywhere,
hard 1px borders, no rounded corners, a subtle dot grid behind the
content, and a switchable phosphor accent (green or amber) that
persists in `localStorage`.

## What's on the site

- **Home** — hero card with four live isometric "anatomy" figures that
  cycle (a full Staunton set you can play against a computer opponent,
  with a chess clock and lichess-style sounds, a working TI-84 Plus CE, a
  four-channel DJ mixer with jog wheels that plays and mixes two songs
  from the lyrics page, and an LC-3 front panel running real programs
  off punched tape), each with its own control bar,
  quick stats, featured project, links into Personal / Academic, and a
  rotating lyric block.
- **About** — bio, education, the interactive terminal portrait (ascii
  bust / schematic / id card), and social links.
- **Personal Projects** & **Academic Projects** — grouped by
  subcategory / university, loaded from `static/data/projects.json`.
- **Project detail pages** — gallery + lightbox, external links,
  optional embedded most-recent Lichess game for chess-related entries.
- **Lab** — `/lab`, a grid of small canvas/SVG toys: Game of Life,
  Fourier-transform epicycles that write HUNTER in one stroke (or
  anything you draw), a chaos-game Sierpinski triangle, a chaotic double
  pendulum, XY-scope Lissajous, RC filter sim, an endless Mandelbrot zoom
  (auto-dives when idle, hold to steer), a sorting-algorithm visualizer, a
  resistor color code (with value-to-bands lookup and a quiz) and a
  ripple-carry adder with live gate-level and Verilog views. Any card can
  go fullscreen; in the footer terminal, `ls` in `lab/` lists them and
  `ssh <game>` opens one fullscreen. All client-side in `static/js/lab.js`.
- **Visit counter** — shown as "N logged in" in the title bar of the
  home figures and the about-page portrait. SQLite-backed and POST'd once per session from the
  client; no IPs or locations are stored.
- **Lyrics** — `/lyrics` lists the full collection;
  `/api/lyrics/random` powers the home-page rotator and the
  terminal's `lyric` command.
- **404** — themed error page.

## The terminal

There's a working pseudo-terminal in the footer of every page.
It models the site as a virtual filesystem so you can `cd` into
directories and `ls` to see what's there.

```
help                   list every command
ls / cd / pwd          navigate the virtual filesystem
                       (cd personal then ls shows every project)
cat README.md          built-in readme
cat lyrics.txt         random lyric, fetched live
open / go              navigate to the current cwd or named route
random                 jump to a random page
ssh [live|github|...]  open a project link in a new tab
                       (only inside a project dir)
lyric                  print a random lyric in-place
doom                   launch the vendored Doom clone in an iframe
theme green|amber      switch phosphor color
whoami / echo / date / uptime / history / clear
```

**Keys:** `Tab` anywhere on the site jumps focus to the terminal
prompt. Once focused, `Tab` completes commands and paths (cwd-aware),
`↑`/`↓` cycle history, `Ctrl+L` clears.

## Tech

- **Backend:** Flask, SQLite (visitor counter). Python dependencies
  are managed with `uv` and locked in `uv.lock`.
- **Frontend:** vanilla JS, no bundler, no framework. Each subsystem
  has its own file under `static/js/` (`terminal.js`,
  `terminal-doom.js`, `portrait.js`, etc.). Styles split across
  `static/css/style.css` (site-wide) and `static/css/terminal.css`
  (terminal panel).
- **Anatomy figures:** drawn with the MIT-licensed iso kit from the
  anatomy skill (copied to `scripts/anatomy/kit/`). The figure sources
  are `scripts/anatomy/{chess,ti84,mixer,lc3}.mjs` (live code for three
  of them in the `*-live.js` files beside them); run
  `node scripts/anatomy/build.mjs` after editing them. It regenerates
  the committed outputs `templates/partials/anatomy_figs.html`,
  `static/anatomy/*.svg` (lazy-loaded), `static/js/anatomy.js` and
  `static/css/anatomy.css`, so there is still no build step at deploy.
  The mixer plays 30-second previews of songs from `lyrics.json`, found
  through the public iTunes Search API from the visitor's browser (both
  the search and the audio are served with open CORS). Nothing is fetched
  until the mixer tab is selected, and audio stops when you leave it.
- **Type:** IBM Plex Mono via Google Fonts.
- **Vendored:** [Yet Another Doom Clone](https://github.com/carlini/js13k2019-yet-another-doom-clone)
  by Nicholas Carlini, GPL-3.0, under `static/vendor/doom-clone/`
  with its `LICENSE` and a `README.md` recording the source and
  attribution. The terminal embeds it via `<iframe>` as mere
  aggregation; the rest of the site is not GPL-licensed.

## Running locally

Install `uv` first, then from the repo root:

```bash
uv sync
uv run python app.py
```

Then open <http://127.0.0.1:5000>. The Flask dev server runs with
`debug=False`, so template changes require a restart.

When dependencies change, use `uv add <package>` or edit
`pyproject.toml`, then run `uv lock`.

Optional environment variables (in `.env`):

| Var | Purpose |
| --- | --- |
| `SECRET_KEY` | Flask session secret |
| `DATA_DIR` | Override where `visits.json` + `visitors.sqlite3` live (set to a persistent volume mount in production) |
| `ADMIN_KEY` | Header value required by `POST /api/reset-visitors` |
| `PORT` | Override the dev-server port (default 5000) |

## Project layout

```
pyproject.toml                 uv project metadata + dependencies
uv.lock                        locked dependency graph
app.py                        Flask routes + visitor counter
templates/                    Jinja templates (base.html + per page)
static/
  css/                        style.css, terminal.css
  js/                         site.js, effects.js, terminal.js, …
  data/                       projects.json, lyrics.json
  images/                     portrait + per-project galleries
  vendor/doom-clone/          GPL-3.0 vendored game (unmodified)
  anatomy/                    generated home-figure SVGs (lazy-loaded)
scripts/
  convert_images_to_webp.py   one-shot util for prepping images
  anatomy/                    home-page figure sources + build.mjs (Node)
```

## Deployment

The Dockerfile installs `uv`, syncs from `uv.lock`, and runs Gunicorn
directly from the venv. The Procfile uses the same `uv run --frozen`
Gunicorn command for hosts that use Procfile-based starts. The Python
version is pinned in `.python-version` (picked up by `uv` locally and
by modern Heroku / Railway / Nixpacks builders).

The visitor SQLite needs a persistent volume — point `DATA_DIR` at the
mount path so the counter survives redeploys.
