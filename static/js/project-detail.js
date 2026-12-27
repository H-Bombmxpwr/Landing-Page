/* Project detail page: image lightbox + most-recent Lichess game embed.
 * Reads its config from <script type="application/json" id="project-detail-data">
 */
(function () {
  var dataEl = document.getElementById('project-detail-data');
  if (!dataEl) return;

  var cfg = {};
  try { cfg = JSON.parse(dataEl.textContent || '{}'); } catch (e) { cfg = {}; }

  var images = Array.isArray(cfg.images) ? cfg.images : [];
  var lichessUser = cfg.lichessUser || '';
  var currentIndex = 0;
  var lightbox = document.getElementById('lightbox');
  var imgEl = document.getElementById('lightbox-img');
  var counter = document.getElementById('lightbox-counter');
  var prevBtn = document.querySelector('.lightbox-prev');
  var nextBtn = document.querySelector('.lightbox-next');

  function update() {
    if (!imgEl || !counter) return;
    imgEl.src = images[currentIndex];
    counter.textContent = (currentIndex + 1) + ' / ' + images.length;
    var hide = images.length <= 1;
    if (prevBtn) prevBtn.style.display = hide ? 'none' : 'flex';
    if (nextBtn) nextBtn.style.display = hide ? 'none' : 'flex';
    counter.style.display = hide ? 'none' : 'block';
  }

  window.openLightbox = function (index) {
    if (!lightbox) return;
    currentIndex = index;
    update();
    lightbox.classList.add('active');
    document.body.style.overflow = 'hidden';
  };

  window.closeLightbox = function () {
    if (!lightbox) return;
    lightbox.classList.remove('active');
    document.body.style.overflow = '';
  };

  window.navigateLightbox = function (direction, evt) {
    if (evt) evt.stopPropagation();
    if (!images.length) return;
    currentIndex = (currentIndex + direction + images.length) % images.length;
    update();
  };

  document.addEventListener('keydown', function (e) {
    if (!lightbox || !lightbox.classList.contains('active')) return;
    if (e.key === 'Escape') window.closeLightbox();
    if (e.key === 'ArrowLeft') window.navigateLightbox(-1);
    if (e.key === 'ArrowRight') window.navigateLightbox(1);
  });

  if (lichessUser) {
    var container = document.getElementById('lichess-embed-container');
    if (container) {
      fetch('https://lichess.org/api/games/user/' + encodeURIComponent(lichessUser) + '?max=1&pgnInJson=true', {
        headers: { 'Accept': 'application/x-ndjson' }
      })
        .then(function (response) { return response.text(); })
        .then(function (text) {
          var line = text.trim().split('\n')[0];
          if (!line) throw new Error('No games found');
          var game = JSON.parse(line);
          if (!window.renderLichessGame(container, game.id, { label: game.speed || '' })) throw new Error('No game ID');
        })
        .catch(function () {
          container.innerHTML = '<p>Could not load the most recent game. ' +
            '<a href="https://lichess.org/@/' + encodeURIComponent(lichessUser) +
            '" target="_blank" rel="noopener noreferrer">View on Lichess</a></p>';
        });
    }
  }
})();

/* Click-to-play video and click-to-launch live site.
 * Nothing loads until the visitor asks for it: the video is a thumbnail
 * until clicked (then plays, since they pressed play), and the live site is
 * a placeholder until launched, so the page stays light and nothing grabs
 * the scroll wheel or starts making noise on its own.
 */
(function () {
  document.querySelectorAll('.video-facade[data-video-id]').forEach(function (facade) {
    var btn = facade.querySelector('.video-facade-btn');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var id = facade.getAttribute('data-video-id');
      var frame = document.createElement('iframe');
      frame.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?autoplay=1&rel=0';
      frame.title = btn.getAttribute('aria-label') || 'Video';
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      frame.allowFullscreen = true;
      frame.className = 'video-frame';
      facade.replaceChildren(frame);
    });
  });

  /* Live sites. A frame is torn down whenever the visitor leaves: closing
   * or navigating the page removes it anyway, and if the tab stays hidden
   * for HIDE_GRACE_MS it's swapped back to the launch button, so a
   * forgotten background tab doesn't keep a hosted site (or this one,
   * nested) busy. Only the top-level page does this; tearing down its frame
   * takes every nested level with it.
   *
   * "This Website" embeds itself (data-live-self): each level opens the same
   * project page with ?nest=N and launches its own frame automatically
   * until AUTO_NEST levels deep, pausing NEST_DELAY_MS between levels so
   * the tunnel visibly builds. The nested copies are look-only: the frame is
   * inert, since there's no point using a live copy of the site you're on.
   * When the deepest level has loaded it tells the top page, which holds the
   * finished tunnel on screen for a moment, then closes every frame and
   * shows an "infinite nest" error in the box. A fallback timer does the
   * same if that message never arrives, so the tunnel can't run forever.
   */
  var AUTO_NEST = 7;
  var NEST_HOLD_MS = 2500;
  var NEST_DELAY_MS = 1200;
  var HIDE_GRACE_MS = 15000;
  var OPEN_MS = 900;   // strip grows, then scrolls into view
  var isTop = window.top === window.self;
  var nestLevel = parseInt(new URLSearchParams(window.location.search).get('nest'), 10) || 0;
  var liveBodies = [];

  // loadDelay holds the site back while the strip opens, so a heavy page
  // starting up doesn't stall the animation.
  function launch(body, loadDelay) {
    var src = body.getAttribute('data-live-src');
    if (body.hasAttribute('data-live-self')) {
      src += (src.indexOf('?') === -1 ? '?' : '&') + 'nest=' + (nestLevel + 1);
    }
    var frame = document.createElement('iframe');
    if (loadDelay) setTimeout(function () { if (frame.isConnected) frame.src = src; }, loadDelay);
    else frame.src = src;
    if (body.hasAttribute('data-live-self')) {
      // Look, don't touch: no clicks, scrolling or keyboard focus inside.
      frame.setAttribute('tabindex', '-1');
      frame.setAttribute('aria-hidden', 'true');
      body.inert = true;
      body.classList.add('is-self');
    }
    frame.title = 'Live site';
    frame.className = 'live-frame-iframe';
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads');
    frame.setAttribute('referrerpolicy', 'no-referrer-when-downgrade');
    body.replaceChildren(frame);
    body.classList.add('is-live');
    if (isTop && body.hasAttribute('data-live-self')) {
      // Safety net in case the bottom level never reports in.
      clearTimeout(body._nestFallback);
      body._nestFallback = setTimeout(function () { nestError(body); },
        AUTO_NEST * (NEST_DELAY_MS + 3000) + NEST_HOLD_MS);
    }
  }

  function closeFrame(body) {
    var frame = body.querySelector('iframe');
    if (frame) frame.src = 'about:blank';   // stop it before detaching
    body.classList.remove('is-live', 'is-self');
    body.inert = false;
    clearTimeout(body._nestFallback);
  }

  function teardown(body) {
    if (!body.classList.contains('is-live')) return;
    closeFrame(body);
    body.replaceChildren(body._launchBtn);
  }

  // End of the self-embed: close the whole tunnel and report the "error".
  function nestError(body) {
    if (!body.classList.contains('is-live')) return;
    closeFrame(body);
    var box = document.createElement('div');
    box.className = 'live-frame-error';
    box.setAttribute('role', 'alert');
    var code = document.createElement('p');
    code.className = 'live-frame-error-code';
    code.textContent = 'ERROR 508: infinite nest detected';
    var msg = document.createElement('p');
    msg.className = 'live-frame-error-msg';
    msg.textContent = 'operation prohibited \u00b7 live connection closed';
    var retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'live-frame-error-retry';
    retry.textContent = '[ try again anyway ]';
    retry.addEventListener('click', function () { launch(body); });
    box.append(code, msg, retry);
    body.replaceChildren(box);
    var frameBox = body.closest('.live-frame');
    if (frameBox) {
      frameBox.classList.remove('is-glitching');
      void frameBox.offsetWidth;   // restart the animation
      frameBox.classList.add('is-glitching');
    }
  }

  document.querySelectorAll('.live-frame-body[data-live-src]').forEach(function (body) {
    var btn = body.querySelector('.live-frame-launch');
    if (!btn) return;
    body._launchBtn = btn;
    liveBodies.push(body);
    btn.addEventListener('click', function () {
      launch(body, OPEN_MS);
      // The strip has just grown: once it's full size, bring it into view.
      setTimeout(function () {
        var frameBox = body.closest('.live-frame');
        if (!body.classList.contains('is-live') || !frameBox) return;
        if (frameBox.getBoundingClientRect().bottom <= window.innerHeight) return;
        var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        frameBox.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
      }, 400);
    });

    if (body.hasAttribute('data-live-self') && nestLevel > 0) {
      // A nested copy: pin the frame just under the sticky site header
      // (images and the GitHub panel above arrive late and push it down,
      // so re-pin while the page settles), then open the next level.
      var frameBox = body.closest('.live-frame') || body;
      // the sticky bar: header + nav together (.site-top)
      var header = document.querySelector('.site-top');
      var bar = frameBox.querySelector('.live-frame-bar');
      var toFrame = function () {
        var offset = header ? header.getBoundingClientRect().height : 0;
        // Size this level's frame to exactly fill what's left of its window,
        // so every level of the tunnel stays fully in view.
        var barH = bar ? bar.getBoundingClientRect().height : 0;
        body.style.height = Math.max(120, window.innerHeight - offset - barH - 14) + 'px';
        window.scrollTo(0, frameBox.getBoundingClientRect().top + window.scrollY - offset - 6);
      };
      toFrame();
      if ('ResizeObserver' in window) {
        var ro = new ResizeObserver(toFrame);
        ro.observe(document.body);
        setTimeout(function () { ro.disconnect(); }, 6000);
      }
      if (nestLevel < AUTO_NEST) {
        var next = function () {
          toFrame();
          setTimeout(function () { launch(body); }, NEST_DELAY_MS);
        };
        if (document.readyState === 'complete') next();
        else window.addEventListener('load', next, { once: true });
      } else {
        // The bottom of the tunnel: tell the top page we got here.
        var end = document.createElement('span');
        end.className = 'live-frame-end';
        end.textContent = '_';
        body.replaceChildren(end);
        body.inert = true;
        var report = function () {
          try { window.top.postMessage({ type: 'live-nest-bottom' }, window.location.origin); } catch (e) {}
        };
        if (document.readyState === 'complete') report();
        else window.addEventListener('load', report, { once: true });
      }
    }
  });

  if (nestLevel > 0) document.documentElement.classList.add('is-nested');

  if (isTop && liveBodies.length) {
    window.addEventListener('message', function (e) {
      if (e.origin !== window.location.origin || !e.data || e.data.type !== 'live-nest-bottom') return;
      liveBodies.forEach(function (body) {
        if (!body.hasAttribute('data-live-self') || !body.classList.contains('is-live')) return;
        clearTimeout(body._nestFallback);
        body._nestFallback = setTimeout(function () { nestError(body); }, NEST_HOLD_MS);
      });
    });

    var hideTimer = null;
    document.addEventListener('visibilitychange', function () {
      clearTimeout(hideTimer);
      if (document.visibilityState === 'hidden') {
        hideTimer = setTimeout(function () { liveBodies.forEach(teardown); }, HIDE_GRACE_MS);
      }
    });
    window.addEventListener('pagehide', function () { liveBodies.forEach(teardown); });
  }
})();
