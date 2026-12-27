// Chess for the Caissa and Clarice pages: the rules, a small engine and a
// board. Not a general chess library: it knows nothing about the 50-move rule.
//
//   Chess.start()               a position: { b: 64 squares from a8, t: 'w'|'b', c: castling, ep }
//   Chess.moves(p)              legal moves; Chess.play(p, m) returns the next position
//   Chess.san(p, m) / Chess.find(p, 'Nf3')
//   Chess.think(p, depth)       the best move it can find
//   Chess.board(el, pieces)     draws positions and slides the pieces between them
(function () {
    'use strict';

    const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
    const ROOK = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const BISHOP = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    const ALL = ROOK.concat(BISHOP);
    const RAYS = { R: ROOK, B: BISHOP, Q: ALL };
    const other = t => (t === 'w' ? 'b' : 'w');
    const name = s => 'abcdefgh'[s % 8] + (8 - (s >> 3));
    const index = n => 'abcdefgh'.indexOf(n[0]) + (8 - +n[1]) * 8;

    function start() {
        const back = [...'RNBQKBNR'];
        const b = [].concat(back.map(p => 'b' + p), Array(8).fill('bP'), Array(32).fill(''), Array(8).fill('wP'), back.map(p => 'w' + p));
        return { b, t: 'w', c: 'KQkq', ep: -1 };
    }

    function step(s, df, dr) {
        const f = (s % 8) + df, r = (s >> 3) + dr;
        return f < 0 || f > 7 || r < 0 || r > 7 ? -1 : r * 8 + f;
    }

    function attacked(b, s, by) {
        for (const [f, r] of KNIGHT) { const x = step(s, f, r); if (x >= 0 && b[x] === by + 'N') return true; }
        const pr = by === 'w' ? 1 : -1;
        for (const f of [-1, 1]) { const x = step(s, f, pr); if (x >= 0 && b[x] === by + 'P') return true; }
        for (let i = 0; i < 8; i++) {
            const [f, r] = ALL[i];
            let x = step(s, f, r), near = true;
            while (x >= 0) {
                const q = b[x];
                if (q) {
                    if (q[0] === by && (q[1] === 'Q' || q[1] === (i < 4 ? 'R' : 'B') || (near && q[1] === 'K'))) return true;
                    break;
                }
                near = false;
                x = step(x, f, r);
            }
        }
        return false;
    }
    const inCheck = (p, t) => attacked(p.b, p.b.indexOf(t + 'K'), other(t));

    function pseudo(p, capturesOnly) {
        const { b, t } = p, out = [];
        const add = (from, to, extra) => out.push(Object.assign({ from, to, piece: b[from], hit: b[to] }, extra));
        for (let s = 0; s < 64; s++) {
            const q = b[s];
            if (!q || q[0] !== t) continue;
            const k = q[1];
            if (k === 'P') {
                const d = t === 'w' ? -1 : 1, last = t === 'w' ? 0 : 7;
                const go = (to, extra) => {
                    if (to >> 3 === last) ['Q', 'R', 'B', 'N'].forEach(promo => add(s, to, { promo }));
                    else add(s, to, extra);
                };
                const one = step(s, 0, d);
                if (one >= 0 && !b[one] && (!capturesOnly || one >> 3 === last)) {
                    go(one);
                    const two = step(one, 0, d);
                    if (s >> 3 === (t === 'w' ? 6 : 1) && !b[two] && !capturesOnly) add(s, two, { ep: one });
                }
                for (const f of [-1, 1]) {
                    const x = step(s, f, d);
                    if (x < 0) continue;
                    if (b[x] && b[x][0] !== t) go(x);
                    else if (x === p.ep) add(s, x, { hit: other(t) + 'P', taken: x - d * 8 });
                }
            } else if (RAYS[k]) {
                for (const [f, r] of RAYS[k]) {
                    let x = step(s, f, r);
                    while (x >= 0) {
                        if (b[x]) { if (b[x][0] !== t) add(s, x); break; }
                        if (!capturesOnly) add(s, x);
                        x = step(x, f, r);
                    }
                }
            } else {
                for (const [f, r] of k === 'N' ? KNIGHT : ALL) {
                    const x = step(s, f, r);
                    if (x >= 0 && (b[x] ? b[x][0] !== t : !capturesOnly)) add(s, x);
                }
                if (k === 'K' && !capturesOnly) {
                    const home = t === 'w' ? 60 : 4, foe = other(t);
                    if (s === home && !attacked(b, s, foe)) {
                        if (p.c.includes(t === 'w' ? 'K' : 'k') && !b[s + 1] && !b[s + 2] && !attacked(b, s + 1, foe)) add(s, s + 2, { rook: [s + 3, s + 1] });
                        if (p.c.includes(t === 'w' ? 'Q' : 'q') && !b[s - 1] && !b[s - 2] && !b[s - 3] && !attacked(b, s - 1, foe)) add(s, s - 2, { rook: [s - 4, s - 1] });
                    }
                }
            }
        }
        return out;
    }

    const RIGHTS = { 60: 'KQ', 63: 'K', 56: 'Q', 4: 'kq', 7: 'k', 0: 'q' };
    function play(p, m) {
        const b = p.b.slice();
        b[m.to] = m.promo ? p.t + m.promo : b[m.from];
        b[m.from] = '';
        if (m.taken !== undefined) b[m.taken] = '';
        if (m.rook) { b[m.rook[1]] = b[m.rook[0]]; b[m.rook[0]] = ''; }
        let c = p.c;
        for (const s of [m.from, m.to]) if (RIGHTS[s]) for (const x of RIGHTS[s]) c = c.replace(x, '');
        return { b, t: other(p.t), c, ep: m.ep === undefined ? -1 : m.ep };
    }
    const moves = p => pseudo(p).filter(m => !inCheck(play(p, m), p.t));

    function san(p, m) {
        const next = play(p, m);
        let s;
        if (m.rook) s = m.to > m.from ? 'O-O' : 'O-O-O';
        else {
            const k = m.piece[1];
            s = k === 'P' ? (m.hit ? name(m.from)[0] : '') : k;
            if (k !== 'P') {
                const rivals = moves(p).filter(x => x.piece === m.piece && x.to === m.to && x.from !== m.from);
                if (rivals.length) {
                    if (rivals.every(x => x.from % 8 !== m.from % 8)) s += name(m.from)[0];
                    else if (rivals.every(x => x.from >> 3 !== m.from >> 3)) s += name(m.from)[1];
                    else s += name(m.from);
                }
            }
            s += (m.hit ? 'x' : '') + name(m.to) + (m.promo ? '=' + m.promo : '');
        }
        if (inCheck(next, next.t)) s += moves(next).length ? '+' : '#';
        return s;
    }
    const find = (p, text) => moves(p).find(m => san(p, m).replace(/[+#]/, '') === text.replace(/[+#]/, ''));

    // ---- the engine: material, a nudge toward good squares, and look-ahead ----
    const WORTH = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };
    function score(p) {
        let v = 0;
        for (let s = 0; s < 64; s++) {
            const q = p.b[s];
            if (!q) continue;
            const f = s % 8, r = q[0] === 'w' ? 7 - (s >> 3) : s >> 3;   // r: ranks advanced
            const mid = 3.5 - Math.max(Math.abs(f - 3.5), Math.abs(r - 3.5));
            let x = WORTH[q[1]];
            if (q[1] === 'P') x += r * 4 + (f > 1 && f < 6 ? mid * 7 : 0);
            else if (q[1] === 'N' || q[1] === 'B') x += mid * 9 - (r === 0 ? 14 : 0);
            else if (q[1] === 'R') x += r === 6 ? 18 : 0;
            else if (q[1] === 'Q') x += mid * 2;
            else x += r === 0 && (f > 5 || f < 3) ? 30 : -r * 12;
            v += q[0] === p.t ? x : -x;
        }
        return v;
    }
    const order = list => list.sort((a, b) => (b.hit ? WORTH[b.hit[1]] - WORTH[b.piece[1]] / 100 : 0) - (a.hit ? WORTH[a.hit[1]] - WORTH[a.piece[1]] / 100 : 0));
    function search(p, depth, a, b) {
        // out of depth: only captures from here, unless in check, which may be mate
        const quiet = depth <= 0 && !(depth > -2 && inCheck(p, p.t));
        if (quiet) {
            const v = score(p);
            if (v >= b || depth < -4) return v;
            if (v > a) a = v;
        }
        let any = false;
        for (const m of order(pseudo(p, quiet))) {
            if (m.hit && m.hit[1] === 'K') return 90000 + depth;
            const next = play(p, m);
            if (!quiet && inCheck(next, p.t)) continue;
            any = true;
            const v = -search(next, depth - 1, -b, -a);
            if (v >= b) return v;
            if (v > a) a = v;
        }
        if (!quiet && !any) return inCheck(p, p.t) ? -80000 - depth : 0;
        return a;
    }
    function think(p, depth) {
        let best = null, top = -Infinity;
        for (const m of order(moves(p))) {
            // a few centipawns of whim, so she doesn't play the same game twice
            const v = -search(play(p, m), depth - 1, -Infinity, -(top - 16)) + Math.random() * 15;
            if (v > top) { top = v; best = m; }
        }
        return best;
    }

    // ---- the board ----
    // opts.flip puts Black at the bottom; opts.onSquare(s) makes it playable.
    function board(el, pieces, opts = {}) {
        el.classList.add('sp-board');
        const squares = [], men = new Map();          // square -> <img>
        const layer = document.createElement('div');
        layer.className = 'sp-board-men';
        for (let i = 0; i < 64; i++) {
            const q = document.createElement(opts.onSquare ? 'button' : 'span');
            if (opts.onSquare) {
                q.type = 'button';
                q.addEventListener('click', () => opts.onSquare(opts.flip ? 63 - i : i));
            }
            q.className = (i + (i >> 3)) % 2 ? 'is-dark' : '';
            el.append(q);
            squares.push(q);
        }
        el.append(layer);
        const cell = s => squares[opts.flip ? 63 - s : s];
        const place = (img, s) => {
            const at = opts.flip ? 63 - s : s;
            img.style.transform = `translate(${(at % 8) * 100}%, ${(at >> 3) * 100}%)`;
        };
        function show(p, move, marks) {
            if (move && men.has(move.from)) {
                const img = men.get(move.from);
                const gone = men.get(move.taken === undefined ? move.to : move.taken);
                if (gone) { gone.remove(); men.delete(move.taken === undefined ? move.to : move.taken); }
                men.delete(move.from); men.set(move.to, img);
                layer.append(img);                    // slides over the others
                place(img, move.to);
                if (move.rook) {
                    const r = men.get(move.rook[0]);
                    men.delete(move.rook[0]); men.set(move.rook[1], r);
                    place(r, move.rook[1]);
                }
            }
            for (let s = 0; s < 64; s++) {
                const q = p.b[s];
                let img = men.get(s);
                if (img && img.dataset.man !== q) { if (q) { img.dataset.man = q; img.src = `${pieces}${q}.svg`; } else { img.remove(); men.delete(s); } }
                else if (!img && q) {
                    img = document.createElement('img');
                    img.alt = ''; img.draggable = false; img.dataset.man = q; img.src = `${pieces}${q}.svg`;
                    place(img, s); layer.append(img); men.set(s, img);
                }
                const c = cell(s);
                c.classList.toggle('is-last', !!move && (s === move.from || s === move.to));
                if (opts.onSquare) c.setAttribute('aria-label', name(s) + (q ? ' ' + (q[0] === 'w' ? 'white ' : 'black ') + { P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' }[q[1]] : ''));
            }
            mark(marks);
        }
        function mark(marks = {}) {
            for (let s = 0; s < 64; s++) {
                cell(s).classList.toggle('is-picked', marks.from === s);
                cell(s).classList.toggle('is-target', !!marks.to && marks.to.includes(s));
            }
        }
        return { show, mark, flip(on) { if (opts.flip === on) return; opts.flip = on; men.forEach(i => i.remove()); men.clear(); } };
    }

    window.Chess = { start, moves, play, san, find, inCheck, think, board, name, index };
})();
