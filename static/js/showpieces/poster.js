// A poster making itself, from Album Poster (H-Bombmxpwr/MusicPoster): the cover
// lands, colors are picked out of it, the tracklist types itself in, and then it
// goes through the site's five layouts. It lies over this page's main image, which
// is the finished poster, and cuts the cover out of it.
(function () {
    'use strict';
    const { root, canvas, clamp, lerp, ramp } = window.Showpiece;

    // Everything below is in the posters' own size, 740 x 1200.
    const PW = 740, PH = 1200;
    const COVER = [36, 37, 668, 666];             // where the cover is in the source image
    const PAPER = '#354539', INK = '#9aa79c';     // the site's own pick for this album
    // where on the cover each color is taken from, and the color found there
    const PICKS = [['#2d3f32', 0.42, 0.62], ['#a2ab9e', 0.45, 0.42], ['#3d4d41', 0.12, 0.88], ['#49594d', 0.83, 0.75]];
    const TRACKS = ['The Queen Is Dead', 'Frankly, Mr. Shankly', "I Know It's Over", 'Never Had No One Ever',
        'Cemetry Gates', 'Bigmouth Strikes Ag...', 'The Boy with the Tho...', 'Vicar in a Tutu',
        'There Is a Light That...', 'Some Girls Are Bigg...'].map((s, i) => `${i + 1}  ${s.toUpperCase()}`);

    // anchor: 0 = x is the text's left edge, 0.5 its middle, 1 its right edge
    const LAYOUTS = [
        { name: 'frame', cover: [36, 37, 668], fade: 0, frame: 1, shade: 0, title: [35, 786, 42, 0], artist: [35, 814, 22, 0],
          track: i => [i < 5 ? 35 : 370, 861 + (i % 5) * 48, 33, 1], date: [35, 1139, 22, 0], time: [235, 1139, 22, 0], swatch: [556, 1095] },
        { name: 'standard', cover: [30, 30, 680], fade: 1, frame: 0, shade: 0, title: [30, 780, 42, 0], artist: [30, 808, 22, 0],
          track: i => [i < 5 ? 30 : 370, 858 + (i % 5) * 48, 33, 1], date: [30, 1139, 22, 0], time: [230, 1139, 22, 0], swatch: [560, 1090] },
        { name: 'classic', cover: [50, 50, 640], fade: 0, frame: 0, shade: 0, title: [690, 818, 42, 1], artist: [690, 774, 27, 1],
          track: i => [50, 746 + i * 44, 27, 1], date: [690, 974, 28, 1], time: [690, 1014, 28, 1], swatch: [540, 711] },
        { name: 'basic', cover: [30, 30, 680], fade: 1, frame: 0, shade: 0, title: [370, 872, 44, 0.5], artist: [370, 904, 25, 0.5],
          track: i => [370, 1010, 20, 0], date: [370, 954, 22, 0.5], time: [370, 988, 22, 0.5], swatch: [560, 1080] },
        { name: 'full cover', cover: [-230, 0, 1200], fade: 0, frame: 0, shade: 1, title: [40, 652, 44, 0], artist: [40, 680, 24, 0],
          track: i => [i < 5 ? 40 : 370, 742 + (i % 5) * 66, 33, 1], date: [40, 1136, 22, 0], time: [700, 1136, 22, 1], swatch: [550, 1070] },
    ];
    const HOLD = 3.2, BUILT = 7.6, OUT = 0.9;
    const END = BUILT + HOLD * LAYOUTS.length;

    const img = new Image();
    img.src = root.dataset.src;
    const font = new FontFace('Oswald', `url(${root.dataset.font})`);

    const mixList = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

    function text(ctx, s, [x, y, size, anchor], chars) {
        const shown = chars === undefined ? s : s.slice(0, Math.max(0, Math.floor(chars)));
        if (!shown || size < 1) return;
        ctx.font = `500 ${size}px Oswald, "Arial Narrow", sans-serif`;
        ctx.fillText(shown, x - ctx.measureText(s).width * anchor, y);
    }

    function poster(ctx, c, t) {
        // which two layouts it is between
        const run = Math.max(0, t - BUILT), i = Math.min(LAYOUTS.length - 1, Math.floor(run / HOLD));
        const A = LAYOUTS[Math.max(0, i - 1)], B = LAYOUTS[i], k = i ? ramp(run - i * HOLD, 0, 0.8) : 1;
        const num = key => lerp(A[key], B[key], k), list = key => mixList(A[key], B[key], k);

        ctx.fillStyle = c.surface3;
        ctx.fillRect(0, 0, PW, PH);
        const paint = ramp(t, 2.3, 3.1);                      // the background takes the first color
        ctx.fillStyle = PAPER;
        ctx.fillRect(0, PH * (1 - paint), PW, PH * paint);

        // the cover drops in, overshooting a touch
        const land = clamp((t - 0.5) / 0.6, 0, 1);
        const drop = land < 1 ? (1 - land) * (1 - land) * -900 : Math.sin((t - 1.1) * 18) * -14 * Math.exp(-(t - 1.1) * 7);
        const [cx, cy, cw] = list('cover');
        if (img.complete && img.naturalWidth && t > 0.5) {
            ctx.save();
            ctx.translate(0, drop);
            ctx.drawImage(img, COVER[0], COVER[1], COVER[2], COVER[3], cx, cy, cw, cw);
            const fade = num('fade') * paint;
            if (fade > 0.01) {
                const g = ctx.createLinearGradient(0, cy + cw * 0.72, 0, cy + cw);
                g.addColorStop(0, 'rgba(53,69,57,0)');
                g.addColorStop(1, PAPER);
                ctx.globalAlpha = fade;
                ctx.fillStyle = g;
                ctx.fillRect(cx, cy + cw * 0.72, cw, cw * 0.28 + 1);
            }
            ctx.restore();
        }
        const shade = num('shade');
        if (shade > 0.01) {
            const g = ctx.createLinearGradient(0, 420, 0, PH);
            g.addColorStop(0, 'rgba(20,28,22,0)');
            g.addColorStop(1, 'rgba(20,28,22,0.92)');
            ctx.globalAlpha = shade;
            ctx.fillStyle = g;
            ctx.fillRect(0, 420, PW, PH - 420);
            ctx.globalAlpha = 1;
        }

        // colors float off the cover and line up as swatches
        const [sx, sy] = list('swatch');
        PICKS.forEach(([color, u, w], n) => {
            const pop = ramp(t, 1.4 + n * 0.12, 1.6 + n * 0.12), fly = ramp(t, 1.9 + n * 0.12, 2.6 + n * 0.12);
            if (!pop) return;
            const size = 30 + 26 * (1 - fly) * pop;
            const x = lerp(cx + cw * u, sx + n * 30 + 15, fly), y = lerp(cy + cw * w, sy + 15, fly) - Math.sin(fly * Math.PI) * 60;
            ctx.fillStyle = color;
            ctx.fillRect(x - size / 2, y - size / 2, size, size);
            if (fly < 1) {
                ctx.strokeStyle = '#fff';
                ctx.lineWidth = 4;
                ctx.globalAlpha = 1 - fly;
                ctx.strokeRect(x - size / 2, y - size / 2, size, size);
                ctx.globalAlpha = 1;
            }
        });

        ctx.fillStyle = INK;
        text(ctx, 'THE QUEEN IS DEAD', list('title'), (t - 3.1) * 34);
        text(ctx, 'THE SMITHS', list('artist'), (t - 3.6) * 34);
        TRACKS.forEach((s, n) => {
            const a = A.track(n), b = B.track(n), p = mixList(a, b, k);
            const seen = lerp(A.name === 'basic' ? 0 : 1, B.name === 'basic' ? 0 : 1, k);
            if (seen < 0.02) return;
            ctx.globalAlpha = seen;
            text(ctx, s, [p[0], p[1], p[2], 0], (t - 3.9 - n * 0.2) * 48);
            ctx.globalAlpha = 1;
        });
        text(ctx, 'June 16, 1986', list('date'), (t - 6.2) * 34);
        text(ctx, '37:11', list('time'), (t - 6.5) * 34);

        // the frame draws itself round the edge
        const round = ramp(t, 6.6, 7.5), seen = num('frame');
        if (round > 0 && seen > 0.01) {
            const len = 2 * (PW - 14 + PH - 14);
            ctx.globalAlpha = seen;
            ctx.strokeStyle = INK;
            ctx.lineWidth = 5;
            ctx.setLineDash([len * round, len]);
            ctx.strokeRect(7, 7, PW - 14, PH - 14);
            ctx.setLineDash([]);
            ctx.globalAlpha = 1;
        }
    }

    const show = canvas({
        height: w => w * PH / PW,
        still: BUILT + 1,
        draw(ctx, W, H, t, dt, c) {
            const tt = t % (END + OUT);
            ctx.globalAlpha = 1 - ramp(tt, END, END + OUT * 0.8);
            ctx.scale(W / PW, W / PW);
            if (tt < END) poster(ctx, c, tt);
            else if (ctx.globalAlpha > 0) { ctx.fillStyle = c.surface3; ctx.fillRect(0, 0, PW, PH); }
        },
    });
    img.onload = show.redraw;
    font.load().then(f => { document.fonts.add(f); show.redraw(); }).catch(() => {});
})();
