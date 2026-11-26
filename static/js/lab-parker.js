/* Lab: Parker Solar Probe, an explorable WebGL model.
 *
 * The probe is built from a few hundred primitives (lathes, prisms, swept
 * tubes) grouped into ~30 named parts you can hover, click and read about.
 * One orbit model drives everything that moves: the Keplerian orbit after
 * the seventh Venus flyby gives distance and speed, distance gives the
 * sunlight on the shield, that gives the shield's face temperature, the
 * angle the solar wings swing back to, the size of the Sun and the cone of
 * shadow behind the shield, and the slant of the solar wind in the probe's
 * frame.
 *
 * Coordinates: metres, +Z points at the Sun, +Y is the ram direction (where
 * the probe is heading at perihelion), the solar wings span X.
 *
 * Rendering: a sun-facing shadow map with a penumbra as wide as the real
 * Sun, a main pass into two targets (shaded colour + part id/normal), an
 * outline pass that inks part boundaries and creases and rings the hovered
 * and selected part, and a 1.5x supersampled downsample to the canvas.
 *
 * lab.js calls window.labParker(card, helpers) for the [data-trinket=parker]
 * card; the animation runs only while the card is on screen.
 */
(function () {
  'use strict';

  var PI = Math.PI, TAU = PI * 2;

  /* ---------- orbit model ---------------------------------------------- */

  var GM = 1.32712440018e11;          // km^3/s^2
  var RSUN = 695700;                  // km
  var AU = 149597870.7;               // km
  var S_EARTH = 1361;                 // W/m^2 at 1 AU
  var SIGMA = 5.670374e-8;

  // Perihelion 29, 2026-09-04 14:53 UT, 9.86 solar radii (UCAR WHPI schedule).
  // The period comes from perihelion 28 (2026-06-08 04:35 UT) to 29.
  var EPOCH = Date.UTC(2026, 8, 4, 14, 53) / 1000;
  var EPOCH_N = 29;
  var PERIOD = (EPOCH - Date.UTC(2026, 5, 8, 4, 35) / 1000);      // ~88.43 d
  var RP = 9.86 * RSUN;
  var A = Math.cbrt(GM * Math.pow(PERIOD / TAU, 2));
  var ECC = 1 - RP / A;
  var RA = A * (1 + ECC);

  // Shield face: absorbed = emitted, alpha/epsilon calibrated so that
  // perihelion gives NASA's quoted ~1,370 C.
  var S_PERI = S_EARTH * Math.pow(AU / RP, 2);
  var K_SHIELD = SIGMA * Math.pow(1370 + 273.15, 4) / S_PERI;
  // Solar wings keep their sunlight to what they get fully face-on near
  // aphelion; closer in they swing back so cos(incidence) = S_KEEP / S.
  var S_KEEP = S_EARTH / (0.70 * 0.70);
  var WIND = 400;                       // km/s, a typical slow solar wind

  function orbitAt(t) {               // t: unix seconds
    var dt = t - EPOCH;
    var n = Math.floor(dt / PERIOD);
    var M = (dt / PERIOD - n) * TAU;
    var E = M < PI ? M + ECC / 2 : M - ECC / 2;
    for (var i = 0; i < 40; i++) {
      var dE = (E - ECC * Math.sin(E) - M) / (1 - ECC * Math.cos(E));
      E -= dE;
      if (Math.abs(dE) < 1e-12) break;
    }
    var r = A * (1 - ECC * Math.cos(E));
    var nu = 2 * Math.atan2(Math.sqrt(1 + ECC) * Math.sin(E / 2), Math.sqrt(1 - ECC) * Math.cos(E / 2));
    var p = A * (1 - ECC * ECC);
    var h = Math.sqrt(GM / p);
    var vr = h * ECC * Math.sin(nu);
    var vt = h * (1 + ECC * Math.cos(nu));
    var S = S_EARTH * Math.pow(AU / r, 2);
    var T = Math.pow(K_SHIELD * S / SIGMA, 0.25);
    var cosPhi = Math.min(1, S_KEEP / S);
    return {
      t: t,
      perihelion: EPOCH_N + n,
      day: (dt - n * PERIOD) / 86400,
      nextPeri: EPOCH + (n + 1) * PERIOD,
      r: r, au: r / AU, rs: r / RSUN, nu: nu,
      v: Math.sqrt(vr * vr + vt * vt), vr: vr, vt: vt,
      flux: S, suns: S / S_EARTH,
      shieldC: T - 273.15,
      phi: Math.acos(cosPhi),
      onCells: S * cosPhi,
      sunRad: Math.asin(RSUN / r),       // angular radius
      aberr: Math.atan2(vt, WIND - vr),  // slant of the wind seen from the probe
      encounter: r < 0.25 * AU
    };
  }

  /* ---------- small math --------------------------------------------------- */

  function m4() { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); }
  function mul(a, b) {
    var o = new Float32Array(16);
    for (var c = 0; c < 4; c++) {
      for (var r = 0; r < 4; r++) {
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    return o;
  }
  function chain() {
    var m = arguments[0];
    for (var i = 1; i < arguments.length; i++) m = mul(m, arguments[i]);
    return m;
  }
  function T(x, y, z) { var m = m4(); m[12] = x; m[13] = y; m[14] = z; return m; }
  function S(x, y, z) { var m = m4(); m[0] = x; m[5] = y === undefined ? x : y; m[10] = z === undefined ? x : z; return m; }
  function Rx(a) { var c = Math.cos(a), s = Math.sin(a), m = m4(); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; }
  function Ry(a) { var c = Math.cos(a), s = Math.sin(a), m = m4(); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; }
  function Rz(a) { var c = Math.cos(a), s = Math.sin(a), m = m4(); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; }
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function scl(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function lerp3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  /* Rotation taking +Z to d, translated to p. */
  function along(p, d) {
    var z = norm(d);
    var x = norm(cross(Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], z));
    var y = cross(z, x);
    return new Float32Array([x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, p[0], p[1], p[2], 1]);
  }
  function xp(m, p) {
    return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
      m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
      m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
  }
  function persp(fovy, asp, n, f) {
    var t = 1 / Math.tan(fovy / 2), m = new Float32Array(16);
    m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f);
    return m;
  }
  function ortho(l, r, b, t, n, f) {
    var m = m4();
    m[0] = 2 / (r - l); m[5] = 2 / (t - b); m[10] = -2 / (f - n);
    m[12] = -(r + l) / (r - l); m[13] = -(t + b) / (t - b); m[14] = -(f + n) / (f - n);
    return m;
  }
  function lookAt(e, c, up) {
    var z = norm(sub(e, c)), x = norm(cross(up, z)), y = cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
      -dot(x, e), -dot(y, e), -dot(z, e), 1]);
  }
  function invert(m) {
    var a = m, o = new Float32Array(16);
    var b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4];
    var b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6];
    var b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12];
    var b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
    var det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return m4();
    det = 1 / det;
    o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * det;
    o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * det;
    o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * det;
    o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * det;
    o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * det;
    o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * det;
    o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * det;
    o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * det;
    o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * det;
    o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * det;
    o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * det;
    o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * det;
    o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * det;
    o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * det;
    o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * det;
    o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * det;
    return o;
  }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function smooth01(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function easeIO(x) { x = clamp(x, 0, 1); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }

  /* ---------- primitive geometry ------------------------------------------ */

  function Geo() { this.p = []; this.n = []; this.u = []; this.i = []; }
  Geo.prototype.v = function (x, y, z, nx, ny, nz, u, v) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v);
    return this.p.length / 3 - 1;
  };
  Geo.prototype.quad = function (a, b, c, d) { this.i.push(a, b, c, a, c, d); };

  /* Turned part about +Z. prof: [[r, z], ...] traced so the outside is on the
   * right (bottom cap outward first, up the side, back in over the top).
   * smooth: shared normals along the profile (curved bodies); otherwise every
   * profile segment gets its own crisp ring. */
  function lathe(prof, segs, smooth, a0, a1) {
    var g = new Geo();
    a0 = a0 || 0; a1 = a1 === undefined ? TAU : a1;
    var sn = [], len = [0];
    for (var j = 0; j < prof.length - 1; j++) {
      var dr = prof[j + 1][0] - prof[j][0], dz = prof[j + 1][1] - prof[j][1];
      var L = Math.hypot(dr, dz) || 1;
      sn.push([dz / L, -dr / L]);
      len.push(len[j] + L);
    }
    function ring(r, z, nr, nz, v) {
      var base = g.p.length / 3;
      for (var k = 0; k <= segs; k++) {
        var th = a0 + (a1 - a0) * k / segs, c = Math.cos(th), s = Math.sin(th);
        g.v(r * c, r * s, z, nr * c, nr * s, nz, th * Math.max(r, 0.02), v);
      }
      return base;
    }
    function join(a, b) { for (var k = 0; k < segs; k++) g.quad(a + k, a + k + 1, b + k + 1, b + k); }
    if (smooth) {
      var prev = -1;
      for (var q = 0; q < prof.length; q++) {
        var na = sn[Math.max(0, q - 1)], nb = sn[Math.min(sn.length - 1, q)];
        var nn = norm([na[0] + nb[0], 0, na[1] + nb[1]]);
        var cur = ring(prof[q][0], prof[q][1], nn[0], nn[2], len[q]);
        if (prev >= 0) join(prev, cur);
        prev = cur;
      }
    } else {
      for (var s2 = 0; s2 < sn.length; s2++) {
        var ra = ring(prof[s2][0], prof[s2][1], sn[s2][0], sn[s2][1], len[s2]);
        var rb = ring(prof[s2 + 1][0], prof[s2 + 1][1], sn[s2][0], sn[s2][1], len[s2 + 1]);
        join(ra, rb);
      }
    }
    return g;
  }
  function cyl(r, z0, z1, segs) { return lathe([[0, z0], [r, z0], [r, z1], [0, z1]], segs || 24); }
  function ringG(ri, ro, z0, z1, segs) { return lathe([[ri, z0], [ro, z0], [ro, z1], [ri, z1], [ri, z0]], segs || 32); }
  function sphere(r, segs) {
    var prof = [];
    for (var i = 0; i <= 12; i++) { var t = i / 12 * PI; prof.push([r * Math.sin(t), -r * Math.cos(t)]); }
    return lathe(prof, segs || 28, true);
  }

  /* Convex polygon [[x,y]...] (counter-clockwise) extruded from z0 to z1. */
  function prism(poly, z0, z1, noCaps) {
    var g = new Geo(), n = poly.length, run = 0;
    for (var k = 0; k < n; k++) {
      var a = poly[k], b = poly[(k + 1) % n];
      var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
      var nx = dy / L, ny = -dx / L;
      var i0 = g.v(a[0], a[1], z0, nx, ny, 0, run, z0);
      var i1 = g.v(b[0], b[1], z0, nx, ny, 0, run + L, z0);
      var i2 = g.v(b[0], b[1], z1, nx, ny, 0, run + L, z1);
      var i3 = g.v(a[0], a[1], z1, nx, ny, 0, run, z1);
      g.quad(i0, i1, i2, i3);
      run += L;
    }
    if (!noCaps) {
      var top = g.p.length / 3;
      poly.forEach(function (p) { g.v(p[0], p[1], z1, 0, 0, 1, p[0], p[1]); });
      for (var t = 1; t < n - 1; t++) g.i.push(top, top + t, top + t + 1);
      var bot = g.p.length / 3;
      poly.forEach(function (p) { g.v(p[0], p[1], z0, 0, 0, -1, p[0], p[1]); });
      for (var u = 1; u < n - 1; u++) g.i.push(bot, bot + u + 1, bot + u);
    }
    return g;
  }
  function rect(w, h) { return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]; }
  function box(sx, sy, sz) { return prism(rect(sx, sy), -sz / 2, sz / 2); }

  /* Wall between two polygons with matching vertex counts. */
  function shell(outer, inner, z0, z1) {
    var g = prism(outer, z0, z1, true), n = outer.length;
    var gi = prism(inner.slice().reverse(), z0, z1, true);   // faces inward
    merge(g, gi);
    [[z1, 1], [z0, -1]].forEach(function (c) {
      var base = g.p.length / 3;
      for (var k = 0; k < n; k++) {
        g.v(outer[k][0], outer[k][1], c[0], 0, 0, c[1], outer[k][0], outer[k][1]);
        g.v(inner[k][0], inner[k][1], c[0], 0, 0, c[1], inner[k][0], inner[k][1]);
      }
      for (var q = 0; q < n; q++) {
        var a = base + q * 2, b = base + ((q + 1) % n) * 2;
        if (c[1] > 0) g.quad(a, b, b + 1, a + 1); else g.quad(a, a + 1, b + 1, b);
      }
    });
    return g;
  }
  function merge(g, h) {
    var off = g.p.length / 3;
    g.p.push.apply(g.p, h.p); g.n.push.apply(g.n, h.n); g.u.push.apply(g.u, h.u);
    for (var k = 0; k < h.i.length; k++) g.i.push(h.i[k] + off);
    return g;
  }

  /* Pipe swept along a polyline, parallel-transported frames. */
  function tube(path, r, segs, caps) {
    segs = segs || 10;
    var g = new Geo(), n = path.length, tang = [], run = [0];
    for (var i = 0; i < n; i++) {
      var a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)];
      tang.push(norm(sub(b, a)));
      if (i) run.push(run[i - 1] + Math.hypot.apply(null, sub(path[i], path[i - 1])));
    }
    var N = norm(cross(tang[0], Math.abs(tang[0][2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
    var rings = [];
    for (var j = 0; j < n; j++) {
      var t = tang[j];
      N = norm(sub(N, scl(t, dot(N, t))));
      var B = cross(t, N), base = g.p.length / 3;
      for (var k = 0; k <= segs; k++) {
        var th = k / segs * TAU, c = Math.cos(th), s = Math.sin(th);
        var d = [N[0] * c + B[0] * s, N[1] * c + B[1] * s, N[2] * c + B[2] * s];
        g.v(path[j][0] + d[0] * r, path[j][1] + d[1] * r, path[j][2] + d[2] * r, d[0], d[1], d[2], th * r, run[j]);
      }
      rings.push(base);
      if (j) for (var q = 0; q < segs; q++) g.quad(rings[j - 1] + q, rings[j - 1] + q + 1, rings[j] + q + 1, rings[j] + q);
    }
    if (caps) {
      [[0, -1], [n - 1, 1]].forEach(function (e) {
        var p = path[e[0]], tt = scl(tang[e[0]], e[1]), c0 = g.v(p[0], p[1], p[2], tt[0], tt[1], tt[2], 0, 0);
        var ring0 = g.p.length / 3;
        for (var k2 = 0; k2 <= segs; k2++) {
          var src = (rings[e[0]] + k2) * 3;
          g.v(g.p[src], g.p[src + 1], g.p[src + 2], tt[0], tt[1], tt[2], 0, 0);
        }
        for (var k3 = 0; k3 < segs; k3++) {
          if (e[1] > 0) g.i.push(c0, ring0 + k3, ring0 + k3 + 1); else g.i.push(c0, ring0 + k3 + 1, ring0 + k3);
        }
      });
    }
    return g;
  }
  /* Polyline with its corners rounded (radius rr), for pipe and cable routes. */
  function bend(pts, rr, steps) {
    steps = steps || 6;
    var out = [pts[0]];
    for (var i = 1; i < pts.length - 1; i++) {
      var p = pts[i], a = norm(sub(pts[i - 1], p)), b = norm(sub(pts[i + 1], p));
      var la = Math.hypot.apply(null, sub(pts[i - 1], p)), lb = Math.hypot.apply(null, sub(pts[i + 1], p));
      var d = Math.min(rr, la * 0.45, lb * 0.45);
      var s = add(p, scl(a, d)), e = add(p, scl(b, d));
      for (var k = 0; k <= steps; k++) {
        var t = k / steps, u = 1 - t;
        out.push([u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1],
          u * u * s[2] + 2 * u * t * p[2] + t * t * e[2]]);
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  function hexPts(R, rot, ch) {
    var v = [], out = [];
    for (var k = 0; k < 6; k++) v.push([R * Math.cos(rot + k * PI / 3), R * Math.sin(rot + k * PI / 3)]);
    if (!ch) return v;
    for (var q = 0; q < 6; q++) {
      var p = v[q], a = v[(q + 5) % 6], b = v[(q + 1) % 6], f = ch / R;
      out.push([p[0] + (a[0] - p[0]) * f, p[1] + (a[1] - p[1]) * f]);
      out.push([p[0] + (b[0] - p[0]) * f, p[1] + (b[1] - p[1]) * f]);
    }
    return out;
  }
  function ngon(n, R, rot) {
    var v = [];
    for (var k = 0; k < n; k++) v.push([R * Math.cos(rot + k * TAU / n), R * Math.sin(rot + k * TAU / n)]);
    return v;
  }

  /* ---------- materials ---------------------------------------------------- */

  // [srgb hex, metal, roughness, pattern, emissive, glow only toward the shield front]
  // patterns: 1 cells, 2 MLI quilt, 3 radiator fins, 4 fine grid, 5 apertures,
  //           6 carbon foam, 7 dish rings, 8 slotted waveguide, 9 woven C-C,
  //           10 plasma-sprayed ceramic
  var MAT_DEFS = {
    alumina:   ['#e6e3da', 0.0, 0.85, 10, 0.35],
    cc:        ['#2a2b2d', 0.0, 0.70, 9, 0],
    ccHot:     ['#2a2b2d', 0.0, 0.70, 9, 1.0, 1],
    foam:      ['#3b3a38', 0.0, 0.95, 6, 0.9, 1],
    cfrp:      ['#34373b', 0.1, 0.45, 9, 0],
    ti:        ['#9a978f', 0.85, 0.35, 0, 0],
    alu:       ['#b9bdc2', 0.75, 0.40, 0, 0],
    mli:       ['#1d1e20', 0.25, 0.50, 2, 0],
    mliGold:   ['#c08a36', 0.80, 0.35, 2, 0],
    blanket:   ['#d9d7cf', 0.10, 0.70, 2, 0],
    black:     ['#151618', 0.20, 0.55, 0, 0],
    paint:     ['#dcdcd5', 0.00, 0.60, 0, 0],
    rad:       ['#cfd2d6', 0.70, 0.30, 3, 0],
    cells:     ['#14204f', 0.30, 0.25, 1, 0],
    cells2:    ['#2c2458', 0.30, 0.25, 1, 0],
    niobium:   ['#a9abb0', 0.90, 0.30, 0, 0.12],
    tzm:       ['#8f9398', 0.90, 0.35, 0, 0.12],
    grid:      ['#6c6f73', 0.90, 0.40, 4, 0.12],
    sapphire:  ['#86a6d0', 0.20, 0.10, 0, 0],
    copper:    ['#c58f3c', 0.90, 0.30, 0, 0],
    epilo:     ['#2e3033', 0.40, 0.45, 5, 0],
    dish:      ['#e3e2dc', 0.00, 0.55, 7, 0],
    lens:      ['#0b0d12', 0.60, 0.08, 0, 0],
    waveguide: ['#c9c6bd', 0.60, 0.40, 8, 0]
  };
  var MATS = {}, MAT_A = [], MAT_B = [];
  Object.keys(MAT_DEFS).forEach(function (k, i) {
    var d = MAT_DEFS[k], h = d[0];
    var c = [1, 3, 5].map(function (o) { return Math.pow(parseInt(h.substr(o, 2), 16) / 255, 2.2); });
    MATS[k] = i;
    MAT_A.push(c[0], c[1], c[2], d[1]);
    MAT_B.push(d[2], d[3], d[4], d[5] || 0);
  });

  /* ---------- parts: what each one is ------------------------------------- */

  var GROUPS = [
    ['tps', 'Thermal protection'],
    ['power', 'Power & cooling'],
    ['bus', 'Bus & guidance'],
    ['comms', 'Communications'],
    ['fields', 'FIELDS'],
    ['sweap', 'SWEAP'],
    ['wispr', 'WISPR'],
    ['isois', 'ISʘIS']
  ];

  // live(o) returns extra [label, value] rows computed from the orbit model.
  var PART_DEFS = [
    ['tpsCoat', 'tps', 'Alumina front coating',
      'A white ceramic layer of aluminium oxide sprayed over the Sun side of the shield. White reflects as much sunlight as possible before it can turn into heat; what is absorbed raises the face to about 1,370 °C at perihelion.',
      [['material', 'alumina (Al₂O₃)'], ['faces', 'the Sun, always']],
      function (o) { return [['face temp (model)', fmtC(o.shieldC)], ['sunlight', fmtSuns(o.suns)]]; }],
    ['tpsFront', 'tps', 'Front face sheet',
      'A skin of reinforced carbon-carbon, the family of material that protected the Space Shuttle’s nose and wing edges. It carries the coating and spreads the load across the foam core behind it.',
      [['material', 'carbon-carbon composite']]],
    ['tpsCore', 'tps', 'Carbon foam core',
      'About 11 cm of carbon foam that is roughly 97% empty space. Foam conducts heat poorly and weighs almost nothing, which is why a 2.3 m shield comes in at about 73 kg.',
      [['thickness', '≈ 11 cm of the 11.4 cm'], ['shield mass', '≈ 73 kg']]],
    ['tpsRear', 'tps', 'Rear face sheet & edge',
      'The back skin and the closeout band around the edge form a tray holding the foam. Behind it, everything sits in the shield’s shadow at roughly room temperature: about 30 °C while the front is over 1,300 °C.',
      [['shield across', '2.3 m (hexagonal)'], ['total thickness', '11.4 cm (4.5 in)'], ['behind it', '≈ 30 °C']],
      function (o) { return [['front–back difference', '≈ ' + Math.round(o.shieldC - 30) + ' °C']]; }],
    ['truss', 'tps', 'Shield support truss',
      'Slender composite struts with titanium end fittings hold the shield off the top deck. Few, thin contact points let very little heat leak down into the spacecraft. Modelled here as three bipods.',
      [['material', 'carbon composite, titanium fittings'], ['gap to deck', '≈ 0.8 m (model)']]],
    ['sls', 'tps', 'Solar limb sensors',
      'Small light sensors set right at the edge of the shadow. If one of them sees direct sunlight, the shield has drifted off the Sun, and the onboard autonomy turns the probe back. There is no time to ask Earth: a signal takes around 8 minutes each way.',
      [['reacts with', 'reaction wheels'], ['decides', 'on board, autonomously']]],

    ['arrays', 'power', 'Primary solar arrays',
      'Two wings of solar cells. Far from the Sun they face it squarely; closer in they swing back toward the shadow so the sunlight hits them at a steeper and steeper angle. The model holds the light on the cells near what they get face-on at 0.7 AU.',
      [['total array area', '≈ 1.55 m²'], ['cell limit', '≈ 160 °C']],
      function (o) { return [['swing-back (model)', deg(o.phi)], ['light on cells', fmtW(o.onCells)]]; }],
    ['array2', 'power', 'Secondary arrays & cooled platen',
      'The smaller, water-cooled section at each wing tip. Inside about 0.25 AU it is what keeps the probe powered, with only a sliver of the wing left outside the shadow at grazing incidence: about 343 W at closest approach.',
      [['power near perihelion', '≈ 343 W'], ['cooling', 'water through the platen']],
      function (o) { return [['incidence', deg(o.phi)]]; }],
    ['yoke', 'power', 'Array drives & yokes',
      'Arms that carry each wing out from the bus, with a drive at the hinge that sets the wing angle and a flexible coolant joint that carries water across it.',
      [['moves', 'one hinge per wing']]],
    ['radiators', 'power', 'Radiators',
      'Four panels in the shield’s shadow, made of titanium tubing with aluminium fins. Hot water from the arrays dumps its heat to space here. At full capacity the loop removes about 6 kW.',
      [['count', '4'], ['capacity', '≈ 6,000 W']]],
    ['coolant', 'power', 'Cooling loop',
      'Pumps push pressurised, deionised water (a few litres) from the arrays to the radiators and back. Water works between about 10 °C and 125 °C, the range the arrays live in. An accumulator tank was heated during launch so the water would not freeze.',
      [['coolant', 'deionised water'], ['keeps arrays', '≤ 160 °C']]],
    ['battery', 'power', 'Battery',
      'Lithium-ion cells that carry the probe through launch and any moment the arrays can’t.',
      [['type', 'lithium-ion']]],

    ['bus', 'bus', 'Spacecraft bus',
      'The hexagonal body, about a metre across, wrapped in black multilayer insulation. It holds the avionics, the propellant and the instruments, and stays in the shield’s shadow.',
      [['launch mass', '685 kg'], ['dry mass', '555 kg'], ['instruments', '≈ 50 kg']]],
    ['tank', 'bus', 'Propellant tank',
      'One spherical titanium tank of hydrazine, a monopropellant: it decomposes over a catalyst, so no oxidiser is needed. It fed the trajectory trims between the seven Venus flybys.',
      [['propellant', 'hydrazine (N₂H₄)']]],
    ['wheels', 'bus', 'Reaction wheels',
      'Four spinning wheels. Speeding one up turns the spacecraft the other way without using fuel; this is how the probe keeps the shield on the Sun.',
      [['count', '4'], ['unload', 'with the thrusters']]],
    ['thrusters', 'bus', 'Thrusters',
      'Small hydrazine thrusters for trajectory corrections and for dumping the momentum the reaction wheels build up.',
      [['fuel', 'hydrazine']]],
    ['trackers', 'bus', 'Star trackers',
      'Cameras that match the star field against a catalogue to know the probe’s exact orientation. Their baffles keep stray light out.',
      [['count', '2']]],
    ['avionics', 'bus', 'Avionics & recorder',
      'The flight computer, power electronics and a solid-state recorder. Near the Sun the dish is folded into the shadow, so the science is stored here and played back from farther out.',
      [['stores', 'encounter science']],
      function (o) { return [['now', o.encounter ? 'recording the encounter' : 'downlinking']]; }],
    ['adapter', 'bus', 'Launch adapter ring',
      'Where the probe sat on its Star 48BV upper stage, on top of a Delta IV Heavy, launched 12 August 2018 from Cape Canaveral.',
      [['launch', '12 Aug 2018'], ['rocket', 'Delta IV Heavy + Star 48BV']]],

    ['hga', 'comms', 'High-gain antenna',
      'A dish on a two-axis gimbal that sends science to Earth over Ka-band. During each solar encounter it is folded back into the shadow.',
      [['band', 'Ka (science), X (telecom)']],
      function (o) { return [['state (model)', o.encounter ? 'stowed in the shadow' : 'deployed']]; }],
    ['antennas', 'comms', 'Fan-beam & low-gain antennas',
      'Smaller X-band antennas that keep a link open when the dish is stowed or pointing elsewhere: beacon tones and commands.',
      [['band', 'X']]],

    ['whips', 'fields', 'Electric antennas V1–V4',
      'Four 2 m whips made of niobium C-103 that stick out beyond the shield into full sunlight. They measure electric fields and radio waves in the corona.',
      [['length', '2 m each'], ['material', 'niobium C-103'], ['rated to', '≈ 1,370 °C']]],
    ['boom', 'fields', 'Magnetometer boom',
      'A folding boom that holds the magnetic sensors away from the spacecraft’s own magnetic noise, in the shadow behind the bus.',
      [['MAGi', '1.9 m out'], ['MAGo', '2.7 m out']]],
    ['mags', 'fields', 'Fluxgate magnetometers',
      'MAGi and MAGo, two fluxgates at different distances. Comparing them separates the Sun’s field from the probe’s.',
      [['type', 'fluxgate'], ['positions', '1.9 m and 2.7 m']]],
    ['scm', 'fields', 'Search-coil magnetometer',
      'Coils that pick up fast changes in the magnetic field, too quick for the fluxgates.',
      [['measures', 'fast field changes']]],
    ['v5', 'fields', 'Antenna V5',
      'A fifth, shorter electric antenna on the boom, in the shade and perpendicular to the four whips.',
      [['sits', 'in the shadow']]],

    ['spc', 'sweap', 'Solar Probe Cup',
      'A Faraday cup that peeks over the shield edge and stares straight at the Sun, counting solar-wind ions and electrons. It is built from refractory metals: a TZM housing, tungsten grids, sapphire insulators and niobium wiring.',
      [['grids', 'tungsten'], ['insulators', 'sapphire'], ['rated to', '≈ 1,650 °C']],
      function (o) { return [['wind slant (model)', deg(o.aberr)]]; }],
    ['spanA', 'sweap', 'SPAN-A+',
      'An electrostatic analyser on the ram side that measures ion and electron energy and direction across a wide field of view.',
      [['measures', 'ions + electrons']]],
    ['spanB', 'sweap', 'SPAN-B',
      'The matching electron analyser on the opposite side, so between them the two cover nearly the whole sky.',
      [['measures', 'electrons']]],

    ['wispr', 'wispr', 'WISPR imager',
      'Two cameras looking ahead along the direction of travel, from behind the shield edge. They photograph the corona and the solar wind from the inside. Stepped vanes keep glare from the shield off the lenses.',
      [['cameras', '2 (inner + outer)'], ['sensors', 'radiation-hardened CMOS']]],

    ['epilo', 'isois', 'EPI-Lo',
      'The lower-energy half of ISʘIS: an octagonal dome with 80 small apertures, each a tiny telescope pointing in its own direction.',
      [['apertures', '80'], ['energies', 'tens of keV and up']]],
    ['epihi', 'isois', 'EPI-Hi',
      'The higher-energy half of ISʘIS: three stacks of silicon detectors that count particles up to about 100 MeV.',
      [['telescopes', '3'], ['up to', '≈ 100 MeV']]]
  ];

  function fmtC(c) { return Math.round(c).toLocaleString('en-US') + ' °C'; }
  function fmtSuns(x) { return (x < 10 ? x.toFixed(1) : Math.round(x)) + '× Earth'; }
  function fmtW(w) { return w >= 10000 ? (w / 1000).toFixed(0) + ' kW/m²' : (w / 1000).toFixed(2) + ' kW/m²'; }
  function deg(r) { return (r * 180 / PI).toFixed(1) + '°'; }

  var PARTS = [null], PART = {};
  PART_DEFS.forEach(function (d) {
    var p = { key: d[0], group: d[1], name: d[2], text: d[3], specs: d[4], live: d[5], id: PARTS.length, boxes: [] };
    PARTS.push(p);
    PART[p.key] = p;
  });

  /* ---------- the spacecraft ---------------------------------------------- */

  function Asm(name, opt) {
    opt = opt || {};
    this.name = name;
    this.g = new Geo();
    this.ids = [];
    this.explode = opt.explode || [0, 0, 0];
    this.delay = opt.delay || 0;
    this.pose = opt.pose || null;      // function(state) -> mat4
    this.shadow = opt.shadow !== false;
    this.M = m4();
  }
  Asm.prototype.add = function (geo, M, partKey, mat) {
    var g = this.g, off = g.p.length / 3, part = PART[partKey];
    if (!part) throw new Error('unknown part ' + partKey);
    var nm = normalMat(M), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (var k = 0; k < geo.p.length; k += 3) {
      var p = xp(M, [geo.p[k], geo.p[k + 1], geo.p[k + 2]]);
      var nx = geo.n[k], ny = geo.n[k + 1], nz = geo.n[k + 2];
      var n = norm([nm[0] * nx + nm[3] * ny + nm[6] * nz, nm[1] * nx + nm[4] * ny + nm[7] * nz, nm[2] * nx + nm[5] * ny + nm[8] * nz]);
      g.p.push(p[0], p[1], p[2]); g.n.push(n[0], n[1], n[2]);
      this.ids.push(part.id, MATS[mat]);
      for (var c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], p[c]); hi[c] = Math.max(hi[c], p[c]); }
    }
    // uv in metres, scaled with the transform so patterns keep their size
    var su = Math.hypot(M[0], M[1], M[2]);
    for (var q = 0; q < geo.u.length; q++) g.u.push(geo.u[q] * su);
    for (var t = 0; t < geo.i.length; t++) g.i.push(geo.i[t] + off);
    var bx = null;
    for (var b = 0; b < part.boxes.length; b++) if (part.boxes[b].asm === this) bx = part.boxes[b];
    if (!bx) { bx = { asm: this, lo: lo, hi: hi }; part.boxes.push(bx); }
    for (var c2 = 0; c2 < 3; c2++) { bx.lo[c2] = Math.min(bx.lo[c2], lo[c2]); bx.hi[c2] = Math.max(bx.hi[c2], hi[c2]); }
    return this;
  };
  function normalMat(M) {
    // inverse transpose of the upper 3x3
    var a = M[0], b = M[4], c = M[8], d = M[1], e = M[5], f = M[9], g = M[2], h = M[6], i = M[10];
    var A1 = e * i - f * h, B1 = -(d * i - f * g), C1 = d * h - e * g;
    var det = a * A1 + b * B1 + c * C1 || 1;
    return [A1 / det, B1 / det, C1 / det,
      -(b * i - c * h) / det, (a * i - c * g) / det, -(a * h - b * g) / det,
      (b * f - c * e) / det, -(a * f - c * d) / det, (a * e - b * d) / det];
  }

  // Key dimensions
  var SH_R = 1.15, SH_CH = 0.05, SH_Z0 = 1.25, SH_Z1 = 1.364;
  var BUS_R = 0.577, BUS_AP = 0.5, BUS_Z0 = -0.50, BUS_Z1 = 0.40;
  var DECK = 0.43, FLOOR = -0.53;
  var HINGE_X = 0.95, HINGE_Z = 0.30;
  var SPC_P = [1.23 * Math.cos(4 * PI / 3), 1.23 * Math.sin(4 * PI / 3)];

  function polar(r, a, z) { return [r * Math.cos(a), r * Math.sin(a), z]; }
  /* Frame on bus flat k (normal at 30 + 60k degrees): local +X along the flat,
   * +Y out of the flat, +Z up. */
  function flatM(k, u, z, out) {
    var a = (30 + 60 * k) * PI / 180;
    var o = polar(BUS_AP + (out || 0), a, z);
    var t = [Math.sin(a), -Math.cos(a)];
    return chain(T(o[0] + t[0] * u, o[1] + t[1] * u, o[2]), Rz(a - PI / 2));
  }

  function build() {
    var asms = [];
    function asm(name, opt) { var a = new Asm(name, opt); asms.push(a); return a; }
    var I = m4();

    /* --- thermal protection system: four layers that lift apart --- */
    var rear = asm('tpsRear', { explode: [0, 0, 0.45], delay: 0.18 });
    rear.add(prism(hexPts(SH_R, 0, SH_CH), SH_Z0, SH_Z0 + 0.008), I, 'tpsRear', 'cc');
    rear.add(shell(hexPts(SH_R, 0, SH_CH), hexPts(SH_R - 0.012, 0, SH_CH * 0.95), SH_Z0 + 0.008, SH_Z1 - 0.010), I, 'tpsRear', 'ccHot');
    [30, 150, 270].forEach(function (d) {
      var p = polar(0.78, d * PI / 180, 0);
      rear.add(lathe([[0, 1.205], [0.05, 1.205], [0.05, 1.235], [0.065, 1.235], [0.065, SH_Z0], [0, SH_Z0]], 24), T(p[0], p[1], 0), 'truss', 'ti');
      for (var b = 0; b < 4; b++) {
        var bp = polar(0.055, b * PI / 2 + PI / 4, 0);
        rear.add(cyl(0.006, 1.230, 1.2365, 8), T(p[0] + bp[0], p[1] + bp[1], 0), 'truss', 'ti');
      }
    });
    // limb sensors along the shadow edge, one per shield flat
    for (var k = 0; k < 6; k++) {
      var a = (30 + 60 * k) * PI / 180, sp = polar(0.93, a, 0);
      var M = chain(T(sp[0], sp[1], SH_Z0 - 0.022), Rz(a));
      rear.add(box(0.05, 0.035, 0.03), M, 'sls', 'black');
      rear.add(lathe([[0, 0], [0.011, 0], [0.011, 0.006], [0, 0.012]], 12, true), chain(M, T(0.025, 0, 0), Ry(PI / 2)), 'sls', 'lens');
      rear.add(box(0.03, 0.045, 0.004), chain(M, T(-0.005, 0, 0.017)), 'sls', 'ti');
    }

    var core = asm('tpsCore', { explode: [0, 0, 0.95], delay: 0.12 });
    core.add(prism(hexPts(SH_R - 0.013, 0, SH_CH * 0.95), SH_Z0 + 0.008, SH_Z1 - 0.010), I, 'tpsCore', 'foam');
    var front = asm('tpsFront', { explode: [0, 0, 1.40], delay: 0.06 });
    front.add(prism(hexPts(SH_R, 0, SH_CH), SH_Z1 - 0.010, SH_Z1 - 0.002), I, 'tpsFront', 'ccHot');
    var coat = asm('tpsCoat', { explode: [0, 0, 1.80], delay: 0 });
    coat.add(prism(hexPts(SH_R - 0.004, 0, SH_CH), SH_Z1 - 0.002, SH_Z1), I, 'tpsCoat', 'alumina');

    /* --- support truss: three bipods from deck corners to shield pads --- */
    var truss = asm('truss');
    [30, 150, 270].forEach(function (d) {
      var top = polar(0.78, d * PI / 180, 1.205);
      [-30, 30].forEach(function (s) {
        var foot = polar(0.53, (d + s) * PI / 180, DECK + 0.03);
        var dir = norm(sub(top, foot)), L = Math.hypot.apply(null, sub(top, foot));
        truss.add(cyl(0.017, 0.05, L - 0.05, 14), along(foot, dir), 'truss', 'cfrp');
        [[0, 1], [L, -1]].forEach(function (e) {
          var Mf = along(add(foot, scl(dir, e[0])), scl(dir, e[1]));
          truss.add(lathe([[0, 0], [0.026, 0], [0.026, 0.022], [0.021, 0.03], [0.021, 0.05], [0.019, 0.055], [0, 0.055]], 16), Mf, 'truss', 'ti');
          truss.add(ringG(0.0185, 0.022, 0.058, 0.068, 16), Mf, 'truss', 'ti');
        });
      });
    });
    for (var v = 0; v < 6; v++) {
      var fp = polar(0.53, v * PI / 3, 0);
      truss.add(prism(ngon(6, 0.045, PI / 6), DECK, DECK + 0.03), T(fp[0], fp[1], 0), 'truss', 'ti');
    }

    /* --- bus frame: decks and corner posts --- */
    var frame = asm('busFrame');
    frame.add(prism(hexPts(BUS_R + 0.01, 0), BUS_Z1, DECK), I, 'bus', 'alu');
    frame.add(prism(hexPts(BUS_R + 0.01, 0), FLOOR, BUS_Z0), I, 'bus', 'alu');
    for (var c = 0; c < 6; c++) {
      var cp = polar(BUS_R - 0.012, c * PI / 3, 0);
      frame.add(prism(ngon(4, 0.022, PI / 4), BUS_Z0, BUS_Z1), chain(T(cp[0], cp[1], 0), Rz(c * PI / 3)), 'bus', 'alu');
    }
    // deck edge bolts
    for (var e2 = 0; e2 < 6; e2++) {
      for (var j = 1; j < 6; j++) {
        var pa = polar(BUS_R - 0.02, e2 * PI / 3, 0), pb = polar(BUS_R - 0.02, (e2 + 1) * PI / 3, 0);
        var bp2 = lerp3(pa, pb, j / 6);
        frame.add(cyl(0.006, DECK, DECK + 0.004, 8), T(bp2[0], bp2[1], 0), 'bus', 'ti');
        frame.add(cyl(0.006, FLOOR - 0.004, FLOOR, 8), T(bp2[0], bp2[1], 0), 'bus', 'ti');
      }
    }

    /* --- six side panels, each carrying what is mounted on it --- */
    var panels = [];
    for (var f = 0; f < 6; f++) {
      var na = (30 + 60 * f) * PI / 180;
      var pn = asm('panel' + f, { explode: [Math.cos(na) * 0.62, Math.sin(na) * 0.62, 0], delay: 0.05 + f * 0.03 });
      var PM = flatM(f, 0, (BUS_Z0 + BUS_Z1) / 2, -0.01);
      pn.add(box(0.53, 0.02, BUS_Z1 - BUS_Z0 - 0.01), PM, 'bus', 'mli');
      // blanket tape seams around the edge
      pn.add(box(0.53, 0.004, 0.012), chain(PM, T(0, 0.011, 0.43)), 'bus', 'black');
      pn.add(box(0.53, 0.004, 0.012), chain(PM, T(0, 0.011, -0.43)), 'bus', 'black');
      panels.push(pn);
    }

    // ram side (flat 1): WISPR over ISOIS
    var ram = panels[1];
    var W = flatM(1, 0, 0.20, 0.01);
    ram.add(box(0.30, 0.16, 0.30), chain(W, T(0, 0.08, 0)), 'wispr', 'black');
    ram.add(box(0.31, 0.012, 0.31), chain(W, T(0, 0.006, 0)), 'wispr', 'ti');
    [[0.07, 'inner'], [-0.075, 'outer']].forEach(function (ap) {
      var AM = chain(W, T(0, 0.161, ap[0]));
      ram.add(box(0.20, 0.006, 0.09), AM, 'wispr', 'lens');
      ram.add(shell(rect(0.22, 0.11), rect(0.20, 0.09), -0.03, 0.006), chain(AM, Rx(-PI / 2)), 'wispr', 'black');
    });
    for (var vn = 0; vn < 5; vn++) {   // stepped glare vanes
      ram.add(box(0.30, 0.03 + vn * 0.022, 0.004), chain(W, T(0, 0.16 + (0.03 + vn * 0.022) / 2, 0.148 - vn * 0.007)), 'wispr', 'black');
    }
    ram.add(box(0.012, 0.13, 0.10), chain(W, T(-0.155, 0.225, 0.11)), 'wispr', 'black');
    ram.add(box(0.012, 0.13, 0.10), chain(W, T(0.155, 0.225, 0.11)), 'wispr', 'black');

    var LO = flatM(1, -0.13, -0.24, 0.01);
    ram.add(box(0.18, 0.06, 0.16), chain(LO, T(0, 0.03, 0)), 'epilo', 'black');
    ram.add(prism(ngon(8, 0.085, PI / 8), 0, 0.03), chain(LO, T(0, 0.06, 0), Rx(-PI / 2)), 'epilo', 'blanket');
    var dome = [];
    for (var di = 0; di <= 10; di++) { var dt2 = di / 10 * PI / 2; dome.push([0.075 * Math.cos(dt2), 0.06 * Math.sin(dt2)]); }
    ram.add(lathe(dome.concat([[0, 0.06]]), 32, true), chain(LO, T(0, 0.09, 0), Rx(-PI / 2)), 'epilo', 'epilo');

    var HI = flatM(1, 0.13, -0.24, 0.01);
    ram.add(box(0.17, 0.11, 0.17), chain(HI, T(0, 0.055, 0)), 'epihi', 'blanket');
    [[-0.045, 0.04, 0.032], [0.045, 0.04, 0.032], [0, -0.045, 0.026]].forEach(function (t2) {
      var TM = chain(HI, T(t2[0], 0.11, t2[1]), Rx(-PI / 2));
      ram.add(lathe([[0, 0], [t2[2], 0], [t2[2], 0.05], [t2[2] - 0.006, 0.05], [t2[2] - 0.006, 0.044], [0, 0.044]], 20), TM, 'epihi', 'ti');
      ram.add(cyl(t2[2] - 0.007, 0.044, 0.046, 20), TM, 'epihi', 'lens');
    });

    // SPAN-A+ on flat 0, SPAN-B on flat 4
    function span(pn, k, key) {
      var SM = flatM(k, 0.05, 0.02, 0.01);
      pn.add(box(0.16, 0.12, 0.20), chain(SM, T(0, 0.06, 0)), key, 'blanket');
      pn.add(box(0.17, 0.01, 0.21), chain(SM, T(0, 0.005, 0)), key, 'ti');
      var HM = chain(SM, T(0, 0.12, 0.05), Rx(-PI / 2));
      pn.add(lathe([[0, 0], [0.05, 0], [0.05, 0.03], [0.058, 0.035], [0.058, 0.05], [0.045, 0.058], [0.02, 0.07], [0, 0.07]], 28, true), HM, key, 'ti');
      pn.add(ringG(0.0505, 0.058, 0.036, 0.046, 28), HM, key, 'lens');
      pn.add(box(0.12, 0.05, 0.05), chain(SM, T(0, 0.145, -0.05)), key, 'black');
    }
    span(panels[0], 0, 'spanA');
    span(panels[4], 4, 'spanB');

    // fan-beam antennas on flats 2 and 5
    [2, 5].forEach(function (k2) {
      var FM = flatM(k2, 0.12, -0.02, 0.01);
      panels[k2].add(box(0.07, 0.04, 0.44), chain(FM, T(0, 0.06, 0)), 'antennas', 'waveguide');
      panels[k2].add(box(0.03, 0.04, 0.03), chain(FM, T(0, 0.02, 0.17)), 'antennas', 'ti');
      panels[k2].add(box(0.03, 0.04, 0.03), chain(FM, T(0, 0.02, -0.17)), 'antennas', 'ti');
      panels[k2].add(cyl(0.012, 0, 0.05, 12), chain(FM, T(0, 0.06, -0.22), Rx(PI)), 'antennas', 'copper');
    });
    // umbilical connector plate on flat 3
    var UM = flatM(3, -0.1, -0.3, 0.01);
    panels[3].add(box(0.14, 0.01, 0.10), chain(UM, T(0, 0.005, 0)), 'bus', 'ti');
    [-0.035, 0.035].forEach(function (x) { panels[3].add(cyl(0.02, 0, 0.03, 16), chain(UM, T(x, 0.01, 0), Rx(-PI / 2)), 'bus', 'copper'); });
    // gold-blanketed electronics radiator on flat 3
    panels[3].add(box(0.22, 0.008, 0.30), flatM(3, 0.1, 0.12, 0.01), 'avionics', 'mliGold');

    /* --- inside the bus (seen when it comes apart) --- */
    var inner = asm('inside');
    inner.add(sphere(0.23, 32), T(0, 0, -0.08), 'tank', 'ti');
    inner.add(ringG(0.228, 0.245, -0.095, -0.065, 40), I, 'tank', 'ti');
    inner.add(tube(bend([[0, 0, 0.15], [0, 0, 0.24], [0.12, 0.1, 0.30], [0.2, 0.12, BUS_Z1]], 0.05), 0.008, 8), I, 'tank', 'ti');
    for (var tl = 0; tl < 4; tl++) {
      var ta = tl * PI / 2, t0 = polar(0.236, ta, -0.08), t1 = polar(0.40, ta, BUS_Z0);
      inner.add(tube([t0, t1], 0.012, 8), I, 'tank', 'cfrp');
    }
    for (var w = 0; w < 4; w++) {
      var wa = w * PI / 2 + PI / 4;
      var wc = polar(0.31, wa, -0.36), wd = [Math.cos(wa) * 0.57, Math.sin(wa) * 0.57, 0.82];
      var WM = along(wc, wd);
      inner.add(lathe([[0, -0.035], [0.08, -0.035], [0.085, -0.03], [0.085, 0.03], [0.08, 0.035], [0, 0.035]], 32), WM, 'wheels', 'alu');
      inner.add(ringG(0.04, 0.072, 0.035, 0.04, 32), WM, 'wheels', 'black');
      inner.add(cyl(0.03, 0.035, 0.05, 20), WM, 'wheels', 'ti');
      inner.add(box(0.06, 0.12, 0.012), chain(WM, T(0, 0, -0.04)), 'wheels', 'ti');
    }
    function boxIn(ang, r, z, sx, sy, sz, key, mat) {
      var M2 = chain(T(r * Math.cos(ang), r * Math.sin(ang), z), Rz(ang));
      inner.add(box(sx, sy, sz), M2, key, mat);
      return M2;
    }
    [90, 330].forEach(function (d) {
      var Mb = boxIn(d * PI / 180, 0.40, 0.16, 0.08, 0.26, 0.2, 'avionics', 'alu');
      for (var r2 = 0; r2 < 5; r2++) inner.add(box(0.006, 0.24, 0.006), chain(Mb, T(-0.043, 0, -0.08 + r2 * 0.04)), 'avionics', 'black');
      inner.add(cyl(0.012, 0, 0.02, 12), chain(Mb, T(-0.04, 0.08, 0.06), Ry(-PI / 2)), 'avionics', 'copper');
      inner.add(cyl(0.012, 0, 0.02, 12), chain(Mb, T(-0.04, -0.08, 0.06), Ry(-PI / 2)), 'avionics', 'copper');
    });
    boxIn(30 * PI / 180, 0.40, 0.18, 0.08, 0.22, 0.16, 'avionics', 'alu');
    var Bt = boxIn(210 * PI / 180, 0.39, 0.12, 0.09, 0.26, 0.22, 'battery', 'black');
    for (var cl = 0; cl < 6; cl++) {
      inner.add(cyl(0.017, 0, 0.012, 14), chain(Bt, T(-0.046, -0.1 + cl * 0.04, 0.05), Ry(-PI / 2)), 'battery', 'ti');
      inner.add(cyl(0.017, 0, 0.012, 14), chain(Bt, T(-0.046, -0.1 + cl * 0.04, -0.03), Ry(-PI / 2)), 'battery', 'ti');
    }
    // cooling: accumulator and two pumps under the deck
    var acc = polar(0.36, 150 * PI / 180, 0.08);
    inner.add(lathe([[0, 0], [0.04, 0.005], [0.05, 0.03], [0.05, 0.19], [0.04, 0.215], [0, 0.22]], 24, true), T(acc[0], acc[1], acc[2]), 'coolant', 'ti');
    [-0.09, 0.09].forEach(function (o, i2) {
      var pp = polar(0.37, (150 * PI / 180) + o * 3, 0.0);
      inner.add(cyl(0.032, 0, 0.07, 18), T(pp[0], pp[1], pp[2]), 'coolant', 'alu');
      inner.add(cyl(0.022, 0.07, 0.1, 18), T(pp[0], pp[1], pp[2]), 'coolant', 'black');
      inner.add(tube(bend([[pp[0], pp[1], 0.1], [pp[0], pp[1], 0.2 + i2 * 0.02], [acc[0], acc[1], 0.2 + i2 * 0.02]], 0.03), 0.007, 8), I, 'coolant', 'ti');
    });

    /* --- radiators: four panels on the top deck, in the shadow --- */
    [0, 2, 3, 5].forEach(function (k3, i3) {
      var na2 = (30 + 60 * k3) * PI / 180;
      var rd = asm('rad' + k3, { explode: [Math.cos(na2) * 0.35, Math.sin(na2) * 0.35, 0.15], delay: 0.1 + i3 * 0.04 });
      var RM = flatM(k3, 0, DECK + 0.30, -0.08);
      rd.add(box(0.42, 0.018, 0.50), RM, 'radiators', 'rad');
      rd.add(box(0.44, 0.024, 0.014), chain(RM, T(0, 0, 0.257)), 'radiators', 'alu');
      rd.add(box(0.44, 0.024, 0.014), chain(RM, T(0, 0, -0.257)), 'radiators', 'alu');
      rd.add(box(0.012, 0.024, 0.50), chain(RM, T(0.214, 0, 0)), 'radiators', 'alu');
      rd.add(box(0.012, 0.024, 0.50), chain(RM, T(-0.214, 0, 0)), 'radiators', 'alu');
      var serp = [], y0 = 0.016;
      for (var row = 0; row < 6; row++) {
        var zz = 0.21 - row * 0.084, xa = row % 2 ? 0.175 : -0.175;
        serp.push([xa, y0, zz], [-xa, y0, zz]);
      }
      serp.unshift([-0.175, y0, 0.235]);
      serp.push([0.175, y0, -0.24], [0.175, 0.06, -0.24]);
      rd.add(tube(bend(serp, 0.03, 5), 0.007, 8), RM, 'radiators', 'ti');
      for (var cp2 = 0; cp2 < 3; cp2++) rd.add(box(0.016, 0.02, 0.008), chain(RM, T(-0.1 + cp2 * 0.1, 0.02, 0.21 - cp2 * 0.084 * 2 - 0.042)), 'radiators', 'ti');
      [-0.15, 0.15].forEach(function (x) {
        rd.add(box(0.035, 0.05, 0.045), chain(RM, T(x, 0, -0.272)), 'radiators', 'ti');
      });
      // manifold drops from the panel into the deck fitting
      rd.add(tube([[0.175, 0.06, -0.24], [0.175, 0.06, -0.298]], 0.008, 8), RM, 'coolant', 'ti');
      rd.add(cyl(0.014, -0.012, 0.0, 12), chain(RM, T(0.175, 0.06, -0.286)), 'coolant', 'ti');
    });

    /* --- yokes, array drives and the coolant lines to the wings --- */
    var yokes = asm('yokes');
    [1, -1].forEach(function (s) {
      var ax = s * BUS_R, hx = s * HINGE_X;
      [-0.1, 0.1].forEach(function (y) {
        yokes.add(tube([[ax, y, HINGE_Z], [s * 0.84, y * 0.6, HINGE_Z]], 0.018, 12), I, 'yoke', 'cfrp');
      });
      yokes.add(box(0.03, 0.26, 0.08), T(s * (BUS_R + 0.015), 0, HINGE_Z), 'yoke', 'ti');
      yokes.add(box(0.12, 0.17, 0.11), T(s * 0.86, 0, HINGE_Z), 'yoke', 'black');
      yokes.add(cyl(0.04, -0.01, 0.07, 20), chain(T(s * 0.86, 0.085, HINGE_Z), Rx(-PI / 2)), 'yoke', 'alu');
      yokes.add(cyl(0.035, 0, 0.02, 20), chain(T(hx, 0.0, HINGE_Z), Rx(-PI / 2), T(0, 0, -0.33)), 'yoke', 'ti');
      // coolant: over the deck edge, down the corner, out along the arm
      [-0.08, 0.08].forEach(function (y) {
        var path = bend([[s * 0.50, y, DECK + 0.012], [s * 0.60, y, DECK + 0.012], [s * 0.60, y, HINGE_Z + 0.08],
          [s * 0.84, y, HINGE_Z + 0.08], [s * 0.84, y, HINGE_Z + 0.04]], 0.035, 6);
        yokes.add(tube(path, 0.007, 8), I, 'coolant', 'ti');
      });
    });
    // deck fittings that the radiator drops plug into, piped to the corner runs
    [0, 2, 3, 5].forEach(function (k4) {
      var Mf = flatM(k4, 0.175, DECK + 0.006, -0.02);
      yokes.add(cyl(0.016, -0.006, 0.006, 12), Mf, 'coolant', 'ti');
      var fp3 = xp(Mf, [0, 0, 0.006]), s3 = fp3[0] > 0 ? 1 : -1, y3 = fp3[1] > 0 ? 0.08 : -0.08;
      yokes.add(tube(bend([[fp3[0], fp3[1], DECK + 0.012], [fp3[0], y3 + (y3 > 0 ? 0.06 : -0.06), DECK + 0.012],
        [s3 * 0.50, y3, DECK + 0.012]], 0.04), 0.007, 8), I, 'coolant', 'ti');
    });

    /* --- solar wings: built in the hinge frame, posed by the orbit --- */
    [1, -1].forEach(function (s) {
      var wing = asm(s > 0 ? 'wingR' : 'wingL', {
        explode: [s * 0.55, 0, 0], delay: 0.2,
        pose: function (st) { return chain(T(s * HINGE_X, 0, HINGE_Z), Rz(s > 0 ? 0 : PI), Ry(st.phi)); }
      });
      wing.add(cyl(0.03, -0.32, 0.32, 20), Rx(-PI / 2), 'yoke', 'ti');
      [-0.25, 0, 0.25].forEach(function (y) { wing.add(box(0.07, 0.04, 0.025), T(0.05, y, 0), 'yoke', 'ti'); });
      wing.add(box(0.90, 0.76, 0.028), T(0.53, 0, 0), 'arrays', 'paint');
      wing.add(box(0.64, 0.74, 0.004), T(0.405, 0, 0.016), 'arrays', 'cells');
      wing.add(box(0.19, 0.74, 0.005), T(0.86, 0, 0.0165), 'array2', 'cells2');
      wing.add(box(0.012, 0.76, 0.034), T(0.735, 0, 0), 'array2', 'ti');
      // frame rails
      wing.add(box(0.90, 0.012, 0.036), T(0.53, 0.384, 0), 'arrays', 'alu');
      wing.add(box(0.90, 0.012, 0.036), T(0.53, -0.384, 0), 'arrays', 'alu');
      wing.add(box(0.012, 0.78, 0.036), T(0.084, 0, 0), 'arrays', 'alu');
      wing.add(box(0.012, 0.78, 0.036), T(0.978, 0, 0), 'arrays', 'alu');
      // platen coolant serpentine on the back of the tip
      var sp2 = [[0.09, 0.30, -0.02], [0.75, 0.30, -0.02]];
      for (var q = 0; q < 5; q++) {
        var yy = 0.30 - q * 0.15, xa2 = q % 2 ? 0.95 : 0.78;
        sp2.push([q % 2 ? 0.78 : 0.95, yy, -0.022], [xa2, yy, -0.022]);
      }
      sp2.push([0.78, -0.30, -0.02], [0.09, -0.30, -0.02]);
      wing.add(tube(bend(sp2, 0.035, 5), 0.0075, 8), I, 'array2', 'ti');
      for (var cl2 = 0; cl2 < 4; cl2++) {
        wing.add(box(0.02, 0.62, 0.006), T(0.25 + cl2 * 0.15, 0, -0.016), 'arrays', 'ti');
      }
    });

    /* --- underside: adapter ring, thrusters, star trackers, mast --- */
    var under = asm('under', { explode: [0, 0, -0.35], delay: 0.08 });
    under.add(lathe([[0.27, FLOOR - 0.10], [0.335, FLOOR - 0.10], [0.335, FLOOR - 0.085], [0.31, FLOOR - 0.085], [0.31, FLOOR], [0.27, FLOOR], [0.27, FLOOR - 0.10]], 48), I, 'adapter', 'alu');
    for (var bo = 0; bo < 24; bo++) {
      var bpp = polar(0.322, bo / 24 * TAU, 0);
      under.add(cyl(0.006, FLOOR - 0.106, FLOOR - 0.10, 8), T(bpp[0], bpp[1], 0), 'adapter', 'ti');
    }
    for (var spg = 0; spg < 4; spg++) {
      var spp = polar(0.29, spg * PI / 2 + PI / 4, 0);
      under.add(cyl(0.012, FLOOR - 0.115, FLOOR - 0.10, 12), T(spp[0], spp[1], 0), 'adapter', 'copper');
    }
    [0, 180, 240, 300].forEach(function (d) {
      var ang = d * PI / 180, tp = polar(0.50, ang, FLOOR - 0.03);
      var TM2 = chain(T(tp[0], tp[1], tp[2]), Rz(ang));
      under.add(box(0.07, 0.10, 0.05), TM2, 'thrusters', 'ti');
      var noz = lathe([[0, 0], [0.008, 0], [0.006, 0.012], [0.006, 0.016], [0.016, 0.045], [0.0145, 0.046], [0.0055, 0.018], [0, 0.018]], 16);
      under.add(noz, chain(TM2, T(0, 0, -0.025), Rx(PI)), 'thrusters', 'niobium');
      under.add(noz, chain(TM2, T(0, 0.05, 0), Rx(-PI / 2)), 'thrusters', 'niobium');
      under.add(noz, chain(TM2, T(0, -0.05, 0), Rx(PI / 2)), 'thrusters', 'niobium');
      under.add(cyl(0.01, 0, 0.03, 10), chain(TM2, T(0.02, 0, 0.025)), 'thrusters', 'black');
    });
    [1, -1].forEach(function (s) {
      var tp2 = [-0.36, s * 0.24, FLOOR - 0.04];
      var dir2 = norm([-0.55, s * 0.35, -0.76]);
      under.add(box(0.09, 0.09, 0.07), T(tp2[0], tp2[1], tp2[2]), 'trackers', 'black');
      var BM = along(add(tp2, scl(dir2, 0.03)), dir2);
      under.add(lathe([[0.03, 0], [0.034, 0], [0.072, 0.13], [0.066, 0.13], [0.03, 0.006]], 28), BM, 'trackers', 'black');
      for (var vv = 1; vv < 4; vv++) under.add(ringG(0.03 + vv * 0.0095, 0.034 + vv * 0.0095, vv * 0.032, vv * 0.032 + 0.003, 28), BM, 'trackers', 'ti');
      under.add(cyl(0.028, -0.002, 0.004, 20), BM, 'trackers', 'lens');
    });
    // low-gain horn
    under.add(lathe([[0, 0], [0.025, 0], [0.025, 0.02], [0.05, 0.08], [0.046, 0.08], [0.02, 0.022], [0, 0.022]], 20), chain(T(0.40, -0.17, FLOOR), Rx(PI)), 'antennas', 'paint');
    // HGA mast and gimbal
    under.add(cyl(0.025, -0.80, FLOOR, 16), T(0, 0.40, 0), 'hga', 'ti');
    under.add(prism(ngon(4, 0.07, PI / 4), FLOOR - 0.02, FLOOR), T(0, 0.40, 0), 'hga', 'ti');
    under.add(cyl(0.035, -0.06, 0.06, 18), chain(T(0, 0.40, -0.82), Ry(PI / 2)), 'hga', 'black');
    // mag boom root bracket
    under.add(box(0.08, 0.08, 0.06), T(0, -0.40, FLOOR - 0.03), 'boom', 'ti');

    /* --- high-gain antenna dish, on its gimbal --- */
    var hga = asm('hga', {
      explode: [0, 0.35, -0.35], delay: 0.15,
      pose: function (st) { return chain(T(0, 0.40, -0.85), Rx(st.hga)); }
    });
    var foc = 0.30 * 0.30 / (4 * 0.07), prof = [];
    for (var pi = 0; pi <= 10; pi++) { var rr = 0.30 * pi / 10; prof.push([rr, -0.02 - rr * rr / (4 * foc)]); }
    prof.push([0.304, -0.088]);
    for (var pj = 10; pj >= 0; pj--) { var r3 = 0.30 * pj / 10; prof.push([r3, -0.008 - r3 * r3 / (4 * foc)]); }
    hga.add(lathe(prof, 40, true), I, 'hga', 'dish');
    for (var rb = 0; rb < 6; rb++) {
      var ra = rb * PI / 3;
      hga.add(box(0.2, 0.008, 0.02), chain(Rz(ra), T(0.11, 0, -0.005), Ry(Math.atan2(0.03, 0.2))), 'hga', 'ti');
    }
    hga.add(cyl(0.05, -0.012, 0.03, 20), I, 'hga', 'ti');
    for (var st2 = 0; st2 < 3; st2++) {
      var sa = st2 * TAU / 3 + PI / 2, rim = polar(0.28, sa, -0.085), fp2 = [0, 0, -foc + 0.03];
      hga.add(tube([rim, add(fp2, scl(norm(sub(rim, fp2)), 0.025))], 0.005, 6), I, 'hga', 'cfrp');
    }
    hga.add(lathe([[0, 0], [0.025, 0], [0.012, 0.05], [0.01, 0.05], [0, 0.05]], 16), T(0, 0, -foc - 0.02), 'hga', 'paint');

    /* --- FIELDS: four whips out past the shield edge --- */
    var whips = asm('whips');
    [45, 135, 225, 315].forEach(function (d) {
      var ang = d * PI / 180, z = SH_Z0 - 0.035;
      var base = polar(0.86, ang, z), dir = [Math.cos(ang), Math.sin(ang), 0];
      var WM2 = chain(T(base[0], base[1], z), Rz(ang));
      whips.add(box(0.14, 0.07, 0.05), WM2, 'whips', 'blanket');
      whips.add(box(0.04, 0.05, 0.01), chain(WM2, T(0, 0, 0.03)), 'whips', 'ti');
      whips.add(cyl(0.013, 0.07, 0.30, 12), chain(WM2, Ry(PI / 2)), 'whips', 'niobium');
      whips.add(lathe([[0.006, 0], [0.04, 0], [0.04, 0.004], [0.006, 0.05]], 20), along(add(base, scl(dir, 0.30)), dir), 'whips', 'niobium');
      whips.add(tube([add(base, scl(dir, 0.30)), add(base, scl(dir, 2.30))], 0.0085, 8, true), I, 'whips', 'niobium');
    });

    /* --- Solar Probe Cup, on an arm that rises past the shield edge --- */
    var spc = asm('spc', { explode: [-0.3, -0.5, 0.5], delay: 0.1 });
    var root = polar(0.45, 255 * PI / 180, DECK);
    var route = bend([[root[0], root[1], DECK + 0.02], [-0.45, -0.78, 0.70], [SPC_P[0], SPC_P[1], 1.0], [SPC_P[0], SPC_P[1], 1.262]], 0.09, 8);
    spc.add(tube(route, 0.018, 12), I, 'spc', 'ti');
    spc.add(prism(ngon(6, 0.04, 0), DECK, DECK + 0.03), T(root[0], root[1], 0), 'spc', 'ti');
    var p1 = [-0.45, -0.78, 0.70], p2 = [SPC_P[0], SPC_P[1], 1.0];
    spc.add(ringG(0.017, 0.026, -0.012, 0.012, 16), along(lerp3(p1, p2, 0.5), sub(p2, p1)), 'spc', 'niobium');
    var CM = T(SPC_P[0], SPC_P[1], 0);
    spc.add(lathe([[0, 1.258], [0.05, 1.258], [0.06, 1.272], [0.06, 1.398], [0, 1.398]], 32), CM, 'spc', 'tzm');
    spc.add(ringG(0.03, 0.09, 1.398, 1.404, 40), CM, 'spc', 'niobium');
    spc.add(ringG(0.046, 0.06, 1.404, 1.44, 32), CM, 'spc', 'tzm');
    spc.add(ringG(0.044, 0.05, 1.432, 1.437, 32), CM, 'spc', 'sapphire');
    spc.add(cyl(0.046, 1.404, 1.436, 32), CM, 'spc', 'grid');
    for (var sw = 0; sw < 4; sw++) {
      var swp = polar(0.055, sw * PI / 2 + PI / 4, 0);
      spc.add(cyl(0.004, 1.40, 1.405, 8), T(SPC_P[0] + swp[0], SPC_P[1] + swp[1], 0), 'spc', 'ti');
    }

    /* --- magnetometer boom, hanging aft in the shadow --- */
    var boom = asm('boom', { explode: [0, 0, -0.7], delay: 0.22 });
    var bx = 0, by = -0.40, bz0 = FLOOR - 0.06, BL = 3.0;
    var seg = [0, 1.0, 2.0, BL];
    for (var sg = 0; sg < 3; sg++) {
      boom.add(cyl(0.02, bz0 - seg[sg + 1] + 0.03, bz0 - seg[sg] - 0.03, 16), T(bx, by, 0), 'boom', 'cfrp');
      if (sg) {
        boom.add(box(0.06, 0.06, 0.08), T(bx, by, bz0 - seg[sg]), 'boom', 'ti');
        boom.add(cyl(0.02, -0.04, 0.04, 14), chain(T(bx + 0.04, by, bz0 - seg[sg]), Ry(PI / 2)), 'boom', 'ti');
      }
    }
    boom.add(box(0.05, 0.05, 0.05), T(bx, by, bz0 - 0.02), 'boom', 'ti');
    boom.add(tube([[bx + 0.032, by, bz0 - 0.05], [bx + 0.032, by, bz0 - BL + 0.05]], 0.006, 6), I, 'boom', 'black');
    for (var clp = 1; clp < 12; clp++) {
      var cz = bz0 - clp * 0.25;
      if (Math.abs(cz - (bz0 - 1)) < 0.06 || Math.abs(cz - (bz0 - 2)) < 0.06) continue;
      boom.add(ringG(0.02, 0.026, cz - 0.008, cz + 0.008, 16), T(bx, by, 0), 'boom', 'ti');
    }
    [[1.9, 'MAGi'], [2.7, 'MAGo']].forEach(function (m) {
      var mz = FLOOR - m[0];
      boom.add(box(0.04, 0.05, 0.03), T(bx - 0.04, by, mz), 'mags', 'ti');
      boom.add(box(0.075, 0.075, 0.09), T(bx - 0.095, by, mz), 'mags', 'blanket');
      boom.add(cyl(0.02, 0.045, 0.055, 16), T(bx - 0.095, by, mz), 'mags', 'blanket');
    });
    var scz = FLOOR - 2.35;
    boom.add(box(0.05, 0.04, 0.03), T(bx, by + 0.04, scz), 'scm', 'ti');
    boom.add(cyl(0.016, -0.06, 0.06, 14), chain(T(bx, by + 0.12, scz), Ry(PI / 2)), 'scm', 'black');
    boom.add(cyl(0.016, -0.06, 0.06, 14), chain(T(bx, by + 0.12, scz), Rx(PI / 2)), 'scm', 'black');
    boom.add(cyl(0.016, -0.06, 0.06, 14), T(bx, by + 0.12, scz), 'scm', 'black');
    var v5z = FLOOR - 1.45;
    boom.add(box(0.05, 0.04, 0.05), T(bx, by - 0.045, v5z), 'v5', 'blanket');
    boom.add(tube([[bx, by - 0.065, v5z], [bx, by - 0.30, v5z]], 0.005, 6, true), I, 'v5', 'niobium');
    boom.add(lathe([[0, 0], [0.012, 0], [0.012, 0.03], [0, 0.03]], 12), T(bx, by, bz0 - BL), 'boom', 'ti');

    return asms;
  }

  window.PSP_MODEL = { orbitAt: orbitAt, PARTS: PARTS, PART: PART, GROUPS: GROUPS, build: build,
    MAT_A: MAT_A, MAT_B: MAT_B, NM: MAT_A.length / 4,
    math: { m4: m4, mul: mul, chain: chain, T: T, S: S, Rx: Rx, Ry: Ry, Rz: Rz, persp: persp, ortho: ortho,
      lookAt: lookAt, invert: invert, xp: xp, norm: norm, cross: cross, dot: dot, sub: sub, add: add, scl: scl,
      clamp: clamp, smooth01: smooth01, easeIO: easeIO },
    consts: { SH_R: SH_R, SH_CH: SH_CH, SH_Z0: SH_Z0, SH_Z1: SH_Z1, A: A, ECC: ECC, RP: RP, RA: RA, AU: AU, RSUN: RSUN,
      PERIOD: PERIOD, hexPts: hexPts }
  };
})();
