// Shared behaviour for the VF7 HMI blog posts: click-to-load demo, controls that drive the demo
// through postMessage (see projects/vf7-hmi/index.html), light/dark compare slider, image lightbox.
(function () {
    const frameBox = document.getElementById('demo-frame');
    const poster = document.getElementById('demo-poster');
    const controls = Array.from(document.querySelectorAll('[data-vf7]'));
    let iframe = null;
    let ready = false;
    const queue = [];

    function send(cmd) {
        if (!iframe) { queue.push(cmd); startDemo(); return; }
        if (!ready) { queue.push(cmd); return; }
        iframe.contentWindow.postMessage({ vf7: cmd }, location.origin);
    }

    function startDemo() {
        if (iframe || !frameBox) return;
        iframe = document.createElement('iframe');
        iframe.src = frameBox.dataset.src;
        iframe.title = frameBox.dataset.title || 'VF7 HMI Concept';
        iframe.allow = 'fullscreen; autoplay';
        frameBox.appendChild(iframe);
        if (poster) poster.remove();
        controls.forEach((b) => { b.disabled = true; });
    }

    window.addEventListener('message', (e) => {
        if (e.origin !== location.origin || !e.data || !e.data.vf7Ready) return;
        ready = true;
        controls.forEach((b) => { b.disabled = false; });
        while (queue.length) send(queue.shift());
    });

    if (poster) poster.addEventListener('click', startDemo);

    // data-vf7='{"section":1}' sets values; data-group marks one active button per group;
    // data-toggle="doorFL" flips a 0/1 property; data-vf7="replay" replays the start-up scene.
    const toggles = {};
    controls.forEach((btn) => {
        btn.addEventListener('click', () => {
            const raw = btn.dataset.vf7;
            if (btn.dataset.toggle) {
                const name = btn.dataset.toggle;
                toggles[name] = toggles[name] ? 0 : 1;
                btn.classList.toggle('on', !!toggles[name]);
                send({ [name]: toggles[name] });
                return;
            }
            const cmd = raw === 'replay' ? 'replay' : JSON.parse(raw);
            if (btn.dataset.group) {
                document.querySelectorAll('[data-group="' + btn.dataset.group + '"]').forEach((b) => b.classList.toggle('on', b === btn));
            }
            send(cmd);
        });
    });

    // light / dark compare
    document.querySelectorAll('.compare').forEach((box) => {
        const input = box.querySelector('input');
        const set = () => box.style.setProperty('--pos', input.value + '%');
        input.addEventListener('input', set);
        set();
    });

    // lightbox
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
