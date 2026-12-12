/* Home page "now building" line: the project whose repo was pushed most
 * recently and its latest commit, from the cached /api/now-building.
 * Stays hidden if GitHub can't be reached.
 */
(function () {
  'use strict';

  var box = document.querySelector('[data-now-building]');
  if (!box) return;

  function ago(iso) {
    var s = (Date.now() - new Date(iso).getTime()) / 1000;
    var units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
    for (var i = 0; i < units.length; i++) {
      var n = Math.floor(s / units[i][1]);
      if (n >= 1) return n + ' ' + units[i][0] + (n === 1 ? '' : 's') + ' ago';
    }
    return 'just now';
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  fetch('/api/now-building')
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) {
      box.appendChild(el('span', 'hero-now-dot'));
      box.appendChild(el('span', 'hero-now-label', 'now building '));

      var project = el('a', 'hero-now-project', d.projectTitle + (d.repoLabel ? ' (' + d.repoLabel + ')' : ''));
      project.href = d.projectUrl;
      box.appendChild(project);

      if (d.message) {
        box.appendChild(el('span', 'hero-now-sep', ' · '));
        var msg = el('a', 'hero-now-commit', d.message);
        msg.href = d.commitUrl;
        msg.target = '_blank';
        msg.rel = 'noopener noreferrer';
        box.appendChild(msg);
      }
      if (d.date) {
        box.appendChild(el('span', 'hero-now-sep', ' · '));
        var when = el('span', 'hero-now-when', ago(d.date));
        when.title = new Date(d.date).toLocaleString();
        box.appendChild(when);
      }
      box.hidden = false;
    })
    .catch(function () { box.hidden = true; });
})();
