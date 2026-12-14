/* Terminal-style keyboard shortcuts.
 *
 *   g h  home          g p  personal      g a  academic
 *   g t  timeline      g l  lab           g b  about
 *   t    cycle phosphor color (window.PHOSPHOR_THEMES, set in base.html)
 *   ?    show this list            esc  close it
 *
 * Shortcuts only fire when nothing that takes keys has focus: not in a text
 * field, the pseudo-terminal, or a focused interactive figure (the chess
 * board, calculator and lab models handle their own keys).
 */
(function () {
  'use strict';

  var ROUTES = {
    h: '/',
    p: '/projects/personal',
    a: '/projects/academic',
    t: '/timeline',
    l: '/lab',
    b: '/about'
  };

  var HELP = [
    ['g h', 'home'],
    ['g p', 'personal projects'],
    ['g a', 'academic projects'],
    ['g t', 'project timeline'],
    ['g l', 'lab'],
    ['g b', 'about'],
    ['t', 'cycle phosphor color'],
    ['?', 'this list'],
    ['esc', 'close']
  ];

  var pendingG = false;
  var gTimer = null;
  var overlay = null;

  function ignoreTarget(el) {
    if (!el || el === document.body || el === document.documentElement) return false;
    if (el.isContentEditable) return true;
    var tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    // Links and buttons are fine: they only care about Enter / Space.
    if (tag === 'A' || tag === 'BUTTON') return false;
    // Anything else that took focus (a figure root with tabindex, a canvas,
    // the terminal) handles its own keys.
    return true;
  }

  function buildOverlay() {
    overlay = document.createElement('div');
    overlay.className = 'shortcut-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Keyboard shortcuts');
    overlay.hidden = true;

    var panel = document.createElement('div');
    panel.className = 'shortcut-panel';
    var title = document.createElement('p');
    title.className = 'shortcut-title';
    title.textContent = '$ man shortcuts';
    panel.appendChild(title);

    var list = document.createElement('dl');
    list.className = 'shortcut-list';
    HELP.forEach(function (row) {
      var dt = document.createElement('dt');
      row[0].split(' ').forEach(function (k) {
        var kbd = document.createElement('kbd');
        kbd.textContent = k;
        dt.appendChild(kbd);
      });
      var dd = document.createElement('dd');
      dd.textContent = row[1];
      list.appendChild(dt);
      list.appendChild(dd);
    });
    panel.appendChild(list);

    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'shortcut-close';
    close.textContent = '[ close ]';
    close.addEventListener('click', hide);
    panel.appendChild(close);

    overlay.appendChild(panel);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) hide();
    });
    document.body.appendChild(overlay);
  }

  function show() {
    if (!overlay) buildOverlay();
    overlay.hidden = false;
    overlay.querySelector('.shortcut-close').focus();
  }

  function hide() {
    if (overlay) overlay.hidden = true;
  }

  function toggleTheme() {
    var themes = window.PHOSPHOR_THEMES || ['green', 'amber'];
    var i = themes.indexOf(document.documentElement.getAttribute('data-theme'));
    var next = themes[(i + 1) % themes.length];
    var btn = document.querySelector('.phosphor-toggle .theme-opt[data-theme="' + next + '"]');
    if (btn) {
      btn.click();
    } else {
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('phosphorTheme', next); } catch (e) {}
    }
  }

  document.addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.key === 'Escape' && overlay && !overlay.hidden) {
      hide();
      return;
    }
    if (ignoreTarget(e.target)) return;

    var key = e.key;

    if (pendingG) {
      pendingG = false;
      clearTimeout(gTimer);
      var route = ROUTES[key.toLowerCase()];
      if (route) {
        e.preventDefault();
        if (window.location.pathname !== route) window.location.href = route;
      }
      return;
    }

    if (key === 'g') {
      pendingG = true;
      gTimer = setTimeout(function () { pendingG = false; }, 1200);
      return;
    }
    if (key === '?') {
      e.preventDefault();
      if (overlay && !overlay.hidden) hide();
      else show();
      return;
    }
    if (key === 't') {
      e.preventDefault();
      toggleTheme();
    }
  });
})();
