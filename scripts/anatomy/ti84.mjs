// Fig 2: a TI-84 Plus CE graphing calculator lying on the bench, with its
// slide case on the back and a pencil beside it. The screen runs the real
// sequence: Y= editor, the function typed key by key, GRAPH drawing left to
// right in the ZTrig window, then TRACE stepping by the calculator's own
// pixel step, deltaX = (Xmax - Xmin) / 264.
import { readFileSync } from "node:fs";
import { k, G, WIDTH, HEIGHT, tools, benchPlate, figure, mat, materialCss, BENCH, REAL } from "./common.mjs";

export function build() {
  const CALC = { x: -43, y: -95, w: 86, d: 190, r: 10 };
  const COVER = k.insetPlan(CALC, -1.2);
  const H = 14; // face height
  const KH = 2.1; // key travel above the face
  const PLATE = { x: -62, y: -116, w: 156, d: 232, r: 10 };
  const LCD = { x: -30, y: -80, w: 60, d: 45 };
  const BEZEL = { x: -37.5, y: -86.5, w: 75, d: 57, r: 3 };

  const P = k.fitProjection(
    [...k.boxCorners(k.insetPlan(CALC, -6), -6, H + KH + 1), [64, -104, 0], [64 + 0.05 * 210, 110, 0]],
    WIDTH,
    HEIGHT,
    { pad: 8, azimuth: 75, elevation: 56 },
  );
  const { at, S, L, D, byDepth, poly, halo } = tools(P);

  // ---- key layout (TI-84 Plus CE) --------------------------------------------
  const COLS = [-30, -15, 0, 15, 30];
  const keys = [];
  const add = (id, x, y, w, d, kind = "fn") => keys.push({ id, x, y, w, d, kind });
  ["yequ", "window", "zoom", "trace", "graph"].forEach((id, i) => add(id, COLS[i], -26.5, 12.4, 4.6, "top"));
  ["2nd", "mode", "del"].forEach((id, i) => add(id, COLS[i], -15.5, 11.6, 6.8, id === "2nd" ? "shift" : "fn"));
  ["alpha", "xtn", "stat"].forEach((id, i) => add(id, COLS[i], -5, 11.6, 6.8, id === "alpha" ? "shift" : "fn"));
  const GRID = [
    ["math", "apps", "prgm", "vars", "clear"],
    ["inv", "sin", "cos", "tan", "pow"],
    ["sq", "comma", "lp", "rp", "div"],
    ["log", "7", "8", "9", "mul"],
    ["ln", "4", "5", "6", "sub"],
    ["sto", "1", "2", "3", "add"],
    ["on", "0", "dot", "neg", "enter"],
  ];
  const NUM = new Set(["7", "8", "9", "4", "5", "6", "1", "2", "3", "0", "dot", "neg"]);
  GRID.forEach((row, r) => row.forEach((id, c) => add(id, COLS[c], 6.5 + 11.4 * r, 11.6, 7, NUM.has(id) ? "num" : id === "enter" ? "enter" : "fn")));
  const PAD = { x: 22.5, y: -10.2, r: 10.6 };
  const GOLD_Y = -29.15; // where the black top meets the gold keypad face: between the bezel and the top key row
  const GREY = new Set(["div", "mul", "sub", "add", "enter"]); // light-grey keys on the gold edition

  // ---- body --------------------------------------------------------------------
  function body() {
    const out = [];
    // the slide case, on the back: a shallow tray with grip ribs down both long sides
    out.push(
      S(k.slabOf(COVER, 0, 4, P, 8, 0.4), {
        tone: "lo",
        inner: L(k.sideSeam(COVER, 2, P, 8), { tone: "faint" }),
      }),
    );
    const ribs = [];
    for (let y = -60; y <= 60; y += 4) ribs.push(k.segment([COVER.x + COVER.w, y, 0.6], [COVER.x + COVER.w, y, 3.4], P));
    out.push(L(ribs.join(""), { tone: "faint" }));
    out.push(S(k.slabOf(CALC, 4, 4.6, P, 8), { tone: "lo" }));
    const caseSvg = mat("case", ...out.splice(0));
    // gold edition: black shell (sides, back and the gloss top round the screen)
    out.push(
      S(k.slabOf(CALC, 8.6, H - 8.6, P, 8, 1.2), {
        tone: "mid",
        inner: L(k.sideSeam(CALC, 10.4, P, 8), { tone: "faint" }),
      }),
    );
    // face: screen bezel, keypad plate outline, label
    out.push(`<path class="ti-bezel" d="${k.planOutline(BEZEL, H, P, 4)}"/>`);
    out.push(L(k.planOutline(BEZEL, H, P, 4), { tone: "lo" }));
    out.push(`<path class="ti-glass" data-part="lcd-bg" d="${poly([[LCD.x, LCD.y, H], [LCD.x + LCD.w, LCD.y, H], [LCD.x + LCD.w, LCD.y + LCD.d, H], [LCD.x, LCD.y + LCD.d, H]], true)}"/>`);
    out.push(k.faceTextSvg(k.topMatrix([0, -89.6], H, P, "x"), "TI-84 Plus CE", { size: 3.1, tone: "mid", anchor: "middle" }));
    out.push(D([at([-38, -91, H]), at([38, -91, H])], { size: 0.45, tone: "lo" }));
    const shell = mat("shell", ...out.splice(0));

    // the champagne-gold keypad faceplate: a thin plate from just under the
    // screen to the foot, square across the top, rounded with the case below
    const GZ = H + 0.15;
    const x0 = CALC.x, x1 = CALC.x + CALC.w, y1 = CALC.y + CALC.d, r = CALC.r;
    const plate = [[x0, GOLD_Y], [x1, GOLD_Y]];
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; plate.push([x1 - r + r * Math.cos(a), y1 - r + r * Math.sin(a)]); }
    for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 + (i / 8) * Math.PI / 2; plate.push([x0 + r + r * Math.cos(a), y1 - r + r * Math.sin(a)]); }
    out.push(S(k.extrude(plate, H, GZ - H, P), { tone: "mid" }));
    out.push(L(k.lineOnTop([x0, GOLD_Y], [x1, GOLD_Y], GZ, P), { tone: "lo" }));
    out.push(k.faceTextSvg(k.topMatrix([0, 88.2], GZ, P, "x"), "TEXAS INSTRUMENTS", { size: 2.5, tone: "mid", anchor: "middle" }));
    // second-function and alpha legends: printed rules above each key
    const legends = [];
    for (const key of keys) {
      if (key.kind === "top") continue;
      const y = key.y - key.d / 2 - 1.5;
      legends.push(k.lineOnTop([key.x - key.w / 2 + 0.6, y], [key.x - 0.8, y], GZ, P));
      if (key.kind !== "num" || key.id === "0") legends.push(k.lineOnTop([key.x + 1.6, y], [key.x + key.w / 2 - 1.4, y], GZ, P));
    }
    out.push(L(legends.join(""), { tone: "faint", free: true, className: "ti-legend" }));
    return halo(COVER, 0, 6) + caseSvg + shell + mat("goldface", ...out);
  }

  // what each key says on a TI-84 Plus CE
  const LEGEND = {
    yequ: "y=", window: "window", zoom: "zoom", trace: "trace", graph: "graph",
    "2nd": "2nd", mode: "mode", del: "del", alpha: "alpha", xtn: "X,T,θ,n", stat: "stat",
    math: "math", apps: "apps", prgm: "prgm", vars: "vars", clear: "clear",
    inv: "x⁻¹", sin: "sin", cos: "cos", tan: "tan", pow: "^",
    sq: "x²", comma: ",", lp: "(", rp: ")", div: "÷",
    log: "log", "7": "7", "8": "8", "9": "9", mul: "×",
    ln: "ln", "4": "4", "5": "5", "6": "6", sub: "−",
    sto: "sto→", "1": "1", "2": "2", "3": "3", add: "+",
    on: "on", "0": "0", dot: ".", neg: "(−)", enter: "enter",
  };
  function key(key) {
    const plan = { x: key.x - key.w / 2, y: key.y - key.d / 2, w: key.w, d: key.d, r: key.kind === "top" ? 2.2 : 1.8 };
    const h = key.kind === "top" ? 1.3 : KH;
    const cls = key.kind === "num" ? "ti-num" : key.kind === "shift" ? "ti-shift" : key.kind === "enter" ? "ti-num" : "";
    const dish = key.kind === "top" ? "" : L(k.planOutline(k.insetPlan(plan, 1.3), H + h, P, 3), { tone: "faint" });
    const text = LEGEND[key.id] || "";
    const size = /^\d$/.test(text) ? 3.6 : [...text].length <= 3 ? 2.9 : [...text].length <= 5 ? 2.3 : 1.9;
    const label = text ? k.faceTextSvg(k.topMatrix([key.x, key.y + size * 0.36], H + h, P, "x"), text, { size, tone: "hi", anchor: "middle" }) : "";
    const m = key.id === "2nd" ? "key2nd" : key.id === "alpha" ? "keyalpha" : key.kind === "num" ? "keywhite"
      : key.kind === "top" || GREY.has(key.id) ? "keygrey" : "keyblack";
    return `<g class="ti-key m m-${m}" data-key="${key.id}">${S(k.slabOf(plan, H, h, P, 3, 0.35), { tone: "mid", className: cls })}${dish}${label}</g>`;
  }

  function dpad() {
    const { x, y, r } = PAD;
    const out = [L(k.ring(x, y, r + 1.2, H, P, 48), { tone: "lo" })];
    out.push(S(k.cylinder(x, y, r, H, 1.9, P, 56, 0.4), { tone: "mid" }));
    const top = H + 1.9;
    const diag = [45, 135, 225, 315].map((deg) => {
      const a = (deg * Math.PI) / 180;
      return k.lineOnTop([x + Math.cos(a) * 3.4, y + Math.sin(a) * 3.4], [x + Math.cos(a) * (r - 0.15), y + Math.sin(a) * (r - 0.15)], top, P);
    });
    out.push(L(diag.join(""), { tone: "faint" }));
    out.push(L(k.ring(x, y, 3.4, top, P, 24), { tone: "faint" }));
    const arrow = (dir) => {
      const [dx, dy] = dir;
      const c = [x + dx * 6.6, y + dy * 6.6];
      const tip = [c[0] + dx * 1.6, c[1] + dy * 1.6];
      const a = [c[0] - dx * 0.8 + dy * 1.5, c[1] - dy * 0.8 - dx * 1.5];
      const b = [c[0] - dx * 0.8 - dy * 1.5, c[1] - dy * 0.8 + dx * 1.5];
      return poly([[...tip, top], [...a, top], [...b, top]], true);
    };
    const names = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    for (const [name, dir] of Object.entries(names)) out.push(`<path class="ti-arrow" data-arrow="${name}" d="${arrow(dir)}"/>`);
    return mat("keygrey", ...out);
  }

  // ---- the pen from The Naked Gun (1988): a sword cane in an executive pen ---------
  // A fat black-lacquer ballpoint with gold furniture, lying beside the
  // calculator, nib away from the viewer. The front 80 mm (nib and barrel) is the
  // scabbard; the back half, with the clip, is the grip. Click it and the grip
  // slides back 72 mm, drawing the whole of a curved, single-edged blade with a brass collar
  // (habaki) at its root, a ridge line (shinogi) and a wavy temper line (hamon).
  // Click again to sheathe it. World units are millimetres.
  const PEN = { axis: G.unit3([0.05, 1, 0]), o: [64, -102], r: 4.6, mouth: 81.5, blade: 70, draw: 72 };
  function pen() {
    const { axis, r, mouth, blade } = PEN;
    const F = G.frameAlong([...PEN.o, r], axis);
    const across = G.unit3([axis[1], -axis[0], 0]); // horizontal, square to the pen
    const ground = (s) => at([...G.pointOf(F, s, 0, 0).slice(0, 2), 0]);
    const shadowOf = (s0, s1, w) => `<path class="iso-halo" d="${k.pathOf([ground(s0), ground(s1)])}" style="fill:none;stroke:var(--anatomy-halo);stroke-width:${w}px;stroke-linecap:round;filter:blur(2.5px);opacity:.7;transform:translateY(2px)"/>`;
    const top = (s, rr = r) => at(G.pointOf(F, s, rr, Math.PI / 2));
    const shine = (s0, s1, rr) => L(k.pathOf([top(s0, rr), top(s1, rr)].map((p) => [p[0] - 0.9, p[1] + 0.5])), { tone: "lit", free: true, className: "ti-shine" });

    // the blade: flat, broad face up at the axis, root at the grip's face
    const s0 = mouth - blade;
    const flatAt = (s, w) => { const c = G.pointOf(F, s, 0, 0); return [c[0] + across[0] * w, c[1] + across[1] * w]; };
    const N = 36, edge = [], spine = [], ridge = [], hamon = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, s = s0 + blade * u; // u = 0 at the tip
      const sori = 1.6 * (1 - u) * (1 - u); // the curve, strongest toward the tip
      const half = 2.5 + 0.5 * u; // widest at the root
      const point = u < 0.11 ? Math.sqrt(u / 0.11) : 1; // the kissaki
      edge.push(flatAt(s, sori - half * point));
      spine.push(flatAt(s, sori + half * (u < 0.11 ? 0.25 + 0.75 * point : 1)));
      if (u >= 0.11) ridge.push(at([...flatAt(s, sori + half * 0.32), r + 0.45]));
      if (u >= 0.06) hamon.push(at([...flatAt(s, sori - half * (0.55 + (u > 0.12 ? 0.12 * Math.sin(u * 47) : 0))), r + 0.45]));
    }
    const bladePlan = [...edge, ...spine.reverse()];
    const bladeSvg = mat(
      "steel",
      S(k.extrude(bladePlan, r - 0.45, 0.9, P, { convex: false }), { tone: "hi", crease: "none", className: "ti-steel" }),
      L(k.pathOf(ridge), { tone: "mid", free: true }),
      L(k.pathOf(hamon), { tone: "lit", free: true, className: "ti-hamon" }),
    );
    const habaki = mat("gold", S(G.disc(mouth - 2.4, mouth, 2.6, F, P), { tone: "mid" }));

    // scabbard: ballpoint tip, gold cone, a lacquer step, gold ring, lacquer barrel, gold mouth band
    const sheath = [
      mat("steel", S(G.solidOf([[0, 0.35], [1.2, 0.6], [2.6, 0.9]], F, P), { tone: "hi" })),
      mat("gold", S(G.solidOf([[2.6, 1.1], [7, 2.2, 1], [12.5, 3.5, 1], [14, 3.8]], F, P), { tone: "mid", inner: k.fadedSvg(G.ribsOf(F, 3.4, 13.4, 1.3, 16, P, { r1: 3.7, fade: [0.1, 0.55] }), { tone: "lo" }) })),
      mat("lacquer", S(G.disc(14, 16, 4.3, F, P), { tone: "mid" })),
      mat("gold", S(G.disc(16, 18.6, 4.75, F, P), { tone: "mid" })),
      mat("lacquer", S(G.solidOf([[18.6, 4.5], [mouth - 1.6, 4.6]], F, P), { tone: "hi", inner: shine(22, mouth - 4, 4.6) })),
      mat("gold", S(G.disc(mouth - 1.6, mouth, 4.85, F, P), { tone: "mid" })),
    ].join("");

    // the grip: a gold band (the tsuba), the lacquer barrel, the clip, a gold ring and the domed cap
    const g0 = mouth;
    const clip = [];
    for (let i = 0; i <= 12; i++) clip.push([g0 + 14 + i * 2.6, i === 0 ? 0.6 : 1.1]);
    const clipPlan = [...clip.map(([s, w]) => flatAt(s, w)), ...clip.slice().reverse().map(([s, w]) => flatAt(s, -w))];
    const clipTip = G.pointOf(F, g0 + 14 + 31.2, 0, 0);
    const grip = [
      mat("gold", S(G.disc(g0, g0 + 1.4, 5.3, F, P), { tone: "mid" })),
      mat("lacquer", S(G.solidOf([[g0 + 1.4, 4.7], [g0 + 46, 4.6]], F, P), { tone: "hi", inner: shine(g0 + 4, g0 + 13, 4.7) })),
      mat("gold", S(G.disc(g0 + 46, g0 + 49, 4.7, F, P), { tone: "mid" })),
      mat("lacquer", S(G.solidOf([[g0 + 49, 4.4], [g0 + 53, 4.2, 1], [g0 + 55.4, 3.3, 1], [g0 + 56.6, 1.8, 1], [g0 + 57, 0]], F, P), { tone: "hi" })),
      mat(
        "gold",
        S(k.extrude(clipPlan, 2 * r - 0.1, 0.7, P, { convex: false }), { tone: "mid" }),
        S(G.sphereOf([clipTip[0], clipTip[1], 2 * r + 0.4], 1.25, P), { tone: "mid" }),
        D([at([...flatAt(g0 + 16, 0), 2 * r + 0.6])], { size: 0.45 }),
      ),
    ].join("");
    // the bore in the scabbard's mouth, and a clip that shows the blade only past
    // the mouth (it is painted over the scabbard, so it must not show inside it)
    const bore = `<path class="ti-bore" d="${G.circleOf(F, mouth, 3.4, P, 40)}"/>`;
    const c = at(G.pointOf(F, mouth, 0, 0)), c1 = at(G.pointOf(F, mouth + 10, 0, 0));
    const len = Math.hypot(c1[0] - c[0], c1[1] - c[1]), d = [(c1[0] - c[0]) / len, (c1[1] - c[1]) / len], n = [-d[1], d[0]];
    const past = [[40, 0], [-40, 0], [-40, 300], [40, 300]].map(([a, b]) => [c[0] + n[0] * a + d[0] * b, c[1] + n[1] * a + d[1] * b]);
    const clipDef = `<clipPath id="ti-pen-out"><path d="${k.pathOf(past, true)}"/></clipPath>`;
    return `<g class="ti-pen" data-pen>${clipDef}${shadowOf(1, mouth, 7)}<g data-pen-draw>${shadowOf(mouth + 1, mouth + 57, 8)}</g>${sheath}${bore}<g clip-path="url(#ti-pen-out)"><g data-pen-draw>${bladeSvg}${habaki}</g></g><g data-pen-draw>${grip}</g></g>`;
  }

  const sorted = [...keys].sort((a, b) => k.depthOf([a.x, a.y, H], P) - k.depthOf([b.x, b.y, H], P));
  const lcdMatrix = k.topMatrix([LCD.x, LCD.y], H, P, "x");
  const svg = figure(
    "A TI-84 Plus CE graphing calculator lying on a bench in its slide case, its keys printed with what they do, and beside it the sword-cane pen from The Naked Gun, which draws to show a curved blade. The screen shows the Y= editor as a function is typed key by key, then the graph drawn left to right, then the trace cursor stepping along the curve.",
    [
      benchPlate(P, PLATE, { label: { x: 56, y: 82, w: 30, d: 10, r: 1.2 } }),
      body(),
      `<g transform="${lcdMatrix}"><clipPath id="ti-clip"><rect x="0" y="0" width="${LCD.w}" height="${LCD.d}"/></clipPath><g clip-path="url(#ti-clip)" data-part="screen"></g><rect class="iso-line" data-tone="lo" x="0" y="0" width="${LCD.w}" height="${LCD.d}" fill="none"/></g>`,
      dpad(),
      sorted.map(key).join(""),
      pen(),
    ],
  );

  const DATA = { P, H, LCD, PAD, PEN };

  const live = readFileSync(new URL("./ti84-live.js", import.meta.url), "utf8").trim().replace("__DATA__", () => JSON.stringify(DATA));

  const css = `
[data-fig="ti84"] .ti-bore{fill:#030405;stroke:none}
[data-fig="ti84"] .ti-bezel{fill:var(--anatomy-shade-0);stroke:none}
[data-fig="ti84"] .ti-glass{fill:var(--ti-lcd);stroke:none}
[data-fig="ti84"] .ti-num>.iso-top{fill:var(--ti-num-top)}
[data-fig="ti84"] .ti-shift>.iso-top{fill:var(--anatomy-lit-top)}
[data-fig="ti84"] .ti-shift>.iso-edge{stroke:color-mix(in srgb,var(--anatomy-lit) 55%,var(--anatomy-mid))}
[data-fig="ti84"] .ti-key,[data-fig="ti84"] .ti-arrow,[data-fig="ti84"] .ti-pen{cursor:pointer}
[data-fig="ti84"] .ti-pen:hover .iso-edge{stroke:var(--anatomy-hi)}
[data-fig="ti84"] .ti-key .iso-face-text{pointer-events:none}
[data-fig="ti84"] .ti-steel>.iso-top{fill:var(--ti-steel)}
[data-fig="ti84"] .ti-steel>.iso-shade{fill:var(--ti-steel-side)}
[data-fig="ti84"] .ti-steel>.iso-fill{fill:var(--ti-steel-side)}
[data-fig="ti84"] .ti-key:hover .iso-edge{stroke:var(--anatomy-hi)}
[data-fig="ti84"] .ti-key[data-down] .iso-edge{stroke:var(--anatomy-lit)}
[data-fig="ti84"] .ti-arrow{fill:var(--anatomy-lo);stroke:none}
[data-fig="ti84"] .ti-arrow[data-on]{fill:var(--anatomy-lit)}
[data-fig="ti84"] .ti-status{fill:var(--ti-status)}
[data-fig="ti84"] .ti-small{fill:var(--anatomy-mid);font-family:var(--anatomy-mono);font-size:2.1px;letter-spacing:.02em}
[data-fig="ti84"] .ti-text{fill:var(--anatomy-hi);font-family:var(--anatomy-mono);font-size:4.2px}
[data-fig="ti84"] .ti-readout{font-size:3.4px}
[data-fig="ti84"] .ti-sel{fill:var(--anatomy-lit)}
[data-fig="ti84"] .ti-sel-off{fill:none;stroke:var(--anatomy-lo);stroke-width:.3}
[data-fig="ti84"] .ti-cursor{fill:var(--anatomy-hi);animation:ti-blink 1s steps(1,end) infinite}
[data-fig="ti84"] .ti-axes{fill:none;stroke:var(--anatomy-mid);stroke-width:.8px}
[data-fig="ti84"] .ti-curve{fill:none;stroke:var(--anatomy-lit);stroke-width:1.6px;stroke-linejoin:round}
${materialCss("ti84", {
  ...BENCH,
  case: { base: "#1c1d20" }, // the black slide case
  shell: { base: "#151618", top: "#232428", ink: "#f4f6f8" }, // gold edition: gloss-black top, black sides and back
  goldface: { base: "#bfae7f", top: "#ddd0a6", ink: "#2a2720" }, // champagne-gold keypad face
  keyblack: { base: "#202226", top: "#2b2d32", ink: "#f2f2f2" },
  keygrey: { base: "#a7aaa9", top: "#c9cbca", ink: "#17181a" },
  keywhite: { base: "#d9dad6", top: "#ecece8", ink: "#16181b", vars: { "--ti-num-top": "#ecece8" } },
  key2nd: { base: "#3d9ad8", top: "#58aee6", ink: "#0d1a24" },
  keyalpha: { base: "#58a83c", top: "#6dbd4f", ink: "#0d1a0a" },
  lacquer: { base: "#141417", top: "#26262b" },
  gold: { base: "#b8913c", top: "#d9b45c" },
  steel: { base: "#a9b2b8", top: "#dfe5e8", vars: { "--ti-steel": "#e2e8eb", "--ti-steel-side": "#9aa4aa" } },
})}
${REAL} .iso[data-fig="ti84"]{--ti-lcd:#e4ebe8}
${REAL} [data-fig="ti84"] .ti-bezel{fill:#111215}
${REAL} [data-fig="ti84"] .ti-shift>.iso-edge{stroke:var(--anatomy-hi)}
${REAL} [data-fig="ti84"] .ti-legend{stroke:#2f5fae;opacity:.7}
${REAL} [data-fig="ti84"] .ti-arrow{fill:#5f6366}
${REAL} [data-fig="ti84"] .ti-arrow[data-on]{fill:#17181a}
${REAL} [data-fig="ti84"] .ti-status{fill:#cdd6dd}
${REAL} [data-fig="ti84"] .ti-small{fill:#2a4f93}
${REAL} [data-fig="ti84"] .ti-text,${REAL} [data-fig="ti84"] .ti-cross,${REAL} [data-fig="ti84"] .ti-cursor{fill:#141618}
${REAL} [data-fig="ti84"] .ti-cross{fill:none;stroke:#141618}
${REAL} [data-fig="ti84"] .ti-sel{fill:#141618}
${REAL} [data-fig="ti84"] .ti-sel-off{stroke:#7d868c}
${REAL} [data-fig="ti84"] .ti-axes{stroke:#2a2d30}
${REAL} [data-fig="ti84"] .ti-curve{stroke:#1d55d8}
${REAL} [data-fig="ti84"] .ti-hamon{stroke:#fbfdff;opacity:.9}
${REAL} [data-fig="ti84"] .ti-shine{stroke:#ffffff;opacity:.4;stroke-width:1.2px}
${REAL} [data-fig="ti84"] .ti-key:hover .iso-edge,${REAL} [data-fig="ti84"] .ti-pen:hover .iso-edge{stroke:var(--accent,#7ee787)}
[data-fig="ti84"] .ti-cross{fill:none;stroke:var(--anatomy-hi);stroke-width:1px}
@keyframes ti-blink{50%{opacity:0}}
`;

  return {
    id: "ti84",
    tab: "ti-84",
    file: "calc/ti84-plus-ce.anatomy",
    title: "TI-84 Plus CE",
    hint: "Click keys · type a function · click the pen",
    readout: "Y1= · ZTrig window",
    svg,
    css,
    live,
    controls: `<label>Y1= <input type="text" data-ti="fn" value="sin(X)" spellcheck="false" autocomplete="off" aria-label="Function to graph"></label><select data-ti="zoom" aria-label="Zoom"><option>ZTrig</option><option>ZStandard</option><option>ZDecimal</option></select><button type="button" class="lab-btn" data-ti="graph">graph</button><button type="button" class="lab-btn" data-ti="trace">trace</button>`,
  };
}
