/* Circuit-board background.
 *
 * Faint PCB traces (buses, 45° bends, solder pads, vias and a few chip
 * footprints) in the current phosphor color, drawn to the fixed
 * <canvas class="circuit-bg"> behind the page.
 *
 *   - Layout is seeded from the URL path, so each page has its own board and
 *     it's the same board every visit.
 *   - Small "signal" pulses run along random traces and flash the pad they
 *     reach.
 *   - Traces near the cursor (or a finger on touch screens) light up, and the
 *     lit patch follows it around.
 *   - Traces fade to about half strength behind the central content column.
 *   - prefers-reduced-motion: no pulses; the cursor glow still works.
 */
(function () {
  'use strict';

  var canvas = document.querySelector('canvas.circuit-bg');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');

  var reduce = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var CELL = 22;            // grid pitch in CSS px
  var CONTENT_HALF = 590;   // half of .container max-width (1180px)
  var BASE_ALPHA = 0.13;    // trace strength ("noticeable")
  var PAD_ALPHA = 0.2;
  var GLOW_RADIUS = 150;

  // --- seeded random ---------------------------------------------------------
  function hashString(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 8 directions, clockwise from east. Even indices are orthogonal.
  var DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

  // --- layout ----------------------------------------------------------------
  // Returns { traces: [{ pts: [[x,y],...], len, cum: [...] }], pads, vias, chips }
  // in CSS px.
  function generate(width, height, seed) {
    var rand = mulberry32(seed);
    var cols = Math.ceil(width / CELL) + 2;
    var rows = Math.ceil(height / CELL) + 2;
    var occ = new Int32Array(cols * rows);   // 0 free, >0 trace id, -1 chip
    var nextId = 1;
    var traces = [], pads = [], vias = [], chips = [];

    function inside(x, y) { return x >= 0 && y >= 0 && x < cols && y < rows; }
    function at(x, y) { return occ[y * cols + x]; }

    // A node is usable by trace `id` if it is free and none of its
    // neighbors belong to a different trace (one cell of clearance).
    function usable(x, y, id) {
      if (!inside(x, y) || at(x, y) !== 0) return false;
      for (var dy = -1; dy <= 1; dy++) {
        for (var dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          var nx = x + dx, ny = y + dy;
          if (!inside(nx, ny)) continue;
          var o = at(nx, ny);
          if (o > 0 && o !== id) return false;
        }
      }
      return true;
    }

    // Walk a trace from (x,y) following `steps` (a list of direction
    // indices). Stops early when blocked. Returns the trace or null.
    function lay(x, y, steps, minLen, fromChip) {
      var id = nextId++;
      if (!fromChip && !usable(x, y, id)) return null;
      if (fromChip && (!inside(x, y) || at(x, y) !== 0)) return null;
      var nodes = [[x, y]];
      occ[y * cols + x] = id;
      for (var i = 0; i < steps.length; i++) {
        var d = DIRS[steps[i]];
        var nx = x + d[0], ny = y + d[1];
        if (!usable(nx, ny, id)) break;
        // Don't let a diagonal squeeze between two cells of another trace.
        if (d[0] && d[1]) {
          var a = at(x + d[0], y), b = at(x, y + d[1]);
          if ((a > 0 && a !== id) || (b > 0 && b !== id)) break;
        }
        x = nx; y = ny;
        occ[y * cols + x] = id;
        nodes.push([x, y]);
      }
      if (nodes.length < minLen) {
        nodes.forEach(function (n) { occ[n[1] * cols + n[0]] = 0; });
        return null;
      }
      // Collapse straight runs into a polyline.
      var pts = [nodes[0]];
      for (var j = 1; j < nodes.length - 1; j++) {
        var p = nodes[j - 1], c = nodes[j], n = nodes[j + 1];
        if ((c[0] - p[0]) !== (n[0] - c[0]) || (c[1] - p[1]) !== (n[1] - c[1])) pts.push(c);
      }
      pts.push(nodes[nodes.length - 1]);
      pts = pts.map(function (q) { return [q[0] * CELL - CELL / 2, q[1] * CELL - CELL / 2]; });
      var cum = [0];
      for (var k = 1; k < pts.length; k++) {
        cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
      }
      var trace = { pts: pts, cum: cum, len: cum[cum.length - 1] };
      traces.push(trace);
      return trace;
    }

    // A wandering direction sequence: mostly straight, occasional 45° bends,
    // always settling back to orthogonal so it reads as PCB routing.
    function route(dir, length) {
      var steps = [];
      var straight = 0;
      for (var i = 0; i < length; i++) {
        if (straight > 2 && rand() < 0.18) {
          dir = (dir + (rand() < 0.5 ? 1 : 7)) % 8;
          straight = 0;
        } else if (dir % 2 === 1 && straight > 1 && rand() < 0.45) {
          // leave a diagonal after a short run
          dir = (dir + (rand() < 0.5 ? 1 : 7)) % 8;
          straight = 0;
        }
        steps.push(dir);
        straight++;
      }
      return steps;
    }

    function finish(trace, startVia) {
      if (!trace) return;
      pads.push(trace.pts[trace.pts.length - 1]);
      if (startVia) vias.push(trace.pts[0]);
      else pads.push(trace.pts[0]);
    }

    // Chip footprints with pin traces fanning out of both long sides.
    var chipCount = Math.max(1, Math.round((width * height) / 650000));
    for (var c = 0; c < chipCount; c++) {
      var w = 4 + Math.floor(rand() * 4), h = 5 + 2 * Math.floor(rand() * 3);
      var cx = 3 + Math.floor(rand() * Math.max(1, cols - w - 6));
      var cy = 3 + Math.floor(rand() * Math.max(1, rows - h - 6));
      var clear = true;
      for (var yy = cy - 2; yy < cy + h + 2 && clear; yy++) {
        for (var xx = cx - 2; xx < cx + w + 2; xx++) {
          if (!inside(xx, yy) || at(xx, yy) !== 0) { clear = false; break; }
        }
      }
      if (!clear) continue;
      for (yy = cy; yy < cy + h; yy++) for (xx = cx; xx < cx + w; xx++) occ[yy * cols + xx] = -1;
      chips.push({ x: cx * CELL - CELL / 2, y: cy * CELL - CELL / 2, w: (w - 1) * CELL, h: (h - 1) * CELL });
      for (yy = cy; yy < cy + h; yy += 2) {
        finish(lay(cx - 1, yy, route(4, 4 + Math.floor(rand() * 14)), 2, true), false);
        finish(lay(cx + w, yy, route(0, 4 + Math.floor(rand() * 14)), 2, true), false);
      }
    }

    // Buses: 1-4 parallel traces sharing one route.
    var attempts = Math.round((cols * rows) / 9);
    for (var t = 0; t < attempts; t++) {
      var sx = Math.floor(rand() * cols), sy = Math.floor(rand() * rows);
      if (at(sx, sy) !== 0) continue;
      var dir0 = Math.floor(rand() * 4) * 2;          // start orthogonal
      var steps = route(dir0, 5 + Math.floor(rand() * 26));
      var width_ = rand() < 0.35 ? 2 + Math.floor(rand() * 3) : 1;
      var perp = DIRS[(dir0 + 2) % 8];
      var via = rand() < 0.4;
      for (var b = 0; b < width_; b++) {
        var trace = lay(sx + perp[0] * 2 * b, sy + perp[1] * 2 * b, steps, 4, false);
        if (!trace && b === 0) break;
        finish(trace, via);
      }
    }

    return { traces: traces, pads: pads, vias: vias, chips: chips };
  }

  // --- drawing ---------------------------------------------------------------
  var dpr = 1, W = 0, H = 0, layoutW = 0, layoutH = 0;
  var board = null;
  var baseLayer = document.createElement('canvas');
  var brightLayer = document.createElement('canvas');
  var glowCanvas = document.createElement('canvas');
  var accent = '#ffb000';

  function readAccent() {
    var v = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    return v || '#ffb000';
  }

  function drawBoard(c, traceAlpha, padAlpha, lineWidth, blur) {
    c.save();
    c.scale(dpr, dpr);
    c.strokeStyle = accent;
    c.fillStyle = accent;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    if (blur) { c.shadowColor = accent; c.shadowBlur = blur; }

    c.globalAlpha = traceAlpha;
    c.lineWidth = lineWidth;
    c.beginPath();
    board.traces.forEach(function (tr) {
      c.moveTo(tr.pts[0][0], tr.pts[0][1]);
      for (var i = 1; i < tr.pts.length; i++) c.lineTo(tr.pts[i][0], tr.pts[i][1]);
    });
    c.stroke();

    board.chips.forEach(function (ch) {
      c.strokeRect(ch.x, ch.y, ch.w, ch.h);
      c.beginPath();
      c.arc(ch.x + 7, ch.y + 7, 2.2, 0, Math.PI * 2);   // pin-1 dot
      c.fill();
    });

    c.globalAlpha = padAlpha;
    c.beginPath();
    board.pads.forEach(function (p) {
      c.moveTo(p[0] + 2.8, p[1]);
      c.arc(p[0], p[1], 2.8, 0, Math.PI * 2);
    });
    c.fill();
    c.lineWidth = lineWidth;
    board.vias.forEach(function (p) {
      c.beginPath();
      c.arc(p[0], p[1], 3.6, 0, Math.PI * 2);
      c.stroke();
    });
    c.restore();
  }

  // Dim the layer behind the content column (keepFraction of full strength).
  function fadeColumn(c, keepFraction) {
    var half = Math.min(CONTENT_HALF, W / 2);
    var mid = W / 2;
    var feather = Math.min(90, half * 0.3);
    var cut = 1 - keepFraction;
    var x0 = Math.max(0, mid - half - feather), x1 = Math.min(W, mid + half + feather);
    var g = c.createLinearGradient(x0 * dpr, 0, x1 * dpr, 0);
    var span = (x1 - x0) || 1;
    var f = feather / span;
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(Math.min(0.49, f * 2), 'rgba(0,0,0,' + cut + ')');
    g.addColorStop(Math.max(0.51, 1 - f * 2), 'rgba(0,0,0,' + cut + ')');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.save();
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = g;
    c.fillRect(x0 * dpr, 0, (x1 - x0) * dpr, c.canvas.height);
    c.restore();
  }

  function buildLayers() {
    accent = readAccent();
    [baseLayer, brightLayer].forEach(function (l) {
      l.width = canvas.width; l.height = canvas.height;
    });
    var narrow = W < 720;
    drawBoard(baseLayer.getContext('2d'), BASE_ALPHA, PAD_ALPHA, 1.3, 0);
    fadeColumn(baseLayer.getContext('2d'), narrow ? 0.6 : 0.5);
    drawBoard(brightLayer.getContext('2d'), 0.75, 0.9, 1.5, 6);
    fadeColumn(brightLayer.getContext('2d'), narrow ? 0.7 : 0.55);
    var d = Math.ceil(GLOW_RADIUS * 2 * dpr);
    glowCanvas.width = d; glowCanvas.height = d;
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    // Phones resize the viewport as the address bar shows and hides; only
    // re-lay the board when the width changes or the height outgrows it.
    if (!board || W !== layoutW || H > layoutH) {
      layoutW = W;
      layoutH = Math.max(H, window.screen ? window.screen.height : H);
      board = generate(layoutW, layoutH, hashString(location.pathname));
    }
    buildLayers();
    requestDraw();
  }

  // --- pulses ----------------------------------------------------------------
  var pulses = [], flashes = [];
  var nextSpawn = 0;

  function pointAt(tr, s) {
    var cum = tr.cum, i = 1;
    while (i < cum.length - 1 && cum[i] < s) i++;
    var a = tr.pts[i - 1], b = tr.pts[i];
    var seg = cum[i] - cum[i - 1] || 1;
    var t = Math.max(0, Math.min(1, (s - cum[i - 1]) / seg));
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }

  function spawnPulse() {
    var candidates = board.traces.filter(function (tr) {
      if (tr.len < CELL * 5) return false;
      var p = tr.pts[0], q = tr.pts[tr.pts.length - 1];
      return (p[1] < H + 40 || q[1] < H + 40);
    });
    if (!candidates.length) return;
    var tr = candidates[Math.floor(Math.random() * candidates.length)];
    pulses.push({
      tr: tr,
      s: 0,
      reverse: Math.random() < 0.5,
      speed: 90 + Math.random() * 110,   // px per second
      tail: 46 + Math.random() * 40
    });
  }

  function drawPulses(dt) {
    var maxPulses = Math.min(10, 3 + Math.round((W * H) / 220000));
    var now = performance.now();
    if (now > nextSpawn && pulses.length < maxPulses) {
      spawnPulse();
      nextSpawn = now + 350 + Math.random() * 700;
    }
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.strokeStyle = accent;
    ctx.fillStyle = accent;
    ctx.lineCap = 'round';
    for (var i = pulses.length - 1; i >= 0; i--) {
      var p = pulses[i];
      p.s += p.speed * dt;
      var head = Math.min(p.s, p.tr.len);
      var tailStart = Math.max(0, p.s - p.tail);
      if (tailStart >= p.tr.len) {
        flashes.push({ at: p.tr.pts[p.reverse ? 0 : p.tr.pts.length - 1], life: 1 });
        pulses.splice(i, 1);
        continue;
      }
      // Tail: short segments fading toward the back.
      var N = 10;
      for (var k = 0; k < N; k++) {
        var s0 = tailStart + (head - tailStart) * (k / N);
        var s1 = tailStart + (head - tailStart) * ((k + 1) / N);
        var a = pointAt(p.tr, p.reverse ? p.tr.len - s0 : s0);
        var b = pointAt(p.tr, p.reverse ? p.tr.len - s1 : s1);
        ctx.globalAlpha = 0.08 + 0.6 * ((k + 1) / N);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      }
      if (p.s <= p.tr.len) {
        var h = pointAt(p.tr, p.reverse ? p.tr.len - head : head);
        ctx.globalAlpha = 0.95;
        ctx.shadowColor = accent;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(h[0], h[1], 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    }
    for (var j = flashes.length - 1; j >= 0; j--) {
      var f = flashes[j];
      f.life -= dt * 1.6;
      if (f.life <= 0) { flashes.splice(j, 1); continue; }
      ctx.globalAlpha = 0.7 * f.life;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(f.at[0], f.at[1], 3 + (1 - f.life) * 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(f.at[0], f.at[1], 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // --- cursor / touch glow ---------------------------------------------------
  var pointer = { x: 0, y: 0, active: false, touchUntil: 0 };
  var glow = { x: 0, y: 0, alpha: 0 };

  function drawGlow(dt) {
    var target = (pointer.active || performance.now() < pointer.touchUntil) ? 1 : 0;
    var k = 1 - Math.pow(0.0005, dt);           // frame-rate independent easing
    glow.alpha += (target - glow.alpha) * Math.min(1, k * 0.9);
    if (glow.alpha < 0.01 && !target) { glow.alpha = 0; return; }
    glow.x += (pointer.x - glow.x) * Math.min(1, k * 1.4);
    glow.y += (pointer.y - glow.y) * Math.min(1, k * 1.4);

    var d = glowCanvas.width;
    var gx = Math.round((glow.x - GLOW_RADIUS) * dpr), gy = Math.round((glow.y - GLOW_RADIUS) * dpr);
    var g = glowCanvas.getContext('2d');
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, d, d);
    g.drawImage(brightLayer, -gx, -gy);
    g.globalCompositeOperation = 'destination-in';
    var grad = g.createRadialGradient(d / 2, d / 2, 0, d / 2, d / 2, d / 2);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(0.45, 'rgba(0,0,0,0.55)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, d, d);

    ctx.globalAlpha = glow.alpha;
    ctx.drawImage(glowCanvas, gx, gy);
    ctx.globalAlpha = 1;
  }

  function onPointer(x, y, touch) {
    if (!pointer.active && !(performance.now() < pointer.touchUntil)) {
      glow.x = x; glow.y = y;                    // appear in place, don't slide in
    }
    pointer.x = x; pointer.y = y;
    if (touch) { pointer.active = false; pointer.touchUntil = performance.now() + 900; }
    else pointer.active = true;
    requestDraw();
  }

  window.addEventListener('pointermove', function (e) {
    onPointer(e.clientX, e.clientY, e.pointerType !== 'mouse');
  }, { passive: true });
  window.addEventListener('pointerdown', function (e) {
    onPointer(e.clientX, e.clientY, e.pointerType !== 'mouse');
  }, { passive: true });
  window.addEventListener('touchmove', function (e) {
    var t = e.touches[0];
    if (t) onPointer(t.clientX, t.clientY, true);
  }, { passive: true });
  document.addEventListener('mouseleave', function () { pointer.active = false; requestDraw(); });
  window.addEventListener('blur', function () { pointer.active = false; requestDraw(); });

  // --- loop ------------------------------------------------------------------
  var raf = 0, lastT = 0;

  function frame(t) {
    raf = 0;
    var dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0.016;
    lastT = t;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(baseLayer, 0, 0);
    if (!reduce) drawPulses(dt);
    drawGlow(dt);
    var busy = !reduce || glow.alpha > 0 || pointer.active || performance.now() < pointer.touchUntil;
    if (busy && !document.hidden) raf = requestAnimationFrame(frame);
    else lastT = 0;
  }

  function requestDraw() {
    if (!raf && !document.hidden && board) raf = requestAnimationFrame(frame);
  }

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { lastT = 0; requestDraw(); }
  });

  var resizeTimer = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 150);
  });

  // Recolor when the phosphor theme changes.
  new MutationObserver(function () {
    if (!board) return;
    buildLayers();
    requestDraw();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  resize();
})();
