// Fig 4: an LC-3 as a front-panel machine. Register lamps (PC, IR, R0-R7, NZP)
// over a row of bat-handle toggles, and a paper-tape memory running between two
// reels under a read/write head, two rows of eight holes per 16-bit word.
// A real LC-3 interpreter runs a Fibonacci program that stores each term in a
// table, so the tape shuttles between the code and the table like a Turing
// machine's head; every lamp and hole is the machine's actual state.
import { readFileSync } from "node:fs";
import { k, G, WIDTH, HEIGHT, tools, benchPlate, figure, mat, materialCss, labelKit, labelCss, BENCH, REAL } from "./common.mjs";

// ---- a tiny assembler for the program on the tape ---------------------------------
const reg = (r) => Number(r.slice(1));
const imm = (v, bits) => (v < 0 ? v + (1 << bits) : v) & ((1 << bits) - 1);
const ASM = {
  ADDi: (d, s, n) => 0x1000 | (d << 9) | (s << 6) | 0x20 | imm(n, 5),
  ADDr: (d, s, t) => 0x1000 | (d << 9) | (s << 6) | t,
  ANDi: (d, s, n) => 0x5000 | (d << 9) | (s << 6) | 0x20 | imm(n, 5),
  LEA: (d, off) => 0xe000 | (d << 9) | imm(off, 9),
  STR: (s, b, off) => 0x7000 | (s << 9) | (b << 6) | imm(off, 6),
  BR: (n, z, p, off) => (n << 11) | (z << 10) | (p << 9) | imm(off, 9),
  TRAP: (v) => 0xf000 | v,
};
const ORIGIN = 0x3000;
ASM.LD = (d, off) => 0x2000 | (d << 9) | imm(off, 9);
ASM.ST = (r, off) => 0x3000 | (r << 9) | imm(off, 9);
// three programs, each loaded at x3000
const PROGRAMS = [
  {
    name: "Fibonacci",
    words: [
      ASM.ANDi(0, 0, 0), //   x3000  AND R0, R0, #0     a = 0
      ASM.ADDi(1, 0, 1), //   x3001  ADD R1, R0, #1     b = 1
      ASM.LEA(3, 7), //       x3002  LEA R3, TABLE      R3 = x300A
      ASM.STR(1, 3, 0), //    x3003  LOOP STR R1, R3, #0
      ASM.ADDi(3, 3, 1), //   x3004  ADD R3, R3, #1
      ASM.ADDr(2, 0, 1), //   x3005  ADD R2, R0, R1     t = a + b
      ASM.ADDi(0, 1, 0), //   x3006  ADD R0, R1, #0     a = b
      ASM.ADDi(1, 2, 0), //   x3007  ADD R1, R2, #0     b = t (sets CC)
      ASM.BR(0, 0, 1, -6), // x3008  BRp LOOP           until b overflows
      ASM.TRAP(0x25), //      x3009  HALT
    ],
  },
  {
    name: "Multiply 13 x 11",
    words: [
      ASM.LD(1, 7), //        x3000  LD R1, A
      ASM.LD(2, 7), //        x3001  LD R2, B
      ASM.ANDi(3, 3, 0), //   x3002  AND R3, R3, #0
      ASM.ADDr(3, 3, 1), //   x3003  LOOP ADD R3, R3, R1
      ASM.ADDi(2, 2, -1), //  x3004  ADD R2, R2, #-1
      ASM.BR(0, 0, 1, -3), // x3005  BRp LOOP
      ASM.ST(3, 3), //        x3006  ST R3, C
      ASM.TRAP(0x25), //      x3007  HALT
      13, //                  x3008  A .FILL #13
      11, //                  x3009  B .FILL #11
      0, //                   x300A  C .BLKW 1
    ],
  },
  {
    name: "Countdown",
    words: [
      ASM.LD(0, 6), //        x3000  LD R0, N
      ASM.LEA(3, 6), //       x3001  LEA R3, OUT
      ASM.STR(0, 3, 0), //    x3002  LOOP STR R0, R3, #0
      ASM.ADDi(3, 3, 1), //   x3003  ADD R3, R3, #1
      ASM.ADDi(0, 0, -1), //  x3004  ADD R0, R0, #-1
      ASM.BR(0, 1, 1, -4), // x3005  BRzp LOOP
      ASM.TRAP(0x25), //      x3006  HALT
      10, //                  x3007  N .FILL #10
    ],
  },
];

export function build() {
  const CAB = { x: -142, y: -58, w: 284, d: 58, r: 4 };
  const FRONT = 0;
  const TOPZ = 126;
  const PLATE = { x: -156, y: -74, w: 312, d: 98, r: 10 };
  const ROWS = ["PC", "IR", "R0", "R1", "R2", "R3", "R4", "R5", "R6", "R7"];
  const rowZ = (i) => 114 - i * 5.2;
  const colU = (i) => -84 + i * 7 + Math.floor(i / 4) * 3.4;
  const TAPE = { z: 30, half: 8.5, u0: -104, u1: 104, pitch: 8.4, frame: 3.2 };
  const CHANNELS = [-7, -5.2, -3.4, 0.2, 2.0, 3.8, 5.6, 7.4]; // bit 7 .. bit 0 of a frame
  const SPROCKET = -1.6;
  const REELS = [-104, 104];
  const REEL_R = 21;
  const PACK_R = 15;

  const P = k.fitProjection(
    [...k.boxCorners(PLATE, -15, 0), ...k.boxCorners(CAB, 0, TOPZ), [0, FRONT + 9, 46]],
    WIDTH,
    HEIGHT,
    { pad: 16, azimuth: 70, elevation: 24 },
  );
  const { at, S, L, D, byDepth, poly, halo } = tools(P);
  const face = (y = FRONT) => k.sideMatrix([0, y], 0, P, "left");
  const flat = (u0, z0, u1, z1, r, steps = 4) => k.pathOf(k.roundedPlan({ x: u0, y: z0, w: u1 - u0, d: z1 - z0, r }, steps).map(([u, z]) => [u, -z]), true);
  const along = (y) => G.frameOf([0, y, 0], [0, 1, 0], [1, 0, 0], [0, 0, 1]);
  const axisAt = (u, z, y = FRONT) => G.frameOf([u, y, z], [0, 1, 0], [1, 0, 0], [0, 0, 1]);

  function cabinet() {
    const out = [];
    out.push(S(k.slabOf(k.insetPlan(CAB, 3), 0, 6, P, 4), { tone: "lo" }));
    out.push(
      S(k.slabOf(CAB, 6, TOPZ - 6, P, 4, 1.4), {
        tone: "mid",
        inner: L(k.sideSeam(CAB, 12, P, 4) + k.sideSeam(CAB, TOPZ - 6, P, 4), { tone: "faint" }),
      }),
    );
    // top vents and the side: vents and a carry handle
    const vents = [];
    for (let x = -120; x <= 120; x += 8) vents.push(k.planOutline({ x: x - 1.2, y: -46, w: 2.4, d: 30, r: 1.2 }, TOPZ, P, 3));
    out.push(L(vents.join(""), { tone: "faint" }));
    const side = CAB.x + CAB.w;
    const sv = [];
    for (let y = -50; y <= -12; y += 5) sv.push(k.pathOf(k.roundedPlan({ x: y, y: 26, w: 2.2, d: 40, r: 1.1 }, 3).map(([u, z]) => at([side, u, z])), true));
    out.push(L(sv.join(""), { tone: "faint" }));
    out.push(mat(
      "chrome",
      S(k.slabOf({ x: side, y: -44, w: 2, d: 4, r: 0.8 }, 88, 6, P, 2), { tone: "mid" }),
      S(k.slabOf({ x: side, y: -18, w: 2, d: 4, r: 0.8 }, 88, 6, P, 2), { tone: "mid" }),
      S(k.slabOf({ x: side + 2, y: -45, w: 3, d: 32, r: 1.4 }, 88.5, 5, P, 3, 0.3), { tone: "hi" }),
    ));
    out.push(D([[-136, 122], [136, 122], [-136, 4], [136, 4]].map(([u, z]) => at([u, FRONT, z])), { size: 0.5 }));
    // front: three panels, smoked black, set into the case
    const panels = [flat(-130, 62.6, 42, 120, 3), flat(48, 62.6, 132, 120, 3), flat(-132, 8, 132, 52.4, 3)];
    out.push(`<g transform="${face()}">${mat("panel", ...panels.map((d) => `<path class="lc-panel" d="${d}"/>` + L(d, { tone: "lo" })))}</g>`);
    return halo(CAB, 0, 10) + mat("cab", ...out);
  }

  // register lamps, printed row labels, group dividers
  function lamps() {
    const out = [];
    const rules = [], dividers = [];
    ROWS.forEach((name, r) => {
      const z = rowZ(r);
      rules.push(`M${-124} ${-z}H${-124 + 4 + name.length * 3.6}`);
      for (let i = 0; i < 16; i++) out.push(`<circle class="lc-lamp" data-lamp="${r}-${i}" cx="${colU(i)}" cy="${-z}" r="1.7"/>`);
    });
    for (let g = 1; g < 4; g++) {
      const u = (colU(4 * g - 1) + colU(4 * g)) / 2;
      dividers.push(`M${u} ${-62.6}V${-120}`);
    }
    const bezels = ROWS.map((_, r) => Array.from({ length: 16 }, (_, i) => `M${colU(i) + 2.3} ${-rowZ(r)}a2.3 2.3 0 1 0 -4.6 0a2.3 2.3 0 1 0 4.6 0`).join("")).join("");
    // console block: NZP, RUN/HALT, a perforated speaker
    const nzp = ["n", "z", "p"].map((f, i) => `<circle class="lc-lamp" data-flag="${f}" cx="${60 + i * 8}" cy="${-rowZ(1)}" r="1.9"/>`).join("");
    const status = `<circle class="lc-lamp" data-run cx="102" cy="${-rowZ(0)}" r="1.9"/><circle class="lc-lamp lc-halt" data-halt cx="112" cy="${-rowZ(0)}" r="1.9"/>`;
    const nzpRings = [60, 68, 76, 102, 112].map((u, i) => `M${u + 2.6} ${-rowZ(i < 3 ? 1 : 0)}a2.6 2.6 0 1 0 -5.2 0a2.6 2.6 0 1 0 5.2 0`).join("");
    const grid = [];
    for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) grid.push(`M${58 + i * 4 + 0.5} ${-(70 + j * 4)}a.5 .5 0 1 0 -1 0a.5 .5 0 1 0 1 0`);
    return `<g transform="${face()}" class="m m-panel">
      <path class="iso-line" data-tone="lo" d="${bezels}${nzpRings}"/>
      <path class="iso-line" data-tone="faint" d="${dividers.join("")}"/>
      <path class="iso-line" data-tone="lo" data-free="" d="${rules.join("")}M56 ${-rowZ(1) + 4.6}H80M98 ${-rowZ(0) + 4.6}H116"/>
      <path class="lc-perf" d="${grid.join("")}"/>
      ${out.join("")}${nzp}${status}
      ${k.faceTextSvg("translate(110 -104)", "LC-3", { size: 4.2, tone: "mid", anchor: "middle" })}
    </g>`;
  }

  // bat-handle toggles: the switch register, set to x3000 (the program origin)
  // bat-handle toggles: 16 for the switch register (preset to x3000, the
  // origin), then LOAD ADDR, RUN/STOP and STEP. Both lever positions are drawn
  // and the live code shows one.
  const SW_U = [...Array.from({ length: 16 }, (_, i) => colU(i)), 62, 74, 86];
  function toggles() {
    const out = [];
    const Z = 57;
    const order = SW_U.map((u, i) => [u, i]).sort((p, q) => k.depthOf([p[0], FRONT, Z], P) - k.depthOf([q[0], FRONT, Z], P));
    for (const [u, i] of order) {
      const F = axisAt(u, Z);
      const lever = (up) => {
        const L0 = G.frameAlong([u, FRONT + 2.6, Z], G.unit3([0, 0.5, up ? 0.87 : -0.87]));
        return mat(i >= 16 ? "swc" : Math.floor(i / 4) % 2 ? "swb" : "swa", S(G.solidOf([[0, 0.9], [4.6, 0.7], [5.0, 1.1, 1], [5.8, 1.25, 1], [6.6, 0.9, 1], [7.0, 0]], L0, P), { tone: "hi", crease: "lo" }));
      };
      const up = i < 16 ? (ORIGIN >> (15 - i)) & 1 : 0;
      out.push(`<g class="lc-sw" data-sw="${i}">${mat("chrome", S(G.disc(0, 1.0, 2.6, F, P), { tone: "lo" }), S(G.disc(1.0, 2.6, 1.6, F, P), { tone: "mid" }))}<g data-pos="1"${up ? "" : ' style="display:none"'}>${lever(true)}</g><g data-pos="0"${up ? ' style="display:none"' : ""}>${lever(false)}</g></g>`);
    }
    return out.join("");
  }

  // the tape band: guides, reels and the head
  function reel(i) {
    const cx = REELS[i];
    const F = axisAt(cx, TAPE.z);
    const out = [];
    out.push(mat("chrome", S(G.disc(0, 1.2, 7, F, P), { tone: "lo" })));
    out.push(mat("reel", S(G.disc(1.2, 2.4, REEL_R, F, P), { tone: "mid", crease: "faint" })));
    // windows in the flange, showing the wound pack behind; they turn with the reel
    const win = [];
    for (let n = 0; n < 3; n++) {
      const a0 = (n * 120 + 22) * (Math.PI / 180), a1 = (n * 120 + 98) * (Math.PI / 180);
      const pts = [];
      for (let s = 0; s <= 10; s++) { const a = a0 + ((a1 - a0) * s) / 10; pts.push([Math.cos(a) * 17.6, Math.sin(a) * 17.6]); }
      for (let s = 10; s >= 0; s--) { const a = a0 + ((a1 - a0) * s) / 10; pts.push([Math.cos(a) * 8.6, Math.sin(a) * 8.6]); }
      win.push(k.pathOf(pts, true));
    }
    const pack = `M${PACK_R} 0a${PACK_R} ${PACK_R} 0 1 0 ${-2 * PACK_R} 0a${PACK_R} ${PACK_R} 0 1 0 ${2 * PACK_R} 0`;
    out.push(`<g transform="${face(FRONT + 2.4)}"><g transform="translate(${cx} ${-TAPE.z})"><g data-reel="${i}"><clipPath id="lc-win-${i}"><path d="${win.join("")}"/></clipPath><path class="lc-window" d="${win.join("")}"/><path clip-path="url(#lc-win-${i})" class="lc-pack" d="${pack}"/><path class="iso-line" data-tone="lo" d="${win.join("")}"/></g></g></g>`);
    out.push(mat("chrome", S(G.disc(2.4, 4.4, 5.4, F, P), { tone: "hi", crease: "lo" })));
    out.push(`<g class="m m-chrome" transform="${face(FRONT + 4.4)}"><g transform="translate(${cx} ${-TAPE.z})"><path data-hub="${i}" class="iso-line" data-tone="lo" d=""/></g></g>`);
    return out.join("");
  }

  function tapeBand() {
    const out = [];
    // guide pins either side of the head and at each reel
    const pins = [-80, -24, 24, 80].flatMap((u) => [[u, TAPE.z + TAPE.half + 1.6], [u, TAPE.z - TAPE.half - 1.6]]);
    for (const [u, z] of byDepth(pins.map(([u, z]) => [u, z]))) {
      const F = axisAt(u, z);
      out.push(mat("chrome", S(G.disc(0, 3.2, 1.3, F, P), { tone: "mid" })));
    }
    return out.join("");
  }
  function head() {
    const out = [];
    const jaw = (z0, z1) => S(k.slabOf({ x: -9, y: FRONT, w: 18, d: 7, r: 1.2 }, z0, z1 - z0, P, 3, 0.4), { tone: "mid" });
    out.push(jaw(TAPE.z - TAPE.half - 7, TAPE.z - TAPE.half - 0.6));
    out.push(S(k.slabOf({ x: -9, y: FRONT, w: 3, d: 7, r: 0.6 }, TAPE.z - TAPE.half - 0.6, 2 * TAPE.half + 1.2, P, 2), { tone: "lo" }));
    out.push(jaw(TAPE.z + TAPE.half + 0.6, TAPE.z + TAPE.half + 9));
    out.push(D([at([-5, FRONT + 3.5, TAPE.z + TAPE.half + 9]), at([5, FRONT + 3.5, TAPE.z + TAPE.half + 9])], { size: 0.45 }));
    // the head gap: a line across the tape that lights when it reads or punches
    out.push(`<path data-part="gap" class="iso-line" data-tone="lo" style="stroke-width:1.2" d="${k.pathOf([at([0, FRONT + 0.6, TAPE.z - TAPE.half - 0.6]), at([0, FRONT + 0.6, TAPE.z + TAPE.half + 0.6])])}"/>`);
    out.push(`<g transform="${face(FRONT + 7)}"><circle class="lc-lamp" data-part="headlamp" cx="0" cy="${-(TAPE.z + TAPE.half + 4.8)}" r="1.5"/></g>`);
    return mat("head", ...out);
  }

  // ---- labels (toggled by the "labels" button; see labelKit in common.mjs) ----
  // Pills for the upper panel sit on the cabinet's top surface; pills for the
  // switches and the tape sit in a row under the bench, so none covers a part.
  function labels() {
    const { tag, svg } = labelKit(at);
    const onTop = (u) => at([u, CAB.y + CAB.d / 2, TOPZ]);
    const below = (u) => { const [x, y] = at([u, PLATE.y + PLATE.d, -15]); return [x, y + 13]; };
    const to = (part, [tx, ty]) => { const [ax, ay] = at(part); return [tx - ax, ty - ay]; };
    const T = (part, target, text, head = false) => tag(part, to(part, target), text, "middle", head);
    T([colU(5), FRONT, rowZ(0)], onTop(-62), "PC · IR · R0–R7 LAMPS", true);
    T([68, FRONT, rowZ(1)], onTop(50), "NZP FLAGS");
    T([107, FRONT, rowZ(0)], onTop(112), "RUN · HALT");
    T([colU(9), FRONT + 2.6, 60], below(-44), "SWITCH REGISTER");
    T([-60, FRONT, TAPE.z], below(-112), "PAPER TAPE MEMORY", true);
    T([0, FRONT + 3.5, TAPE.z + TAPE.half + 5], below(22), "READ/WRITE HEAD");
    T([74, FRONT + 2.6, 60], below(96), "LOAD · RUN · STEP");
    return svg();
  }

  const tapeClip = `<clipPath id="lc-tape"><rect x="${TAPE.u0}" y="${-(TAPE.z + TAPE.half)}" width="${TAPE.u1 - TAPE.u0}" height="${2 * TAPE.half}"/></clipPath>`;
  const tape = `<g transform="${face(FRONT + 0.4)}">${tapeClip}<g clip-path="url(#lc-tape)"><rect class="lc-tape" x="${TAPE.u0}" y="${-(TAPE.z + TAPE.half)}" width="${TAPE.u1 - TAPE.u0}" height="${2 * TAPE.half}"/><path data-part="holes" class="lc-holes" d=""/><path data-part="cells" class="iso-line" data-tone="faint" d=""/></g><path class="iso-line" data-tone="lo" d="M${TAPE.u0} ${-(TAPE.z + TAPE.half)}H${TAPE.u1}M${TAPE.u0} ${-(TAPE.z - TAPE.half)}H${TAPE.u1}"/></g>`;

  const svg = figure(
    "An LC-3 computer built as a front-panel machine on a bench: rows of lamps show the PC, the instruction register and registers R0 to R7 bit by bit, with N, Z and P flags; a row of toggles holds the start address x3000; below, a punched paper tape holding memory runs between two reels under a read and write head. It runs a program that computes Fibonacci numbers and punches each one onto the tape.",
    [benchPlate(P, PLATE, { h: 10 }), cabinet(), lamps(), tape, tapeBand(), reel(0), reel(1), head(), toggles(), labels()],
  );

  const DATA = { P, ORIGIN, PROGRAMS, TAPE, CHANNELS, SPROCKET, PACK_R, FRONT, ROWS: ROWS.length };

  const live = readFileSync(new URL("./lc3-live.js", import.meta.url), "utf8").trim().replace("__DATA__", () => JSON.stringify(DATA));

  const css = `
[data-fig="lc3"] .lc-lamp{fill:var(--lc-lamp-off);stroke:none;transition:fill .12s}
[data-fig="lc3"] .lc-lamp[data-on]{fill:var(--anatomy-lit);transition:none}
[data-fig="lc3"] .lc-halt[data-on]{fill:var(--anatomy-red)}
[data-fig="lc3"] .lc-perf{fill:var(--anatomy-shade-0);stroke:none}
[data-fig="lc3"] .lc-tape{fill:var(--lc-tape);stroke:none}
[data-fig="lc3"] .lc-holes{fill:var(--anatomy-shade-0);stroke:none}
[data-fig="lc3"] .lc-window{fill:var(--anatomy-shade-0);stroke:none}
[data-fig="lc3"] .lc-pack{fill:var(--lc-pack);stroke:none}
[data-fig="lc3"] .lc-sw,[data-fig="lc3"] .lc-lamp{cursor:pointer}
[data-fig="lc3"] .lc-sw:hover .iso-edge{stroke:var(--anatomy-hi)}
[data-fig="lc3"] .lc-lamp{stroke:transparent;stroke-width:5px}
[data-fig="lc3"] .lc-lamp:hover{stroke:color-mix(in srgb,var(--anatomy-hi) 30%,transparent)}
[data-fig="lc3"] .lc-panel{fill:none;stroke:none}
${labelCss("lc3")}
${materialCss("lc3", {
  ...BENCH,
  cab: { base: "#2a5b8c", top: "#336aa0" }, // blue powder-coated steel
  panel: { base: "#141619", ink: "#e9e4d6" }, // smoked front panels
  chrome: { base: "#9aa2a8", top: "#d5dade" },
  reel: { base: "#aab1b6", top: "#c4cace" }, // aluminium reel flanges
  head: { base: "#26282c", top: "#33363b" },
  swa: { base: "#d8691f", top: "#f08433" }, // switch levers: orange and cream by hex digit,
  swb: { base: "#d9cfb4", top: "#efe7d2" },
  swc: { base: "#b8302a", top: "#d3443b" }, // and red for LOAD, RUN and STEP
})}
${REAL} [data-fig="lc3"] .lc-panel{fill:#16181b}
${REAL} .iso[data-fig="lc3"]{--lc-lamp-off:#3a1714;--lc-tape:#e7d38d;--lc-pack:#c9b26a}
${REAL} [data-fig="lc3"] .lc-lamp[data-on]{fill:#ff5236}
${REAL} [data-fig="lc3"] .lc-halt[data-on]{fill:#ffb21f}
${REAL} [data-fig="lc3"] .lc-holes{fill:#16181b}
${REAL} [data-fig="lc3"] .lc-window{fill:#0e0f11}
${REAL} [data-fig="lc3"] [data-part="cells"]{stroke:#b49c55}
`;

  return {
    id: "lc3",
    tab: "lc-3",
    file: "cpu/lc3-panel.anatomy",
    title: "LC-3 front panel",
    hint: "Flip switches · click lamps to deposit bits",
    readout: "PC x3000 · ready",
    svg,
    css,
    live,
    controls: `<button type="button" class="lab-btn" data-lc="run" aria-pressed="true">run</button><button type="button" class="lab-btn" data-lc="step">step</button><button type="button" class="lab-btn" data-lc="reset">reset</button><button type="button" class="lab-btn" data-sound>♪ sound on</button><select data-lc="prog" aria-label="Program">${PROGRAMS.map((p, i) => `<option value="${i}">${p.name}</option>`).join("")}</select><label>speed <input type="range" data-lc="speed" min="0" max="1" step="0.01" value="0.45" aria-label="Clock speed"></label><button type="button" class="lab-btn" data-lc="labels" aria-pressed="false" title="Show what each part is">○ labels</button>`,
  };
}
