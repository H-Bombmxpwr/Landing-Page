# About Page Live Sections Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the About page self-updating: terminal intro, live stats strip, Lichess + Letterboxd cards, and a degrees-plus-projects timeline.

**Architecture:** A new `about_live.py` holds pure parsers plus fetchers for Lichess, Letterboxd RSS and GitHub; `app.py` serves their combined, 1-hour-cached result at `/api/about-live` and renders the timeline server-side. `static/js/about-live.js` fills the stats strip and cards and hides any piece whose source failed.

**Tech Stack:** Flask 2.2, stdlib `urllib` / `xml.etree` / `unittest`, vanilla JS, existing `style.css` tokens (`--glass`, `--accent`, mono).

**Spec:** `docs/superpowers/specs/2026-12-13-about-page-live-design.md`

## Global Constraints

- No new Python dependencies; tests use stdlib `unittest` and run with `.venv/Scripts/python.exe -m unittest discover -s tests -v`.
- Accounts: Lichess `H-Bombmxpwr`, Letterboxd `HBombmxpwr`, GitHub `H-Bombmxpwr`.
- Degrees: UIUC B.S. Electrical Engineering, 2024; Johns Hopkins M.S. Electrical & Computer Engineering, 2026.
- Server cache 3600 s; serve stale on fetch failure; outbound User-Agent `portfolio-site (about page)`.
- One source failing never fails the endpoint: its key is `null`.

## Review Focus

- Letterboxd RSS item that is a list, not a film review (no `letterboxd:filmTitle`) → skipped.
- Letterboxd entry with no rating (`memberRating` absent) → shown without stars, not "0 stars".
- Lichess user with no rated games in any speed → `rating` is `null`, stat hidden.
- All three sources down on a cold cache → `/api/about-live` still returns 200 with nulls; page shows static stats only.
- Project with no `date` → left off the timeline, no crash.

---

### Task 1: Parsers and fetchers (`about_live.py`)

**Files:**
- Create: `about_live.py`
- Test: `tests/test_about_live.py` (fixtures inline as strings)

**Interfaces:**
- Produces:
  - `parse_letterboxd_rss(xml_text: str, limit: int = 4) -> list[dict]` — each `{title, year, rating (float|None), poster (str|None), url, watched (YYYY-MM-DD|None)}`.
  - `count_logged_this_month(xml_text: str, today: date) -> int` — film items whose `letterboxd:watchedDate` falls in `today`'s month.
  - `parse_lichess_user(data: dict) -> dict` — `{rating (int|None), speed (str|None), games (int), url}`; picks the perf among `bullet, blitz, rapid, classical` with most `games`, ignoring perfs marked `prov`.
  - `parse_github_user(user: dict, repos: list[dict]) -> dict` — `{publicRepos: int, lastPush: ISO str|None, lastRepo: str|None, url}`.
  - `fetch_about_live() -> dict` — `{lichess, letterboxd: {reviews, monthCount}|None, github}`, each source in its own try/except → `None`.

- [ ] **Step 1: Write failing tests** for each parser: `test_letterboxd_parses_reviews` (title, year, 4.5 rating, poster src pulled from the `<img>` in `description`), `test_letterboxd_skips_list_items`, `test_letterboxd_missing_rating_is_none`, `test_letterboxd_month_count`, `test_lichess_picks_most_played_speed`, `test_lichess_no_games_rating_none`, `test_github_last_push`, and `test_fetch_about_live_isolates_failures` (patch `about_live._get` to raise for lichess URLs only → `lichess is None`, others present).
- [ ] **Step 2: Run** `.venv/Scripts/python.exe -m unittest tests.test_about_live -v` — expect ImportError.
- [ ] **Step 3: Implement** in `about_live.py`; a single `_get(url, accept) -> str` does all HTTP (timeout 6). Endpoints: `https://lichess.org/api/user/H-Bombmxpwr`, `https://letterboxd.com/HBombmxpwr/rss/`, `https://api.github.com/users/H-Bombmxpwr` and `/users/H-Bombmxpwr/repos?sort=pushed&per_page=1` (send `GITHUB_TOKEN` if set). RSS namespace `letterboxd = https://letterboxd.com`.
- [ ] **Step 4: Run tests** — all PASS.
- [ ] **Step 5: Commit** `about_live.py tests/test_about_live.py`.

### Task 2: Endpoint and timeline data (`app.py`)

**Files:**
- Create: `static/data/about_timeline.json` — `[{"date": "2024-05", "kind": "degree", "title": "B.S. Electrical Engineering", "org": "University of Illinois Urbana-Champaign"}, {"date": "2026-05", "kind": "degree", "title": "M.S. Electrical & Computer Engineering", "org": "Johns Hopkins University"}]`
- Modify: `app.py` (`about()` route, new `/api/about-live` route, `build_about_timeline`)
- Test: `tests/test_about_routes.py`

**Interfaces:**
- Consumes: `fetch_about_live()` from Task 1.
- Produces:
  - `build_about_timeline(projects: dict, milestones: list[dict]) -> list[tuple[str, list[dict]]]` — year groups newest first; each entry `{date, kind: 'degree'|'project', title, org|None, url|None, category|None}`; projects without `date` skipped.
  - `GET /api/about-live` → 200 JSON from Task 1 shape, cached 3600 s, stale on failure.
  - `about()` passes `timeline=…, stats=get_quick_stats()` to the template.

- [ ] **Step 1: Write failing tests:** `test_timeline_mixes_degrees_and_projects` (2026 group first, contains JHU degree), `test_timeline_skips_undated_project`, `test_about_live_all_down_returns_200_nulls` (patch `about_live._get` to raise, clear cache), `test_about_page_renders` (200, contains `whoami` and `UIUC`-or-`Illinois`).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** in `app.py`, reusing the cache/lock pattern of `/api/now-building`; the endpoint does not cache an all-null result.
- [ ] **Step 4: Run all tests** — PASS.
- [ ] **Step 5: Commit.**

### Task 3: Page (template, JS, CSS)

**Files:**
- Modify: `templates/about.html`, `static/css/style.css`
- Create: `static/js/about-live.js`

**Interfaces:**
- Consumes: `/api/about-live` JSON; `timeline`, `stats` template vars.

- [ ] **Step 1: Intro → terminal.** Replace the `about-intro` panel's eyebrow/h1/h2 with a terminal block: `$ whoami` then name + role, `$ cat about.md` then the two existing bio paragraphs (unchanged copy). Typing animation on the two command lines only, skipped under `prefers-reduced-motion`. Portrait panel untouched. Keep an `<h1>` (visually the name) for SEO.
- [ ] **Step 2: Stats strip** `$ stats --live` panel after the hero: server-rendered years coding, projects, visitors; `data-live` slots for GitHub repos, last push (relative time), Lichess rating (+ speed), films this month — each slot `hidden` until JS fills it.
- [ ] **Step 3: Live cards** row: Lichess card (rating, games played, link to profile) and Letterboxd card (4 posters with title, year, stars ★/½ from rating, link per review). Each card `hidden` until filled; cards stay hidden on null.
- [ ] **Step 4: Timeline** panel from `timeline`, styled after `projects/timeline.html`: year headers, degree entries with the school icons (`block_i`, `jhu_shield`) and accent, project entries linking to `project_detail`.
- [ ] **Step 5: Verify** — run the server, headless-Edge screenshot `/about` at 1440 wide and 390 wide; check no empty boxes when offline (block network by temporarily pointing `_get` at a bad host or just observe nulls).
- [ ] **Step 6: Run all tests, commit.**
