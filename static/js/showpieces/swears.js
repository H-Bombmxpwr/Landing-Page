// The word counter from Swears in Songs (H-Bombmxpwr/song-swears), under its neon
// title. Lyrics run past a line; every swear that crosses it gets bleeped and
// counted. The song is made up, and so is the swearing.
(function () {
    'use strict';
    const { root, reduced, loop } = window.Showpiece;

    const SONG = [
        'Woke up late and the #@%! bus was gone',
        'Dropped my toast on the #@%! lawn',
        'Stubbed my toe on the $&!# door',
        "Now I don't like doors no more",
        'Oh, what a #@%! day (what a day)',
        'What a lovely *!@$ day (hey hey)',
        'The cat threw up in my good left shoe',
        'I said $&!#, and the cat said it too',
        "Called my mom and I didn't swear",
        'Not one word, not one, I swear',
        'Then she said "what the #@%! did you do to your hair"',
        'Oh, what a *!@$ day (what a day)',
        'What a #@%! lovely day',
    ];
    const SWEAR = /([#$*][@&!][%!@][!#$])/;
    const SPEED = 75;

    const view = root.querySelector('.sp-swears-view');
    const reel = root.querySelector('.sp-swears-reel');
    const badge = root.querySelector('.sp-swears-count');

    const swears = [];
    function add(text, className) {
        const span = document.createElement('span');
        span.textContent = text;
        span.className = className;
        reel.appendChild(span);
        return span;
    }
    SONG.forEach(line => {
        line.split(SWEAR).forEach(part => {
            if (!part) return;
            const swear = SWEAR.test(part);
            const el = add(part, swear ? 'sp-swears-word' : '');
            if (swear) swears.push({ el, done: false });
        });
        add('   ♪   ', 'sp-swears-gap');
    });

    let total = 0;
    const show = () => { badge.textContent = `${total} explicit word${total === 1 ? '' : 's'} found`; };
    function bleep(s) {
        s.done = true;
        s.el.classList.add('is-bleeped');
        total++;
        show();
    }

    show();
    if (reduced) { swears.forEach(bleep); return; }
    let x = null;
    loop(view, (t, dt) => {
        const mark = view.clientWidth / 2;
        if (x === null) x = 24;
        x -= SPEED * dt;
        if (x < -reel.offsetWidth) {
            x = view.clientWidth;
            total = 0;
            swears.forEach(s => { s.done = false; s.el.classList.remove('is-bleeped'); });
            show();
        }
        reel.style.transform = `translateX(${x.toFixed(2)}px)`;
        swears.forEach(s => { if (!s.done && x + s.el.offsetLeft + s.el.offsetWidth / 2 < mark) bleep(s); });
    });
})();
