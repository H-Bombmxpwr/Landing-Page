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
  const { at, S, L, D, byDepth, halo } = tools(P);
  const out = [halo(PLATE, -h - foot, h)];
  for (const [x, y] of byDepth(k.corners(PLATE, 20))) {
    out.push(S(k.cylinder(x, y, 7, -h - foot, 1.6, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.4, -h - foot + 1.6, foot - 1.6, P, 28), { tone: "mid" }));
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
