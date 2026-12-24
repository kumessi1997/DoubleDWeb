// VF3 HMI Concept blog post: click-to-load Rive demo driven through postMessage
// (see projects/vf3-hmi-concept/index.html), click-to-load YouTube videos, image lightbox.
(function () {
    const ACCENTS = { spiderman: '#D91E2D', yellow: '#FFA51F', black: '#0B74B2', pink: '#FF7AB8', vietnamflag: '#E0A83E' };

    /* ---------- Live demo ---------- */
    const frameBox = document.getElementById('demo-frame');
    const poster = document.getElementById('demo-poster');
    const controls = Array.from(document.querySelectorAll('[data-vf3]'));
    const speed = document.getElementById('speed');
    const speedOut = document.getElementById('speed-out');
    let iframe = null, ready = false;
    const queue = [];

    function send(cmd) {
        if (!iframe) { queue.push(cmd); startDemo(); return; }
        if (!ready) { queue.push(cmd); return; }
        iframe.contentWindow.postMessage({ vf3: cmd }, location.origin);
    }

    function startDemo() {
        if (iframe || !frameBox) return;
        iframe = document.createElement('iframe');
        iframe.src = frameBox.dataset.src;
        iframe.title = frameBox.dataset.title || 'VF3 HMI Concept';
        iframe.allow = 'fullscreen';
        frameBox.appendChild(iframe);
        if (poster) poster.remove();
        setDisabled(true);
    }

    function setDisabled(d) {
        controls.forEach((b) => { b.disabled = d; });
        if (speed) speed.disabled = d;
    }

    // Reflect the demo's state on the buttons (it also changes from the keyboard inside the demo)
    function sync(s) {
        document.documentElement.style.setProperty('--accent', ACCENTS[s.theme] || '#f7941d');
        controls.forEach((b) => {
            const cmd = parse(b.dataset.vf3);
            if (!cmd) return;
            let on = false;
            if (cmd.theme) on = s.theme === cmd.theme;
            else if ('prNd' in cmd) on = s.prNd === cmd.prNd;
            else if ('status' in cmd) on = s.status === cmd.status;
            else if ('in_out' in cmd) on = s.in_out === cmd.in_out;
            else if (cmd.toggle) on = !!s[cmd.toggle];
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', on);
        });
        if (speed) {
            speed.disabled = !ready || s.prNd !== 3;
            if (s.prNd !== 3) { speed.value = 0; speedOut.textContent = '0 km/h'; }
        }
    }

    function parse(raw) { try { return JSON.parse(raw); } catch (e) { return null; } }

    window.addEventListener('message', (e) => {
        if (e.origin !== location.origin || !e.data) return;
        if (e.data.vf3Ready) {
            ready = true;
            setDisabled(false);
            while (queue.length) send(queue.shift());
        }
        if (e.data.vf3State) sync(e.data.vf3State);
    });

    if (poster) poster.addEventListener('click', startDemo);
    controls.forEach((btn) => btn.addEventListener('click', () => { const c = parse(btn.dataset.vf3); if (c) send(c); }));
    if (speed) {
        speed.addEventListener('input', () => {
            speedOut.textContent = speed.value + ' km/h';
            send({ speed: +speed.value });
        });
    }

    /* ---------- YouTube: click to load, youtube-nocookie ---------- */
    // data-yt accepts a video ID or any YouTube link. Empty = video not uploaded yet.
    function ytId(v) {
        v = (v || '').trim();
        if (!v) return '';
        if (/^[\w-]{11}$/.test(v)) return v;
        const m = v.match(/(?:youtu\.be\/|v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/);
        return m ? m[1] : '';
    }
    document.querySelectorAll('.yt').forEach((box) => {
        const id = ytId(box.dataset.yt);
        const btn = box.querySelector('.yt-poster');
        const label = box.querySelector('.play-label');
        const badge = box.querySelector('.yt-badge');
        if (!id) {
            box.classList.add('pending');
            if (label) label.textContent = 'Video sắp lên YouTube';
            if (badge) badge.textContent = 'Sắp ra mắt';
            if (btn) { btn.disabled = true; btn.setAttribute('aria-label', 'Video chưa được đăng'); }
            return;
        }
        btn.addEventListener('click', () => {
            const f = document.createElement('iframe');
            f.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0&modestbranding=1&playsinline=1';
            f.title = box.dataset.title || 'Video demo';
            f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
            f.allowFullscreen = true;
            f.referrerPolicy = 'strict-origin-when-cross-origin';
            box.appendChild(f);
            btn.remove();
        });
    });

    /* ---------- Lightbox ---------- */
    const lb = document.getElementById('lightbox');
    if (lb) {
        const img = lb.querySelector('img');
        document.querySelectorAll('[data-full]').forEach((el) => {
            el.addEventListener('click', () => { img.src = el.dataset.full; img.alt = el.dataset.alt || ''; lb.classList.add('open'); });
        });
        lb.addEventListener('click', () => lb.classList.remove('open'));
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') lb.classList.remove('open'); });
    }
})();
