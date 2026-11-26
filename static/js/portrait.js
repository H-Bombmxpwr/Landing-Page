/* Interactive terminal portrait.
 *
 * Replaces the old static headshot. Renders into any [data-portrait] shell
 * (see templates/partials/portrait.html) and cycles three modes:
 *
 *   0 ascii   character-grid bust; pupils track the cursor, blinks, glitches
 *   1 sch     animated schematic "self-portrait"; hover a block for its datasheet
 *   2 id      booting `whoami --verbose` card with a live DC clock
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
  var M_SCH = 1;
  var M_ID = 2;

  var MODES = [
    { file: 'img/portrait.ascii', status: '> hover to look around, click to grin' },
    { file: 'hunter.sch', status: '> hover a block for its datasheet' },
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

  /* ---------- mode 2: schematic ------------------------------------------ */

  var SCHEMATIC = [
    '',
    '  VCC o---+----------+----------+----------+',
    '          |          |          |          |',
    '       +--+--+    +--+--+    +--+--+    +--+--+',
    '       |UIUC |    | JHU |    | DJ  |    |CHESS|',
    '       | EE  |    | ECE |    |128  |    |2000 |',
    '       +--+--+    +--+--+    +--+--+    +--+--+',
    '          |          |          |          |',
    '  BUS ----+----------+----------+----------+---+',
    '                                               |',
    '       +-------------+       +------------+    |',
    '  IN >-|     CPU     |------>|   BUILD    |->--+',
    '       |   3.6 GHz   |       |   v1.4.2   |',
    '       +------+------+       +-----+------+',
    '              |                    |',
    '            ==+==                +-+-+',
    '            100uF                |ICE|',
    '              |                  +-+-+',
    '             GND                   |',
    '                                  GND',
    '',
    '      hunter.sch    rev K    do not scale'
  ];

  /* [col, row, width, height, datasheet line] */
  var SCH_PARTS = [
    [7, 3, 7, 4, 'U1 UIUC · bs electrical engineering, urbana-champaign'],
    [18, 3, 7, 4, 'U2 JHU · ms electrical & computer engineering'],
    [29, 3, 7, 4, 'OSC1 DJ · free-running, 128 bpm nominal'],
    [40, 3, 7, 4, 'ALU1 CHESS · lichess @h-bombmxpwr, mixed results'],
    [7, 10, 15, 4, 'U4 CPU · 3.6 GHz, no heatsink'],
    [29, 10, 14, 4, 'U3 BUILD · ships projects, experiments, useless junk'],
    [12, 15, 5, 4, 'C1 100uF · decoupling, smooths out the bad days'],
    [33, 15, 5, 4, 'L1 ICE · hockey, softball hot corner, disc golf']
  ];

  /* Polylines the current pulses run along, in grid coordinates. */
  var SCH_TRACKS = [
    [[6, 1], [43, 1]],
    [[6, 8], [47, 8]],
    [[6, 11], [43, 11], [47, 11], [47, 8]],
    [[10, 6], [10, 8]],
    [[21, 6], [21, 8]],
    [[32, 6], [32, 8]],
    [[43, 6], [43, 8]],
    /* these two stop at the part they feed, so no pulse ever lands on the
     * 100uF / ICE / GND labels below them */
    [[14, 13], [14, 15]],
    [[35, 13], [35, 15]]
  ];

  function renderSchematic(t) {
    var dim = makeGrid();
    var lit = makeGrid();
    for (var yi = 0; yi < ROWS; yi++) {
      var line = SCHEMATIC[yi] || '';
      for (var xi = 0; xi < line.length && xi < COLS; xi++) {
        var ch = line.charAt(xi);
        if (ch === ' ') continue;
        /* labels read bright, wiring reads dim */
        if (/[A-Za-z0-9~]/.test(ch)) lit[yi][xi] = ch;
        else dim[yi][xi] = ch;
      }
    }
    SCH_TRACKS.forEach(function (track, ti) {
      for (var p = 0; p < 2; p++) {
        var u = (t * 0.00022 + ti * 0.13 + p / 2) % 1;
        var pt = alongPath(track, u);
        put(lit, pt[0], pt[1], '*');
      }
    });
    return { dim: join(dim), lit: join(lit) };
  }

  function alongPath(points, u) {
    var lengths = [];
    var total = 0;
    var i;
    for (i = 1; i < points.length; i++) {
      var seg = Math.abs(points[i][0] - points[i - 1][0]) +
                Math.abs(points[i][1] - points[i - 1][1]);
      lengths.push(seg);
      total += seg;
    }
    if (!total) return points[0];
    var target = u * total;
    for (i = 0; i < lengths.length; i++) {
      if (target <= lengths[i] || i === lengths.length - 1) {
        var f = lengths[i] ? target / lengths[i] : 0;
        return [
          points[i][0] + (points[i + 1][0] - points[i][0]) * f,
          points[i][1] + (points[i + 1][1] - points[i][1]) * f
        ];
      }
      target -= lengths[i];
    }
    return points[0];
  }

  /* ---------- mode 3: id card -------------------------------------------- */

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
    this.hotspots = root.querySelector('[data-portrait-hotspots]');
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

    this.layoutHotspots();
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

  Portrait.prototype.buildHotspots = function () {
    if (this.hotspots.childNodes.length) return;
    var self = this;
    SCH_PARTS.forEach(function (part) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'portrait-hotspot';
      btn.setAttribute('aria-label', part[4]);
      function show() { self.setStatus('> ' + part[4]); }
      function clear() { self.setStatus(MODES[self.mode].status); }
      btn.addEventListener('pointerenter', show);
      btn.addEventListener('focus', show);
      btn.addEventListener('pointerleave', clear);
      btn.addEventListener('blur', clear);
      self.hotspots.appendChild(btn);
    });
    this.layoutHotspots();
  };

  Portrait.prototype.layoutHotspots = function () {
    var kids = this.hotspots ? this.hotspots.children : null;
    if (!kids || !kids.length) return;
    for (var i = 0; i < kids.length; i++) {
      var part = SCH_PARTS[i];
      kids[i].style.left = (part[0] / COLS * 100) + '%';
      kids[i].style.top = (part[1] / ROWS * 100) + '%';
      kids[i].style.width = (part[2] / COLS * 100) + '%';
      kids[i].style.height = (part[3] / ROWS * 100) + '%';
    }
  };

  Portrait.prototype.setStatus = function (text) {
    if (this.statusEl && this.statusEl.textContent !== text) {
      this.statusEl.textContent = text;
    }
  };

  function ariaFor(mode) {
    if (mode === M_ASCII) return 'ASCII art portrait of Hunter wearing headphones';
    if (mode === M_SCH) return 'Schematic self-portrait wiring together education, DJing, chess and sports';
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

    this.hotspots.hidden = this.mode !== M_SCH;

    if (this.mode === M_SCH) this.buildHotspots();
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
    } else if (this.mode === M_SCH) {
      out = renderSchematic(reduceMotion ? 3000 : t);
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
