// What the phone's LiDAR sees: pulses run out from it over a floor and walls
// made of dots, each lighting up by distance in the app's own colors.
(function () {
    'use strict';
    const { canvas } = window.Showpiece;
    // LiDARLense/UI/Theme.swift: close, near, far
    const COLORS = ['#ff4d42', '#ffad1a', '#40e08c'];
    const PULSE = 2.6;            // seconds between pulses
    const REACH = 5;              // meters; about what the sensor measures
    let dots = [];

    // Points in meters: x right, y down from eye height, z ahead.
    function room(halfWidth) {
        const out = [], rand = i => { const s = Math.sin(i * 127.1) * 43758.5; return s - Math.floor(s); };
        let n = 0;
        const add = (x, y, z) => { n++; out.push([x + rand(n) * 0.07, y + rand(n + 0.3) * 0.05, z + rand(n + 0.6) * 0.07]); };
        for (let z = 1; z < 6; z += 0.2) for (let x = -halfWidth; x <= halfWidth; x += 0.2) add(x, 1.15, z);
        for (let y = -1.3; y < 1.15; y += 0.2) for (let x = -halfWidth; x <= halfWidth; x += 0.2) add(x, y, 6);
        const box = (x0, x1, y0, z0, z1) => {
            for (let x = x0; x <= x1; x += 0.1) for (let y = y0; y < 1.15; y += 0.1) add(x, y, z0);
            for (let x = x0; x <= x1; x += 0.1) for (let z = z0; z <= z1; z += 0.1) add(x, y0, z);
        };
        box(-3.6, -1.9, 0.45, 3.4, 4.2);  box(-3.6, -1.9, 0.0, 4.2, 4.3);   // couch
        box(1.6, 2.7, 0.55, 2.8, 3.5);                                      // table
        box(3.6, 4.1, -0.5, 4.6, 5);                                        // shelf
        return out;
    }

    canvas({
        height: 430,
        still: 1.7,
        resize(W, H) {
            const k = H * 0.72;
            dots = room(Math.min(9, W / 2 / k * 6 + 0.4)).map(([x, y, z]) => ({
                x: W / 2 + x / z * k, y: H * 0.4 + y / z * k, d: Math.hypot(x, y, z), r: Math.max(1.8, 6 / z),
            })).filter(p => p.x > -4 && p.x < W + 4 && p.y < H + 4);
        },
        draw(ctx, W, H, t, dt, c) {
            const front = (t % PULSE) / PULSE * (REACH + 3.5);
            for (const p of dots) {
                const behind = front - p.d;
                const lit = behind > 0 ? Math.exp(-behind * 0.55) : 0;
                ctx.globalAlpha = 0.34 + 0.66 * lit;
                ctx.fillStyle = lit < 0.04 ? c.muted : COLORS[p.d < REACH * 0.45 ? 0 : p.d < REACH * 0.8 ? 1 : 2];
                ctx.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r);
            }
        },
    });
})();
