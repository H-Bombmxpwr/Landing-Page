// Seam carving, from Image Lab (H-Bombmxpwr/image, src/seam.py): the same
// backward-energy algorithm, run in the browser on the Bender still from the
// project's screenshot. Each step finds the vertical path that matters least and
// takes it out. Nothing protects Bender; he just has the most detail. The picture
// sits in the description, which closes in around it. It carves once, then again
// whenever it is clicked, so the text isn't always moving.
(function () {
    'use strict';
    const { root, reduced, canvas, ramp } = window.Showpiece;

    const SX = 644, SY = 95, w = 220, h = 306;   // Bender in the screenshot
    const CUT = 72;                              // seams to take out
    const RATE = 13;                             // seams a second
    const WAIT = 1.4, GROW = 1.4;
    const DONE = WAIT + CUT / RATE;

    const buf = document.createElement('canvas');
    buf.width = w; buf.height = h;
    const bctx = buf.getContext('2d', { willReadFrequently: true });
    let src = null, out = null;
    const gone = new Uint16Array(w * h).fill(65535);   // which seam took each pixel
    let left = null, gray = null, width = w, found = 0;

    function begin(img) {
        bctx.drawImage(img, SX, SY, w, h, 0, 0, w, h);
        src = new Uint32Array(bctx.getImageData(0, 0, w, h).data.buffer);
        out = bctx.createImageData(w, h);
        gray = new Float32Array(w * h);
        left = new Uint16Array(w * h);           // original column of each pixel still in
        for (let i = 0; i < w * h; i++) {
            const p = src[i];
            gray[i] = 0.299 * (p & 255) + 0.587 * ((p >> 8) & 255) + 0.114 * ((p >> 16) & 255);
            left[i] = i % w;
        }
    }

    const cost = new Float32Array(w * h);
    function findSeam() {
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < width; x++) {
                const i = y * w + x;
                const e = (x + 1 < width ? Math.abs(gray[i + 1] - gray[i]) : 0) + (y + 1 < h ? Math.abs(gray[i + w] - gray[i]) : 0);
                let up = 0;
                if (y) {
                    up = cost[i - w];
                    if (x && cost[i - w - 1] < up) up = cost[i - w - 1];
                    if (x + 1 < width && cost[i - w + 1] < up) up = cost[i - w + 1];
                }
                cost[i] = e + up;
            }
        }
        let x = 0;
        for (let k = 1; k < width; k++) if (cost[(h - 1) * w + k] < cost[(h - 1) * w + x]) x = k;
        for (let y = h - 1; y >= 0; y--) {
            const row = y * w;
            gone[row + left[row + x]] = found;
            for (let k = x; k < width - 1; k++) { left[row + k] = left[row + k + 1]; gray[row + k] = gray[row + k + 1]; }
            if (y) {
                let best = x;
                if (x && cost[row - w + x - 1] < cost[row - w + best]) best = x - 1;
                if (x + 1 < width && cost[row - w + x + 1] < cost[row - w + best]) best = x + 1;
                x = best;
            }
        }
        width--;
        found++;
    }

    // the picture with n seams out, the next few lit up
    function compose(n, lit, rgb) {
        const px = new Uint32Array(out.data.buffer);
        px.fill(0);
        for (let y = 0; y < h; y++) {
            let x = 0;
            for (let k = 0; k < w; k++) {
                const g = gone[y * w + k];
                if (g < n) continue;
                px[y * w + x++] = g < n + lit ? rgb : src[y * w + k];
            }
        }
        bctx.putImageData(out, 0, 0);
    }

    function parse(hex) {
        const n = parseInt(hex.slice(1), 16);
        return (255 << 24 | (n & 255) << 16 | (n & 0xff00) | n >> 16) >>> 0;
    }

    const text = root.parentNode, note = root.querySelector('figcaption');
    // keep the description as tall as it started, so the page below stays put
    function holdHeight() {
        root.style.width = '';
        text.style.minHeight = '';
        text.style.minHeight = text.offsetHeight + 'px';
    }

    let clock = reduced ? DONE : 0, growing = 0, drawn = '';
    const show = canvas({
        height: h,
        draw(ctx, W, H, t, dt, c) {
            if (!src) return;
            let n, lit = 0;
            if (growing > 0) {
                growing -= dt;
                n = Math.round(CUT * ramp(growing, 0, GROW));
                lit = n ? 3 : 0;
                if (growing <= 0) clock = WAIT - 0.6;
            } else {
                clock = Math.min(DONE, clock + dt);
                n = Math.max(0, Math.min(CUT, Math.floor((clock - WAIT) * RATE)));
                if (clock >= DONE) n = CUT;
                else if (clock > WAIT - 0.5) lit = 2;
            }
            lit = Math.min(lit, CUT - n);
            const key = [n, lit, c.accent].join();
            if (key !== drawn) {
                while (found < Math.min(CUT, n + lit)) findSeam();
                compose(n, lit, parse(c.accent));
                root.style.width = (w - n) + 'px';
                note.textContent = `${w - n} × ${h}`;
                drawn = key;
            }
            ctx.drawImage(buf, 0, 0);
        },
    });
    if (!reduced) root.querySelector('button').addEventListener('click', () => { if (clock >= DONE && growing <= 0) growing = GROW; });
    window.addEventListener('resize', () => { holdHeight(); drawn = ''; show.redraw(); });

    const img = new Image();
    img.onload = () => { begin(img); show.redraw(); };
    img.src = root.dataset.src;
    holdHeight();
})();
