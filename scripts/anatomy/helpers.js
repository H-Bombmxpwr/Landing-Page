/* ---- helpers shared by the figures' live code ------------------------------- */
/* Pointer event -> SVG viewBox point. Goes through the SVG's own screen
 * matrix, so it stays right when the drawing is letterboxed (fullscreen). */
function svgPointOf(root, event) {
  const svg = root.querySelector("svg"), m = svg.getScreenCTM();
  if (m) {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(m.inverse());
    return [p.x, p.y];
  }
  const box = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
  return [vb.x + ((event.clientX - box.left) / box.width) * vb.width, vb.y + ((event.clientY - box.top) / box.height) * vb.height];
}
/* SVG point -> the world point on the horizontal plane at height z. */
function floorAt(P, [sx, sy], z) {
  const c = cameraOf(P);
  const u = (sx - P.origin[0]) / c.k, w = ((sy - P.origin[1]) / c.k + z * c.cosE) / c.sinE;
  return [u * c.sinA + w * c.cosA, -u * c.cosA + w * c.sinA];
}
/* SVG point -> the world point on the vertical plane y = y0 (a front face). */
function faceAt(P, [sx, sy], y0) {
  const c = cameraOf(P);
  const x = ((sx - P.origin[0]) / c.k + y0 * c.cosA) / c.sinA;
  const z = ((x * c.cosA + y0 * c.sinA) * c.sinE - (sy - P.origin[1]) / c.k) / c.cosE;
  return [x, z];
}
/* Pointer drag with capture: onMove(event, dx, dy) gets screen px moved since down. */
function dragOn(el, { down, move, up }) {
  el.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const hit = down(event);
    if (hit === false) return;
    event.preventDefault();
    const x0 = event.clientX, y0 = event.clientY;
    try { el.setPointerCapture(event.pointerId); } catch (e) { /* synthetic events */ }
    const onMove = (e) => move && move(e, e.clientX - x0, e.clientY - y0, hit);
    const onUp = (e) => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      up && up(e, hit);
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
  });
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/* ---- sound effects -------------------------------------------------------------
 * One small Web Audio engine for the chess and LC-3 sounds, all synthesized (no
 * sample files). Browsers only allow audio after a click, so ctx() is called
 * from click handlers; the on/off choice is remembered per viewer. */
const SFX = (() => {
  let ctx = null, out = null, noiseBuf = null, muted = false, armed = false;
  try { muted = localStorage.getItem("anat-sound") === "off"; } catch (e) { /* private mode */ }
  const listeners = [];
  function ac() {
    if (muted || !armed) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      out = ctx.createGain(); out.gain.value = 0.55; out.connect(ctx.destination);
      const n = ctx.sampleRate;
      noiseBuf = ctx.createBuffer(1, n, n);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }
  // a burst of filtered noise with a fast exponential decay
  function noise(t, dur, freq, q, gain, type = "bandpass") {
    const c = ac(); if (!c) return;
    const s = c.createBufferSource(); s.buffer = noiseBuf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  // a tone that can glide, with a short attack and exponential release
  function tone(t, freq, dur, gain, type = "sine", to = freq) {
    const c = ac(); if (!c) return;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + dur + 0.02);
  }
  return {
    get muted() { return muted; },
    setMuted(v) {
      muted = v;
      try { localStorage.setItem("anat-sound", v ? "off" : "on"); } catch (e) { /* ignore */ }
      if (v && ctx) ctx.suspend(); else { armed = true; ac(); }
      listeners.forEach((fn) => fn(v));
    },
    onChange(fn) { listeners.push(fn); },
    ctx: ac,
    // called from a click: from then on sounds may play
    arm() { armed = true; return ac(); },
    get live() { return !muted && armed && !!ctx; },
    get out() { return out; },
    get noiseBuf() { return noiseBuf; },
    now() { return ac() ? ctx.currentTime : 0; },
    noise, tone,
  };
})();
/* A sound on/off button for a control bar; every figure's button stays in step. */
function soundButton(C, onClick) {
  const b = C && C.querySelector("[data-sound]");
  if (!b) return;
  const show = () => { b.textContent = SFX.muted ? "♪ sound off" : "♪ sound on"; b.setAttribute("aria-pressed", SFX.muted ? "false" : "true"); };
  b.addEventListener("click", () => { SFX.setMuted(!SFX.muted); onClick && onClick(); });
  SFX.onChange(show);
  show();
}
