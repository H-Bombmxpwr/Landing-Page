/* Interactive terminal portrait.
 *
 * Replaces the old static headshot. Renders into any [data-portrait] shell
 * (see templates/partials/portrait.html) and cycles two modes:
 *
 *   0 ascii   character-grid bust; pupils track the cursor, blinks, glitches
 *   1 id      booting `whoami --verbose` card with a live DC clock
 *
 * Text modes paint two stacked <pre> layers (dim structure / lit features) so
 * we get two-tone phosphor without a span per cell. Everything inherits the
 * active --accent, so the footer green/amber toggle carries through for free.
 *
 * Bails out cheaply when the shell is absent, when off-screen, or when the tab
 * is hidden, and stops animating under prefers-reduced-motion.
 */
(function () {
  var COLS = 52;
  var ROWS = 23;
  var CYCLE_MS = 58000;

  /* Named so reordering the modes stays a one-line change. */
  var M_ASCII = 0;
  var M_ID = 1;

  var MODES = [
    { file: 'img/portrait.ascii', status: '> hover to look around, click to grin' },
    { file: 'hunter@local — id', status: '> whoami --verbose' }
  ];

  var reduceMotion = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- grid helpers ----------------------------------------------- */

  function makeGrid() {
    var g = new Array(ROWS);
    for (var y = 0; y < ROWS; y++) {
      g[y] = new Array(COLS);
      for (var x = 0; x < COLS; x++) g[y][x] = ' ';
    }
    return g;
  }

  function put(grid, x, y, ch) {
    var xi = Math.round(x);
    var yi = Math.round(y);
    if (xi >= 0 && xi < COLS && yi >= 0 && yi < ROWS) grid[yi][xi] = ch;
  }

  function join(grid) {
    var out = [];
    for (var y = 0; y < ROWS; y++) out.push(grid[y].join(''));
    return out.join('\n');
  }

  function pad(s, n) {
    while (s.length < n) s += ' ';
    return s;
  }

  /* ---------- mode 0: ascii bust ----------------------------------------- */

  var CX = 25.5;
  var CY = 9.4;
  var RY = 6.4;
  /* The ellipses are centered on a cell center (x.5), so features have to be
   * placed off these integer columns/rows — rounding CX directly lands half a
   * cell to the right and drops the nose onto the mouth. */
  var CXI = 25;
  var CYI = 9;

  /* Returns { dim, lit } strings. `ar` is the cell height/width ratio, so the
   * head stays round whatever shape the container ends up being. */
  function renderFace(ar, gaze, blink, smile, glitch) {
    var rx = RY * ar;
    var dim = makeGrid();
    var lit = makeGrid();
    var xi, yi, x, y, dx, dy, d, t, half, sgn, i;

    for (yi = 0; yi < ROWS; yi++) {
      for (xi = 0; xi < COLS; xi++) {
        x = xi + 0.5;
        y = yi + 0.5;

        /* shoulders, with a collar notch */
        if (y > CY + RY + 1.4) {
          t = (y - (CY + RY + 1.4)) / 3.0;
          half = 6.0 + 14.0 * Math.min(1, t);
          if (Math.abs(x - CX) < half) {
            if (Math.abs(x - CX) > half - 1.8) lit[yi][xi] = '=';
            else if (Math.abs(x - CX) >= (y - (CY + RY + 1.0)) * 0.55) dim[yi][xi] = ':';
          }
        }

        /* neck */
        if (y > CY + RY - 1.5 && y <= CY + RY + 1.8 && Math.abs(x - CX) < 3.2) {
          dim[yi][xi] = '=';
          lit[yi][xi] = ' ';
        }

        /* head */
        dx = (x - CX) / rx;
        dy = (y - CY) / RY;
        d = dx * dx + dy * dy;
        if (d <= 1.0) {
          dim[yi][xi] = d > 0.68 ? '=' : '-';
          lit[yi][xi] = ' ';
        }
        /* hair, sweeping a little to one side */
        if (d <= 1.02 && y < CY - RY * 0.58 - 0.35 * dx) {
          dim[yi][xi] = ' ';
          lit[yi][xi] = '#';
        }
      }
    }

    /* brows */
    for (sgn = -1; sgn <= 1; sgn += 2) {
      for (i = -3; i <= 3; i++) {
        put(lit, CXI + sgn * 6 + i, CYI - 2 - (Math.abs(i) >= 3 ? 1 : 0), '#');
      }
    }

    /* eye sockets, then pupils aimed at the cursor */
    for (sgn = -1; sgn <= 1; sgn += 2) {
      var ex = CXI + sgn * 6;
      var ey = CYI;
      for (xi = ex - 3; xi <= ex + 3; xi++) {
        for (yi = ey - 2; yi <= ey + 2; yi++) {
          var ddx = (xi - ex) / 2.6;
          var ddy = (yi - ey) / 1.1;
          if (ddx * ddx + ddy * ddy <= 1.0) {
            put(dim, xi, yi, '.');
            put(lit, xi, yi, ' ');
          }
        }
      }
      if (blink < 0.5) {
        put(lit, ex + Math.round(gaze.x * 1.7), ey + Math.round(gaze.y * 0.8), '@');
      } else {
        for (i = -2; i <= 2; i++) put(lit, ex + i, ey, '=');
      }
    }

    /* nose */
    put(dim, CXI, CYI + 1, '+');
    put(dim, CXI - 1, CYI + 2, '=');
    put(dim, CXI, CYI + 2, ':');
    put(dim, CXI + 1, CYI + 2, '=');

    /* mouth — the corners lift as `smile` goes up */
    var mw = 2 + Math.round(smile);
    for (i = -mw; i <= mw; i++) {
      put(lit, CXI + i, CYI + 4 - (Math.abs(i) >= mw && smile > 0.4 ? 1 : 0), '@');
    }

    /* headphone band: column scan, filling the vertical gap between columns */
    var span = rx + 1.7;
    var prev = null;
    for (xi = Math.round(CX - span); xi <= CX + span; xi++) {
      t = (xi + 0.5 - CX) / span;
      if (Math.abs(t) > 1.0) continue;
      var by = Math.round(CY - (RY + 1.6) * Math.sqrt(Math.max(0, 1 - t * t)));
      if (prev !== null) {
        for (var yy = Math.min(prev, by); yy <= Math.max(prev, by); yy++) put(lit, xi, yy, '%');
      }
      put(lit, xi, by, '%');
      prev = by;
    }
    /* ear cups */
    for (sgn = -1; sgn <= 1; sgn += 2) {
      var cup = CX + sgn * (rx + 1.4);
      for (yi = Math.floor(CY - 2.0); yi <= CY + 2.5; yi++) {
        for (xi = Math.floor(cup - 1); xi <= cup + 1; xi++) put(lit, xi, yi, '%');
      }
    }

    if (glitch > 0) {
      glitchGrid(dim, glitch);
      glitchGrid(lit, glitch);
    }
    return { dim: join(dim), lit: join(lit) };
  }

  /* Tear a few rows sideways and speckle them — a CRT degauss twitch. */
  function glitchGrid(grid, amount) {
    var tears = Math.ceil(amount * 5);
    for (var n = 0; n < tears; n++) {
      var row = grid[(Math.random() * ROWS) | 0];
      var shift = ((Math.random() * 7) | 0) - 3;
      if (shift) {
        var copy = row.slice();
        for (var i = 0; i < COLS; i++) {
          var src = i - shift;
          row[i] = (src >= 0 && src < COLS) ? copy[src] : ' ';
        }
      }
      if (Math.random() < 0.5) row[(Math.random() * COLS) | 0] = '░';
    }
  }

  /* ---------- mode 1: id card -------------------------------------------- */

  var ID_BUST = [
    '   ########   ',
    ' ##--------## ',
    ' #-  @   @  -#',
    ' #-    +    -#',
    ' #--  ===  --#',
    '  ##-------## ',
    '    =======   ',
    '  ::=======:: ',
    ':::::::::::::.'
  ];

  function dcClock() {
    try {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/New_York',
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      }).format(new Date());
    } catch (e) {
      return new Date().toTimeString().slice(0, 8);
    }
  }

  function idFields(started) {
    var visits = document.getElementById('visit-count-text');
    var loc = (window.SITE_LOCATION && window.SITE_LOCATION.city) || 'Washington, D.C.';
    return [
      ['user', 'hunter'],
      ['role', 'ee + cs'],
      ['edu', 'uiuc bs / jhu ms'],
      ['loc', loc.toLowerCase()],
      ['coord', '38.879663, -77.039341'],
      ['local', dcClock()],
      ['theme', document.documentElement.getAttribute('data-theme') || 'amber'],
      ['session', Math.floor((Date.now() - started) / 1000) + 's'],
      ['visits', visits ? visits.textContent.trim() : '—']
    ];
  }

  var ID_RULE = '+--------------------------------------------+';

  function renderIdCard(elapsed, started) {
    var dim = makeGrid();
    var lit = makeGrid();
    var top = 6;
    var script = [
      ['lit', 2, 1, '$ whoami --verbose'],
      ['dim', 2, 2, '[ok] portrait.dev online'],
      ['dim', 2, 4, ID_RULE]
    ];

    ID_BUST.forEach(function (line, i) {
      script.push(['lit', 3, top + i, line]);
    });
    idFields(started).forEach(function (pair, i) {
      script.push(['dim', 21, top + i, pad(pair[0], 8)]);
      script.push(['lit', 29, top + i, pair[1]]);
    });
    script.push(['dim', 2, top + ID_BUST.length + 1, ID_RULE]);

    /* Type it on, a few characters per frame. */
    var budget = reduceMotion ? Infinity : Math.floor(elapsed / 6);
    script.forEach(function (item) {
      var grid = item[0] === 'lit' ? lit : dim;
      var text = item[3];
      var take = Math.max(0, Math.min(text.length, budget));
      budget -= text.length;
      for (var i = 0; i < take; i++) {
        if (text.charAt(i) !== ' ') put(grid, item[1] + i, item[2], text.charAt(i));
      }
    });

    if (budget >= 0) {
      var caret = top + ID_BUST.length + 3;
      put(lit, 2, caret, '$');
      if (Math.floor(elapsed / 500) % 2 === 0) put(lit, 4, caret, '_');
    }
    return { dim: join(dim), lit: join(lit) };
  }

  /* ---------- widget ------------------------------------------------------ */

  function now() {
    return (window.performance && performance.now) ? performance.now() : Date.now();
  }

  function Portrait(root) {
    this.root = root;
    this.stage = root.querySelector('[data-portrait-stage]');
    this.dim = root.querySelector('[data-portrait-dim]');
    this.lit = root.querySelector('[data-portrait-lit]');
    this.fileLabel = root.querySelector('[data-portrait-file]');
    this.statusEl = root.querySelector('[data-portrait-status]');
    this.progress = root.querySelector('[data-portrait-progress]');
    this.tabs = Array.prototype.slice.call(root.querySelectorAll('[data-portrait-tab]'));

    this.mode = 0;
    this.modeStart = now();
    this.started = Date.now();
    this.lastFrame = now();
    this.lastPaint = 0;
    this.visible = true;
    this.onScreen = true;
    this.hover = false;
    this.pinned = false;
    this.gaze = { x: 0, y: 0 };
    this.target = { x: 0, y: 0 };
    this.blink = 0;
    this.nextBlink = now() + 2600;
    this.smile = 0;
    this.grin = false;
    this.glitch = 0;
    this.ar = 1.7;

    this.bind();
    this.measure();
    this.setMode(0, false);
  }

  Portrait.prototype.bind = function () {
    var self = this;

    this.tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        self.pinned = true;
        self.setMode(parseInt(tab.getAttribute('data-portrait-tab'), 10), true);
      });
    });

    this.root.addEventListener('pointerenter', function () { self.hover = true; });
    this.root.addEventListener('pointerleave', function () {
      self.hover = false;
      self.target.x = 0;
      self.target.y = 0;
      self.setStatus(MODES[self.mode].status);
    });

    this.stage.addEventListener('pointermove', function (e) {
      var r = self.stage.getBoundingClientRect();
      if (!r.width || !r.height) return;
      var nx = (e.clientX - r.left) / r.width;
      var ny = (e.clientY - r.top) / r.height;
      self.target.x = Math.max(-1, Math.min(1, (nx - 0.5) * 2.2));
      self.target.y = Math.max(-1, Math.min(1, (ny - 0.42) * 2.2));
    });

    this.stage.addEventListener('pointerdown', function () {
      if (self.mode === M_ASCII) {
        self.grin = !self.grin;
        self.glitch = 1;
      }
    });

    window.addEventListener('resize', function () { self.measure(); });

    document.addEventListener('visibilitychange', function () {
      self.visible = !document.hidden;
      self.lastFrame = now();
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          self.onScreen = entry.isIntersecting;
          self.lastFrame = now();
        });
      }, { threshold: 0.05 }).observe(this.root);
    }
  };

  /* Size both <pre> layers so the 52x23 grid fills the stage exactly, and
   * record the resulting cell aspect so the face can stay round. */
  Portrait.prototype.measure = function () {
    var w = this.stage.clientWidth;
    var h = this.stage.clientHeight;
    if (!w || !h) return;

    var cellW = w / COLS;
    var cellH = h / ROWS;
    this.ar = cellH / cellW;

    var size = cellW / advanceRatio();
    [this.dim, this.lit].forEach(function (el) {
      el.style.fontSize = size.toFixed(3) + 'px';
      el.style.lineHeight = cellH.toFixed(3) + 'px';
    });
  };

  /* How wide one character is, in ems, for whichever mono font actually loaded. */
  var cachedAdvance = null;
  function advanceRatio() {
    if (cachedAdvance) return cachedAdvance;
    try {
      var c = document.createElement('canvas').getContext('2d');
      c.font = "100px 'IBM Plex Mono', 'Consolas', monospace";
      var sample = '0000000000';
      var w = c.measureText(sample).width / sample.length / 100;
      cachedAdvance = (w > 0.3 && w < 1) ? w : 0.6;
    } catch (e) {
      cachedAdvance = 0.6;
    }
    return cachedAdvance;
  }

  Portrait.prototype.setStatus = function (text) {
    if (this.statusEl && this.statusEl.textContent !== text) {
      this.statusEl.textContent = text;
    }
  };

  function ariaFor(mode) {
    if (mode === M_ASCII) return 'ASCII art portrait of Hunter wearing headphones';
    return 'Terminal ID card for Hunter Baisden';
  }

  Portrait.prototype.setMode = function (index, manual) {
    this.mode = ((index % MODES.length) + MODES.length) % MODES.length;
    this.modeStart = now();

    var self = this;
    this.fileLabel.textContent = MODES[this.mode].file;
    this.setStatus(MODES[this.mode].status);
    this.tabs.forEach(function (tab, i) {
      tab.setAttribute('aria-selected', i === self.mode ? 'true' : 'false');
    });

    if (this.mode === M_ASCII && !reduceMotion) this.glitch = manual ? 1 : 0.6;

    var label = ariaFor(this.mode);
    this.lit.setAttribute('aria-label', label);
  };

  Portrait.prototype.frame = function (t) {
    var dt = Math.min(120, t - this.lastFrame);
    this.lastFrame = t;
    if (!this.visible || !this.onScreen) return;

    var elapsed = t - this.modeStart;

    /* auto-cycle, unless the visitor is interacting or has pinned a mode */
    if (!reduceMotion && !this.hover && !this.pinned && elapsed > CYCLE_MS) {
      this.setMode(this.mode + 1, false);
      elapsed = 0;
    }
    if (this.progress) {
      var pct = (this.pinned || this.hover || reduceMotion) ? 0 : Math.min(1, elapsed / CYCLE_MS);
      this.progress.style.transform = 'scaleX(' + pct.toFixed(3) + ')';
    }

    /* text modes repaint at ~25fps; 60 buys nothing at this grid size */
    if (t - this.lastPaint < 40) return;
    this.lastPaint = t;

    var out;
    if (this.mode === M_ASCII) {
      this.gaze.x += (this.target.x - this.gaze.x) * 0.18;
      this.gaze.y += (this.target.y - this.gaze.y) * 0.18;
      if (t > this.nextBlink) {
        this.blink = 1;
        if (t > this.nextBlink + 140) {
          this.blink = 0;
          this.nextBlink = t + 2200 + Math.random() * 3600;
        }
      }
      var wantSmile = (this.grin || this.hover) ? 1 : 0;
      this.smile += (wantSmile - this.smile) * 0.15;
      this.glitch = Math.max(0, this.glitch - dt / 320);
      out = renderFace(this.ar, this.gaze, this.blink, this.smile,
                       reduceMotion ? 0 : this.glitch);
    } else {
      out = renderIdCard(elapsed, this.started);
    }

    this.dim.textContent = out.dim;
    this.lit.textContent = out.lit;
  };

  function init() {
    var roots = document.querySelectorAll('[data-portrait]');
    if (!roots.length) return;
    var widgets = Array.prototype.map.call(roots, function (r) { return new Portrait(r); });

    /* The webfont changes the advance width; re-measure once it lands. */
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        cachedAdvance = null;
        widgets.forEach(function (w) { w.measure(); });
      });
    }

    function loop(t) {
      for (var i = 0; i < widgets.length; i++) widgets[i].frame(t);
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
