"""WebP copies of the site's PNG/JPG images, kept honest by content hash.

Every source image (foo.png) may have a smaller sibling (foo.webp) that the
site serves instead. A WebP only counts as current when the manifest records
that it was built from the source's present contents; file modification times
are not trusted, because git checkouts and copied files scramble them (that is
how an old clarence.webp kept shadowing a new clarence.png).

  sync(root)            rebuild every missing or stale WebP, drop orphans
  is_fresh(source)      may the site serve source's WebP right now?

scripts/convert_images_to_webp.py is the command-line front end; app.py calls
is_fresh() when picking an image and runs sync() in the background at startup.
"""
from __future__ import annotations

import hashlib
import json
import os
import tempfile
import threading
from pathlib import Path

SOURCE_EXTENSIONS = {'.jpg', '.jpeg', '.png'}
DEFAULT_ROOT = Path('static') / 'images'
MANIFEST_NAME = 'webp-manifest.json'
DEFAULT_QUALITY = 82
DEFAULT_MAX_DIMENSION = 2200

_lock = threading.Lock()
_manifest_cache: dict[str, tuple[float, dict]] = {}
_hash_cache: dict[str, tuple[int, int, str]] = {}


def manifest_path(root: Path = DEFAULT_ROOT) -> Path:
    return Path(root) / MANIFEST_NAME


def _key(source: Path, root: Path) -> str:
    return Path(source).relative_to(root).as_posix()


def file_hash(path: Path) -> str:
    """sha1 of a file, cached until its size or mtime changes."""
    st = os.stat(path)
    cache_key = str(path)
    cached = _hash_cache.get(cache_key)
    if cached and cached[0] == st.st_size and cached[1] == st.st_mtime_ns:
        return cached[2]
    digest = hashlib.sha1()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 16), b''):
            digest.update(chunk)
    value = digest.hexdigest()
    _hash_cache[cache_key] = (st.st_size, st.st_mtime_ns, value)
    return value


def load_manifest(root: Path = DEFAULT_ROOT) -> dict:
    path = manifest_path(root)
    try:
        mtime = path.stat().st_mtime
    except FileNotFoundError:
        return {}
    cached = _manifest_cache.get(str(path))
    if cached and cached[0] == mtime:
        return cached[1]
    try:
        data = json.loads(path.read_text(encoding='utf-8'))
    except (OSError, ValueError):
        data = {}
    _manifest_cache[str(path)] = (mtime, data)
    return data


def save_manifest(data: dict, root: Path = DEFAULT_ROOT) -> None:
    path = manifest_path(root)
    text = json.dumps(dict(sorted(data.items())), indent=2) + '\n'
    tmp = path.with_suffix('.tmp')
    tmp.write_text(text, encoding='utf-8')
    tmp.replace(path)


def is_fresh(source: Path, root: Path = DEFAULT_ROOT) -> bool:
    """True when source's WebP exists and was built from source as it is now."""
    source = Path(source)
    webp = source.with_suffix('.webp')
    if not webp.exists() or not source.exists():
        return False
    try:
        key = _key(source, Path(root))
    except ValueError:
        return False
    recorded = load_manifest(root).get(key)
    return bool(recorded) and recorded == file_hash(source)


def iter_sources(root: Path):
    for path in Path(root).rglob('*'):
        if path.is_file() and path.suffix.lower() in SOURCE_EXTENSIONS:
            yield path


def _encode(source: Path, quality: int, max_dimension: int) -> Path:
    from PIL import Image, ImageOps

    fd, temp_name = tempfile.mkstemp(suffix='.webp', dir=str(source.parent))
    os.close(fd)
    temp_path = Path(temp_name)
    with Image.open(source) as img:
        img = ImageOps.exif_transpose(img)
        if max(img.size) > max_dimension:
            img.thumbnail((max_dimension, max_dimension), Image.Resampling.LANCZOS)
        if img.mode not in ('RGB', 'RGBA'):
            img = img.convert('RGBA' if 'A' in img.getbands() else 'RGB')
        img.save(temp_path, format='WEBP', quality=quality, method=6)
    return temp_path


def sync(root: Path = DEFAULT_ROOT, quality: int = DEFAULT_QUALITY,
         max_dimension: int = DEFAULT_MAX_DIMENSION, force: bool = False,
         keep_larger: bool = False, log=print) -> dict:
    """Bring every WebP under root in line with its source. Returns counts."""
    root = Path(root)
    stats = {'converted': 0, 'current': 0, 'skipped_larger': 0, 'removed': 0, 'saved_bytes': 0}
    with _lock:
        manifest = dict(load_manifest(root))
        seen = set()
        for source in iter_sources(root):
            key = _key(source, root)
            seen.add(key)
            webp = source.with_suffix('.webp')
            digest = file_hash(source)

            if not force and manifest.get(key) == digest and webp.exists():
                stats['current'] += 1
                continue
            if not force and manifest.get(key) == f'larger:{digest}':
                stats['current'] += 1
                continue

            temp = _encode(source, quality, max_dimension)
            src_size, webp_size = source.stat().st_size, temp.stat().st_size
            if webp_size >= src_size and not keep_larger:
                temp.unlink(missing_ok=True)
                # A WebP from an older version of this image must not survive.
                if webp.exists():
                    webp.unlink()
                    stats['removed'] += 1
                manifest[key] = f'larger:{digest}'
                stats['skipped_larger'] += 1
                continue

            temp.replace(webp)
            manifest[key] = digest
            stats['converted'] += 1
            stats['saved_bytes'] += src_size - webp_size
            if log:
                log(f'{source} -> {webp} ({src_size} -> {webp_size} bytes)')

        for key in [k for k in manifest if k not in seen]:
            del manifest[key]
        save_manifest(manifest, root)
    return stats


def sync_in_background(root: Path = DEFAULT_ROOT) -> threading.Thread:
    """Run sync() off the request path; failures are logged, never raised."""
    def run():
        try:
            stats = sync(root, log=None)
            if stats['converted'] or stats['removed']:
                print(f"[webp] rebuilt {stats['converted']}, removed {stats['removed']}")
        except Exception as exc:  # a broken image must not take the site down
            print(f'[webp] background sync failed: {exc}')

    thread = threading.Thread(target=run, name='webp-sync', daemon=True)
    thread.start()
    return thread
