// "Animate Terms" from the Taylor Series Visualizer (H-Bombmxpwr/taylor-series),
// on sin(x) about 0. Every term makes the polynomial hold on a little longer.
// Once it reaches the edge the view zooms out, and it was never close.
// Drawn behind the page's title, so the action is on the right.
(function () {
    'use strict';
    const { root, canvas, lerp, ramp } = window.Showpiece;

    const VIEWS = [5, 10, 17];     // how far the right edge is from 0, in x
    const FIT = [6, 14, 24];       // terms that cover each view
    const TERM = 0.85, HOLD = 1.5, ZOOM = 1.3;

    // the script: [start, end, terms before, terms after, view before, view after]
    const beats = [];
    let clock = 0.6;
    let terms = 1;
    VIEWS.forEach((view, i) => {
        const pace = i ? TERM * (i === 1 ? 0.8 : 0.6) : TERM;
        while (terms < FIT[i]) { beats.push([clock, clock + pace, terms, terms + 1, view, view]); clock += pace; terms++; }
        clock += HOLD;
        if (VIEWS[i + 1]) { beats.push([clock, clock + ZOOM, terms, terms, view, VIEWS[i + 1]]); clock += ZOOM + 0.5; }
    });
    beats.push([clock, clock + 1.2, terms, 1, VIEWS[VIEWS.length - 1], VIEWS[0]]);
    const PERIOD = clock + 1.6;

    // sum of the first n terms; n may be fractional: the last term is then partly in
    function poly(x, n) {
        let term = x, sum = 0;
        for (let k = 0; k < n; k++) {
            sum += term * Math.min(1, n - k);
            term *= -x * x / ((2 * k + 2) * (2 * k + 3));
        }
        return sum;
    }
    const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
    const sup = n => String(n).split('').map(d => SUP[d]).join('');

    canvas({
        height: () => root.clientHeight,
        still: 3.4,
        draw(ctx, W, H, t, dt, c) {
            const tt = t % PERIOD;
            let n = 1, view = VIEWS[0];
            beats.forEach(b => {
                if (tt < b[0]) return;
                const k = ramp(tt, b[0], b[0] + (b[1] - b[0]) * 0.8);
                n = lerp(b[2], b[3], k);
                view = lerp(b[4], b[5], k);
            });
            const small = W < 700, plotH = H - 34, mid = plotH / 2;
            const cx = small ? W / 2 : W * 0.66;
            const sx = (W - cx) / view, sy = plotH / 5.2;
            const X = x => cx + x * sx, Y = y => mid - y * sy;

            // grid: every pi across, every 1 up
            ctx.strokeStyle = c.border;
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let k = -12; k <= 6; k++) { ctx.moveTo(X(k * Math.PI), 0); ctx.lineTo(X(k * Math.PI), plotH); }
            for (let y = -2; y <= 2; y++) { ctx.moveTo(0, Y(y)); ctx.lineTo(W, Y(y)); }
            ctx.stroke();
            ctx.strokeStyle = c.borderStrong;
            ctx.beginPath();
            ctx.moveTo(0, mid); ctx.lineTo(W, mid);
            ctx.moveTo(cx, 0); ctx.lineTo(cx, plotH);
            ctx.stroke();

            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, W, plotH);
            ctx.clip();
            ctx.lineJoin = 'round';
            ctx.strokeStyle = c.muted;
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            for (let p = 0; p <= W; p += 2) ctx.lineTo(p, Y(Math.sin((p - cx) / sx)));
            ctx.stroke();
            ctx.setLineDash([]);

            // the polynomial, and how far out it still agrees
            let reach = view;
            ctx.strokeStyle = c.accent;
            ctx.lineWidth = 3;
            ctx.beginPath();
            for (let p = 0; p <= W; p += 2) {
                const x = (p - cx) / sx, y = poly(x, n);
                if (Math.abs(y - Math.sin(x)) > 0.12) reach = Math.min(reach, Math.abs(x));
                ctx.lineTo(p, Math.max(-60, Math.min(plotH + 60, Y(y))));
            }
            ctx.stroke();
            if (reach < view) {
                ctx.fillStyle = c.strong;
                [-reach, reach].forEach(x => {
                    ctx.beginPath();
                    ctx.arc(X(x), Y(poly(x, n)), 4.5, 0, 7);
                    ctx.fill();
                });
            }
            ctx.restore();

            // the polynomial, written out as far as it fits
            const count = Math.round(n), degree = 2 * count - 1;
            ctx.font = '13px ' + c.mono;
            const name = `T${String(degree).split('').map(d => '₀₁₂₃₄₅₆₇₈₉'[d]).join('')}(x) = `;
            let line = 'x';
            for (let k = 1; k < count; k++) {
                const next = `${line} ${k % 2 ? '−' : '+'} x${sup(2 * k + 1)}/${2 * k + 1}!`;
                if (ctx.measureText(name + next + ' …').width > (small ? W - 24 : W * 0.5)) { line += ' …'; break; }
                line = next;
            }
            ctx.fillStyle = c.accent;
            const lx = W - 14 - ctx.measureText(name + line).width;
            ctx.fillText(name, lx, H - 12);
            ctx.fillStyle = c.text;
            ctx.fillText(line, lx + ctx.measureText(name).width, H - 12);
        },
    });
})();
