"""Check the project images against projects.json.

Reports, worst first:
  ERROR  a project's iconImage doesn't exist (the card would show a broken image)
  WARN   an image the site actually serves is heavier than --max-kb
  WARN   a served image is larger than --max-px on its longest side
  WARN   a PNG/JPG has no current WebP copy (run convert_images_to_webp.py)
  INFO   an image folder that no project in projects.json uses

Exits 1 if there are any errors, so it can run in CI or a pre-commit hook:

    uv run python scripts/check_images.py
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import webp_assets  # noqa: E402

STATIC = ROOT / 'static'
IMAGES = STATIC / 'images'
PROJECTS_JSON = STATIC / 'data' / 'projects.json'
RASTER = {'.png', '.jpg', '.jpeg', '.webp', '.gif'}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description='Check project images against projects.json.')
    parser.add_argument('--max-kb', type=int, default=400,
                        help='Warn when a served image is bigger than this many KB. Default: 400')
    parser.add_argument('--max-px', type=int, default=2200,
                        help='Warn when an image is wider or taller than this. Default: 2200')
    return parser.parse_args()


def served_file(path: Path) -> Path:
    """The file the site sends for path: its WebP if current, else itself."""
    if path.suffix.lower() in webp_assets.SOURCE_EXTENSIONS and webp_assets.is_fresh(path, IMAGES):
        return path.with_suffix('.webp')
    return path


def main() -> int:
    args = parse_args()
    from PIL import Image

    projects = json.loads(PROJECTS_JSON.read_text(encoding='utf-8'))
    errors, warnings, infos = [], [], []
    used_folders = set()

    for category in ('personal', 'academic'):
        for project in projects.get(category, []):
            pid = project.get('id', '?')
            folder = IMAGES / 'projects' / category / pid
            used_folders.add(folder)
            icon = project.get('iconImage', '')
            if not icon:
                errors.append(f'{category}/{pid}: no iconImage set')
                continue
            candidates = [folder / icon, IMAGES / icon]
            if not any(c.exists() for c in candidates):
                errors.append(f'{category}/{pid}: iconImage "{icon}" not found in {folder.relative_to(ROOT)}')

    project_root = IMAGES / 'projects'
    for category_dir in sorted(p for p in project_root.iterdir() if p.is_dir()):
        for folder in sorted(p for p in category_dir.iterdir() if p.is_dir()):
            if folder not in used_folders:
                infos.append(f'{folder.relative_to(ROOT)}: no project in projects.json uses this folder')

    max_bytes = args.max_kb * 1024
    manifest = webp_assets.load_manifest(IMAGES)
    for path in sorted(IMAGES.rglob('*')):
        if not path.is_file() or path.suffix.lower() not in RASTER:
            continue
        is_webp = path.suffix.lower() == '.webp'
        # A WebP with a PNG/JPG beside it is checked as that image's copy.
        if is_webp and any(path.with_suffix(ext).exists() for ext in webp_assets.SOURCE_EXTENSIONS):
            continue
        rel = path.relative_to(ROOT)
        sent = path if is_webp else served_file(path)
        sent_rel = sent.relative_to(ROOT)

        if (path.suffix.lower() in webp_assets.SOURCE_EXTENSIONS and sent == path
                and not str(manifest.get(path.relative_to(IMAGES).as_posix(), '')).startswith('larger:')):
            warnings.append(f'{rel}: no current WebP copy (run scripts/convert_images_to_webp.py)')

        size = sent.stat().st_size
        if size > max_bytes:
            warnings.append(f'{sent_rel}: {size // 1024} KB served (limit {args.max_kb} KB)')
        try:
            with Image.open(sent) as img:
                w, h = img.size
        except Exception as exc:
            errors.append(f'{sent_rel}: could not open ({exc})')
            continue
        if max(w, h) > args.max_px:
            warnings.append(f'{sent_rel}: {w}x{h}px served (limit {args.max_px}px)')

    for label, rows in (('ERROR', errors), ('WARN ', warnings), ('INFO ', infos)):
        for row in rows:
            print(f'{label} {row}')
    print(f'\n{len(errors)} error(s), {len(warnings)} warning(s), {len(infos)} note(s)')
    return 1 if errors else 0


if __name__ == '__main__':
    raise SystemExit(main())
