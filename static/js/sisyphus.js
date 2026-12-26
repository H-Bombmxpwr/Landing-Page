// Sisyphus, from the I Can Keep Going site (H-Bombmxpwr/icankeepgoing,
// static/js/base.js, where he lives on the home page ramp). Shown on that
// project's page here: projects.json sets "sisyphus": true and
// templates/projects/detail.html draws the SVG he animates.
// Colors come from style.css (.sisyphus-panel), so he follows the theme.
// One loop: he grinds the smiling boulder up the hill (slower and shakier the
// higher he gets), it stalls near the top, rolls back and flattens him, hits
// the wall at the bottom and bounces off it, he lies there, peels himself up,
// turns, and trudges down, slumped, slow. At the bottom he turns around, sets
// his shoulder, and starts again.
// Everything is in the SVG's units. The scene (templates/_sisyphus.html) is either
//   footer: viewBox 600x130, hill from (0,122) to (600,34), drawn in the SVG
//   hero:   the ramp along the bottom of the homepage hero (.hero-hill::after);
//           the viewBox is measured from the page so the ramp lines up exactly.
// Every pose value is blended smoothly between beats so nothing pops.
(function () {
    const svg = document.getElementById('sisyphus');
    if (!svg) return;
    const boulderEl = svg.querySelector('.sis-boulder');
    const headEl = svg.querySelector('.sis-head');
    const limbsEl = svg.querySelector('.sis-limbs');
    const wallEl = svg.querySelector('.sis-wall');
    const scene = svg.dataset.scene || 'footer';

    const R = 16;                          // boulder radius
    const THIGH = 8, SHIN = 8, TORSO = 17, UPPER = 8, FORE = 7, HEAD = 5.5;
    const GAP = 36;                        // his hip sits this far behind the boulder while pushing
    const REST = 34;                       // the boulder comes to rest this far out from the wall
    const STEPS = 11;                      // deliberate steps on the way up
    const LOOP = 28000;                    // ms

    // beats, as fractions of the loop
    const PUSH_END = 0.50, STRAIN_END = 0.56, FALL_START = 0.585, FALL_END = 0.605,
          ROLL_END = 0.68, POP_START = 0.69, POP_END = 0.705, RISE_END = 0.77,
          TURN1_END = 0.79, DOWN_END = 0.955, TURN2_END = 0.98;
    const SETTLE_END = 0.78;               // the boulder's bounces off the wall are done

    // ---- the slope he's on: set by configure() ----
    let SLOPE, ANGLE, BOTTOM, TOP, groundY, WALL_C, X_FALL, X_START, LIE_THIGH, LIE_LEAN;
    function configure() {
        if (scene === 'hero') {
            // match .hero-hill::after: a ramp var(--hill) tall, 15% of that high at
            // the left edge and full height at the right
            const hero = svg.closest('.hero-hill') || document.body;
            const hill = parseFloat(getComputedStyle(hero).getPropertyValue('--hill')) || 72;
            const box = svg.getBoundingClientRect();
            const scale = Math.max(0.85, Math.min(1.3, box.width / 1100));   // his size, in px per unit
            const W = box.width / scale, H = box.height / scale, h = hill / scale;
            svg.setAttribute('viewBox', `0 0 ${W.toFixed(1)} ${H.toFixed(1)}`);
            SLOPE = 0.85 * h / W;
            groundY = x => H - h * 0.15 - x * SLOPE;
            BOTTOM = Math.max(W * 0.3, REST + R + 60);
            TOP = Math.max(W * 0.64, BOTTOM + 140);
        } else {
            SLOPE = 88 / 600;
            groundY = x => 122 - x * SLOPE;
            BOTTOM = 80; TOP = 480;
        }
        ANGLE = Math.atan(SLOPE);
        WALL_C = BOTTOM - REST;                        // boulder centre when it touches the wall
        X_FALL = boulderX(FALL_START) - GAP;           // where he goes down
        X_START = BOTTOM - GAP;
        // lying on his back on the slope: legs pointing uphill, torso downhill
        LIE_THIGH = Math.PI / 2 + ANGLE; LIE_LEAN = -(Math.PI / 2 + ANGLE);
        // the wall the boulder bounces off, standing on the slope
        const wx = WALL_C - R - 9;
        wallEl.setAttribute('x', wx.toFixed(1));
        wallEl.setAttribute('y', (groundY(wx + 9) - 30).toFixed(1));
        wallEl.setAttribute('height', (30 + 9 * SLOPE + 2).toFixed(1));
    }

    const lerp = (a, b, t) => a + (b - a) * t;
    const clamp01 = t => Math.max(0, Math.min(1, t));
    const ease = t => { t = clamp01(t); return t * t * (3 - 2 * t); };
    const heavy = t => ease(ease(t));                // lingers at both ends: plant, drive, plant
    const span = (t, a, b) => clamp01((t - a) / (b - a));
    const f = n => n.toFixed(1);

    // ---- the climb, one deliberate step at a time ----
    // Each step: plant, then a slow heave that drives the boulder forward, then
    // plant again. The boulder only moves during the heave.
    function climb(t) {
        const steps = STEPS * (t / PUSH_END);
        const i = Math.min(Math.floor(steps), STEPS - 1);
        const u = Math.min(1, steps - i);
        return { i, u, k: (i + heavy(u)) / STEPS };
    }
    const upCurve = k => 1 - Math.pow(1 - k, 1.5);  // later steps gain less ground
    function boulderX(t) {
        if (t < PUSH_END) return lerp(BOTTOM, TOP, upCurve(climb(t).k));
        if (t < STRAIN_END) return TOP - 4 * ease(span(t, PUSH_END, STRAIN_END));
        if (t < ROLL_END) {
            // gathers speed all the way down until it slams into the wall
            const k = span(t, STRAIN_END, ROLL_END);
            return lerp(TOP - 4, WALL_C, Math.pow(k, 2.2));
        }
        if (t < SETTLE_END) return WALL_C + wallBounce(span(t, ROLL_END, SETTLE_END));
        return BOTTOM;
    }
    // distance out from the wall after the hit: a big rebound that the slope pulls
    // back into the wall, then a weaker one that runs out of steam where he'll find it
    const FIRST = 0.42;
    function wallBounce(u) {
        if (u < FIRST) { const w = u / FIRST; return REST * 1.8 * 4 * w * (1 - w); }
        const v = (u - FIRST) / (1 - FIRST);
        return REST * (1 - (1 - v) * (1 - v));
    }
    // how hard it's pressed into the wall right now (0..1), for a squash on impact
    function wallSquash(t) {
        if (t < ROLL_END - 0.006 || t > SETTLE_END) return 0;
        const gap = boulderX(t) - WALL_C;
        const strength = t < ROLL_END + (SETTLE_END - ROLL_END) * FIRST * 0.5 ? 1 : 0.45;
        return clamp01(1 - gap / 6) * strength;
    }
    const PUSH_PHASE_END = Math.PI * STEPS + Math.PI / 2;

    // ---- his pose at loop time t ----
    // phase: a stride is 2π; π/2, 3π/2... are feet planted wide, 0, π... legs passing.
    function pose(t, now) {
        const p = {
            x: X_START, facing: 1, lean: 0.62, head: 0.1,
            push: 1, flail: 0, swing: 0,
            phase: Math.PI / 2, amp: 0.5, base: -0.38, bendAmp: 0, knee: 0,
            splay: 0, tremble: 0, flat: 1,
        };
        if (t < PUSH_END) {
            const { i, u, k } = climb(t);
            const heave = Math.sin(Math.PI * u);          // 0 when planted, 1 mid-drive
            p.x = boulderX(t) - GAP;
            p.lean = 0.62 + 0.18 * k + 0.12 * heave;      // throws his weight in on every step
            p.head = 0.1 + 0.3 * k + 0.15 * heave;
            p.phase = Math.PI * (i + heavy(u)) + Math.PI / 2;
            p.amp = lerp(0.5, 0.42, k);
            p.bendAmp = 0.9;
            p.knee = 0.25 * heave;                        // sinks into the drive
            p.tremble = (0.15 + 0.6 * k * k) * (1 - heave);  // shakes while he gathers himself
        } else if (t < FALL_START) {
            // stalls, strains, then gets shoved back down the slope by it
            const k = span(t, PUSH_END, FALL_START);
            const k2 = ease(span(t, STRAIN_END, FALL_START));
            p.x = boulderX(t) - GAP;
            p.lean = lerp(0.8, 0.35, k2);
            p.head = lerp(0.4, 0.0, k2);
            p.phase = PUSH_PHASE_END;
            p.amp = lerp(0.42, 0.3, ease(k)); p.base = lerp(-0.38, -0.55, ease(k));
            p.knee = 0.25 * (1 - k2);
            p.tremble = t < STRAIN_END ? 1 : 0.6;
        } else if (t < POP_START) {
            // knocked back onto his butt, then flat on his back, arms flailing; the
            // boulder rolls over him and he stays pancaked until he pops back
            const k = ease(span(t, FALL_START, FALL_END));
            const settle = ease(span(t, FALL_END, FALL_END + 0.02));
            p.x = X_FALL;
            p.lean = lerp(0.35, LIE_LEAN, k); p.head = lerp(0, -0.2, k);
            p.base = lerp(-0.55, LIE_THIGH, k);
            p.knee = 1.3 * Math.sin(Math.PI * k);         // folds on the way down
            p.phase = PUSH_PHASE_END; p.amp = 0.3 * (1 - k) + 0.25 * settle;   // one leg flops up
            p.push = 1 - k; p.flail = k * (1 - settle); p.splay = settle;
        } else if (t < POP_END) {
            // pops back into shape with a wobble
            const k = span(t, POP_START, POP_END);
            p.x = X_FALL; p.lean = LIE_LEAN; p.head = -0.2;
            p.base = LIE_THIGH; p.phase = PUSH_PHASE_END; p.amp = 0.25;
            p.push = 0; p.splay = 1;
            p.flat = 1 - 0.7 * Math.exp(-5 * k) * Math.cos(10 * k);
        } else if (t < RISE_END) {
            // gets up in stages: dazed head shake, sits up, pulls his knees in, stands
            const k = span(t, POP_END, RISE_END);
            const sit = ease(span(k, 0.12, 0.38));
            const tuck = ease(span(k, 0.48, 0.64));
            const stand = ease(span(k, 0.72, 0.96));
            p.x = X_FALL; p.push = 0; p.phase = PUSH_PHASE_END;
            p.amp = 0.25 * (1 - sit);
            p.splay = 1 - sit;
            p.lean = lerp(lerp(lerp(LIE_LEAN, 0.25, sit), 0.6, tuck), 0.3, stand);
            p.base = lerp(lerp(LIE_THIGH, 2.2, tuck), 0.06, stand);
            p.knee = lerp(lerp(0.2 * sit, 2.5, tuck), 0, stand);
            p.head = lerp(lerp(-0.2, 0.3, sit), 0.85, stand)
                   + 0.4 * Math.sin(now * 0.03) * span(k, 0, 0.04) * (1 - span(k, 0.1, 0.16));  // dazed
        } else if (t < DOWN_END) {
            // turns to face downhill, then trudges: tiny steps, head hung, arms dead
            const kt = ease(span(t, RISE_END, TURN1_END));
            const k = span(t, TURN1_END, DOWN_END);
            p.facing = lerp(1, -1, kt);
            p.x = lerp(X_FALL, X_START, k);
            p.lean = 0.3; p.head = lerp(0.85, 0.9, kt);
            p.push = 0;
            const gait = ease(span(t, TURN1_END, TURN1_END + 0.02)) * (1 - ease(span(t, DOWN_END - 0.015, DOWN_END)));
            p.phase = (X_FALL - p.x) / 4.2;
            p.amp = 0.24 * gait; p.bendAmp = 0.4 * gait; p.swing = 0.14 * gait;
            p.base = 0.06;
        } else {
            // at the bottom: turns back around, plants his feet, sets his shoulder
            const kt = ease(span(t, DOWN_END, TURN2_END));
            const k = ease(span(t, DOWN_END, 1));
            p.facing = lerp(-1, 1, kt);
            p.lean = lerp(0.3, 0.62, k); p.head = lerp(0.9, 0.1, k);
            p.push = ease(span(t, TURN2_END - 0.01, 1));
            p.base = lerp(0.06, -0.38, k);
            p.phase = Math.PI / 2; p.amp = 0.5 * k;
            p.tremble = 0.15 * k;
        }
        return p;
    }

    function render(now) {
        const t = (now % LOOP) / LOOP;
        const p = pose(t, now);
        const d = p.facing;
        const shake = p.tremble * Math.sin(now * 0.07);        // effort shudder

        // ---- boulder (and the bump as it rolls over him) ----
        let bx = boulderX(t) + shake * 0.5;
        const bodyMid = X_FALL - 4;                           // middle of him, lying down
        const over = t > FALL_START && t < ROLL_END ? clamp01(1 - Math.abs(bx - bodyMid) / (21 + R)) : 0;
        // pancaked while it's on him, and he stays flat after it's gone until he pops back
        const passed = t > FALL_START && t < POP_START && bx < bodyMid;
        const squash = Math.min(1 - 0.7 * ease(over * 1.4), passed ? 0.3 : 1, p.flat);
        let by = groundY(bx) - R / Math.cos(ANGLE) - 4 * Math.sin(Math.PI * over) * (over > 0 ? 1 : 0);
        const roll = ((bx - BOTTOM) / R) * 180 / Math.PI;    // rolls exactly the distance it travels
        const sq = wallSquash(t);                              // flattens a little against the wall
        bx -= R * 0.18 * sq;                                   // squashed narrower: keep its left side on the wall
        boulderEl.setAttribute('transform',
            `translate(${f(bx)} ${f(by)}) scale(${(1 - 0.18 * sq).toFixed(3)} ${(1 + 0.12 * sq).toFixed(3)}) rotate(${f(roll)})`);

        // ---- legs ----
        const s = Math.sin(p.phase), c = Math.cos(p.phase);
        const legs = [
            { thigh: p.base + p.amp * s, bend: 0.15 + p.knee + p.bendAmp * Math.max(0, -c) * Math.abs(s) * 2 },
            { thigh: p.base - p.amp * s, bend: 0.15 + p.knee + p.bendAmp * Math.max(0, c) * Math.abs(s) * 2 },
        ];
        function leg(hip, L) {
            const knee = [hip[0] + d * THIGH * Math.sin(L.thigh), hip[1] + THIGH * Math.cos(L.thigh)];
            const a = L.thigh - L.bend;
            return [knee, [knee[0] + d * SHIN * Math.sin(a), knee[1] + SHIN * Math.cos(a)]];
        }
        // build the body around a hip at (0,0), then set it down so whatever is
        // lowest (feet standing, seat sitting, back lying) rests on the hill
        const [kA0, ftA0] = leg([0, 0], legs[0]);
        const [kB0, ftB0] = leg([0, 0], legs[1]);
        const lean = p.lean + shake * 0.03;
        const up = [d * Math.sin(lean), -Math.cos(lean)];
        const neck0 = [up[0] * TORSO, up[1] * TORSO];
        const shoulder0 = [up[0] * (TORSO - 3), up[1] * (TORSO - 3)];
        const hA = lean + p.head;
        const head0 = [neck0[0] + d * 6 * Math.sin(hA), neck0[1] - 6 * Math.cos(hA)];
        const depth = (q, pad) => q[1] + pad + q[0] * SLOPE;   // how far below the hip line, measured down the slope
        const lowest = Math.max(depth(ftA0, 0), depth(ftB0, 0), depth(kA0, 1.5), depth(kB0, 1.5),
                                depth([0, 0], 1.5), depth(neck0, 1.5), depth(head0, HEAD));
        const hip = [p.x, groundY(p.x) - lowest];
        const at = q => [hip[0] + q[0], hip[1] + q[1]];
        const kA = at(kA0), ftA = at(ftA0), kB = at(kB0), ftB = at(ftB0);
        const neck = at(neck0), shoulder = at(shoulder0), head = at(head0);

        // ---- arms: a blend of pushing, flailing and hanging ----
        const reach = UPPER + FORE;
        function hangHand(sw) {
            return [shoulder[0] + d * reach * 0.9 * Math.sin(sw), shoulder[1] + reach * 0.95 * Math.cos(sw)];
        }
        const pushHands = (() => {
            const to = [bx - shoulder[0], by - shoulder[1]];
            const len = Math.hypot(to[0], to[1]) || 1;
            const touch = [bx - to[0] / len * R, by - to[1] / len * R];
            return [[touch[0] + shake, touch[1] - 2], [touch[0] - 1 - shake, touch[1] + 3]];
        })();
        const wig = Math.sin(now * 0.03);
        const flailHands = [
            [shoulder[0] - d * 4 + wig * 3, shoulder[1] - reach * 0.85],
            [shoulder[0] + d * 6 - wig * 3, shoulder[1] - reach * 0.75],
        ];
        const hangs = [hangHand(p.swing * Math.sin(p.phase) + 0.05), hangHand(-p.swing * Math.sin(p.phase) + 0.05)];
        // lying: arms flung out past his head. Given straight as an angle in his facing
        // frame (his torso points at lean - 90° there), so it never wraps as he sits up.
        const splayPolar = [[lean - Math.PI / 2 + 0.55, reach - 1], [lean - Math.PI / 2 - 0.35, reach - 1]];
        // blend around the shoulder (angle + reach), not in a straight line: a straight
        // line from overhead to hanging passes through the shoulder and flips the elbow
        // Angles are measured in his own facing frame (0 = straight ahead, +90° = down,
        // -90° = up), where none of the poses sits near straight back, so a plain
        // blend never wraps around.
        const sx = d >= 0 ? 1 : -1;
        const polar = q => [Math.atan2(q[1] - shoulder[1], (q[0] - shoulder[0]) * sx), Math.hypot(q[0] - shoulder[0], q[1] - shoulder[1])];
        const hands = [0, 1].map(i => {
            let [ang, len] = polar(hangs[i]);
            const [pa, pl] = polar(pushHands[i]);
            ang = lerp(ang, pa, p.push); len = lerp(len, pl, p.push);
            const [fa, fl] = polar(flailHands[i]);
            ang = lerp(ang, fa, p.flail); len = lerp(len, fl, p.flail);
            const [sa, sl] = splayPolar[i];
            ang = lerp(ang, sa, p.splay); len = lerp(len, sl, p.splay);
            return [shoulder[0] + sx * len * Math.cos(ang), shoulder[1] + len * Math.sin(ang)];
        });
        function armTo(hand) {
            const dx = hand[0] - shoulder[0], dy = hand[1] - shoulder[1];
            const dist = Math.max(1, Math.min(Math.hypot(dx, dy), reach - 0.01));
            const a = Math.atan2(dy, dx);
            const e = Math.acos(Math.max(-1, Math.min(1, (UPPER * UPPER + dist * dist - FORE * FORE) / (2 * UPPER * dist))));
            const w = (d + 1) / 2;   // 1 facing right, 0 facing left
            const elbow = [
                shoulder[0] + UPPER * lerp(Math.cos(a - e), Math.cos(a + e), w),
                shoulder[1] + UPPER * lerp(Math.sin(a - e), Math.sin(a + e), w),
            ];
            return [elbow, [shoulder[0] + dist * Math.cos(a), shoulder[1] + dist * Math.sin(a)]];
        }
        const [eA, hdA] = armTo(hands[0]);
        const [eB, hdB] = armTo(hands[1]);

        // ---- flattened: press everything toward the hill ----
        let pts = { hip, neck, shoulder, head, kA, ftA, kB, ftB, eA, hdA, eB, hdB };
        if (squash < 1) {
            const n = [-Math.sin(ANGLE), -Math.cos(ANGLE)];   // "up", away from the hill
            for (const key in pts) {
                const q = pts[key];
                const h = Math.max(0, (q[1] - groundY(q[0])) * -Math.cos(ANGLE) - 1.5);
                pts[key] = [q[0] - n[0] * h * (1 - squash), q[1] - n[1] * h * (1 - squash)];
            }
        }

        const P = q => `${f(q[0])} ${f(q[1])}`;
        limbsEl.setAttribute('d',
            `M${P(pts.hip)} L${P(pts.neck)}` +
            ` M${P(pts.hip)} L${P(pts.kA)} L${P(pts.ftA)}` +
            ` M${P(pts.hip)} L${P(pts.kB)} L${P(pts.ftB)}` +
            ` M${P(pts.shoulder)} L${P(pts.eA)} L${P(pts.hdA)}` +
            ` M${P(pts.shoulder)} L${P(pts.eB)} L${P(pts.hdB)}`);
        headEl.setAttribute('cx', f(pts.head[0]));
        headEl.setAttribute('cy', f(pts.head[1]));
        headEl.setAttribute('r', f(HEAD * (0.55 + 0.45 * squash)));
    }

    configure();

    // reduced motion: one still frame, mid-push
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        render(LOOP * 0.3);
        if (scene === 'hero') window.addEventListener('resize', () => { configure(); render(LOOP * 0.3); });
        return;
    }

    // only animate while the footer is on screen
    let visible = false, raf = null, start = null, elapsed = LOOP * 0.02;
    function frame(now) {
        if (start === null) start = now - elapsed;
        elapsed = now - start;
        render(elapsed);
        raf = visible ? requestAnimationFrame(frame) : null;
    }
    render(elapsed);
    if (scene === 'hero') {
        // the ramp changes with the window: re-measure (once things settle)
        let pending = null;
        window.addEventListener('resize', () => {
            clearTimeout(pending);
            pending = setTimeout(() => { configure(); render(elapsed); }, 120);
        });
    }
    new IntersectionObserver(entries => {
        visible = entries[0].isIntersecting;
        if (visible && !raf) { start = null; raf = requestAnimationFrame(frame); }
    }).observe(svg);
})();
