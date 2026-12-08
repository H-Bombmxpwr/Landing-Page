/* Page-specific decorative effects. Self-detects which page is rendered.
 * Each effect bails out cheaply if its target elements are absent.
 */
(function () {
  function statCounter() {
    var nums = document.querySelectorAll('.stat-number[data-count]');
    if (!nums.length || !('IntersectionObserver' in window)) {
      nums.forEach(function (el) {
        el.textContent = (el.dataset.count || '0') + '+';
      });
      return;
    }

    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        var target = parseInt(el.dataset.count, 10) || 0;
        var current = 0;
        var step = Math.max(1, Math.ceil(target / 30));
        var timer = setInterval(function () {
          current += step;
          if (current >= target) {
            el.textContent = target + '+';
            clearInterval(timer);
          } else {
            el.textContent = current;
          }
        }, 45);
        obs.unobserve(el);
      });
    }, { threshold: 0.5 });

    nums.forEach(function (el) { obs.observe(el); });
  }

  function slideInLeftStagger() {
    var els = document.querySelectorAll('.slide-in-left');
    els.forEach(function (el, i) {
      el.style.animationDelay = (i * 0.08) + 's';
    });
  }

  function projectCardStagger() {
    var cards = document.querySelectorAll('.project-card');
    cards.forEach(function (card, i) {
      card.style.animationDelay = (i * 0.06) + 's';
    });

    if (!cards.length || !('IntersectionObserver' in window)) {
      cards.forEach(function (c) { c.classList.add('revealed'); });
      return;
    }
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry, i) {
        if (!entry.isIntersecting) return;
        setTimeout(function () { entry.target.classList.add('revealed'); }, i * 70);
        obs.unobserve(entry.target);
      });
    }, { threshold: 0.15 });
    cards.forEach(function (c) { obs.observe(c); });
  }

  function lyricCardWave() {
    var cards = document.querySelectorAll('.lyric-card');
    if (!cards.length || !('IntersectionObserver' in window)) {
      cards.forEach(function (c) { c.classList.add('wave-in'); });
      return;
    }
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var idx = parseInt(entry.target.dataset.index || '0', 10);
        entry.target.style.animationDelay = ((idx % 3) * 0.1) + 's';
        entry.target.classList.add('wave-in');
        obs.unobserve(entry.target);
      });
    }, { threshold: 0.1 });
    cards.forEach(function (c) { obs.observe(c); });
  }

  function lyricsBackLink() {
    var el = document.querySelector('.lyrics-back-link');
    if (!el) return;
    var fallback = el.dataset.default || '/';

    var target = fallback;
    try {
      var stored = sessionStorage.getItem('lastNonLyricsPath');
      if (stored && stored !== window.location.pathname) {
        target = stored;
      } else if (document.referrer) {
        var ref = new URL(document.referrer);
        if (ref.origin === window.location.origin &&
            ref.pathname !== window.location.pathname &&
            ref.pathname !== '/lyrics' &&
            ref.pathname !== '/all-lyrics') {
          target = ref.pathname + ref.search;
        }
      }
    } catch (e) {}

    el.setAttribute('href', target);
  }

  /* Click the Washington, D.C. location line -> burst of fireworks in the
   * current theme accent, flying out in all directions from the click point. */
  function dcFireworks() {
    var targets = document.querySelectorAll('.dc-fireworks');
    if (!targets.length) return;
    var reduce = window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    var canvas = null, ctx = null, particles = [], raf = 0, dpr = 1;

    function ensureCanvas() {
      if (canvas) return;
      canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;' +
        'pointer-events:none;z-index:9999;';
      document.body.appendChild(canvas);
      ctx = canvas.getContext('2d');
      resize();
      window.addEventListener('resize', resize);
    }
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function themeColors() {
      var cs = getComputedStyle(document.documentElement);
      var a = cs.getPropertyValue('--accent').trim() || '#9eff8a';
      var b = cs.getPropertyValue('--accent-bright').trim() || a;
      return [a, a, b, '#ffffff'];
    }

    function burst(x, y, delay) {
      var colors = themeColors();
      var n = reduce ? 24 : 70;
      var speedMax = reduce ? 3 : 7;
      for (var i = 0; i < n; i++) {
        var ang = (Math.PI * 2 * i) / n + Math.random() * 0.25;
        var sp = speedMax * (0.35 + Math.random() * 0.65);
        particles.push({
          x: x, y: y, px: x, py: y,
          vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
          life: 0, max: 55 + Math.random() * 35, wait: delay || 0,
          size: 1.5 + Math.random() * 1.8,
          color: colors[(Math.random() * colors.length) | 0]
        });
      }
    }

    function tick() {
      ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
      ctx.globalCompositeOperation = 'lighter';
      var alive = [];
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        if (p.wait > 0) { p.wait--; alive.push(p); continue; }
        p.px = p.x; p.py = p.y;
        p.vx *= 0.965; p.vy = p.vy * 0.965 + 0.06;
        p.x += p.vx; p.y += p.vy;
        p.life++;
        var t = 1 - p.life / p.max;
        if (t <= 0) continue;
        ctx.globalAlpha = t;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.px, p.py);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        if (Math.random() < 0.15) {
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x - 0.5, p.y - 0.5, 1, 1);
        }
        alive.push(p);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      particles = alive;
      if (particles.length) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = 0;
        ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
      }
    }

    function fire(x, y) {
      ensureCanvas();
      burst(x, y, 0);
      if (!reduce) {
        for (var k = 0; k < 3; k++) {
          var a = Math.random() * Math.PI * 2;
          var r = 60 + Math.random() * 90;
          burst(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7, 8 + k * 9);
        }
      }
      if (!raf) raf = requestAnimationFrame(tick);
    }

    targets.forEach(function (el) {
      el.addEventListener('click', function (e) {
        var x = e.clientX, y = e.clientY;
        if (!x && !y) {
          var r = el.getBoundingClientRect();
          x = r.left + r.width / 2; y = r.top + r.height / 2;
        }
        fire(x, y);
      });
      el.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        var r = el.getBoundingClientRect();
        fire(r.left + r.width / 2, r.top + r.height / 2);
      });
    });
  }

  function init() {
    statCounter();
    slideInLeftStagger();
    projectCardStagger();
    lyricCardWave();
    lyricsBackLink();
    dcFireworks();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
