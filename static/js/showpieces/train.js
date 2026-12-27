// The `sl` train from the footer terminal (js/terminal-sl.js), for people who
// never mistype ls: here someone does it for them, again and again. It runs the
// width of the window, on top of the page's header box.
(function () {
    'use strict';
    const { root, reduced, loop } = window.Showpiece;
    const typed = root.querySelector('.sp-train-typed');
    const track = root.querySelector('.sp-train-track');
    if (!window.TerminalSL) return;

    if (reduced) {
        typed.textContent = 'sl';
        window.TerminalSL.park(track);
        return;
    }
    // [seconds after the prompt appears, what is on it by then]
    const TYPING = [[1.1, 's'], [1.35, 'sl']];
    const ENTER = 2;
    const SORRY = 2.6;            // how long the comment stays up afterwards
    let since = 0, running = false, sorry = 0;
    loop(root, (t, dt) => {
        if (running) return;
        if (sorry > 0) {
            sorry -= dt;
            typed.textContent = sorry > 0 ? 'sl   # you meant ls' : '';
            return;
        }
        since += dt;
        let text = '';
        TYPING.forEach(([at, s]) => { if (since > at) text = s; });
        if (typed.textContent !== text) typed.textContent = text;
        if (since > ENTER) {
            running = true;
            window.TerminalSL.run(track, () => { running = false; since = 0; sorry = SORRY; });
        }
    });
})();
