from flask import Flask, render_template, jsonify, abort, url_for, redirect, request, Response
from dotenv import load_dotenv
from werkzeug.middleware.proxy_fix import ProxyFix
import difflib
from pathlib import Path
import webp_assets
import about_live
import random
import json
import os
import hashlib
import time
import threading
import re
import sqlite3
import secrets
import urllib.parse
import ipaddress
from contextlib import contextmanager
from datetime import datetime

# Load environment variables from .env file
load_dotenv()

app = Flask(__name__)
# Railway terminates TLS in front of gunicorn; trust its forwarded headers so
# absolute URLs (canonical links, link previews, the sitemap) come out https.
app.wsgi_app = ProxyFix(app.wsgi_app, x_proto=1, x_host=1)
app.secret_key = os.getenv('SECRET_KEY', 'dev-secret-change-in-production')
if not os.getenv('SECRET_KEY'):
    # The contact form's anti-spam tokens are signed with this key.
    app.logger.warning('SECRET_KEY is not set; using an insecure development default')

# Feature flags
SHOW_RESUME = False

# Where I live and where I'm from. Change these if I move; the home page, the
# about page, and the terminal's `whoami` all read from here.
# Set either flag to '' for no flag.
LOCATION_CITY = 'Washington, D.C.'
LOCATION_FLAG = 'images/flags/dc_flag.png'
HOMETOWN_CITY = 'Chicago'
HOMETOWN_FLAG = 'images/flags/chicago_flag.png'

# ============================================
# LAB
# One entry per simulation on /lab, in the order the index lists them. `id`
# matches the card's data-trinket in templates/lab.html. `related` holds
# project ids from projects.json; each related project's page links back here.
# ============================================
SHOW_PARKER = False  # the Parker Solar Probe model is built but hidden

LAB_SIMS = [
    {
        'id': 'parker', 'file': 'parker_solar_probe.anatomy', 'title': 'Parker Solar Probe',
        'summary': "NASA's sun-diving probe in 3D, part by part.",
        'about': "A 3D model of NASA's Parker Solar Probe that you can take apart piece by piece. "
                 "The orbit is a Kepler ellipse fitted to a real perihelion, so the probe is roughly where it is today.",
        'related': [],
    },
    {
        'id': 'adder', 'file': 'ripple_adder.v', 'title': 'Ripple-carry adder',
        'summary': 'A 4-bit adder you can watch carry.',
        'about': "Four full adders chained into a 4-bit ripple-carry adder. Flip the input bits and watch the carry "
                 "ripple from one stage to the next, then switch views to see the gates and the Verilog behind them.",
        'related': ['lc3-computer', 'fpga-video-game'],
    },
    {
        'id': 'filter', 'file': 'rc_filter.sim', 'title': 'RC filter',
        'summary': 'Square, triangle and saw waves through an RC filter.',
        'about': "A first-order RC filter acting on square, triangle and sawtooth waves. Slide the cutoff and watch the "
                 "edges round off as a low-pass, or the flat parts sag as a high-pass.",
        'related': ['flyback-converter', 'boost-converter'],
    },
    {
        'id': 'lissajous', 'file': 'dev/scope1 — x/y', 'title': 'XY oscilloscope',
        'summary': 'Lissajous figures on a scope in X/Y mode.',
        'about': "An oscilloscope in X/Y mode with a sine wave on each axis. Whole-number frequency ratios trace closed "
                 "figures, which is how two signals were compared on a bench scope before frequency counters were common.",
        'related': ['boost-converter', 'flyback-converter'],
    },
    {
        'id': 'resistor', 'file': 'resistor.bom', 'title': 'Resistor color code',
        'summary': 'Read the bands, look up a part, or take the quiz.',
        'about': "The four-band resistor color code, both ways: click the bands to read a value, or type one like 4k7 "
                 "to get the nearest standard E24 part. Quiz mode is for when you're at the bench without a chart.",
        'related': ['fpv-drone', 'boost-converter'],
    },
    {
        'id': 'pendulum', 'file': 'double_pendulum.ode', 'title': 'Double pendulum',
        'summary': 'Chaos, integrated with RK4.',
        'about': "A double pendulum integrated with fourth-order Runge-Kutta. A ghost copy starts a hair away from the "
                 "real one, and within seconds the two swing completely apart: sensitive dependence on initial conditions.",
        'related': ['language-death'],
    },
    {
        'id': 'life', 'file': 'life.c', 'title': 'Game of Life',
        'summary': "Conway's cellular automaton; draw your own cells.",
        'about': "Conway's Game of Life: each cell lives or dies by counting its eight neighbors. Dead cells fade out "
                 "slowly like old CRT phosphor, so you can see where the activity has been.",
        'related': ['language-death'],
    },
    {
        'id': 'fourier', 'file': 'epicycles.py', 'title': 'Fourier epicycles',
        'summary': 'Draw anything; spinning circles redraw it.',
        'about': "Draw anything and a discrete Fourier transform breaks the stroke into spinning circles that redraw it. "
                 "Fewer circles give a smoother, blurrier copy, the same trade-off as cutting a series short.",
        'related': ['taylor-series'],
    },
    {
        'id': 'mandelbrot', 'file': 'mandelbrot.glsl', 'title': 'Mandelbrot zoom',
        'summary': 'An endless dive into the Mandelbrot set.',
        'about': "An endless zoom into the Mandelbrot set. It keeps going until double-precision floats can no longer "
                 "tell neighboring pixels apart, about ten trillion times magnification.",
        'related': [],
    },
    {
        'id': 'sort', 'file': 'sort.cpp', 'title': 'Sorting algorithms',
        'summary': 'Five sorts replayed one step at a time.',
        'about': "Quicksort, merge sort, heapsort, insertion sort and bubble sort, replayed one comparison and swap at "
                 "a time. Running them back to back shows why n log n beats n squared so badly.",
        'related': ['six-degrees-wikipedia'],
    },
]


def lab_sims():
    """The simulations currently on /lab, in index order."""
    return [s for s in LAB_SIMS if s['id'] != 'parker' or SHOW_PARKER]


def lab_sims_for_project(project_id):
    """Lab simulations that list this project as related."""
    return [s for s in lab_sims() if project_id in s['related']]

# ============================================
# VISITOR COUNTER (SQLite-backed)
# DATA_DIR can be set to a Railway Volume mount path (e.g. /data) for persistence.
# ============================================
_data_dir = os.getenv('DATA_DIR', os.path.join('static', 'data'))
_visits_file = os.path.join(_data_dir, 'visits.json')         # legacy mirror
_visitor_db_file = os.path.join(_data_dir, 'visitors.sqlite3')
_visit_lock = threading.Lock()

_BOT_UA_RE = re.compile(
    r'(bot|crawl|spider|slurp|facebookexternalhit|preview|scanner|uptime|monitor|headless)',
    re.IGNORECASE,
)


def _utc_iso():
    return datetime.utcnow().replace(microsecond=0).isoformat() + 'Z'


@contextmanager
def _visitor_db():
    os.makedirs(_data_dir, exist_ok=True)
    conn = sqlite3.connect(_visitor_db_file, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA busy_timeout = 10000')
    try:
        conn.execute('PRAGMA journal_mode = WAL')
    except sqlite3.DatabaseError:
        pass
    try:
        yield conn
    finally:
        conn.close()


def _legacy_visit_count():
    try:
        with open(_visits_file, 'r', encoding='utf-8') as f:
            return int(json.load(f).get('count', 0))
    except (FileNotFoundError, json.JSONDecodeError, TypeError, ValueError):
        return 0


def _write_visit_count_mirror(count):
    try:
        os.makedirs(_data_dir, exist_ok=True)
        tmp_path = _visits_file + '.tmp'
        with open(tmp_path, 'w', encoding='utf-8') as f:
            json.dump({'count': int(count)}, f)
        os.replace(tmp_path, _visits_file)
    except Exception:
        pass


_visitor_db_ready = False


def _ensure_visitor_db():
    # Runs on every page render via the context processor, so only touch
    # the schema once per process instead of committing on each request.
    global _visitor_db_ready
    if _visitor_db_ready:
        return
    with _visitor_db() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS visitor_counter (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                count INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS visitor_events (
                id TEXT PRIMARY KEY,
                sequence INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                path TEXT,
                referrer_host TEXT,
                user_agent_family TEXT,
                country TEXT,
                region TEXT,
                city TEXT,
                lat REAL,
                lon REAL,
                geocode_status TEXT NOT NULL DEFAULT 'pending'
            )
        """)
        conn.execute("CREATE INDEX IF NOT EXISTS idx_visitor_events_created ON visitor_events(created_at)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_visitor_events_geo ON visitor_events(lat, lon)")
        row = conn.execute("SELECT count FROM visitor_counter WHERE id = 1").fetchone()
        if not row:
            now = _utc_iso()
            conn.execute(
                "INSERT INTO visitor_counter (id, count, created_at, updated_at) VALUES (1, ?, ?, ?)",
                (_legacy_visit_count(), now, now),
            )
        conn.commit()
    _visitor_db_ready = True


def _read_visit_count():
    try:
        _ensure_visitor_db()
        with _visitor_db() as conn:
            row = conn.execute("SELECT count FROM visitor_counter WHERE id = 1").fetchone()
            return int(row['count']) if row else _legacy_visit_count()
    except Exception:
        return _legacy_visit_count()


def _is_likely_bot():
    from flask import request
    ua = request.headers.get('User-Agent', '')
    return bool(_BOT_UA_RE.search(ua))


def _ua_family():
    from flask import request
    ua = request.headers.get('User-Agent', '')
    if not ua:
        return 'unknown'
    checks = (
        ('mobile_safari', 'Mobile', 'Safari'),
        ('ios_webview', 'iPhone', 'AppleWebKit'),
        ('chrome', 'Chrome'),
        ('firefox', 'Firefox'),
        ('safari', 'Safari'),
        ('edge', 'Edg/'),
    )
    for label, *needles in checks:
        if all(n in ua for n in needles):
            return label
    return 'browser'


def _visit_path_from_request():
    from flask import request
    path = ''
    if request.is_json:
        data = request.get_json(silent=True) or {}
        path = str(data.get('path') or '')
    if not path:
        referrer = request.headers.get('Referer', '')
        parsed = urllib.parse.urlparse(referrer)
        path = parsed.path or ''
    if not path.startswith('/'):
        path = '/'
    return path[:160]


def _referrer_host():
    from flask import request
    referrer = request.headers.get('Referer', '')
    parsed = urllib.parse.urlparse(referrer)
    host = parsed.netloc.lower()
    return host[:120] if host else ''


# Detailed events kept for the visitor map; the counter itself never rolls off.
MAX_VISITOR_EVENTS = 5000


def _is_private_ip(ip):
    try:
        parsed = ipaddress.ip_address(ip)
        return parsed.is_private or parsed.is_loopback or parsed.is_reserved or parsed.is_link_local
    except ValueError:
        return True


def _geocode_ip(ip):
    """City-level location for an IP via ipinfo.io (IPINFO_TOKEN optional).
    Coordinates are rounded to 0.1 degrees; the IP itself is never stored."""
    import urllib.request
    if not ip or _is_private_ip(ip):
        return {'geocode_status': 'local_or_private'}
    url = f'https://ipinfo.io/{urllib.parse.quote(ip, safe="")}/json'
    token = os.getenv('IPINFO_TOKEN', '').strip()
    if token:
        url += f'?token={urllib.parse.quote(token)}'
    req = urllib.request.Request(url, headers={'User-Agent': 'visitor-map/1.0'})
    try:
        with urllib.request.urlopen(req, timeout=4) as resp:
            data = json.loads(resp.read().decode('utf-8'))
    except Exception:
        return {'geocode_status': 'lookup_failed'}
    loc = str(data.get('loc') or '')
    try:
        lat_str, lon_str = loc.split(',', 1)
        lat, lon = round(float(lat_str), 1), round(float(lon_str), 1)
    except (TypeError, ValueError):
        return {'geocode_status': 'no_location'}
    return {
        'geocode_status': 'mapped',
        'lat': lat,
        'lon': lon,
        'city': str(data.get('city') or '')[:120],
        'region': str(data.get('region') or '')[:120],
        'country': str(data.get('country') or '')[:12],
    }


def _update_visitor_event_location(event_id, ip):
    geo = _geocode_ip(ip)
    try:
        with _visitor_db() as conn:
            conn.execute(
                """
                UPDATE visitor_events
                   SET updated_at = ?, country = ?, region = ?, city = ?,
                       lat = ?, lon = ?, geocode_status = ?
                 WHERE id = ?
                """,
                (
                    _utc_iso(),
                    geo.get('country', ''),
                    geo.get('region', ''),
                    geo.get('city', ''),
                    geo.get('lat'),
                    geo.get('lon'),
                    geo.get('geocode_status', 'lookup_failed'),
                    event_id,
                ),
            )
            conn.commit()
    except Exception:
        pass


def _record_visit_event():
    """Increment the public counter and insert one visitor event.

    Raw IPs and full user agents are intentionally not stored. The event is
    inserted first and geolocated afterwards on a background thread, so a
    failed lookup never costs a count.
    """
    _ensure_visitor_db()
    now = _utc_iso()
    event_id = secrets.token_urlsafe(12)
    ip = _client_ip()
    private = _is_private_ip(ip)
    with _visit_lock:
        with _visitor_db() as conn:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute("SELECT count FROM visitor_counter WHERE id = 1").fetchone()
            current = int(row['count']) if row else _legacy_visit_count()
            count = current + 1
            conn.execute(
                "UPDATE visitor_counter SET count = ?, updated_at = ? WHERE id = 1",
                (count, now),
            )
            conn.execute(
                """
                INSERT INTO visitor_events
                    (id, sequence, created_at, updated_at, path, referrer_host, user_agent_family, geocode_status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    event_id,
                    count,
                    now,
                    now,
                    _visit_path_from_request(),
                    _referrer_host(),
                    _ua_family(),
                    'local_or_private' if private else 'pending',
                ),
            )
            conn.execute(
                "DELETE FROM visitor_events WHERE sequence <= ?",
                (count - MAX_VISITOR_EVENTS,),
            )
            conn.commit()
        _write_visit_count_mirror(count)
    if not private:
        threading.Thread(target=_update_visitor_event_location, args=(event_id, ip), daemon=True).start()
    return count


def _visitor_map_payload():
    """Public, aggregated view: places and counts only, no times or paths."""
    _ensure_visitor_db()
    total = _read_visit_count()
    with _visitor_db() as conn:
        logged = conn.execute("SELECT COUNT(*) FROM visitor_events").fetchone()[0]
        rows = conn.execute(
            """
            SELECT lat, lon, city, region, country, COUNT(*) AS n
              FROM visitor_events
             WHERE lat IS NOT NULL AND lon IS NOT NULL
             GROUP BY lat, lon, city, country
             ORDER BY n DESC
            """
        ).fetchall()
    places = [
        {'lat': r['lat'], 'lon': r['lon'], 'city': r['city'] or '', 'region': r['region'] or '',
         'country': r['country'] or '', 'count': r['n']}
        for r in rows
    ]
    return {
        'total': total,
        'logged': logged,
        'mapped': sum(p['count'] for p in places),
        'countries': len({p['country'] for p in places if p['country']}),
        'places': places,
    }

# Initialize visitor DB on startup
_ensure_visitor_db()

# Visits are recorded via POST /api/visit (triggered from base.html JS),
# not in @before_request — so refreshes/asset re-requests don't double-count
# and bots are filtered by user-agent.

def get_terminal_projects():
    """Compact project id/title/link payload for the in-page terminal filesystem."""
    try:
        projects = load_projects()
    except Exception:
        return {'personal': [], 'academic': []}

    def shape(p):
        links = {}
        if p.get('hasLive')     and p.get('liveLink'):     links['live']     = p['liveLink']
        if p.get('hasGithub')   and p.get('githubLink'):   links['github']   = p['githubLink']
        if p.get('hasVideo')    and p.get('videoLink'):    links['video']    = p['videoLink']
        if p.get('hasDownload') and p.get('downloadLink'): links['download'] = p['downloadLink']
        return {
            'id': p.get('id', ''),
            'title': p.get('title', ''),
            'date': p.get('date'),
            'links': links,
        }

    return {
        'personal': [shape(p) for p in projects.get('personal', []) if p.get('id')],
        'academic': [shape(p) for p in projects.get('academic', []) if p.get('id')],
    }


def get_terminal_milestones():
    """Degrees for the terminal's `timeline` command."""
    try:
        return load_about_milestones()
    except Exception:
        return []


@app.context_processor
def inject_feature_flags():
    """Make feature flags available to all templates"""
    return {
        'show_resume': SHOW_RESUME,
        'location_city': LOCATION_CITY,
        'location_flag': LOCATION_FLAG,
        'hometown_city': HOMETOWN_CITY,
        'hometown_flag': HOMETOWN_FLAG,
        'visit_count': get_authoritative_visit_count(),
        'image_url': static_image_url,
        'share_image_url': share_image_url,
        'site_name': SITE_NAME,
        'default_description': DEFAULT_DESCRIPTION,
        'terminal_projects': get_terminal_projects(),
        'terminal_milestones': get_terminal_milestones(),
        'lab_sim_ids': [s['id'] for s in lab_sims()],
        'contact_token': contact_token,
        'spotify_enabled': spotify_enabled(),
        'carto_api_key': os.getenv('CARTO_API_KEY', '').strip(),
    }

# Image extensions to look for
IMAGE_EXTENSIONS = {'.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp'}
WEBP_SOURCE_EXTENSIONS = {'.png', '.jpg', '.jpeg'}


def normalize_static_path(path):
    return path.replace('\\', '/').lstrip('/')


def static_path_to_abspath(path):
    return os.path.join('static', *normalize_static_path(path).split('/'))


def prefer_webp_asset(path):
    """Serve foo.webp for foo.png/jpg, but only if it was built from the
    image as it is now (see webp_assets); otherwise serve the original."""
    normalized = normalize_static_path(path)
    stem, ext = os.path.splitext(normalized)
    if ext.lower() in WEBP_SOURCE_EXTENSIONS and normalized.startswith('images/'):
        try:
            if webp_assets.is_fresh(Path(static_path_to_abspath(normalized))):
                return f'{stem}.webp'
        except OSError:
            pass
    return normalized


def dedupe_image_paths(paths):
    seen = set()
    result = []
    for path in paths:
        normalized = prefer_webp_asset(path)
        key = os.path.splitext(normalized)[0].lower()
        if key in seen:
            continue
        seen.add(key)
        result.append(normalized)
    return result


def static_image_url(path):
    return url_for('static', filename=prefer_webp_asset(path))


SITE_NAME = 'Hunter Baisden'
DEFAULT_DESCRIPTION = (
    'Hunter Baisden, electrical and computer engineer. Personal and academic '
    'projects: apps, bots, hardware, chess tools and assorted experiments.'
)


def share_image_url(path=None):
    """Absolute URL for a link-preview image.

    Prefers the original PNG/JPG over its WebP copy, since some preview
    scrapers (LinkedIn, older Slack) still skip WebP.
    """
    if not path:
        path = 'images/icon.png'
    normalized = normalize_static_path(path)
    stem, ext = os.path.splitext(normalized)
    if ext.lower() == '.webp':
        for candidate_ext in ('.png', '.jpg', '.jpeg'):
            candidate = stem + candidate_ext
            if os.path.exists(static_path_to_abspath(candidate)):
                normalized = candidate
                break
    return url_for('static', filename=normalized, _external=True)


def get_authoritative_visit_count():
    return _read_visit_count()


def load_projects():
    """Load projects from JSON file"""
    with open('static/data/projects.json', 'r', encoding='utf-8') as f:
        return json.load(f)

CODING_START_YEAR = 2017


def get_quick_stats():
    """Calculate quick stats for the home page"""
    from datetime import datetime
    projects = load_projects()
    all_projects = projects.get('personal', []) + projects.get('academic', [])

    return {
        'projects_count': len(all_projects),
        'years_coding': datetime.now().year - CODING_START_YEAR,
    }

def get_project_images(category, project_id, icon_image):
    """
    Scan project folder for images.
    Returns list of image paths relative to static folder.
    Icon image is excluded from gallery images.
    """
    # Map category to folder name
    folder_map = {
        'personal': 'personal',
        'academic': 'academic'
    }
    folder_name = folder_map.get(category, 'personal')

    project_folder = os.path.join('static', 'images', 'projects', folder_name, project_id)
    icon_stem = os.path.splitext(icon_image)[0].lower() if icon_image else ''

    images = []
    if os.path.isdir(project_folder):
        for name in sorted(os.listdir(project_folder)):
            filepath = os.path.join(project_folder, name)
            if not os.path.isfile(filepath):
                continue
            stem, ext = os.path.splitext(name)
            if ext.lower() not in IMAGE_EXTENSIONS:
                continue
            if icon_stem and stem.lower() == icon_stem:
                continue
            rel_path = os.path.relpath(filepath, 'static').replace('\\', '/')
            images.append(rel_path)

    return dedupe_image_paths(images)

def get_paper_pages(category, project_id):
    """Page images of a paper, rendered by scripts/render_paper.py into the
    project's pages/ folder. Empty when the project has no paper."""
    folder = os.path.join('static', 'images', 'projects', category, project_id, 'pages')
    if not os.path.isdir(folder):
        return []
    return [f'images/projects/{category}/{project_id}/pages/{name}'
            for name in sorted(os.listdir(folder))
            if name.startswith('page-') and name.endswith('.webp')]

def get_icon_image_path(category, project_id, icon_image):
    """
    Get the icon image path. First checks project folder, then falls back to root images folder.
    """
    folder_map = {
        'personal': 'personal',
        'academic': 'academic'
    }
    folder_name = folder_map.get(category, 'personal')

    project_rel_path = f'images/projects/{folder_name}/{project_id}/{icon_image}'
    root_rel_path = f'images/{icon_image}'

    for candidate in (project_rel_path, root_rel_path):
        resolved = prefer_webp_asset(candidate)
        if os.path.exists(static_path_to_abspath(resolved)):
            return resolved

    return prefer_webp_asset(project_rel_path)

def get_featured_projects(limit=3):
    """
    Projects marked homeFeatured, ordered by homeFeaturedRank.
    Falls back to a single random featured project when none are marked.
    """
    projects = load_projects()
    all_projects = []
    for category in ('personal', 'academic'):
        for project in projects.get(category, []):
            project['category'] = category
            all_projects.append(project)

    chosen = [p for p in all_projects if p.get('homeFeatured', False)]
    if chosen:
        chosen.sort(key=lambda p: p.get('homeFeaturedRank', 999))
        chosen = chosen[:limit]
    else:
        pool = [p for p in all_projects if p.get('featured', False)] or all_projects
        chosen = [random.choice(pool)] if pool else []

    for project in chosen:
        project['iconImagePath'] = get_icon_image_path(
            project['category'],
            project['id'],
            project.get('iconImage', '')
        )
    return chosen

def get_project_by_id(project_id):
    """Get a single project by ID with all images"""
    projects = load_projects()
    for category in ['personal', 'academic']:
        for project in projects.get(category, []):
            if project.get('id') == project_id:
                project['category'] = category
                # Get icon image path
                project['iconImagePath'] = get_icon_image_path(
                    category,
                    project_id,
                    project.get('iconImage', '')
                )
                # Get gallery images from project folder
                project['galleryImages'] = get_project_images(
                    category,
                    project_id,
                    project.get('iconImage', '')
                )
                return project
    return None

def enrich_project_list(projects, category):
    """Add icon image paths to a list of projects"""
    for project in projects:
        project['category'] = category
        project['iconImagePath'] = get_icon_image_path(
            category,
            project['id'],
            project.get('iconImage', '')
        )
    return projects

def group_personal_projects(projects):
    """Group personal projects by subcategory and sort by rank"""
    # Define the order of subcategories
    subcategory_order = ['Websites', 'Mobile Applications', 'Bots', 'Other Software']

    # Group projects by subcategory
    grouped = {}
    for project in projects:
        subcategory = project.get('subcategory', 'Other Software')
        if subcategory not in grouped:
            grouped[subcategory] = []
        grouped[subcategory].append(project)

    # Sort each group by rank
    for subcategory in grouped:
        grouped[subcategory].sort(key=lambda p: p.get('rank', 999))

    # Return as ordered list of tuples
    result = []
    for subcategory in subcategory_order:
        if subcategory in grouped:
            result.append((subcategory, grouped[subcategory]))

    # Add any remaining subcategories not in the predefined order
    for subcategory in grouped:
        if subcategory not in subcategory_order:
            result.append((subcategory, grouped[subcategory]))

    return result

def group_academic_projects(projects):
    """Group academic projects by university and sort by rank"""
    # Define the order of universities
    university_order = ['University of Illinois', 'Johns Hopkins University']

    # Group projects by university
    grouped = {}
    for project in projects:
        university = project.get('university', 'University of Illinois')
        if university not in grouped:
            grouped[university] = []
        grouped[university].append(project)

    # Sort each group by rank
    for university in grouped:
        grouped[university].sort(key=lambda p: p.get('rank', 999))

    # Return as ordered list of tuples
    result = []
    for university in university_order:
        if university in grouped:
            result.append((university, grouped[university]))

    # Add any remaining universities not in the predefined order
    for university in grouped:
        if university not in university_order:
            result.append((university, grouped[university]))

    return result

@app.route('/')
def index():
    featured = get_featured_projects()
    stats = get_quick_stats()
    return render_template('index.html',
                         featured_projects=featured,
                         stats=stats,
                         active_page='home',
                         page_id='home-page')

def load_about_milestones():
    with open(os.path.join('static', 'data', 'about_timeline.json'), encoding='utf-8') as f:
        return json.load(f)


def build_about_timeline(projects, milestones):
    """Degrees (and any other hand-kept milestones) plus every dated project,
    grouped by year, newest first."""
    entries = [dict(m, url=m.get('url'), category=None) for m in milestones]
    for category in ('personal', 'academic'):
        for p in projects.get(category, []):
            if not p.get('date'):
                continue
            entries.append({
                'date': p['date'], 'kind': 'project', 'title': p.get('title', p['id']),
                'org': None, 'category': category,
                'url': url_for('project_detail', project_id=p['id']),
            })
    entries.sort(key=lambda e: e['date'], reverse=True)
    years = []
    for entry in entries:
        year = entry['date'][:4]
        if not years or years[-1][0] != year:
            years.append((year, []))
        years[-1][1].append(entry)
    return years


@app.route('/about')
def about():
    return render_template('about.html',
                         timeline=build_about_timeline(load_projects(), load_about_milestones()),
                         stats=get_quick_stats(),
                         active_page='about',
                         page_id='about-page')

@app.route('/projects/personal')
def personal_projects():
    projects = load_projects()
    personal = enrich_project_list(projects.get('personal', []), 'personal')
    grouped = group_personal_projects(personal)
    return render_template('projects/personal.html',
                         grouped_projects=grouped,
                         active_page='personal',
                         page_id='personal-projects-page')

@app.route('/projects/academic')
def academic_projects():
    projects = load_projects()
    academic = enrich_project_list(projects.get('academic', []), 'academic')
    grouped = group_academic_projects(academic)
    return render_template('projects/academic.html',
                         grouped_projects=grouped,
                         active_page='academic',
                         page_id='academic-projects-page')

WIDE_IMAGE_RATIO = 1.5
_image_ratio_cache = {}


def is_wide_image(path):
    """True when a static image is wide enough to run full-width on a project
    page (a screenshot or video still) rather than sit beside the text."""
    if not path or path.lower().endswith('.svg'):
        return False
    abspath = static_path_to_abspath(path)
    try:
        mtime = os.path.getmtime(abspath)
    except OSError:
        return False
    cached = _image_ratio_cache.get(abspath)
    if not cached or cached[0] != mtime:
        try:
            from PIL import Image
            with Image.open(abspath) as img:
                w, h = img.size
            cached = (mtime, w / h if h else 1)
        except Exception:
            cached = (mtime, 1)
        _image_ratio_cache[abspath] = cached
    return cached[1] >= WIDE_IMAGE_RATIO


_YOUTUBE_RE = re.compile(r'(?:youtube\.com/(?:watch\?(?:.*&)?v=|embed/|shorts/)|youtu\.be/)([A-Za-z0-9_-]{11})')


def youtube_id(url):
    match = _YOUTUBE_RE.search(url or '')
    return match.group(1) if match else None


_GITHUB_RE = re.compile(r'^https?://github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)(?:\.git)?/?$')


def github_repo_slug(url):
    match = _GITHUB_RE.match((url or '').strip())
    return f'{match.group(1)}/{match.group(2)}' if match else None


def project_github_repos(project):
    """[{'label', 'url', 'slug'}] for a project's public repos. Most projects
    have one (githubLink); a project with several sets githubLinks."""
    if not project.get('hasGithub'):
        return []
    links = project.get('githubLinks') or (
        [{'label': '', 'url': project['githubLink']}] if project.get('githubLink') else [])
    repos = []
    for link in links:
        slug = github_repo_slug(link.get('url', ''))
        if slug:
            repos.append({'label': link.get('label', ''), 'url': link['url'], 'slug': slug})
    return repos


@app.route('/timeline')
def timeline():
    """Every project, newest first, grouped by year."""
    projects = load_projects()
    everything = (enrich_project_list(projects.get('personal', []), 'personal')
                  + enrich_project_list(projects.get('academic', []), 'academic'))
    dated = sorted((p for p in everything if p.get('date')),
                   key=lambda p: p['date'], reverse=True)
    years = []
    for project in dated:
        year = project['date'][:4]
        if not years or years[-1][0] != year:
            years.append((year, []))
        years[-1][1].append(project)
    return render_template('projects/timeline.html',
                         years=years,
                         project_count=len(dated),
                         active_page='timeline',
                         page_id='timeline-page')

@app.route('/projects/<project_id>')
def project_detail(project_id):
    project = get_project_by_id(project_id)
    if not project:
        abort(404)

    category = project.get('category', 'personal')

    return render_template('projects/detail.html',
                         project=project,
                         hero_wide=project.get('heroWide', is_wide_image(project.get('iconImagePath', ''))),
                         video_id=youtube_id(project.get('videoLink', '')) if project.get('hasVideo') else None,
                         github_repos=project_github_repos(project),
                         lab_links=lab_sims_for_project(project_id),
                         paper_pages=get_paper_pages(category, project_id),
                         active_page=category,
                         page_id='project-detail-page')

@app.route('/api/lyrics/random')
def random_lyric():
    """Get a random lyric for the footer"""
    try:
        with open('static/data/lyrics.json', 'r', encoding='utf-8') as f:
            lyrics_data = json.load(f)
        if lyrics_data:
            lyric = random.choice(lyrics_data)
            return jsonify(lyric)
        return jsonify({"error": "No lyrics available"}), 500
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# ============================================
# MUSIC SEARCH for the DJ mixer on the home page
# With SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET set, searches go through
# Spotify (client-credentials flow, no user login). Without them the browser
# searches the iTunes Search API directly, the same place the 30-second
# previews come from either way.
# ============================================
SPOTIFY_CLIENT_ID = os.getenv('SPOTIFY_CLIENT_ID', '')
SPOTIFY_CLIENT_SECRET = os.getenv('SPOTIFY_CLIENT_SECRET', '')
_spotify_token = {'value': '', 'expires': 0.0}
_spotify_lock = threading.Lock()


def spotify_enabled():
    return bool(SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET)


def _spotify_access_token():
    import base64
    import urllib.request
    with _spotify_lock:
        if _spotify_token['value'] and time.time() < _spotify_token['expires'] - 60:
            return _spotify_token['value']
        creds = base64.b64encode(f'{SPOTIFY_CLIENT_ID}:{SPOTIFY_CLIENT_SECRET}'.encode()).decode()
        req = urllib.request.Request(
            'https://accounts.spotify.com/api/token',
            data=b'grant_type=client_credentials',
            headers={'Authorization': f'Basic {creds}', 'Content-Type': 'application/x-www-form-urlencoded'},
        )
        with urllib.request.urlopen(req, timeout=6) as resp:
            body = json.load(resp)
        _spotify_token['value'] = body['access_token']
        _spotify_token['expires'] = time.time() + int(body.get('expires_in', 3600))
        return _spotify_token['value']


@app.route('/api/music/search')
def music_search():
    """Track search for the mixer. 404 when Spotify isn't configured, so the
    browser falls back to searching iTunes itself."""
    from flask import request
    import urllib.request
    import urllib.error
    if not spotify_enabled():
        return jsonify({'error': 'spotify not configured'}), 404
    q = (request.args.get('q') or '').strip()[:100]
    if not q:
        return jsonify({'source': 'spotify', 'results': []})
    url = 'https://api.spotify.com/v1/search?' + urllib.parse.urlencode({'q': q, 'type': 'track', 'limit': 8})
    try:
        req = urllib.request.Request(url, headers={'Authorization': f'Bearer {_spotify_access_token()}'})
        with urllib.request.urlopen(req, timeout=6) as resp:
            items = json.load(resp).get('tracks', {}).get('items', [])
    except (urllib.error.URLError, KeyError, ValueError, TimeoutError) as e:
        if isinstance(e, urllib.error.HTTPError) and e.code == 401:
            _spotify_token['value'] = ''
        return jsonify({'error': 'spotify search failed'}), 502
    results = []
    for t in items:
        images = (t.get('album') or {}).get('images') or []
        results.append({
            'song': t.get('name', ''),
            'artist': ', '.join(a.get('name', '') for a in t.get('artists', [])[:2]),
            'album': (t.get('album') or {}).get('name', ''),
            'art': images[-1]['url'] if images else '',
            'preview': t.get('preview_url') or '',
        })
    return jsonify({'source': 'spotify', 'results': results})


# ============================================
# LICHESS BOT STATUS
# ============================================
# Online flag + latest game for projects that set "lichessUser". Cached so a
# busy page doesn't hit Lichess on every view, and limited to users named in
# projects.json so this can't be used as an open proxy.
LICHESS_CACHE_SECONDS = 120
_lichess_cache = {}
_lichess_lock = threading.Lock()


def _lichess_users():
    projects = load_projects()
    return {
        p['lichessUser'].lower()
        for category in ('personal', 'academic')
        for p in projects.get(category, [])
        if p.get('lichessUser')
    }


def _lichess_get(url, accept='application/json'):
    import urllib.request
    req = urllib.request.Request(url, headers={
        'Accept': accept,
        'User-Agent': 'portfolio-site (lichess bot status)',
    })
    with urllib.request.urlopen(req, timeout=5) as resp:
        return resp.read().decode('utf-8')


def fetch_lichess_status(username):
    user = urllib.parse.quote(username)
    status = {'user': username, 'online': False, 'lastGame': None}

    rows = json.loads(_lichess_get(f'https://lichess.org/api/users/status?ids={user}') or '[]')
    if rows:
        status['online'] = bool(rows[0].get('online'))
        status['playing'] = bool(rows[0].get('playing'))

    text = _lichess_get(f'https://lichess.org/api/games/user/{user}?max=1&moves=false',
                        accept='application/x-ndjson').strip()
    if text:
        game = json.loads(text.splitlines()[0])
        players = game.get('players', {})
        side = None
        for color in ('white', 'black'):
            if (players.get(color, {}).get('user', {}).get('id') or '').lower() == username.lower():
                side = color
        other = players.get('black' if side == 'white' else 'white', {})
        opponent = (other.get('user') or {}).get('name') or (
            f"Stockfish level {other['aiLevel']}" if other.get('aiLevel') else 'Anonymous')
        winner = game.get('winner')
        if game.get('status') in ('started', 'created'):
            result = 'playing'
        elif not winner:
            result = 'draw'
        else:
            result = 'win' if winner == side else 'loss'
        ended_ms = game.get('lastMoveAt') or game.get('createdAt')
        status['lastGame'] = {
            'id': game.get('id'),
            'url': f"https://lichess.org/{game.get('id')}",
            'result': result,
            'opponent': opponent,
            'speed': game.get('speed'),
            'endedAt': datetime.utcfromtimestamp(ended_ms / 1000).strftime('%Y-%m-%d') if ended_ms else None,
        }
    return status


@app.route('/api/lichess-status/<username>')
def lichess_status(username):
    username = username.lower()
    if username not in _lichess_users():
        return jsonify({'error': 'unknown user'}), 404

    now = time.time()
    with _lichess_lock:
        cached = _lichess_cache.get(username)
        if cached and now - cached[0] < LICHESS_CACHE_SECONDS:
            return jsonify(cached[1])
    try:
        status = fetch_lichess_status(username)
    except Exception:
        if cached:  # serve stale rather than nothing
            return jsonify(cached[1])
        return jsonify({'error': 'lichess unavailable'}), 502
    with _lichess_lock:
        _lichess_cache[username] = (now, status)
    return jsonify(status)


# ============================================
# GITHUB REPO STATS
# ============================================
# Stars, forks, languages and the latest commit for repos linked from
# projects.json. GitHub allows 60 unauthenticated requests an hour per IP and
# each repo costs 3, so results are cached for an hour (and served stale if
# GitHub is down or rate-limits us). With GITHUB_TOKEN set (5,000 requests an
# hour) the caches can be much shorter, so new pushes show up within minutes.
GITHUB_CACHE_SECONDS = 300 if os.getenv('GITHUB_TOKEN') else 3600
_github_cache = {}
_github_lock = threading.Lock()


def _github_repos():
    projects = load_projects()
    repos = set()
    for category in ('personal', 'academic'):
        for p in projects.get(category, []):
            for repo in project_github_repos(p):
                repos.add(repo['slug'].lower())
    return repos


_github_blocked_until = 0.0


def _github_get(path):
    """GET from the GitHub API. Without GITHUB_TOKEN, GitHub allows 60
    requests an hour per IP, and on a shared host (Railway) other tenants
    can use that up; with a token it's 5,000 an hour for this app alone.
    When rate-limited, stop calling until the limit resets and say why in
    the logs instead of failing silently."""
    import urllib.request
    import urllib.error
    global _github_blocked_until

    now = time.time()
    if now < _github_blocked_until:
        raise RuntimeError(f'github rate-limited for {int(_github_blocked_until - now)}s more')

    headers = {
        'Accept': 'application/vnd.github+json',
        'User-Agent': 'portfolio-site (repo stats)',
        'X-GitHub-Api-Version': '2022-11-28',
    }
    token = os.getenv('GITHUB_TOKEN')
    if token:
        headers['Authorization'] = f'Bearer {token}'
    req = urllib.request.Request(f'https://api.github.com{path}', headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=6) as resp:
            return json.loads(resp.read().decode('utf-8'))
    except urllib.error.HTTPError as exc:
        remaining = exc.headers.get('X-RateLimit-Remaining')
        reset = exc.headers.get('X-RateLimit-Reset')
        if exc.code in (403, 429) and (remaining == '0' or exc.headers.get('Retry-After')):
            retry_after = exc.headers.get('Retry-After')
            if retry_after and retry_after.isdigit():
                _github_blocked_until = now + int(retry_after)
            elif reset and reset.isdigit():
                _github_blocked_until = float(reset)
            else:
                _github_blocked_until = now + 600
            print(f'[github] rate limited ({"token" if token else "no GITHUB_TOKEN"}); '
                  f'pausing GitHub calls for {int(_github_blocked_until - now)}s')
        else:
            print(f'[github] {exc.code} for {path} ({"token" if token else "no GITHUB_TOKEN"})')
        raise


def fetch_github_stats(slug):
    repo = _github_get(f'/repos/{slug}')
    languages = _github_get(f'/repos/{slug}/languages') or {}
    commits = _github_get(f'/repos/{slug}/commits?per_page=1') or []

    total = sum(languages.values()) or 1
    langs = [{'name': name, 'pct': round(100 * size / total, 1)}
             for name, size in sorted(languages.items(), key=lambda kv: -kv[1])]
    main = [l for l in langs if l['pct'] >= 1][:5]
    other = round(100 - sum(l['pct'] for l in main), 1)
    langs = main + ([{'name': 'Other', 'pct': other}] if other >= 0.5 else [])

    last = None
    if commits:
        c = commits[0]
        last = {
            'message': (c.get('commit', {}).get('message') or '').split('\n', 1)[0][:120],
            'date': (c.get('commit', {}).get('committer') or {}).get('date'),
            'url': c.get('html_url'),
        }
    return {
        'repo': repo.get('full_name', slug),
        'url': repo.get('html_url'),
        'stars': repo.get('stargazers_count', 0),
        'forks': repo.get('forks_count', 0),
        'pushedAt': repo.get('pushed_at'),
        'createdAt': repo.get('created_at'),
        'languages': langs,
        'lastCommit': last,
    }


@app.route('/api/github-stats/<owner>/<repo>')
def github_stats(owner, repo):
    slug = f'{owner}/{repo}'
    key = slug.lower()
    if key not in _github_repos():
        return jsonify({'error': 'unknown repo'}), 404

    now = time.time()
    with _github_lock:
        cached = _github_cache.get(key)
        if cached and now - cached[0] < GITHUB_CACHE_SECONDS:
            return jsonify(cached[1])
    try:
        stats = fetch_github_stats(slug)
    except Exception:
        if cached:
            return jsonify(cached[1])
        return jsonify({'error': 'github unavailable'}), 502
    with _github_lock:
        _github_cache[key] = (now, stats)
    _bump_now_building(slug, stats)
    return jsonify(stats)


# ============================================
# "NOW BUILDING" (home page)
# ============================================
# The project whose repo was pushed most recently, with its latest commit.
# Two GitHub calls (the owner's repos sorted by push time, then one commit),
# cached for a few minutes with GITHUB_TOKEN, half an hour without. A fresher
# commit seen by /api/github-stats (a project page) also updates it at once.
NOW_CACHE_SECONDS = 180 if os.getenv('GITHUB_TOKEN') else 1800
_now_cache = {'at': 0, 'data': None}
_now_lock = threading.Lock()


def _project_by_repo():
    projects = load_projects()
    mapping = {}
    for category in ('personal', 'academic'):
        for p in projects.get(category, []):
            for repo in project_github_repos(p):
                mapping[repo['slug'].lower()] = (p, repo)
    return mapping


def fetch_now_building():
    mapping = _project_by_repo()
    owners = sorted({slug.split('/')[0] for slug in mapping})
    candidates = []
    for owner in owners:
        repos = _github_get(f'/users/{urllib.parse.quote(owner)}/repos?sort=pushed&per_page=30') or []
        candidates += [r for r in repos if r.get('full_name', '').lower() in mapping]
    if not candidates:
        return None
    latest = max(candidates, key=lambda r: r.get('pushed_at') or '')
    project, repo = mapping[latest['full_name'].lower()]
    try:
        commits = _github_get(f"/repos/{latest['full_name']}/commits?per_page=1") or []
    except Exception:
        commits = []   # still worth showing the project and push time
    commit = commits[0] if commits else {}
    return {
        'projectId': project['id'],
        'projectTitle': project.get('title', project['id']),
        'projectUrl': url_for('project_detail', project_id=project['id']),
        'repoLabel': repo.get('label', ''),
        'message': (commit.get('commit', {}).get('message') or '').split('\n', 1)[0][:100],
        'date': (commit.get('commit', {}).get('committer') or {}).get('date') or latest.get('pushed_at'),
        'commitUrl': commit.get('html_url') or latest.get('html_url'),
    }


def _bump_now_building(slug, stats):
    """If a project page just fetched a commit newer than the cached
    home-page line, swap that commit in so the two never disagree."""
    last = stats.get('lastCommit') or {}
    date = last.get('date') or stats.get('pushedAt')
    if not date:
        return
    match = _project_by_repo().get(slug.lower())
    if not match:
        return
    project, repo = match
    with _now_lock:
        current = _now_cache['data']
        if not current or (current.get('date') or '') >= date:
            return
        _now_cache.update(at=time.time(), data={
            'projectId': project['id'],
            'projectTitle': project.get('title', project['id']),
            'projectUrl': url_for('project_detail', project_id=project['id']),
            'repoLabel': repo.get('label', ''),
            'message': (last.get('message') or '')[:100],
            'date': date,
            'commitUrl': last.get('url') or stats.get('url'),
        })


@app.route('/api/now-building')
def now_building():
    now = time.time()
    with _now_lock:
        if _now_cache['data'] and now - _now_cache['at'] < NOW_CACHE_SECONDS:
            return jsonify(_now_cache['data'])
    try:
        data = fetch_now_building()
    except Exception:
        data = None
    if not data:
        if _now_cache['data']:
            return jsonify(_now_cache['data'])
        return jsonify({'error': 'unavailable'}), 502
    with _now_lock:
        _now_cache.update(at=now, data=data)
    return jsonify(data)


# ============================================
# ABOUT PAGE LIVE DATA (Lichess, Letterboxd, GitHub)
# ============================================
ABOUT_LIVE_CACHE_SECONDS = 3600
_about_live_cache = {'at': 0.0, 'data': None}
_about_live_lock = threading.Lock()


@app.route('/api/about-live')
def about_live_data():
    now = time.time()
    with _about_live_lock:
        cached = _about_live_cache['data']
        if cached and now - _about_live_cache['at'] < ABOUT_LIVE_CACHE_SECONDS:
            return jsonify(cached)
    data = about_live.fetch_about_live()
    if cached:  # keep the last good value for any source that just failed
        data = {k: v if v is not None else cached.get(k) for k, v in data.items()}
    if any(v is not None for v in data.values()):
        with _about_live_lock:
            _about_live_cache.update(at=now, data=data)
    return jsonify(data)


@app.route('/api/visit', methods=['POST'])
def record_visit():
    """Record one visit. Bots are filtered by user-agent and not counted."""
    if _is_likely_bot():
        return jsonify({'count': _read_visit_count(), 'counted': False})
    count = _record_visit_event()
    return jsonify({'count': count, 'counted': True})


@app.route('/api/visit-count')
def get_visit_count_route():
    return jsonify({'count': _read_visit_count()})


@app.route('/api/visitor-map')
def visitor_map_data():
    return jsonify(_visitor_map_payload())


@app.route('/api/reset-visitors', methods=['POST'])
def reset_visitors():
    """Reset visit counter and visitor events. Requires ADMIN_KEY header."""
    from flask import request
    admin_key = os.getenv('ADMIN_KEY', '')
    provided = request.headers.get('X-Admin-Key', '')
    if not admin_key or provided != admin_key:
        return jsonify({'error': 'unauthorized'}), 401
    _ensure_visitor_db()
    now = _utc_iso()
    with _visit_lock:
        with _visitor_db() as conn:
            conn.execute("DELETE FROM visitor_events")
            conn.execute(
                "UPDATE visitor_counter SET count = 0, updated_at = ? WHERE id = 1",
                (now,),
            )
            conn.commit()
        _write_visit_count_mirror(0)
    return jsonify({'status': 'reset', 'visits': 0, 'locations': 0})


# ============================================
# CONTACT FORM (sent through Resend)
#   RESEND_API_KEY  API key from resend.com
#   CONTACT_EMAIL   where messages are delivered
#   CONTACT_FROM    optional sender; must be on a domain verified in Resend.
#                   Defaults to Resend's test sender, which can only deliver to
#                   the email address the Resend account was created with.
# ============================================
_EMAIL_RE = re.compile(r'^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$')
_URL_RE = re.compile(r'https?://|www\.', re.IGNORECASE)
_contact_lock = threading.Lock()
_contact_db_ready = False

# Spam limits. Every message that reaches the inbox counts against all of
# them, and they are stored in SQLite (DATA_DIR), so a restart or deploy
# doesn't reset them.
CONTACT_PER_IP = [(3, 15 * 60), (6, 24 * 3600)]      # (messages, seconds) per sender
CONTACT_GLOBAL = [(10, 3600), (30, 24 * 3600)]       # (messages, seconds) for everyone together
CONTACT_MIN_SECONDS = 3            # a form sent sooner than this after loading is a bot
CONTACT_MAX_AGE = 24 * 3600        # a form token older than this is refused
CONTACT_MAX_LINKS = 3              # more links than this is almost always spam
CONTACT_MAX_BYTES = 20_000         # request body cap; the fields are capped lower anyway


def _client_ip():
    """The visitor's IP, as reported by the proxy in front of the app.

    The first X-Forwarded-For entry is whatever the client sent, so it can't
    be trusted. Railway's edge sets X-Real-IP itself; failing that, the last
    X-Forwarded-For entry is the one our own proxy appended."""
    real = request.headers.get('X-Real-IP', '').strip()
    if real:
        return real
    forwarded = [p.strip() for p in request.headers.get('X-Forwarded-For', '').split(',') if p.strip()]
    if forwarded:
        return forwarded[-1]
    return request.remote_addr or 'unknown'


def _contact_serializer():
    from itsdangerous import URLSafeTimedSerializer
    return URLSafeTimedSerializer(app.secret_key, salt='contact-form')


def contact_token():
    """A signed token stamped with when the form was rendered. The contact
    endpoint refuses messages without one, sent too fast, or too old."""
    return _contact_serializer().dumps(int(time.time()))


def _contact_token_ok(token):
    from itsdangerous import BadSignature
    if not token:
        return False
    try:
        issued = _contact_serializer().loads(token, max_age=CONTACT_MAX_AGE)
    except (BadSignature, ValueError, TypeError):
        return False
    return time.time() - int(issued) >= CONTACT_MIN_SECONDS


def _same_origin():
    """Browsers send Origin on every cross-site POST. Refuse other sites'
    pages from posting here on their visitors' behalf."""
    origin = request.headers.get('Origin')
    if not origin:
        return True                # not a browser; the token still applies
    return urllib.parse.urlsplit(origin).netloc == request.host


def _hash(value):
    return hashlib.sha256((app.secret_key + '|' + value).encode('utf-8')).hexdigest()[:32]


def _ensure_contact_db(conn):
    global _contact_db_ready
    if _contact_db_ready:
        return
    conn.execute("""
        CREATE TABLE IF NOT EXISTS contact_log (
            ts REAL NOT NULL,
            ip_hash TEXT NOT NULL,
            digest TEXT NOT NULL
        )
    """)
    conn.execute("CREATE INDEX IF NOT EXISTS contact_log_ts ON contact_log (ts)")
    conn.commit()
    _contact_db_ready = True


def _contact_check_and_record(ip, digest):
    """Returns 'ok', 'duplicate', 'ip' (this sender is over a limit) or
    'global' (the inbox as a whole is). Records the message when 'ok'.
    Only hashes are stored, never the IP or the message itself."""
    now = time.time()
    ip_hash = _hash(ip)
    longest = max(w for _, w in CONTACT_PER_IP + CONTACT_GLOBAL)
    with _contact_lock, _visitor_db() as conn:
        _ensure_contact_db(conn)
        conn.execute("DELETE FROM contact_log WHERE ts < ?", (now - longest,))
        if conn.execute("SELECT 1 FROM contact_log WHERE digest = ? LIMIT 1", (digest,)).fetchone():
            conn.commit()
            return 'duplicate'
        for limit, window in CONTACT_PER_IP:
            n = conn.execute("SELECT COUNT(*) FROM contact_log WHERE ip_hash = ? AND ts > ?",
                             (ip_hash, now - window)).fetchone()[0]
            if n >= limit:
                conn.commit()
                return 'ip'
        for limit, window in CONTACT_GLOBAL:
            n = conn.execute("SELECT COUNT(*) FROM contact_log WHERE ts > ?", (now - window,)).fetchone()[0]
            if n >= limit:
                conn.commit()
                return 'global'
        conn.execute("INSERT INTO contact_log (ts, ip_hash, digest) VALUES (?, ?, ?)", (now, ip_hash, digest))
        conn.commit()
        return 'ok'


def _send_contact_email(name, email, message):
    """Send one message through the Resend API. Returns True on success."""
    import urllib.request
    import urllib.error
    payload = {
        'from': os.getenv('CONTACT_FROM') or 'hxr.life contact <onboarding@resend.dev>',
        'to': [os.getenv('CONTACT_EMAIL')],
        'reply_to': email,
        'subject': f'hxr.life message from {name}',
        'text': f'From: {name} <{email}>\n\n{message}\n',
    }
    req = urllib.request.Request(
        'https://api.resend.com/emails',
        data=json.dumps(payload).encode('utf-8'),
        headers={
            'Authorization': f"Bearer {os.getenv('RESEND_API_KEY')}",
            'Content-Type': 'application/json',
            'User-Agent': 'hxr.life-contact/1.0',
        },
        method='POST',
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return 200 <= resp.status < 300
    except urllib.error.HTTPError as e:
        app.logger.warning('Resend rejected contact email: %s %s', e.code, e.read()[:300])
    except (urllib.error.URLError, TimeoutError) as e:
        app.logger.warning('Resend unreachable: %s', e)
    return False


@app.route('/contact', methods=['POST'])
def contact():
    """Contact form. Answers JSON to fetch() and redirects plain form posts."""
    wants_json = 'application/json' in request.headers.get('Accept', '')

    def reply(status, error=None, code=200):
        if wants_json:
            body = {'status': status}
            if error:
                body['error'] = error
            return jsonify(body), code
        return redirect(url_for('about', contact=status) + '#contact')

    # Oversized bodies are refused before Flask parses them.
    if (request.content_length or 0) > CONTACT_MAX_BYTES:
        return reply('invalid', 'That message is too long.', 413)
    if not _same_origin():
        return reply('error', 'Messages can only be sent from this site.', 403)

    # Bots fill in the hidden "website" field. Pretend it worked, so they
    # don't learn to skip it.
    if request.form.get('website'):
        return reply('sent')
    if not _contact_token_ok(request.form.get('token')):
        return reply('expired', 'That form expired or was sent too quickly. Reload the page and try again.', 400)

    name = ' '.join(request.form.get('name', '').split())[:100]
    email = request.form.get('email', '').strip()[:200]
    message = request.form.get('message', '').strip()[:5000]
    if not name or not message or not _EMAIL_RE.match(email):
        return reply('invalid', 'Please fill in your name, a valid email and a message.', 400)
    if not os.getenv('RESEND_API_KEY') or not os.getenv('CONTACT_EMAIL'):
        app.logger.warning('Contact form used but RESEND_API_KEY / CONTACT_EMAIL are not set')
        return reply('error', 'The contact form is not set up yet. Try LinkedIn instead.', 503)

    # Link-stuffed messages are spam; drop them quietly.
    if len(_URL_RE.findall(message)) > CONTACT_MAX_LINKS:
        app.logger.info('Contact message dropped: too many links')
        return reply('sent')

    verdict = _contact_check_and_record(_client_ip(), _hash(email.lower() + '\n' + message))
    if verdict == 'duplicate':
        return reply('sent')      # already delivered once; don't send it again
    if verdict == 'ip':
        return reply('limited', 'Too many messages. Try again later.', 429)
    if verdict == 'global':
        app.logger.warning('Contact form hit its global limit')
        return reply('limited', 'The inbox is taking a break. Try again later, or use LinkedIn.', 429)
    if not _send_contact_email(name, email, message):
        return reply('error', 'Something went wrong sending that. Try again later.', 502)
    return reply('sent')


@app.route('/lab')
@app.route('/lab/<sim_id>')
def lab(sim_id=None):
    sims = lab_sims()
    by_id = {s['id']: s for s in sims}
    if sim_id is not None and sim_id not in by_id:
        abort(404)
    current = by_id.get(sim_id) or sims[0]
    titles = {}
    for category, projects in load_projects().items():
        for project in projects:
            titles[project.get('id')] = project.get('title')
    return render_template('lab.html',
                         sims=sims,
                         current=current,
                         show_parker=SHOW_PARKER,
                         project_titles=titles,
                         active_page='lab',
                         page_id='lab-page')

@app.route('/visitors')
def visitors():
    # The visitor map page was retired; its nav slot is now the lab.
    return redirect(url_for('lab'), code=301)

@app.route('/lyrics')
def all_lyrics():
    with open('static/data/lyrics.json', 'r', encoding='utf-8') as f:
        lyrics_data = json.load(f)
    return render_template('lyrics/all.html',
                         lyrics=lyrics_data,
                         active_page='lyrics',
                         page_id='lyrics-page')

# Keep old route for backwards compatibility
@app.route('/all-lyrics')
def all_lyrics_redirect():
    return all_lyrics()

def suggest_projects(path, limit=3):
    """Projects whose id or title looks like the last segment of a bad URL."""
    slug = path.rstrip('/').rsplit('/', 1)[-1].lower()
    if not slug:
        return []
    projects = load_projects()
    candidates = {}
    for category in ('personal', 'academic'):
        for project in projects.get(category, []):
            pid = project.get('id')
            if not pid:
                continue
            title_slug = re.sub(r'[^a-z0-9]+', '-', project.get('title', '').lower()).strip('-')
            for key in (pid.lower(), title_slug):
                candidates[key] = project
    matches = difflib.get_close_matches(slug, list(candidates), n=limit * 2, cutoff=0.5)
    # Also catch partial slugs like /projects/clar.
    matches += [key for key in candidates if len(slug) >= 3 and slug in key]
    result, seen = [], set()
    for key in matches:
        project = candidates[key]
        if project['id'] in seen:
            continue
        seen.add(project['id'])
        result.append({'id': project['id'], 'title': project.get('title', project['id'])})
        if len(result) >= limit:
            break
    return result


@app.errorhandler(404)
def page_not_found(e):
    return render_template('404.html',
                         suggestions=suggest_projects(request.path),
                         page_id='error-page'), 404


SITEMAP_PAGES = ('index', 'about', 'personal_projects', 'academic_projects', 'timeline', 'lab')


@app.route('/sitemap.xml')
def sitemap():
    urls = [url_for(endpoint, _external=True) for endpoint in SITEMAP_PAGES]
    urls += [url_for('lab', sim_id=s['id'], _external=True) for s in lab_sims()]
    projects = load_projects()
    for category in ('personal', 'academic'):
        for project in projects.get(category, []):
            if project.get('id'):
                urls.append(url_for('project_detail', project_id=project['id'], _external=True))
    body = ['<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    body += [f'  <url><loc>{u}</loc></url>' for u in urls]
    body.append('</urlset>')
    return Response('\n'.join(body) + '\n', mimetype='application/xml')


@app.route('/favicon.ico')
def favicon():
    # Browsers and Google ask for /favicon.ico at the root no matter what the
    # page links to.
    return app.send_static_file('favicon.ico')


@app.route('/robots.txt')
def robots_txt():
    lines = [
        'User-agent: *',
        'Disallow: /api/',
        'Disallow: /visitors',
        '',
        f"Sitemap: {url_for('sitemap', _external=True)}",
    ]
    return Response('\n'.join(lines) + '\n', mimetype='text/plain')

# Rebuild any missing or out-of-date WebP copies without holding up startup.
# Until a copy is rebuilt the original image is served, so this is only a
# speed-up, never a correctness requirement. AUTO_WEBP=0 turns it off.
if os.getenv('AUTO_WEBP', '1') != '0':
    webp_assets.sync_in_background()

if __name__ == '__main__':
    port = int(os.getenv("PORT", 5000))
    app.run(debug=False, host='0.0.0.0', port=port)
