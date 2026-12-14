/* Shared Lichess game embed, used by the project page (Clarice) and the
 * About page's Lichess card. Draws the game in a window frame like the
 * portrait / anatomy boxes, with the board coloured to match the site's
 * phosphor theme, and recolours it when the theme changes.
 */
(function () {
  'use strict';

  // site theme -> Lichess board theme
  var BOARDS = { green: 'green', amber: 'brown', crimson: 'leather', magenta: 'pink',
                 violet: 'purple', cyan: 'blue', white: 'grey' };

  function boardTheme() {
    return BOARDS[document.documentElement.getAttribute('data-theme')] || 'brown';
  }

  function embedUrl(gameId) {
    return 'https://lichess.org/embed/game/' + gameId + '?theme=' + boardTheme() + '&bg=dark';
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  /* opts.label: text on the right of the title bar (e.g. "rapid · loss") */
  window.renderLichessGame = function (container, gameId, opts) {
    if (!container || !/^[A-Za-z0-9]{8}$/.test(gameId || '')) return false;
    opts = opts || {};

    var frame = el('figure', 'lichess-frame');
    var bar = el('figcaption', 'portrait-bar');
    bar.appendChild(el('span', 'portrait-dots', '● ● ●'));
    var file = el('a', 'portrait-file', 'lichess/' + gameId + '.pgn');
    file.href = 'https://lichess.org/' + gameId;
    file.target = '_blank';
    file.rel = 'noopener noreferrer';
    bar.appendChild(file);
    if (opts.label) bar.appendChild(el('span', 'portrait-visits', opts.label));
    frame.appendChild(bar);

    var iframe = el('iframe', 'lichess-frame-board');
    iframe.src = embedUrl(gameId);
    iframe.title = 'Lichess game ' + gameId;
    iframe.loading = 'lazy';
    iframe.setAttribute('allowtransparency', 'true');
    iframe.setAttribute('data-lichess-game', gameId);
    frame.appendChild(iframe);

    container.textContent = '';
    container.appendChild(frame);
    return true;
  };

  // recolour every embedded board when the site theme changes
  new MutationObserver(function () {
    var boards = document.querySelectorAll('iframe[data-lichess-game]');
    for (var i = 0; i < boards.length; i++) {
      var url = embedUrl(boards[i].getAttribute('data-lichess-game'));
      if (boards[i].src !== url) boards[i].src = url;
    }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
})();
