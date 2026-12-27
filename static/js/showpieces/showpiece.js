// Shared by the animation built into each website's project page ("showpiece"
// in projects.json; templates/partials/showpiece.html has their spots). Each
// showpiece is one file in this folder that calls one of:
//
//   Showpiece.canvas({ height, draw(ctx, W, H, t, dt, c), still, ... })
//   Showpiece.loop(root, tick)
//
// Both only animate while they are on screen. Sizes are CSS pixels and
// c holds the current theme's colors, so a showpiece follows the theme.
(function () {
    'use strict';

    const root = document.querySelector('[data-showpiece]');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Calls tick(t, dt), in seconds, on every frame while el is on screen.
    // t only counts time spent on screen.
    function loop(el, tick) {
        let visible = false, raf = null, last = null, t = 0;
        function frame(now) {
            const dt = last === null ? 0 : Math.min(0.05, (now - last) / 1000);
            last = now;
            t += dt;
            tick(t, dt);
            raf = visible ? requestAnimationFrame(frame) : null;
        }
        new IntersectionObserver(entries => {
            visible = entries[entries.length - 1].isIntersecting;
            if (visible && !raf) { last = null; raf = requestAnimationFrame(frame); }
        }).observe(el);
    }

    function themeColors() {
        const s = getComputedStyle(document.documentElement);
        const v = name => s.getPropertyValue(name).trim();
        return {
            bg: v('--bg'), surface2: v('--surface-2'), surface3: v('--surface-3'),
            text: v('--text'), strong: v('--text-strong'), muted: v('--muted'), dim: v('--dim'),
            border: v('--border'), borderStrong: v('--border-strong'),
            accent: v('--accent'), bright: v('--accent-bright'), accentDim: v('--accent-dim'),
            mono: v('--mono') || 'monospace',
        };
    }

    // opts.height   CSS px, or a function of the width
    // opts.draw     (ctx, W, H, t, dt, colors)
    // opts.still    reduced motion: draws one frame at this t instead of animating
    // opts.resize   (W, H), before the first draw and whenever the size changes
    // Returns { canvas, redraw, start }; start() animates even with reduced
    // motion, for when the visitor asks for it by playing.
    function canvas(opts) {
        const el = root.querySelector('canvas');
        const ctx = el.getContext('2d');
        let W = 0, H = 0, colors = themeColors(), lastT = opts.still || 0, running = false;

        function measure() {
            const w = el.clientWidth;
            if (!w) return;
            const h = typeof opts.height === 'function' ? opts.height(w) : opts.height;
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            if (w === W && h === H && el.width === Math.round(w * dpr)) return;
            W = w; H = h;
            el.style.height = H + 'px';
            el.width = Math.round(W * dpr);
            el.height = Math.round(H * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            if (opts.resize) opts.resize(W, H);
        }
        function render(t, dt) {
            if (!W) return;
            lastT = t;
            ctx.clearRect(0, 0, W, H);
            ctx.save();
            opts.draw(ctx, W, H, t, dt, colors);
            ctx.restore();
        }
        const redraw = () => render(lastT, 0);
        function start() {
            if (running) return;
            running = true;
            loop(el, render);
        }

        measure();
        redraw();
        new ResizeObserver(() => { measure(); redraw(); }).observe(el.parentNode);
        new MutationObserver(() => { colors = themeColors(); redraw(); })
            .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
        if (!reduced) start();
        return { canvas: el, redraw, start };
    }

    window.Showpiece = {
        root, reduced, loop, canvas,
        clamp: (x, a, b) => Math.max(a, Math.min(b, x)),
        lerp: (a, b, k) => a + (b - a) * k,
        // 0 before a, 1 after b, smooth between
        ramp: (t, a, b) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); },
    };
})();
