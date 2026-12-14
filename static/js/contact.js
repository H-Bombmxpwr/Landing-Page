/* Contact form on /about: sends with fetch so the page doesn't reload.
 * Without JS the form still posts to /contact and comes back with a status. */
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
