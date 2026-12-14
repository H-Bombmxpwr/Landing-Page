"""Live data for the About page: Lichess rating, recent Letterboxd reviews and
GitHub activity. Parsers are pure; fetch_about_live() does the HTTP and gives
None for any source that fails, so one outage never blanks the whole page.
"""
import json
import os
import re
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date, datetime, timezone

LICHESS_USER = 'H-Bombmxpwr'
LETTERBOXD_USER = 'HBombmxpwr'
GITHUB_USER = 'H-Bombmxpwr'

USER_AGENT = 'portfolio-site (about page)'
_LB_NS = '{https://letterboxd.com}'
_IMG_RE = re.compile(r'<img[^>]+src="([^"]+)"')
_SPEEDS = ('bullet', 'blitz', 'rapid', 'classical')


def _get(url, accept='application/json'):
    headers = {'Accept': accept, 'User-Agent': USER_AGENT}
    token = os.getenv('GITHUB_TOKEN')
    if token and url.startswith('https://api.github.com'):
        headers['Authorization'] = f'Bearer {token}'
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=6) as resp:
        return resp.read().decode('utf-8')


def _post_json(url, payload):
    """POST JSON to the GitHub API with the token; used for GraphQL."""
    req = urllib.request.Request(url, data=json.dumps(payload).encode('utf-8'), method='POST', headers={
        'Content-Type': 'application/json',
        'User-Agent': USER_AGENT,
        'Authorization': f"Bearer {os.getenv('GITHUB_TOKEN', '')}",
    })
    with urllib.request.urlopen(req, timeout=8) as resp:
        return json.loads(resp.read().decode('utf-8'))


def _film_items(xml_text):
    """RSS items that are film diary entries (lists have no filmTitle)."""
    root = ET.fromstring(xml_text)
    return [i for i in root.iter('item') if i.findtext(f'{_LB_NS}filmTitle')]


def parse_letterboxd_rss(xml_text, limit=4):
    reviews = []
    for item in _film_items(xml_text)[:limit]:
        rating = item.findtext(f'{_LB_NS}memberRating')
        poster = _IMG_RE.search(item.findtext('description') or '')
        reviews.append({
            'title': item.findtext(f'{_LB_NS}filmTitle'),
            'year': item.findtext(f'{_LB_NS}filmYear'),
            'rating': float(rating) if rating else None,
            'poster': poster.group(1) if poster else None,
            'url': item.findtext('link'),
            'watched': item.findtext(f'{_LB_NS}watchedDate'),
        })
    return reviews


def count_logged_this_month(xml_text, today):
    prefix = today.strftime('%Y-%m')
    return sum(1 for i in _film_items(xml_text)
               if (i.findtext(f'{_LB_NS}watchedDate') or '').startswith(prefix))


def parse_lichess_user(data):
    perfs = data.get('perfs') or {}
    rated = [(s, perfs[s]) for s in _SPEEDS
             if s in perfs and perfs[s].get('games') and not perfs[s].get('prov')]
    speed, perf = max(rated, key=lambda sp: sp[1]['games']) if rated else (None, {})
    rapid = perfs.get('rapid') or {}
    return {
        'rating': perf.get('rating'),
        'speed': speed,
        'rapid': rapid.get('rating') if rapid.get('games') and not rapid.get('prov') else None,
        'games': (data.get('count') or {}).get('all', 0),
        'url': data.get('url'),
    }


def parse_lichess_game(ndjson_text, username):
    """The first game of a Lichess games export, from username's side."""
    line = ndjson_text.strip().splitlines()[0] if ndjson_text.strip() else ''
    if not line:
        return None
    game = json.loads(line)
    players = game.get('players', {})
    side = next((c for c in ('white', 'black')
                 if (players.get(c, {}).get('user') or {}).get('id', '').lower() == username.lower()), None)
    other = players.get('black' if side == 'white' else 'white', {})
    winner = game.get('winner')
    ended_ms = game.get('lastMoveAt') or game.get('createdAt')
    return {
        'id': game.get('id'),
        'result': 'draw' if not winner else ('win' if winner == side else 'loss'),
        'opponent': (other.get('user') or {}).get('name') or (
            f"Stockfish level {other['aiLevel']}" if other.get('aiLevel') else 'Anonymous'),
        'opponentRating': other.get('rating'),
        'speed': game.get('speed'),
        'url': f"https://lichess.org/{game.get('id')}",
        'date': datetime.fromtimestamp(ended_ms / 1000, timezone.utc).strftime('%Y-%m-%d') if ended_ms else None,
    }


def parse_github_user(user, repos):
    last = repos[0] if repos else {}
    return {
        'publicRepos': user.get('public_repos', 0),
        'lastPush': last.get('pushed_at'),
        'lastRepo': last.get('name'),
        'url': user.get('html_url'),
    }


_LEVELS = {'NONE': 0, 'FIRST_QUARTILE': 1, 'SECOND_QUARTILE': 2,
           'THIRD_QUARTILE': 3, 'FOURTH_QUARTILE': 4}

_CONTRIB_QUERY = '''query($login: String!) { user(login: $login) { contributionsCollection {
  contributionCalendar { totalContributions weeks { contributionDays {
    date contributionCount contributionLevel } } } } } }'''


def parse_github_contributions(data, today):
    """GraphQL contributionCalendar -> week columns of {date, count, level}
    plus streaks counted up to today (days after today are ignored)."""
    cal = data['data']['user']['contributionsCollection']['contributionCalendar']
    weeks = [[{'date': d['date'], 'count': d['contributionCount'],
               'level': _LEVELS.get(d.get('contributionLevel'), 0)}
              for d in w['contributionDays']] for w in cal['weeks']]
    days = [d for w in weeks for d in w if d['date'] <= today.isoformat()]

    longest = run = 0
    for d in days:
        run = run + 1 if d['count'] else 0
        longest = max(longest, run)
    current = 0
    tail = days[:-1] if days and not days[-1]['count'] else days  # quiet today keeps yesterday's streak
    for d in reversed(tail):
        if not d['count']:
            break
        current += 1
    return {'total': cal['totalContributions'], 'weeks': weeks,
            'currentStreak': current, 'longestStreak': longest,
            'url': f'https://github.com/{GITHUB_USER}'}


def _contributions():
    if not os.getenv('GITHUB_TOKEN'):
        return None  # GitHub's contribution calendar is only in the GraphQL API, which needs a token
    data = _post_json('https://api.github.com/graphql',
                      {'query': _CONTRIB_QUERY, 'variables': {'login': GITHUB_USER}})
    return parse_github_contributions(data, date.today())


def _lichess():
    result = parse_lichess_user(json.loads(_get(f'https://lichess.org/api/user/{LICHESS_USER}')))
    try:
        games = _get(f'https://lichess.org/api/games/user/{LICHESS_USER}?max=1&perfType=rapid&moves=false',
                     accept='application/x-ndjson')
        result['lastGame'] = parse_lichess_game(games, LICHESS_USER)
    except Exception:
        result['lastGame'] = None  # the rating is still worth showing
    return result


def _letterboxd():
    xml_text = _get(f'https://letterboxd.com/{LETTERBOXD_USER}/rss/', accept='application/rss+xml')
    return {
        'reviews': parse_letterboxd_rss(xml_text),
        'monthCount': count_logged_this_month(xml_text, date.today()),
        'url': f'https://letterboxd.com/{LETTERBOXD_USER}/',
    }


def _github():
    user = json.loads(_get(f'https://api.github.com/users/{GITHUB_USER}'))
    repos = json.loads(_get(f'https://api.github.com/users/{GITHUB_USER}/repos?sort=pushed&per_page=1'))
    return parse_github_user(user, repos)


def fetch_about_live():
    result = {}
    for key, fetch in (('lichess', _lichess), ('letterboxd', _letterboxd), ('github', _github),
                       ('contributions', _contributions)):
        try:
            result[key] = fetch()
        except Exception:
            result[key] = None
    return result
