/* Visitor map. Any element marked [data-visitor-map] (the "logged in" and
 * "visitors" counts) opens it on click; nothing else points to it. Leaflet
 * and the basemap load only the first time it opens, and every
 * colour comes from the phosphor theme's CSS variables. */
(function () {
  var LEAFLET_CSS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
  var LEAFLET_JS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
  var TOPO_JS = 'https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/dist/topojson-client.min.js';
  var WORLD_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json';

  // CARTO_API_KEY, handed over on this script's tag; without it the map
  // falls back to plain country outlines.
  var CARTO_KEY = ((document.currentScript && document.currentScript.dataset.cartoKey) || '').trim();
  var CARTO_URL = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key={key}';

  var overlay, mapEl, statsEl, noteEl, map, pins, libs, lastFocus;

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = function () { reject(new Error('could not load ' + src)); };
      document.head.appendChild(s);
    });
  }

  function loadLibs() {
    if (!libs) {
      var css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = LEAFLET_CSS;
      document.head.appendChild(css);
      libs = Promise.all([loadScript(LEAFLET_JS), loadScript(TOPO_JS)]);
    }
    return libs;
  }

  function esc(v) {
    return String(v || '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function build() {
    overlay = document.createElement('div');
    overlay.className = 'vmap-overlay';
    overlay.hidden = true;
    overlay.innerHTML =
      '<div class="vmap-panel" role="dialog" aria-modal="true" aria-label="Visitor map">' +
        '<div class="terminal-bar">' +
          '<span class="terminal-dots" aria-hidden="true">&#9679; &#9679; &#9679;</span>' +
          '<span class="terminal-title">hunter@local &mdash; visitors --map</span>' +
          '<button type="button" class="terminal-clear vmap-close" aria-label="Close visitor map">close</button>' +
        '</div>' +
        '<p class="vmap-stats" data-vmap-stats>loading&hellip;</p>' +
        '<div class="vmap-map" data-vmap-map></div>' +
        '<p class="vmap-note" data-vmap-note>city-level only. ips are never stored.</p>' +
      '</div>';
    document.body.appendChild(overlay);
    mapEl = overlay.querySelector('[data-vmap-map]');
    statsEl = overlay.querySelector('[data-vmap-stats]');
    noteEl = overlay.querySelector('[data-vmap-note]');

    overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
    overlay.querySelector('.vmap-close').addEventListener('click', close);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !overlay.hidden) { e.stopPropagation(); close(); }
    }, true);
  }

  /* Shapes crossing the 180° line jump from +180 to -180 mid-ring, which
     Leaflet draws as a band across the map; shift by ±360 to keep them whole. */
  function unwrapRing(ring) {
    var offset = 0;
    for (var i = 1; i < ring.length; i++) {
      var d = ring[i][0] + offset - ring[i - 1][0];
      if (d > 180) offset -= 360;
      else if (d < -180) offset += 360;
      ring[i][0] += offset;
    }
  }

  function drawLand() {
    return fetch(WORLD_URL)
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (topo) {
        var land = topojson.feature(topo, topo.objects.countries);
        land.features = land.features.filter(function (f) { return String(f.id) !== '010'; });
        land.features.forEach(function (f) {
          var g = f.geometry;
          if (!g) return;
          if (g.type === 'Polygon') g.coordinates.forEach(unwrapRing);
          else if (g.type === 'MultiPolygon') g.coordinates.forEach(function (p) { p.forEach(unwrapRing); });
        });
        L.geoJSON(land, { interactive: false, className: 'vmap-land' }).addTo(map).bringToBack();
      })
      .catch(function () { noteEl.textContent = 'basemap failed to load; pins are still placed.'; });
  }

  function initMap() {
    if (map) return;
    map = L.map(mapEl, {
      center: [30, -20], zoom: 2, minZoom: 1, maxZoom: 8,
      worldCopyJump: true, attributionControl: false, zoomSnap: 0.5
    });
    pins = L.layerGroup().addTo(map);
    if (!CARTO_KEY) { drawLand(); return; }

    map.setMaxZoom(12);
    L.control.attribution({ prefix: false }).addTo(map);
    L.tileLayer(CARTO_URL, {
      key: encodeURIComponent(CARTO_KEY),
      subdomains: 'abcd',
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap &copy; CARTO'
    }).addTo(map);
    // The dark tiles are grey; a pane of the accent colour blended over
    // them (mix-blend-mode: color, see .vmap-tint) puts them in the theme.
    map.createPane('vmapTint').className += ' vmap-tint';
    map.getPane('vmapTint').style.zIndex = 250;
    L.rectangle([[-89, -720], [89, 720]], {
      pane: 'vmapTint', interactive: false, stroke: false, fillOpacity: 1, className: 'vmap-tint-fill'
    }).addTo(map);
  }

  function pinIcon(count) {
    var size = Math.min(10 + Math.round(Math.sqrt(count) * 4), 34);
    return L.divIcon({
      className: 'vmap-pin-shell',
      html: '<span class="vmap-pin" style="width:' + size + 'px;height:' + size + 'px">' +
            (count > 1 ? (count > 99 ? '99+' : count) : '') + '</span>',
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2]
    });
  }

  function render(data) {
    var fmt = function (n) { return (n || 0).toLocaleString(); };
    statsEl.innerHTML =
      '<span><b>' + fmt(data.total) + '</b> visits</span>' +
      '<span><b>' + fmt(data.mapped) + '</b> mapped</span>' +
      '<span><b>' + fmt(data.places.length) + '</b> places</span>' +
      '<span><b>' + fmt(data.countries) + '</b> countries</span>';
    var older = Math.max((data.total || 0) - (data.logged || 0), 0);
    if (older) noteEl.textContent = fmt(older) + ' earlier visits predate the map. city-level only; ips are never stored.';

    pins.clearLayers();
    var bounds = [];
    data.places.forEach(function (p) {
      var where = [p.city, p.region, p.country].filter(Boolean).join(', ') || 'somewhere';
      L.marker([p.lat, p.lon], { icon: pinIcon(p.count), keyboard: false })
        .bindTooltip(esc(where) + ' &middot; ' + p.count, { className: 'vmap-tip', direction: 'top', offset: [0, -6] })
        .addTo(pins);
      bounds.push([p.lat, p.lon]);
    });
    if (bounds.length > 1) map.fitBounds(bounds, { padding: [30, 30], maxZoom: 4 });
    else if (bounds.length) map.setView(bounds[0], 4);
  }

  function open() {
    if (!overlay) build();
    // inside a fullscreen figure, only its own subtree is drawn
    var host = document.fullscreenElement || document.body;
    if (overlay.parentNode !== host) host.appendChild(overlay);
    lastFocus = document.activeElement;
    overlay.hidden = false;
    document.documentElement.classList.add('vmap-open');
    overlay.querySelector('.vmap-close').focus();

    Promise.all([
      loadLibs(),
      fetch('/api/visitor-map', { cache: 'no-store' }).then(function (r) {
        if (!r.ok) throw new Error('http ' + r.status);
        return r.json();
      })
    ]).then(function (res) {
      initMap();
      map.invalidateSize();
      render(res[1]);
    }).catch(function (err) {
      statsEl.textContent = 'could not load the map: ' + err.message;
    });
  }

  function close() {
    overlay.hidden = true;
    document.documentElement.classList.remove('vmap-open');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-visitor-map]');
    if (t) { e.preventDefault(); open(); }
  });
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-visitor-map]')) {
      e.preventDefault();
      open();
    }
  });
})();
