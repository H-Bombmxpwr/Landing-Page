(function (root, api) {
const D = __DATA__;
const T = D.TAPE;
const $ = (s) => root.querySelector(s);
const lamps = Array.from({ length: D.ROWS }, (_, r) => Array.from({ length: 16 }, (_, i) => $('[data-lamp="' + r + "-" + i + '"]')));
const flags = { n: $('[data-flag="n"]'), z: $('[data-flag="z"]'), p: $('[data-flag="p"]') };
const runLamp = $("[data-run]"), haltLamp = $("[data-halt]");
const holes = $('[data-part="holes"]'), cells = $('[data-part="cells"]');
const gap = $('[data-part="gap"]'), headlamp = $('[data-part="headlamp"]');
const reels = [$('[data-reel="0"]'), $('[data-reel="1"]')], hubs = [$('[data-hub="0"]'), $('[data-hub="1"]')];
const switches = Array.from(root.querySelectorAll("[data-sw]"));
const C = api.controls;
const btnRun = C && C.querySelector('[data-lc="run"]'), selProg = C && C.querySelector('[data-lc="prog"]'), inSpeed = C && C.querySelector('[data-lc="speed"]');
const hex = (v) => "x" + (v & 0xffff).toString(16).toUpperCase().padStart(4, "0");
const sext = (v, bits) => (v & (1 << (bits - 1)) ? v - (1 << bits) : v);
const signed = (v) => (v & 0x8000 ? v - 0x10000 : v);
let m, prog = 0, frame = 0, prev = 0, running = false, go = true, stepReq = 0, speed = 0.45;
let sr = D.ORIGIN; // the switch register
let selected = false;
// computer noises, synthesized: a relay click per fetch, the tape motor's whir
// while the tape moves, a punch thunk on stores, a beep on HALT and a quiet fan
// while it runs. Only while this tab is showing.
const snd = {
  motor: null,
  ok() { return selected && SFX.live; },
  click(f = 4200, g = 0.28) { if (!this.ok()) return; const t = SFX.now(); SFX.noise(t, 0.012, f, 2, g); SFX.tone(t, f * 0.55, 0.01, 0.05, "square"); },
  relay() { if (!this.ok()) return; const t = SFX.now(); this.click(4200, 0.26); SFX.noise(t + 0.018, 0.01, 3000, 2, 0.12); },
  punch() { if (!this.ok()) return; const t = SFX.now(); SFX.tone(t, 115, 0.13, 0.5, "sine", 45); SFX.noise(t, 0.045, 1300, 1, 0.38); SFX.noise(t + 0.004, 0.012, 5200, 2, 0.2); },
  read() { if (!this.ok()) return; this.click(2600, 0.2); SFX.tone(SFX.now(), 1760, 0.04, 0.04, "sine"); },
  halt() { if (!this.ok()) return; const t = SFX.now(); SFX.tone(t, 880, 0.12, 0.1, "square"); SFX.tone(t + 0.15, 660, 0.22, 0.1, "square"); },
  flip() { if (!this.ok()) return; const t = SFX.now(); SFX.noise(t, 0.018, 2400, 1.4, 0.32); SFX.tone(t, 260, 0.03, 0.12, "triangle", 180); },
  // continuous: motor (filtered noise + a low saw) and fan, levels set every frame
  hum(motor, fan) {
    const c = SFX.live && SFX.ctx();
    if (!c) return;
    if (!this.motor) {
      const src = c.createBufferSource(); src.buffer = SFX.noiseBuf; src.loop = true;
      const lp = c.createBiquadFilter(); lp.type = "bandpass"; lp.frequency.value = 900; lp.Q.value = 0.8;
      const saw = c.createOscillator(); saw.type = "sawtooth"; saw.frequency.value = 52;
      const slp = c.createBiquadFilter(); slp.type = "lowpass"; slp.frequency.value = 220;
      const mg = c.createGain(); mg.gain.value = 0;
      src.connect(lp); lp.connect(mg); saw.connect(slp); slp.connect(mg); mg.connect(SFX.out);
      const fsrc = c.createBufferSource(); fsrc.buffer = SFX.noiseBuf; fsrc.loop = true; fsrc.playbackRate.value = 0.5;
      const flp = c.createBiquadFilter(); flp.type = "lowpass"; flp.frequency.value = 320;
      const fg = c.createGain(); fg.gain.value = 0;
      fsrc.connect(flp); flp.connect(fg); fg.connect(SFX.out);
      src.start(); saw.start(); fsrc.start();
      this.motor = { mg, saw, fg };
    }
    const t = c.currentTime;
    this.motor.mg.gain.setTargetAtTime(this.ok() ? motor * 0.16 : 0, t, 0.04);
    this.motor.saw.frequency.setTargetAtTime(40 + motor * 30, t, 0.05);
    this.motor.fg.gain.setTargetAtTime(this.ok() ? fan * 0.05 : 0, t, 0.3);
  },
};
const pace = () => Math.pow(2, (0.45 - speed) * 5); // >1 slower, <1 faster
function reset(keepRegs) {
  const r = keepRegs && m ? m.r : [0, 0, 0, 0, 0, 0, 0, 0];
  m = { mem: new Map(), pc: D.ORIGIN, ir: 0, r, cc: "z", phase: "fetch", wait: 0.6, pos: D.ORIGIN - 3, target: D.ORIGIN, flash: 0, write: null, note: "loaded " + D.PROGRAMS[prog].name + " at " + hex(D.ORIGIN), halted: false, n: 0 };
  D.PROGRAMS[prog].words.forEach((w, i) => m.mem.set(D.ORIGIN + i, w));
}
reset();
const read = (a) => m.mem.get(a & 0xffff) || 0;
function dis(w, pc) {
  const op = w >> 12, d = (w >> 9) & 7, s = (w >> 6) & 7;
  if (op === 1 || op === 5) return (op === 1 ? "ADD" : "AND") + " R" + d + ", R" + s + ", " + (w & 0x20 ? "#" + sext(w & 31, 5) : "R" + (w & 7));
  if (op === 0) { const c = (w & 0x800 ? "n" : "") + (w & 0x400 ? "z" : "") + (w & 0x200 ? "p" : ""); return c ? "BR" + c + " " + hex(pc + sext(w & 0x1ff, 9)) : "NOP"; }
  if (op === 14) return "LEA R" + d + ", " + hex(pc + sext(w & 0x1ff, 9));
  if (op === 2) return "LD R" + d + ", " + hex(pc + sext(w & 0x1ff, 9));
  if (op === 3) return "ST R" + d + ", " + hex(pc + sext(w & 0x1ff, 9));
  if (op === 6) return "LDR R" + d + ", R" + s + ", #" + sext(w & 63, 6);
  if (op === 7) return "STR R" + d + ", R" + s + ", #" + sext(w & 63, 6);
  if (op === 9) return "NOT R" + d + ", R" + s;
  if (op === 12) return "JMP R" + s;
  if (op === 15) return (w & 0xff) === 0x25 ? "HALT" : "TRAP " + hex(w & 0xff);
  return ".FILL " + hex(w);
}
function setcc(v) { v &= 0xffff; m.cc = v === 0 ? "z" : v & 0x8000 ? "n" : "p"; }
function execute() {
  const w = m.ir, op = w >> 12, d = (w >> 9) & 7, s = (w >> 6) & 7;
  const text = dis(w, m.pc);
  const regNote = (r) => " · R" + r + " = " + hex(m.r[r]) + " (" + signed(m.r[r]) + ")";
  m.phase = "fetch"; m.wait = 0.16;
  if (op === 1 || op === 5) {
    const b = w & 0x20 ? sext(w & 31, 5) : m.r[w & 7];
    m.r[d] = (op === 1 ? m.r[s] + b : m.r[s] & b) & 0xffff; setcc(m.r[d]); m.note = text + regNote(d);
  } else if (op === 9) { m.r[d] = ~m.r[s] & 0xffff; setcc(m.r[d]); m.note = text + regNote(d); }
  else if (op === 14) { m.r[d] = (m.pc + sext(w & 0x1ff, 9)) & 0xffff; m.note = text + regNote(d); }
  else if (op === 0) {
    const take = (w & 0x800 && m.cc === "n") || (w & 0x400 && m.cc === "z") || (w & 0x200 && m.cc === "p");
    if (take) m.pc = (m.pc + sext(w & 0x1ff, 9)) & 0xffff;
    m.note = text + (take ? " · taken" : " · falls through");
  } else if (op === 12) { m.pc = m.r[s]; m.note = text; }
  else if (op === 2 || op === 6) {
    // loads read the tape: the head travels to the address first
    const a = op === 2 ? (m.pc + sext(w & 0x1ff, 9)) & 0xffff : (m.r[s] + sext(w & 63, 6)) & 0xffff;
    m.load = { a, d }; m.target = a; m.phase = "read"; m.note = text + " · read " + hex(a);
  } else if (op === 3 || op === 7) {
    const a = op === 3 ? (m.pc + sext(w & 0x1ff, 9)) & 0xffff : (m.r[s] + sext(w & 63, 6)) & 0xffff;
    m.write = { a, v: m.r[d] }; m.target = a; m.phase = "write"; m.note = text + " · punch " + hex(m.r[d]) + " (" + signed(m.r[d]) + ") at " + hex(a);
  } else if (op === 15) { snd.halt(); m.halted = true; m.note = "HALT · " + m.n + " word" + (m.n === 1 ? "" : "s") + " punched"; m.phase = "halt"; m.wait = 3.2; }
  else { m.halted = true; m.phase = "halt"; m.wait = 3.2; m.note = "illegal opcode " + hex(w); }
}
function advance(dt) {
  const k = pace();
  const dp = m.target - m.pos;
  const v = Math.sign(dp) * Math.min(Math.abs(dp) * (api.still ? 999 : 7 / k), 34 / k);
  const was = m.pos;
  m.pos = Math.abs(dp) < 0.003 ? m.target : m.pos + Math.sign(dp) * Math.min(Math.abs(v * dt), Math.abs(dp));
  m.vel = dt > 0 ? Math.abs(m.pos - was) / dt : 0;
  m.flash = Math.max(0, m.flash - dt);
  const paused = !go && !stepReq;
  if (paused && (m.phase === "fetch" || m.phase === "exec" || m.phase === "halt")) return;
  m.wait -= dt / k;
  if (m.wait > 0) return;
  const there = m.pos === m.target;
  if (m.phase === "fetch") {
    if (m.halted) return;
    m.target = m.pc;
    if (!there || m.pos !== m.pc) return;
    m.ir = read(m.pc); m.pc = (m.pc + 1) & 0xffff; m.flash = 0.18; snd.relay();
    m.note = "fetch " + hex(m.pc - 1) + " → IR " + hex(m.ir) + " · " + dis(m.ir, m.pc);
    m.phase = "exec"; m.wait = 0.28;
  } else if (m.phase === "exec") {
    if (stepReq) stepReq--;
    execute();
  } else if (m.phase === "read") {
    if (!there) return;
    m.r[m.load.d] = read(m.load.a); setcc(m.r[m.load.d]); m.flash = 0.3; snd.read();
    m.note += " → R" + m.load.d + " = " + hex(m.r[m.load.d]) + " (" + signed(m.r[m.load.d]) + ")";
    m.phase = "fetch"; m.wait = 0.22;
  } else if (m.phase === "write") {
    if (!there) return;
    m.mem.set(m.write.a, m.write.v); m.n++; m.flash = 0.3; m.write = null; snd.punch();
    m.phase = "fetch"; m.wait = 0.22;
  } else if (m.phase === "halt") {
    reset(); // run it again
  }
}
const shown = { lamps: [], flags: "", pos: NaN, sw: [] };
function rows() { return [m.pc, m.ir].concat(m.r); }
function drawSwitches() {
  switches.forEach((el, i) => {
    const up = i < 16 ? (sr >> (15 - i)) & 1 : i === 17 ? (go ? 1 : 0) : el._up ? 1 : 0;
    if (shown.sw[i] === up) return;
    shown.sw[i] = up;
    el.querySelector('[data-pos="1"]').style.display = up ? "" : "none";
    el.querySelector('[data-pos="0"]').style.display = up ? "none" : "";
  });
}
function draw() {
  rows().forEach((v, r) => {
    if (shown.lamps[r] === v) return;
    shown.lamps[r] = v;
    for (let i = 0; i < 16; i++) lamps[r][i].toggleAttribute("data-on", !!((v >> (15 - i)) & 1));
  });
  if (shown.flags !== m.cc) { shown.flags = m.cc; for (const f in flags) flags[f].toggleAttribute("data-on", f === m.cc); }
  runLamp.toggleAttribute("data-on", go && !m.halted);
  haltLamp.toggleAttribute("data-on", !go || m.halted);
  drawSwitches();
  const lit = m.flash > 0;
  gap.setAttribute("data-tone", lit ? "lit" : "lo");
  headlamp.toggleAttribute("data-on", lit);
  if (shown.pos !== m.pos || lit || shown.dirty) {
    shown.pos = m.pos; shown.dirty = lit;
    const h = [], c = [];
    const first = Math.floor(m.pos - 14), last = Math.ceil(m.pos + 14);
    for (let a = first; a <= last; a++) {
      const u = (a - m.pos) * T.pitch;
      c.push("M" + (u - T.pitch / 2).toFixed(2) + " " + -(T.z + T.half) + "V" + -(T.z - T.half));
      const w = read(a);
      for (let f = 0; f < 2; f++) {
        const fu = u - T.frame / 2 + f * T.frame;
        const byte = f === 0 ? w >> 8 : w & 255;
        h.push("M" + (fu + 0.55).toFixed(2) + " " + -(T.z + D.SPROCKET) + "a.55 .55 0 1 0 -1.1 0a.55 .55 0 1 0 1.1 0");
        for (let b = 0; b < 8; b++) if ((byte >> (7 - b)) & 1) h.push("M" + (fu + 0.8).toFixed(2) + " " + -(T.z + D.CHANNELS[b]) + "a.8 .8 0 1 0 -1.6 0a.8 .8 0 1 0 1.6 0");
      }
    }
    holes.setAttribute("d", h.join(""));
    cells.setAttribute("d", c.join(""));
    const turn = ((m.pos * T.pitch) / D.PACK_R) * (180 / Math.PI);
    reels.forEach((g) => g.setAttribute("transform", "rotate(" + (-turn).toFixed(2) + ")"));
    const spokes = [0, 120, 240].map((d) => { const a = ((d - turn) * Math.PI) / 180; return "M" + (Math.cos(a) * 1.6).toFixed(2) + " " + (Math.sin(a) * 1.6).toFixed(2) + "L" + (Math.cos(a) * 5.2).toFixed(2) + " " + (Math.sin(a) * 5.2).toFixed(2); }).join("");
    hubs.forEach((p) => p.setAttribute("d", spokes));
  }
  if (btnRun) { btnRun.setAttribute("aria-pressed", go ? "true" : "false"); btnRun.textContent = go ? "stop" : "run"; }
  api.say("PC " + hex(m.pc) + " · " + (m.note || "ready") + (go ? "" : " · stopped") + " · SR " + hex(sr));
}
function tick(now) {
  const dt = prev ? Math.min((now - prev) / 1000, 1 / 20) : 1 / 60;
  prev = now;
  advance(dt);
  snd.hum(Math.min(1, (m.vel || 0) / 20), go && !m.halted ? 1 : 0);
  draw();
  frame = running ? requestAnimationFrame(tick) : 0;
}
// ---- the front panel ----------------------------------------------------------
function setGo(on) { go = on; if (go && m.halted) reset(true); api.poke(); }
function step() { if (m.halted) reset(true); go = false; stepReq++; api.poke(); }
function loadAddress() { m.pc = sr; m.halted = false; m.phase = "fetch"; m.target = sr; m.note = "LOAD ADDR · PC ← " + hex(sr); api.poke(); }
function momentary(el) { el._up = true; shown.sw[Number(el.getAttribute("data-sw"))] = -1; drawSwitches(); setTimeout(() => { el._up = false; shown.sw[Number(el.getAttribute("data-sw"))] = -1; drawSwitches(); }, 260); }
root.addEventListener("pointerdown", () => { if (selected) SFX.arm(); });
root.addEventListener("click", (e) => {
  const sw = e.target.closest("[data-sw]");
  if (sw) {
    const i = Number(sw.getAttribute("data-sw"));
    if (i < 16) { sr ^= 1 << (15 - i); m.note = "switch " + (15 - i) + " → SR " + hex(sr); }
    else if (i === 16) { momentary(sw); loadAddress(); }
    else if (i === 17) setGo(!go);
    else { momentary(sw); step(); }
    snd.flip(); api.poke(); draw(); return;
  }
  const lamp = e.target.closest("[data-lamp]");
  if (lamp) {
    // deposit: flip that bit of the register the row shows
    const [r, i] = lamp.getAttribute("data-lamp").split("-").map(Number), bit = 1 << (15 - i);
    if (r === 0) m.pc ^= bit; else if (r === 1) m.ir ^= bit; else m.r[r - 2] ^= bit;
    m.note = "deposit · " + ["PC", "IR"].concat([0, 1, 2, 3, 4, 5, 6, 7].map((n) => "R" + n))[r] + " bit " + (15 - i) + " flipped";
    if (r === 0) { m.phase = "fetch"; m.halted = false; }
    snd.click(3400, 0.2); api.poke(); draw();
  }
});
root.addEventListener("keydown", (e) => {
  if (selected) SFX.arm();
  if (e.key === " " || e.key === "Enter") { e.preventDefault(); step(); }
  if (e.key === "r" || e.key === "R") setGo(!go);
});
soundButton(C);
if (C) {
  btnRun.addEventListener("click", () => setGo(!go));
  C.querySelector('[data-lc="step"]').addEventListener("click", step);
  C.querySelector('[data-lc="reset"]').addEventListener("click", () => { reset(); api.poke(); });
  selProg.addEventListener("change", () => { prog = Number(selProg.value); reset(); go = true; api.poke(); });
  inSpeed.addEventListener("input", () => { speed = Number(inSpeed.value); api.poke(); });
}
// labels: a tag on each part, toggled from the control bar and remembered
const btnLabels = C && C.querySelector('[data-lc="labels"]');
const LABEL_KEY = "lc3-labels";
function showLabels(on) {
  root.toggleAttribute("data-labels", on);
  if (btnLabels) { btnLabels.setAttribute("aria-pressed", on ? "true" : "false"); btnLabels.textContent = on ? "◉ labels" : "○ labels"; }
  try { localStorage.setItem(LABEL_KEY, on ? "1" : "0"); } catch (e) {}
}
if (btnLabels) btnLabels.addEventListener("click", () => { api.poke(); showLabels(!root.hasAttribute("data-labels")); });
try { if (localStorage.getItem(LABEL_KEY) === "1") showLabels(true); } catch (e) {}
// reduced motion: run ahead to a moment with a few words on the tape, and hold
if (api.still) for (let i = 0; i < 4000 && m.n < 6; i++) advance(0.05);
draw();
return {
  start() { if (running) return; running = true; prev = 0; frame = requestAnimationFrame(tick); },
  stop() { running = false; if (frame) cancelAnimationFrame(frame); frame = 0; snd.hum(0, 0); },
  select(on, fromClick) { selected = on; if (on && fromClick) SFX.arm(); if (!on) snd.hum(0, 0); },
};
})
