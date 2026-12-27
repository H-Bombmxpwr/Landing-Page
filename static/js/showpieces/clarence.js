// A Discord channel with Clarence in it. The commands and answers are the
// bot's own (cogs/games.py, cogs/math.py). He shows a few off until someone
// presses a button, then waits for orders.
(function () {
    'use strict';
    const { root, reduced, loop } = window.Showpiece;
    const log = root.querySelector('.sp-discord-log');
    const chips = root.querySelector('.sp-discord-chips');
    const any = a => a[Math.floor(Math.random() * a.length)];
    const KEEP = 12;

    function el(tag, cls, text) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined) e.textContent = text;
        return e;
    }
    // **bold** and `code`, the only markup the bot's replies use here
    function rich(parent, text) {
        text.split(/(\*\*.+?\*\*|`.+?`)/).forEach(s => {
            if (s.startsWith('**')) parent.append(el('strong', '', s.slice(2, -2)));
            else if (s.startsWith('`')) parent.append(el('code', '', s.slice(1, -1)));
            else parent.append(s);
        });
        return parent;
    }
    function message(command) {
        const m = el('div', 'sp-discord-msg'), img = el('img'), body = el('div');
        img.src = root.dataset.avatar; img.alt = '';
        if (command) { const u = el('p', 'sp-discord-used'); u.append('you used ', el('span', '', '/' + command)); body.append(u); }
        const who = el('p', 'sp-discord-who', 'Clarence ');
        who.append(el('i', '', 'APP'));
        body.append(who);
        m.append(img, body);
        log.append(m);
        while (log.children.length > KEEP) log.firstChild.remove();
        return body;
    }
    const down = () => { log.scrollTop = log.scrollHeight; };
    function embed(color, title) {
        const e = el('div', 'sp-discord-embed');
        e.style.borderLeftColor = color;
        e.append(el('p', 'sp-discord-title', title));
        return e;
    }

    const QUESTIONS = ['Will it work the first time?', 'Should I rewrite it from scratch?', 'Is it a hardware problem?', 'One more feature before bed?'];
    const ANSWERS = ['It is certain.', 'It is decidedly so.', 'Without a doubt.', 'Yes – definitely.', 'You may rely on it.', 'As I see it, yes.', 'Most likely.',
        'Outlook good.', 'Yes.', 'Signs point to yes.', 'Reply hazy, try again.', 'Ask again later.', 'Better not tell you now.', 'Cannot predict now.',
        'Concentrate and ask again.', "Don't count on it.", 'My reply is no.', 'My sources say no.', 'Outlook not so good.', 'Very doubtful.'];

    // /emojify turns a picture into 14 by 14 square emoji. These are drawn at that
    // size already, in Discord's nine square colors.
    const SQUARES = { '.': '#31373d', b: '#55acee', r: '#dd2e44', y: '#fdcb58', o: '#f4900c', w: '#e6e7e8', g: '#78b159', p: '#aa8ed6', n: '#c1694f' };
    const PICTURES = {
        duck: [
            '..............', '....yyyy......', '...yyyyyy.....', '...y.yyyy.....',
            '.oooyyyyy.....', '...yyyyyy....y', '....yyyy...yyy', '...yyyyyyyyyyy',
            '..yyyyyoooyyyy', '..yyyyoooyyyy.', '..yyyyyyyyyyy.', '...yyyyyyyyy..',
            'bbbbbbbbbbbbbb', 'bbbbbbbbbbbbbb',
        ],
        mushroom: [
            '..............', '.....rrrr.....', '...rrrrwwrr...', '..rwwrrwwrrr..',
            '.rrwwrrrrrrrr.', '.rrrrrrrrwwrr.', 'rrrrwwrrrwwrrr', 'rrrrwwrrrrrrrr',
            '.rrrrrrrrrrrr.', '...ww.ww.ww...', '...ww.ww.ww...', '...wwwwwwww...',
            '....wwwwww....', 'gggggggggggggg',
        ],
        pizza: [
            '..............', '.nnnnnnnnnnnn.', 'nnnnnnnnnnnnnn', '.oyyyyyyyyyyo.',
            '.oyyrryyyyyyo.', '..oyrryyrryo..', '..oyyyyyrryo..', '...oygyyyyo...',
            '...oyyyyyyo...', '....oyrryo....', '....oyrryo....', '.....oyyo.....',
            '......oo......', '..............',
        ],
        sailboat: [
            'pppppppppppppp', 'pppppppnpppppp', 'ppppppwnwppppp', 'rrrrrwwnwwrrrr',
            'rrrrwwwnwwwrrr', 'rrrwwwwnwwwwrr', 'oowwwwwnwwwwwo', 'ooooooonoooooo',
            'oonnnnnnnnnnno', 'yyynnnnnnnnnyy', 'bbbbbbbbbbbbbb', 'bbbwwbbbbbwwbb',
            'bbbbbbbbbbbbbb', 'bbbbbbwwbbbbbb',
        ],
    };
    let pictures = 0;

    const COMMANDS = {
        '8ball'() {
            const q = any(QUESTIONS), e = embed('#5b5b66', 'Magic 8-Ball');
            e.append(el('strong', '', 'Question'), el('p', '', q), el('strong', '', 'Answer'), el('p', '', any(ANSWERS)));
            message('8ball').append(e);
        },
        dice() { message('dice').append(rich(el('p'), `You rolled a **${1 + Math.floor(Math.random() * 6)}** (d6)`)); },
        coinflip() { message('coinflip').append(rich(el('p'), `**${any(['Heads', 'Tails'])}!**`)); },
        collatz() {
            const start = any([27, 97, 871, 6171]);
            let n = start, steps = 0;
            while (n !== 1) { n = n % 2 ? 3 * n + 1 : n / 2; steps++; }
            message('collatz').append(rich(el('p'), `**Collatz Conjecture**\nStarting number: \`${start}\`\nSteps to reach 1: \`${steps}\``));
        },
        emojify() {
            const names = Object.keys(PICTURES), name = names[pictures++ % names.length];
            const out = el('div', 'sp-discord-emoji');
            out.setAttribute('role', 'img');
            out.setAttribute('aria-label', `A ${name} made of colored square emoji`);
            [...PICTURES[name].join('')].forEach(k => { out.append(el('i')); out.lastChild.style.background = SQUARES[k]; });
            message(`emojify url:${name}.png`).append(out);
        },
        fizzbuzz() {
            const body = message('fizzbuzz'), box = el('div'), row = el('div', 'sp-discord-buttons');
            let count = 1;
            const right = n => (n % 15 === 0 ? 'FizzBuzz' : n % 3 === 0 ? 'Fizz' : n % 5 === 0 ? 'Buzz' : 'Number');
            const draw = note => {
                const e = embed('#5865f2', 'FizzBuzz');
                e.append(el('p', '', 'What comes next?'), el('p', 'sp-discord-big', `${count}?`));
                if (note) e.append(rich(el('p'), note));
                e.append(el('small', '', 'Multiple of 3 → Fizz • of 5 → Buzz • of both → FizzBuzz • otherwise → Number'));
                box.replaceChildren(e);
            };
            [['Number', '#4e5058'], ['Fizz', '#5865f2'], ['Buzz', '#248046'], ['FizzBuzz', '#da373c']].forEach(([label, color]) => {
                const b = el('button', '', label);
                b.type = 'button'; b.style.background = color;
                b.addEventListener('click', () => {
                    auto = false;
                    if (label === right(count)) { count++; draw(`Score: **${count - 1}**`); return; }
                    const e = embed('#e74c3c', 'Game over');
                    e.append(rich(el('p'), `**${count}** was **${right(count)}**, not ${label}.\nYou reached **${count - 1}**!`));
                    box.replaceChildren(e);
                    row.remove();
                });
                row.append(b);
            });
            draw('');
            body.append(box, row);
        },
        fiftytwo() {
            message('fiftytwo').append(rich(el('p'), '**@wumpus**, 52 card pickup!'));
            root.querySelectorAll('.sp-discord-cards').forEach(x => x.remove());
            const table = el('div', 'sp-discord-cards');
            table.setAttribute('aria-hidden', 'true');
            for (let i = 0; i < 52; i++) {
                const suit = '♠♥♦♣'[i % 4], c = el('span', suit === '♥' || suit === '♦' ? 'is-red' : '', 'A23456789TJQK'[i >> 2].replace('T', '10') + suit);
                c.style.setProperty('--x', `${Math.random() * 94}%`);
                c.style.setProperty('--y', `${8 + Math.random() * 78}%`);
                c.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
                c.style.animationDelay = `${i * 0.03}s`;
                table.append(c);
            }
            log.parentNode.append(table);
            const body = message(), row = el('div', 'sp-discord-buttons'), b = el('button', '', 'Delete pickup');
            b.type = 'button'; b.style.background = '#da373c';
            const clean = () => { table.classList.add('is-gone'); setTimeout(() => table.remove(), 500); b.disabled = true; };
            b.addEventListener('click', clean);
            row.append(b);
            body.append(el('p', '', 'Cleanup:'), row);
            setTimeout(clean, 9000);
        },
    };
    function run(name) { COMMANDS[name](); down(); }

    let auto = !reduced;
    Object.keys(COMMANDS).forEach(name => {
        const b = el('button', '', '/' + name);
        b.type = 'button';
        b.addEventListener('click', () => { auto = false; run(name); });
        chips.append(b);
    });
    run('8ball');
    if (reduced) return;
    const SHOW = ['coinflip', 'emojify', 'collatz', '8ball', 'fizzbuzz', 'dice'];
    let i = 0, wait = 3.5;
    loop(root, (t, dt) => {
        if (!auto || (wait -= dt) > 0) return;
        const name = SHOW[i++ % SHOW.length];
        run(name);
        wait = name === 'emojify' || name === 'fizzbuzz' ? 7 : 4;
    });
})();
