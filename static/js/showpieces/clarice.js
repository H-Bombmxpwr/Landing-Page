// A game against Clarice. The messages are hers (clarice/coach.py). Her book
// here is a handful of main lines instead of the Lichess masters database, and
// the engine in chess.js stands in for Stockfish.
(function () {
    'use strict';
    const { root, reduced } = window.Showpiece;
    const Chess = window.Chess;
    const BOOK = {
        kid: { name: "King's Indian", bot: 'w', lines: [
            'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7',
            'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 e5 d5 Nh5 Qd2 f5',
            'd4 Nf6 c4 g6 Nc3 Bg7 e4 O-O Nf3 d6 Be2 e5 O-O Nbd7',
            'd4 Nf6 c4 g6 Nf3 Bg7 g3 O-O Bg2 d6 O-O Nbd7 Nc3 e5 e4 c6',
            'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Nf3 c5',
            'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O',
            'd4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6 Nf3 Bg7',
            'd4 d6 c4 Nf6 Nc3 g6 e4 Bg7 Nf3 O-O Be2 e5', 'd4 g6 c4 Bg7 Nc3 d6 e4 Nf6 Nf3 O-O',
            'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 Be7 e3 O-O', 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5',
        ] },
        caro: { name: 'Caro-Kann', bot: 'w', lines: [
            'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3 e6',
            'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 cxd4 Nxd4 Ne7', 'e4 c6 d4 d5 e5 c5 dxc5 e6 Be3 Nd7',
            'e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3 Be7 cxd5 Nxd5', 'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3 Qd7',
            'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5',
            'e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 f4 c5 Nf3 Nc6',
        ] },
        english: { name: 'English', bot: 'b', lines: [
            'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5 Bg2 Nb6 O-O Be7 d3 O-O', 'c4 e5 Nc3 Nf6 g3 Bb4 Bg2 O-O Nf3 Re8 O-O e4',
            'c4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 Nf3 Nf6 O-O O-O d4 cxd4', 'c4 Nf6 Nc3 e6 e4 d5 e5 d4', 'c4 Nf6 Nf3 g6 g3 Bg7 Bg2 O-O O-O d6',
            'c4 e5 g3 Nf6 Bg2 d5 cxd5 Nxd5 Nc3 Nb6', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6',
            'Nf3 Nf6 c4 g6 g3 Bg7 Bg2 O-O',
        ] },
    };
    const DEPTH = 3;
    const log = root.querySelector('.sp-clarice-log');
    const chips = root.querySelector('.sp-clarice-chips');
    let opening = null, pos = Chess.start(), history = [], picked = null, busy = false, inBook = true, hints = false, game = 0;

    const board = Chess.board(root.querySelector('.sp-clarice-board'), root.dataset.pieces, { flip: true, onSquare: click });
    board.show(pos);

    function say(text, who = 'claricethebot') {
        const p = document.createElement('p'), b = document.createElement('b');
        b.textContent = who; if (who !== 'claricethebot') p.className = 'is-you';
        p.append(b, ' ' + text);
        log.append(p);
        log.scrollTop = log.scrollHeight;
    }
    const next = () => {
        const so = history.join(' ');
        return [...new Set(BOOK[opening].lines.filter(l => l === so || l.startsWith(so ? so + ' ' : ''))
            .map(l => l.split(' ')[history.length]).filter(Boolean))];
    };
    const mine = () => opening && pos.t !== BOOK[opening].bot;

    function move(m) {
        history.push(Chess.san(pos, m));
        pos = Chess.play(pos, m);
        picked = null;
        board.show(pos, m);
        if (Chess.moves(pos).length && pos.b.filter(Boolean).length > 2) return false;
        busy = true;
        say(!Chess.moves(pos).length && Chess.inCheck(pos, pos.t) ? (pos.t === BOOK[opening].bot ? 'Checkmate. Good game! That one was yours.' : 'Checkmate. Good game! Pick an opening to go again.') : 'Draw. Good game!');
        return true;
    }

    function reply() {
        busy = true;
        const id = game;
        setTimeout(() => {
            if (id !== game) return;
            const known = next().filter(s => Chess.find(pos, s));
            if (!known.length && inBook) {
                inBook = false;
                say("We're out of book. This is where I hand over to Stockfish, but I'm offline, so a much smaller engine is filling in.");
            }
            busy = false;
            const m = known.length ? Chess.find(pos, known[Math.floor(Math.random() * known.length)]) : Chess.think(pos, DEPTH);
            if (!move(m) && hints) say(`Hint: consider ${Chess.san(pos, Chess.think(pos, DEPTH))}`);
        }, reduced ? 100 : 650);
    }

    function click(s) {
        if (!opening) { say('Pick an opening first. Try the buttons below.'); return; }
        if (busy || !mine()) return;
        const legal = Chess.moves(pos);
        const m = picked !== null && legal.find(x => x.from === picked && x.to === s);   // a queen, if promoting
        if (m) {
            const others = next().filter(x => x !== Chess.san(pos, m) && Chess.find(pos, x));
            const over = move(m);
            if (inBook && others.length) say('Alternatives: ' + others.slice(0, 3).join(', '));
            if (!over) reply();
            return;
        }
        picked = pos.b[s] && pos.b[s][0] === pos.t && s !== picked ? s : null;
        board.mark({ from: picked, to: legal.filter(x => x.from === picked).map(x => x.to) });
    }

    function command(text) {
        say(text, 'you');
        if (text === 'hints on' || text === 'hints off') {
            hints = text === 'hints on';
            chips.querySelector('[data-hints]').textContent = hints ? 'hints off' : 'hints on';
            say(hints ? "Hints ON - I'll suggest your best move after I play." : 'Hints OFF.');
            return;
        }
        opening = text; pos = Chess.start(); history = []; picked = null; busy = false; inBook = true; game++;
        board.flip(BOOK[opening].bot === 'w');
        board.show(pos);
        say(`${BOOK[opening].name} selected. Let's go!${BOOK[opening].bot === 'b' ? " You're White: start with c4." : ''}`);
        if (!mine()) reply();
    }
    chips.addEventListener('click', e => { if (e.target.closest('button')) command(e.target.closest('button').textContent); });

    // She introduces herself once the board has been scrolled to.
    const INTRO = ["Hi! I'm Clarice.", 'What opening do you want to play? kid, caro or english.', "I won't move until you pick an opening."];
    const watch = new IntersectionObserver(entries => {
        if (!entries.some(e => e.isIntersecting)) return;
        watch.disconnect();
        INTRO.forEach((s, i) => setTimeout(() => { if (!opening) say(s); }, reduced ? 0 : 400 + i * 900));
    }, { threshold: 0.3 });
    watch.observe(root);
})();
