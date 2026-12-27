// The word counter from Swears in Songs (H-Bombmxpwr/song-swears), under its neon
// title. Lines run past a mark; every swear that crosses it gets bleeped and
// counted. The songs are the ones on /lyrics (static/data/lyrics.json) that
// swear somewhere, a line or two from each; when that list changes, add here.
(function () {
    'use strict';
    const { root, reduced, loop } = window.Showpiece;

    const LINES = [
        ["No, I know, and I'll fuck off", "That's So True, Gracie Abrams"],
        ['Damn, my car still smells like marijuana', '8TEEN, Khalid'],
        ["Let's do all the stupid shit that young kids do", '8TEEN, Khalid'],
        ['Fucking waster I suppose', 'Sometimes, Gerry Cinnamon'],
        ['Skinny ass frame, size eleven Nike', 'California, Berhana'],
        ['Bitch, I got my money in the back like', 'California, Berhana'],
        ["Ah, hell yeah, I'll be out soon", 'Michael in the Bathroom, George Salazar'],
        ['Shit gets weird when you talk about it', 'Photo ID, Remi Wolf & Dominic Fike'],
        ['Bitch, you fell asleep too fast', 'Photo ID, Remi Wolf & Dominic Fike'],
        ["Mm-hmm, that's that shit", 'Champion, Kanye West'],
        ["It's all the fucking same", 'You Keep Me Waiting, Snoh Aalegra'],
        ["Who don't give a flyin' fuck who ain't not feelin' him", 'Vaudeville Villain, Viktor Vaughn'],
        ["Throw down the key, y'all know how shit be", 'Vaudeville Villain, Viktor Vaughn'],
    ];
    const SWEAR = /\b(fuck(?:ing)?|shit|bitch|damn|ass|hell)\b/i;
    const mask = word => '$%#@!&*'.repeat(2).slice(word.length % 3, word.length % 3 + word.length);   // $#@!, as long as the word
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
    LINES.forEach(([line, song]) => {
        line.split(SWEAR).forEach(part => {
            if (!part) return;
            const swear = SWEAR.test(part);
            const el = add(swear ? mask(part) : part, swear ? 'sp-swears-word' : '');
            if (swear) swears.push({ el, done: false });
        });
        add(`   ♪ ${song}      `, 'sp-swears-gap');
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
