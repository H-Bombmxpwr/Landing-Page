// The gondolier, from Acqua Lenta (H-Bombmxpwr/aqualenta), redrawn flat. In the
// game the gondola is the slowest boat, singing pays double, the speedboat tows
// a skier and wakes rock whatever they reach. So: he rows and sings, a speedboat
// goes by, its wake nearly has him in, he steadies himself, and he sings again.
// The water is a small 1-D wave simulation; the boats ride whatever it does.
// Clicking sends another speedboat.
(function () {
    'use strict';
    const { canvas, clamp } = window.Showpiece;

    const DX = 6;                 // water column spacing, px
    const STEP = 1 / 60;
    const SING = 8;               // seconds of peace before the next speedboat
    const PACE = 16;              // how fast the city drifts by, px/s

    let W = 0, base = 0;          // base: the waterline
    let h = [], v = [];           // the water: height and speed of each column
    let boats = [], notes = [], drops = [];
    let tilt = 0, spin = 0;       // the gondola's roll
    let panic = 0;                // 1 = arms everywhere, 0 = composed
    let calmFor = SING - 3.5;     // the first boat comes a little sooner
    let hat = 0, hatV = 0;        // how far his hat is off his head
    let stroke = 0, scroll = 0, noteIn = 0, acc = 0;

    const gx = () => W * 0.46;

    function resize(w, H) {
        W = w;
        base = H - 56;
        const n = Math.ceil(W / DX) + 3;
        h = new Array(n).fill(0);
        v = new Array(n).fill(0);
    }

    function send() {
        if (boats.length > 2) return;
        const dir = boats.length || Math.random() < 0.7 ? 1 : -1;
        boats.push({ x: dir > 0 ? -70 : W + 70, dir, hit: false });
    }

    function water(x) {
        const i = clamp(x / DX, 0, h.length - 1.001), k = Math.floor(i);
        return h[k] + (h[k + 1] - h[k]) * (i - k);
    }

    function step(t) {
        const n = h.length;
        for (let i = 0; i < n; i++) {
            const l = h[Math.max(0, i - 1)], r = h[Math.min(n - 1, i + 1)];
            v[i] += ((l + r - 2 * h[i]) * 520 - h[i] * 9 - v[i] * 1.1) * STEP;
        }
        for (let i = 0; i < n; i++) h[i] = clamp(h[i] + v[i] * STEP, -20, 20);

        const x = gx();
        const speed = Math.max(430, W * 0.75);
        boats = boats.filter(b => {
            b.x += b.dir * speed * STEP;
            const i = Math.round(b.x / DX);
            for (let k = -3; k <= 3; k++) {
                if (v[i + k] !== undefined) v[i + k] += (k * b.dir < 0 ? -1 : 1) * 34;
            }
            if (Math.random() < 0.7) {
                drops.push({ x: b.x - b.dir * 30, y: base - 6, vx: -b.dir * (40 + Math.random() * 90), vy: -60 - Math.random() * 110 });
            }
            if (!b.hit && (b.x - x) * b.dir > 10) {
                b.hit = true;
                spin += b.dir * 3.6;
                panic = 1;
                calmFor = 0;
                hatV = 150;
            }
            return b.x > -260 && b.x < W + 260;
        });

        // his roll: pulled towards the slope of the water, like a pendulum
        const slope = clamp((water(x + 40) - water(x - 40)) / 80, -0.3, 0.3);
        spin += ((slope * 0.7 - tilt) * 17 - spin * 1.0) * STEP;
        tilt = clamp(tilt + spin * STEP, -0.55, 0.55);
        const wobble = Math.hypot(tilt, spin / 4);
        panic += ((wobble > 0.13 ? 1 : 0) - panic) * (wobble > 0.13 ? 0.2 : 0.045);

        hatV -= 330 * STEP;
        hat = Math.max(0, hat + hatV * STEP);
        if (hat === 0) hatV = 0;

        const singing = panic < 0.12;
        if (singing) {
            calmFor += STEP;
            stroke += STEP * 1.9;
            scroll += PACE * STEP;
            noteIn -= STEP;
            if (calmFor > 1 && noteIn <= 0) {
                noteIn = 0.75;
                notes.push({ x: x - 47, y: base - 74, age: 0, glyph: Math.random() < 0.5 ? '♪' : '♫', fall: false, vy: 0 });
            }
        } else {
            notes.forEach(q => { q.fall = true; });       // the song drops into the canal
        }
        if (calmFor > SING && !boats.length) { calmFor = 0; send(); }

        notes = notes.filter(q => {
            q.age += STEP;
            if (q.fall) { q.vy += 260 * STEP; q.y += q.vy * STEP; return q.y < base; }
            q.y -= 13 * STEP;
            q.x += Math.sin(q.age * 3) * 0.25 + 0.12;
            return q.age < 3.4;
        });
        drops = drops.filter(d => {
            d.vy += 420 * STEP;
            d.x += d.vx * STEP;
            d.y += d.vy * STEP;
            return d.y < base + 4;
        });
    }

    // ---- the city: a repeating row of palazzi, drifting past ----
    const HOUSES = [
        [54, 62, 'flat'], [40, 78, 'roof'], [66, 54, 'flat'], [24, 104, 'tower'], [58, 66, 'roof'],
        [46, 84, 'flat'], [0, 0, 'gap'], [70, 58, 'roof'], [44, 72, 'flat'], [60, 70, 'dome'], [38, 56, 'roof'],
    ];
    const CITY = HOUSES.reduce((sum, b) => sum + (b[0] || 46), 0);
    function city(ctx, c) {
        for (let x0 = -(scroll * 0.6 % CITY) - CITY; x0 < W; x0 += CITY) {
            let x = x0;
            HOUSES.forEach(([w, tall, kind], i) => {
                if (kind === 'gap') { x += 46; return; }
                if (x < W && x + w > 0) house(ctx, c, x, w, tall, kind, i);
                x += w;
            });
        }
    }
    function house(ctx, c, x, w, tall, kind, seed) {
        const top = base - tall;
        ctx.fillStyle = seed % 2 ? c.surface3 : c.surface2;
        ctx.strokeStyle = c.borderStrong;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, base + 8);
        ctx.lineTo(x, top);
        if (kind === 'roof') { ctx.lineTo(x + w / 2, top - 9); }
        if (kind === 'tower') { ctx.lineTo(x + w / 2, top - 22); }
        if (kind === 'dome') { ctx.lineTo(x + 8, top); ctx.arc(x + w / 2, top, w / 2 - 8, Math.PI, 0); }
        ctx.lineTo(x + w, top);
        ctx.lineTo(x + w, base + 8);
        ctx.fill();
        ctx.stroke();
        const cols = Math.max(1, Math.floor((w - 8) / 15)), gap = w / cols;
        for (let r = 0; top + 12 + r * 19 < base - 14; r++) {
            if (kind === 'tower' && r > 0) break;
            for (let k = 0; k < cols; k++) {
                const lit = (seed * 7 + r * 5 + k * 3) % 6 === 0;
                ctx.fillStyle = lit ? c.accent : c.borderStrong;
                ctx.globalAlpha = lit ? 0.55 : 0.8;
                const wx = x + gap * (k + 0.5) - 3, wy = top + 12 + r * 19;
                ctx.beginPath();
                ctx.moveTo(wx, wy + 9);
                ctx.lineTo(wx, wy + 3);
                ctx.arc(wx + 3, wy + 3, 3, Math.PI, 0);
                ctx.lineTo(wx + 6, wy + 9);
                ctx.fill();
            }
        }
        ctx.globalAlpha = 1;
    }

    function stick(ctx, pts) {
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        ctx.stroke();
    }

    function gondola(ctx, c, t) {
        const x = gx();
        ctx.save();
        ctx.translate(x, base + (water(x - 30) + water(x + 30)) / 2);
        ctx.rotate(tilt);
        ctx.lineCap = ctx.lineJoin = 'round';

        // the fare: two of them, close together, enjoying it less when it rolls
        ctx.fillStyle = c.muted;
        ctx.strokeStyle = c.muted;
        ctx.lineWidth = 5;
        [[12, 0], [23, 1]].forEach(([px, i]) => {
            const lean = Math.sin(t * 1.3 + i) * 0.6 - tilt * 14;
            stick(ctx, [[px, -6], [px + lean, -14]]);
            ctx.beginPath();
            ctx.arc(px + lean * 1.4, -21, 4.2, 0, 7);
            ctx.fill();
        });

        // him: standing at the stern, facing forward
        const pull = Math.sin(stroke) * (1 - panic);
        const sway = -tilt * 0.75;                           // he stays upright as she rolls
        const foot = -52, deck = -11;
        const hip = [foot + 3 + pull * 2 + sway * 14, deck - 17];
        const neck = [hip[0] + 3 + pull * 5 + sway * 20, hip[1] - 17];
        const head = [neck[0] + 1.5, neck[1] - 7];
        ctx.strokeStyle = c.strong;
        ctx.lineWidth = 3;
        stick(ctx, [[foot - 4, deck], [hip[0] - 3, deck - 8], hip, [hip[0] + 5, deck - 9], [foot + 11, deck]]);
        stick(ctx, [hip, neck]);
        // his striped shirt
        ctx.lineWidth = 6.5;
        stick(ctx, [[hip[0] + 0.5, hip[1] - 4], [neck[0], neck[1] + 3]]);
        ctx.strokeStyle = c.accent;
        ctx.lineWidth = 1.6;
        for (let k = 0.25; k < 1; k += 0.27) {
            const sx = hip[0] + (neck[0] - hip[0]) * k, sy = hip[1] + (neck[1] - hip[1]) * k;
            stick(ctx, [[sx - 3, sy], [sx + 3.4, sy]]);
        }

        // the oar: in the water while he rows, waving about when he isn't
        const flap = Math.sin(t * 19) * panic;
        const grip = [neck[0] + 13 + pull * 5 - panic * 7, neck[1] + 7 - panic * 15 + flap * 5];
        const blade = [foot - 16 - pull * 15 - panic * 16, 15 - panic * 34 - flap * 9];
        ctx.strokeStyle = c.muted;
        ctx.lineWidth = 2.4;
        stick(ctx, [grip, blade]);
        ctx.lineWidth = 5;
        stick(ctx, [[blade[0] + (grip[0] - blade[0]) * 0.17, blade[1] + (grip[1] - blade[1]) * 0.17], blade]);

        ctx.strokeStyle = c.strong;
        ctx.lineWidth = 3;
        const shoulder = [neck[0], neck[1] + 3];
        stick(ctx, [shoulder, [(shoulder[0] + grip[0]) / 2, Math.max(shoulder[1], grip[1]) + 4 - panic * 5], grip]);
        const free = [neck[0] + 5 + pull * 4 - panic * 19, neck[1] + 12 - panic * 27 - flap * 6];
        stick(ctx, [shoulder, [(shoulder[0] + free[0]) / 2 + 3 - panic * 6, (shoulder[1] + free[1]) / 2 + 3], free]);

        // head, singing (or not), and his straw hat
        ctx.fillStyle = c.strong;
        ctx.beginPath();
        ctx.arc(head[0], head[1], 5.8, 0, 7);
        ctx.fill();
        ctx.fillStyle = c.bg;
        const open = panic > 0.4 ? 2 : (calmFor > 1 ? 0.7 + Math.abs(Math.sin(t * 5)) * 1.3 : 0.5);
        ctx.beginPath();
        ctx.ellipse(head[0] + 3, head[1] + 1.8, 1.4, open, 0, 0, 7);
        ctx.fill();
        ctx.save();
        ctx.translate(head[0], head[1] - 4 - hat);
        ctx.rotate(-0.06 + Math.min(1, hat / 20) * Math.sin(t * 9) * 0.5);
        ctx.fillStyle = c.strong;
        ctx.fillRect(-9.5, -1.6, 19, 2.4);
        ctx.fillRect(-5.5, -7, 11, 6);
        ctx.fillStyle = c.accent;
        ctx.fillRect(-5.5, -3.6, 11, 2.2);
        ctx.restore();

        // the hull, high at both ends, with the iron comb at the bow
        ctx.beginPath();
        ctx.moveTo(-86, -27);
        ctx.quadraticCurveTo(-66, -9, -34, -8);
        ctx.lineTo(44, -8);
        ctx.quadraticCurveTo(70, -10, 82, -30);
        ctx.quadraticCurveTo(84, 6, 40, 9);
        ctx.lineTo(-34, 9);
        ctx.quadraticCurveTo(-74, 6, -86, -27);
        ctx.closePath();
        ctx.fillStyle = c.bg;
        ctx.fill();
        ctx.strokeStyle = c.strong;
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.strokeStyle = c.accent;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-60, -5);
        ctx.quadraticCurveTo(0, 0, 62, -6);
        ctx.stroke();
        ctx.lineWidth = 2.6;
        stick(ctx, [[82, -14], [84, -33], [78, -39]]);
        ctx.lineWidth = 1.8;
        for (let k = 0; k < 4; k++) stick(ctx, [[83.5, -28 + k * 4.5], [89, -28 + k * 4.5]]);
        ctx.restore();
    }

    function speedboat(ctx, c, b, t) {
        const y = base - 9 + Math.sin(t * 22) * 1.5;
        ctx.save();
        ctx.translate(b.x, y);
        ctx.scale(b.dir, 1);
        ctx.lineCap = ctx.lineJoin = 'round';
        // the skier, far out on the line, and having a wonderful time
        const sx = -128, sy = 3 + Math.sin(t * 9) * 2.5;
        ctx.strokeStyle = c.muted;
        ctx.lineWidth = 1;
        stick(ctx, [[-32, -9], [sx + 13, sy - 17]]);
        ctx.strokeStyle = c.strong;
        ctx.lineWidth = 2.6;
        stick(ctx, [[sx + 5, sy], [sx + 6, sy - 9], [sx - 3, sy - 13], [sx - 6, sy - 26]]);
        stick(ctx, [[sx - 5, sy - 22], [sx + 13, sy - 17]]);
        stick(ctx, [[sx - 5, sy - 22], [sx - 15, sy - 31 + Math.sin(t * 16) * 4]]);
        ctx.fillStyle = c.strong;
        ctx.beginPath();
        ctx.arc(sx - 6, sy - 32, 4, 0, 7);
        ctx.fill();
        ctx.strokeStyle = c.accent;
        stick(ctx, [[sx - 8, sy + 2], [sx + 14, sy + 1], [sx + 18, sy - 2]]);
        // the boat, nose up
        ctx.rotate(-0.13);
        ctx.fillStyle = c.accent;
        ctx.beginPath();
        ctx.moveTo(-36, -9);
        ctx.lineTo(20, -9);
        ctx.quadraticCurveTo(42, -9, 50, -14);
        ctx.quadraticCurveTo(34, 7, 6, 8);
        ctx.lineTo(-34, 8);
        ctx.fill();
        ctx.strokeStyle = c.strong;
        ctx.lineWidth = 2;
        stick(ctx, [[8, -9], [1, -19]]);
        ctx.fillStyle = c.strong;
        ctx.beginPath();
        ctx.arc(-9, -19, 4, 0, 7);
        ctx.fill();
        ctx.lineWidth = 3.4;
        stick(ctx, [[-10, -9], [-9, -16]]);
        ctx.restore();
    }

    function surface(ctx, c, H, t) {
        const y = x => base + water(x) + Math.sin(x * 0.045 + t * 1.4) * 1.1;
        ctx.beginPath();
        ctx.moveTo(0, H);
        for (let x = 0; x <= W + DX; x += DX) ctx.lineTo(x, y(x));
        ctx.lineTo(W, H);
        ctx.closePath();
        ctx.globalAlpha = 0.86;
        ctx.fillStyle = c.accentDim;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = c.accent;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let x = 0; x <= W + DX; x += DX) ctx.lineTo(x, y(x));
        ctx.stroke();
        ctx.globalAlpha = 0.3;
        ctx.lineWidth = 1;
        for (let r = 1; r < 4; r++) {
            for (let x0 = -((scroll * (0.8 + r * 0.25) + r * 37) % 90); x0 < W; x0 += 90) {
                const yy = y(x0) + r * 11 + 2;
                ctx.beginPath();
                ctx.moveTo(x0, yy);
                ctx.lineTo(x0 + 22 + r * 7, yy);
                ctx.stroke();
            }
        }
        ctx.globalAlpha = 1;
    }

    const show = canvas({
        height: 200,
        still: 1,
        resize,
        draw(ctx, w, H, t, dt, c) {
            acc += dt;
            while (acc >= STEP) { step(t); acc -= STEP; }
            city(ctx, c);
            boats.forEach(b => speedboat(ctx, c, b, t));
            gondola(ctx, c, t);
            surface(ctx, c, H, t);
            ctx.fillStyle = c.strong;
            drops.forEach(d => ctx.fillRect(d.x, d.y, 2, 2));
            ctx.fillStyle = c.accent;
            ctx.font = '17px ' + c.mono;
            notes.forEach(q => {
                ctx.globalAlpha = q.fall ? 0.8 : clamp(Math.min(q.age * 4, 3.4 - q.age), 0, 1);
                ctx.fillText(q.glyph, q.x, q.y);
            });
            ctx.globalAlpha = 1;
        },
    });
    if (!window.Showpiece.reduced) show.canvas.addEventListener('click', send);
})();
