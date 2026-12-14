/**
 * Lyrics Footer System
 * Handles cycling lyrics display in the footer
 */

(() => {
    let lyricsData = [];
    let currentIndex = 0;
    let autoChangeTimer = null;
    let paused = false;
    const AUTO_CHANGE_INTERVAL = 45000; // 45 seconds

    /**
     * Fisher-Yates shuffle algorithm
     */
    function shuffleArray(array) {
        const arr = [...array];
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    /**
     * Fetch lyrics from the static JSON file
     */
    async function fetchLyrics() {
        if (!document.getElementById('footer-lyrics')) return;
        try {
            const response = await fetch('/static/data/lyrics.json');
            if (!response.ok) throw new Error('Failed to fetch lyrics');
            const data = await response.json();
            lyricsData = shuffleArray(data);
            reserveTallest();
            // the mono webfont can land after this; widths differ, so measure again
            if (document.fonts) document.fonts.ready.then(reserveTallest);
            displayCurrentLyric();
            startAutoChange();
        } catch (error) {
            console.error('Error loading lyrics:', error);
            displayFallback();
        }
    }

    /**
     * Hold the box at the height of the longest lyric (and longest song line)
     * at the current width, so cycling never moves the buttons under the cursor.
     */
    function reserveTallest() {
        const lyricsEl = document.getElementById('footer-lyrics');
        const songInfoEl = document.getElementById('footer-song-info');
        if (!lyricsEl || !songInfoEl || !lyricsData.length) return;
        const width = lyricsEl.getBoundingClientRect().width;
        if (!width) return;

        const probe = document.createElement('div');
        probe.setAttribute('aria-hidden', 'true');
        probe.style.cssText = `position:absolute;left:-9999px;top:0;visibility:hidden;width:${width}px;`;
        const lyricProbe = lyricsEl.cloneNode(false);
        const songProbe = songInfoEl.cloneNode(false);
        lyricProbe.removeAttribute('id');
        songProbe.removeAttribute('id');
        lyricProbe.style.cssText = 'min-height:0;opacity:1;transform:none;';
        songProbe.style.cssText = 'min-height:0;opacity:1;';
        probe.append(lyricProbe, songProbe);
        lyricsEl.parentNode.appendChild(probe);

        let lyricMax = 0;
        let songMax = 0;
        for (const lyric of lyricsData) {
            lyricProbe.innerHTML = lyric.lyrics.replace(/\n/g, '<br>');
            songProbe.textContent = `${lyric.song} — ${lyric.artist}`;
            lyricMax = Math.max(lyricMax, lyricProbe.getBoundingClientRect().height);
            songMax = Math.max(songMax, songProbe.getBoundingClientRect().height);
        }
        probe.remove();

        lyricsEl.style.minHeight = `${Math.ceil(lyricMax)}px`;
        songInfoEl.style.minHeight = `${Math.ceil(songMax)}px`;
    }

    // re-measure when the box changes width (window resize, rotation)
    let lastWidth = 0;
    if ('ResizeObserver' in window) {
        const watch = () => {
            const box = document.querySelector('.home-lyrics');
            if (!box) return;
            new ResizeObserver(([entry]) => {
                const w = Math.round(entry.contentRect.width);
                if (w === lastWidth) return;
                lastWidth = w;
                reserveTallest();
            }).observe(box);
        };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch);
        else watch();
    }

    /**
     * Display the current lyric
     */
    function displayCurrentLyric() {
        const lyricsEl = document.getElementById('footer-lyrics');
        const songInfoEl = document.getElementById('footer-song-info');

        if (!lyricsEl || !songInfoEl || !lyricsData.length) return;

        const lyric = lyricsData[currentIndex];

        // Fade out
        lyricsEl.style.opacity = '0';
        songInfoEl.style.opacity = '0';
        lyricsEl.style.transform = 'translateY(10px)';

        setTimeout(() => {
            // Update content
            lyricsEl.innerHTML = lyric.lyrics.replace(/\n/g, '<br>');
            songInfoEl.textContent = `${lyric.song} — ${lyric.artist}`;

            // Fade in
            lyricsEl.style.opacity = '1';
            songInfoEl.style.opacity = '1';
            lyricsEl.style.transform = 'translateY(0)';
        }, 300);
    }

    /**
     * Display fallback message on error
     */
    function displayFallback() {
        const lyricsEl = document.getElementById('footer-lyrics');
        const songInfoEl = document.getElementById('footer-song-info');

        if (lyricsEl) lyricsEl.textContent = 'Music speaks what cannot be expressed.';
        if (songInfoEl) songInfoEl.textContent = '';
    }

    /**
     * Change to next lyric
     */
    function nextLyric() {
        if (!lyricsData.length) return;
        currentIndex = (currentIndex + 1) % lyricsData.length;
        displayCurrentLyric();
        resetAutoChange();
    }

    /**
     * Start auto-change timer
     */
    function startAutoChange() {
        if (paused) return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        autoChangeTimer = setInterval(() => {
            nextLyric();
        }, AUTO_CHANGE_INTERVAL);
    }

    /**
     * Reset auto-change timer (after manual change)
     */
    function resetAutoChange() {
        if (autoChangeTimer) {
            clearInterval(autoChangeTimer);
            autoChangeTimer = null;
        }
        startAutoChange();
    }

    // Pause rotation while a game is running so layout shifts from a
    // new lyric don't push the iframe around.
    document.addEventListener('doom:start', () => {
        paused = true;
        if (autoChangeTimer) {
            clearInterval(autoChangeTimer);
            autoChangeTimer = null;
        }
    });
    document.addEventListener('doom:exit', () => {
        paused = false;
        if (lyricsData.length) startAutoChange();
    });

    // Expose the change function globally
    window.changeFooterLyric = nextLyric;

    // Initialize when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', fetchLyrics);
    } else {
        fetchLyrics();
    }
})();
