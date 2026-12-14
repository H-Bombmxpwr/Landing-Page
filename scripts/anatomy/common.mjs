// Shared helpers for the home-page anatomy figures.
// Every figure is drawn in the same 600 x 420 viewBox so the stage never jumps
// when the cycler swaps them.
import * as k from "./kit/iso-kit.mjs";
import * as G from "./kit/lathe.mjs";

export { k, G };

export const WIDTH = 600;
export const HEIGHT = 420;

export function tools(P) {
  const at = (point) => k.iso(point, P);
  const S = (paths, style) => k.solidSvg(paths, style);
  const L = (d, style) => k.lineSvg(d, style);
  const D = (points, style) => k.dotsSvg(points, style);
  const byDepth = (points, z = 0) => [...points].sort((a, b) => k.depthOf([a[0], a[1], z], P) - k.depthOf([b[0], b[1], z], P));
  const poly = (points, closed = false) => k.pathOf(points.map(at), closed);
  const halo = (plan, z, h, blur) => `<path class="iso-halo" d="${k.haloOf(plan, z, h, P)}"${blur ? ` style="filter:blur(${blur}px)"` : ""}/>`;
  // A rounded rectangle in a vertical face plane: x along the face, z up.
  const flat = (x0, z0, x1, z1, r, steps = 6) =>
    k.pathOf(k.roundedPlan({ x: x0, y: z0, w: x1 - x0, d: z1 - z0, r }, steps).map(([u, z]) => [u, -z]), true);
  return { at, S, L, D, byDepth, poly, halo, flat };
}

// A bench plate on four feet, with a groove, corner screws and a label plate.
// Every figure stands on one, so the set reads as one family.
export function benchPlate(P, PLATE, { h = 10, foot = 5, label } = {}) {
  return mat("bench", benchPlateRaw(P, PLATE, { h, foot, label }));
}
function benchPlateRaw(P, PLATE, { h, foot, label }) {
  const { at, S, L, D, byDepth, halo } = tools(P);
  const out = [halo(PLATE, -h - foot, h)];
  for (const [x, y] of byDepth(k.corners(PLATE, 20))) {
    out.push(mat("rubber", S(k.cylinder(x, y, 7, -h - foot, 1.6, P, 28), { tone: "lo" }), S(k.cylinder(x, y, 5.4, -h - foot + 1.6, foot - 1.6, P, 28), { tone: "mid" })));
  }
  out.push(S(k.slabOf(PLATE, -h, h, P, 8, 1.6), { tone: "mid", inner: L(k.sideSeam(PLATE, -h + 3, P, 8), { tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: "lo" }));
  const screws = k.corners(PLATE, 10);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));
  if (label) {
    out.push(S(k.slabOf(label, 0, 0.8, P, 3), { tone: "lo", crease: "none" }));
    out.push(L(k.planOutline(k.insetPlan(label, 1.4), 0.8, P, 3), { tone: "faint" }));
    out.push(L([0.72, 0.5].map((f, i) => k.lineOnTop([label.x + 4, label.y + 3 + i * 3], [label.x + 4 + (label.w - 12) * f, label.y + 3 + i * 3], 0.8, P)).join(""), { tone: "lo", free: true }));
    out.push(D([at([label.x + label.w - 3.4, label.y + label.d / 2, 0.8])], { size: 0.45 }));
  }
  return out.join("");
}

// A ruler strip with ticks rooted on its back edge.
export function ruler(P, strip, z = 0, step = 4, every = 5) {
  const { at, S, L, D } = tools(P);
  const out = [S(k.slabOf(strip, z, 0.6, P, 3), { tone: "lo", crease: "none" })];
  const ticks = k.topTicks(strip.x + 4, strip.x + strip.w - 4, step, every, strip.y + 0.8, z + 0.6, [2, 3.6], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(D([at([strip.x + 2, strip.y + strip.d / 2, z + 0.6]), at([strip.x + strip.w - 2, strip.y + strip.d / 2, z + 0.6])], { size: 0.45 }));
  return out.join("");
}

export function figure(label, body) {
  return k.figureSvg({ width: WIDTH, height: HEIGHT, label, body });
}

// ---- realistic colours -------------------------------------------------------------
// Each figure can be shown in the site's monochrome theme or in the colours of
// the real object. The switch is one attribute, data-palette="real" | "theme",
// on the .anat wrapper (templates/partials/anatomy.html). In theme mode none of
// the rules below match and every part keeps the kit's tones.
//
// A material is a base colour. mat("walnut", svg) wraps parts in a group whose
// CSS custom properties re-tone everything inside it: the four side shades,
// the top, the fill, and the line tones, which go darker than the base on a
// light material and lighter on a dark one. Variables inherit through <use>,
// so a class on a <use> colours the shared symbol too.
export const mat = (name, ...svg) => `<g class="m m-${name}">${svg.join("")}</g>`;

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hexOf = (c) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
export const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return hexOf(A.map((v, i) => v + (B[i] - v) * t)); };
const lum = (h) => { const [r, g, b] = rgb(h).map((v) => v / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

// the bench plate every figure stands on: bead-blasted, clear-anodised aluminium
export const BENCH = { bench: { base: "#5b6268", top: "#687077" }, rubber: { base: "#1e1f21" } };

export const REAL = '[data-palette="real"]';
export function materialCss(fig, mats) {
  const rules = [`${REAL} [data-fig="${fig}"] .m .iso-face-text{fill:var(--m-ink)}`];
  for (const [name, m] of Object.entries(typeof mats === "string" ? {} : mats)) {
    const base = m.base, dark = lum(base) < 0.22;
    const to = dark ? "#ffffff" : "#000000";
    const top = m.top || mix(base, "#ffffff", 0.07);
    const s = [0.46, 0.33, 0.2, 0.09].map((t) => mix(base, "#000000", t));
    const ln = (dark ? [0.42, 0.28, 0.17, 0.09] : [0.58, 0.42, 0.28, 0.15]).map((t) => mix(base, to, t));
    const v = {
      "--anatomy-paper": s[1], "--anatomy-face": s[1], "--anatomy-top": top,
      "--anatomy-shade-0": s[0], "--anatomy-shade-1": s[1], "--anatomy-shade-2": s[2], "--anatomy-shade-3": s[3],
      "--anatomy-lit-top": top, "--anatomy-lit-shade": s[2],
      "--anatomy-hi": ln[0], "--anatomy-mid": ln[1], "--anatomy-lo": ln[2], "--anatomy-faint": ln[3], "--anatomy-dot": ln[0],
      "--m-ink": m.ink || (dark ? "#eeeae0" : "#17181a"),
      ...(m.vars || {}),
    };
    rules.push(`${REAL} [data-fig="${fig}"] .m-${name}{${Object.entries(v).map(([k2, x]) => `${k2}:${x}`).join(";")}}`);
  }
  return rules.join("\n");
}

// ---- labels layer ---------------------------------------------------------------
// The "labels" toggle in a figure's control bar shows this layer: a tag on each
// part, saying what it is or does. A tag is a dot on the part, a leader, and a
// pill placed by hand in screen space (an offset from the part) so it doesn't
// cover what it names. Drawn last, above everything, and never catches the
// pointer. The live code toggles data-labels on the figure (see labelCss).
export function labelKit(at) {
  const out = [];
  const CW = 4.35, FS = 7.2; // mono glyph width at font-size FS (svg units)
  const f = (v) => v.toFixed(1);
  function pill(tx, ty, text, anchor = "middle", head = false) {
    const cls = head ? " fig-lbl-head" : "";
    const w = text.length * CW + 6, h = FS + 4;
    const x0 = anchor === "middle" ? tx - w / 2 : anchor === "end" ? tx - w : tx;
    const xt = anchor === "middle" ? tx : anchor === "end" ? tx - 3 : tx + 3;
    out.push(`<rect class="fig-lbl-bg${cls}" x="${f(x0)}" y="${f(ty - h / 2)}" width="${f(w)}" height="${f(h)}" rx="2"/><text class="fig-lbl${cls}" x="${f(xt)}" y="${f(ty + FS * 0.36)}" text-anchor="${anchor}">${text}</text>`);
  }
  // tag(part in plan, screen offset to the pill, text, anchor of the text)
  function tag(p, [ox, oy], text, anchor = "middle", head = false) {
    const [ax, ay] = at(p);
    out.push(`<path class="fig-lbl-lead" d="M${f(ax)} ${f(ay)}L${f(ax + ox)} ${f(ay + oy)}"/><circle class="fig-lbl-dot" cx="${f(ax)}" cy="${f(ay)}" r="1.4"/>`);
    pill(ax + ox, ay + oy, text, anchor, head);
  }
  const svg = () => `<g class="fig-labels" aria-hidden="true">${out.join("")}</g>`;
  return { tag, pill, svg };
}
export const labelCss = (fig) => `
[data-fig="${fig}"] .fig-labels{pointer-events:none;opacity:0;visibility:hidden;transition:opacity .2s,visibility 0s .2s}
[data-fig="${fig}"][data-labels] .fig-labels{opacity:1;visibility:visible;transition:opacity .2s}
[data-fig="${fig}"] .fig-lbl{fill:#eef3ec;font-family:var(--anatomy-mono);font-size:7.2px;letter-spacing:0}
[data-fig="${fig}"] .fig-lbl.fig-lbl-head{fill:var(--anatomy-lit);font-weight:600}
[data-fig="${fig}"] .fig-lbl-bg{fill:rgba(8,11,14,.9);stroke:color-mix(in srgb,var(--anatomy-lit) 55%,transparent);stroke-width:.6}
[data-fig="${fig}"] .fig-lbl-lead{fill:none;stroke:var(--anatomy-lit);stroke-width:.7;opacity:.85}
[data-fig="${fig}"] .fig-lbl-dot{fill:var(--anatomy-lit);stroke:#080b0e;stroke-width:.6}`;
