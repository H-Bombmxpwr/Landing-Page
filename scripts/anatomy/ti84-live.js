(function (root, api) {
const D = __DATA__;
const P = D.P, W = D.LCD.w, HT = D.LCD.d;
const NS = "http://www.w3.org/2000/svg";
const screen = root.querySelector('[data-part="screen"]');
const keyEls = {};
root.querySelectorAll("[data-key]").forEach((el) => { keyEls[el.getAttribute("data-key")] = el; });
const arrows = {};
root.querySelectorAll("[data-arrow]").forEach((el) => { arrows[el.getAttribute("data-arrow")] = el; });
const down = axisVector(P, [0, 0, -1.3]);
const C = api.controls;
const inFn = C && C.querySelector('[data-ti="fn"]'), inZoom = C && C.querySelector('[data-ti="zoom"]');

// windows as the CE sets them (radian mode)
const ZOOMS = {
  ZTrig: { xmin: -6.152285613, xmax: 6.152285613, xscl: Math.PI / 2, ymin: -4, ymax: 4, yscl: 1 },
  ZStandard: { xmin: -10, xmax: 10, xscl: 1, ymin: -10, ymax: 10, yscl: 1 },
  ZDecimal: { xmin: -6.6, xmax: 6.6, xscl: 1, ymin: -4.1, ymax: 4.1, yscl: 1 },
};
const ZNAMES = Object.keys(ZOOMS);
let zoom = "ZTrig", WIN = ZOOMS.ZTrig;
const DX = () => (WIN.xmax - WIN.xmin) / 264;

// ---- the expression parser (TI style: implicit multiplication, open parens close at the end)
const TOK = /^(sin\(|cos\(|tan\(|log\(|ln\(|√\(|abs\(|sqrt\(|pi|π|⁻¹|\d*\.\d+|\d+\.?|[xX]|[-+*×/÷^²()])/;
function tokens(text) {
  const out = []; let s = text.replace(/\s+/g, "");
  while (s.length) { const m = TOK.exec(s); if (!m) return null; out.push(m[1]); s = s.slice(m[1].length); }
  return out;
}
function compile(text) {
  const t = tokens(text);
  if (!t || !t.length) return null;
  let i = 0;
  const peek = () => t[i], next = () => t[i++];
  const FN = { "sin(": Math.sin, "cos(": Math.cos, "tan(": Math.tan, "log(": Math.log10, "ln(": Math.log, "√(": Math.sqrt, "sqrt(": Math.sqrt, "abs(": Math.abs };
  const starts = (k) => k != null && (/^[\d.]/.test(k) || k === "x" || k === "X" || k === "π" || k === "pi" || k === "(" || !!FN[k]);
  function expr() { let a = term(); while (peek() === "+" || peek() === "-") { const op = next(), b = term(), l = a; a = op === "+" ? (x) => l(x) + b(x) : (x) => l(x) - b(x); } return a; }
  function term() {
    let a = unary();
    for (;;) {
      const k = peek();
      if (k === "*" || k === "×" || k === "/" || k === "÷") { next(); const b = unary(), l = a; a = k === "*" || k === "×" ? (x) => l(x) * b(x) : (x) => l(x) / b(x); }
      else if (starts(k)) { const b = power(), l = a; a = (x) => l(x) * b(x); }
      else return a;
    }
  }
  function unary() { if (peek() === "-") { next(); const a = unary(); return (x) => -a(x); } return power(); }
  function power() { const a = postfix(); if (peek() === "^") { next(); const b = unary(); return (x) => Math.pow(a(x), b(x)); } return a; }
  function postfix() { let a = primary(); for (;;) { if (peek() === "²") { next(); const l = a; a = (x) => l(x) * l(x); } else if (peek() === "⁻¹") { next(); const l = a; a = (x) => 1 / l(x); } else return a; } }
  function closing() { if (peek() === ")") next(); else if (i < t.length) throw 0; }
  function primary() {
    const k = next();
    if (k == null) throw 0;
    if (/^[\d.]/.test(k)) { const v = parseFloat(k); return () => v; }
    if (k === "x" || k === "X") return (x) => x;
    if (k === "π" || k === "pi") return () => Math.PI;
    if (FN[k]) { const f = FN[k], a = expr(); closing(); return (x) => f(a(x)); }
    if (k === "(") { const a = expr(); closing(); return a; }
    throw 0;
  }
  try { const f = expr(); if (i < t.length) return null; f(1); return f; } catch (e) { return null; }
}

// Y1 is a list of key entries, as the calculator stores tokens
let y1 = ["sin(", "X", ")"];
let fn = compile(y1.join(""));
const el = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };
const fmt = (v) => { if (!isFinite(v)) return ""; if (Math.abs(v) < 5e-10) return "0"; const s = (+v.toPrecision(8)).toString(); return s.replace(/^(-?)0\./, "$1."); };
const GA = { x0: 0.6, x1: W - 0.6, y0: 7.2, y1: HT - 0.6 };
const gx = (x) => GA.x0 + ((x - WIN.xmin) / (WIN.xmax - WIN.xmin)) * (GA.x1 - GA.x0);
const gy = (y) => GA.y1 - ((y - WIN.ymin) / (WIN.ymax - WIN.ymin)) * (GA.y1 - GA.y0);

let mode = "edit", drawn = 0, trace = 132, second = false, manualUntil = 0, hoverLcd = null;
let tour = { step: 0, wait: 0.8, q: [], dir: 1, steps: 0, phase: "clear" };
const pressed = {};
let frame = 0, prev = 0, running = false, now = 0;

function flash(id) {
  if (arrows[id]) { arrows[id].setAttribute("data-on", ""); pressed["a:" + id] = 0.14; return; }
  if (keyEls[id]) pressed[id] = 0.12;
}
const ENTRY = { "0": "0", "1": "1", "2": "2", "3": "3", "4": "4", "5": "5", "6": "6", "7": "7", "8": "8", "9": "9", dot: ".", neg: "-", add: "+", sub: "-", mul: "*", div: "/", pow: "^", sq: "²", inv: "⁻¹", lp: "(", rp: ")", sin: "sin(", cos: "cos(", tan: "tan(", log: "log(", ln: "ln(", xtn: "X", math: "abs(" };
const SECOND = { sq: "√(", pow: "π" };
function setY1(list) { y1 = list; fn = compile(y1.join("")); if (inFn && document.activeElement !== inFn) inFn.value = y1.join(""); }
function graph() { fn = compile(y1.join("")); if (!fn) { mode = "err"; return; } mode = "graph"; drawn = 0; }
function setZoom(name) { zoom = name; WIN = ZOOMS[name]; if (inZoom) inZoom.value = name; trace = 132; graph(); }
// a key press, from the tour, a click on the drawing or the control bar
function key(id, manual) {
  flash(id);
  if (manual) manualUntil = now + 15;
  const shifted = second; second = false;
  if (id === "2nd") { second = !shifted; return; }
  if (id === "on") { setY1(["sin(", "X", ")"]); setZoom("ZTrig"); mode = "edit"; return; }
  if (id === "yequ") { mode = "edit"; return; }
  if (id === "window") { mode = mode === "window" ? "edit" : "window"; return; }
  if (id === "zoom") { setZoom(ZNAMES[(ZNAMES.indexOf(zoom) + 1) % ZNAMES.length]); return; }
  if (id === "graph" || id === "enter") { graph(); return; }
  if (id === "trace") { if (mode !== "graph" && mode !== "trace") graph(); if (fn && mode !== "err") { mode = "trace"; drawn = 264; } return; }
  if (id === "left" || id === "right") { if (mode === "trace") trace = Math.max(0, Math.min(264, trace + (id === "right" ? 1 : -1))); return; }
  if (id === "clear") { if (mode === "edit") setY1([]); else mode = "edit"; return; }
  if (id === "del") { if (mode === "edit") setY1(y1.slice(0, -1)); return; }
  const text = (shifted && SECOND[id]) || ENTRY[id];
  if (text) { mode = "edit"; setY1(y1.concat([text])); }
}
function paint() {
  screen.textContent = "";
  screen.appendChild(el("rect", { class: "ti-status", x: 0, y: 0, width: W, height: 5.6 }));
  screen.appendChild(el("text", { class: "ti-small", x: 1.2, y: 2.4 }, "NORMAL FLOAT AUTO REAL RADIAN MP"));
  if (second) screen.appendChild(el("rect", { class: "ti-sel", x: W - 3.2, y: 0.6, width: 2.4, height: 2.2 }));
  if (mode === "edit") {
    screen.appendChild(el("text", { class: "ti-small", x: 1.2, y: 4.8 }, "Plot1  Plot2  Plot3"));
    const typed = y1.join("");
    ["1", "2", "3", "4", "5"].forEach((n, i) => {
      const y = 11.6 + i * 6.6;
      screen.appendChild(el("rect", { class: i ? "ti-sel-off" : "ti-sel", x: 1.2, y: y - 3.6, width: 2.6, height: 4.2 }));
      screen.appendChild(el("text", { class: "ti-text", x: 4.6, y }, "Y" + n + "=" + (i ? "" : typed)));
    });
    const cx = 4.6 + (3 + [...typed].length) * 0.6 * 4.2;
    screen.appendChild(el("rect", { class: "ti-cursor", x: Math.min(cx, W - 3), y: 11.6 - 3.4, width: 2.2, height: 3.9 }));
    return;
  }
  if (mode === "window") {
    screen.appendChild(el("text", { class: "ti-small", x: 1.2, y: 4.8 }, "WINDOW  " + zoom));
    [["Xmin", WIN.xmin], ["Xmax", WIN.xmax], ["Xscl", WIN.xscl], ["Ymin", WIN.ymin], ["Ymax", WIN.ymax], ["Yscl", WIN.yscl]].forEach(([n, v], i) => {
      screen.appendChild(el("text", { class: "ti-text ti-readout", x: 3, y: 11 + i * 5.4 }, n + "=" + fmt(v)));
    });
    return;
  }
  if (mode === "err") {
    screen.appendChild(el("text", { class: "ti-text", x: 2, y: 13 }, "ERR:SYNTAX"));
    screen.appendChild(el("text", { class: "ti-text ti-readout", x: 2, y: 21 }, "1:Quit"));
    screen.appendChild(el("text", { class: "ti-text ti-readout", x: 2, y: 26.4 }, "2:Goto"));
    return;
  }
  const ax = [];
  if (WIN.ymin < 0 && WIN.ymax > 0) ax.push("M" + GA.x0 + " " + gy(0) + "H" + GA.x1);
  if (WIN.xmin < 0 && WIN.xmax > 0) ax.push("M" + gx(0) + " " + GA.y0 + "V" + GA.y1);
  for (let n = Math.ceil(WIN.xmin / WIN.xscl); n * WIN.xscl <= WIN.xmax; n++) if (n) ax.push("M" + gx(n * WIN.xscl) + " " + (gy(0) - 0.7) + "v1.4");
  for (let n = Math.ceil(WIN.ymin / WIN.yscl); n * WIN.yscl <= WIN.ymax; n++) if (n) ax.push("M" + (gx(0) - 0.7) + " " + gy(n * WIN.yscl) + "h1.4");
  screen.appendChild(el("path", { class: "ti-axes", d: ax.join("") }));
  // one sample per pixel column, as far as drawn; breaks where it is undefined
  const pts = []; let pen = false;
  for (let i = 0; i <= Math.min(264, drawn); i++) {
    const x = WIN.xmin + i * DX(), y = fn(x);
    if (!isFinite(y) || Math.abs(y) > 1e6) { pen = false; continue; }
    pts.push((pen ? "L" : "M") + gx(x).toFixed(2) + " " + Math.max(-20, Math.min(70, gy(y))).toFixed(2));
    pen = true;
  }
  screen.appendChild(el("path", { class: "ti-curve", d: pts.join("") }));
  if (mode === "trace") {
    const x = WIN.xmin + trace * DX(), y = fn(x);
    const px = gx(x), py = isFinite(y) ? gy(y) : GA.y1;
    screen.appendChild(el("path", { class: "ti-cross", d: "M" + (px - 1.8) + " " + py + "h3.6M" + px + " " + (py - 1.8) + "v3.6" }));
    screen.appendChild(el("text", { class: "ti-small", x: 1.2, y: 4.8 }, "Y1=" + y1.join("")));
    screen.appendChild(el("text", { class: "ti-text ti-readout", x: 1.2, y: HT - 1.6 }, "X=" + fmt(x) + "  Y=" + fmt(y)));
  }
}
function say() {
  let text = "Y1=" + (y1.join("") || " ");
  if (mode === "graph") text += " · graphing " + Math.floor(Math.min(265, drawn + 1)) + "/265 px · " + zoom;
  else if (mode === "trace") { const x = WIN.xmin + trace * DX(); text += " · trace X=" + fmt(x) + " Y=" + fmt(fn(x)) + " · " + zoom; }
  else if (mode === "err") text += " · ERR:SYNTAX";
  else if (mode === "window") text += " · " + zoom + " window, ΔX=" + fmt(DX());
  else text += " · " + zoom + (second ? " · 2nd" : "");
  if (penWant) text += " · the pen is a sword";
  api.say(text);
}
// the tour, whenever nobody has touched it for a while
const TOUR = [["sin(", "X", ")"], ["2", "cos(", "X", "/", "2", ")"], ["X", "²", "/", "4", "-", "3"]];
const KEY_OF = { "sin(": "sin", "cos(": "cos", X: "xtn", ")": "rp", "/": "div", "²": "sq", "-": "sub" };
function tourStep(dt) {
  tour.wait -= dt;
  if (tour.wait > 0) return;
  if (tour.phase === "clear") { key("yequ"); key("clear"); tour.q = TOUR[tour.step % TOUR.length].slice(); tour.phase = "type"; tour.wait = 0.5; return; }
  if (tour.phase === "type") {
    if (tour.q.length) { const t = tour.q.shift(); key(KEY_OF[t] || t); tour.wait = 0.25 + Math.random() * 0.18; return; }
    key("graph"); tour.phase = "graph"; tour.wait = 2.4; return;
  }
  if (tour.phase === "graph") { key("trace"); trace = 132; tour.phase = "trace"; tour.steps = 0; tour.dir = 1; tour.wait = 0.8; return; }
  if (tour.phase === "trace") {
    if (tour.steps < 70) { key(tour.dir > 0 ? "right" : "left"); tour.steps++; tour.wait = 0.07; if (tour.steps === 40) { tour.dir = -1; tour.wait = 0.9; } return; }
    tour.step++; tour.phase = "clear"; tour.wait = 0.6;
  }
}
function tick(t) {
  const dt = prev ? Math.min((t - prev) / 1000, 1 / 20) : 1 / 60;
  prev = t; now += dt;
  if (now > manualUntil && hoverLcd == null && !api.still) tourStep(dt);
  if (mode === "graph") { drawn += dt * (api.still ? 9999 : 165); if (drawn >= 264) drawn = 264; }
  if (hoverLcd != null && mode === "trace") { const want = Math.round(hoverLcd); if (want !== trace) { const d = Math.sign(want - trace); trace += d; flash(d > 0 ? "right" : "left"); } }
  for (const id in pressed) {
    pressed[id] -= dt;
    const on = pressed[id] > 0;
    if (id.startsWith("a:")) { if (!on) { arrows[id.slice(2)].removeAttribute("data-on"); delete pressed[id]; } continue; }
    const e = keyEls[id];
    e.setAttribute("transform", on ? "translate(" + down[0].toFixed(2) + " " + down[1].toFixed(2) + ")" : "");
    e.toggleAttribute("data-down", on);
    if (!on) delete pressed[id];
  }
  paint(); say(); drawPen(dt);
  frame = running ? requestAnimationFrame(tick) : 0;
}
// ---- input ------------------------------------------------------------------
function lcdAt(event) { const [x, y] = floorAt(P, svgPointOf(root, event), D.H); return [x - D.LCD.x, y - D.LCD.y]; }
root.addEventListener("pointermove", (e) => {
  const [u, v] = lcdAt(e);
  if (u > -4 && u < W + 4 && v > -4 && v < HT + 4 && fn && (mode === "graph" || mode === "trace")) {
    api.poke(); manualUntil = now + 15;
    if (mode !== "trace") { mode = "trace"; drawn = 264; flash("trace"); }
    hoverLcd = Math.max(0, Math.min(264, ((u - GA.x0) / (GA.x1 - GA.x0)) * 264));
  } else hoverLcd = null;
});
root.addEventListener("pointerleave", () => { hoverLcd = null; });
root.addEventListener("click", (e) => {
  const k = e.target.closest("[data-key]"), a = e.target.closest("[data-arrow]");
  if (k) { api.poke(); key(k.getAttribute("data-key"), true); return; }
  if (a) { api.poke(); key(a.getAttribute("data-arrow"), true); return; }
  // the D-pad: whichever quarter of the pad was hit
  const [x, y] = floorAt(P, svgPointOf(root, e), D.H + 1.9), dx = x - D.PAD.x, dy = y - D.PAD.y;
  if (Math.hypot(dx, dy) < D.PAD.r) { api.poke(); key(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up", true); }
});
// keyboard, when the calculator has focus: arrows trace, Enter graphs, typing edits Y1
root.addEventListener("keydown", (e) => {
  const map = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", Enter: "graph", Backspace: "del", Escape: "clear" };
  if (map[e.key]) { e.preventDefault(); api.poke(); key(map[e.key], true); return; }
  const ch = e.key === "x" ? "X" : e.key;
  const id = ch.length === 1 && Object.keys(ENTRY).find((kk) => ENTRY[kk] === ch && kk !== "neg");
  if (id) { e.preventDefault(); api.poke(); key(id, true); }
});
if (inFn) {
  const submit = () => {
    const text = inFn.value.trim(), list = tokens(text);
    manualUntil = now + 20; api.poke();
    setY1(list ? list.map((t) => (t === "x" ? "X" : t)) : [text]);
    graph();
  };
  inFn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } });
  inFn.addEventListener("focus", () => { manualUntil = now + 30; api.poke(); });
  C.querySelector('[data-ti="graph"]').addEventListener("click", submit);
  C.querySelector('[data-ti="trace"]').addEventListener("click", () => { api.poke(); key("trace", true); });
  inZoom.addEventListener("change", () => { api.poke(); manualUntil = now + 20; setZoom(inZoom.value); });
}
// the Naked Gun pen: click to draw the blade, again to sheathe it
const penEl = root.querySelector("[data-pen]"), penParts = Array.from(root.querySelectorAll("[data-pen-draw]"));
const penStep = axisVector(P, D.PEN.axis.map((v) => v * D.PEN.draw));
let penOut = 0, penWant = 0;
if (penEl) penEl.addEventListener("click", (e) => {
  e.stopPropagation(); api.poke();
  penWant = penWant ? 0 : 1;
  SFX.arm();
  if (SFX.live) {
    const t = SFX.now();
    if (penWant) { SFX.noise(t, 0.55, 6200, 0.7, 0.22, "highpass"); SFX.tone(t, 2300, 0.5, 0.06, "sine", 3400); SFX.tone(t + 0.02, 4600, 0.4, 0.03, "sine", 5300); }
    else { SFX.noise(t + 0.18, 0.03, 2400, 1.2, 0.4); SFX.tone(t + 0.18, 320, 0.06, 0.2, "triangle", 180); }
  }
});
function drawPen(dt) {
  if (penOut === penWant && drawPen.done) return;
  penOut += (penWant - penOut) * (api.still ? 1 : 1 - Math.exp(-dt / 0.09));
  if (Math.abs(penWant - penOut) < 0.002) penOut = penWant;
  drawPen.done = penOut === penWant;
  const tr = "translate(" + (penStep[0] * penOut).toFixed(2) + " " + (penStep[1] * penOut).toFixed(2) + ")";
  penParts.forEach((g) => g.setAttribute("transform", tr));
}
if (api.still) { mode = "trace"; drawn = 264; trace = 154; }
paint();
return {
  start() { if (running) return; running = true; prev = 0; frame = requestAnimationFrame(tick); },
  stop() { running = false; if (frame) cancelAnimationFrame(frame); frame = 0; },
};
})
