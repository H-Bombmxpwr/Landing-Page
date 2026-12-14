# About page: live, self-updating sections

## Intent
The About page feels blank. Make it feel alive on every visit without adding
anything Hunter has to maintain by hand.

## Goals
- **Terminal intro (10):** the intro panel reads as a terminal: `$ whoami`
  types name + role, `$ cat about.md` prints the existing bio. Portrait stays.
- **Live stats strip (6):** `$ stats --live` — years coding, projects, GitHub
  public repos, last push, Lichess rating, films logged this month, visitors.
- **Live cards (7 + 9):** Lichess rating + last game; last 4 Letterboxd
  reviews with poster and stars.
- **Timeline (4):** degrees (UIUC B.S. 2024, JHU M.S. 2026) from a small data
  list, mixed with every dated project from `projects.json`, newest first.

## Non-goals
- Bio rewrite (2) — dropped.
- Jobs on the timeline (none given; the data list can hold them later).
- Beli stats (no public API).

## Anti-goals
- A section that shows broken/empty boxes when an outside API is down.
- Anything that needs regular hand edits.

## Approach (chosen)
Server fetches and caches (1 h) Lichess, Letterboxd RSS and GitHub user data,
the same pattern as the existing lichess/github caches in `app.py`, and serves
them from one `/api/about-live` endpoint. A small `about-live.js` fills the
stats strip and cards; each piece hides itself if its source failed. Timeline
and static stats render server-side.

Alternatives dropped: fetching APIs from the browser (CORS on Letterboxd, no
caching, rate limits); rendering everything server-side on page load (a slow
API would block the page).

## Left to the builder
Exact layout/CSS within the existing phosphor terminal style and `--glass`
panels; which Lichess speed to show (highest-played).
