<p align="center">
  <img src="static/images/icon.png" alt="Site icon" width="96">
</p>

<h1 align="center">hxr.life</h1>

<p align="center">
  Personal portfolio of Hunter Baisden. Live at <a href="https://hxr.life">hxr.life</a>.
</p>

---

A server-rendered Flask site with vanilla JavaScript on top: no frontend
framework and no build step at deploy. The look is a terminal style in
IBM Plex Mono, with a choice of seven accent colors and a generated
circuit-board background.

## Features

- **Home:** interactive isometric figures (a playable chess set, a TI-84
  Plus CE in the gold edition, a two-channel DJ controller and an LC-3
  front panel), a featured project and a rotating lyric. The figure card
  has a fullscreen button, and the mixer and LC-3 have a `labels` toggle
  that names every part. Click Washington, D.C. for fireworks, or Chicago for a
  burst of pixel-art hot dogs, pizza and Italian beef.
- **Projects:** personal and academic projects, a timeline view and
  detail pages with galleries, GitHub stats and links. All of it comes
  from `static/data/projects.json`. A project can carry a paper, shown
  as a scrollable page-by-page reader with no download (see below).
  Website, app and software projects also carry something small taken from
  the project itself (a gondolier, a playable Peyton Flappy, Steady running
  on two phones, a game against Clarice, a TI-84 with the real programs…),
  built into a different spot on each page: `"showpiece": {"id", "label"}` in
  `projects.json`, markup and spots in `templates/partials/showpiece.html`,
  scripts in `static/js/showpieces/`, phone recordings in
  `static/video/showpieces/`.
- **Lab:** browser simulations, one at a time with its own URL
  (`/lab/<id>`): a ripple-carry adder, an RC filter, an XY scope, Game of
  Life, Fourier epicycles, a Mandelbrot zoom and more. Each has a short
  note and links to related projects. The list, notes
  and links live in `LAB_SIMS` in `app.py`.
- **About:** a terminal-style intro, an interactive ASCII portrait and a
  contact form that emails through Resend. Live sections update
  themselves and hide if a source is down:
  - a `stats --live` strip (years coding, projects, visitors, GitHub repos
    and last push, Lichess rating, films logged this month)
  - a Lichess card with ratings and the last rapid game embedded
  - the four latest Letterboxd reviews
  - a GitHub contribution grid (needs `GITHUB_TOKEN`)
  - a timeline of degrees and dated projects

  The live data comes from `about_live.py` through `/api/about-live`,
  cached for an hour. Degrees are in `static/data/about_timeline.json`,
  which the terminal's `timeline` command also reads.
- **Terminal:** a shell in the footer of every page that models the site
  as a filesystem (`ls`, `cd`, `cat`, `open`, `ssh`, `theme`, `contact`,
  `doom`, `sl` and others). Press `Tab` to focus it and type `help` for the full
  list. From any page:
  - `chess`, `ti`, `dj` and `lc3` open that home-page figure fullscreen
    (from another page they go to `/#anat=<id>`; desktop only)
  - `timeline` prints the degrees and dated projects by year,
    `timeline <year>` filters it and `timeline open` goes to `/timeline`
  - `ssh <game>` plays a lab simulation fullscreen

### Themes

Pick a color from the switcher in the footer, press `t` to cycle, or type
`theme <name>` in the terminal. Amber is the default. Each name comes from
computing history, and the footer shows the active color's origin and hex:

| Theme | Origin |
| --- | --- |
| green | P1 phosphor, early green-screen terminals |
| amber | P3 phosphor, 1980s amber monitors |
| crimson | ANSI 31, the red of error output |
| magenta | CGA palette 1, IBM PC (1981) |
| violet | UV light, used to erase EPROM chips |
| cyan | ANSI 36, CGA palette 1 |
| white | P4 phosphor, white monochrome CRTs |

The list is `PHOSPHOR_THEMES` in `templates/base.html`; colors are the
`:root[data-theme=…]` blocks at the top of `static/css/style.css`.

## Running locally

Requires [uv](https://docs.astral.sh/uv/).

```bash
uv sync
uv run python app.py
```

Then open <http://127.0.0.1:5000>.

### Tests

```bash
uv run python -m unittest discover -s tests -v
```

The tests cover the About page's live-data parsers and routes; outside
services are mocked, so they run offline.

### Environment variables

| Variable | Purpose |
| --- | --- |
| `SECRET_KEY` | Flask session secret |
| `DATA_DIR` | Location of the visitor database (use a persistent volume in production) |
| `ADMIN_KEY` | Required by `POST /api/reset-visitors` |
| `GITHUB_TOKEN` | Optional; raises GitHub API rate limits for project stats, and turns on the About page's contribution grid (GraphQL; a fine-grained token with no extra permissions is enough) |
| `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` | Optional; mixer track search (falls back to iTunes) |
| `RESEND_API_KEY` | Resend API key for the contact form on `/about` |
| `CONTACT_EMAIL` | Where contact form messages are delivered |
| `CONTACT_FROM` | Optional sender, e.g. `hxr.life <contact@hxr.life>`; must be on a domain verified in Resend. Defaults to Resend's test sender, which only delivers to the address that owns the Resend account |
| `PORT` | Server port (default 5000) |

## Project structure

```
app.py              Flask routes, APIs, visitor counter
about_live.py       About page live data (Lichess, Letterboxd, GitHub)
templates/          Jinja templates
static/css, js/     Styles and per-feature scripts
static/data/        projects.json, lyrics.json, about_timeline.json
static/vendor/      Third-party code (Doom clone, Font Awesome)
papers/             Source PDFs of papers (not served; see below)
scripts/anatomy/    Sources for the home-page figures
tests/              unittest suite
```

The home-page figures are generated. After editing anything in
`scripts/anatomy/`, run `node scripts/anatomy/build.mjs` and commit the
output. Shared pieces live in `scripts/anatomy/common.mjs` (materials and
the `labelKit` labels layer) and `scripts/anatomy/shell.js` (the cycler,
the fullscreen toggle and `window.anatOpen` for the terminal).

Papers are shown as page images, so readers get no PDF toolbar or
download button and phones render them too. Keep the PDF in `papers/`
and render its pages into the project's image folder:
`uv run --with pymupdf --with pillow python scripts/render_paper.py papers/<file>.pdf <project-id>`.
Any project with a `pages/` folder gets the reader.

Font Awesome is trimmed to the icons the site uses. After adding a new
`fa-…` icon, run
`uv run --with fonttools --with brotli python scripts/build_fontawesome.py`
and commit `static/vendor/fontawesome/`.

## Deployment

The included `Dockerfile` installs dependencies from `uv.lock` and runs
Gunicorn. A `Procfile` is provided for Procfile-based hosts. Set
`DATA_DIR` to a persistent volume so the visitor count survives
redeploys.

## Credits

[Yet Another Doom Clone](https://github.com/carlini/js13k2019-yet-another-doom-clone)
by Nicholas Carlini is vendored under GPL-3.0 in `static/vendor/doom-clone/`
and embedded through an iframe. The rest of the site is not covered by
that license. [Oswald](https://github.com/googlefonts/OswaldFont) is
vendored under the SIL Open Font License in `static/vendor/oswald/`. The
chess pieces in `static/vendor/chess-pieces/` are RhosGFX's, by way of
lichess, under CC0.

## License

The source code is released under the [MIT License](LICENSE). Personal
content is not: photos and images, documents, written project
descriptions and page text, and the site's name and icon are all rights
reserved. Third-party code in `static/vendor/` keeps its own license.
See [LICENSE](LICENSE) for details.
