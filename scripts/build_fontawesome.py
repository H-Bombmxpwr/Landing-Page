"""Build a trimmed Font Awesome with only the icons this site uses.

Scans templates/, static/js/, static/data/*.json and app.py for "fa-<name>"
classes, then writes to static/vendor/fontawesome/:

  fa.css              base rules + one rule per icon used
  fa-solid-900.woff2  the solid font, cut down to those glyphs
  fa-brands-400.woff2 the brands font, likewise

That's a few KB in place of the ~250 KB full kit from the CDN. Re-run it after
using a new icon (an unknown icon just renders blank until you do):

    uv run --with fonttools --with brotli python scripts/build_fontawesome.py

Font Awesome Free 6.1.1 is downloaded once into a cache folder (default: the
system temp dir); pass --source to use an unpacked copy instead.
"""
from __future__ import annotations

import argparse
import re
import sys
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'static' / 'vendor' / 'fontawesome'
VERSION = '6.1.1'
CDN = f'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/{VERSION}'
FILES = ['css/all.css', 'webfonts/fa-solid-900.ttf', 'webfonts/fa-brands-400.ttf']
SCAN = [
    (ROOT / 'templates', '*.html'),
    (ROOT / 'static' / 'js', '*.js'),
    (ROOT / 'static' / 'data', '*.json'),
    (ROOT, 'app.py'),
]
# Utility classes, not icons.
NOT_ICONS = {'fa-solid', 'fa-brands', 'fa-regular', 'fa-spin', 'fa-pulse', 'fa-fw',
             'fa-lg', 'fa-xs', 'fa-sm', 'fa-2x', 'fa-3x'}

HEADER = f'''/*!
 * Font Awesome Free {VERSION} by @fontawesome - https://fontawesome.com
 * License - https://fontawesome.com/license/free (Icons: CC BY 4.0, Fonts: SIL OFL 1.1, Code: MIT License)
 * Copyright 2022 Fonticons, Inc.
 *
 * Trimmed to the icons this site uses by scripts/build_fontawesome.py.
 * Generated file: edit the script, not this.
 */
'''

BASE = '''
@font-face {
  font-family: "Font Awesome 6 Free";
  font-style: normal;
  font-weight: 900;
  font-display: block;
  src: url("fa-solid-900.woff2") format("woff2");
}
@font-face {
  font-family: "Font Awesome 6 Brands";
  font-style: normal;
  font-weight: 400;
  font-display: block;
  src: url("fa-brands-400.woff2") format("woff2");
}
.fa, .fas, .fa-solid, .fab, .fa-brands {
  -moz-osx-font-smoothing: grayscale;
  -webkit-font-smoothing: antialiased;
  display: var(--fa-display, inline-block);
  font-style: normal;
  font-variant: normal;
  line-height: 1;
  text-rendering: auto;
}
.fa, .fas, .fa-solid { font-family: "Font Awesome 6 Free"; font-weight: 900; }
.fab, .fa-brands { font-family: "Font Awesome 6 Brands"; font-weight: 400; }
.fa-fw { text-align: center; width: 1.25em; }
.fa-spin { animation: fa-spin 2s infinite linear; }
@keyframes fa-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border-width: 0; }
'''


def fetch_source(cache: Path) -> Path:
    for rel in FILES:
        dest = cache / rel
        if dest.exists() and dest.stat().st_size:
            continue
        dest.parent.mkdir(parents=True, exist_ok=True)
        print(f'downloading {rel}')
        req = urllib.request.Request(f'{CDN}/{rel}', headers={'User-Agent': 'fontawesome-subset-build'})
        with urllib.request.urlopen(req, timeout=30) as resp:
            dest.write_bytes(resp.read())
    return cache


def used_icons() -> set[str]:
    names = set()
    for folder, pattern in SCAN:
        for path in folder.rglob(pattern) if folder != ROOT else folder.glob(pattern):
            if 'vendor' in path.parts:
                continue
            names.update(re.findall(r'\bfa-[a-z0-9]+(?:-[a-z0-9]+)*', path.read_text(encoding='utf-8', errors='ignore')))
    return names - NOT_ICONS


def icon_codepoints(css: str) -> dict[str, int]:
    """Map every icon class (aliases included) to its codepoint."""
    result = {}
    for selector, code in re.findall(r'([^{}]+)\{\s*content:\s*"\\([0-9a-f]+)";\s*\}', css):
        for name in re.findall(r'\.(fa-[a-z0-9-]+):{1,2}before', selector):
            result.setdefault(name, int(code, 16))
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description='Build a trimmed Font Awesome.')
    parser.add_argument('--source', type=Path, help='Unpacked Font Awesome folder (with css/ and webfonts/).')
    parser.add_argument('--cache', type=Path, default=Path(tempfile.gettempdir()) / f'fontawesome-{VERSION}')
    args = parser.parse_args()

    try:
        from fontTools import subset
        from fontTools.ttLib import TTFont
    except ImportError:
        print('Needs fonttools: uv run --with fonttools --with brotli python scripts/build_fontawesome.py')
        return 1

    src = args.source or fetch_source(args.cache)
    css = (src / 'css' / 'all.css').read_text(encoding='utf-8')
    codes = icon_codepoints(css)

    fonts = {
        'solid': src / 'webfonts' / 'fa-solid-900.ttf',
        'brands': src / 'webfonts' / 'fa-brands-400.ttf',
    }
    cmaps = {style: set(TTFont(path)['cmap'].getBestCmap()) for style, path in fonts.items()}

    wanted = sorted(used_icons())
    unknown = [n for n in wanted if n not in codes]
    picked = {'solid': {}, 'brands': {}}
    for name in wanted:
        if name not in codes:
            continue
        code = codes[name]
        # Brand icons only exist in the brands font; everything else is solid.
        style = 'brands' if code in cmaps['brands'] and code not in cmaps['solid'] else 'solid'
        picked[style][name] = code

    OUT.mkdir(parents=True, exist_ok=True)
    for style, path in fonts.items():
        unicodes = sorted(set(picked[style].values()))
        options = subset.Options()
        options.flavor = 'woff2'
        options.layout_features = ['*']
        options.desubroutinize = True
        font = TTFont(path)
        subsetter = subset.Subsetter(options)
        subsetter.populate(unicodes=unicodes)
        subsetter.subset(font)
        out = OUT / path.with_suffix('.woff2').name
        font.flavor = 'woff2'
        font.save(out)
        print(f'{out.relative_to(ROOT)}: {len(unicodes)} glyphs, {out.stat().st_size} bytes')

    rules = []
    for style in ('solid', 'brands'):
        for name, code in sorted(picked[style].items()):
            rules.append(f'.{name}::before {{ content: "\\{code:x}"; }}')
    (OUT / 'fa.css').write_text(HEADER + BASE + '\n' + '\n'.join(rules) + '\n', encoding='utf-8')
    print(f'{(OUT / "fa.css").relative_to(ROOT)}: {len(rules)} icons')

    if unknown:
        print('Not Font Awesome icons (ignored): ' + ', '.join(unknown))
    return 0


if __name__ == '__main__':
    sys.exit(main())
