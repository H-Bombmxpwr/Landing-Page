"""Render a paper's PDF pages to WebP for the project page's reader.

The site shows papers as page images, so there is no PDF download button
(and it reads the same on phones, which often won't embed a PDF). The PDF
itself stays in papers/, outside static/, so it isn't served. Run:

    uv run --with pymupdf --with pillow python scripts/render_paper.py \
        papers/baisden-cryptology-final-paper.pdf space-cryptography

It writes static/images/projects/academic/<id>/pages/page-01.webp, ... and
replaces any pages already there.
"""
from __future__ import annotations

import argparse
import io
from pathlib import Path

import pymupdf
from PIL import Image

WIDTH = 1100     # px; the reader is at most ~820 css px wide, so this stays sharp at 1.3x
QUALITY = 80


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('pdf')
    ap.add_argument('project_id')
    ap.add_argument('--category', default='academic')
    args = ap.parse_args()

    out = Path('static/images/projects') / args.category / args.project_id / 'pages'
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob('page-*.webp'):
        old.unlink()

    doc = pymupdf.open(args.pdf)
    total = 0
    for i, page in enumerate(doc, start=1):
        zoom = WIDTH / page.rect.width
        pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
        img = Image.open(io.BytesIO(pix.tobytes('png')))
        path = out / f'page-{i:02d}.webp'
        img.save(path, 'WEBP', quality=QUALITY, method=6)
        total += path.stat().st_size
    print(f'{doc.page_count} pages -> {out} ({total // 1024} KB)')


if __name__ == '__main__':
    main()
