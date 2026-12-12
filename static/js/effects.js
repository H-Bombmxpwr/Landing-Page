/* Page-specific decorative effects. Self-detects which page is rendered.
 * Each effect bails out cheaply if its target elements are absent.
 */
(function () {
  function statCounter() {
    var nums = document.querySelectorAll('.stat-number[data-count]');
    function suffix(el) {
      return el.dataset.suffix !== undefined ? el.dataset.suffix : '+';
    }
    if (!nums.length || !('IntersectionObserver' in window)) {
      nums.forEach(function (el) {
        el.textContent = (el.dataset.count || '0') + suffix(el);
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
            el.textContent = target + suffix(el);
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
        'pointer-events:none;z-index:9999;image-rendering:pixelated;';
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
      ctx.imageSmoothingEnabled = false;
    }
    function themeColors() {
      var cs = getComputedStyle(document.documentElement);
      var a = cs.getPropertyValue('--accent').trim() || '#9eff8a';
      var b = cs.getPropertyValue('--accent-bright').trim() || a;
      var d = cs.getPropertyValue('--accent-dim').trim() || a;
      // Palette steps as a spark ages, 8-bit color-cycle style.
      return ['#ffffff', b, a, a, d];
    }

    var PX = 4;          // chunky pixel size
    var STEP_MS = 50;    // low "frame rate" for stepped, retro motion
    var last = 0;

    function snap(v) { return Math.round(v / PX) * PX; }

    function burst(x, y, delay) {
      var colors = themeColors();
      // Rings of evenly spaced sparks, like a sprite-based firework.
      var rings = reduce ? [10] : [16, 10];
      rings.forEach(function (n, ri) {
        var speed = (reduce ? 5 : 11) * (ri === 0 ? 1 : 0.55);
        var offset = ri * Math.PI / n;
        for (var i = 0; i < n; i++) {
          var ang = offset + (Math.PI * 2 * i) / n;
          particles.push({
            x: x, y: y, trail: [],
            vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
            life: 0, max: 14 + ((Math.random() * 5) | 0), wait: delay || 0,
            big: ri === 0, colors: colors
          });
        }
      });
    }

    function step() {
      var alive = [];
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        if (p.wait > 0) { p.wait--; alive.push(p); continue; }
        p.trail.unshift([p.x, p.y]);
        if (p.trail.length > 3) p.trail.pop();
        p.vx *= 0.82; p.vy = p.vy * 0.82 + 0.9;
        p.x += p.vx; p.y += p.vy;
        p.life++;
        if (p.life < p.max) alive.push(p);
      }
      particles = alive;
    }

    function draw() {
      ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        if (p.wait > 0) continue;
        var age = p.life / p.max;
        // Blink out near the end.
        if (age > 0.7 && (p.life & 1)) continue;
        var ci = Math.min(p.colors.length - 1, (age * p.colors.length) | 0);
        var size = p.big && age < 0.5 ? PX * 2 : PX;
        ctx.fillStyle = p.colors[ci];
        ctx.fillRect(snap(p.x) - size / 2, snap(p.y) - size / 2, size, size);
        // Stepped trail of single pixels in darker palette colors.
        for (var t = 0; t < p.trail.length; t++) {
          ctx.fillStyle = p.colors[Math.min(p.colors.length - 1, ci + t + 1)];
          ctx.fillRect(snap(p.trail[t][0]) - PX / 2, snap(p.trail[t][1]) - PX / 2, PX, PX);
        }
      }
    }

    function tick(now) {
      if (!last || now - last >= STEP_MS) {
        last = now;
        step();
        draw();
      }
      if (particles.length) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = 0; last = 0;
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
          burst(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7, 3 + k * 3);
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
