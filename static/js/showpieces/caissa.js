// Morphy's Opera Game stepped through as an analysis: the evaluation, the
// engine's three best lines and arrows for them at every move. Click any move,
// or the graph, to go there.
(function () {
    'use strict';
    const { root, reduced, loop } = window.Showpiece;
    const Chess = window.Chess;
    const SAN = ('e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 ' +
        'O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#').split(' ');
    // Stockfish 19 at depth 20, worked out beforehand: its three best lines in
    // the position before the first move and after each one. Scores are in
    // pawns for White; #2 is mate in two.
    const LINES = [
        ['+0.32 e4 c5 Nf3 d6 d4 Nf6 Nc3', '+0.30 d4 d5 c4 dxc4 Nf3 Nf6 e3', '+0.28 Nf3 c5 e4 d6 d4 Nf6 Nc3'],
        ['+0.21 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6', '+0.30 c5 Nf3 d6 d4 Nf6 Nc3 cxd4', '+0.33 c6 d4 d5 e5 Bf5 h4 h5'],
        ['+0.18 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 Re1', '+0.06 Nc3 Nf6 Nf3 Nc6 d4 Bb4 Nxe5', '-0.02 Bc4 Nf6 d3 c6 Nf3 d5 Bb3'],
        ['+0.19 Nc6 Bb5 Nf6 O-O Nxe4 Re1 Nd6', '+0.37 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5', '+0.54 d6 d4 exd4 Nxd4 Nf6 Nc3 Nc6'],
        ['+0.59 d4 exd4 Nxd4 Be7 Nc3 Nc6 Bf4', '+0.23 Bc4 Be7 d4 exd4 Nxd4 Nf6 Nc3', '+0.21 Nc3 c5 Bc4 Be7 d3 Nf6 Bg5'],
        ['+0.59 exd4 Nxd4 Nf6 Nc3 Be7 Bf4 Nc6', '+0.65 Nd7 c4 g6 Nc3 Ngf6 Be2 Bg7', '+0.71 Nf6 dxe5 Nxe4 Qd5 Nc5 Bg5 Qd7'],
        ['+1.02 dxe5 Nc6 exd6 Bxd6 Nc3 Qd7 Be3', '+0.97 Nc3 Nd7 Be3 Be7 Qd2 Bh5 O-O-O', '+0.97 Be3 Nd7 Nc3 Be7 Qd2 Bh5 O-O-O'],
        ['+1.25 Nc6 exd6 Qxd6 Qxd6 Bxd6 Be3 f5', '+1.26 Nd7 exd6 Bxd6 Be2 Bxf3 Bxf3 Ngf6', '+1.57 a6 exd6 Bxd6 h3 Bxf3 Qxf3 Nc6'],
        ['+1.94 Qxf3 Nd7 exd6 Bxd6 g3 Ngf6 Bf4', '+1.05 gxf3 dxe5 Qxd8+ Kxd8 Be3 Nf6 Nd2', '-4.65 Bb5+ c6 Qxf3 cxb5 Qg3 Nc6 Bg5'],
        ['+2.09 dxe5 Qb3 Nd7 Be3 Bc5 Bxc5 Nxc5', '+2.48 Nd7 exd6 Bxd6 Nc3 Qe7 Bf4 Ne5', '+2.55 Nc6 Qb3 Qc8 Be3 dxe5 Nc3 Nf6'],
        ['+2.12 Qb3 b6 Bc4 Qd7 Nc3 a6 Nd5', '+1.68 Bc4 Qf6 Qb3 Nd7 Qxb7 Rb8 Qd5', '+1.09 Bb5+ Nd7 Qb3 Bc5 Bxd7+ Qxd7 Qxb7'],
        ['+1.94 Qf6 Qb3 Nd7 Qxb7 Rb8 Qd5 Qg6', '+2.12 Qd7 Qb3 c6 Be3 Nf6 Nc3 b5', '+2.38 Qe7 Bg5 Nf6 Nc3 c6 O-O-O Nbd7'],
        ['+3.29 Qb3 Qe7 Qxb7 Qb4+ Qxb4 Bxb4+ Bd2', '+1.14 Nc3 Nc6 O-O Bd6 Qg3 O-O Bh6', '+1.14 Nd2 Qd7 a4 Nc6 c3 a6 Be2'],
        ['+3.01 Qe7 Qxb7 Qb4+ Qxb4 Bxb4+ Bd2 a5', '+3.30 Bc5 Bxf7+ Ke7 Bc4 Rf8 O-O Nc6', '+4.57 Bd6 Bxf7+ Ke7 Qxb7 Nbd7 Bb3 Nc5'],
        ['+2.96 Qxb7 Qb4+ Qxb4 Bxb4+ Bd2 a5 Nc3', '+2.77 Nc3 c6 Bg5 Kd8 Bxf7 Nbd7 a4', '+1.55 O-O c6 Nc3 Qc7 a4 Na6 Bxa6'],
        ['+3.20 c6 Bg5 Kd8 O-O-O+ Kc7 Bxf7 Nbd7', '+3.73 Qb4 Bxf7+ Kd8 Qe6 Qe7 Qc4 c6', '+4.40 Nbd7 Qxb7 Qd8 Be3 Rb8 Qc6 Bb4'],
        ['+3.32 Bg5 Na6 Bxf6 gxf6 Bxa6 bxa6 O-O', '+3.14 Be3 Kd8 Bxf7 Kc7 O-O-O Nbd7 a4', '+1.80 a4 g6 Bg5 Bg7 h4 Qc7 Bxf6'],
        ['+3.28 Kd8 O-O-O+ Kc7 Bxf7 Nbd7 a4 a5', '+3.42 Na6 Bxf6 gxf6 Bxa6 bxa6 O-O Qb4', '+3.84 Qb4 Bxf7+ Kd8 Qe6 Qe7 O-O-O+ Kc7'],
        ['+5.61 Nxb5 Qb4+ Qxb4 Bxb4+ c3 cxb5 Bxb5+', '+1.51 Bxf6 Qxf6 Nxb5 cxb5 Bxb5+ Nc6 Qd5', '+0.64 Bxb5 cxb5 Nd5 Qb7 Bxf6 gxf6 Nxf6+'],
        ['+5.94 Qb4+ Qxb4 Bxb4+ c3 cxb5 Bxb5+ Ke7', '+7.47 Na6 O-O-O Nc5 Nd6+ Qxd6 Bxf7+ Kd7', '+8.13 a6 Nd6+ Qxd6 Bxf7+ Kd8 Rd1 Nd7'],
        ['+8.09 Bxb5+ Nbd7 O-O-O Rb8 Rxd7 Qxd7 Bxd7+', '+0.46 Qxb5+ Qd7 Qxe5+ Be7 Rd1 Nc6 Qf4', '-1.95 Bxf6 Qb4+ Qxb4 Bxb4+ c3 bxc4 Bxg7'],
        ['+8.78 Nbd7 O-O-O Qc5 Bxf6 gxf6 Bxd7+ Ke7', '+9.12 Kd8 O-O-O+ Kc7 Rd3 Qb4 Qxf7+ Qe7', '+9.39 Qd7 Bxd7+ Nbxd7 Qa4 Bc5 Bxf6 gxf6'],
        ['+8.70 O-O-O Rb8 Rxd7 Qxd7 Bxd7+ Nxd7 Qa4', '+5.47 Bxf6 Qb4+ Qxb4 Bxb4+ c3 Bxc3+ bxc3', '+4.20 Rd1 Rb8 O-O Qb4 Qxb4 Bxb4 Ba4'],
        ['+8.88 Rb8 Rxd7 Qxd7 Bxd7+ Nxd7 Qa4 Bc5', '+9.00 Rd8 Rxd7 Nxd7 Bxe7 Bxe7 Qa4 O-O', '+9.22 Qc5 Bxf6 gxf6 Bxd7+ Ke7 Bg4 Bh6+'],
        ['+8.97 Rxd7 Nxd7 Bxe7 Bxe7 Qa4 O-O Bxd7', '+6.68 Rd5 h6 Bxf6 Qxf6 Rhd1 Be7 Bxd7+', '+5.95 Rd3 Qb4 Qxb4 Bxb4 Rhd1 Bc5 Bxf6'],
        ['+8.94 Nxd7 Bxe7 Bxe7 Qa4 O-O Bxd7 Bc5', '+8.94 Rxd7 Rd1 Qb4 Bxf6 Bc5 Bxd7+ Kf8', '+10.15 Qxd7 Bxd7+ Kxd7 Qb7+ Ke6 f4 Rd4'],
        ['+8.99 Rd1 Qb4 Bxf6 Bc5 Bxd7+ Kf8 Qd5', '+6.22 Bxf6 Qxf6 Bxd7+ Kxd7 Qb7+ Ke6 Qd5+', '+4.81 Qc3 Qd6 f4 Be7 fxe5 Qb8 Bc6'],
        ['+8.98 Qb4 Bxf6 Bc5 Bxd7+ Kf8 Qd5 gxf6', '+9.63 Qd6 Bxd7+ Nxd7 Rxd6 Bxd6 Qb7 f6', '+10.10 g6 Bxd7+ Nxd7 Bxe7 Bxe7 Qb7 O-O'],
        ['+12.86 Bxd7+ Qxd7 Qb8+ Ke7 Qxe5+ Kd8 Bxf6+', '+9.22 Bxf6 Bd6 Bxd7+ Qxd7 Bxg7 Rg8 Bxe5', '+8.04 Qc3 Bd6 Qc8+ Ke7 Qxh8 h6 Bxf6+'],
        ['+13.95 Qxd7 Qb8+ Ke7 Qxe5+ Kd8 Bxf6+ gxf6', '#4 Ke7 Qb4+ Qd6 Qxd6+ Kd8 Qb8+ Ke7', '#2 Nxd7 Qb8+ Nxb8 Rd8#'],
        ['#2 Qb8+ Nxb8 Rd8#', '+6.29 Qb7 f6 Qc8+ Ke7 Be3 g5 Qb7', '+6.29 Qc3 f6 Qc8+ Ke7 Be3 h5 Kb1'],
        ['#1 Nxb8 Rd8#'],
        ['#1 Rd8#', '-9.25 Kb1 Be7 Bxe7 Kxe7 f3 Rc8 g4', '-9.36 b3 Be7 Bxe7 Kxe7 f3 Rc8 g4'],
        [],
    ];
    const END = SAN.length, STEP = 3, HOLD = 7, LOOK = 9;

    const positions = [Chess.start()], played = [null];
    SAN.forEach(s => {
        const p = positions[positions.length - 1], m = Chess.find(p, s);
        played.push(m);
        positions.push(Chess.play(p, m));
    });
    const score = i => (LINES[i][0] ? LINES[i][0].split(' ')[0] : '1-0');
    const pawns = s => (s === '1-0' ? 99 : s[0] === '#' ? (s[1] === '-' ? -99 : 99) : +s);
    // win chance from -1 to 1, on Lichess's curve, so a mate still fits on the graph
    const chance = i => 2 / (1 + Math.exp(-0.368 * pawns(score(i)))) - 1;

    // "12... Rd8 13. Rxd7", numbering a line that starts after `ply` half-moves
    const number = (sans, ply) => sans.map((s, k) => {
        const n = ply + k;
        return (n % 2 === 0 ? `${n / 2 + 1}. ` : k === 0 ? `${(n + 1) / 2}... ` : '') + s;
    }).join(' ');
    function verdict(ply) {
        if (!ply) return 'Paris, 1858';
        const move = number([SAN[ply - 1]], ply - 1), best = LINES[ply - 1][0].split(' ')[1];
        if (ply === END) return `${move} Checkmate.`;
        if (best === SAN[ply - 1]) return `${move} is the best move.`;
        const lost = (chance(ply - 1) - chance(ply)) * (ply % 2 ? 1 : -1);
        const what = lost >= 0.3 ? 'is a blunder' : lost >= 0.2 ? 'is a mistake' : lost >= 0.1 ? 'is an inaccuracy' : 'is fine';
        const mate = score(ply)[0] === '#' && score(ply - 1)[0] !== '#';
        return `${move} ${mate ? `allows mate in ${score(ply).slice(1)}` : what}. Best was ${best}.`;
    }

    const el = root.querySelector('.sp-caissa-board');
    const board = Chess.board(el, root.dataset.pieces);
    const bar = root.querySelector('.sp-caissa-bar i');
    const total = root.querySelector('.sp-caissa-eval');
    const engine = root.querySelector('.sp-caissa-lines');
    const list = root.querySelector('.sp-caissa-moves');
    const status = root.querySelector('.sp-caissa-status');
    const graph = root.querySelector('.sp-caissa-graph');
    const buttons = [null];
    SAN.forEach((s, i) => {
        if (i % 2 === 0) { const n = document.createElement('span'); n.textContent = `${i / 2 + 1}.`; list.append(n); }
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = s;
        b.addEventListener('click', () => { go(i + 1); wait = LOOK; });
        list.append(b); buttons.push(b);
    });

    const X = i => (i / END) * 1000, Y = i => 50 - chance(i) * 42;
    const line = LINES.map((v, i) => `${X(i)},${Y(i)}`).join(' ');
    graph.innerHTML = `<svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
        <polygon points="0,100 ${line} 1000,100"/><path d="M0 50H1000"/><polyline points="${line}"/></svg><i></i>`;
    const marker = graph.querySelector('i');
    graph.addEventListener('click', e => {
        const r = graph.getBoundingClientRect();
        go(Math.round((e.clientX - r.left) / r.width * END));
        wait = LOOK;
    });

    // arrows, in squares: the best move solid, the other two fainter
    const arrows = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    arrows.setAttribute('viewBox', '0 0 8 8');
    arrows.setAttribute('class', 'sp-caissa-arrows');
    el.querySelector('.sp-board-men').append(arrows);
    function arrow(m, rank) {
        const x1 = m.from % 8 + 0.5, y1 = (m.from >> 3) + 0.5, x2 = m.to % 8 + 0.5, y2 = (m.to >> 3) + 0.5;
        const len = Math.hypot(x2 - x1, y2 - y1), w = rank ? 0.07 : 0.1, head = rank ? 0.2 : 0.26;
        const a = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI, end = len - 0.08, neck = end - head * 1.7;
        return `<path class="is-${rank}" transform="translate(${x1} ${y1}) rotate(${a})"
            d="M0.3 ${-w}H${neck}V${-head}L${end} 0L${neck} ${head}V${w}H0.3Z"/>`;
    }

    let ply = 0, wait = 2;
    function go(n) {
        const next = Math.max(0, Math.min(END, n));
        board.show(positions[next], next === ply + 1 ? played[next] : null);
        if (next !== ply + 1 && next) board.show(positions[next], { from: -1, to: played[next].to });
        ply = next;
        buttons.forEach((b, i) => b && b.classList.toggle('is-now', i === ply));
        const now = buttons[ply];
        list.scrollTop = now ? now.offsetTop - list.clientHeight / 2 : 0;
        marker.style.left = `${ply / END * 100}%`;
        marker.style.top = `${Y(ply)}%`;
        total.textContent = score(ply);
        bar.style.setProperty('--white', `${50 + chance(ply) * 50}%`);
        status.textContent = verdict(ply);

        // each line pops in with its arrow, best first
        const rows = LINES[ply].map(l => l.split(' '));
        engine.replaceChildren(...rows.map(([s, ...sans], k) => {
            const p = document.createElement('p'), b = document.createElement('b');
            b.textContent = s;
            p.className = `is-${k}`;
            p.append(b, number(sans, ply));
            return p;
        }));
        arrows.innerHTML = rows.map((r, k) => arrow(Chess.find(positions[ply], r[1]), k)).reverse().join('');
    }
    go(reduced ? 17 : 0);
    if (reduced) return;
    loop(root, (t, dt) => {
        wait -= dt;
        if (wait > 0) return;
        go(ply === END ? 0 : ply + 1);
        wait = ply === END ? HOLD : STEP;
    });
})();
