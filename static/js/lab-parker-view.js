/* Lab: Parker Solar Probe, the renderer and the card UI.
 * The model, the parts and the orbit live in lab-parker.js (window.PSP_MODEL).
 */
(function () {
  'use strict';

  var MODEL = window.PSP_MODEL;
  if (!MODEL) return;
  var m = MODEL.math, C = MODEL.consts, PI = Math.PI, TAU = PI * 2;

  /* ---------- shaders ------------------------------------------------------ */

  var COMMON = [
    'float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }',
    'float h13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }',
    'float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);',
    '  return mix(mix(h12(i), h12(i + vec2(1, 0)), f.x), mix(h12(i + vec2(0, 1)), h12(i + vec2(1, 1)), f.x), f.y); }',
    'vec3 tonemap(vec3 x){ x = x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14); return pow(clamp(x, 0., 1.), vec3(1. / 2.2)); }'
  ].join('\n');

  var MESH_VS = [
    '#version 300 es',
    'layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aU; layout(location=3) in vec2 aI;',
    'uniform mat4 uM, uVP;',
    'out vec3 vW; out vec3 vN; out vec2 vU; out float vL; flat out vec2 vI;',
    'void main(){ vec4 w = uM * vec4(aP, 1.); vW = w.xyz; vN = mat3(uM) * aN; vU = aU; vL = aP.z; vI = aI; gl_Position = uVP * w; }'
  ].join('\n');

  var SHADOW_VS = [
    '#version 300 es',
    'layout(location=0) in vec3 aP;',
    'uniform mat4 uM, uVP;',
    'void main(){ gl_Position = uVP * uM * vec4(aP, 1.); }'
  ].join('\n');
  var SHADOW_FS = '#version 300 es\nprecision mediump float; out vec4 o; void main(){ o = vec4(1); }';

  function meshFS(nm) {
    return [
      '#version 300 es',
      'precision highp float;',
      'in vec3 vW; in vec3 vN; in vec2 vU; in float vL; flat in vec2 vI;',
      'uniform vec4 uMA[' + nm + ']; uniform vec4 uMB[' + nm + '];',
      'uniform vec3 uCam, uSun, uFill, uHeat;',
      'uniform float uSunTan, uSunI; uniform vec2 uShZ;',
      'uniform sampler2D uSh; uniform mat4 uSVP; uniform float uSRange, uSSpan;',
      'layout(location=0) out vec4 oC; layout(location=1) out vec4 oI;',
      COMMON,
      'vec2 vogel(int i, int n, float r){ float a = float(i) * 2.39996 + r; float k = sqrt((float(i) + .5) / float(n)); return vec2(cos(a), sin(a)) * k; }',
      // Penumbra as wide as the Sun: a blocker search, then a PCF whose radius is
      // the receiver's distance behind the blocker times the Sun's angular radius.
      'float shadow(vec3 wp, vec3 n){',
      '  vec4 s = uSVP * vec4(wp + n * 0.01 + uSun * 0.004, 1.); vec3 c = s.xyz / s.w * .5 + .5;',
      '  if (c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. || c.z > 1.) return 1.;',
      '  float rot = h12(gl_FragCoord.xy) * 6.2832;',
      '  float search = clamp(uSunTan * 5. / uSSpan, 1.5 / 2048., 0.08);',
      '  float sum = 0., cnt = 0.;',
      '  for (int i = 0; i < 12; i++){ float d = texture(uSh, c.xy + vogel(i, 12, rot) * search).r; if (d < c.z - 0.0004){ sum += d; cnt += 1.; } }',
      '  if (cnt < .5) return 1.;',
      '  float dz = (c.z - sum / cnt) * uSRange;',
      '  float pen = max(dz * uSunTan / uSSpan, 1.2 / 2048.);',
      '  float lit = 0.;',
      '  for (int i = 0; i < 16; i++){ float d = texture(uSh, c.xy + vogel(i, 16, rot + 1.7) * pen).r; lit += d < c.z - 0.0004 ? 0. : 1.; }',
      '  return lit / 16.;',
      '}',
      'vec2 oct(vec3 n){ n /= abs(n.x) + abs(n.y) + abs(n.z); vec2 o = n.z >= 0. ? n.xy : (1. - abs(n.yx)) * vec2(n.x >= 0. ? 1. : -1., n.y >= 0. ? 1. : -1.); return o * .5 + .5; }',
      // anti-aliased line coverage that settles to its average (2w) when the
      // pattern gets finer than a pixel, instead of turning to solid line
      'float lines(float x, float w){ float d = .5 - abs(fract(x) - .5); float fw = fwidth(x); float l = 1. - smoothstep(w - fw * .5, w + fw * .5, d); return mix(l, 2. * w, smoothstep(.25, .6, fw)); }',
      'void main(){',
      '  int mi = int(vI.y + .5);',
      '  vec4 A = uMA[mi], B = uMB[mi];',
      '  vec3 alb = A.rgb; float metal = A.a, rough = B.x, emis = B.z; int pat = int(B.y + .5);',
      '  vec3 N = normalize(vN), V = normalize(uCam - vW);',
      '  if (dot(N, V) < 0.) N = -N;',
      '  vec2 uv = vU;',
      '  if (pat == 1){',              // solar cells with silver gaps and fingers
      '    vec2 g = uv / vec2(0.04, 0.062); vec2 id = floor(g);',
      '    float gap = max(lines(g.x, .05), lines(g.y, .05));',
      '    float fing = lines(g.y * 9., .03) * .35;',
      '    alb = mix(alb * (0.8 + 0.4 * h12(id)), vec3(.55, .57, .6), max(gap, fing));',
      '    rough = mix(rough, .5, gap);',
      '  } else if (pat == 2){',       // quilted multilayer insulation
      '    float cr = vnoise(uv * 18.) * .6 + vnoise(uv * 55.) * .4;',
      '    alb *= .75 + .5 * cr;',
      '    vec2 g = fract(uv / 0.1) - .5; float st = 1. - smoothstep(.035, .06, length(g));',
      '    alb *= 1. - .5 * st;',
      '  } else if (pat == 3){',       // radiator fins
      '    alb *= .8 + .35 * lines(uv.x / 0.022, .12);',
      '  } else if (pat == 4){',       // tungsten grid
      '    alb = mix(vec3(.03), alb, max(lines(uv.x / .006, .12), lines(uv.y / .006, .12)));',
      '  } else if (pat == 5){',       // EPI-Lo apertures
      '    vec2 g = fract(uv / 0.022) - .5; alb *= mix(.15, 1., smoothstep(.16, .24, length(g)));',
      '  } else if (pat == 6){',       // carbon foam
      '    float f = vnoise(uv * 140.) * .5 + vnoise(uv * 40.) * .5; alb *= .65 + .6 * f;',
      '  } else if (pat == 7){',       // dish panels
      '    alb *= 1. - .12 * lines(length(uv) / 0.05, .02);',
      '  } else if (pat == 8){',       // slotted waveguide
      '    vec2 g = fract(uv / vec2(0.02, 0.05)) - .5; alb *= mix(.25, 1., smoothstep(.1, .14, abs(g.x)) + smoothstep(.35, .4, abs(g.y)));',
      '  } else if (pat == 9){',       // woven composite
      '    vec2 g = uv / 0.012; float w = step(.5, fract(floor(g.x) * .5 + floor(g.y) * .5));',
      '    alb *= .9 + .15 * w * (.5 + .5 * sin(g.x * 6.2832));',
      '  } else if (pat == 10){',      // sprayed alumina: mottled, with faint spray passes
      '    float f = vnoise(uv * 9.) * .5 + vnoise(uv * 31.) * .3 + vnoise(uv * 120.) * .2;',
      '    alb *= .86 + .14 * f + .03 * sin(uv.y * 26. + vnoise(uv * 3.) * 4.);',
      '  }',
      '  float ndl = max(dot(N, uSun), 0.);',
      '  float sh = ndl > 0. ? shadow(vW, N) : 0.;',
      '  float shin = mix(6., 500., pow(1. - rough, 2.));',
      '  vec3 F0 = mix(vec3(.04), alb, metal);',
      '  vec3 diff = alb * (1. - metal);',
      '  vec3 H = normalize(uSun + V);',
      '  vec3 sunC = vec3(1., .96, .9) * uSunI;',
      '  vec3 col = (diff * ndl + F0 * pow(max(dot(N, H), 0.), shin) * (shin + 8.) / 40. * ndl) * sunC * sh;',
      // soft fill from the viewer's upper side, cool, so the shadowed bus still reads
      '  float nf = dot(N, uFill);',
      '  vec3 Hf = normalize(uFill + V);',
      '  col += (diff * (.5 + .5 * nf) * .34 + F0 * pow(max(dot(N, Hf), 0.), shin * .5) * .25) * vec3(.72, .8, 1.);',
      '  vec3 R = reflect(-V, N);',
      '  col += F0 * metal * (vec3(.03, .035, .045) + vec3(.6, .5, .35) * pow(max(dot(R, uSun), 0.), 8.) * .5 * (.3 + .7 * sh));',
      '  col += diff * .025;',
      // heat glow: the shield runs hot at the front and cools through its thickness
      '  if (B.w > .5) emis *= pow(smoothstep(uShZ.x, uShZ.y, vL), 2.);',
      '  col += uHeat * emis;',
      '  oC = vec4(tonemap(col) + (h12(gl_FragCoord.xy) - .5) / 255., 1.);',
      '  oI = vec4(vI.x / 255., 0., oct(N));',
      '}'
    ].join('\n');
  }

  var QUAD_VS = [
    '#version 300 es',
    'const vec2 P[3] = vec2[3](vec2(-1, -1), vec2(3, -1), vec2(-1, 3));',
    'out vec2 vP;',
    'void main(){ vP = P[gl_VertexID]; gl_Position = vec4(vP, 0, 1); }'
  ].join('\n');

  // Stars, the Sun at its true angular size, limb darkening, granulation and a
  // streamered corona. Written into both targets (id 0 = empty space).
  var BG_FS = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vP;',
    'uniform mat4 uIVP; uniform vec3 uCam, uSun; uniform float uSunR, uTime;',
    'layout(location=0) out vec4 oC; layout(location=1) out vec4 oI;',
    COMMON,
    'vec3 stars(vec3 d){',
    '  vec3 c = vec3(0);',
    '  for (int l = 0; l < 3; l++){',
    '    float sc = 60. + float(l) * 70.;',
    '    vec3 q = d * sc, id = floor(q), f = fract(q) - .5;',
    '    float h = h13(id + float(l) * 17.1);',
    '    if (h > .93){',
    '      vec3 o = vec3(h13(id + 1.3), h13(id + 2.7), h13(id + 4.1)) - .5;',
    '      float r = length(f - o * .5);',
    '      float b = pow((h - .93) / .07, 3.) * smoothstep(.09, 0., r);',
    '      c += b * mix(vec3(.75, .82, 1.), vec3(1., .85, .7), h13(id + 9.)) * 1.6;',
    '    }',
    '  }',
    '  return c;',
    '}',
    'void main(){',
    '  vec4 a = uIVP * vec4(vP, 1., 1.); vec3 d = normalize(a.xyz / a.w - uCam);',
    '  float ang = acos(clamp(dot(d, uSun), -1., 1.));',
    '  vec3 e1 = normalize(cross(uSun, vec3(0, 1, 0.001))), e2 = cross(uSun, e1);',
    '  float phi = atan(dot(d, e2), dot(d, e1));',
    '  float x = ang / uSunR;',
    '  vec3 col = vec3(.003, .004, .007) + stars(d) * smoothstep(1., 30., x);',
    // corona: K-corona falloff with streamers, continuous into the limb
    '  float xc = max(x, 1.);',
    '  float st = .45 + .55 * (vnoise(vec2(phi * 3.2, 0.)) * .65 + vnoise(vec2(phi * 9., 3.)) * .35);',
    '  col += vec3(1., .88, .7) * (pow(xc, -3.5) * .9 * st + pow(xc, -9.) * 3.);',
    '  col += vec3(1., .8, .6) * .015 * exp(-ang * 4.);',
    // the disc: limb darkening and slow granulation, anti-aliased at the limb
    '  float mu = sqrt(max(0., 1. - x * x));',
    '  float gran = vnoise(vec2(phi * 40., x * 25.) + uTime * .05) * .5 + vnoise(vec2(phi * 90., x * 60.)) * .5;',
    '  vec3 disc = vec3(1., .9, .76) * (1. - .62 * (1. - mu)) * (.9 + .12 * gran) * 14.;',
    '  float fw = max(fwidth(x), 1e-4);',
    '  col = mix(col, disc, 1. - smoothstep(1. - fw, 1. + fw, x));',
    '  oC = vec4(tonemap(col) + (h12(gl_FragCoord.xy) - .5) / 255., 1.);',
    '  oI = vec4(0., 0., .5, .5);',
    '}'
  ].join('\n');

  // Solar wind: streaks blowing from the Sun, slanted by the probe's own speed.
  var WIND_VS = [
    '#version 300 es',
    'layout(location=0) in vec4 aS; layout(location=1) in float aE;',
    'uniform mat4 uVP; uniform vec3 uCtr, uDir; uniform float uT, uLen;',
    'out float vA;',
    'void main(){',
    '  float span = 10.;',
    '  vec3 p = (aS.xyz - .5) * span + uDir * (uT + aS.w * span);',
    '  p = mod(p + span * .5, span) - span * .5;',
    '  vA = (1. - smoothstep(3.2, 5., length(p))) * (1. - aE);',
    '  p += uCtr - uDir * uLen * aE;',
    '  gl_Position = uVP * vec4(p, 1.);',
    '}'
  ].join('\n');
  var WIND_FS = [
    '#version 300 es',
    'precision mediump float;',
    'in float vA; uniform vec3 uCol; layout(location=0) out vec4 oC;',
    'void main(){ oC = vec4(uCol * vA, 1.); }'
  ].join('\n');

  // The umbra: the hexagonal cone of full shadow behind the shield.
  var UMBRA_VS = [
    '#version 300 es',
    'layout(location=0) in vec3 aH;',
    'uniform mat4 uVP; uniform float uR, uZ, uL, uTan;',
    'out float vT; out vec3 vW;',
    'void main(){',
    '  float k = max(0., 1. - aH.z * uL * uTan / uR);',
    '  vec3 p = vec3(aH.xy * uR * k, uZ - aH.z * uL);',
    '  vT = aH.z; vW = p;',
    '  gl_Position = uVP * vec4(p, 1.);',
    '}'
  ].join('\n');
  var UMBRA_FS = [
    '#version 300 es',
    'precision highp float;',
    'in float vT; in vec3 vW; uniform vec3 uCol, uCam; uniform float uA; layout(location=0) out vec4 oC;',
    'void main(){',
    '  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));',
    '  float f = 1. - abs(dot(n, normalize(uCam - vW)));',
    '  float a = uA * (.12 + .88 * pow(f, 4.)) * smoothstep(1., .5, vT) * smoothstep(0., .02, vT);',
    '  oC = vec4(uCol * a, 1.);',
    '}'
  ].join('\n');

  // Outline pass at render resolution: ink on part boundaries, creases and
  // silhouettes (on the nearer side only), accent rings on hover/selection.
  var EDGE_FS = [
    '#version 300 es',
    'precision highp float;',
    'uniform sampler2D uC, uI, uD; uniform float uSel, uHov, uN, uF; uniform int uW; uniform vec3 uAcc;',
    'out vec4 o;',
    'float lin(float d){ float z = d * 2. - 1.; return 2. * uN * uF / (uF + uN - z * (uF - uN)); }',
    'vec3 dec(vec2 e){ e = e * 2. - 1.; vec3 n = vec3(e, 1. - abs(e.x) - abs(e.y)); if (n.z < 0.) n.xy = (1. - abs(n.yx)) * vec2(n.x >= 0. ? 1. : -1., n.y >= 0. ? 1. : -1.); return normalize(n); }',
    'float idAt(ivec2 p){ return floor(texelFetch(uI, p, 0).r * 255. + .5); }',
    'void main(){',
    '  ivec2 p = ivec2(gl_FragCoord.xy);',
    '  vec3 c = texelFetch(uC, p, 0).rgb;',
    '  vec4 i0 = texelFetch(uI, p, 0); float id0 = floor(i0.r * 255. + .5);',
    '  float d0 = lin(texelFetch(uD, p, 0).r); vec3 n0 = dec(i0.ba);',
    '  float ink = 0., sel = 0., hov = 0.;',
    '  ivec2 O[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));',
    '  for (int k = 0; k < 4; k++){',
    '    ivec2 q = p + O[k] * uW;',
    '    vec4 ik = texelFetch(uI, q, 0); float idk = floor(ik.r * 255. + .5);',
    '    float dk = lin(texelFetch(uD, q, 0).r);',
    '    if (id0 > .5){',
    '      bool nearer = d0 <= dk + 0.002 * d0;',
    '      if (idk != id0 && nearer) ink = 1.;',
    '      else if (idk == id0){',
    '        if (dk - d0 > 0.012 * d0) ink = 1.;',
    '        else if (dot(n0, dec(ik.ba)) < .7) ink = max(ink, .55);',
    '      }',
    '    }',
    '    ivec2 q2 = p + O[k] * uW * 2;',
    '    float id2 = idAt(q2);',
    '    if (uSel > .5){ if ((id0 == uSel) != (id2 == uSel)) sel = 1.; }',
    '    if (uHov > .5 && uHov != uSel){ if ((id0 == uHov) != (id2 == uHov)) hov = 1.; }',
    '  }',
    '  c *= 1. - .62 * ink;',
    '  if (id0 > .5 && id0 == uSel) c = mix(c, uAcc, .14);',
    '  if (id0 > .5 && id0 == uHov && uHov != uSel) c = mix(c, uAcc, .08);',
    '  c = mix(c, uAcc, sel * .95);',
    '  c = mix(c, uAcc, hov * .55);',
    '  o = vec4(c, 1.);',
    '}'
  ].join('\n');

  var BLIT_FS = [
    '#version 300 es',
    'precision highp float;',
    'uniform sampler2D uT; uniform vec2 uPx;',   // uPx = 1 / canvas size
    'out vec4 o;',
    'void main(){',
    '  vec2 uv = gl_FragCoord.xy * uPx;',
    '  vec2 d = uPx * .25;',
    '  o = (texture(uT, uv + vec2(-d.x, -d.y)) + texture(uT, uv + vec2(d.x, -d.y)) + texture(uT, uv + vec2(-d.x, d.y)) + texture(uT, uv + vec2(d.x, d.y))) * .25;',
    '}'
  ].join('\n');

  /* ---------- GL helpers --------------------------------------------------- */

  function compile(gl, vs, fs) {
    function sh(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src);
      return s;
    }
    var p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) {
      var info = gl.getActiveUniform(p, i), name = info.name.replace(/\[0\]$/, '');
      u[name] = gl.getUniformLocation(p, info.name);
    }
    return { p: p, u: u };
  }

  function tex(gl, w, h, ifmt, fmt, type, filter) {
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  function hexToLin(h) {
    h = (h || '').trim();
    var m3 = /^#?([0-9a-f]{6})$/i.exec(h);
    if (!m3) return [1, 0.69, 0];
    var n = parseInt(m3[1], 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }

  /* ---------- the card ----------------------------------------------------- */

  window.labParker = function (card, lab) {
    var stage = card.querySelector('.psp-stage');
    var canvas = stage.querySelector('canvas');
    var tip = stage.querySelector('[data-tip]');
    var readout = card.querySelector('[data-readout]');
    var detail = card.querySelector('[data-detail]');
    var index = card.querySelector('[data-index]');
    var slider = card.querySelector('[data-day]');
    var dayOut = card.querySelector('[data-day-out]');
    var orbitSvg = card.querySelector('[data-orbit]');
    var reduce = lab.reduceMotion;

    var PARTS = MODEL.PARTS;
    var HOME = { yaw: -0.62, pitch: -0.06, dist: 8.6, ctr: [0, 0, 0.1] };
    var state = {
      sel: 0, hov: 0,
      yaw: HOME.yaw, pitch: HOME.pitch, dist: HOME.dist, ctr: HOME.ctr.slice(),
      yawT: HOME.yaw, pitchT: HOME.pitch, distT: HOME.dist, ctrT: HOME.ctr.slice(),
      spin: 0, idle: 0, explode: 0, explodeT: 0, umbra: false, umbraA: 0,
      live: true, playing: false, simT: Date.now() / 1000,
      phi: 0, hga: 1.0, tour: -1, tourT: 0, time: 0
    };
    var orbit = MODEL.orbitAt(state.simT);
    state.phi = orbit.phi;
    state.hga = orbit.encounter ? 0 : 1.0;

    buildIndex();
    buildOrbitSvg();
    showPart(0);

    var gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: true, powerPreference: 'high-performance' });
    if (!gl) {
      stage.classList.add('psp-nogl');
      var msg = document.createElement('p');
      msg.className = 'psp-fallback';
      msg.textContent = 'This model needs WebGL2, which this browser has turned off. The parts list still works.';
      stage.appendChild(msg);
      wireControls(null);
      updateReadout();
      return;
    }

    /* --- GPU resources --- */
    var NM = MODEL.NM;
    var progMesh = compile(gl, MESH_VS, meshFS(NM));
    var progShadow = compile(gl, SHADOW_VS, SHADOW_FS);
    var progBg = compile(gl, QUAD_VS, BG_FS);
    var progWind = compile(gl, WIND_VS, WIND_FS);
    var progUmbra = compile(gl, UMBRA_VS, UMBRA_FS);
    var progEdge = compile(gl, QUAD_VS, EDGE_FS);
    var progBlit = compile(gl, QUAD_VS, BLIT_FS);
    var emptyVao = gl.createVertexArray();

    var asms = MODEL.build();
    asms.forEach(function (a) {
      var g = a.g;
      a.vao = gl.createVertexArray();
      gl.bindVertexArray(a.vao);
      function attr(loc, data, size) {
        var b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      }
      attr(0, g.p, 3); attr(1, g.n, 3); attr(2, g.u, 2); attr(3, a.ids, 2);
      var ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(g.i), gl.STATIC_DRAW);
      a.count = g.i.length;
      a.g = null;
    });
    gl.bindVertexArray(null);

    // solar wind streaks
    var WN = 360, windVao = gl.createVertexArray();
    (function () {
      var seed = [], end = [];
      for (var i = 0; i < WN; i++) {
        var s = [Math.random(), Math.random(), Math.random(), Math.random()];
        seed.push.apply(seed, s); seed.push.apply(seed, s);
        end.push(0, 1);
      }
      gl.bindVertexArray(windVao);
      var b1 = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b1);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(seed), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
      var b2 = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b2);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(end), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
    })();

    // umbra cone: shield outline, front ring (t=0) to back ring (t=1)
    var umbraVao = gl.createVertexArray(), umbraCount;
    (function () {
      var hp = C.hexPts(1, 0, C.SH_CH / C.SH_R), v = [], idx = [], n = hp.length;
      hp.forEach(function (p) { v.push(p[0], p[1], 0); });
      hp.forEach(function (p) { v.push(p[0], p[1], 1); });
      for (var k = 0; k < n; k++) {
        var a = k, b = (k + 1) % n;
        idx.push(a, b, n + b, a, n + b, n + a);
      }
      gl.bindVertexArray(umbraVao);
      var b1 = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b1);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      var ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
      umbraCount = idx.length;
      gl.bindVertexArray(null);
    })();

    // shadow map, looking down the Sun line
    var SM = 2048, SH_HALF = 3.4, SH_NEAR = 0.1, SH_FAR = 10;
    var shadowTex = tex(gl, SM, SM, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST);
    var shadowFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowTex, 0);
    var shadowVP = m.mul(m.ortho(-SH_HALF, SH_HALF, -SH_HALF, SH_HALF, SH_NEAR, SH_FAR), m.lookAt([0, 0, 5], [0, 0, 0], [0, 1, 0]));
    var shadowDirty = true;

    var fb = { w: 0, h: 0 };
    function resize() {
      var r = stage.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      var cw = Math.max(1, Math.round(r.width * dpr)), ch = Math.max(1, Math.round(r.height * dpr));
      canvas.width = cw; canvas.height = ch;
      var ss = Math.min(1.5, Math.sqrt(4.5e6 / (cw * ch)));
      var w = Math.max(1, Math.round(cw * ss)), h = Math.max(1, Math.round(ch * ss));
      if (w === fb.w && h === fb.h) return;
      if (fb.fbo) {
        [fb.color, fb.info, fb.depth, fb.post].forEach(function (t) { gl.deleteTexture(t); });
        gl.deleteFramebuffer(fb.fbo); gl.deleteFramebuffer(fb.postFbo);
      }
      fb.w = w; fb.h = h; fb.dpr = dpr * ss;
      fb.color = tex(gl, w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST);
      fb.info = tex(gl, w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST);
      fb.depth = tex(gl, w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST);
      fb.post = tex(gl, w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
      fb.fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fb.color, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, fb.info, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, fb.depth, 0);
      fb.postFbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb.postFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fb.post, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    // Narrow stages see less across, so the home view backs off to keep the
    // whips and wings in frame.
    function fitHome() {
      var asp = fb.w / fb.h, d = 8.6 * Math.max(1, 1.5 / asp);
      var was = Math.abs(state.distT - HOME.dist) < 1e-6;
      HOME.dist = d;
      if (was) state.distT = d;
    }
    resize();
    fitHome();
    state.dist = state.distT;
    lab.resizers.push(function () { resize(); fitHome(); dirty = true; });

    var accent = [1, 0.69, 0], accentStamp = 0;
    function readAccent() {
      var a = lab.palette().accent;
      if (a !== accentStamp) { accentStamp = a; accent = hexToLin(a); dirty = true; }
    }

    /* --- per-frame pose of every assembly --- */
    var maxDelay = asms.reduce(function (d, a) { return Math.max(d, a.delay); }, 0);
    function poseAll() {
      var x = state.explode;
      asms.forEach(function (a) {
        var t = m.easeIO((x * (1 + maxDelay) - a.delay));
        var base = a.pose ? a.pose(state) : m.m4();
        a.M = m.mul(m.T(a.explode[0] * t, a.explode[1] * t, a.explode[2] * t), base);
      });
    }

    var view, proj, vp, eye, near = 0.05, far = 80;
    function camera() {
      var cp = Math.cos(state.pitch);
      eye = [state.ctr[0] + state.dist * cp * Math.cos(state.yaw), state.ctr[1] + state.dist * cp * Math.sin(state.yaw),
        state.ctr[2] + state.dist * Math.sin(state.pitch)];
      view = m.lookAt(eye, state.ctr, [0, 0, 1]);
      proj = m.persp(32 * PI / 180, fb.w / fb.h, near, far);
      vp = m.mul(proj, view);
    }

    /* --- drawing --- */
    function drawMeshes(prog, shadowPass) {
      for (var i = 0; i < asms.length; i++) {
        var a = asms[i];
        if (shadowPass && !a.shadow) continue;
        gl.uniformMatrix4fv(prog.u.uM, false, a.M);
        gl.bindVertexArray(a.vao);
        gl.drawElements(gl.TRIANGLES, a.count, gl.UNSIGNED_INT, 0);
      }
    }

    function render() {
      readAccent();
      poseAll();
      camera();
      var sunTan = Math.tan(orbit.sunRad);

      if (shadowDirty) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
        gl.viewport(0, 0, SM, SM);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.useProgram(progShadow.p);
        gl.uniformMatrix4fv(progShadow.u.uVP, false, shadowVP);
        drawMeshes(progShadow, true);
        shadowDirty = false;
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, fb.fbo);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      gl.viewport(0, 0, fb.w, fb.h);

      // space and the Sun
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(progBg.p);
      gl.uniformMatrix4fv(progBg.u.uIVP, false, m.invert(vp));
      gl.uniform3fv(progBg.u.uCam, eye);
      gl.uniform3f(progBg.u.uSun, 0, 0, 1);
      gl.uniform1f(progBg.u.uSunR, orbit.sunRad);
      gl.uniform1f(progBg.u.uTime, state.time);
      gl.bindVertexArray(emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // the probe
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LESS);
      gl.useProgram(progMesh.p);
      var u = progMesh.u;
      gl.uniformMatrix4fv(u.uVP, false, vp);
      gl.uniform4fv(u.uMA, MODEL.MAT_A);
      gl.uniform4fv(u.uMB, MODEL.MAT_B);
      gl.uniform3fv(u.uCam, eye);
      gl.uniform3f(u.uSun, 0, 0, 1);
      var fwd = m.norm(m.sub(state.ctr, eye)), right = m.norm(m.cross(fwd, [0, 0, 1])), up = m.cross(right, fwd);
      gl.uniform3fv(u.uFill, m.norm(m.add(m.add(m.scl(fwd, -0.75), m.scl(up, 0.55)), m.scl(right, -0.35))));
      gl.uniform1f(u.uSunTan, sunTan);
      gl.uniform1f(u.uSunI, 2.6 + 0.35 * Math.log10(orbit.suns));
      var heat = heatGlow(orbit.shieldC + 273.15);
      gl.uniform3fv(u.uHeat, heat);
      gl.uniform2f(u.uShZ, C.SH_Z0, C.SH_Z1);
      gl.uniformMatrix4fv(u.uSVP, false, shadowVP);
      gl.uniform1f(u.uSRange, SH_FAR - SH_NEAR);
      gl.uniform1f(u.uSSpan, SH_HALF * 2);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, shadowTex);
      gl.uniform1i(u.uSh, 0);
      drawMeshes(progMesh, false);

      // translucent overlays: colour target only, no depth writes
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      // density goes as 1/r^2: faint near aphelion, a steady sleet at perihelion
      var windA = 0.03 + 0.11 * m.smooth01(Math.log10(orbit.suns) / Math.log10(480));
      if (windA > 0.01) {
        gl.useProgram(progWind.p);
        gl.uniformMatrix4fv(progWind.u.uVP, false, vp);
        gl.uniform3fv(progWind.u.uCtr, state.ctr);
        var wd = m.norm([0, -Math.sin(orbit.aberr), -Math.cos(orbit.aberr)]);
        gl.uniform3fv(progWind.u.uDir, wd);
        gl.uniform1f(progWind.u.uT, (state.time * 1.6) % 10);
        gl.uniform1f(progWind.u.uLen, 0.22);
        gl.uniform3f(progWind.u.uCol, 0.95 * windA, 0.85 * windA, 0.7 * windA);
        gl.bindVertexArray(windVao);
        gl.drawArrays(gl.LINES, 0, WN * 2);
      }
      if (state.umbraA > 0.005) {
        gl.disable(gl.CULL_FACE);
        gl.useProgram(progUmbra.p);
        gl.uniformMatrix4fv(progUmbra.u.uVP, false, vp);
        gl.uniform1f(progUmbra.u.uR, C.SH_R);
        gl.uniform1f(progUmbra.u.uZ, C.SH_Z1);
        gl.uniform1f(progUmbra.u.uTan, sunTan);
        gl.uniform1f(progUmbra.u.uL, Math.min(C.SH_R * 0.87 / sunTan, 7));
        gl.uniform3fv(progUmbra.u.uCol, accent);
        gl.uniform3fv(progUmbra.u.uCam, eye);
        gl.uniform1f(progUmbra.u.uA, 0.26 * state.umbraA);
        gl.bindVertexArray(umbraVao);
        gl.drawElements(gl.TRIANGLES, umbraCount, gl.UNSIGNED_SHORT, 0);
      }
      gl.disable(gl.BLEND);
      gl.depthMask(true);

      // pick under the pointer before the outline pass
      if (pickAt) {
        gl.readBuffer(gl.COLOR_ATTACHMENT1);
        var px = new Uint8Array(4);
        var x = clampI(Math.round(pickAt.x * fb.w), 0, fb.w - 1), y = clampI(Math.round((1 - pickAt.y) * fb.h), 0, fb.h - 1);
        gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        setHover(px[0]);
        pickAt = null;
      }

      // outlines
      gl.disable(gl.DEPTH_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb.postFbo);
      gl.useProgram(progEdge.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fb.color);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fb.info);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, fb.depth);
      gl.uniform1i(progEdge.u.uC, 0); gl.uniform1i(progEdge.u.uI, 1); gl.uniform1i(progEdge.u.uD, 2);
      gl.uniform1f(progEdge.u.uSel, state.sel);
      gl.uniform1f(progEdge.u.uHov, state.hov);
      gl.uniform1f(progEdge.u.uN, near); gl.uniform1f(progEdge.u.uF, far);
      gl.uniform1i(progEdge.u.uW, Math.max(1, Math.round(fb.dpr * 0.75)));
      gl.uniform3fv(progEdge.u.uAcc, accent);
      gl.bindVertexArray(emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // downsample to the canvas
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(progBlit.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fb.post);
      gl.uniform1i(progBlit.u.uT, 0);
      gl.uniform2f(progBlit.u.uPx, 1 / canvas.width, 1 / canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
    }

    function clampI(v, a, b) { return v < a ? a : v > b ? b : v; }

    // Hot carbon's glow, scaled so it only shows well above ~900 K.
    function heatGlow(K) {
      var t = m.smooth01((K - 900) / 800);
      var r = 1, g = m.clamp((K - 800) / 1400, 0, 1) * 0.75, b = m.clamp((K - 1300) / 1600, 0, 1) * 0.45;
      var k = t * t * 0.9;
      return [r * k, g * k, b * k];
    }

    /* --- the frame loop --- */
    var dirty = true, last = 0;
    function follow(cur, target, rate, dt) { return target + (cur - target) * Math.exp(-rate * dt); }

    lab.loop(card, function (dtMs) {
      var dt = dtMs / 1000;
      state.time += reduce ? 0 : dt;
      var moved = false;

      // time and the orbit
      if (state.playing) {
        state.simT += dt * 86400 * 2.2;
        state.live = false;
      } else if (state.live) {
        state.simT = Date.now() / 1000;
      }
      var o = MODEL.orbitAt(state.simT);
      if (o.r !== orbit.r) { orbit = o; moved = true; }
      var phiT = orbit.phi, hgaT = orbit.encounter ? 0 : 1.0;
      var phi0 = state.phi, hga0 = state.hga;
      state.phi = reduce ? phiT : follow(state.phi, phiT, 3, dt);
      state.hga = reduce ? hgaT : follow(state.hga, hgaT, 1.6, dt);
      if (Math.abs(state.phi - phi0) > 1e-5 || Math.abs(state.hga - hga0) > 1e-5) { shadowDirty = true; moved = true; }

      // explode & umbra
      var ex0 = state.explode;
      state.explode = reduce ? state.explodeT : follow(state.explode, state.explodeT, 2.6, dt);
      if (Math.abs(state.explode - state.explodeT) < 1e-4) state.explode = state.explodeT;
      if (state.explode !== ex0) { shadowDirty = true; moved = true; }
      var ua = state.umbraA;
      state.umbraA = follow(state.umbraA, state.umbra ? 1 : 0, 5, dt);
      if (Math.abs(state.umbraA - ua) > 1e-4) moved = true;

      // tour
      if (state.tour >= 0) {
        state.tourT += dt;
        if (state.tourT > 6.5) nextTourStop();
      }

      // camera: idle drift, inertia, then ease toward the targets
      state.idle += dt;
      if (!reduce && state.idle > 8 && state.tour < 0 && !dragging) state.yawT += dt * 0.07;
      if (!dragging && Math.abs(state.spin) > 1e-4) { state.yawT += state.spin * dt; state.spin *= Math.exp(-4 * dt); }
      var keys = ['yaw', 'pitch', 'dist'];
      keys.forEach(function (k) {
        var nv = reduce ? state[k + 'T'] : follow(state[k], state[k + 'T'], 7, dt);
        if (Math.abs(nv - state[k]) > 1e-6) moved = true;
        state[k] = nv;
      });
      for (var c = 0; c < 3; c++) {
        var nc = reduce ? state.ctrT[c] : follow(state.ctr[c], state.ctrT[c], 5, dt);
        if (Math.abs(nc - state.ctr[c]) > 1e-6) moved = true;
        state.ctr[c] = nc;
      }

      var animated = !reduce && (windOn() || state.umbraA > 0.005);
      if (moved || dirty || animated || pickAt) {
        render();
        dirty = false;
      }
      last += dt;
      if (last > 0.25) { last = 0; updateReadout(); updateLive(); updateOrbitSvg(); }
    });

    function windOn() { return true; }

    /* --- interaction --- */
    var pickAt = null, dragging = false, down = null, pointers = {}, pinch = 0, armed = false;
    canvas.tabIndex = 0;

    function rel(e) {
      var r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, px: e.clientX - r.left, py: e.clientY - r.top };
    }
    function touched() { state.idle = 0; if (state.tour >= 0) stopTour(); }

    canvas.addEventListener('pointerdown', function (e) {
      canvas.setPointerCapture(e.pointerId);
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      armed = true;
      touched();
      var ids = Object.keys(pointers);
      if (ids.length === 2) {
        var a = pointers[ids[0]], b = pointers[ids[1]];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
        down = null;
        return;
      }
      down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
      state.spin = 0;
    });
    canvas.addEventListener('pointermove', function (e) {
      var p = rel(e);
      if (pointers[e.pointerId]) {
        var prev = pointers[e.pointerId];
        var dx = e.clientX - prev.x, dy = e.clientY - prev.y;
        pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
        var ids = Object.keys(pointers);
        if (ids.length === 2) {
          var a = pointers[ids[0]], b = pointers[ids[1]], d = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinch) zoomBy(pinch / d);
          pinch = d;
          return;
        }
        if (down && !down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) { down.moved = true; dragging = true; hideTip(); }
        if (dragging) {
          state.yawT -= dx * 0.0075;
          state.pitchT = m.clamp(state.pitchT + dy * 0.0065, -1.45, 1.45);
          state.spin = -dx * 0.0075 / Math.max(1 / 60, 1 / 60) * 0.25;
          touched();
        }
        return;
      }
      pickAt = { x: p.x, y: p.y };
      tipPos = p;
    });
    function release(e) {
      var wasDrag = dragging;
      delete pointers[e.pointerId];
      if (Object.keys(pointers).length < 2) pinch = 0;
      dragging = false;
      if (down && !wasDrag && e.type === 'pointerup') {
        var p = rel(e);
        pickAt = { x: p.x, y: p.y };
        pendingClick = true;
      }
      down = null;
    }
    var pendingClick = false;
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('pointerleave', function () { armed = isFull(); if (!dragging) { setHover(0); hideTip(); } });
    canvas.addEventListener('dblclick', function () { if (state.sel) focusPart(state.sel, true); });
    canvas.addEventListener('wheel', function (e) {
      if (!armed && !isFull()) return;      // let the page scroll until the model is clicked
      e.preventDefault();
      touched();
      zoomBy(Math.exp(e.deltaY * (e.deltaMode ? 0.05 : 0.0012)));
    }, { passive: false });
    canvas.addEventListener('keydown', function (e) {
      var k = e.key, used = true;
      touched();
      if (k === 'ArrowLeft') state.yawT += 0.15;
      else if (k === 'ArrowRight') state.yawT -= 0.15;
      else if (k === 'ArrowUp') state.pitchT = m.clamp(state.pitchT + 0.12, -1.45, 1.45);
      else if (k === 'ArrowDown') state.pitchT = m.clamp(state.pitchT - 0.12, -1.45, 1.45);
      else if (k === '+' || k === '=') zoomBy(0.85);
      else if (k === '-' || k === '_') zoomBy(1.18);
      else if (k === ']' || k === 'n') stepPart(1);
      else if (k === '[' || k === 'p') stepPart(-1);
      else if (k === 'e') toggleExplode();
      else if (k === 'u') toggleUmbra();
      else if (k === 'Enter' && state.sel) focusPart(state.sel, true);
      else used = false;
      if (used) e.preventDefault();
    });

    function isFull() { return card.classList.contains('lab-card--full'); }
    function zoomBy(f) { state.distT = m.clamp(state.distT * f, 1.2, 22); }

    var tipPos = null;
    function setHover(id) {
      if (pendingClick) {
        pendingClick = false;
        selectPart(id, false);
      }
      if (id === state.hov) { placeTip(); return; }
      state.hov = id;
      dirty = true;
      canvas.style.cursor = id ? 'pointer' : 'grab';
      if (id && tipPos && !dragging) {
        tip.textContent = PARTS[id].name;
        tip.hidden = false;
        placeTip();
      } else hideTip();
    }
    function placeTip() {
      if (tip.hidden || !tipPos) return;
      var r = stage.getBoundingClientRect();
      var x = Math.min(tipPos.px + 14, r.width - tip.offsetWidth - 6);
      var y = tipPos.py + 18 > r.height - 30 ? tipPos.py - 30 : tipPos.py + 18;
      tip.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
    }
    function hideTip() { tip.hidden = true; }

    /* --- parts: select, frame, tour --- */
    function partCenter(id) {
      var p = PARTS[id], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      p.boxes.forEach(function (b) {
        for (var i = 0; i < 8; i++) {
          var c = m.xp(b.asm.M, [i & 1 ? b.hi[0] : b.lo[0], i & 2 ? b.hi[1] : b.lo[1], i & 4 ? b.hi[2] : b.lo[2]]);
          for (var k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], c[k]); hi[k] = Math.max(hi[k], c[k]); }
        }
      });
      var ctr = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
      return { c: ctr, r: Math.max(0.15, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2) };
    }
    function focusPart(id, close) {
      var f = partCenter(id);
      state.ctrT = lerpV(state.ctrT, f.c, close ? 1 : 0.65);
      state.distT = m.clamp(close ? f.r * 3.4 + 0.8 : Math.max(state.distT * 0.8, f.r * 3 + 2), 1.4, 12);
      // swing round so the part faces the viewer when it sits on one side
      if (Math.hypot(f.c[0], f.c[1]) > 0.25) {
        var yaw = Math.atan2(f.c[1], f.c[0]);
        state.yawT = nearestAngle(state.yawT, yaw);
      }
    }
    function lerpV(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
    function nearestAngle(cur, target) {
      var d = ((target - cur) % TAU + TAU * 1.5) % TAU - PI;
      return cur + d;
    }
    function selectPart(id, frame) {
      state.sel = id;
      dirty = true;
      showPart(id);
      if (frame && id) focusPart(id, false);
    }
    var order = [];
    MODEL.GROUPS.forEach(function (g) { PARTS.forEach(function (p) { if (p && p.group === g[0]) order.push(p.id); }); });
    function stepPart(dir) {
      var i = order.indexOf(state.sel);
      var n = i < 0 ? (dir > 0 ? 0 : order.length - 1) : (i + dir + order.length) % order.length;
      selectPart(order[n], true);
    }

    // [part, camera pitch]: sun-facing parts are seen from above, the rest from the side or below
    var TOUR = [['tpsCoat', 0.75], ['truss', 0.05], ['whips', 0.35], ['spc', 0.3], ['arrays', 0.55], ['array2', 0.4],
      ['radiators', 0.15], ['wispr', 0.1], ['epilo', 0.0], ['hga', -0.35], ['mags', -0.1], ['sls', -0.25]];
    function startTour() {
      state.tour = 0;
      tourBtn.textContent = 'stop tour';
      showStop();
    }
    function showStop() {
      state.tourT = 0;
      var stop = TOUR[state.tour], p = MODEL.PART[stop[0]];
      selectPart(p.id, false);
      focusPart(p.id, true);
      state.pitchT = stop[1];
      state.distT = Math.max(state.distT, 2.6);
    }
    function nextTourStop() {
      state.tour = (state.tour + 1) % TOUR.length;
      showStop();
    }
    function stopTour() {
      state.tour = -1;
      if (tourBtn) tourBtn.textContent = 'tour';
    }

    /* --- controls --- */
    var tourBtn, explodeBtn, umbraBtn, playBtn;
    function toggleExplode() {
      state.explodeT = state.explodeT ? 0 : 1;
      explodeBtn.textContent = state.explodeT ? 'assemble' : 'explode';
      if (state.explodeT) { state.distT = Math.max(state.distT, 11); state.ctrT = [0, 0, 0.7]; }
      else { state.distT = HOME.dist; state.ctrT = HOME.ctr.slice(); }
      dirty = true;
    }
    function toggleUmbra() {
      state.umbra = !state.umbra;
      umbraBtn.textContent = state.umbra ? 'hide shadow cone' : 'shadow cone';
      dirty = true;
    }
    wireControls(true);

    function wireControls(hasGl) {
      tourBtn = lab.action(card, 'tour', function () { if (state.tour >= 0) stopTour(); else startTour(); });
      explodeBtn = lab.action(card, 'explode', function () { if (hasGl) toggleExplode(); });
      umbraBtn = lab.action(card, 'umbra', function () { if (hasGl) toggleUmbra(); });
      playBtn = lab.action(card, 'play', function () {
        state.playing = !state.playing;
        playBtn.textContent = state.playing ? 'pause orbit' : 'fly the orbit';
        if (state.playing) state.live = false;
      });
      lab.action(card, 'now', function () {
        state.live = true; state.playing = false;
        playBtn.textContent = 'fly the orbit';
      });
      lab.action(card, 'peri', function () {
        state.live = false; state.playing = false;
        playBtn.textContent = 'fly the orbit';
        state.simT = orbit.nextPeri;
      });
      slider.addEventListener('input', function () {
        state.live = false; state.playing = false;
        playBtn.textContent = 'fly the orbit';
        var o = MODEL.orbitAt(state.simT);
        state.simT = state.simT - o.day * 86400 + Number(slider.value) / 1000 * C.PERIOD;
        updateReadout();
      });
      if (!hasGl) return;
    }

    /* --- the side panel --- */
    function buildIndex() {
      index.innerHTML = '';
      MODEL.GROUPS.forEach(function (g) {
        var sec = document.createElement('div');
        sec.className = 'psp-group';
        var h = document.createElement('p');
        h.className = 'psp-group-name';
        h.textContent = g[1];
        sec.appendChild(h);
        var list = document.createElement('div');
        list.className = 'psp-chips';
        PARTS.forEach(function (p) {
          if (!p || p.group !== g[0]) return;
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'psp-chip';
          b.textContent = p.name;
          b.setAttribute('data-part', p.id);
          b.addEventListener('click', function () { stopTour(); state.idle = 0; selectPart(p.id, true); });
          b.addEventListener('mouseenter', function () { if (state.hov !== p.id) { state.hov = p.id; dirty = true; } });
          b.addEventListener('mouseleave', function () { state.hov = 0; dirty = true; });
          list.appendChild(b);
        });
        sec.appendChild(list);
        index.appendChild(sec);
      });
    }

    function showPart(id) {
      Array.prototype.forEach.call(index.querySelectorAll('.psp-chip'), function (b) {
        b.classList.toggle('is-on', Number(b.getAttribute('data-part')) === id);
      });
      var p = PARTS[id];
      if (!p) {
        detail.innerHTML =
          '<p class="psp-eyebrow">parker solar probe · launched 2018</p>' +
          '<h3 class="psp-title">Touching the Sun</h3>' +
          '<p class="psp-text">The fastest object people have built and the closest to the Sun: 6.1 million km from its surface at 191 km/s. ' +
          'Everything that matters hides behind one shield. Click any part, or start the tour.</p>' +
          '<dl class="psp-specs" data-live></dl>';
        updateLive();
        return;
      }
      var g = MODEL.GROUPS.filter(function (x) { return x[0] === p.group; })[0];
      var rows = p.specs.map(function (s) { return '<dt>' + esc(s[0]) + '</dt><dd>' + esc(s[1]) + '</dd>'; }).join('');
      detail.innerHTML =
        '<p class="psp-eyebrow">' + esc(g[1]) + '</p>' +
        '<h3 class="psp-title">' + esc(p.name) + '</h3>' +
        '<p class="psp-text">' + esc(p.text) + '</p>' +
        '<dl class="psp-specs">' + rows + '</dl>' +
        (p.live ? '<dl class="psp-specs psp-specs--live" data-live></dl>' : '');
      updateLive();
    }
    function updateLive() {
      var el = detail.querySelector('[data-live]');
      if (!el) return;
      var p = PARTS[state.sel], rows;
      if (p && p.live) rows = p.live(orbit);
      else if (!p) rows = [['distance now', orbit.rs.toFixed(1) + ' R☉'], ['speed now', orbit.v.toFixed(1) + ' km/s'], ['shield face (model)', Math.round(orbit.shieldC) + ' °C']];
      else return;
      el.innerHTML = rows.map(function (s) { return '<dt>' + esc(s[0]) + '</dt><dd>' + esc(s[1]) + '</dd>'; }).join('');
    }
    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

    /* --- readout and the little orbit plot --- */
    function fmtDate(t) {
      var d = new Date(t * 1000);
      return d.toISOString().slice(0, 10) + ' ' + d.toISOString().slice(11, 16) + ' UT';
    }
    function updateReadout() {
      var o = MODEL.orbitAt(state.simT);
      var mode = state.live ? 'live' : state.playing ? 'flying' : 'scrubbed';
      readout.textContent =
        fmtDate(o.t) + '  ·  ' + mode + '  ·  day ' + o.day.toFixed(1) + ' of ' + (C.PERIOD / 86400).toFixed(1) +
        '  ·  next perihelion #' + (o.perihelion + 1) + ' ' + new Date(o.nextPeri * 1000).toISOString().slice(0, 10) + '\n' +
        'r ' + o.au.toFixed(3) + ' AU (' + o.rs.toFixed(1) + ' R☉)  ·  v ' + o.v.toFixed(1) + ' km/s  ·  sunlight ' +
        (o.suns < 10 ? o.suns.toFixed(1) : Math.round(o.suns)) + '× Earth  ·  shield face ' + Math.round(o.shieldC) +
        ' °C  ·  wings ' + (o.phi * 180 / PI).toFixed(0) + '° back  ·  Sun ' + (o.sunRad * 360 / PI).toFixed(2) + '° wide';
      if (document.activeElement !== slider) slider.value = Math.round(o.day * 86400 / C.PERIOD * 1000);
      dayOut.textContent = 'day ' + o.day.toFixed(0);
    }

    var orbitDot, orbitTrail;
    function buildOrbitSvg() {
      var ns = 'http://www.w3.org/2000/svg';
      var s = 100 / 0.8;    // px per AU, viewBox -100..100
      function el(tag, a) { var n = document.createElementNS(ns, tag); for (var k in a) n.setAttribute(k, a[k]); orbitSvg.appendChild(n); return n; }
      el('circle', { cx: 0, cy: 0, r: 0.723 * s, class: 'psp-orb-planet' });
      el('circle', { cx: 0, cy: 0, r: 0.387 * s, class: 'psp-orb-planet' });
      var a = C.A / C.AU * s, b = a * Math.sqrt(1 - C.ECC * C.ECC);
      el('ellipse', { cx: -C.ECC * a, cy: 0, rx: a, ry: b, class: 'psp-orb-path' });
      orbitTrail = el('circle', { cx: 0, cy: 0, r: 0.25 * s, class: 'psp-orb-enc' });
      el('circle', { cx: 0, cy: 0, r: 4, class: 'psp-orb-sun' });
      orbitDot = el('circle', { cx: 0, cy: 0, r: 3.2, class: 'psp-orb-dot' });
      var t1 = el('text', { x: 0.723 * s * 0.71 + 3, y: -0.723 * s * 0.71 - 2, class: 'psp-orb-label' });
      t1.textContent = 'Venus';
      var t2 = el('text', { x: 0.387 * s * 0.71 + 2, y: 0.387 * s * 0.71 + 9, class: 'psp-orb-label' });
      t2.textContent = 'Mercury';
      void orbitTrail;
      updateOrbitSvg();
    }
    function updateOrbitSvg() {
      if (!orbitDot) return;
      var o = MODEL.orbitAt(state.simT), s = 100 / 0.8;
      orbitDot.setAttribute('cx', (o.au * Math.cos(o.nu) * s).toFixed(2));
      orbitDot.setAttribute('cy', (-o.au * Math.sin(o.nu) * s).toFixed(2));
    }

    updateReadout();
    canvas.style.cursor = 'grab';
  };
})();
