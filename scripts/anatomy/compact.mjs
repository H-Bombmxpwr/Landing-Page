// Shrinks the kit's M/L/Z path data: drops points that lie within `tol` px of
// the line through their neighbours (Ramer-Douglas-Peucker per subpath) and
// writes the rest as relative moves with trimmed numbers. Purely a size pass:
// at 0.06 px nothing visible moves.
const num = (v) => {
  let s = (Math.round(v * 10) / 10).toFixed(1);
  if (s.endsWith(".0")) s = s.slice(0, -2);
  if (s === "-0") s = "0";
  return s.replace(/^(-?)0\./, "$1.");
};
function rdp(points, tol) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = points[a], [bx, by] = points[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    let best = -1, far = tol;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = points[i];
      const d = len ? Math.abs(dy * (px - ax) - dx * (py - ay)) / len : Math.hypot(px - ax, py - ay);
      if (d > far) { far = d; best = i; }
    }
    if (best >= 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  return points.filter((_, i) => keep[i]);
}
export function compactPath(d, tol = 0.06) {
  if (!/^[MLZ0-9.\-\s]+$/.test(d)) return d;
  const subs = [];
  const re = /([MLZ])([^MLZ]*)/g;
  let m, cur = null;
  while ((m = re.exec(d))) {
    if (m[1] === "M") { cur = { pts: [], closed: false }; subs.push(cur); }
    if (m[1] === "Z") { if (cur) cur.closed = true; continue; }
    const nums = m[2].trim().split(/[\s,]+/).filter(Boolean).map(Number);
    for (let i = 0; i + 1 < nums.length; i += 2) cur.pts.push([nums[i], nums[i + 1]]);
  }
  let out = "", px = 0, py = 0, first = true;
  const pair = (x, y) => {
    const a = num(x), b = num(y);
    return a + (b.startsWith("-") ? "" : " ") + b;
  };
  for (const sub of subs) {
    let pts = sub.closed && sub.pts.length > 3 ? rdp([...sub.pts, sub.pts[0]], tol).slice(0, -1) : rdp(sub.pts, tol);
    if (!pts.length) continue;
    // round as we go so relative steps never drift
    const r = (v) => Math.round(v * 10) / 10;
    const [x0, y0] = [r(pts[0][0]), r(pts[0][1])];
    out += first ? "M" + pair(x0, y0) : "m" + pair(x0 - px, y0 - py);
    first = false;
    px = x0; py = y0;
    const sx = x0, sy = y0;
    if (pts.length > 1) {
      out += "l";
      let prevLen = out.length;
      for (let i = 1; i < pts.length; i++) {
        const x = r(pts[i][0]), y = r(pts[i][1]);
        const step = pair(x - px, y - py);
        out += (out.length === prevLen || step.startsWith("-") || step.startsWith(".") && /\.\d*$/.test(out.slice(-4)) ? "" : " ") + step;
        px = x; py = y;
      }
    }
    if (sub.closed) { out += "z"; px = sx; py = sy; }
  }
  return out;
}
export function compactSvg(svg, tol) {
  return svg.replace(/ d="([^"]*)"/g, (all, d) => ` d="${compactPath(d, tol)}"`);
}
