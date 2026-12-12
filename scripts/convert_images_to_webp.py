"""Build WebP copies of the PNG/JPG images under static/images.

The site serves foo.webp in place of foo.png only while
static/images/webp-manifest.json says the WebP was built from foo.png's
current contents, so a changed image can never be shadowed by an old WebP.
The app also runs this sync in the background when it starts; run it by hand
to commit the results:

    uv run python scripts/convert_images_to_webp.py
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import webp_assets  # noqa: E402


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--root', default=str(webp_assets.DEFAULT_ROOT),
                        help='Root folder to scan. Default: static/images')
    parser.add_argument('--quality', type=int, default=webp_assets.DEFAULT_QUALITY,
                        help='WebP quality from 0-100. Default: 82')
    parser.add_argument('--max-dimension', type=int, default=webp_assets.DEFAULT_MAX_DIMENSION,
                        help='Downscale images larger than this on the longest edge. Default: 2200')
    parser.add_argument('--force', action='store_true',
                        help='Rebuild every WebP, even ones that are current.')
    parser.add_argument('--keep-larger', action='store_true',
                        help='Keep a WebP even when it is larger than its source.')
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    root = Path(args.root)
    if not root.exists():
        print(f'Root folder not found: {root}')
        return 1
    stats = webp_assets.sync(root, quality=args.quality, max_dimension=args.max_dimension,
                             force=args.force, keep_larger=args.keep_larger)
    print(f"Converted: {stats['converted']} | Current: {stats['current']} | "
          f"Kept original (WebP larger): {stats['skipped_larger']} | "
          f"Stale WebPs removed: {stats['removed']} | Net bytes saved: {stats['saved_bytes']}")
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
