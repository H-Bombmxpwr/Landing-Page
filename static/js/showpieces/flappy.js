// Peyton Flappy, from peytonbaisden.com (H-Bombmxpwr/peyton, static/js/flappy.js),
// made wide: the same head, gravity, flap and stage curtains. It plays itself,
// not very well, until someone clicks or presses space; then it is theirs until
// they lose and wander off.
(function () {
    'use strict';
    const { root, canvas, reduced } = window.Showpiece;

    // world units; the canvas is scaled so the world is always H tall
    const H = 560, GROUND = 48, R = 27;
    const GRAVITY = 1500, FLAP = -440, MAX_FALL = 720, SPEED = 200;
    const GAP = 196, PIPE = 88, SPACING = 330;

    const head = new Image();
    head.src = root.dataset.head;

    let W = 900, bx = 200;
    let y, vy, pipes, score, best = 0, dist, slide = 0;
    let state = 'auto';           // auto | play | over
    let mine = false;             // is this the visitor's run?
    let overFor = 0, doomed = 0;

    function reset(byVisitor) {
        mine = byVisitor;
        state = byVisitor ? 'play' : 'auto';
        y = H * 0.42; vy = byVisitor ? FLAP : 0;
        pipes = []; score = 0; dist = SPACING - 60; overFor = 0;
        doomed = 3 + Math.floor(Math.random() * 6);    // the curtain the autopilot won't clear
        // a panel this wide would start with a long empty stage
        for (let x = bx + 420; x < W; x += SPACING) spawn(x);
        if (pipes.length) dist = W + 20 - pipes[pipes.length - 1].x;
    }
    function spawn(x) {
        const lo = GAP / 2 + 34, hi = H - GROUND - GAP / 2 - 34;
        const last = pipes.length ? pipes[pipes.length - 1].gap : H * 0.42;
        const gap = Math.max(lo, Math.min(hi, last + (Math.random() - 0.5) * 300));
        pipes.push({ x, gap, passed: false });
    }

    function autopilot() {
        const next = pipes.find(p => p.x + PIPE > bx - R);
        const wrong = score + 1 >= doomed;             // it has misjudged this one
        const target = next && next.x - bx < 260 ? next.gap + (wrong ? GAP * 0.62 : 38) : H * 0.5;
        if (y > target && vy > 0) vy = FLAP;
    }

    function hits() {
        if (y + R >= H - GROUND) return true;
        return pipes.some(p => {
            const nx = Math.max(p.x, Math.min(bx, p.x + PIPE)), dx = bx - nx;
            if (Math.abs(dx) >= R) return false;
            const reach = Math.sqrt(R * R - dx * dx);
            return y - reach < p.gap - GAP / 2 || y + reach > p.gap + GAP / 2;
        });
    }

    function step(dt) {
        if (state === 'over') {
            overFor += dt;
            if (y + R < H - GROUND) { vy = Math.min(MAX_FALL, vy + GRAVITY * dt); y = Math.min(H - GROUND - R, y + vy * dt); }
            if (overFor > (mine ? 5 : 1.6)) reset(false);
            return;
        }
        if (state === 'auto') autopilot();
        vy = Math.min(MAX_FALL, vy + GRAVITY * dt);
        y += vy * dt;
        if (y < R) { y = R; vy = Math.max(0, vy); }
        pipes.forEach(p => { p.x -= SPEED * dt; });
        pipes = pipes.filter(p => p.x > -PIPE - 10);
        slide = (slide + SPEED * dt) % 40;
        dist += SPEED * dt;
        if (dist >= SPACING) { dist = 0; spawn(W + 20); }
        pipes.forEach(p => {
            if (!p.passed && p.x + PIPE < bx) { p.passed = true; score++; if (mine) best = Math.max(best, score); }
        });
        if (hits()) { state = 'over'; overFor = 0; vy = Math.min(vy, -180); }
    }

    function curtain(ctx, c, x, top, bottom, hem) {
        const g = ctx.createLinearGradient(x, 0, x + PIPE, 0);
        g.addColorStop(0, '#3a0a10'); g.addColorStop(0.25, '#7a1822'); g.addColorStop(0.5, '#a52030');
        g.addColorStop(0.75, '#7a1822'); g.addColorStop(1, '#3a0a10');
        ctx.fillStyle = g;
        ctx.fillRect(x, top, PIPE, bottom - top);
        ctx.fillStyle = 'rgba(29, 5, 9, 0.35)';
        for (let i = 1; i < 5; i++) ctx.fillRect(x + PIPE / 5 * i - 1.5, top, 3, bottom - top);
        ctx.fillStyle = c.accent;
        ctx.fillRect(x, hem ? bottom - 4 : top, PIPE, 4);
        if (!hem) return;
        for (let i = 0; i < 6; i++) {
            const tx = x + PIPE / 6 * (i + 0.5);
            ctx.beginPath();
            ctx.arc(tx, bottom + 3, 4, 0, 7);
            ctx.fill();
            ctx.fillRect(tx - 1, bottom + 3, 2, 8);
        }
    }

    const show = canvas({
        height: w => (w < 560 ? 320 : 420),
        still: 0,
        resize(w, h) {
            W = w * H / h;
            bx = Math.min(200, W * 0.27);
            if (!pipes || state !== 'play') reset(false);
        },
        draw(ctx, w, h, t, dt, c) {
            if (dt) step(dt);
            ctx.scale(h / H, h / H);
            ctx.beginPath();
            ctx.rect(0, 0, W, H);
            ctx.clip();
            const g = ctx.createLinearGradient(0, 0, 0, H);
            g.addColorStop(0, '#1a0a0d'); g.addColorStop(0.55, '#2b0e15'); g.addColorStop(1, '#0c0405');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, W, H);
            const spot = ctx.createRadialGradient(bx, H * 0.35, 20, bx, H * 0.35, 380);
            spot.addColorStop(0, 'rgba(255, 220, 140, 0.2)');
            spot.addColorStop(1, 'rgba(255, 220, 140, 0)');
            ctx.fillStyle = spot;
            ctx.fillRect(0, 0, W, H);

            pipes.forEach(p => {
                curtain(ctx, c, p.x, 0, p.gap - GAP / 2, true);
                curtain(ctx, c, p.x, p.gap + GAP / 2, H - GROUND, false);
            });

            ctx.fillStyle = '#1a0f0b';
            ctx.fillRect(0, H - GROUND, W, GROUND);
            ctx.fillStyle = c.accent;
            ctx.fillRect(0, H - GROUND, W, 2);
            ctx.globalAlpha = 0.2;
            for (let x = -slide; x < W; x += 40) {
                ctx.fillRect(x, H - GROUND + 12, 18, 2);
                ctx.fillRect(x + 20, H - 14, 14, 2);
            }
            ctx.globalAlpha = 1;

            ctx.save();
            ctx.translate(bx, y);
            ctx.rotate(state === 'over' ? 1.3 : Math.max(-0.45, Math.min(1.1, vy / 600)));
            if (head.complete && head.naturalWidth) {
                const hh = R * 2.7, hw = hh * head.naturalWidth / head.naturalHeight;
                ctx.drawImage(head, -hw / 2, -hh / 2, hw, hh);
            } else {
                ctx.fillStyle = c.accent;
                ctx.beginPath();
                ctx.arc(0, 0, R, 0, 7);
                ctx.fill();
            }
            ctx.restore();

            ctx.textAlign = 'center';
            ctx.lineJoin = 'round';
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
            ctx.fillStyle = c.strong;
            const say = (s, size, ty) => {
                ctx.font = `700 ${size}px ${c.mono}`;
                ctx.lineWidth = size / 7;
                ctx.strokeText(s, W / 2, ty);
                ctx.fillText(s, W / 2, ty);
            };
            say(String(score), 50, 104);      // clear of the sign
            if (state === 'over' && mine) {
                say('GAME OVER', 44, H * 0.44);
                say(`best ${best} · click to go again`, 21, H * 0.44 + 38);
            } else if (!mine) {
                ctx.fillStyle = c.accent;
                say('autopilot · click to take over', 20, H - 17);
            }
        },
    });

    function press() {
        if (state === 'over' && mine && overFor < 0.4) return;    // the tap that lost it
        if (state === 'play') vy = FLAP;
        else { reset(true); if (reduced) show.start(); }
    }
    show.canvas.addEventListener('pointerdown', e => {
        if (e.button === 0) press();
    });
    show.canvas.addEventListener('keydown', e => {
        if (e.key !== ' ' && e.key !== 'ArrowUp' && e.key !== 'Enter') return;
        e.preventDefault();
        if (!e.repeat) press();
    });
    head.onload = show.redraw;

    // curtain up, the first time the stage is properly in view
    new IntersectionObserver((entries, self) => {
        if (!entries[entries.length - 1].isIntersecting) return;
        root.classList.add('is-open');
        self.disconnect();
    }, { threshold: 0.35 }).observe(root);
})();
