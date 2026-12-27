// The picture on this page is a TI-84 screen, so this puts the calculator
// around it and runs five of the actual programs, ported line by line from the
// .8xp files. It picks programs by itself until a key is pressed.
(function () {
    'use strict';
    const { root, reduced, loop } = window.Showpiece;
    const screen = document.createElement('canvas');
    screen.className = 'sp-ti-screen';
    screen.width = 640; screen.height = 480;
    screen.setAttribute('role', 'img');
    screen.setAttribute('aria-label', root.dataset.label);
    const frame = document.querySelector('.detail-image-container');
    frame.append(screen);
    screen.addEventListener('click', e => e.stopPropagation());   // not a picture to zoom any more

    const ctx = screen.getContext('2d');
    ctx.scale(2, 2);                                              // 320 x 240, like the CE
    const TOP = 30, COLS = 26, CW = 12, RH = 20;
    const COLOR = { blue: '#0000ff', red: '#ff0000', black: '#000', green: '#009500', orange: '#ff8c1c', brown: '#b52000', navy: '#000084',
        ltblue: '#0094ff', yellow: '#ffff00', white: '#fff', gray: '#8c8a8c' };

    // ---- the calculator ----
    function bar() {
        ctx.fillStyle = '#4b4b4b'; ctx.fillRect(0, 0, 320, TOP);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText('NORMAL FLOAT AUTO REAL RADIAN MP', 6, 15);
        ctx.fillStyle = '#29c429'; ctx.fillRect(303, 8, 9, 15);
    }
    function clrHome() { ctx.fillStyle = '#fff'; ctx.fillRect(0, TOP, 320, 210); bar(); row = 0; }
    let row = 0;
    function output(r, c, text, inverse) {                        // 1-based, like Output(
        text = String(text);
        const x = 4 + (c - 1) * CW, y = TOP + 4 + (r - 1) * RH;
        ctx.fillStyle = inverse ? '#000' : '#fff'; ctx.fillRect(x, y, text.length * CW, RH);
        ctx.fillStyle = inverse ? '#fff' : '#000'; ctx.font = 'bold 17px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        [...text].forEach((ch, i) => ctx.fillText(ch, x + (i + 0.5) * CW, y + RH / 2 + 1));
    }
    function disp(text, right) {
        if (row === 10) { ctx.drawImage(screen, 0, (TOP + 4 + RH) * 2, 640, 9 * RH * 2, 0, TOP + 4, 320, 9 * RH); row = 9; ctx.fillStyle = '#fff'; ctx.fillRect(0, TOP + 4 + 9 * RH, 320, RH); }
        row++;
        output(row, right ? COLS + 1 - String(text).length : 1, text);
    }
    const num = v => String(+v.toFixed(8)).replace(/^(-?)0\./, '$1.');
    const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

    // graph screen; the window is set by ZSquare
    let win = { x0: -16.4, x1: 16.4, y0: -10, y1: 10 };
    const G = { x: 28, y: 49, w: 264, h: 160 };
    const X = x => G.x + (x - win.x0) / (win.x1 - win.x0) * G.w, Y = y => G.y + G.h - (y - win.y0) / (win.y1 - win.y0) * G.h;
    function clrDraw(w) {
        win = w || { x0: -16.4, x1: 16.4, y0: -10, y1: 10 };
        bar(); ctx.fillStyle = '#e8e4e8'; ctx.fillRect(0, TOP, 320, 210); ctx.fillStyle = '#fff'; ctx.fillRect(G.x, G.y, G.w, G.h);
    }
    function ink(color, f) { ctx.save(); ctx.beginPath(); ctx.rect(G.x, G.y, G.w, G.h); ctx.clip(); ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = 2; ctx.beginPath(); f(); ctx.restore(); }
    const line = (a, b, c, d, color) => ink(color, () => { ctx.moveTo(X(a), Y(b)); ctx.lineTo(X(c), Y(d)); ctx.stroke(); });
    const horizontal = (y, color) => line(win.x0, y, win.x1, y, color);
    const circle = (x, y, r, color) => ink(color, () => { ctx.arc(X(x), Y(y), Math.abs(X(r) - X(0)), 0, 7); ctx.stroke(); });
    const pt = (x, y, color) => ink(color, () => ctx.fillRect(X(x) - 1, Y(y) - 1, 2, 2));
    function text(r, s) { ctx.fillStyle = '#000'; ctx.font = 'bold 11.5px monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; const w = ctx.measureText(s).width; ctx.fillStyle = '#fff'; ctx.fillRect(G.x, G.y + r, w + 2, 12); ctx.fillStyle = '#000'; ctx.fillText(s, G.x + 1, G.y + r); }

    // Programs are generators: yield a number to wait that many seconds, or
    // KEY to wait for a key (which yield then returns).
    const KEY = 'key';
    function* menu(title, items, choice) {
        let at = 0;
        const draw = () => {
            clrHome();
            output(1, 1, title.padEnd(COLS), true);
            items.forEach((s, i) => { output(i + 2, 1, `${i + 1}:`, i === at); output(i + 2, 3, s); });
        };
        draw();
        for (;;) {
            // when nobody is at the keys, it presses them itself
            if (auto && choice !== undefined) {
                yield 1;
                while (at !== choice) { at += Math.sign(choice - at); draw(); yield 0.3; }
                yield 0.5;
                return at;
            }
            const k = yield KEY;
            if (k === 'up') at = (at + items.length - 1) % items.length;
            else if (k === 'down') at = (at + 1) % items.length;
            else if (k === 'enter') return at;
            draw();
        }
    }
    function* pause(s) { if (auto) yield s; else while ((yield KEY) !== 'enter'); }

    function* LIAM() {
        clrDraw();
        for (let i = -10; i < -8; i += 0.24) { horizontal(i, COLOR.brown); yield 0.02; }
        for (let i = -8; i < -6; i += 0.24) { horizontal(i, COLOR.green); yield 0.02; }
        for (let i = -6; i <= 10; i += 0.24) { horizontal(i, COLOR.ltblue); yield 0.02; }
        for (let r = 0.1; r <= 2; r += 0.19) { circle(12, 6, r, COLOR.yellow); yield 0.04; }
        const k = COLOR.black;
        for (const f of [() => line(0, -2, 0, 5, k), () => line(0, 1, -3, 4, k), () => line(0, -2, -3, -6, k), () => line(0, -2, 3, -6, k),
            () => circle(0, 7, 2, k), () => line(0, 1, 3, 2, k), () => line(3, 2, 3, 4, k), () => pt(-1, 7, k), () => pt(1, 7, k), () => line(-0.5, 6, 0.5, 6, k)]) { f(); yield 0.12; }
        for (let i = -2; i <= 2.01; i += 0.1) { const y = Math.sqrt(Math.max(0, 4 - i * i)); line(i, y + 7, i, y + 7.5, COLOR.brown); yield 0.02; }
        yield 0.6;
        line(-0.5, 6, -0.75, 6.25, k); line(0.5, 6, 0.75, 6.25, k);      // the smile
        const arm = (a, was) => { line(3, 2, 3 + 2 * Math.cos(was), 2 + 2 * Math.sin(was), COLOR.ltblue); line(3, 2, 3 + 2 * Math.cos(a), 2 + 2 * Math.sin(a), k); };
        for (let n = 0; n < 3; n++) {
            const far = Math.acos(1 / 3) - 0.35;
            for (let a = Math.PI / 2; a >= far; a -= 0.05) { arm(a, a + 0.05); yield 0.045; }
            for (let a = far; a <= Math.PI / 2; a += 0.05) { arm(a, a - 0.05); yield 0.045; }
        }
        yield* pause(2);
    }

    function* SIERTRI() {
        clrDraw({ x0: 0, x1: 2, y0: 0, y1: 1 });
        let a = Math.random(), b = Math.random();
        for (let n = 0; n < 9000; n++) {
            const c = randInt(0, 2);
            a = (a + c) / 2; b = (b + [0, 1, 0][c]) / 2;
            pt(a, b, COLOR.blue);
            if (n % 14 === 0) yield 0.016;
        }
        yield* pause(1.5);
    }

    function* CLOCK() {
        const pick = yield* menu('Clock v2', ['Find Angle', 'Exit'], 0);
        if (pick === 1) return;
        clrHome();
        const now = new Date();                                          // the visitor's own time
        let A = now.getHours() % 24, B = now.getMinutes(), S = now.getSeconds();
        for (const [label, v] of [['Hour: ', A], ['Minute: ', B], ['Second: ', S]]) { disp(label); yield 0.45; output(row, label.length + 1, v); yield 0.35; }
        A = 30 * A + 0.5 * B + S / 120; B = 6 * B + 0.1 * S; S = 6 * S;
        const angle = (p, q) => { let d = Math.abs(p - q) % 360; if (d > 180) d = 360 - d; return num(d); };
        clrHome();
        for (const [label, v] of [['Hour-Minute', angle(A, B)], ['Minute-Second', angle(B, S)], ['Hour-Second', angle(A, S)]]) { disp(label); yield 0.3; disp(v, true); yield 0.3; }
        yield* pause(3);
    }

    function* PIZZA() {
        let size = 0, topped = null, step = 0;
        for (;;) {
            const pick = yield* menu('Pizza!!!', ['Make your pizza', 'Toppings', 'Draw your Pizza', 'About', 'Exit :('], [0, 1, 2, 4][Math.min(3, step++)]);
            clrHome();
            if (pick === 4) return;
            if (pick === 3) {
                ['V.3.4.248.CE', 'Made by Hunter 2K19', 'Inspired by PJLauben', 'Makes happys'].forEach((s, i) => output(i + 1, 1, s));
                yield* pause(2.5);
            } else if (pick === 0) {
                size = randInt(1, 100); topped = null;
                for (let i = 0; i < 4; i++) { output(1, i + 1, 'Pizz'[i]); yield 0.4; }
                let s = 'Pizz';
                const wrap = () => { for (let i = 0; i < s.length; i += COLS) output(1 + i / COLS, 1, s.slice(i, i + COLS)); };
                for (let i = 0; i < size; i++) { s += 'a'; wrap(); yield 0.02; }
                s += '!!'; wrap();
                output(10, 1, ' =-= Pizza Made! =-=');
                yield* pause(1.4);
            } else if (!size || (pick === 2 && !topped)) {
                disp(size ? "You don't have" : "You haven't made"); disp(size ? 'any toppings!' : 'a pizza yet!');
                yield* pause(2);
            } else if (pick === 1) {
                topped = { Pepperoni: 0, Sausage: 0, Onions: 0, Peppers: 0, Bacon: 0, Pineapple: 0, Sardines: 0 };
                disp(`Number of Happys ${size}`); yield 0.8;
                let cheese = 0;
                for (let i = 0; i < size; i++) {
                    const b = randInt(1, 100);
                    const t = b % 10 === 0 ? 'Pepperoni' : b > 20 && b <= 29 ? 'Sausage' : b > 30 && b <= 35 ? 'Onions' : b > 40 && b <= 47 ? 'Peppers' :
                        b === 73 ? 'Sardines' : b >= 56 && b <= 58 ? 'Pineapple' : b > 80 && b <= 86 ? 'Bacon' : null;
                    if (t) { topped[t]++; disp(t); } else { cheese++; disp('Cheese'); }
                    yield Math.min(0.12, 2.4 / size);
                }
                clrHome();
                output(1, 1, `Cheese=${cheese}`);
                Object.entries(topped).forEach(([k, v], i) => output(i + 2, 1, `${k}=${v}`));
                output(9, 1, `Number of Toppings=${size}`);
                yield* pause(2.4);
            } else yield* drawPizza(topped);
        }
    }
    function* drawPizza(topped) {
        clrDraw();
        for (let r = 0; r <= 10; r += 0.2) { circle(0, 0, r, COLOR.yellow); yield 0.02; }
        const o = COLOR.orange, d = 5 * Math.SQRT2;
        circle(0, 0, 10, o); line(0, -10, 0, 10, o); line(10, 0, -10, 0, o); line(d, d, -d, -d, o); line(-d, d, d, -d, o);
        const spot = r2 => { let a, b; do { a = randInt(-10, 10); b = randInt(-10, 10); } while (a * a + b * b >= r2); return [a, b]; };
        const put = {
            Pepperoni: [100, (a, b) => ink(COLOR.red, () => { ctx.arc(X(a), Y(b), 3, 0, 7); ctx.fill(); })],
            Sausage: [64, (a, b) => line(a, b, a, b + 2, COLOR.brown)],
            Onions: [81, (a, b) => circle(a, b, 1, COLOR.white)],
            Peppers: [64, (a, b) => { line(a, b, a + 2, b, COLOR.red); pt(a + 2, b, COLOR.green); }],
            Bacon: [64, (a, b) => { line(a, b, a, b + 2, COLOR.brown); line(a + 0.2, b, a + 0.2, b + 2, COLOR.white); line(a + 0.4, b, a + 0.4, b + 2, COLOR.brown); }],
            Pineapple: [81, (a, b) => { for (let k = 0; k <= 0.5; k += 0.1) circle(a, b, k, o); [-0.3, 0, 0.3].forEach(x => line(a, b + 0.5, a + x, b + 0.75, COLOR.green)); }],
            Sardines: [81, (a, b) => { for (let k = 0; k <= 0.5; k += 0.1) circle(a, b, k, COLOR.gray); line(a - 1, b - 0.75, a - 1, b + 0.75, COLOR.gray); line(a - 1, b - 0.75, a - 0.5, b, COLOR.gray); line(a - 1, b + 0.75, a - 0.5, b, COLOR.gray); }],
        };
        for (const k of Object.keys(put)) for (let i = 0; i < topped[k]; i++) { put[k][1](...spot(put[k][0])); yield 0.06; }
        yield* pause(2);
        if ((yield* menu('Do you want to cook?', ['Yes', 'No'], 1)) === 1) return;
        clrDraw();
        text(0, 'Turning on woodfire oven');
        for (let i = win.x0; i <= win.x1; i += 0.2) { line(i, win.y0, i, randInt(-12, 0), o); yield 0.015; }
        text(24, 'Pizza cooked'); text(36, 'but the fire'); text(48, "won't go out!!!");
        yield* pause(2.5);
    }

    // Prompt A,B,C. There are no number keys here, so the arrows set the value.
    function* prompt(name, value) {
        disp(`${name}=?`);
        const at = row;
        const draw = () => output(at, 4, String(value).padEnd(4));
        if (auto) { yield 0.5; draw(); yield 0.4; return value; }
        value = 1; draw();
        output(10, 1, '▲▼ to change, then enter');
        for (;;) {
            const k = yield KEY;
            if (k === 'enter') return value;
            value = Math.max(-20, Math.min(20, value + (k === 'up' ? 1 : k === 'down' ? -1 : 0)));
            draw();
        }
    }
    const QUADS = [[1, -1, -6], [2, -3, -5], [-1, 2, 3], [1, 2, 5], [2, 4, -6]];
    let quads = 0;
    function* AHQUAD() {
        const Q = 12, say = (n, ...parts) => text(n * Q, parts.map(v => (typeof v === 'number' ? num(v) : v)).join(''));
        const page = () => { bar(); ctx.fillStyle = '#e8e4e8'; ctx.fillRect(0, TOP, 320, 210); ctx.fillStyle = '#fff'; ctx.fillRect(G.x, G.y, G.w, G.h); };
        const { abs, sqrt } = Math;
        const gcd = (a, b) => { a = abs(a); b = abs(b); while (b) [a, b] = [b, a % b]; return a; };
        for (;;) {                                                        // Lbl MA
            clrHome();
            disp('Enter Coefficients'); disp('Ax²+Bx+C=0');
            const pick = QUADS[quads++ % QUADS.length];
            const A = yield* prompt('A', pick[0]), B = yield* prompt('B', pick[1]), C = yield* prompt('C', pick[2]);
            if (A === 0) { disp('Not quadratic'); yield* pause(2); continue; }
            const H = -B / (2 * A), K = A * H * H + B * H + C;             // vertex
            const R = C - B * B / (4 * A) + 1 / (4 * A), T = C - B * B / (4 * A) - 1 / (4 * A);   // focus, directrix
            const J = B * B - 4 * A * C, E = (-B + sqrt(J)) / (2 * A), F = (-B - sqrt(J)) / (2 * A);
            let again = false, turn = 0;
            while (!again) {                                               // Lbl M
                const what = yield* menu('Quadratic Solver', ['Basic Calcs.', 'Simplify', 'Graph', 'Other', 'Exit'], [0, 1, 2, 4][Math.min(3, turn++)]);
                if (what === 4) return;
                page();
                if (what === 0) {
                    if (J < 0) {
                        say(0, 'Zeros=');
                        say(1, H, '+', sqrt(-J) / (2 * A), 'i'); say(2, H, '-', sqrt(-J) / (2 * A), 'i');
                        say(4, '=', -B, '+√(', J, ')/', 2 * A); say(5, 'and'); say(6, '=', -B, '-√(', J, ')/', 2 * A);
                        say(7, 'respectively');
                    } else if (E === F) {
                        say(0, 'Zero=', E); say(2, 'or'); say(3, -B, '+√(0)/', 2 * A);
                    } else {
                        say(0, 'Zeros='); say(1, E, ' and ', F);
                        say(3, E, '=', -B, '+√(', J, ')/', 2 * A); say(4, 'and'); say(5, F, '=', -B, '-√(', J, ')/', 2 * A);
                    }
                    yield* pause(2.6); page();
                    say(0, 'Vertex='); say(1, '(', H, ',', K, ')'); say(2, 'Discriminant='); say(3, J);
                    yield* pause(2); page();
                    say(0, 'Domain=All Real Numbers'); say(1, A > 0 ? 'Range=  Y≥' : 'Range=  Y≤', K);
                    say(3, 'Directrix= ', T); say(4, 'Focus Point='); say(5, '(', H, ',', R, ')');
                    yield* pause(2.4);
                } else if (what === 1) {
                    const sign = v => (v < 0 ? '-' : '+'), minus = v => (v < 0 ? '+' : '-');
                    say(0, '-Standard  Form-'); say(1, A, 'x²', sign(B), abs(B), 'x', sign(C), abs(C));
                    yield 0.5;
                    say(3, '-Vertex  Form-'); say(4, A, '(x', minus(H), abs(H), ')²', sign(K), abs(K));
                    yield 0.5;
                    say(6, '-Intercept  Form/Factor-');
                    if (J < 0 || sqrt(J) !== Math.floor(sqrt(J))) {
                        const D = gcd(gcd(A, B), C);
                        say(7, D, '(', A / D, 'x²', sign(B), abs(B / D), 'x', sign(C), abs(C / D), ')');
                    } else {
                        const L = gcd(A, A * E), M = gcd(A, A * F), V = abs(L * M / A);
                        const one = ['(', abs(A / L), 'x', minus(A * E), abs(A * E / L), ')'], two = ['(', abs(A / M), 'x', minus(A * F), abs(A * F / M), ')'];
                        say(7, A < 0 ? '-' : '', V, ...one, ...two);
                    }
                    yield* pause(3);
                } else if (what === 2) {
                    clrDraw({ x0: -10, x1: 10, y0: -10, y1: 10 });
                    line(-10, 0, 10, 0, COLOR.gray); line(0, -10, 0, 10, COLOR.gray);
                    for (let i = -10; i <= 10; i++) { line(i, -0.2, i, 0.2, COLOR.gray); line(-0.12, i, 0.12, i, COLOR.gray); }
                    const f = x => A * x * x + B * x + C, dx = 20 / G.w;
                    for (let x = -10; x < 10; x += dx) { line(x, f(x), x + dx, f(x + dx), COLOR.blue); if (Math.round((x + 10) / dx) % 3 === 0) yield 0.016; }
                    for (let x = -10; x < 10; x += 0.4) { line(x, T, x + 0.4, T, COLOR.red); yield 0.016; }      // directrix
                    ink(COLOR.black, () => ctx.fillRect(X(H) - 2, Y(R) - 2, 4, 4));                              // focus
                    say(0, '-Standard-');
                    yield* pause(3);
                } else {
                    const o = yield* menu('More', ['Another Quad', 'Variables Stored', 'About', 'Back', 'Exit'], 3);
                    if (o === 4) return;
                    if (o === 0) again = true;
                    if (o === 1) {
                        page();
                        ['-Variables Stored-', 'Zeros=(E,F)', 'Discriminant=J', 'Vertex=(H,K)', 'Focus Point=(S,R)', 'Directrix=T', 'Original Quadratic=A,B,C'].forEach((v, i) => say(i, v));
                        yield* pause(3);
                    }
                    if (o === 2) {
                        page();
                        ['V.3.1.225.C', 'Solves Quadratics', 'H-Bombmxpwr', 'Made in 2K18-2K19'].forEach((v, i) => say(i, v));
                        yield* pause(3);
                    }
                }
            }
        }
    }

    const PROGRAMS = { AHQUAD, CLOCK, LIAM, PIZZA, SIERTRI };
    const NAMES = Object.keys(PROGRAMS);
    let auto = true;
    function* calculator() {
        for (let turn = 0; ; turn++) {
            const n = yield* menu('EXEC EDIT NEW', NAMES, [2, 0, 3, 4, 1][turn % 5]);
            clrHome();
            output(1, 1, 'prgm' + NAMES[n]);
            yield 0.7;
            yield* PROGRAMS[NAMES[n]]();
            clrHome(); output(1, COLS - 3, 'Done');
            yield 0.7;
        }
    }

    // ---- running it ----
    let job = calculator(), wait = 0, stuck = false;
    function advance(key) {
        const r = job.next(key);
        stuck = r.value === KEY;
        wait += stuck ? 0 : r.value;
    }
    root.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        const k = b.dataset.key;
        if (auto || k === 'prgm') {                                      // back to the program list, in your hands
            auto = false; job = calculator(); wait = 0; advance();
            if (k === 'prgm' || k === 'enter') return;
        }
        if (stuck) { wait = 0; advance(k); }
    });
    if (reduced) {
        auto = false;                                                    // the still is LIAM, finished
        const g = LIAM();
        while (g.next().value !== KEY);
    }
    let live = !reduced;
    root.addEventListener('click', () => { live = true; });
    loop(frame, (t, dt) => {
        if (!live || stuck) return;
        wait -= dt;
        for (let i = 0; wait <= 0 && !stuck && i < 60; i++) advance();
    });
})();
