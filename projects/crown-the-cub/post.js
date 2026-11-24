// Behaviour for the Crown the Cub blog post.
// On page open both Rive frames start downloading, each with its own % loader:
//  - the game frame warms the browser cache with myproject.riv, then inserts the game iframe
//    (whose own request is served from that cache);
//  - the rig playground loads rig.riv (the game file plus the blog-only "Rig ..." artboards; it is
//    kept separate because adding artboards shifts export indices and breaks the game's scripts).
(function () {
    const GAME_RIV = '/projects/crown-the-cub/myproject.riv?v=20261124';
    const RIG_RIV = '/projects/crown-the-cub/rig.riv?v=20261124';
    const RUNTIME = 'https://cdn.jsdelivr.net/npm/@rive-app/webgl2@2.47.1/rive.js';
    const CIRC = 2 * Math.PI * 52;

    function loaderUI(el) {
        return {
            progress(fraction) {
                if (!el) return;
                if (fraction == null) { el.classList.add('indeterminate'); return; }
                el.classList.remove('indeterminate');
                el.querySelector('.pct b').textContent = Math.round(fraction * 100);
                el.querySelector('.bar').style.strokeDashoffset = String(CIRC * (1 - fraction));
            },
            error(msg) {
                if (!el) return;
                el.classList.add('error'); el.classList.remove('indeterminate');
                el.querySelector('.lbl').textContent = msg;
            },
        };
    }

    // Streams the file so we can report progress; falls back to a spinner without Content-Length.
    async function fetchWithProgress(url, ui) {
        const res = await fetch(url);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const total = parseInt(res.headers.get('Content-Length') || '0', 10);
        if (!res.body || !total) { ui.progress(null); return res.arrayBuffer(); }
        const reader = res.body.getReader();
        const out = new Uint8Array(total);
        let got = 0;
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            if (got + value.length > out.length) { ui.progress(null); return new Blob([out.slice(0, got), value]).arrayBuffer(); }
            out.set(value, got);
            got += value.length;
            ui.progress(got / total);
        }
        ui.progress(1);
        return out.buffer;
    }
    function loadRuntime() {
        if (window.rive) return Promise.resolve();
        return new Promise((ok, fail) => {
            const s = document.createElement('script');
            s.src = RUNTIME; s.onload = ok; s.onerror = () => fail(new Error('runtime'));
            document.head.appendChild(s);
        });
    }

    // ---- Game demo (phone frame) ----
    function startGame() {
        const box = document.getElementById('demo-frame');
        if (!box || box.querySelector('iframe')) return;
        const iframe = document.createElement('iframe');
        iframe.src = box.dataset.src;
        iframe.title = box.dataset.title || 'Crown the Cub';
        iframe.allow = 'autoplay; fullscreen';
        // Give the game a moment to draw its first frame before the loader fades out.
        iframe.addEventListener('load', () => setTimeout(() => box.classList.add('loaded'), 400));
        box.appendChild(iframe);
    }

    // ---- Rig playground ----
    // One "Rig <Animal>" artboard per character, all bound to the same RigVM view model
    // (numbers -1..1 per joystick axis, plus `hen` for the chick).
    const rig = (function () {
        const root = document.getElementById('rig-play');
        if (!root) return null;
        const stage = root.querySelector('.rig-stage');
        const canvas = document.getElementById('rig-canvas');
        const status = document.getElementById('rig-status');
        const mouthPad = document.getElementById('pad-mouth');
        const henBtn = document.getElementById('rig-hen');
        const tabs = Array.from(root.querySelectorAll('[data-animal]'));
        const pads = Array.from(root.querySelectorAll('.pad'));
        // Rest values match each character's idle pose in the game.
        const ANIMALS = {
            lion:     { artboard: 'Rig Lion',     sm: 'Su Tu Machine',   mouthRest: [-0.75, 0] },
            giraffe:  { artboard: 'Rig Giraffe',  sm: 'Huou Machine',    mouthRest: [-0.75, 0] },
            elephant: { artboard: 'Rig Elephant', sm: 'Voi Machine',     mouthRest: [-0.75, 0] },
            chick:    { artboard: 'Rig Chick',    sm: 'Chicken Machine', mouthRest: [-0.75, -0.875], mouth2D: true, hen: true },
        };
        let current = 'lion', buffer = null, r = null, vmi = null;

        function say(msg) { status.textContent = msg; status.hidden = !msg; }
        function setNum(name, v) {
            const p = vmi && name ? vmi.number(name) : null;
            if (p) p.value = v;
        }
        function place(pad, x, y) {
            const b = pad.getBoundingClientRect();
            pad.querySelector('.knob').style.transform =
                'translate(' + (x * (b.width / 2 - 14)) + 'px,' + (y * (b.height / 2 - 14)) + 'px)';
        }
        function apply(pad, x, y) {
            place(pad, x, y);
            setNum(pad.dataset.x, x);
            // Hands use "up = positive" in the file, so screen Y is flipped for them.
            setNum(pad.dataset.y, pad.hasAttribute('data-invert-y') ? -y : y);
        }
        function rest(pad) { apply(pad, parseFloat(pad.dataset.restX || 0), parseFloat(pad.dataset.restY || 0)); }

        function configure(key) {
            const a = ANIMALS[key];
            // Mouth: horizontal slider for most, 2D pad for the chick (its mouth also opens).
            mouthPad.classList.toggle('pad-h', !a.mouth2D);
            if (a.mouth2D) mouthPad.dataset.y = 'mouthY'; else delete mouthPad.dataset.y;
            mouthPad.dataset.restX = a.mouthRest[0];
            mouthPad.dataset.restY = a.mouthRest[1];
            henBtn.hidden = !a.hen;
            henBtn.setAttribute('aria-pressed', 'false');
            tabs.forEach((t) => t.classList.toggle('active', t.dataset.animal === key));
        }

        pads.forEach((pad) => {
            function move(e) {
                const b = pad.getBoundingClientRect();
                const clamp = (v) => Math.max(-1, Math.min(1, v));
                const x = pad.dataset.x ? clamp((e.clientX - b.left - b.width / 2) / (b.width / 2 - 14)) : 0;
                const y = pad.dataset.y ? clamp((e.clientY - b.top - b.height / 2) / (b.height / 2 - 14)) : 0;
                apply(pad, x, y);
            }
            pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); pad.classList.add('dragging'); move(e); });
            pad.addEventListener('pointermove', (e) => { if (pad.classList.contains('dragging')) move(e); });
            const end = () => pad.classList.remove('dragging');
            pad.addEventListener('pointerup', end);
            pad.addEventListener('pointercancel', end);
        });
        document.getElementById('rig-reset').addEventListener('click', () => {
            pads.forEach(rest);
            if (vmi && vmi.boolean('hen')) { vmi.boolean('hen').value = false; henBtn.setAttribute('aria-pressed', 'false'); }
        });
        henBtn.addEventListener('click', () => {
            const p = vmi && vmi.boolean('hen');
            if (!p) return;
            p.value = !p.value;
            henBtn.setAttribute('aria-pressed', String(p.value));
        });

        function mount(key) {
            const a = ANIMALS[key];
            current = key;
            configure(key);
            root.classList.remove('ready');
            if (r) { r.cleanup(); r = null; vmi = null; }
            r = new rive.Rive({
                buffer: buffer,
                canvas: canvas,
                artboard: a.artboard,
                stateMachines: a.sm,
                autoplay: true,
                autoBind: true,
                layout: new rive.Layout({ fit: rive.Fit.Contain, alignment: rive.Alignment.Center }),
                onLoad: () => {
                    if (current !== key) return;
                    r.resizeDrawingSurfaceToCanvas();
                    vmi = r.viewModelInstance;
                    if (!vmi || !vmi.number('headX')) {
                        say('File .riv chưa có artboard rig (RigVM). Cần xuất lại file từ Rive.');
                        return;
                    }
                    say('');
                    stage.classList.add('loaded');
                    root.classList.add('ready');
                    pads.forEach(rest);
                },
                onLoadError: () => say('Không tải được artboard ' + a.artboard + '.'),
            });
        }

        configure(current);
        pads.forEach((pad) => place(pad, parseFloat(pad.dataset.restX || 0), parseFloat(pad.dataset.restY || 0)));
        tabs.forEach((t) => t.addEventListener('click', () => {
            if (buffer) mount(t.dataset.animal);
            else { current = t.dataset.animal; configure(current); }
        }));
        window.addEventListener('resize', () => { if (r) r.resizeDrawingSurfaceToCanvas(); });

        return { start(buf) { buffer = buf; mount(current); } };
    })();

    // ---- Start everything on page open ----
    const NET_ERR = 'Không tải được Rive. Kiểm tra kết nối mạng rồi tải lại trang.';
    const gameBox = document.getElementById('demo-frame');
    if (gameBox) {
        const ui = loaderUI(gameBox.querySelector('[data-riv-loader]'));
        fetchWithProgress(GAME_RIV, ui).then(startGame).catch(() => ui.error(NET_ERR));
    }
    if (rig) {
        const ui = loaderUI(document.querySelector('.rig-stage [data-riv-loader]'));
        Promise.all([fetchWithProgress(RIG_RIV, ui), loadRuntime()])
            .then(([buf]) => rig.start(buf))
            .catch(() => ui.error(NET_ERR));
    }

    // ---- Image lightbox ----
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
