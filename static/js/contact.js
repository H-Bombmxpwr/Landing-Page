/* Contact form on /about: sends with fetch so the page doesn't reload.
 * Without JS the form still posts to /contact and comes back with a status. */
/* Arriving at /about#contact: the live cards, timeline and images above the
 * form load after the browser has jumped to it, and each one would push the
 * form down out of view. Keep #contact where the anchor put it while the page
 * above settles, until the visitor scrolls on their own. */
(function () {
  var target = document.getElementById('contact');
  if (!target || !('ResizeObserver' in window)) return;
  var observer = null;
  var timer = null;

  function snap() {
    target.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  function release() {
    if (observer) observer.disconnect();
    observer = null;
    clearTimeout(timer);
    ['wheel', 'touchmove', 'keydown'].forEach(function (type) {
      window.removeEventListener(type, onUserScroll, true);
    });
  }

  function onUserScroll(e) {
    // typing in the form isn't scrolling away from it
    if (e.type === 'keydown' && e.target.closest && e.target.closest('input, textarea, select, button')) return;
    release();
  }

  function pin(snapNow) {
    if (location.hash !== '#contact') return;
    release();
    if (snapNow) snap();
    var lastHeight = document.body.offsetHeight;
    observer = new ResizeObserver(function () {
      var h = document.body.offsetHeight;
      if (h === lastHeight) return;
      lastHeight = h;
      snap();
    });
    observer.observe(document.body);
    ['wheel', 'touchmove', 'keydown'].forEach(function (type) {
      window.addEventListener(type, onUserScroll, { capture: true, passive: true });
    });
    timer = setTimeout(release, 12000); // everything above has loaded or given up by now
  }

  pin(true);
  // clicking Contact while already on /about: let the smooth scroll run, then hold
  window.addEventListener('hashchange', function () { pin(false); });
})();

(function () {
  var form = document.querySelector('[data-contact-form]');
  if (!form || !window.fetch) return;
  var button = form.querySelector('[data-contact-submit]');
  var status = form.querySelector('[data-contact-status]');

  function show(text, isError) {
    status.textContent = text;
    status.classList.toggle('is-error', !!isError);
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!form.reportValidity()) return;
    button.disabled = true;
    button.textContent = 'sending...';
    show('');
    fetch(form.action, {
      method: 'POST',
      body: new FormData(form),
      headers: { Accept: 'application/json' }
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (res.ok && data.status === 'sent') {
            form.reset();
            show("Sent. Thanks, I'll get back to you soon.");
          } else {
            show(data.error || 'Something went wrong sending that. Try again later.', true);
          }
        });
      })
      .catch(function () { show('Could not reach the server. Check your connection and try again.', true); })
      .then(function () {
        button.disabled = false;
        button.textContent = 'send';
      });
  });
})();
