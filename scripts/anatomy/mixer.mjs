// Fig 3: a four-channel DJ controller in the spirit of the Rane Four: four
// channel strips (gain, three-band EQ, filter, line fader, LED meter), a
// crossfader, and a deck either side with a jog wheel, pitch fader, eight
// hot-cue pads, play/cue, an echo paddle and a browse encoder.
//
// It is a working mixer. Two 30-second previews of songs from the lyrics page
// (found through the iTunes Search API, which serves them with open CORS) load
// onto deck A (channel 1) and deck B (channel 2), and every control acts on
// the real audio through Web Audio: trim, a kill EQ (low shelf 120 Hz, peak
// 1 kHz, high shelf 7 kHz, -26..+6 dB), a one-knob low/high-pass filter, the
// line fader (linear taper), a constant-power crossfader, echo, pitch and the
// jog wheel (touch stops the platter, drag scratches, scroll nudges). The
// meters read the real signal after the crossfader. Audio only runs while the
// mixer tab is selected.
import { k, WIDTH, HEIGHT, tools, figure, mat, materialCss, REAL } from "./common.mjs";

export function build() {
  const CASE = { x: -168, y: -104, w: 336, d: 212, r: 9 };
  const TOP = 22;
  const CH_X = [-54, -18, 18, 54];
  const FADER = { y0: 22, y1: 74 };
  const XF = { y: 92, x0: -44, x1: 44 };
  const DECK_X = [-121, 121];
  const JOG = { y: -40, r: 27, dx: [4, -4] }; // jog centre is nudged inward
  const PITCH = { y0: -64, y1: -16, dx: [-33, 33] };
  const LED_N = 12;
  const LED_DB = [-30, -24, -20, -16, -13, -10, -8, -6, -4, -2, 0, 2]; // dBFS thresholds

  const P = k.fitProjection([...k.boxCorners(CASE, 0, TOP + 12)], WIDTH, HEIGHT, { pad: 22, azimuth: 66, elevation: 43 });
  const { at, S, L, D, byDepth, halo } = tools(P);
  const items = [];
  // every part sits on the brushed-aluminium deck plates or the black mixer panel,
  // which sets the colour of its printed ticks and the rings round its holes
  const surfaceOf = (x) => (Math.abs(x) > 80 ? "alu" : "panel");
  const put = (x, y, svg, bias = 0) => items.push([k.depthOf([x, y, TOP], P) + bias, mat(surfaceOf(x), svg)]);

  // ---- knobs ---------------------------------------------------------------------
  const knobs = [];
  function knob(id, x, y, r, { value = 0.5, big = false, ticks = true, encoder = false, ctl = "knob" } = {}) {
    const out = [];
    if (ticks) {
      const t = k.radialTicks(x, y, r + 2.4, 11, 5, TOP, [1.0, 1.8], P, (-150 * Math.PI) / 180, (300 * Math.PI) / 180);
      out.push(L(t.minor, { tone: "lo" }), L(t.major, { tone: "mid" }));
    }
    const h = big ? 7 : 6;
    const zTop = TOP + h;
    out.push(mat(
      "knob",
      S(k.cylinder(x, y, r + 0.9, TOP, 1, P, 32), { tone: "lo" }),
      S(k.cylinder(x, y, r, TOP + 1, h - 1.6, P, 36), { tone: "mid" }),
      L(k.knurl(x, y, r, TOP + 1.4, TOP + h - 2, encoder ? 40 : 28, P, 0.3), { tone: "lo" }),
      mat(encoder ? "encoder" : big ? "filtercap" : "knobcap", S(k.cylinder(x, y, r - 0.7, TOP + h - 1.6, 1.6, P, 36, 0.3), { tone: "hi", crease: "lo" })),
      `<path data-knob="${id}" class="iso-line" data-tone="hi" data-free="start" style="stroke-width:1.1" d="${pointer(x, y, r - 1.4, zTop, value)}"/>`,
    ));
    knobs.push({ id, x, y, r: r - 1.4, z: zTop, value });
    put(x, y, ctl ? `<g data-ctl="${ctl}" data-id="${id}">${out.join("")}</g>` : out.join(""));
  }
  function pointer(x, y, len, z, v) {
    const a = ((-150 + 300 * v) * Math.PI) / 180;
    return k.lineOnTop([x + Math.sin(a) * 1.2, y - Math.cos(a) * 1.2], [x + Math.sin(a) * len, y - Math.cos(a) * len], z, P);
  }

  // ---- buttons and pads -------------------------------------------------------------
  function button(x, y, w, d, { h = 1.8, cls = "", data = "", m = "btn" } = {}) {
    const plan = { x: x - w / 2, y: y - d / 2, w, d, r: Math.min(1.6, w / 4) };
    put(x, y, `<g${data}>${L(k.planOutline(k.insetPlan(plan, -0.8), TOP, P, 3), { tone: "lo" })}${mat(m, S(k.slabOf(plan, TOP, h, P, 3, 0.3), { tone: "mid", className: cls }))}</g>`);
  }
  function roundButton(x, y, r, data, cls, m) {
    put(x, y, `<g${data}>${L(k.ring(x, y, r + 0.9, TOP, P, 28), { tone: "lo" })}${mat(m, S(k.cylinder(x, y, r, TOP, 2, P, 32, 0.3), { tone: "mid", className: cls }))}</g>`);
  }

  // ---- case ------------------------------------------------------------------------
  function chassis() {
    const out = [];
    const feet = byDepth(k.corners(CASE, 16)).map(([x, y]) => S(k.cylinder(x, y, 6, 0, 3, P, 24), { tone: "lo" }));
    out.push(S(k.slabOf(k.insetPlan(CASE, 2), 3, 4, P, 8), { tone: "lo" }));
    out.push(S(k.slabOf(CASE, 7, TOP - 7, P, 8, 1.4), { tone: "mid", inner: L(k.sideSeam(CASE, 10, P, 8), { tone: "faint" }) }));
    const fy = CASE.y + CASE.d;
    out.push(L(k.sideRing([-118, fy, 15], 3.2, "y", P, 28) + k.sideRing([-118, fy, 15], 1.6, "y", P, 20), { tone: "mid" }));
    out.push(L(k.sideRing([-102, fy, 15], 2.4, "y", P, 24) + k.sideRing([-102, fy, 15], 1.1, "y", P, 16), { tone: "mid" }));
    out.push(`<g transform="${k.sideMatrix([0, fy], 0, P, "left")}">${L(flat(96, 12.4, 112, 17.6, 1.4) + flat(116, 12.4, 132, 17.6, 1.4), { tone: "lo" })}${L(flat(98, 13.4, 103, 16.6, 0.8) + flat(125, 13.4, 130, 16.6, 0.8), { tone: "mid" })}</g>`);
    const vents = [];
    for (let y = -80; y <= 60; y += 7) vents.push(k.pathOf(k.roundedPlan({ x: y, y: 11, w: 3.2, d: 7, r: 1.2 }, 3).map(([u, z]) => at([CASE.x + CASE.w, u, z])), true));
    out.push(L(vents.join(""), { tone: "faint" }));
    const screws = k.corners(CASE, 5);
    out.push(L(screws.map(([x, y]) => k.ring(x, y, 1.6, TOP, P, 14)).join(""), { tone: "lo" }));
    out.push(D(screws.map(([x, y]) => at([x, y, TOP])), { size: 0.45 }));
    const body = mat("chassis", ...out.splice(0));
    // the black mixer panel and the two brushed deck plates, inlaid in the top
    const CENTRE = { x: -76, y: -96, w: 152, d: 198, r: 4 };
    out.push(`<path class="mx-plate" d="${k.planOutline(CENTRE, TOP, P, 4)}"/>`, L(k.planOutline(CENTRE, TOP, P, 4), { tone: "lo" }));
    CH_X.forEach((x, c) => {
      const slot = { x: x - 1.4, y: FADER.y0 - 2, w: 2.8, d: FADER.y1 - FADER.y0 + 4, r: 1.4 };
      out.push(`<path class="mx-slot" data-ctl="fader" data-id="${c}" d="${k.planOutline(slot, TOP, P, 3)}"/>`);
      out.push(L(k.planOutline(slot, TOP, P, 3), { tone: "lo" }));
      const strip = { x: x - 13.4, y: FADER.y0 - 1, w: 4, d: FADER.y1 - FADER.y0 + 2, r: 0.6 };
      out.push(S(k.slabOf(strip, TOP, 0.4, P, 2), { tone: "lo", crease: "none" }));
      const t = k.topTicks(FADER.y0, FADER.y1, 2.6, 5, x - 13.4 + 4, TOP + 0.4, [-1.6, -3], P, "y");
      out.push(L(t.minor, { tone: "lo" }), L(t.major, { tone: "mid" }));
    });
    const xs = { x: XF.x0 - 2, y: XF.y - 1.4, w: XF.x1 - XF.x0 + 4, d: 2.8, r: 1.4 };
    out.push(`<path class="mx-slot" data-ctl="xf" d="${k.planOutline(k.insetPlan(xs, -5), TOP, P, 3)}" style="fill-opacity:.35"/>`);
    out.push(`<path class="mx-slot" d="${k.planOutline(xs, TOP, P, 3)}"/>`);
    out.push(L(k.planOutline(xs, TOP, P, 3), { tone: "lo" }));
    out.push(L(k.planOutline(k.insetPlan(xs, -5), TOP, P, 3), { tone: "faint" }));
    out.push(k.faceTextSvg(k.topMatrix([0, -100], TOP, P, "x"), "FOUR", { size: 3.4, tone: "mid", anchor: "middle" }));
    const centre = mat("panel", ...out.splice(0));
    for (const dx of DECK_X) {
      const plate = { x: dx - 38, y: -96, w: 76, d: 198, r: 4 };
      out.push(`<path class="mx-plate" d="${k.planOutline(plate, TOP, P, 4)}"/>`, L(k.planOutline(plate, TOP, P, 4), { tone: "faint" }));
    }
    // pitch fader slots, with a centre detent mark
    DECK_X.forEach((dx, side) => {
      const x = dx + PITCH.dx[side];
      const slot = { x: x - 1.2, y: PITCH.y0 - 2, w: 2.4, d: PITCH.y1 - PITCH.y0 + 4, r: 1.2 };
      out.push(`<path class="mx-slot" data-ctl="pitch" data-id="${side}" d="${k.planOutline(slot, TOP, P, 3)}"/>`);
      out.push(L(k.planOutline(slot, TOP, P, 3), { tone: "lo" }));
      const mid = (PITCH.y0 + PITCH.y1) / 2;
      const sx = side ? x - 4.6 : x + 2.6;
      out.push(L(k.planOutline({ x: sx, y: mid - 0.6, w: 2, d: 1.2, r: 0.6 }, TOP, P, 2), { tone: "mid" }));
    });
    const decks = mat("alu", ...out.splice(0));
    for (const x of CH_X) out.push(`<path class="mx-meter" d="${k.planOutline({ x: x + 9.6, y: -92, w: 5.2, d: 78, r: 1 }, TOP, P, 2)}"/>`, L(k.planOutline({ x: x + 9.6, y: -92, w: 5.2, d: 78, r: 1 }, TOP, P, 2), { tone: "lo" }));
    return halo(CASE, 0, 8) + mat("rubber", ...feet) + body + centre + decks + mat("panel", ...out);
  }
  function flat(x0, z0, x1, z1, r) {
    return k.pathOf(k.roundedPlan({ x: x0, y: z0, w: x1 - x0, d: z1 - z0, r }, 3).map(([u, z]) => [u, -z]), true);
  }

  // ---- jog wheels --------------------------------------------------------------------
  const JZ = TOP + 1.2 + 3.4; // platter top
  function jog(side) {
    const x = DECK_X[side] + JOG.dx[side], y = JOG.y, r = JOG.r;
    const out = [];
    out.push(L(k.ring(x, y, r + 3.6, TOP, P, 96), { tone: "lo" }));
    out.push(mat("knob", S(k.cylinder(x, y, r + 2.4, TOP, 1.2, P, 96), { tone: "lo" })));
    out.push(mat(
      "platter",
      `<g class="mx-platter" data-touch="${side}">${S(k.cylinder(x, y, r, TOP + 1.2, 3.4, P, 96, 0.6), { tone: "mid" })}</g>`,
      L(k.knurl(x, y, r, TOP + 1.6, JZ - 0.5, 120, P, 0.3), { tone: "lo" }),
      L(k.ring(x, y, r - 3, JZ, P, 96) + k.ring(x, y, 13, JZ, P, 64), { tone: "faint" }),
      `<path data-jog-dots="${side}" class="mx-strobe" d=""/>`,
    ));
    out.push(mat("knob", S(k.cylinder(x, y, 11, JZ, 0.6, P, 64), { tone: "lo", className: "mx-jogcap" })));
    out.push(`<path data-jog-ring="${side}" class="mx-progress" d=""/>`);
    out.push(`<path data-jog-mark="${side}" class="iso-line" data-tone="lit" style="stroke-width:1.4" d="${k.lineOnTop([x, y - 13.4], [x, y - r + 1.2], JZ, P)}"/>`);
    put(x, y, `<g data-ctl="jog" data-id="${side}">${out.join("")}</g>`);
  }

  // ---- channel strips -----------------------------------------------------------------
  const leds = [];
  CH_X.forEach((x, c) => {
    knob(`gain${c}`, x, -84, 5, { value: 0.5 });
    knob(`hi${c}`, x, -67, 5.4, { value: 0.5 });
    knob(`mid${c}`, x, -50, 5.4, { value: 0.5 });
    knob(`low${c}`, x, -33, 5.4, { value: 0.5 });
    knob(`flt${c}`, x, -13, 6.4, { value: 0.5, big: true });
    button(x, 8, 9, 5.4, { cls: "mx-cue", m: "orange" });
    for (let n = 0; n < LED_N; n++) {
      const y = -20 - n * 6.2;
      leds.push(`<path class="mx-led" data-led="${c}-${n}"${n >= 10 ? ' data-hot=""' : n >= 8 ? ' data-warm=""' : ""} d="${k.planOutline({ x: x + 10.4, y: y - 2.2, w: 3.6, d: 4.4, r: 0.8 }, TOP, P, 2)}"/>`);
    }
  });

  DECK_X.forEach((dx, side) => {
    const s = side ? -1 : 1; // mirror toward the centre
    knob(side ? "booth" : "master", dx - 24 * s, -84, 5, { value: side ? 0.62 : 0.6, ctl: side ? "" : "knob" });
    knob(`fx${side}`, dx - 6 * s, -84, 5.6, { value: 0.45, encoder: true, ticks: false });
    // echo paddle
    const px = dx + 20 * s;
    const pad = { x: px - 6, y: -90, w: 12, d: 12, r: 2 };
    put(px, -84, `<g data-ctl="echo" data-id="${side}">${mat("btn", S(k.slabOf(pad, TOP, 2.4, P, 3, 0.3), { tone: "mid" }))}<g class="mx-paddle">${mat("chrome", S(k.slabOf({ x: px - 1.4, y: -95, w: 2.8, d: 12, r: 1.2 }, TOP + 2.4, 2.4, P, 3), { tone: "hi" }))}</g></g>`);
    jog(side);
    // eight hot-cue pads
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        const x = dx - 24 + 16 * c, y = 4 + 16 * r;
        const plan = { x: x - 6.8, y: y - 6.8, w: 13.6, d: 13.6, r: 1.8 };
        put(x, y, `<g class="mx-pad" data-ctl="pad" data-id="${side}" data-pad="${r * 4 + c}">${L(k.planOutline(k.insetPlan(plan, -0.9), TOP, P, 3), { tone: "lo" })}${mat(`pad${r * 4 + c}`, S(k.slabOf(plan, TOP, 2.6, P, 3, 0.4), { tone: "mid" }))}</g>`);
      }
    }
    // pad modes (hot cue, loop, roll, sampler), each in its own colour
    [-24, -8, 8, 24].forEach((ox, i) => button(dx + ox, 36, 12, 4.4, { cls: "mx-mode", m: ["red", "blue", "violet", "green"][i] }));
    // transport: cue and play are round, sync and shift square
    roundButton(dx - 24 * s, 54, 5.6, ` data-ctl="cue" data-id="${side}"`, "mx-cuebtn", "orange");
    roundButton(dx - 9 * s, 54, 5.6, ` data-ctl="play" data-id="${side}"`, "mx-playbtn", "green");
    button(dx + 8 * s, 54, 11, 7);
    button(dx + 23 * s, 54, 11, 7);
    // stem mutes: drums, bass, melody, vocals
    [-24, -8, 8, 24].forEach((ox, i) => button(dx + ox, 70, 12, 5.4, { cls: "mx-stem", m: ["yellow", "cyan", "pink", "lime"][i] }));
    knob(`load${side}`, dx - 16 * s, 87, 5.4, { value: 0.5, encoder: true, ticks: false, ctl: "load" });
    button(dx + 2 * s, 87, 12, 6);
    knob(side ? "cuemix" : "cuevol", dx + 20 * s, 87, 5, { value: 0.5, ctl: "" });
  });

  // pitch fader caps (moving)
  const pitchCap = (side) => {
    const x = DECK_X[side] + PITCH.dx[side], y = (PITCH.y0 + PITCH.y1) / 2;
    const plan = { x: x - 4, y: y - 3, w: 8, d: 6, r: 1.2 };
    return `<g data-ctl="pitch" data-id="${side}"><g data-pitch="${side}">${mat("knob", S(k.slabOf(k.insetPlan(plan, 1.8), TOP, 1.6, P, 2), { tone: "lo" }))}${mat("cap", S(k.slabOf(plan, TOP + 1.6, 3.6, P, 3, 0.3), { tone: "hi", crease: "lo" }))}${L(k.lineOnTop([plan.x + 0.2, y], [plan.x + plan.w - 0.2, y], TOP + 5.2, P), { tone: "lit" })}</g></g>`;
  };
  DECK_X.forEach((dx, side) => put(dx + PITCH.dx[side], (PITCH.y0 + PITCH.y1) / 2, pitchCap(side), 0.5));

  const faderCap = (x, y, horizontal) => {
    const plan = horizontal ? { x: x - 4, y: y - 6, w: 8, d: 12, r: 1.4 } : { x: x - 6, y: y - 4, w: 12, d: 8, r: 1.4 };
    const out = [mat("knob", S(k.slabOf(k.insetPlan(plan, 2.4), TOP, 2, P, 2), { tone: "lo" }))];
    out.push(mat("cap", S(k.slabOf(plan, TOP + 2, 5, P, 3, 0.4), { tone: "hi", crease: "lo" })));
    const z = TOP + 7;
    out.push(L(horizontal ? k.lineOnTop([x, plan.y + 0.2], [x, plan.y + plan.d - 0.2], z, P) : k.lineOnTop([plan.x + 0.2, y], [plan.x + plan.w - 0.2, y], z, P), { tone: "lit" }));
    return out.join("");
  };

  items.sort((a, b) => a[0] - b[0]);
  const faders = CH_X.map((x, c) => `<g class="m m-panel" data-ctl="fader" data-id="${c}"><g data-fader="${c}" transform="">${faderCap(x, FADER.y1, false)}</g></g>`).join("");
  const xfader = `<g class="m m-panel" data-ctl="xf"><g data-part="xfader" transform="">${faderCap(0, XF.y, true)}</g></g>`;

  // ---- labels ---------------------------------------------------------------------------
  // The "labels" toggle in the control bar shows this layer: a tag on every part
  // you can play with, saying what it does. Each tag is a dot on the part, a
  // leader to a pill, and the pill, placed by hand in screen space (offsets
  // from the part) so none of them cover the controls they name. Drawn last,
  // above everything, and never catches the pointer.
  function labels() {
    const out = [];
    const CW = 4.35, FS = 7.2; // mono glyph width at font-size FS (svg units)
    const f = (v) => v.toFixed(1);
    function pill(tx, ty, text, anchor, cls = "") {
      const w = text.length * CW + 6, h = FS + 4;
      const x0 = anchor === "middle" ? tx - w / 2 : anchor === "end" ? tx - w : tx;
      const xt = anchor === "middle" ? tx : anchor === "end" ? tx - 3 : tx + 3;
      return `<rect class="mx-lbl-bg${cls}" x="${f(x0)}" y="${f(ty - h / 2)}" width="${f(w)}" height="${f(h)}" rx="2"/><text class="mx-lbl${cls}" x="${f(xt)}" y="${f(ty + FS * 0.36)}" text-anchor="${anchor}">${text}</text>`;
    }
    // tag(part in plan, screen offset to the pill, text, anchor of the text)
    function tag(p, [ox, oy], text, anchor = "middle", cls = "") {
      const [ax, ay] = at(p);
      out.push(`<path class="mx-lbl-lead" d="M${f(ax)} ${f(ay)}L${f(ax + ox)} ${f(ay + oy)}"/><circle class="mx-lbl-dot" cx="${f(ax)}" cy="${f(ay)}" r="1.4"/>`);
      out.push(pill(ax + ox, ay + oy, text, anchor, cls));
    }
    // channel strips: the rows are the same on all four, so each row is named
    // once, beside the first strip; the column heads say which deck each feeds
    const KZ = TOP + 6;
    [["GAIN", -84], ["HI EQ", -67], ["MID EQ", -50], ["LOW EQ", -33], ["FILTER", -13]].forEach(([t, y]) => tag([CH_X[0], y, KZ], [-12, 1], t, "end"));
    tag([CH_X[0] - 1.4, (FADER.y0 + FADER.y1) / 2, TOP], [-14, 0], "VOLUME", "end");
    tag([CH_X[1], -96, TOP], [3, -14], "DECK A", "middle", " mx-lbl-head");
    tag([CH_X[2], -96, TOP], [3, -14], "DECK B", "middle", " mx-lbl-head");
    tag([0, XF.y + 2, TOP], [0, 26], "CROSSFADER A ↔ B", "middle");
    // the decks: A sits up and to the left, B down and to the right, so each
    // deck's tags lean out toward its own corner of the case
    DECK_X.forEach((dx, side) => {
      const s = side ? -1 : 1, a = side === 0;
      const jx = dx + JOG.dx[side];
      if (a) tag([dx - 24, -84, KZ], [-14, -30], "MASTER");
      tag([dx - 6 * s, -84, KZ], a ? [18, -27] : [30, -22], "ECHO TIME", a ? "middle" : "start");
      tag([dx + 20 * s, -86, TOP + 4], a ? [40, -24] : [-8, -26], "ECHO ON", "middle");
      tag([dx + PITCH.dx[side], (PITCH.y0 + PITCH.y1) / 2, TOP + 5], a ? [-20, -10] : [24, 6], "PITCH", a ? "end" : "start");
      tag([dx - 24 * s, a ? 20 : 4, TOP + 2.6], a ? [-34, -4] : [36, 14], "HOT CUES", a ? "end" : "start");
      tag([dx - 24 * s, 54, TOP + 2], a ? [-26, -12] : [32, 10], "CUE", a ? "end" : "start");
      tag([dx - 9 * s, 54, TOP + 2], a ? [24, 70] : [52, 50], "PLAY", a ? "middle" : "start");
      tag([dx - 16 * s, 87, KZ], a ? [-22, 38] : [-36, 44], "RANDOM SONG", "middle");
      // the jog wheel's tag sits on its own centre cap
      const [cx, cy] = at([jx, JOG.y, JZ]);
      out.push(pill(cx, cy - 5, a ? "DECK A" : "DECK B", "middle", " mx-lbl-head"), pill(cx, cy + 7, "JOG · SCRATCH", "middle"));
    });
    return `<g class="mx-labels" aria-hidden="true">${out.join("")}</g>`;
  }

  const svg = figure(
    "A four-channel DJ controller in the spirit of the Rane Four: four channel strips with gain, three-band EQ and filter knobs, line faders and LED meters, a crossfader, and a deck on either side with a jog wheel, pitch fader, eight hot-cue pads, play and cue buttons, an echo paddle and a browse encoder. It plays previews of two songs from the lyrics page and every control acts on the sound.",
    [chassis(), leds.join(""), items.map((i) => i[1]).join(""), faders, xfader, labels()],
  );

  const DATA = {
    P, TOP, CH_X, FADER, XF, LED_DB, JOG, PITCH, JZ, DECK_X,
    knobs: Object.fromEntries(knobs.map((n) => [n.id, n])),
  };

  const live = `(function (root, api) {
const D = ${JSON.stringify(DATA)};
const P = D.P;
const $ = (s) => root.querySelector(s);
const $$ = (s) => Array.from(root.querySelectorAll(s));
const leds = [0, 1, 2, 3].map((c) => Array.from({ length: 12 }, (_, n) => $('[data-led="' + c + "-" + n + '"]')));
const faderEls = [0, 1, 2, 3].map((c) => $('[data-fader="' + c + '"]'));
const xfEl = $('[data-part="xfader"]');
const pads = [0, 1].map((d) => $$('[data-pad][data-id="' + d + '"]'));
const knobEls = {};
$$("[data-knob]").forEach((e) => { knobEls[e.getAttribute("data-knob")] = e; });
const jogMarks = [0, 1].map((d) => $('[data-jog-mark="' + d + '"]'));
const jogDots = [0, 1].map((d) => $('[data-jog-dots="' + d + '"]'));
const jogRings = [0, 1].map((d) => $('[data-jog-ring="' + d + '"]'));
const platters = [0, 1].map((d) => $('[data-touch="' + d + '"]'));
const pitchEls = [0, 1].map((d) => $('[data-pitch="' + d + '"]'));
const playBtns = $$('[data-ctl="play"]'), cueBtns = $$('[data-ctl="cue"]'), echoEls = $$('[data-ctl="echo"]');
const C = api.controls;
const btnPlay = C && C.querySelector('[data-mx="play"]'), btnShuffle = C && C.querySelector('[data-mx="shuffle"]');
const btnLabels = C && C.querySelector('[data-mx="labels"]');
const qEl = C && C.querySelector('[data-mx="q"]'), listEl = C && C.querySelector('[data-mx="results"]');
const creditEl = C && C.querySelector('[data-mx="credit"]');
const nowEls = C ? [C.querySelector('[data-mx="a"]'), C.querySelector('[data-mx="b"]')] : [null, null];

// ---- control state -----------------------------------------------------------
const val = {};
for (const id in D.knobs) val[id] = D.knobs[id].value;
const faders = [0.8, 0.85, 0.85, 0.8];
let xf = 0, master = val.master;
const W0 = (2 * Math.PI * 100) / 3 / 60; // 33 1/3 rpm in rad/s
const decks = [0, 1].map((d) => ({
  ch: d + 1, song: null, buf: null, src: null, playing: false, loading: false,
  p0: 0, t0: 0, rate: 1, pitch: 0, nudge: 0, touched: false, jogVel: 0, jogAcc: 0, angle: 0,
  echo: false, nodes: null, level: 0,
}));
// deck A is channel 2 and deck B channel 3 (strips are laid out 3-1-2-4 style)
decks[0].ch = 1; decks[1].ch = 2;

// ---- audio -------------------------------------------------------------------
let ctx = null, out = null, selected = false, started = false, frame = 0, prev = 0, running = false, lyrics = null;
const levels = [0, 0, 0, 0];
const dbOf = (g) => (g > 1e-6 ? 20 * Math.log10(g) : -120);
const eqDb = (v) => (v < 0.5 ? -26 + 52 * v : (v - 0.5) * 12);
const trimDb = (v) => (v - 0.5) * 24;
function nodesFor(deck) {
  const n = {};
  n.trim = ctx.createGain();
  n.low = ctx.createBiquadFilter(); n.low.type = "lowshelf"; n.low.frequency.value = 120;
  n.mid = ctx.createBiquadFilter(); n.mid.type = "peaking"; n.mid.frequency.value = 1000; n.mid.Q.value = 0.7;
  n.hi = ctx.createBiquadFilter(); n.hi.type = "highshelf"; n.hi.frequency.value = 7000;
  n.flt = ctx.createBiquadFilter(); n.flt.type = "lowpass"; n.flt.frequency.value = 22000; n.flt.Q.value = 0.9;
  n.fader = ctx.createGain(); n.xf = ctx.createGain();
  n.an = ctx.createAnalyser(); n.an.fftSize = 1024;
  n.send = ctx.createGain(); n.send.gain.value = 0;
  n.delay = ctx.createDelay(2); n.fb = ctx.createGain(); n.fb.gain.value = 0.42;
  n.trim.connect(n.low); n.low.connect(n.mid); n.mid.connect(n.hi); n.hi.connect(n.flt); n.flt.connect(n.fader);
  n.fader.connect(n.xf); n.xf.connect(n.an); n.xf.connect(out);
  n.xf.connect(n.send); n.send.connect(n.delay); n.delay.connect(n.fb); n.fb.connect(n.delay); n.delay.connect(out); n.delay.connect(n.an);
  n.buf = new Float32Array(n.an.fftSize);
  return n;
}
function ensureAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    out = ctx.createGain(); out.connect(ctx.destination);
    decks.forEach((d) => { d.nodes = nodesFor(d); });
    applyAll();
  }
  if (ctx.state === "suspended") ctx.resume();
  return true;
}
const posOf = (d) => {
  if (!d.buf) return 0;
  const p = d.playing && ctx ? d.p0 + (ctx.currentTime - d.t0) * d.rate : d.p0;
  return ((p % d.buf.duration) + d.buf.duration) % d.buf.duration;
};
function setRate(d, rate) {
  if (Math.abs(rate - d.rate) < 1e-4) return;
  if (ctx) { d.p0 = posOf(d); d.t0 = ctx.currentTime; }
  d.rate = rate;
  if (d.src) d.src.playbackRate.setValueAtTime(Math.max(0, rate), ctx.currentTime);
}
function startSrc(d, at) {
  if (d.src) { try { d.src.stop(); } catch (e) {} d.src.disconnect(); d.src = null; }
  if (!d.buf || !ctx) return;
  const s = ctx.createBufferSource();
  s.buffer = d.buf; s.loop = true; s.playbackRate.value = Math.max(0, d.rate);
  s.connect(d.nodes.trim);
  s.start(0, at);
  d.src = s; d.p0 = at; d.t0 = ctx.currentTime;
}
function play(d, on) {
  if (on && !selected) return; // audio only ever runs while the mixer tab is showing
  if (on && (!d.buf || !ensureAudio())) { if (!d.buf && !d.loading) load(d).then(() => play(d, true)); return; }
  if (on === d.playing) return;
  if (on) { startSrc(d, d.p0); d.playing = true; }
  else { d.p0 = posOf(d); if (d.src) { try { d.src.stop(); } catch (e) {} d.src.disconnect(); d.src = null; } d.playing = false; }
  api.hold(decks.some((x) => x.playing));
}
function jump(d, at) {
  if (!d.buf) return;
  if (d.playing) startSrc(d, at); else d.p0 = at;
}
function applyDeck(d) {
  if (!d.nodes) return;
  const n = d.nodes, c = d.ch, t = ctx.currentTime;
  n.trim.gain.setTargetAtTime(Math.pow(10, trimDb(val["gain" + c]) / 20), t, 0.02);
  n.low.gain.setTargetAtTime(eqDb(val["low" + c]), t, 0.02);
  n.mid.gain.setTargetAtTime(eqDb(val["mid" + c]), t, 0.02);
  n.hi.gain.setTargetAtTime(eqDb(val["hi" + c]), t, 0.02);
  const f = val["flt" + c];
  if (f < 0.48) { n.flt.type = "lowpass"; n.flt.frequency.setTargetAtTime(22000 * Math.pow(60 / 22000, (0.48 - f) / 0.48), t, 0.02); }
  else if (f > 0.52) { n.flt.type = "highpass"; n.flt.frequency.setTargetAtTime(20 * Math.pow(8000 / 20, (f - 0.52) / 0.48), t, 0.02); }
  else { n.flt.type = "lowpass"; n.flt.frequency.setTargetAtTime(22000, t, 0.02); }
  n.fader.gain.setTargetAtTime(faders[c], t, 0.015);
  const g = xfGains(xf);
  n.xf.gain.setTargetAtTime(d === decks[0] ? g[0] : g[1], t, 0.01);
  n.send.gain.setTargetAtTime(d.echo ? 0.55 : 0, t, 0.05);
  n.delay.delayTime.setTargetAtTime(0.08 + 0.72 * val["fx" + decks.indexOf(d)], t, 0.05);
}
function applyAll() { if (!ctx) return; decks.forEach(applyDeck); out.gain.setTargetAtTime(Math.pow(master, 2) * 1.6, ctx.currentTime, 0.02); }
function xfGains(x) { return [Math.cos((Math.PI / 2) * x), Math.sin((Math.PI / 2) * x)]; }

// ---- songs from the lyrics page, previews from the iTunes Search API ----------
const norm = (s) => s.toLowerCase().replace(/\\(.*?\\)/g, "").replace(/[^a-z0-9]/g, "");
async function songs() {
  if (!lyrics) { const r = await fetch(api.data.lyricsUrl); lyrics = (await r.json()).filter((s) => s.artist && s.song); }
  return lyrics;
}
async function preview(s) {
  const r = await fetch("https://itunes.apple.com/search?media=music&entity=song&limit=10&term=" + encodeURIComponent(s.artist + " " + s.song));
  const j = await r.json();
  const a = norm(s.artist), t = norm(s.song);
  const ok = (x) => x.previewUrl && norm(x.artistName).includes(a);
  return j.results.find((x) => ok(x) && norm(x.trackName).startsWith(t)) || j.results.find((x) => ok(x) && norm(x.trackName).includes(t)) || null;
}
async function decode(url) {
  const bytes = await (await fetch(url)).arrayBuffer();
  return ctx.decodeAudioData(bytes);
}
// put a decoded preview on a deck; it keeps playing if it was (or if asked to)
function mount(d, s, buf, autoplay) {
  const wasPlaying = d.playing;
  if (d.playing) play(d, false);
  d.buf = buf; d.song = s; d.p0 = 0;
  if ((wasPlaying || autoplay) && selected) play(d, true);
}
// the shuffle: a random song from the lyrics page
async function load(d) {
  if (d.loading) return;
  const ticket = (d.ticket = (d.ticket || 0) + 1);
  d.loading = true; d.note = ""; showSongs(); say();
  try {
    ensureAudio();
    const list = await songs();
    const other = decks.find((x) => x !== d).song;
    for (let tries = 0; tries < 6; tries++) {
      const s = list[Math.floor(Math.random() * list.length)];
      if ((other && other.song === s.song) || (d.song && d.song.song === s.song)) continue;
      const hit = await preview(s).catch(() => null);
      if (!hit) continue;
      const buf = await decode(hit.previewUrl);
      if (ticket === d.ticket) mount(d, s, buf, false);
      break;
    }
  } catch (e) { console.warn("mixer: could not load a preview", e); }
  if (ticket !== d.ticket) return; // a search pick took over this deck
  d.loading = false; showSongs(); say();
}
// a song the visitor picked from the search box
async function loadPicked(d, s) {
  if (!ensureAudio()) return;
  started = true;
  const ticket = (d.ticket = (d.ticket || 0) + 1); // a newer pick on this deck wins
  d.loading = true; d.note = ""; showSongs(); say();
  let buf = null;
  try {
    // iTunes previews always decode (open CORS); a Spotify result is matched to
    // its iTunes preview, falling back to Spotify's own preview if it has one
    let url = s.source === "itunes" ? s.preview : null;
    if (!url) {
      const hit = await preview({ song: s.song.split(" - ")[0], artist: s.artist.split(",")[0] }).catch(() => null);
      url = hit ? hit.previewUrl : s.preview;
    }
    if (url) buf = await decode(url).catch(() => null);
  } catch (e) { console.warn("mixer: could not load that song", e); }
  if (ticket !== d.ticket) return;
  d.loading = false;
  if (buf) mount(d, s, buf, true);
  else flash(d, "no preview for " + s.song);
  showSongs(); say();
}
function flash(d, text) {
  d.note = text;
  clearTimeout(d.noteTimer);
  d.noteTimer = setTimeout(() => { d.note = ""; showSongs(); }, 3500);
}
function showSongs() {
  decks.forEach((d, i) => {
    if (!nowEls[i]) return;
    nowEls[i].textContent = (i ? "B: " : "A: ") + (d.loading ? "loading…" : d.note ? d.note : d.song ? d.song.song + " — " + d.song.artist : "empty");
    nowEls[i].title = d.song ? d.song.song + " — " + d.song.artist : "";
  });
  if (btnPlay) btnPlay.textContent = decks.some((d) => d.playing) ? "❚❚ pause" : "▶ play";
}
async function startAll() {
  if (!ensureAudio()) return;
  started = true;
  await Promise.all(decks.map((d) => (d.buf ? null : load(d))));
  if (selected) decks.forEach((d) => play(d, true));
  showSongs();
}
function pauseAll() { decks.forEach((d) => play(d, false)); showSongs(); }

// ---- search: Spotify through the site when it has a key, else iTunes ----------
const searchUrl = api.data.musicSearchUrl || "";
let found = [], active = -1, searchSeq = 0, searchTimer = 0;
async function searchItunes(q) {
  const r = await fetch("https://itunes.apple.com/search?media=music&entity=song&limit=12&term=" + encodeURIComponent(q));
  const j = await r.json();
  return j.results.filter((x) => x.previewUrl).slice(0, 8).map((x) => ({
    song: x.trackName, artist: x.artistName, album: x.collectionName || "", art: x.artworkUrl100 || x.artworkUrl60 || "", preview: x.previewUrl, source: "itunes",
  }));
}
async function searchSongs(q) {
  if (searchUrl) {
    try {
      const r = await fetch(searchUrl + "?q=" + encodeURIComponent(q));
      if (r.ok) return (await r.json()).results.map((x) => Object.assign(x, { source: "spotify" }));
    } catch (e) {}
  }
  return searchItunes(q);
}
// which deck a picked song goes to when no deck was named: the idle one if
// one deck is playing, else the one the crossfader favours (so it is heard)
function autoDeck() {
  const p = decks.map((d) => d.playing);
  if (p[0] !== p[1]) return p[0] ? decks[1] : decks[0];
  if (p[0]) return xf < 0.5 ? decks[1] : decks[0];
  return xf <= 0.5 ? decks[0] : decks[1];
}
function openList(on) {
  if (!listEl) return;
  listEl.hidden = !on;
  qEl.setAttribute("aria-expanded", on ? "true" : "false");
  if (!on) { active = -1; qEl.removeAttribute("aria-activedescendant"); }
}
function mark(i) {
  const items = listEl.querySelectorAll("[role=option]");
  active = items.length ? (i + items.length) % items.length : -1;
  items.forEach((el, n) => el.setAttribute("aria-selected", n === active ? "true" : "false"));
  if (active >= 0) { qEl.setAttribute("aria-activedescendant", items[active].id); items[active].scrollIntoView({ block: "nearest" }); }
}
function renderList(state) {
  listEl.textContent = "";
  const note = (text) => { const li = document.createElement("li"); li.className = "mx-r-note"; li.textContent = text; listEl.appendChild(li); };
  if (state === "loading") note("searching…");
  else if (state === "error") note("search failed, try again");
  else if (!found.length) note("no songs with a preview found");
  found.forEach((s, i) => {
    const li = document.createElement("li");
    li.id = "mx-opt-" + i; li.setAttribute("role", "option"); li.setAttribute("aria-selected", "false"); li.dataset.i = i;
    const img = document.createElement("img");
    img.alt = ""; img.loading = "lazy"; img.width = 30; img.height = 30;
    if (s.art) img.src = s.art; else img.className = "mx-r-noart";
    const txt = document.createElement("span"); txt.className = "mx-r-text";
    const t = document.createElement("b"); t.textContent = s.song;
    const a = document.createElement("span"); a.textContent = s.artist + (s.album ? " · " + s.album : "");
    txt.append(t, a);
    const to = document.createElement("span"); to.className = "mx-r-to";
    ["A", "B"].forEach((name, n) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "lab-btn"; b.textContent = name; b.dataset.deck = n; b.tabIndex = -1;
      b.title = "load onto deck " + name;
      to.appendChild(b);
    });
    li.append(img, txt, to);
    listEl.appendChild(li);
  });
  openList(true);
}
function pick(i, deck) {
  const s = found[i];
  if (!s) return;
  openList(false);
  qEl.blur();
  api.poke();
  loadPicked(deck == null ? autoDeck() : decks[deck], s);
}
async function runSearch() {
  const q = qEl.value.trim();
  const seq = ++searchSeq;
  if (q.length < 2) { found = []; openList(false); return; }
  renderList("loading");
  try {
    const res = await searchSongs(q);
    if (seq !== searchSeq) return;
    found = res; renderList(); mark(0);
  } catch (e) {
    if (seq !== searchSeq) return;
    found = []; renderList("error");
  }
}
if (qEl && listEl) {
  if (creditEl) creditEl.textContent = searchUrl ? "search via Spotify · previews via Apple iTunes" : "previews via Apple iTunes";
  qEl.addEventListener("input", () => { clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 280); api.poke(); });
  qEl.addEventListener("focus", () => { if (found.length && qEl.value.trim().length >= 2) { renderList(); mark(0); } });
  qEl.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (listEl.hidden && found.length) renderList(); mark(active + (e.key === "ArrowDown" ? 1 : -1)); }
    else if (e.key === "Enter") { e.preventDefault(); if (!listEl.hidden && active >= 0) pick(active, null); else { clearTimeout(searchTimer); runSearch(); } }
    else if (e.key === "Escape") { if (!listEl.hidden) { e.preventDefault(); openList(false); } else qEl.value = ""; }
  });
  // mousedown, not click, so picking happens before the input's blur closes the list
  listEl.addEventListener("mousedown", (e) => {
    const li = e.target.closest("[role=option]");
    if (!li) return;
    e.preventDefault();
    const b = e.target.closest("[data-deck]");
    pick(+li.dataset.i, b ? +b.dataset.deck : null);
  });
  listEl.addEventListener("mousemove", (e) => { const li = e.target.closest("[role=option]"); if (li && +li.dataset.i !== active) mark(+li.dataset.i); });
  qEl.addEventListener("blur", () => setTimeout(() => openList(false), 120));
}

// ---- labels: a tag on every part you can play with ----------------------------
const LABEL_KEY = "mixer-labels";
function showLabels(on) {
  root.toggleAttribute("data-labels", on);
  if (btnLabels) { btnLabels.setAttribute("aria-pressed", on ? "true" : "false"); btnLabels.textContent = on ? "◉ labels" : "○ labels"; }
  try { localStorage.setItem(LABEL_KEY, on ? "1" : "0"); } catch (e) {}
}
if (btnLabels) btnLabels.addEventListener("click", () => { api.poke(); showLabels(!root.hasAttribute("data-labels")); });
try { if (localStorage.getItem(LABEL_KEY) === "1") showLabels(true); } catch (e) {}
// and a hover tooltip on each one, saying what it does and how to work it
const DECK_OF = { 1: "deck A", 2: "deck B" };
function helpFor(kind, id) {
  if (kind === "knob") {
    const c = +id.slice(-1), part = id.replace(/[0-9]+$/, "");
    const strip = DECK_OF[c] ? " (" + DECK_OF[c] + ")" : " (spare channel, no deck on it)";
    const H = {
      gain: "Gain: input level" + strip,
      hi: "High EQ: turn left to cut the treble, right to boost" + strip,
      mid: "Mid EQ: turn left to cut the mids, right to boost" + strip,
      low: "Low EQ: turn left to kill the bass, right to boost" + strip,
      flt: "Filter: left is low-pass, right is high-pass, centre is off" + strip,
      master: "Master volume",
      fx: "Echo time for deck " + (c ? "B" : "A") + "'s echo paddle",
    };
    return (H[part] || "Knob") + " · drag or scroll, double-click to reset";
  }
  const deck = " (deck " + (id === "1" ? "B" : "A") + ")";
  return {
    fader: "Channel volume" + (DECK_OF[+id] ? " (" + DECK_OF[+id] + ")" : " (spare channel)") + " · drag",
    xf: "Crossfader: slide left for deck A, right for deck B",
    pitch: "Pitch: speed the song up or down by up to 8%" + deck + " · double-click to zero",
    jog: "Jog wheel" + deck + ": drag to scratch, scroll to nudge the tempo",
    pad: "Hot cue" + deck + ": jump to that eighth of the song",
    play: "Play / pause" + deck,
    cue: "Cue" + deck + ": stop and go back to the start",
    echo: "Echo on / off" + deck,
    load: "Load a random song from my list" + deck,
  }[kind] || "";
}
$$("[data-ctl]").forEach((el) => {
  const text = helpFor(el.getAttribute("data-ctl"), el.getAttribute("data-id") || "");
  if (!text || el.querySelector(":scope > title")) return;
  const t = document.createElementNS("http://www.w3.org/2000/svg", "title");
  t.textContent = text;
  el.insertBefore(t, el.firstChild);
});

// ---- drawing -----------------------------------------------------------------
const shown = { leds: [-1, -1, -1, -1] };
const ptr = (kn, v) => { const a = ((-150 + 300 * v) * Math.PI) / 180; return lineOnTop([kn.x + Math.sin(a) * 1.2, kn.y - Math.cos(a) * 1.2], [kn.x + Math.sin(a) * kn.r, kn.y - Math.cos(a) * kn.r], kn.z, P); };
function drawKnob(id) { if (knobEls[id]) knobEls[id].setAttribute("d", ptr(D.knobs[id], val[id])); }
function jogCentre(i) { return [D.DECK_X[i] + D.JOG.dx[i], D.JOG.y]; }
function drawStatic() {
  faders.forEach((v, c) => faderEls[c].setAttribute("transform", translateAlong(P, [0, (D.FADER.y0 - D.FADER.y1) * v, 0])));
  xfEl.setAttribute("transform", translateAlong(P, [(D.XF.x1 - D.XF.x0) * (xf - 0.5), 0, 0]));
  decks.forEach((d, i) => pitchEls[i].setAttribute("transform", translateAlong(P, [0, (d.pitch / 0.08) * ((D.PITCH.y1 - D.PITCH.y0) / 2), 0])));
  for (const id in val) drawKnob(id);
}
function draw(dt) {
  decks.forEach((d, i) => {
    // platter: turns with the record, stops under a finger
    d.angle += (d.playing || d.touched ? d.rate : 0) * W0 * dt;
    const [cx, cy] = jogCentre(i), r = D.JOG.r, a = d.angle;
    jogMarks[i].setAttribute("d", lineOnTop([cx + Math.sin(a) * 13.4, cy - Math.cos(a) * 13.4], [cx + Math.sin(a) * (r - 1.2), cy - Math.cos(a) * (r - 1.2)], D.JZ, P));
    let dots = "";
    for (let n = 0; n < 32; n++) {
      const b = a + (n / 32) * Math.PI * 2, [px, py] = iso([cx + Math.sin(b) * (r - 1.6), cy - Math.cos(b) * (r - 1.6), D.JZ], P);
      dots += "M" + (px + 0.45).toFixed(1) + " " + py.toFixed(1) + "a.45 .45 0 1 0 -.9 0a.45 .45 0 1 0 .9 0";
    }
    jogDots[i].setAttribute("d", dots);
    // the ring on the centre cap shows how far into the preview the deck is
    let ring = "";
    if (d.buf) {
      const f = posOf(d) / d.buf.duration, steps = Math.max(2, Math.ceil(f * 48));
      for (let n = 0; n <= steps; n++) { const b = (n / steps) * f * Math.PI * 2, [px, py] = iso([cx + Math.sin(b) * 8.4, cy - Math.cos(b) * 8.4, D.JZ + 0.6], P); ring += (n ? "L" : "M") + px.toFixed(1) + " " + py.toFixed(1); }
    }
    jogRings[i].setAttribute("d", ring);
    platters[i].toggleAttribute("data-on", d.touched);
    playBtns[i].toggleAttribute("data-on", d.playing);
    echoEls[i].toggleAttribute("data-on", d.echo);
    const seg = d.buf && d.playing ? Math.floor((posOf(d) / d.buf.duration) * 8) : -1;
    pads[i].forEach((p) => p.toggleAttribute("data-on", Number(p.getAttribute("data-pad")) === seg));
  });
  // meters: real peak level of each deck after the crossfader (incl. echo)
  for (let c = 0; c < 4; c++) {
    const d = decks.find((x) => x.ch === c);
    let peak = 0;
    if (d && d.nodes && ctx && ctx.state === "running") {
      d.nodes.an.getFloatTimeDomainData(d.nodes.buf);
      for (let n = 0; n < d.nodes.buf.length; n++) peak = Math.max(peak, Math.abs(d.nodes.buf[n]));
    }
    levels[c] = peak > levels[c] ? peak : levels[c] * Math.exp(-dt / 0.3);
    const lit = D.LED_DB.filter((t) => dbOf(levels[c]) >= t).length;
    if (lit !== shown.leds[c]) { leds[c].forEach((e, n) => e.toggleAttribute("data-on", n < lit)); shown.leds[c] = lit; }
  }
  say();
}
const mmss = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
function say() {
  if (!started && !decks.some((d) => d.buf)) { api.say(selected ? "press ▶ play to load two songs from the lyrics page" : "two decks, four channels"); return; }
  const deckText = (d, i) => (i ? "B " : "A ") + (d.loading ? "loading" : d.playing ? "▶ " + mmss(posOf(d)) : "❚❚") + (d.pitch ? " " + (d.pitch > 0 ? "+" : "") + (d.pitch * 100).toFixed(1) + "%" : "") + (d.echo ? " echo" : "");
  const g = xfGains(xf);
  api.say(decks.map(deckText).join(" · ") + " · xfader " + Math.round(xf * 100) + "% (A " + dbOf(g[0]).toFixed(1).replace("-120.0", "-inf") + " / B " + dbOf(g[1]).toFixed(1).replace("-120.0", "-inf") + " dB)");
}
function tick(now) {
  const dt = prev ? Math.min((now - prev) / 1000, 1 / 20) : 1 / 60;
  prev = now;
  decks.forEach((d) => {
    if (d.touched) { d.jogVel += (d.jogAcc / Math.max(dt, 1e-3) - d.jogVel) * 0.35; d.jogAcc = 0; setRate(d, Math.max(0, Math.min(4, d.jogVel / W0))); }
    else { d.nudge *= Math.exp(-dt / 0.25); setRate(d, (1 + d.pitch) * (1 + d.nudge)); }
  });
  draw(dt);
  frame = running ? requestAnimationFrame(tick) : 0;
}

// ---- input -------------------------------------------------------------------
const ctlOf = (e) => e.target.closest("[data-ctl]");
function gesture() { api.poke(); }
const H = {
  down(e) {
    const el = ctlOf(e);
    gesture();
    if (!el) return false;
    const kind = el.getAttribute("data-ctl"), id = el.getAttribute("data-id");
    const hit = { kind, id, el };
    if (kind === "knob") { hit.v0 = val[id]; return hit; }
    if (kind === "load") { hit.v0 = val[id]; hit.moved = false; return hit; }
    if (kind === "jog") {
      const d = decks[+id], [cx, cy] = jogCentre(+id), [x, y] = floorAt(P, svgPointOf(root, e), D.JZ);
      hit.a = Math.atan2(x - cx, -(y - cy)); d.touched = true; d.jogVel = d.playing ? d.rate * W0 : 0; d.jogAcc = 0;
      return hit;
    }
    if (kind === "fader" || kind === "xf" || kind === "pitch") { H.move(e, 0, 0, hit); return hit; }
    if (kind === "pad") { const d = decks[+id]; if (d.buf) { jump(d, (Number(el.getAttribute("data-pad")) / 8) * d.buf.duration); if (!d.playing) play(d, true); } else load(d); return false; }
    if (kind === "play") { const d = decks[+id]; play(d, !d.playing); showSongs(); return false; }
    if (kind === "cue") { const d = decks[+id]; play(d, false); d.p0 = 0; showSongs(); return false; }
    if (kind === "echo") { const d = decks[+id]; d.echo = !d.echo; applyAll(); return false; }
    return false;
  },
  move(e, dx, dy, hit) {
    const { kind, id } = hit;
    if (kind === "knob" || kind === "load") {
      val[id] = clamp01(hit.v0 - (dy - dx * 0.4) / 140);
      if (Math.abs(dy) + Math.abs(dx) > 4) hit.moved = true;
      if (id === "master") master = val[id];
      drawKnob(id); applyAll(); return;
    }
    if (kind === "jog") {
      const d = decks[+id], [cx, cy] = jogCentre(+id), [x, y] = floorAt(P, svgPointOf(root, e), D.JZ);
      const a = Math.atan2(x - cx, -(y - cy));
      let da = a - hit.a; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
      hit.a = a; d.jogAcc += da;
      return;
    }
    const [x, y] = floorAt(P, svgPointOf(root, e), D.TOP);
    if (kind === "fader") faders[+id] = clamp01((D.FADER.y1 - y) / (D.FADER.y1 - D.FADER.y0));
    if (kind === "xf") xf = clamp01((x - D.XF.x0) / (D.XF.x1 - D.XF.x0));
    if (kind === "pitch") { const mid = (D.PITCH.y0 + D.PITCH.y1) / 2, half = (D.PITCH.y1 - D.PITCH.y0) / 2; let p = Math.max(-1, Math.min(1, (y - mid) / half)); if (Math.abs(p) < 0.06) p = 0; decks[+id].pitch = p * 0.08; }
    drawStatic(); applyAll();
  },
  up(e, hit) {
    if (hit.kind === "jog") { decks[+hit.id].touched = false; }
    if (hit.kind === "load" && !hit.moved) { load(decks[+hit.id]); }
  },
};
dragOn(root, H);
root.addEventListener("dblclick", (e) => {
  const el = ctlOf(e);
  if (!el) return;
  const kind = el.getAttribute("data-ctl"), id = el.getAttribute("data-id");
  if (kind === "knob") { val[id] = D.knobs[id].value; if (id === "master") master = val[id]; }
  if (kind === "pitch") decks[+id].pitch = 0;
  drawStatic(); applyAll();
});
root.addEventListener("wheel", (e) => {
  const el = ctlOf(e);
  if (!el) return;
  const kind = el.getAttribute("data-ctl"), id = el.getAttribute("data-id");
  if (kind === "knob") { e.preventDefault(); val[id] = clamp01(val[id] - Math.sign(e.deltaY) * 0.04); if (id === "master") master = val[id]; drawKnob(id); applyAll(); api.poke(); }
  if (kind === "jog") { e.preventDefault(); decks[+id].nudge = Math.max(-0.3, Math.min(0.3, decks[+id].nudge - Math.sign(e.deltaY) * 0.06)); api.poke(); }
}, { passive: false });
if (btnPlay) btnPlay.addEventListener("click", () => { api.poke(); if (decks.some((d) => d.playing)) pauseAll(); else startAll(); });
if (btnShuffle) btnShuffle.addEventListener("click", () => { api.poke(); ensureAudio(); started = true; decks.forEach((d) => load(d)); });
document.addEventListener("visibilitychange", () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (selected) ctx.resume(); });

drawStatic();
showSongs();
return {
  start() { if (running) return; running = true; prev = 0; frame = requestAnimationFrame(tick); },
  stop() { running = false; if (frame) cancelAnimationFrame(frame); frame = 0; },
  select(on, fromClick) {
    selected = on;
    if (!on) { pauseAll(); if (ctx) ctx.suspend(); api.hold(false); say(); return; }
    // opens paused: nothing loads or plays until ▶ play, a deck's play button or a pad
    if (ctx) ctx.resume();
    say();
  },
};
})`;

  const css = `
[data-fig="mixer"] .mx-slot{fill:var(--anatomy-shade-0);stroke:none}
[data-fig="mixer"] .mx-meter{fill:var(--anatomy-shade-0);stroke:none}
[data-fig="mixer"] .mx-led{fill:var(--mx-led-off);stroke:none}
[data-fig="mixer"] .mx-led[data-on]{fill:var(--anatomy-lit)}
[data-fig="mixer"] .mx-led[data-on][data-hot]{fill:var(--anatomy-red)}
[data-fig="mixer"] .mx-pad .iso-top{transition:fill .25s}
[data-fig="mixer"] .mx-pad[data-on] .iso-top{fill:color-mix(in srgb,var(--anatomy-lit) 45%,var(--anatomy-top));transition:none}
[data-fig="mixer"] .mx-pad[data-on] .iso-edge{stroke:var(--anatomy-lit)}
[data-fig="mixer"] .mx-cue>.iso-top{fill:var(--anatomy-lit-top)}
[data-fig="mixer"] .mx-stem>.iso-top{fill:var(--mx-stem-top)}
[data-fig="mixer"] .mx-mode>.iso-top{fill:var(--mx-mode-top)}
[data-fig="mixer"] .mx-jogcap>.iso-top{fill:var(--anatomy-shade-0)}
[data-fig="mixer"] .mx-strobe{fill:var(--anatomy-hi);opacity:.55;stroke:none}
[data-fig="mixer"] .mx-progress{fill:none;stroke:var(--anatomy-lit);stroke-width:1.4px;stroke-linecap:round}
[data-fig="mixer"] [data-touch][data-on] .iso-edge{stroke:var(--anatomy-lit)}
[data-fig="mixer"] [data-ctl="play"][data-on] .iso-top{fill:color-mix(in srgb,var(--anatomy-lit) 55%,var(--anatomy-top))}
[data-fig="mixer"] [data-ctl="play"][data-on] .iso-edge,[data-fig="mixer"] [data-ctl="echo"][data-on] .mx-paddle .iso-edge{stroke:var(--anatomy-lit)}
[data-fig="mixer"] [data-ctl="echo"][data-on] .mx-paddle .iso-top{fill:color-mix(in srgb,var(--anatomy-lit) 45%,var(--anatomy-top))}
[data-fig="mixer"] [data-ctl]{cursor:pointer;touch-action:none}
[data-fig="mixer"] [data-ctl="knob"],[data-fig="mixer"] [data-ctl="load"]{cursor:ns-resize}
[data-fig="mixer"] [data-ctl="fader"],[data-fig="mixer"] [data-ctl="pitch"]{cursor:ns-resize}
[data-fig="mixer"] [data-ctl="xf"]{cursor:ew-resize}
[data-fig="mixer"] [data-ctl="jog"]{cursor:grab}
[data-fig="mixer"] [data-ctl]:hover .iso-edge{stroke:var(--anatomy-hi)}
[data-fig="mixer"] .mx-plate{fill:none;stroke:none}
${materialCss("mixer", {
  rubber: { base: "#1b1c1e" },
  chassis: { base: "#2b2e33", top: "#33373d" }, // anodised graphite
  panel: { base: "#151618", top: "#18191c", ink: "#c9ccd0" }, // the mixer section, matte black
  alu: { base: "#9ea4a9", top: "#b4b9bd" }, // brushed deck plates
  knob: { base: "#1a1b1e", top: "#23252a", vars: { "--anatomy-hi": "#f4f4f2" } },
  knobcap: { base: "#2a2c31", top: "#3a3d43" },
  filtercap: { base: "#8e2a22", top: "#c23a2e" }, // the filter knobs wear a red cap
  encoder: { base: "#5c6167", top: "#8d9399" },
  platter: { base: "#a9afb4", top: "#c9ced2" },
  cap: { base: "#d6d8d4", top: "#ecedea" }, // fader caps
  chrome: { base: "#a3aab0", top: "#d8dde0" },
  btn: { base: "#2f3237", top: "#3b3f45" },
  orange: { base: "#d9661f", top: "#f08a2f" },
  green: { base: "#2f9e48", top: "#46c162" },
  red: { base: "#c62f36", top: "#e2474c" },
  blue: { base: "#2c63d6", top: "#4a80ee" },
  violet: { base: "#7a3fc4", top: "#9658e0" },
  yellow: { base: "#d9a91f", top: "#f2c53a" },
  cyan: { base: "#1d9fb8", top: "#33c1db" },
  pink: { base: "#cf3f8d", top: "#ea5ba8" },
  lime: { base: "#7fae2a", top: "#9ccc3f" },
  // the hot-cue pads: translucent rubber, each cue in its own colour
  ...Object.fromEntries(["#d93a3f", "#e8762a", "#e9b62f", "#3fae5a", "#29a8c9", "#3d67dc", "#8a49d1", "#d9479a"].map((c, i) => [`pad${i}`, { base: c }])),
})}
${REAL} [data-fig="mixer"] .mx-plate{fill:var(--anatomy-top)}
${REAL} [data-fig="mixer"] .mx-led{fill:#1c201d}
${REAL} [data-fig="mixer"] .mx-led[data-on]{fill:#38d65a}
${REAL} [data-fig="mixer"] .mx-led[data-on][data-warm]{fill:#ffb21f}
${REAL} [data-fig="mixer"] .mx-led[data-on][data-hot]{fill:#ff3b30}
${REAL} [data-fig="mixer"] .mx-strobe{fill:#ffffff;opacity:.8}
${REAL} [data-fig="mixer"] .mx-pad .iso-top{fill:color-mix(in srgb,var(--anatomy-top) 72%,#000)}
${REAL} [data-fig="mixer"] .mx-pad[data-on] .iso-top{fill:color-mix(in srgb,var(--anatomy-top) 65%,#fff)}
${REAL} [data-fig="mixer"] .mx-pad[data-on] .iso-edge{stroke:#fff}
${REAL} [data-fig="mixer"] .mx-cue>.iso-top,${REAL} [data-fig="mixer"] .mx-stem>.iso-top,${REAL} [data-fig="mixer"] .mx-mode>.iso-top{fill:var(--anatomy-top)}
${REAL} [data-fig="mixer"] .mx-jogcap>.iso-top{fill:#16171a}
${REAL} [data-fig="mixer"] .mx-slot,${REAL} [data-fig="mixer"] .mx-meter{fill:#0b0b0c}
${REAL} [data-fig="mixer"] [data-ctl="play"][data-on] .iso-top{fill:#7dff8f}
[data-fig="mixer"] .mx-labels{pointer-events:none;opacity:0;visibility:hidden;transition:opacity .2s,visibility 0s .2s}
[data-fig="mixer"][data-labels] .mx-labels{opacity:1;visibility:visible;transition:opacity .2s}
[data-fig="mixer"] .mx-lbl{fill:#eef3ec;font-family:var(--anatomy-mono);font-size:7.2px;letter-spacing:0}
[data-fig="mixer"] .mx-lbl.mx-lbl-head{fill:var(--anatomy-lit);font-weight:600}
[data-fig="mixer"] .mx-lbl-bg{fill:rgba(8,11,14,.9);stroke:color-mix(in srgb,var(--anatomy-lit) 55%,transparent);stroke-width:.6}
[data-fig="mixer"] .mx-lbl-lead{fill:none;stroke:var(--anatomy-lit);stroke-width:.7;opacity:.85}
[data-fig="mixer"] .mx-lbl-dot{fill:var(--anatomy-lit);stroke:#080b0e;stroke-width:.6}
`;

  const controls =
    `<button type="button" class="lab-btn" data-mx="play">▶ play</button>` +
    `<button type="button" class="lab-btn" data-mx="shuffle" title="Load two random songs from my lyrics page">⤮ shuffle my songs</button>` +
    `<div class="mx-search"><input type="search" data-mx="q" placeholder="search any song…" autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="mx-results" aria-label="Search for a song to load onto a deck">` +
    `<ul class="mx-results" id="mx-results" role="listbox" data-mx="results" aria-label="Songs" hidden></ul></div>` +
    `<button type="button" class="lab-btn" data-mx="labels" aria-pressed="false" title="Show what every control does">○ labels</button>` +
    `<span class="anat-now" data-mx="a">A: empty</span><span class="anat-now" data-mx="b">B: empty</span><span class="anat-credit" data-mx="credit">previews via Apple iTunes</span>`;

  return {
    id: "mixer",
    tab: "mixer",
    file: "dj/rane-four.anatomy",
    title: "Four-channel mixer",
    hint: "Drag knobs, faders and jogs · click pads",
    readout: "two decks, four channels",
    svg,
    css,
    live,
    controls,
  };
}
