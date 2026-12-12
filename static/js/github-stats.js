/* Repo stats on project pages: fills [data-github-repo="owner/repo"] from the
 * cached /api/github-stats endpoint. Shows the latest commit, stars, forks and
 * a language bar. Stays hidden if GitHub can't be reached.
 */
(function () {
  'use strict';

  var LANG_COLORS = {
    'Python': '#3572A5', 'JavaScript': '#f1e05a', 'TypeScript': '#3178c6',
    'HTML': '#e34c26', 'CSS': '#563d7c', 'Swift': '#F05138', 'C++': '#f34b7d',
    'C': '#555555', 'Java': '#b07219', 'Jupyter Notebook': '#DA5B0B',
    'SystemVerilog': '#DAE1C2', 'Verilog': '#b2b7f8', 'MATLAB': '#e16737',
    'Shell': '#89e051', 'Kotlin': '#A97BFF', 'Dockerfile': '#384d54', 'Rust': '#dea584', 'Go': '#00ADD8',
    'TI Program': '#A0AA87', 'Makefile': '#427819', 'SCSS': '#c6538c'
  };

  function ago(iso) {
    if (!iso) return '';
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

  function render(box, d) {
    box.textContent = '';

    var head = el('p', 'github-stats-head');
    head.appendChild(el('span', 'github-stats-prompt', '$ git log -1'));
    var label = box.getAttribute('data-github-label');
    if (label) head.appendChild(el('span', 'github-stats-label', label));
    var repoLink = el('a', 'github-stats-repo', d.repo);
    repoLink.href = d.url;
    repoLink.target = '_blank';
    repoLink.rel = 'noopener noreferrer';
    head.appendChild(repoLink);
    box.appendChild(head);

    if (d.lastCommit) {
      var commit = el('p', 'github-stats-commit');
      var msg = el('a', 'github-stats-msg', d.lastCommit.message);
      msg.href = d.lastCommit.url;
      msg.target = '_blank';
      msg.rel = 'noopener noreferrer';
      commit.appendChild(msg);
      var when = el('span', 'github-stats-when', ago(d.lastCommit.date));
      when.title = new Date(d.lastCommit.date).toLocaleString();
      commit.appendChild(when);
      box.appendChild(commit);
    }

    var meta = el('p', 'github-stats-meta');
    var star = el('span', null);
    star.innerHTML = '<i class="fas fa-star" aria-hidden="true"></i> ';
    star.appendChild(document.createTextNode(d.stars + (d.stars === 1 ? ' star' : ' stars')));
    meta.appendChild(star);
    var fork = el('span', null);
    fork.innerHTML = '<i class="fas fa-code-branch" aria-hidden="true"></i> ';
    fork.appendChild(document.createTextNode(d.forks + (d.forks === 1 ? ' fork' : ' forks')));
    meta.appendChild(fork);
    if (d.createdAt) meta.appendChild(el('span', null, 'started ' + d.createdAt.slice(0, 7)));
    box.appendChild(meta);

    if (d.languages && d.languages.length) {
      var bar = el('div', 'github-lang-bar');
      bar.setAttribute('role', 'img');
      bar.setAttribute('aria-label', d.languages.map(function (l) { return l.name + ' ' + l.pct + '%'; }).join(', '));
      var legend = el('ul', 'github-lang-legend');
      d.languages.forEach(function (l) {
        var color = LANG_COLORS[l.name] || '#8b949e';
        var seg = el('span', 'github-lang-seg');
        seg.style.width = l.pct + '%';
        seg.style.background = color;
        seg.title = l.name + ' ' + l.pct + '%';
        bar.appendChild(seg);
        var item = el('li', null);
        var dot = el('span', 'github-lang-dot');
        dot.style.background = color;
        item.appendChild(dot);
        item.appendChild(document.createTextNode(l.name + ' '));
        item.appendChild(el('span', 'github-lang-pct', l.pct + '%'));
        legend.appendChild(item);
      });
      box.appendChild(bar);
      box.appendChild(legend);
    }
    box.hidden = false;
  }

  document.querySelectorAll('[data-github-repo]').forEach(function (box) {
    var slug = box.getAttribute('data-github-repo');
    fetch('/api/github-stats/' + slug.split('/').map(encodeURIComponent).join('/'))
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { render(box, d); })
      .catch(function () { box.hidden = true; });
  });
})();
