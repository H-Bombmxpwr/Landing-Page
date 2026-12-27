// Six downloads at once, the most the app runs side by side, each filling in
// its own waveform. When the last one lands, one of them goes on the deck.
(function () {
    'use strict';
    const { canvas, clamp, lerp, ramp } = window.Showpiece;
    const TITLE = '[REDACTED]';
    // bpm and key of each track
    const TRACKS = [[124, '8A'], [122, '5A'], [128, '11B'], [126, '4A'], [118, '9B'], [125, '2A']];
    const SPEED = [1, 0.72, 0.86, 0.6, 0.94, 0.78];
    const DONE = 9.5, MIX = 11, LENGTH = 26;      // seconds into the loop
    const H = 132;

    const noise = n => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };
    // loudness at beat b of a track: kick on the beat, hats between, a breakdown now and then
    function level(track, b) {
        const phase = b - Math.floor(b), bar = Math.floor(b / 16);
        const quiet = noise(bar + track * 31) < 0.3;
        const kick = quiet ? 0 : Math.exp(-phase * 5);
        const hat = Math.exp(-Math.abs(phase - 0.5) * 9) * 0.5;
        return clamp(0.12 + kick * 0.8 + hat * (0.5 + noise(Math.floor(b * 4) + track)) + noise(Math.floor(b * 16) + track * 7) * 0.2, 0.05, 1);
    }

    canvas({
        height: H,
        still: 6,
        draw(ctx, W, _, t, dt, c) {
            const s = t % LENGTH, run = Math.floor(t / LENGTH);
            const star = run % TRACKS.length;
            const open = ramp(s, DONE, MIX) * (1 - ramp(s, LENGTH - 0.7, LENGTH));
            const lane = H / 6, bar = 3;
            const small = W < 600, left = small ? 104 : 190, right = small ? 52 : 126, pad = small ? 14 : 28;
            ctx.textBaseline = 'middle';

            TRACKS.forEach(([bpm, key], i) => {
                const mine = i === star;
                const y = mine ? lerp((i + 0.5) * lane, H / 2, open) : (i + 0.5) * lane;
                const tall = mine ? lerp(lane * 0.38, H * 0.4, open) : lane * 0.38;
                const fade = mine ? 1 : 1 - open;
                if (fade <= 0.01) return;
                // uneven progress, as downloads go
                const p = clamp((s * SPEED[i] + Math.sin(s * 2 + i * 2) * 0.12) / (DONE * 0.56), 0, 1);
                const x0 = mine ? lerp(left, 0, open) : left;
                const wide = W - x0 - (mine ? lerp(right, 0, open) : right);
                const beats = mine ? lerp(96, 20, open) : 96;
                const start = mine ? Math.max(0, s - DONE) * bpm / 60 * ramp(s, DONE, MIX) : 0;
                for (let x = 0; x < wide; x += bar) {
                    const h = Math.max(1, level(i, start + x / wide * beats) * tall);
                    const got = x / wide < p;
                    const heard = mine && open > 0.5 && x0 + x < W / 2;
                    ctx.globalAlpha = fade * (got ? (heard ? 0.4 : 1) : 0.35);
                    ctx.fillStyle = got ? c.accent : c.dim;
                    ctx.fillRect(x0 + x, y - h, bar - 1, h * 2);
                }
                ctx.globalAlpha = fade * (mine ? 1 - open : 1);
                ctx.font = `12px ${c.mono}`;
                ctx.textAlign = 'left'; ctx.fillStyle = p >= 1 ? c.strong : c.muted;
                ctx.fillText(TITLE, pad, y);
                ctx.textAlign = 'right'; ctx.fillStyle = p >= 1 ? c.bright : c.muted;
                ctx.fillText(p < 1 ? `${Math.floor(p * 100)}%` : small ? bpm : `${bpm} · ${key}`, W - pad, y);
            });

            if (open > 0.4) {
                const [bpm, key] = TRACKS[star];
                const beat = Math.exp(-(((s - DONE) * bpm / 60) % 1) * 4);
                ctx.globalAlpha = (open - 0.4) / 0.6;
                ctx.fillStyle = c.strong;
                ctx.fillRect(W / 2 - 1, 0, 2, H);
                ctx.shadowColor = c.accent; ctx.shadowBlur = 16 * beat;
                ctx.beginPath(); ctx.arc(W / 2, 5, 3 + 2 * beat, 0, 7); ctx.fill();
                ctx.shadowBlur = 0;
                ctx.font = `600 13px ${c.mono}`; ctx.textAlign = 'left';
                const label = `${TITLE}  ${bpm} bpm  ${key}`;
                const w = ctx.measureText(label).width;
                ctx.fillStyle = c.bg; ctx.fillRect(W < 600 ? 12 : 22, H - 27, w + 12, 21);
                ctx.fillStyle = c.bright; ctx.fillText(label, W < 600 ? 18 : 28, H - 16);
            }
            ctx.globalAlpha = 1;
        },
    });
})();
