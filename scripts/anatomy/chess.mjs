// Fig 1: a full Staunton set on a board, with an analog chess clock and a tray
// for captured men. It is a real game: chess-live.js carries the full rules
// (castling, en passant, promotion, check, mate, stalemate) and an alpha-beta
// opponent. Click one of your pieces, then a square; the computer answers and
// presses its clock. Left alone, it replays Rotlewi–Rubinstein, Łódź 1907.
//
// Each of the twelve piece kinds is drawn once in <defs> and placed with
// <use>, so the thirty-two men cost what twelve do. Styles for the pieces carry
// no ancestor selector: they have to match inside the <use> shadow trees.
import { readFileSync } from "node:fs";
import { k, G, WIDTH, HEIGHT, tools, benchPlate, figure, mat, mix, materialCss, BENCH, REAL } from "./common.mjs";

export function build() {
  const SQ = 19; // square size; a real 57 mm square
  const MM = SQ / 57; // world units per millimetre of a tournament Staunton set
  const BT = 9; // board top
  const HALF = SQ * 4;
  const FRAME = 9;
  const BOARD = { x: -HALF - FRAME, y: -HALF - FRAME, w: 2 * (HALF + FRAME), d: 2 * (HALF + FRAME), r: 0 };
  const FIELD = { x: -HALF, y: -HALF, w: 2 * HALF, d: 2 * HALF, r: 0 };
  const TRAY = { x: HALF + FRAME + 8, y: -HALF - 4, w: 30, d: 2 * HALF + 8, r: 3 };
  const CLOCK = { x: -44, y: -HALF - FRAME - 46, w: 88, d: 28, r: 3 };
  const PLATE = { x: -HALF - FRAME - 12, y: CLOCK.y - 12, w: 2 * (HALF + FRAME) + 12 + TRAY.w + 20, d: 0, r: 10 };
  PLATE.d = HALF + FRAME + 14 - PLATE.y;
  const CK_Z0 = 2.2;
  const CK_TOP = 40;
  const FACE_Y = CLOCK.y + CLOCK.d;
  const DIALS = [[-20, 22], [20, 22]];
  const DIAL_R = 13;
  const BEZEL_T = 2;
  const PLUNGER = [[-22, CLOCK.y + 14], [22, CLOCK.y + 14]];

  const P = k.fitProjection(
    // fit the board (the plate may run off the card); keep the clock's dials and the tray in view
    [...k.boxCorners(k.insetPlan(BOARD, -3), -6, BT), [CLOCK.x + 6, FACE_Y, CK_TOP + 6], [CLOCK.x + CLOCK.w - 6, FACE_Y, CK_TOP + 6], [TRAY.x + TRAY.w, TRAY.y + TRAY.d, 0], [-HALF + SQ / 2, -HALF + SQ / 2, BT + 100 * MM + 10]],
    WIDTH,
    HEIGHT,
    { pad: 6, azimuth: 70, elevation: 50 },
  );
  const { at, S, L, D, byDepth, poly, halo } = tools(P);
  const UP = [0, 0, 1];
  const frameAt = (z) => G.frameOf([0, 0, z], UP, [1, 0, 0], [0, 1, 0]);
  const sqCentre = (f, r) => [-HALF + SQ * (f + 0.5), HALF - SQ * (r + 0.5)]; // file 0 = a, rank 0 = 1 (near the viewer)

  // ---- the pieces: Staunton profiles in millimetres, stacked bottom to top -------
  function smoothPart(F, r, slope, s0, s1, n = 10) {
    const pts = [];
    for (let i = 0; i <= n; i++) { const s = s0 + ((s1 - s0) * i) / n; pts.push([s, r(s), i > 0 && i < n ? 1 : 0]); }
    return G.solidOf(pts, F, P, { smooth: { slope, radius: r } });
  }
  const m = (v) => v * MM;
  function base(F, R, put) {
    put(G.disc(0, m(1.2), m(R - 0.6), F, P), { tone: "lo", className: "ch-felt" });
    put(G.solidOf([[m(1.2), m(R)], [m(4), m(R)], [m(5), m(R - 0.8), 1], [m(6.2), m(R - 2.4), 1], [m(7.4), m(R - 4.4)]], F, P));
    put(G.disc(m(7.4), m(9.6), m(R - 4), F, P));
  }
  // a concave stem: r0 at s0 easing to r1 at s1
  function stem(F, r0, r1, s0, s1, put) {
    const r = (s) => m(r1 + (r0 - r1) * Math.pow(Math.max(0, (s1 - s / MM) / (s1 - s0)), 1.7));
    const slope = (s) => (-(r0 - r1) * 1.7 * Math.pow(Math.max(0, (s1 - s / MM) / (s1 - s0)), 0.7)) / (s1 - s0);
    put(smoothPart(F, r, slope, m(s0), m(s1)));
  }
  function collar(F, s, put, a = 9, b = 7, c = 10) {
    put(G.disc(m(s), m(s + 1.6), m(a), F, P));
    put(G.disc(m(s + 1.6), m(s + 2.8), m(b), F, P));
    put(G.disc(m(s + 2.8), m(s + 4.6), m(c), F, P));
    return s + 4.6;
  }
  function dome(F, s0, R, h, put) {
    const r = (s) => m(R) * Math.sqrt(Math.max(0, 1 - Math.pow((s - m(s0)) / m(h), 2)));
    const slope = (s) => { const t = (s - m(s0)) / m(h); return (-R * t) / (h * Math.sqrt(Math.max(1e-4, 1 - t * t))); };
    put(smoothPart(F, r, slope, m(s0), m(s0 + h * 0.86), 8));
  }

  function piece(kind, black) {
    const F = frameAt(BT);
    const out = [];
    const style = black ? { tone: "mid", className: "ch-black" } : { tone: "hi", crease: "lo", className: "ch-white" };
    const put = (paths, extra = {}) => out.push(S(paths, { ...style, ...extra }));
    const z = (mm) => BT + m(mm);
    if (kind === "k" || kind === "q") {
      const R = kind === "k" ? 20 : 19;
      base(F, R, put);
      stem(F, 10.5, 5.6, 9.6, kind === "k" ? 55 : 50, put);
      const s = collar(F, kind === "k" ? 55 : 50, put, 9.4, 7, 10.4);
      const top = kind === "k" ? 74 : 68;
      put(G.solidOf([[m(s), m(6.2)], [m(top), m(11)]], F, P), { inner: k.fadedSvg(G.ribsOf(F, m(s), m(top), m(6.2), 14, P, { r1: m(11), fade: [0.1, 0.55] }), { tone: black ? "lo" : "faint" }) });
      put(G.disc(m(top), m(top + 2.4), m(11.8), F, P));
      dome(F, top + 2.4, 10.2, 8, put);
      if (kind === "k") {
        put(G.sphereOf([0, 0, z(top + 10.4)], m(3.4), P));
        const w = m(3.2);
        put(k.slabOf({ x: -w / 2, y: -w / 2, w, d: w, r: 0.2 }, z(top + 13), m(5), P, 2));
        put(k.slabOf({ x: -m(6), y: -w / 2, w: m(12), d: w, r: 0.2 }, z(top + 18), m(3.4), P, 2));
        put(k.slabOf({ x: -w / 2, y: -w / 2, w, d: w, r: 0.2 }, z(top + 21.4), m(4.2), P, 2));
      } else {
        put(G.sphereOf([0, 0, z(top + 12.6)], m(4.4), P));
      }
    } else if (kind === "b") {
      base(F, 17, put);
      stem(F, 9, 4.8, 9.6, 38, put);
      const s = collar(F, 38, put, 8.6, 6, 9);
      // the mitre: an egg rising from the collar to a point, with its slit
      const H = 22;
      const r = (x) => { const t = Math.min(1, Math.max(0, (x / MM - s) / H)); return m(1.2 + 6.6 * Math.sin(Math.PI * Math.pow(t, 0.75)) + 3.8 * (1 - t) * (1 - t)); };
      const slope = (x) => { const t = Math.min(0.999, Math.max(0.001, (x / MM - s) / H)); return (6.6 * Math.cos(Math.PI * Math.pow(t, 0.75)) * Math.PI * 0.75 * Math.pow(t, -0.25) - 7.6 * (1 - t)) / H; };
      put(smoothPart(F, r, slope, m(s), m(s + H), 14), { inner: L(G.arcOf(F, m(s + 13), r(m(s + 13)), P, { slope: slope(m(s + 13)) }), { tone: black ? "lo" : "faint" }) });
      put(G.sphereOf([0, 0, z(s + H + 1.8)], m(2.8), P));
    } else if (kind === "r") {
      base(F, 17, put);
      stem(F, 12.4, 10, 9.6, 36, put);
      put(G.disc(m(36), m(38.6), m(12.6), F, P));
      put(G.disc(m(38.6), m(50), m(12), F, P), { inner: L(G.arcOf(F, m(41), m(12), P), { tone: black ? "lo" : "faint" }) });
      // the hollow top and four merlons round it, far ones first
      out.push(`<path class="ch-hollow" d="${G.circleOf(F, m(50), m(8.6), P, 40)}"/>`);
      const merlons = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sy]) => [sx * m(6.2), sy * m(6.2)]);
      for (const [x, y] of byDepth(merlons, z(50))) put(k.slabOf({ x: x - m(3.6), y: y - m(3.6), w: m(7.2), d: m(7.2), r: m(1.6) }, z(50), m(5.4), P, 2));
    } else if (kind === "p") {
      base(F, 14.5, put);
      stem(F, 7.4, 4, 9.6, 30, put);
      put(G.disc(m(30), m(32.4), m(8.6), F, P));
      put(G.disc(m(32.4), m(34), m(5.2), F, P));
      put(G.sphereOf([0, 0, z(41)], m(7.8), P));
    } else if (kind === "n") {
      base(F, 17, put);
      stem(F, 11, 9, 9.6, 18, put);
      put(G.disc(m(18), m(20.4), m(10.6), F, P));
      // the head: a horse's profile extruded across its thickness, nose toward -x
      // for white and +x for black, built from convex pieces back to front
      const dir = black ? 1 : -1;
      const Fh = G.frameOf([0, 0, BT], [0, 1, 0], [dir, 0, 0], [0, 0, 1]);
      const neck = [[-9, 20], [9, 20], [7, 38], [-9, 42]];
      const head = [[-9, 42], [7, 38], [15, 41], [17, 47], [6, 58], [-7, 56]];
      const ear = [[-6, 55.5], [1, 57.6], [-3, 64]];
      const t = 5.2;
      for (const shape of [neck, head, ear]) put(G.prismOf(Fh, shape.map(([u, v]) => [m(u), m(v)]), -m(t), m(t), P));
      out.push(D([at([dir * m(7), m(t) + 0.05, z(50)])], { size: 0.55, tone: black ? "mid" : "lo" }));
    }
    return out.join("");
  }

  // ---- board -------------------------------------------------------------------
  function board() {
    const feet = [];
    for (const [x, y] of byDepth(k.corners(BOARD, 10))) feet.push(S(k.cylinder(x, y, 5, 0, 1.6, P, 20), { tone: "lo" }));
    const out = [halo(BOARD, 0, 4), mat("felt", ...feet), mat("walnutdark", S(k.slabOf(k.insetPlan(BOARD, 2.5), 1.6, 2.2, P, 4), { tone: "lo" }))];
    out.push(S(k.slabOf(BOARD, 3.8, BT - 3.8, P, 3, 0.8), { tone: "mid", inner: L(k.sideSeam(BOARD, 6.2, P, 3), { tone: "faint" }) }));
    out.push(`<path class="ch-light" d="${k.planOutline(FIELD, BT, P, 2)}"/>`);
    const inner = HALF + 1.6 - 1.6 * (1 - Math.SQRT1_2);
    const edge = HALF + FRAME;
    out.push(L([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => k.lineOnTop([sx * edge, sy * edge], [sx * inner, sy * inner], BT, P)).join(""), { tone: "faint" }));
    out.push(L(k.planOutline(k.insetPlan(FIELD, -1.6), BT, P, 2), { tone: "lo" }));
    const dark = [];
    for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) {
      if ((f + r) % 2 === 0) { const [cx, cy] = sqCentre(f, r); dark.push(poly([[cx - SQ / 2, cy - SQ / 2, BT], [cx + SQ / 2, cy - SQ / 2, BT], [cx + SQ / 2, cy + SQ / 2, BT], [cx - SQ / 2, cy + SQ / 2, BT]], true)); }
    }
    out.push(`<path class="ch-dark" d="${dark.join("")}"/>`);
    out.push(L(k.planOutline(FIELD, BT, P, 2), { tone: "lo" }));
    // coordinates printed on the frame: files along the near edge, ranks down the left
    for (let f = 0; f < 8; f++) out.push(k.faceTextSvg(k.topMatrix([sqCentre(f, 0)[0], HALF + FRAME / 2 + 1.4], BT, P, "x"), "abcdefgh"[f], { size: 4, tone: "lo", anchor: "middle" }));
    for (let r = 0; r < 8; r++) out.push(k.faceTextSvg(k.topMatrix([-HALF - FRAME / 2, sqCentre(0, r)[1] + 1.4], BT, P, "x"), String(r + 1), { size: 4, tone: "lo", anchor: "middle" }));
    return out[0] + mat("walnut", ...out.slice(1));
  }
  function tray() {
    const out = [];
    out.push(S(k.slabOf(TRAY, 0, 3.2, P, 4, 0.5), { tone: "mid" }));
    out.push(`<path class="ch-dark ch-baize" d="${k.planOutline(k.insetPlan(TRAY, 2.4), 3.2, P, 4)}"/>`);
    out.push(L(k.planOutline(k.insetPlan(TRAY, 2.4), 3.2, P, 4), { tone: "lo" }));
    return halo(TRAY, 0, 3) + mat("walnut", ...out);
  }

  // ---- clock ---------------------------------------------------------------------
  const dialPlane = FACE_Y + BEZEL_T;
  function flatRect(x0, z0, x1, z1, r) {
    return k.pathOf(k.roundedPlan({ x: x0, y: z0, w: x1 - x0, d: z1 - z0, r }, 4).map(([u, z]) => [u, -z]), true);
  }
  function clock() {
    const out = [halo(CLOCK, 0, 6)];
    const feet = [CLOCK.x + 8, CLOCK.x + CLOCK.w - 14].map((x) => S(k.slabOf({ x, y: CLOCK.y + 3, w: 6, d: CLOCK.d - 6, r: 1.4 }, 0, CK_Z0, P, 3), { tone: "lo" }));
    out.push(mat("felt", ...feet));
    out.push(mat(
      "mahogany",
      S(k.slabOf(CLOCK, CK_Z0, CK_TOP - CK_Z0, P, 4, 1.2), { tone: "mid", inner: L(k.sideSeam(CLOCK, 7, P, 4), { tone: "faint" }) }),
      `<g transform="${k.sideMatrix([0, FACE_Y], 0, P, "left")}">${L(flatRect(CLOCK.x + 4, 9.6, CLOCK.x + CLOCK.w - 4, CK_TOP - 3.6, 2.4), { tone: "faint" })}</g>`,
      L(k.planOutline({ x: -7, y: CLOCK.y + 8, w: 14, d: 12, r: 2 }, CK_TOP, P, 3), { tone: "lo" }),
    ));
    DIALS.forEach(([cx, cz], i) => {
      const F = G.frameOf([cx, FACE_Y, cz], [0, 1, 0], [1, 0, 0], [0, 0, 1]);
      out.push(mat("chrome", `<g data-part="bezel-${i}">${S(G.disc(0, BEZEL_T, DIAL_R, F, P), { tone: "mid", crease: "faint" })}</g>`));
      const dial = [];
      dial.push(`<path class="ch-face" d="${G.circleOf(F, BEZEL_T, DIAL_R - 1.4, P, 72)}"/>`);
      dial.push(L(G.circleOf(F, BEZEL_T, DIAL_R - 1.4, P, 72), { tone: "lo" }));
      const minor = [], major = [];
      for (let n = 0; n < 60; n++) {
        const t = (n / 60) * Math.PI * 2, big = n % 5 === 0, r0 = DIAL_R - 1.4, r1 = r0 - (big ? 2.3 : 1.1);
        (big ? major : minor).push(poly([[cx + Math.sin(t) * r0, dialPlane, cz + Math.cos(t) * r0], [cx + Math.sin(t) * r1, dialPlane, cz + Math.cos(t) * r1]]));
      }
      dial.push(L(minor.join(""), { tone: "lo" }), L(major.join(""), { tone: "mid" }));
      dial.push(`<path class="iso-line ch-flag" data-tone="red" d="${poly([[cx - 0.4, dialPlane, cz + DIAL_R - 4], [cx + 2.3, dialPlane, cz + DIAL_R - 5.8], [cx + 0.2, dialPlane, cz + DIAL_R - 7.4]], true)}"/>`);
      out.push(mat("dial", ...dial));
    });
    for (const [x, y] of PLUNGER) out.push(mat("chrome", S(k.cylinder(x, y, 6.4, CK_TOP, 1.6, P, 40, 0.4), { tone: "mid" })));
    return out.join("");
  }
  function plunger(i) {
    const [x, y] = PLUNGER[i], z = CK_TOP + 1.6;
    return mat("chrome", S(k.cylinder(x, y, 2.8, z, 3.6, P, 24), { tone: "mid", crease: "none" })) + mat("plunger", S(k.cylinder(x, y, 4.8, z + 3.6, 2.8, P, 36, 0.5), { tone: "hi" }), L(k.ring(x, y, 3, z + 6.4, P, 28), { tone: "faint" }));
  }

  const KINDS = ["k", "q", "r", "b", "n", "p"];
  const defs = `<defs>${KINDS.flatMap((kind) => [0, 1].map((black) => `<g id="anat-ch-${black ? "b" : "w"}${kind}">${piece(kind, !!black)}</g>`)).join("")}</defs>`;
  const svg = figure(
    "A full Staunton chess set on a board with printed coordinates, an analog chess clock behind it and a tray for captured pieces. It is a playable game against a computer opponent; left alone, the computer plays itself.",
    [
      defs,
      benchPlate(P, PLATE),
      clock(),
      ...[0, 1].map((i) => `<g data-part="plunger-${i}" data-ctl="plunger">${plunger(i)}</g>`),
      mat(
        "dial",
        ...[0, 1].map((i) => `<path data-part="hand-${i}" class="iso-line" data-tone="hi" data-free="" style="stroke-width:1.1" d=""/><path data-part="hour-${i}" class="iso-line" data-tone="hi" data-free="" style="stroke-width:1.4" d=""/>`),
        D(DIALS.map(([cx, cz]) => at([cx, dialPlane, cz])), { size: 0.8, tone: "hi" }),
      ),
      tray(),
      board(),
      `<g data-part="marks"></g>`,
      `<g data-part="pieces"></g>`,
    ],
  );

  const DATA = {
    P, BT, SQ, HALF,
    tray: { x: TRAY.x + 7.5, x2: TRAY.x + TRAY.w - 7.5, y0: TRAY.y + 8, step: (TRAY.d - 16) / 14, z: 3.2 - BT },
    dials: DIALS, dialPlane: dialPlane + 0.2, dialR: DIAL_R,
  };
  const live = readFileSync(new URL("./chess-live.js", import.meta.url), "utf8").trim().replace("__DATA__", () => JSON.stringify(DATA));

  // realistic colours: a boxwood and ebony set on green felt, a walnut-and-maple
  // board, and a mahogany clock with chrome bezels and cream dials
  const turned = (side, base, top) => ({
    [`--ch-${side}-top`]: top,
    ...Object.fromEntries([0.42, 0.3, 0.17, 0.06].map((t, i) => [`--ch-${side}-${i}`, mix(base, "#000000", t)])),
    "--ch-felt": "#1d4a2b",
  });
  const css = `
[data-fig="chess"] .ch-dark{fill:var(--anatomy-shade-0);stroke:none}
[data-fig="chess"] .ch-face{fill:var(--anatomy-top);stroke:none}
.ch-hollow{fill:var(--anatomy-shade-0);stroke:none}
[data-fig="chess"]{--ch-felt:#06080a}
[data-fig="chess"] .ch-light{fill:var(--anatomy-top);stroke:none}
.ch-felt>.iso-fill,.ch-felt>.iso-shade,.ch-felt>.iso-top{fill:var(--ch-felt)}
.ch-felt[data-seamless]>.iso-shade,.ch-felt[data-seamless]>.iso-top{stroke:var(--ch-felt)}
${materialCss("chess", {
  ...BENCH,
  walnut: { base: "#5a371f", top: "#6b4428", ink: "#ead6ac" }, // board frame and tray
  walnutdark: { base: "#38220f" },
  felt: { base: "#1d4a2b" },
  mahogany: { base: "#6a2c1b", top: "#7c3923" },
  chrome: { base: "#9fa7ad", top: "#d3d9dc" },
  dial: { base: "#efe9dc", vars: { "--anatomy-hi": "#111214", "--anatomy-mid": "#2c2d30", "--anatomy-lo": "#5d5e60", "--anatomy-dot": "#111214" } },
  plunger: { base: "#1c1c1f", top: "#2c2c31" },
  wpc: { base: "#d9bd89", top: "#f0d9aa", vars: turned("white", "#dcc08d", "#f0d9aa") }, // boxwood
  bpc: { base: "#2a1f1a", top: "#3b2d25", vars: turned("black", "#2c211b", "#3d2f27") }, // ebony
})}
${REAL} [data-fig="chess"] .ch-light{fill:#e0c495}
${REAL} [data-fig="chess"] .ch-dark{fill:#7c4a28}
${REAL} [data-fig="chess"] .ch-baize{fill:#1d4a2b}
${REAL} [data-fig="chess"] .ch-face{fill:#f4efe3}
.ch-white>.iso-top{fill:var(--ch-white-top)}
.ch-white>.iso-fill{fill:var(--ch-white-1)}
.ch-white>.iso-shade[data-shade="0"]{fill:var(--ch-white-0)}
.ch-white>.iso-shade[data-shade="1"]{fill:var(--ch-white-1)}
.ch-white>.iso-shade[data-shade="2"]{fill:var(--ch-white-2)}
.ch-white>.iso-shade[data-shade="3"]{fill:var(--ch-white-3)}
.ch-white[data-seamless]>.iso-shade[data-shade="0"]{stroke:var(--ch-white-0)}
.ch-white[data-seamless]>.iso-shade[data-shade="1"]{stroke:var(--ch-white-1)}
.ch-white[data-seamless]>.iso-shade[data-shade="2"]{stroke:var(--ch-white-2)}
.ch-white[data-seamless]>.iso-shade[data-shade="3"]{stroke:var(--ch-white-3)}
.ch-white[data-seamless]>.iso-top{stroke:var(--ch-white-top)}
.ch-white>.iso-crease,.ch-white>.iso-bevel{stroke:var(--anatomy-lo)}
.ch-black>.iso-top{fill:var(--ch-black-top)}
.ch-black>.iso-fill{fill:var(--ch-black-0)}
.ch-black>.iso-shade[data-shade="0"]{fill:var(--ch-black-0)}
.ch-black>.iso-shade[data-shade="1"]{fill:var(--ch-black-1)}
.ch-black>.iso-shade[data-shade="2"]{fill:var(--ch-black-2)}
.ch-black>.iso-shade[data-shade="3"]{fill:var(--ch-black-3)}
.ch-black[data-seamless]>.iso-shade[data-shade="0"]{stroke:var(--ch-black-0)}
.ch-black[data-seamless]>.iso-shade[data-shade="1"]{stroke:var(--ch-black-1)}
.ch-black[data-seamless]>.iso-shade[data-shade="2"]{stroke:var(--ch-black-2)}
.ch-black[data-seamless]>.iso-shade[data-shade="3"]{stroke:var(--ch-black-3)}
.ch-black[data-seamless]>.iso-top{stroke:var(--ch-black-top)}
[data-fig="chess"] .ch-mark-sel{fill:color-mix(in srgb,var(--anatomy-lit) 30%,transparent);stroke:var(--anatomy-lit);stroke-width:1px}
[data-fig="chess"] .ch-mark-last{fill:color-mix(in srgb,var(--anatomy-lit) 13%,transparent);stroke:none}
[data-fig="chess"] .ch-mark-dot{fill:color-mix(in srgb,var(--anatomy-lit) 70%,transparent);stroke:none}
[data-fig="chess"] .ch-mark-hit{fill:none;stroke:var(--anatomy-lit);stroke-width:1.2px}
[data-fig="chess"] .ch-mark-check{fill:color-mix(in srgb,var(--anatomy-red) 40%,transparent);stroke:var(--anatomy-red);stroke-width:1px}
[data-fig="chess"] .ch-mark-hover{fill:none;stroke:var(--anatomy-hi);stroke-width:.8px;opacity:.6}
[data-fig="chess"] [data-low] .iso-edge{stroke:var(--anatomy-red)}
[data-fig="chess"] [data-low] .iso-top{fill:color-mix(in srgb,var(--anatomy-red) 25%,var(--anatomy-top))}
[data-fig="chess"] use{cursor:pointer}
[data-fig="chess"] svg{cursor:pointer}
[data-fig="chess"][data-dragging] svg,[data-fig="chess"][data-dragging] use{cursor:grabbing}
[data-fig="chess"] [data-ctl="plunger"]:hover .iso-edge{stroke:var(--anatomy-lit)}
`;

  return {
    id: "chess",
    tab: "chess",
    file: "chess/staunton.anatomy",
    title: "Staunton set",
    hint: "Drag a piece, or click it then a square · you play white",
    readout: "Rotlewi–Rubinstein, Łódź 1907",
    svg,
    css,
    live,
    controls: `<button type="button" class="lab-btn" data-ch="new">new game</button><button type="button" class="lab-btn" data-ch="resign">resign</button><button type="button" class="lab-btn" data-ch="watch" title="Go back to watching Rotlewi–Rubinstein, 1907">▶ watch replay</button><button type="button" class="lab-btn" data-sound>♪ sound on</button><select data-ch="side" aria-label="Your side"><option value="w">play white</option><option value="b">play black</option></select><select data-ch="level" aria-label="Opponent strength"><option value="1">easy</option><option value="2" selected>medium</option><option value="3">hard</option></select><select data-ch="time" aria-label="Time control"><option value="60">1+0</option><option value="180">3+0</option><option value="300" selected>5+0</option><option value="600">10+0</option></select>`,
  };
}
