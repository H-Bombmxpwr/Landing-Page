/* `sl` for the footer terminal: a steam locomotive runs across the output,
 * for when you meant to type `ls`. Like the real one, you can't stop it.
 *
 * The D51 and coal car drawings are from sl by Toyoda Masashi
 * (https://github.com/mtoyoda/sl), whose license lets anyone use and modify
 * it as long as they don't pretend they wrote it.
 *
 *   window.TerminalSL.run(outputEl, done)
 *   window.TerminalSL.park(outputEl)       one still train, for reduced motion
 */
(function () {
  var BODY = [
    '      ====        ________                ___________ ',
    '  _D _|  |_______/        \\__I_I_____===__|_________| ',
    '   |(_)---  |   H\\________/ |   |        =|___ ___|   ',
    '   /     |  |   H  |  |     |   |         ||_| |_||   ',
    '  |      |  |   H  |__--------------------| [___] |   ',
    '  | ________|___H__/__|_____/[][]~\\_______|       |   ',
    '  |/ |   |-----------I_____I [][] []  D   |=======|__ '
  ];

  // Six wheel positions; the connecting rod goes round as the train moves.
  var WHEELS = [
    ['__/ =| o |=-~~\\  /~~\\  /~~\\  /~~\\ ____Y___________|__ ',
     ' |/-=|___|=    ||    ||    ||    |_____/~\\___/        ',
     '  \\_/      \\O=====O=====O=====O_/      \\_/            '],
    ['__/ =| o |=-~~\\  /~~\\  /~~\\  /~~\\ ____Y___________|__ ',
     ' |/-=|___|=    ||    ||    ||    |_____/~\\___/        ',
     '  \\_/      \\_O=====O=====O=====O/      \\_/            '],
    ['__/ =| o |=-~~\\  /~~\\  /~~\\  /~~\\ ____Y___________|__ ',
     ' |/-=|___|=   O=====O=====O=====O|_____/~\\___/        ',
     '  \\_/      \\__/  \\__/  \\__/  \\__/      \\_/            '],
    ['__/ =| o |=-~~\\  /~~\\  /~~\\  /~~\\ ____Y___________|__ ',
     ' |/-=|___|=O=====O=====O=====O   |_____/~\\___/        ',
     '  \\_/      \\__/  \\__/  \\__/  \\__/      \\_/            '],
    ['__/ =| o |=-~O=====O=====O=====O\\ ____Y___________|__ ',
     ' |/-=|___|=    ||    ||    ||    |_____/~\\___/        ',
     '  \\_/      \\__/  \\__/  \\__/  \\__/      \\_/            '],
    ['__/ =| o |=-O=====O=====O=====O \\ ____Y___________|__ ',
     ' |/-=|___|=    ||    ||    ||    |_____/~\\___/        ',
     '  \\_/      \\__/  \\__/  \\__/  \\__/      \\_/            ']
  ];

  var COAL = [
    '                              ',
    '                              ',
    '    _________________         ',
    '   _|                \\_____A  ',
    ' =|                        |  ',
    ' -|                        |  ',
    '__|________________________|_ ',
    '|__________________________|_ ',
    '   |_D__D__D_|  |_D__D__D_|   ',
    '    \\_/   \\_/    \\_/   \\_/    '
  ];

  var SMOKE_ROWS = 4;           // rows of sky above the funnel
  var FUNNEL = 7;               // column of the funnel within the engine
  var PUFFS = ['(   )', '(@@@)', '(@@)', '(@)', '()', ''];
  var STEP_MS = 40;             // one column per frame, like the original

  // Engine and coal car side by side, as rows of text, for wheel frame f.
  function trainRows(f) {
    var engine = BODY.concat(WHEELS[f]);
    var rows = [];
    for (var i = 0; i < COAL.length; i++) rows.push(engine[i] + COAL[i]);
    return rows;
  }

  // Puts `text` into `row` at column `col`, clipped to the row's width.
  function stamp(row, text, col) {
    var out = row.split('');
    for (var i = 0; i < text.length; i++) {
      var c = col + i;
      if (c >= 0 && c < out.length && text[i] !== ' ') out[c] = text[i];
    }
    return out.join('');
  }

  function charWidth(el) {
    var probe = document.createElement('span');
    probe.textContent = 'MMMMMMMMMM';
    probe.style.visibility = 'hidden';
    el.appendChild(probe);
    var w = probe.getBoundingClientRect().width / 10 || 8;
    el.removeChild(probe);
    return w;
  }

  function run(output, done) {
    var pre = document.createElement('div');
    pre.className = 'term-game term-sl';
    pre.setAttribute('aria-label', 'A steam locomotive goes by');
    output.appendChild(pre);
    var cols = Math.max(40, Math.floor(output.clientWidth / charWidth(pre)) - 1);
    var length = trainRows(0)[0].length;
    var blank = ' '.repeat(cols);
    var puffs = [];             // { col, age } in screen columns
    var x = cols;               // left edge of the train on screen

    function frame() {
      var rows = trainRows(((x % 6) + 6) % 6);
      var sky = [];
      for (var s = 0; s < SMOKE_ROWS; s++) sky.push(blank);
      if (x % 4 === 0) puffs.push({ col: x + FUNNEL - 1, age: 0 });
      puffs = puffs.filter(function (p) { return p.age < SMOKE_ROWS * 2; });
      puffs.forEach(function (p) {
        var row = SMOKE_ROWS - 1 - Math.floor(p.age / 2);
        var shape = PUFFS[Math.min(PUFFS.length - 1, Math.floor(p.age / 2) + 1)];
        if (row >= 0) sky[row] = stamp(sky[row], shape, p.col - (p.age >> 1));
        p.age++;
      });
      var lines = sky.concat(rows.map(function (r) { return stamp(blank, r, x); }));
      pre.textContent = lines.join('\n');
      output.scrollTop = output.scrollHeight;
    }

    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      // No animation: show the train parked, then let it go.
      x = Math.max(0, Math.floor((cols - length) / 2));
      frame();
      setTimeout(function () { pre.remove(); done(); }, 1500);
      return;
    }

    var timer = setInterval(function () {
      frame();
      x--;
      if (x < -length) {
        clearInterval(timer);
        pre.remove();
        done();
      }
    }, STEP_MS);
  }

  function park(output) {
    var pre = document.createElement('div');
    pre.className = 'term-game term-sl';
    pre.textContent = trainRows(0).join('\n');
    output.appendChild(pre);
  }

  window.TerminalSL = { run: run, park: park };
})();
