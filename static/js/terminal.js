/* Pseudo-terminal that lives in the footer on every page.
 *
 * Filesystem is a real tree:
 *
 *   /
 *   ├── about              -> /about
 *   ├── personal           -> /projects/personal
 *   │   ├── album-poster   -> /projects/album-poster
 *   │   └── ...            (one node per personal project)
 *   ├── academic           -> /projects/academic
 *   │   ├── fpv-drone      -> /projects/fpv-drone
 *   │   └── ...
 *   ├── lab                -> /lab
 *   │   ├── mandelbrot     -> /lab/mandelbrot (`ssh mandelbrot` plays it fullscreen)
 *   │   └── ...
 *   ├── timeline           -> /timeline
 *   ├── lyrics             -> /lyrics
 *   ├── README.md          (file)
 *   └── lyrics.txt         (file, fetched live)
 *
 * `cd` updates a node reference; `ls` reads that node's children.
 * Project lists come from window.TERMINAL_PROJECTS, rendered server-side.
 * `whoami` reads the city from window.SITE_LOCATION (app.py owns both).
 *
 * `chess`, `ti`, `dj` and `lc3` open a home-page anatomy figure fullscreen
 * (window.anatOpen, or /#anat=<id> from another page). `timeline` prints
 * degrees (window.TERMINAL_MILESTONES) and dated projects by year.
 *
 * The doom embed lives in terminal-doom.js, the `sl` train in terminal-sl.js.
 * `contact` asks for a name, email and message, then posts to /contact.
 */
(function () {
  var root   = document.getElementById('terminal');
  if (!root) return;

  var output = document.getElementById('terminal-output');
  var input  = document.getElementById('terminal-input');
  var form   = document.getElementById('terminal-form');
  var cwdEl  = document.getElementById('terminal-cwd');
  var clearBtn = document.getElementById('terminal-clear');

  /* ---- build virtual filesystem ----------------------------------- */
  function makeDir(parent, name, opts) {
    opts = opts || {};
    var display;
    if (!parent) {
      display = '~';
    } else if (parent.display === '~') {
      display = '~/' + name;
    } else {
      display = parent.display + '/' + name;
    }
    var node = {
      kind: 'dir',
      name: name,
      display: display,
      routePath: opts.routePath || null,
      desc: opts.desc || '',
      links: opts.links || null,
      parent: parent,
      children: {}
    };
    if (parent) parent.children[name] = node;
    return node;
  }

  function makeFile(parent, name, opts) {
    opts = opts || {};
    var node = {
      kind: 'file',
      name: name,
      desc: opts.desc || '',
      content: opts.content || null,
      dynamic: opts.dynamic || null,   // function -> Promise<lines[]>
      parent: parent
    };
    if (parent) parent.children[name] = node;
    return node;
  }

  function buildFS() {
    var fsRoot = makeDir(null, '');
    var about    = makeDir(fsRoot, 'about',    { routePath: '/about',             desc: 'about me + links' });
    var personal = makeDir(fsRoot, 'personal', { routePath: '/projects/personal', desc: 'personal projects' });
    var academic = makeDir(fsRoot, 'academic', { routePath: '/projects/academic', desc: 'academic projects' });
    var lab      = makeDir(fsRoot, 'lab', { routePath: '/lab', desc: 'interactive trinkets' });
    makeDir(fsRoot, 'timeline', { routePath: '/timeline', desc: 'every project, by date' });
    makeDir(fsRoot, 'lyrics',   { routePath: '/lyrics',   desc: 'favorite lyrics' });

    makeFile(fsRoot, 'README.md',  { desc: 'site readme', content: README_TEXT });
    makeFile(fsRoot, 'lyrics.txt', { desc: 'random lyric (live)', dynamic: fetchLyric });
    makeFile(about,  'bio.txt',    { desc: 'extended bio', content: BIO_TEXT });
    LAB_GAMES.forEach(function (g) {
      var node = makeFile(lab, g[0], {
        desc: g[2],
        content: 'a lab game. `ssh ' + g[0] + '` to play it fullscreen, `open ' + g[0] + '` to visit its page.'
      });
      node.game = g[1];
      node.routePath = '/lab/' + g[1];
    });

    var data = window.TERMINAL_PROJECTS || { personal: [], academic: [] };
    (data.personal || []).forEach(function (p) {
      if (!p || !p.id) return;
      makeDir(personal, p.id, {
        routePath: '/projects/' + p.id,
        desc: p.title || '',
        links: p.links || {}
      });
    });
    (data.academic || []).forEach(function (p) {
      if (!p || !p.id) return;
      makeDir(academic, p.id, {
        routePath: '/projects/' + p.id,
        desc: p.title || '',
        links: p.links || {}
      });
    });

    return fsRoot;
  }

  /* Lab games: [name in the terminal, data-trinket id on /lab, blurb]. */
  var LAB_GAMES = [
    // ['parker',     'parker',     'parker solar probe, 3d anatomy'],   // hidden on /lab for now
    ['life',       'life',       "conway's game of life"],
    ['epicycles',  'fourier',    'fourier transform writes HUNTER'],
    ['pendulum',   'pendulum',   'chaotic double pendulum'],
    ['scope',      'lissajous',  'xy oscilloscope lissajous'],
    ['rc-filter',  'filter',     'rc low/high-pass simulator'],
    ['mandelbrot', 'mandelbrot', 'endless fractal zoom'],
    ['sort',       'sort',       'sorting algorithms, op by op'],
    ['resistor',   'resistor',   'color code decoder + lookup'],
    ['adder',      'adder',      '4-bit ripple-carry adder + verilog']
  ].filter(function (g) {
    // Only list what /lab shows; app.py's LAB_SIMS decides that.
    return !window.LAB_SIMS || window.LAB_SIMS.indexOf(g[1]) >= 0;
  });

  var README_TEXT = [
    '# hunter.baisden',
    '',
    'electrical engineer & computer scientist · washington, d.c.',
    '',
    'site for personal projects, academic work, lyrics, and the occasional',
    'useless thing. `ls` to see what is around, `cd <name>` to move in,',
    '`open` to actually navigate there. `contact` sends me a message.',
    '',
    'navigation:',
    '  · `open` follows the cwd inside this site — e.g. `cd personal`',
    '    then `open` jumps to /projects/personal. `open <name>` is the shortcut.',
    '  · `ssh` is the *external* version: only works inside a project',
    '    directory, and opens that project\'s offsite links (live demo,',
    '    github, video, download). e.g. `cd personal/<id>` then `ssh` or',
    '    `ssh github` / `ssh live` / `ssh video` / `ssh download`.',
    '  · `home` snaps back to /, `random` rolls the dice.',
    '',
    'tips:',
    '  · tab completes commands and the items in the current directory',
    '  · `cd personal` then `ls` to see every personal project',
    '  · `doom` launches a playable doom clone inside the terminal',
    '  · mistype `ls` as `sl` and see what happens'
  ].join('\n');

  var SITE_LOCATION = window.SITE_LOCATION || {};

  var BIO_TEXT = [
    'Hunter Baisden — electrical engineer & computer scientist.',
    '',
    'Education: BS EE at UIUC, MS ECE at Johns Hopkins.',
    'Living in ' + (SITE_LOCATION.city || 'Washington, D.C.') +
      '. Originally from ' + (SITE_LOCATION.hometown || 'Chicago') + '.',
    'Off-hours: DJ, chess, hockey, softball, disc golf, movies, restaurants.'
  ].join('\n');

  function fetchLyric() {
    return fetch('/api/lyrics/random')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.lyrics) return ['(no lyric available)'];
        var lines = String(d.lyrics).split('\n').map(function (l) {
          return '│ ' + l;
        });
        lines.push('— ' + (d.song || '') + ' · ' + (d.artist || ''));
        return lines;
      })
      .catch(function () { return ['(lyric fetch failed)']; });
  }

  var fs  = buildFS();
  var cwd = fs;

  /* ---- shell state ------------------------------------------------- */
  var hist     = [];
  var histIdx  = 0;
  var mode     = 'shell';
  var bootTime = Date.now();

  /* ---- output primitives ------------------------------------------ */
  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function print(text, cls) {
    var line = document.createElement('div');
    line.className = 'term-line' + (cls ? ' ' + cls : '');
    line.textContent = text == null ? '' : text;
    output.appendChild(line);
    output.scrollTop = output.scrollHeight;
    return line;
  }

  function printHtml(html, cls) {
    var line = document.createElement('div');
    line.className = 'term-line' + (cls ? ' ' + cls : '');
    line.innerHTML = html;
    output.appendChild(line);
    output.scrollTop = output.scrollHeight;
    return line;
  }

  function pad(s, w) {
    s = String(s);
    if (s.length >= w) return s + '  ';
    return s + ' '.repeat(w - s.length);
  }

  function promptHtml(value) {
    return '<span class="term-user">hunter@local</span>:' +
           '<span class="term-cwd">' + escapeHtml(cwd.display) + '</span>$ ' +
           escapeHtml(value || '');
  }

  function echo(value) { printHtml(promptHtml(value), 'cmd'); }

  function setCwd(node) {
    cwd = node;
    if (cwdEl) cwdEl.textContent = cwd.display;
  }

  /* Find the deepest fs node whose routePath matches a URL pathname.
     Used at boot so the terminal opens in the directory for the page
     you're on (home page -> root, /projects/personal -> personal/, a
     project detail page -> that project's dir, etc). */
  function nodeForPath(pathname) {
    var path = (pathname || '/').replace(/\/+$/, '') || '/';
    if (path === '/') return fs;
    if (/^\/lab\//.test(path)) return fs.children.lab || null;
    var found = null;
    (function walk(node) {
      Object.keys(node.children).forEach(function (k) {
        var c = node.children[k];
        if (c.kind !== 'dir') return;
        if (c.routePath === path) found = c;
        walk(c);
      });
    })(fs);
    return found;
  }

  /* ---- path resolution -------------------------------------------- */
  function resolve(arg) {
    if (!arg) return cwd;
    if (arg === '~' || arg === '/' || arg === 'home') return fs;

    var node, parts;
    if (arg.charAt(0) === '/') {
      node = fs;
      parts = arg.split('/').filter(Boolean);
    } else {
      node = cwd;
      parts = arg.split('/').filter(Boolean);
    }
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      if (part === '..') {
        node = node.parent || fs;
      } else if (part === '.') {
        // stay
      } else if (node.kind === 'dir' && node.children[part]) {
        node = node.children[part];
      } else {
        return null;
      }
    }
    return node;
  }

  /* ---- commands ---------------------------------------------------- */
  var COMMANDS = {};

  COMMANDS.help = function () {
    print('available commands:', 'dim');
    var rows = [
      ['help',                'show this list'],
      ['ls [path]',           'list current directory (or named one)'],
      ['cd <path>',           'change directory (cd .., cd /, cd personal, cd /personal/<id>)'],
      ['pwd',                 'print working directory'],
      ['cat <file>',          'print a file (README.md, bio.txt, lyrics.txt)'],
      ['open [path]',         'navigate to the current cwd or named route'],
      ['go',                  'alias for `open` (no args = current cwd)'],
      ['home',                'navigate to the home page'],
      ['random',              'jump to a random page'],
      ['contact',             'send me a message from right here'],
      ['lyric',               'print a random song lyric'],
      ['ssh <game>',          'play a lab game fullscreen (ls in lab/ to list)'],
      ['ssh [live|github|video|download]', 'open a project link (only inside a project dir)'],
      ['chess · ti · dj · lc3', 'open a home-page figure fullscreen to play with'],
      ['timeline [year|open]', 'degrees and projects by year (open = the page)'],
      ['doom',                'launch DOOM (jsdoom embed) in the terminal'],
      ['sl',                  'steam locomotive (for when you meant ls)'],
      ['theme <' + (window.PHOSPHOR_THEMES || ['amber']).join('|') + '>', 'switch phosphor color'],
      ['whoami',              'short bio'],
      ['echo <text>',         'echo back'],
      ['date',                'current date / time'],
      ['uptime',              'session uptime'],
      ['history',             'command history'],
      ['clear',               'clear the terminal']
    ];
    rows.forEach(function (r) {
      printHtml(
        '  <span class="term-dir">' + escapeHtml(r[0]) + '</span>' +
        ' '.repeat(Math.max(2, 22 - r[0].length)) +
        '<span class="dim">' + escapeHtml(r[1]) + '</span>'
      );
    });
    print('');
    print('tab = complete · ↑/↓ = history · ctrl+c = cancel · ctrl+l = clear', 'dim');
  };

  COMMANDS.ls = function (args) {
    var node = cwd;
    if (args[0]) {
      var target = resolve(args[0]);
      if (!target) { print('ls: ' + args[0] + ': no such file or directory', 'err'); return; }
      if (target.kind === 'file') {
        print(target.name);
        return;
      }
      node = target;
    }
    var keys = Object.keys(node.children);
    if (!keys.length) { print('(empty)', 'dim'); return; }

    // sort: dirs first, then files; alpha within each
    keys.sort(function (a, b) {
      var na = node.children[a], nb = node.children[b];
      if (na.kind !== nb.kind) return na.kind === 'dir' ? -1 : 1;
      return a < b ? -1 : 1;
    });

    // width for the name column
    var maxName = 0;
    keys.forEach(function (k) {
      var n = node.children[k];
      var w = (n.kind === 'dir' ? k.length + 1 : k.length);
      if (w > maxName) maxName = w;
    });
    var col = Math.min(28, maxName + 2);

    keys.forEach(function (k) {
      var n = node.children[k];
      var label = n.kind === 'dir' ? k + '/' : k;
      var cls   = n.kind === 'dir' ? 'term-dir' : 'term-file';
      printHtml(
        '<span class="' + cls + '">' + escapeHtml(label) + '</span>' +
        ' '.repeat(Math.max(2, col - label.length)) +
        '<span class="dim">' + escapeHtml(n.desc || '') + '</span>'
      );
    });
    if (node.name === 'lab' && node.parent === fs) print('ssh <game> to play one fullscreen', 'dim');
  };

  COMMANDS.cd = function (args) {
    var arg = args[0];
    if (!arg || arg === '~' || arg === 'home') { setCwd(fs); return; }
    var target = resolve(arg);
    if (!target) { print('cd: no such directory: ' + arg, 'err'); return; }
    if (target.kind !== 'dir') { print('cd: not a directory: ' + arg, 'err'); return; }
    setCwd(target);
  };

  COMMANDS.pwd = function () {
    print(cwd === fs ? '/' : (cwd.routePath || cwd.display));
  };

  COMMANDS.cat = function (args) {
    var f = args[0];
    if (!f) { print('cat: usage: cat <file>', 'err'); return; }

    // resolve relative to cwd first, then fall back to root for top-level files
    var node = resolve(f);
    if (!node || node.kind !== 'file') {
      if (cwd !== fs && fs.children[f] && fs.children[f].kind === 'file') {
        node = fs.children[f];
      }
    }
    if (!node || node.kind !== 'file') {
      print('cat: ' + f + ': no such file', 'err');
      return;
    }

    if (typeof node.dynamic === 'function') {
      print('reading ' + node.name + ' ...', 'dim');
      node.dynamic().then(function (lines) {
        (lines || []).forEach(function (l) { print(l); });
      });
      return;
    }
    String(node.content || '').split('\n').forEach(function (l) { print(l); });
  };

  COMMANDS.open = function (args) {
    var target = args.length ? resolve(args[0]) : cwd;
    if (!target) { print('open: unknown route: ' + args[0], 'err'); return; }
    if (target.kind !== 'dir' && !target.routePath) { print('open: not a navigable route', 'err'); return; }
    if (!target.routePath) {
      // root has no routePath; treat as /
      var path = target === fs ? '/' : null;
      if (!path) { print('open: that directory has no route', 'err'); return; }
      print('opening ' + path + ' ...', 'dim');
      setTimeout(function () { window.location.href = path; }, 220);
      return;
    }
    print('opening ' + target.routePath + ' ...', 'dim');
    setTimeout(function () { window.location.href = target.routePath; }, 220);
  };

  COMMANDS.go = function (args) { COMMANDS.open(args); };

  COMMANDS.home = function () {
    if (window.location.pathname === '/') {
      print('already home', 'dim');
      return;
    }
    print('opening / ...', 'dim');
    setTimeout(function () { window.location.href = '/'; }, 220);
  };

  /* ---- anatomy figures: open one fullscreen on the home page ------- */
  var FIGURES = {
    chess: ['chess', 'chess set'],
    ti:    ['ti84',  'TI-84 Plus CE'],
    dj:    ['mixer', 'two-channel mixer'],
    lc3:   ['lc3',   'LC-3 front panel']
  };
  function openFigure(name) {
    var f = FIGURES[name];
    if (window.matchMedia && window.matchMedia('(max-width: 720px)').matches) {
      print(name + ': the figures need a wider screen (they are hidden on phones)', 'err');
      return;
    }
    if (typeof window.anatOpen === 'function' && window.anatOpen(f[0])) {
      print(name + ' → ' + f[1] + ', fullscreen (esc to exit)', 'dim');
      return;
    }
    print(name + ' → / ...', 'dim');
    setTimeout(function () { window.location.href = '/#anat=' + f[0]; }, 220);
  }
  Object.keys(FIGURES).forEach(function (name) {
    COMMANDS[name] = function () { openFigure(name); };
  });
  COMMANDS.ti84 = COMMANDS.ti;
  COMMANDS.mixer = COMMANDS.dj;

  /* ---- timeline: degrees and dated projects, newest first ----------- */
  COMMANDS.timeline = function (args) {
    var arg = (args[0] || '').toLowerCase();
    if (arg === 'open') { COMMANDS.open(['/timeline']); return; }
    var entries = (window.TERMINAL_MILESTONES || []).map(function (m) {
      return { date: m.date, title: m.title, note: m.org || '', degree: true };
    });
    var data = window.TERMINAL_PROJECTS || {};
    ['personal', 'academic'].forEach(function (cat) {
      (data[cat] || []).forEach(function (p) {
        if (p && p.date) entries.push({ date: p.date, title: p.title || p.id, note: cat + '/' + p.id });
      });
    });
    if (arg) {
      if (!/^\d{4}$/.test(arg)) { print('timeline: try `timeline`, `timeline 2025` or `timeline open`', 'err'); return; }
      entries = entries.filter(function (e) { return e.date.slice(0, 4) === arg; });
      if (!entries.length) { print('timeline: nothing in ' + arg, 'dim'); return; }
    }
    entries.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    var year = null;
    entries.forEach(function (e) {
      if (e.date.slice(0, 4) !== year) {
        if (year) print('');
        year = e.date.slice(0, 4);
        printHtml('<span class="term-dir">' + escapeHtml(year) + '</span>');
      }
      printHtml(
        '  <span class="dim">' + escapeHtml(e.date) + '</span>  ' +
        (e.degree ? '🎓 ' : '') + escapeHtml(e.title) +
        (e.note ? '  <span class="dim">' + escapeHtml(e.note) + '</span>' : '')
      );
    });
    print('');
    print('`timeline <year>` to filter · `timeline open` for the page · `cd <category>/<id>` for a project', 'dim');
  };

  COMMANDS.random = function () {
    // pool = every node in the tree that has a routePath, plus the home page
    var pool = [{ name: 'home', routePath: '/' }];
    (function walk(node) {
      Object.keys(node.children).forEach(function (k) {
        var c = node.children[k];
        if (c.kind === 'dir' && c.routePath) pool.push(c);
        if (c.kind === 'dir') walk(c);
      });
    })(fs);
    var here = window.location.pathname;
    pool = pool.filter(function (n) { return n.routePath !== here; });
    if (!pool.length) { print('nowhere new to go', 'dim'); return; }
    var pick = pool[Math.floor(Math.random() * pool.length)];
    print('roll → ' + (pick.name || pick.routePath) + ' (' + pick.routePath + ')', 'dim');
    setTimeout(function () { window.location.href = pick.routePath; }, 280);
  };

  COMMANDS.lyric = function () {
    print('fetching lyric ...', 'dim');
    fetchLyric().then(function (lines) {
      (lines || []).forEach(function (l) {
        if (l.indexOf('│') === 0) {
          printHtml('<span class="term-quote">│</span>' + escapeHtml(l.slice(1)));
        } else if (l.indexOf('—') === 0) {
          print(l, 'dim');
        } else {
          print(l);
        }
      });
    });
  };

  COMMANDS.theme = function (args) {
    var t = (args[0] || '').toLowerCase();
    var themes = window.PHOSPHOR_THEMES || ['green', 'amber'];
    if (themes.indexOf(t) < 0) {
      print('theme: usage: theme <' + themes.join('|') + '>', 'err');
      return;
    }
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('phosphorTheme', t); } catch (e) {}
    document.querySelectorAll('.phosphor-toggle .theme-opt').forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.theme === t ? 'true' : 'false');
    });
    print('theme → ' + t, 'dim');
  };

  COMMANDS.whoami = function () {
    print('hunter — electrical engineer & computer scientist (' +
      (SITE_LOCATION.city || 'Washington, D.C.') + ')');
  };

  COMMANDS.echo = function (args) { print(args.join(' ')); };

  COMMANDS.date = function () { print(new Date().toString()); };

  COMMANDS.uptime = function () {
    var s = Math.floor((Date.now() - bootTime) / 1000);
    var m = Math.floor(s / 60), h = Math.floor(m / 60);
    print('session up ' + (h ? (h + 'h ') : '') + (m % 60) + 'm ' + (s % 60) + 's');
  };

  COMMANDS.history = function () {
    if (!hist.length) { print('(no history yet)', 'dim'); return; }
    hist.forEach(function (c, i) {
      print('  ' + String(i + 1).padStart(3, ' ') + '  ' + c);
    });
  };

  COMMANDS.clear = function () { output.innerHTML = ''; };

  COMMANDS.doom = function () {
    if (!window.TerminalDoom || typeof window.TerminalDoom.start !== 'function') {
      print('doom: module not loaded', 'err');
      return;
    }
    print('launching DOOM — click the frame to capture input, ✕/Esc to quit', 'dim');
    print('');
    printHtml('<span class="term-dir">controls</span>');
    printHtml('  <span class="term-dir">W</span> / <span class="term-dir">A</span> / <span class="term-dir">S</span> / <span class="term-dir">D</span>     <span class="dim">move</span>');
    printHtml('  <span class="term-dir">mouse</span>             <span class="dim">aim</span>');
    printHtml('  <span class="term-dir">click</span>             <span class="dim">shoot</span>');
    printHtml('  <span class="term-dir">esc</span> / <span class="term-dir">✕</span>         <span class="dim">quit</span>');
    print('');
    mode = 'game';
    input.blur();
    window.TerminalDoom.start(output, function () {
      mode = 'shell';
      print('— exit doom —', 'dim');
      input.focus();
    });
  };

  COMMANDS.sl = function () {
    if (!window.TerminalSL) { print('sl: command not found. did you mean `ls`?', 'err'); return; }
    mode = 'game';
    input.blur();
    window.TerminalSL.run(output, function () {
      mode = 'shell';
      input.focus({ preventScroll: true });
    });
  };

  COMMANDS.exit = function () {
    print('logout', 'dim');
    print('...just kidding. there is no leaving. try `home` or `random`.', 'dim');
  };
  COMMANDS.logout = COMMANDS.exit;

  COMMANDS.sudo = function (args) {
    if (!args.length) { print('usage: sudo <command>', 'err'); return; }
    print('[sudo] password for visitor: ', 'dim');
    print('visitor is not in the sudoers file. this incident will be reported.', 'err');
  };

  /* ---- interactive prompts (used by `contact`) --------------------- */
  /* ask() swaps the shell prompt for a question; the next line typed goes
     to the callback instead of the shell. Ctrl+C or Esc cancels. */
  var promptEl = form.querySelector('.terminal-prompt');
  var shellPromptHtml = promptEl ? promptEl.innerHTML : '';
  var pendingAsk = null;

  function ask(label, cb) {
    mode = 'ask';
    pendingAsk = { label: label, cb: cb };
    if (promptEl) promptEl.innerHTML = '<span class="term-user">' + escapeHtml(label) + '</span>';
  }

  function endAsk() {
    mode = 'shell';
    pendingAsk = null;
    if (promptEl) promptEl.innerHTML = shellPromptHtml;
    if (cwdEl && promptEl) {
      cwdEl = promptEl.querySelector('#terminal-cwd') || cwdEl;
      cwdEl.textContent = cwd.display;
    }
  }

  function answer(value) {
    var a = pendingAsk;
    printHtml('<span class="term-user">' + escapeHtml(a.label) + '</span> ' + escapeHtml(value), 'cmd');
    a.cb(value);
  }

  function cancelAsk() {
    if (mode !== 'ask') return;
    print('^C', 'dim');
    print('cancelled. nothing was sent.', 'dim');
    endAsk();
  }

  COMMANDS.contact = function () {
    var draft = {};
    var EMAIL = /^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/;
    print('send hunter a message. ctrl+c cancels at any point.', 'dim');
    print('(prefer a form? `open about` and scroll to contact.)', 'dim');

    function askName() {
      ask('name:', function (v) {
        v = v.trim();
        if (!v) { print('a name, please.', 'err'); return askName(); }
        draft.name = v.slice(0, 100);
        askEmail();
      });
    }
    function askEmail() {
      ask('email:', function (v) {
        v = v.trim();
        if (!EMAIL.test(v)) { print('that does not look like an email address.', 'err'); return askEmail(); }
        draft.email = v.slice(0, 200);
        askMessage();
      });
    }
    function askMessage() {
      ask('message:', function (v) {
        v = v.trim();
        if (!v) { print('the message is empty.', 'err'); return askMessage(); }
        draft.message = v.slice(0, 5000);
        askConfirm();
      });
    }
    function askConfirm() {
      ask('send? [y/n]', function (v) {
        if (!/^y(es)?$/i.test(v.trim())) {
          print('not sent.', 'dim');
          endAsk();
          return;
        }
        endAsk();
        send();
      });
    }
    function send() {
      var body = new FormData();
      body.append('name', draft.name);
      body.append('email', draft.email);
      body.append('message', draft.message);
      var tokenMeta = document.querySelector('meta[name="contact-token"]');
      body.append('token', tokenMeta ? tokenMeta.content : '');
      print('sending ...', 'dim');
      mode = 'game';            // hold input until the server answers
      fetch('/contact', { method: 'POST', body: body, headers: { Accept: 'application/json' } })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (d) {
            if (r.ok && d.status === 'sent') print("sent. thanks, I'll get back to you at " + draft.email + '.');
            else print('contact: ' + (d.error || 'something went wrong. try again later.'), 'err');
          });
        })
        .catch(function () { print('contact: could not reach the server.', 'err'); })
        .then(function () { mode = 'shell'; input.focus({ preventScroll: true }); });
    }
    askName();
  };
  COMMANDS.email = COMMANDS.contact;
  COMMANDS.mail = COMMANDS.contact;

  /* `ssh` opens an external project link in a new tab. It only works
     inside a project directory (a node under personal/ or academic/
     that has .links populated). */
  function isProjectNode(node) {
    if (!node || !node.links) return false;
    var p = node.parent;
    return !!(p && (p.name === 'personal' || p.name === 'academic'));
  }

  /* A lab game by terminal name, from lab/ or as a path like lab/sort. */
  function findGame(arg) {
    if (!arg) return null;
    var node = resolve(arg) || resolve('/lab/' + arg.replace(/^\/?(lab\/)?/, ''));
    return node && node.game ? node : null;
  }

  function launchGame(node) {
    if (typeof window.labOpen === 'function') {
      print('ssh ' + node.name + ' → fullscreen (esc to exit)', 'dim');
      window.labOpen(node.game);
      return;
    }
    print('ssh ' + node.name + ' → /lab ...', 'dim');
    setTimeout(function () { window.location.href = '/lab/' + node.game + '#play=' + node.game; }, 220);
  }

  COMMANDS.ssh = function (args) {
    var game = findGame(args[0]);
    if (game) { launchGame(game); return; }
    if (cwd.name === 'lab' && cwd.parent === fs) {
      print(args[0] ? 'ssh: no game called `' + args[0] + '`' : 'ssh: which game? try `ls`', 'err');
      print('     games: ' + LAB_GAMES.map(function (g) { return g[0]; }).join(', '), 'dim');
      return;
    }
    if (!isProjectNode(cwd)) {
      print('ssh: only available inside a project directory.', 'err');
      print('     try `cd personal/<project>` or `cd academic/<project>` first,', 'dim');
      print('     or `ssh <game>` for a lab game (`ls lab` to list them).', 'dim');
      return;
    }
    var links = cwd.links || {};
    var available = Object.keys(links).filter(function (k) { return links[k]; });
    if (!available.length) {
      print('ssh: no external links for ' + cwd.name, 'err');
      return;
    }

    var which = (args[0] || '').toLowerCase();
    var target;
    if (which) {
      target = links[which];
      if (!target) {
        print('ssh: no `' + which + '` link for ' + cwd.name, 'err');
        print('     available: ' + available.join(', '), 'dim');
        return;
      }
    } else {
      // priority: live > github > video > download
      var order = ['live', 'github', 'video', 'download'];
      for (var i = 0; i < order.length; i++) {
        if (links[order[i]]) { which = order[i]; target = links[which]; break; }
      }
    }

    print('ssh ' + which + ' → ' + target, 'dim');
    window.open(target, '_blank', 'noopener,noreferrer');
  };

  /* ---- parse + run ------------------------------------------------- */
  function run(line) {
    var trimmed = line.trim();
    echo(line);
    if (!trimmed) return;

    hist.push(trimmed);
    histIdx = hist.length;

    var parts = trimmed.split(/\s+/);
    var cmd   = parts[0];
    var args  = parts.slice(1);

    var fn = COMMANDS[cmd];
    if (typeof fn === 'function') {
      try { fn(args); }
      catch (e) { print(cmd + ': ' + (e && e.message || 'error'), 'err'); }
    } else {
      print(cmd + ': command not found. try `help`', 'err');
    }
  }

  /* ---- tab completion --------------------------------------------- */
  /* For path-aware completion (cd/ls/open/go/cat), only complete the
     final segment of the path against the children of the directory
     that segment lives in. */
  function pathCompletion(cmd, token) {
    var hadSlash = token.indexOf('/') !== -1;
    var lastSlash = token.lastIndexOf('/');
    var dirPart  = hadSlash ? token.substring(0, lastSlash + 1) : '';
    var leafPart = hadSlash ? token.substring(lastSlash + 1)    : token;

    // figure out the directory we should list against
    var base;
    if (token.charAt(0) === '/') {
      base = fs;
    } else if (!hadSlash) {
      base = cwd;
    } else {
      // walk the dirPart from cwd (or root if absolute already handled)
      base = resolve(dirPart) || null;
    }
    if (!base || base.kind !== 'dir') return { matches: [], replaceFrom: 0, prefix: leafPart };

    var pool;
    if (cmd === 'cat') {
      // files in this dir + (if we're not already at root) files in root
      var cwdFiles = Object.keys(base.children).filter(function (k) { return base.children[k].kind === 'file'; });
      var rootFiles = base === fs ? [] : Object.keys(fs.children).filter(function (k) { return fs.children[k].kind === 'file'; });
      pool = cwdFiles.concat(rootFiles.filter(function (k) { return cwdFiles.indexOf(k) === -1; }));
    } else {
      pool = Object.keys(base.children);
      // virtual entries
      pool.push('..');
      if (base === fs) pool.push('~', '/');
    }

    var matches = pool.filter(function (p) { return p.indexOf(leafPart) === 0; });
    return { matches: matches, replaceFrom: hadSlash ? (dirPart.length) : 0, prefix: leafPart, dirPart: dirPart };
  }

  function complete(value) {
    var endsWithSpace = /\s$/.test(value);
    var tokens = value.split(/\s+/).filter(Boolean);

    if (tokens.length === 0 || (tokens.length === 1 && !endsWithSpace)) {
      var prefix = tokens[0] || '';
      var matches = Object.keys(COMMANDS).filter(function (c) { return c.indexOf(prefix) === 0; });
      return { prefix: prefix, matches: matches, replaceFrom: 0, mode: 'cmd' };
    }

    var cmd    = tokens[0];
    var token  = endsWithSpace ? '' : tokens[tokens.length - 1];
    var argStart = endsWithSpace ? value.length : value.lastIndexOf(token);

    if (cmd === 'cd' || cmd === 'ls' || cmd === 'open' || cmd === 'go' || cmd === 'cat') {
      var pc = pathCompletion(cmd, token);
      return {
        prefix: pc.prefix,
        matches: pc.matches,
        replaceFrom: argStart + (pc.dirPart ? pc.dirPart.length : 0),
        mode: 'path'
      };
    }
    if (cmd === 'theme') {
      var themePool = window.PHOSPHOR_THEMES || ['green', 'amber'];
      return {
        prefix: token,
        matches: themePool.filter(function (p) { return p.indexOf(token) === 0; }),
        replaceFrom: argStart,
        mode: 'arg'
      };
    }
    if (cmd === 'ssh') {
      var sshPool = (isProjectNode(cwd) && cwd.links)
        ? Object.keys(cwd.links).filter(function (k) { return cwd.links[k]; })
        : LAB_GAMES.map(function (g) { return g[0]; });
      return {
        prefix: token,
        matches: sshPool.filter(function (p) { return p.indexOf(token) === 0; }),
        replaceFrom: argStart,
        mode: 'arg'
      };
    }
    return { prefix: token, matches: [], replaceFrom: argStart, mode: 'none' };
  }

  function commonPrefix(strings) {
    if (!strings.length) return '';
    var p = strings[0];
    for (var i = 1; i < strings.length; i++) {
      while (strings[i].indexOf(p) !== 0) {
        p = p.slice(0, -1);
        if (!p) return '';
      }
    }
    return p;
  }

  function applyCompletion(value) {
    var c = complete(value);
    if (!c.matches.length) return value;

    if (c.matches.length === 1) {
      // dirs get a trailing '/', files/commands a trailing ' '
      var match = c.matches[0];
      var suffix = ' ';
      if (c.mode === 'path') {
        // figure out if it's a dir at the current base
        var base = (function () {
          var token = value.substring(c.replaceFrom - (c.prefix.length === 0 ? 0 : c.prefix.length));
          // crude: just check cwd then fs root
          var n = cwd.children[match] || fs.children[match];
          return n;
        })();
        if (base && base.kind === 'dir') suffix = '/';
      }
      return value.substring(0, c.replaceFrom) + match + suffix;
    }

    var cp = commonPrefix(c.matches);
    if (cp.length > c.prefix.length) {
      return value.substring(0, c.replaceFrom) + cp;
    }

    echo(value);
    print(c.matches.join('   '), 'dim');
    return value;
  }

  /* ---- key + form handling ---------------------------------------- */
  input.addEventListener('keydown', function (e) {
    if (mode === 'game') return;

    if ((e.key === 'c' || e.key === 'C') && e.ctrlKey && !e.metaKey &&
        input.selectionStart === input.selectionEnd) {
      // ctrl+c with nothing selected: cancel, like a real shell
      e.preventDefault();
      if (mode === 'ask') { input.value = ''; cancelAsk(); return; }
      echo(input.value + '^C');
      input.value = '';
      return;
    }
    if (mode === 'ask') {
      if (e.key === 'Escape') { e.preventDefault(); input.value = ''; cancelAsk(); }
      if (e.key === 'Tab') e.preventDefault();
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      input.value = applyCompletion(input.value);
      return;
    }
    if (e.key === 'ArrowUp') {
      if (!hist.length) return;
      e.preventDefault();
      histIdx = Math.max(0, histIdx - 1);
      input.value = hist[histIdx] || '';
      requestAnimationFrame(function () {
        input.setSelectionRange(input.value.length, input.value.length);
      });
      return;
    }
    if (e.key === 'ArrowDown') {
      if (!hist.length) return;
      e.preventDefault();
      histIdx = Math.min(hist.length, histIdx + 1);
      input.value = histIdx >= hist.length ? '' : (hist[histIdx] || '');
      return;
    }
    if ((e.key === 'l' || e.key === 'L') && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      COMMANDS.clear();
      return;
    }
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (mode === 'game') return;
    var value = input.value;
    input.value = '';
    if (mode === 'ask') { answer(value); return; }
    run(value);
  });

  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      if (mode === 'shell') { COMMANDS.clear(); input.focus(); }
    });
  }

  root.addEventListener('click', function (e) {
    if (mode === 'game') return;
    var tag = e.target && e.target.tagName;
    if (tag === 'A' || tag === 'BUTTON' || tag === 'INPUT') return;
    input.focus();
  });

  /* ---- global Tab keybind — focuses terminal input from anywhere -- */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab') return;
    if (mode !== 'shell') return;

    var active = document.activeElement;
    if (active === input) return; // already in the terminal — let tab-complete handle it
    // Don't steal Tab from other text inputs / textareas / contenteditable
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable)) {
      return;
    }
    e.preventDefault();
    // Focus without the browser's own jump, then let expand() grow the
    // terminal and scroll to the input once it has its final size.
    input.focus({ preventScroll: true });
    expand();
  });

  /* ---- boot -------------------------------------------------------- */
  /* Start in the directory that matches the page you're on. The home
     page (and anything without a matching route) gets the root prompt. */
  var startNode = nodeForPath(window.location.pathname) || fs;
  setCwd(startNode);
  print('hunter@local — pseudo-terminal v1.0', 'dim');
  print('type `help` for commands · `doom` to play Doom `random` to wander', 'dim');
  print('tip: press TAB anywhere on the page to jump back to this prompt', 'dim');
  if (startNode !== fs) {
    printHtml('cwd set to <span class="term-cwd">' + escapeHtml(startNode.display) +
              '</span> to match this page · <span class="term-dir">cd /</span> for root', 'dim');
  }
  print('');

  /* ---- compact until used ----------------------------------------- */
  /* The terminal starts a few lines tall and grows once someone clicks
     into it, runs a command, or the home-page demo plays. It stays grown. */
  // How far to scroll so the prompt is on screen: on down to the footer
  // (shortcuts, copyright, GitHub) when both fit, else input at the bottom.
  // 0 when nothing needs to move.
  function promptScrollDelta() {
    var r = form.getBoundingClientRect();
    var vh = window.innerHeight;
    var foot = document.querySelector('.footer-bottom');
    var f = foot && foot.getBoundingClientRect();
    var GAP = 16;
    if (f && f.bottom - r.top <= vh - GAP) {
      return (f.bottom > vh - GAP || r.top < 0) ? f.bottom - (vh - GAP) : 0;
    }
    if (r.bottom > vh) return r.bottom - vh;
    if (r.top < 0) return r.top;
    return 0;
  }

  // Growing pushes the input line down. Rather than scroll once before and
  // once after the height transition (a visible bump), ease toward the target
  // every frame while the terminal grows, so it's one continuous motion.
  var followUntil = 0, following = false;
  function followPrompt(ms) {
    followUntil = Math.max(followUntil, performance.now() + ms);
    if (following) return;
    following = true;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var hardStop = performance.now() + 1500;
    var stop = function () {
      following = false;
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchstart', stop);
    };
    // the visitor scrolling themselves wins
    window.addEventListener('wheel', stop, { passive: true });
    window.addEventListener('touchstart', stop, { passive: true });
    (function frame() {
      if (!following) return;
      var d = promptScrollDelta();
      var before = window.scrollY;
      if (Math.abs(d) >= 1) {
        var step = reduce ? d : d * 0.18;
        if (Math.abs(step) < 1) step = d > 0 ? 1 : -1;
        window.scrollTo({ top: before + step, behavior: 'instant' });
      }
      var now = performance.now();
      var stuck = Math.abs(d) >= 1 && window.scrollY === before;  // hit the page end
      if (now < hardStop && !stuck && (now < followUntil || Math.abs(d) >= 1)) {
        requestAnimationFrame(frame);
      } else {
        stop();
      }
    })();
  }
  function expand() {
    if (root.classList.contains('is-expanded')) { followPrompt(0); return; }
    root.classList.add('is-expanded');
    followPrompt(400);   // covers the 0.25s height transition
  }
  root.addEventListener('focusin', expand);
  form.addEventListener('submit', expand);

  /* ---- home-page demo ---------------------------------------------- */
  /* The first time the terminal scrolls into view on the home page (once a
     session), type one command into it so visitors can see it's real. It
     never takes focus, and stops if the visitor starts typing first. */
  (function demo() {
    var DEMO = 'help';
    if (window.location.pathname !== '/') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    try { if (sessionStorage.getItem('termDemoShown')) return; } catch (e) { return; }
    if (!('IntersectionObserver' in window)) return;

    var cancelled = false;
    input.addEventListener('keydown', function () { cancelled = true; }, { once: true });

    var obs = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      obs.disconnect();
      try { sessionStorage.setItem('termDemoShown', '1'); } catch (e) {}
      var i = 0;
      setTimeout(function type() {
        if (cancelled || mode !== 'shell') { input.value = ''; return; }
        if (i < DEMO.length) {
          input.value = DEMO.slice(0, ++i);
          setTimeout(type, 70 + Math.random() * 60);
          return;
        }
        setTimeout(function () {
          if (cancelled) return;
          input.value = '';
          expand();
          run(DEMO);
        }, 350);
      }, 500);
    }, { threshold: 0.6 });
    obs.observe(root);
  })();
})();
