/* ---- the cycler -------------------------------------------------------------
 * [data-anat] holds the four drawings (templates/partials/anatomy.html). Only
 * the figure on show runs, and only while the card is on screen and the tab is
 * visible. It moves on to the next figure every CYCLE_MS unless the visitor is
 * hovering, has touched a figure recently, picked a tab, or a figure holds the
 * stage (the mixer while it is playing).
 *
 * Each figure is mount(root, api) -> { start, stop, select? }. start/stop run
 * its animation; select(on, gesture) says whether its tab is the one showing,
 * and whether that came from a click (so audio may start).
 */
const CYCLE_MS = 26000;
const IDLE_MS = 12000;
const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Anatomy(shell) {
  const figs = Array.prototype.slice.call(shell.querySelectorAll(".anat-fig"));
  const tabs = Array.prototype.slice.call(shell.querySelectorAll("[data-anat-tab]"));
  const file = shell.querySelector("[data-anat-file]");
  const title = shell.querySelector("[data-anat-title]");
  const hint = shell.querySelector("[data-anat-hint]");
  const fig = shell.querySelector("[data-anat-fig]");
  const readout = shell.querySelector("[data-anat-readout]");
  const progress = shell.querySelector("[data-anat-progress]");
  const ctrls = Array.prototype.slice.call(shell.querySelectorAll("[data-ctrl-for]"));
  let index = 0, shownAt = performance.now(), pokedAt = -1e9, hover = false, pinned = false;
  let onScreen = true, pageVisible = !document.hidden, running = null;
  const holds = new Set();

  function mountOf(el) {
    const id = el.getAttribute("data-fig");
    const make = FIGS[id];
    if (!make) return null;
    const api = {
      still: reduce,
      controls: shell.querySelector('[data-ctrl-for="' + id + '"]'),
      data: shell.dataset,
      say(text) { if (figs[index] === el && readout.textContent !== text) readout.textContent = text; },
      poke() {
        pokedAt = performance.now();
        if (reduce && running && figs[index] === el) { running.start(); settle(1500); }
      },
      hold(on) { if (on) holds.add(id); else holds.delete(id); },
    };
    el.tabIndex = 0;
    try { return make(el, api); } catch (error) { console.error(error); return null; }
  }
  const mounts = figs.map((el) => (el.hasAttribute("data-src") ? null : mountOf(el)));
  const loading = [];
  /* Figures after the first are fetched as static SVG (browser-cached), so the
   * home page HTML only carries the one on show. */
  function ensure(i) {
    const el = figs[i];
    if (loading[i] || !el.hasAttribute("data-src")) return;
    loading[i] = fetch(el.getAttribute("data-src"))
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status))))
      .then((text) => {
        el.innerHTML = text;
        el.removeAttribute("data-src");
        mounts[i] = mountOf(el);
        if (i === index) {
          readout.textContent = el.getAttribute("data-readout");
          running = null;
          run();
          if (mounts[i] && mounts[i].select) mounts[i].select(true, lastGesture);
        }
      })
      .catch((error) => { loading[i] = null; console.warn("anatomy: could not load", el.getAttribute("data-fig"), error); });
  }
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1200));
  window.addEventListener("load", () => idle(() => figs.forEach((_, i) => ensure(i))));

  /* Under reduced motion a figure paints one frame and holds it; touching it
   * runs it briefly so hovers and clicks still answer. */
  let stillTimer = 0;
  function settle(ms) {
    clearTimeout(stillTimer);
    stillTimer = setTimeout(() => { if (running) running.stop(); }, ms);
  }
  function run() {
    const want = onScreen && pageVisible ? mounts[index] : null;
    if (running === want) return;
    if (running) running.stop();
    running = want;
    if (running) { running.start(); if (reduce) settle(80); }
  }

  let lastGesture = false;
  function show(next, manual) {
    const before = index;
    index = ((next % figs.length) + figs.length) % figs.length;
    lastGesture = !!manual;
    ensure(index);
    figs.forEach((el, i) => { el.hidden = i !== index; });
    ctrls.forEach((c) => { c.hidden = c.getAttribute("data-ctrl-for") !== figs[index].getAttribute("data-fig"); });
    tabs.forEach((tab, i) => tab.setAttribute("aria-selected", i === index ? "true" : "false"));
    const el = figs[index];
    file.textContent = el.getAttribute("data-file");
    title.textContent = el.getAttribute("data-title");
    hint.textContent = el.getAttribute("data-hint");
    fig.textContent = "fig " + String(index + 1).padStart(2, "0");
    readout.textContent = el.getAttribute("data-readout");
    shownAt = performance.now();
    if (manual) pinned = true;
    run();
    mounts.forEach((m, i) => { if (m && m.select && (i === index || i === before)) m.select(i === index, !!manual); });
  }

  tabs.forEach((tab, i) => tab.addEventListener("click", () => show(i, true)));

  /* Fullscreen, like the lab cards: the Fullscreen API when there is one,
   * else the card is pinned over the page with CSS. While it is open the
   * cycler holds the figure on show. */
  const fullBtn = shell.querySelector("[data-anat-full]");
  let full = false;
  function setFull(on) {
    full = on;
    shell.classList.toggle("anat--full", on);
    document.documentElement.classList.toggle("lab-locked", on);
    if (on) holds.add("fullscreen"); else holds.delete("fullscreen");
    if (fullBtn) {
      fullBtn.innerHTML = on ? '<i class="fas fa-compress"></i>' : '<i class="fas fa-expand"></i>';
      fullBtn.setAttribute("aria-label", on ? "exit fullscreen" : "fullscreen");
      fullBtn.title = on ? "exit fullscreen (esc)" : "fullscreen";
    }
    if (on) figs[index].focus({ preventScroll: true });
  }
  function exitFull() {
    if (document.fullscreenElement === shell) document.exitFullscreen().catch(() => {});
    setFull(false);
  }
  if (fullBtn) fullBtn.addEventListener("click", () => {
    if (full) { exitFull(); return; }
    setFull(true);
    if (shell.requestFullscreen) shell.requestFullscreen().catch(() => {});
  });
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && full) setFull(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && full && !document.fullscreenElement) exitFull(); });

  /* Entry point for the footer terminal's `chess`, `ti`, `dj` and `lc3`, and
   * for arriving at /#anat=<id> from another page. Real fullscreen needs a
   * user gesture, so a page-load open falls back to the pinned overlay. */
  window.anatOpen = (id) => {
    const i = figs.findIndex((el) => el.getAttribute("data-fig") === id);
    if (i < 0) return false;
    show(i, true);
    if (!full) {
      setFull(true);
      if (shell.requestFullscreen) shell.requestFullscreen().catch(() => {});
    }
    return true;
  };
  shell.addEventListener("pointerenter", () => { hover = true; });
  shell.addEventListener("pointerleave", () => { hover = false; });
  document.addEventListener("visibilitychange", () => { pageVisible = !document.hidden; run(); });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1].isIntersecting;
      run();
    }, { threshold: 0.05 }).observe(shell);
  }

  function clock(now) {
    const busy = hover || pinned || reduce || holds.size > 0 || now - pokedAt < IDLE_MS;
    if (busy) shownAt = Math.max(shownAt, now - CYCLE_MS * 0.35);
    const elapsed = now - shownAt;
    if (!busy && onScreen && pageVisible && elapsed > CYCLE_MS) show(index + 1, false);
    if (progress) progress.style.transform = "scaleX(" + (pinned || reduce || holds.size ? 0 : Math.min(1, elapsed / CYCLE_MS)).toFixed(3) + ")";
    requestAnimationFrame(clock);
  }
  show(0, false);
  requestAnimationFrame(clock);
  const m = /^#anat=([\w-]+)$/.exec(window.location.hash);
  if (m) { history.replaceState(null, "", window.location.pathname); window.anatOpen(m[1]); }
}

function init() {
  // Hidden on mobile (see style.css); don't run the animation there.
  if (window.matchMedia && window.matchMedia("(max-width: 720px)").matches) return;
  Array.prototype.forEach.call(document.querySelectorAll("[data-anat]"), (shell) => Anatomy(shell));
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
