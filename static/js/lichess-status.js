/* Live status for Lichess bots (projects with "lichessUser").
 *
 * Fills every [data-lichess-status="<user>"] element from the cached
 * /api/lichess-status endpoint. Compact elements (project cards) get just an
 * online/offline dot; ones marked data-lichess-detail also get the latest
 * result, e.g. "won vs H-Bombmxpwr · rapid · 2026-02-11".
 */
(function () {
  'use strict';

  var els = document.querySelectorAll('[data-lichess-status]');
  if (!els.length) return;

  var RESULT = { win: 'won', loss: 'lost', draw: 'drew', playing: 'playing' };
  var byUser = {};
  Array.prototype.forEach.call(els, function (el) {
    var user = el.getAttribute('data-lichess-status');
    (byUser[user] = byUser[user] || []).push(el);
  });

  function render(el, data) {
    el.textContent = '';
    var state = data.playing ? 'playing' : (data.online ? 'online' : 'offline');
    el.classList.add('is-' + state);

    var dot = document.createElement('span');
    dot.className = 'lichess-dot';
    dot.setAttribute('aria-hidden', 'true');
    el.appendChild(dot);

    var label = document.createElement('span');
    label.className = 'lichess-state';
    label.textContent = state === 'playing' ? 'in a game now' : state;
    el.appendChild(label);
    el.title = 'Bot is ' + label.textContent + ' on Lichess';

    var game = data.lastGame;
    if (!el.hasAttribute('data-lichess-detail') || !game) return;

    var sep = document.createElement('span');
    sep.className = 'lichess-sep';
    sep.textContent = ' · last game: ';
    el.appendChild(sep);

    var link = document.createElement('a');
    link.href = game.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className = 'lichess-result is-' + game.result;
    link.textContent = (RESULT[game.result] || game.result) + ' vs ' + game.opponent;
    el.appendChild(link);

    var meta = [game.speed, game.endedAt].filter(Boolean).join(' · ');
    if (meta) {
      var m = document.createElement('span');
      m.className = 'lichess-meta';
      m.textContent = ' · ' + meta;
      el.appendChild(m);
    }
  }

  Object.keys(byUser).forEach(function (user) {
    fetch('/api/lichess-status/' + encodeURIComponent(user))
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (data) {
        byUser[user].forEach(function (el) { render(el, data); el.hidden = false; });
      })
      .catch(function () {
        byUser[user].forEach(function (el) { el.hidden = true; });
      });
  });
})();
