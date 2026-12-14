/* About page: types the intro's terminal commands, then fills the live stats
 * strip and the Lichess / Letterboxd cards from the cached /api/about-live.
 * Anything whose source is down stays hidden, so there are no empty boxes.
 */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- intro: type each command, then reveal the output under it ---- */
  var term = document.querySelector('[data-about-term]');
  if (term && !reduceMotion) {
    var steps = Array.prototype.slice.call(term.children);
    var typed = term.querySelectorAll('[data-type]');
    var texts = Array.prototype.map.call(typed, function (el) { return el.textContent; });
    Array.prototype.forEach.call(typed, function (el) { el.textContent = ''; });
    term.classList.add('is-typing');

    var i = 0;
    (function next() {
      if (i >= steps.length) { term.classList.remove('is-typing'); return; }
      var step = steps[i++];
      var target = step.querySelector('[data-type]');
      if (!target) {
        step.classList.add('is-shown');
        setTimeout(next, 140);
        return;
      }
      step.classList.add('is-shown');
      var text = texts[Array.prototype.indexOf.call(typed, target)];
      var n = 0;
      (function type() {
        target.textContent = text.slice(0, ++n);
        if (n < text.length) setTimeout(type, 55 + Math.random() * 45);
        else setTimeout(next, 260);
      })();
    })();
  }

  /* ---- live data ---- */
  var strip = document.querySelector('[data-about-live]');
  if (!strip) return;

  function ago(iso) {
    var s = (Date.now() - new Date(iso).getTime()) / 1000;
    var units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
    for (var k = 0; k < units.length; k++) {
      var c = Math.floor(s / units[k][1]);
      if (c >= 1) return c + ' ' + units[k][0] + (c === 1 ? '' : 's') + ' ago';
    }
    return 'just now';
  }

  /* compact form for the narrow stat cells: 15m ago, 3h ago, 2d ago */
  function agoShort(iso) {
    var s = (Date.now() - new Date(iso).getTime()) / 1000;
    var units = [['y', 31536000], ['mo', 2592000], ['w', 604800], ['d', 86400], ['h', 3600], ['m', 60]];
    for (var k = 0; k < units.length; k++) {
      var c = Math.floor(s / units[k][1]);
      if (c >= 1) return c + units[k][0] + ' ago';
    }
    return 'just now';
  }

  function stars(rating) {
    if (rating == null) return '';
    var full = Math.floor(rating);
    return new Array(full + 1).join('★') + (rating - full >= 0.5 ? '½' : '');
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function stat(name, value, sub) {
    var box = strip.querySelector('[data-live="' + name + '"]');
    if (!box || value == null) return;
    box.querySelector('dd').textContent = value;
    var subEl = box.querySelector('.about-stat-sub');
    if (subEl && sub) subEl.textContent = sub;
    box.hidden = false;
  }

  function fillLichess(li) {
    stat('rating', li.rating, li.speed);
    var card = document.querySelector('[data-live="lichess"]');
    if (!card || li.rating == null) return;
    if (li.rapid != null) {
      card.querySelector('[data-f="rapid"]').textContent = li.rapid;
      card.querySelector('[data-f="rapid-wrap"]').hidden = false;
    }
    if (li.speed !== 'rapid' || li.rapid == null) {  // most-played speed, unless it's rapid
      card.querySelector('[data-f="rating"]').textContent = li.rating;
      card.querySelector('[data-f="speed"]').textContent = li.speed || '';
      card.querySelector('[data-f="main-wrap"]').hidden = false;
    }
    card.querySelector('[data-f="games"]').textContent = (li.games || 0).toLocaleString();
    var last = li.lastGame;
    var lastEl = card.querySelector('[data-f="last"]');
    if (last) {
      lastEl.appendChild(el('span', 'about-lichess-label', 'last rapid game '));
      lastEl.appendChild(el('span', 'about-result about-result-' + last.result, last.result));
      lastEl.appendChild(document.createTextNode(
        ' vs ' + last.opponent + (last.opponentRating ? ' (' + last.opponentRating + ')' : '') +
        (last.date ? ' · ' + ago(last.date) : '')));
      var embed = card.querySelector('[data-f="embed"]');
      if (window.renderLichessGame && window.renderLichessGame(embed, last.id, { label: 'rapid · ' + last.result })) embed.hidden = false;
    }
    card.hidden = false;
  }

  function fillLetterboxd(lb) {
    stat('films', lb.monthCount);
    var card = document.querySelector('[data-live="letterboxd"]');
    if (!card || !lb.reviews || !lb.reviews.length) return;
    var list = card.querySelector('[data-f="films"]');
    lb.reviews.forEach(function (r) {
      var a = el('a', 'about-film');
      a.href = r.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      if (r.poster && /^https:\/\//.test(r.poster)) {
        var img = el('img', 'about-film-poster');
        img.src = r.poster;
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        a.appendChild(img);
      }
      a.appendChild(el('span', 'about-film-title', r.title));
      var meta = el('span', 'about-film-meta', r.year || '');
      if (r.rating != null) meta.appendChild(el('span', 'about-film-stars', ' ' + stars(r.rating)));
      a.appendChild(meta);
      var li = el('li');
      li.appendChild(a);
      list.appendChild(li);
    });
    card.hidden = false;
  }

  function fillContributions(c) {
    var card = document.querySelector('[data-live="contributions"]');
    if (!card || !c.weeks || !c.weeks.length) return;
    card.querySelector('[data-f="total"]').textContent = (c.total || 0).toLocaleString();
    card.querySelector('[data-f="current"]').textContent = c.currentStreak || 0;
    card.querySelector('[data-f="longest"]').textContent = c.longestStreak || 0;

    var grid = card.querySelector('[data-f="grid"]');
    grid.setAttribute('aria-label', c.total + ' GitHub contributions in the last year');
    // The first week can start mid-week; pad it so every column is Sun..Sat.
    var firstDow = new Date(c.weeks[0][0].date + 'T00:00:00Z').getUTCDay();
    var frag = document.createDocumentFragment();
    for (var p = 0; p < firstDow; p++) frag.appendChild(el('i', 'about-contrib-cell is-pad'));
    c.weeks.forEach(function (week) {
      week.forEach(function (day) {
        var cell = el('i', 'about-contrib-cell');
        cell.setAttribute('data-level', day.level);
        cell.title = day.count + ' contribution' + (day.count === 1 ? '' : 's') + ' on ' + day.date;
        frag.appendChild(cell);
      });
    });
    grid.appendChild(frag);
    card.hidden = false;
  }

  fetch(strip.getAttribute('data-about-live-url'))
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) {
      if (d.github) {
        stat('repos', d.github.publicRepos);
        if (d.github.lastPush) stat('push', agoShort(d.github.lastPush), d.github.lastRepo);
      }
      if (d.contributions) fillContributions(d.contributions);
      if (d.lichess) fillLichess(d.lichess);
      if (d.letterboxd) fillLetterboxd(d.letterboxd);
    })
    .catch(function () { /* live parts stay hidden */ });
})();
