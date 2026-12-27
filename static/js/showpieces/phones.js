// Recordings playing on phones (Steady, LiDAR Lense). They loop for as long as
// they are on screen; if the browser stops one, it is started again.
(function () {
    'use strict';
    const { reduced } = window.Showpiece;
    document.querySelectorAll('.sp-phone video').forEach(video => {
        if (reduced) { video.controls = true; return; }       // a still, unless asked to play
        let visible = false;
        const sync = () => {
            if (!visible) video.pause();
            else if (video.paused) video.play().catch(() => { });   // blocked autoplay leaves the still
        };
        new IntersectionObserver(entries => {
            visible = entries[entries.length - 1].isIntersecting;
            sync();
        }).observe(video);
        ['pause', 'ended', 'canplay'].forEach(e => video.addEventListener(e, () => { if (visible) sync(); }));
        document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
        window.addEventListener('pageshow', sync);
        // some browsers (Low Power Mode on iPhones) only allow it after a touch
        document.addEventListener('pointerdown', sync, { passive: true });
    });
})();
