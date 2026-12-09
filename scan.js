/* ZAP QR 읽기 — 카메라·사진 모두 브라우저 안에서만 분석 */
(() => {
    const $ = id => document.getElementById(id);
    const EN = document.documentElement.lang === 'en';
    const tx = (k, e) => EN ? e : k;
    const JSQR = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js';
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    function toast(m) { const t = $('toast'); if (!t) return; t.textContent = m; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2400); }
    const msg = t => { const m = $('qs-msg'); m.textContent = t || ''; m.hidden = !t; };

    /* ---------- 디코더: BarcodeDetector 우선, 없으면 jsQR ---------- */
    let detector = null, jsqrP = null;
    async function getDetector() {
        if (detector !== null) return detector;
        try { if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) return detector = new BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { }
        return detector = false;
    }
    function jsqr() {
        if (window.jsQR) return Promise.resolve(window.jsQR);
        return jsqrP = jsqrP || new Promise((ok, no) => { const s = document.createElement('script'); s.src = JSQR; s.onload = () => ok(window.jsQR); s.onerror = () => { jsqrP = null; no(new Error('lib')); }; document.head.appendChild(s); });
    }
    const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
    async function decode(src, w, h) {
        const d = await getDetector();
        if (d) { try { const r = await d.detect(src); if (r && r.length) return r[0].rawValue; } catch (e) { } }
        const lib = await jsqr();
        const s = Math.min(1, 1000 / Math.max(w, h)); cv.width = Math.round(w * s); cv.height = Math.round(h * s);
        cx.drawImage(src, 0, 0, cv.width, cv.height);
        const img = cx.getImageData(0, 0, cv.width, cv.height), r = lib(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
        return r ? r.data : null;
    }

    /* ---------- 결과 해석 ---------- */
    function parseWifi(t) {
        const g = k => { const m = t.match(new RegExp('[;:]' + k + ':((?:\\\\.|[^;])*)', 'i')); return m ? m[1].replace(/\\(.)/g, '$1') : ''; };
        return { ssid: g('S'), pass: g('P'), type: g('T') || 'nopass', hidden: /;H:true/i.test(t) };
    }
    const SHORT = /^(bit\.ly|t\.co|tinyurl\.com|goo\.gl|han\.gl|me2\.kr|vo\.la|url\.kr|is\.gd|buly\.kr|c11\.kr|t\.ly|rebrand\.ly|cutt\.ly|ow\.ly|shorturl\.at)$/i;
    function urlWarn(u) {
        const w = [];
        let p; try { p = new URL(u); } catch (e) { return [tx('주소 형식이 이상해요. 열지 않는 게 좋아요.', 'The address looks malformed. Better not to open it.')]; }
        if (p.protocol !== 'https:') w.push(tx('보안 연결(https)이 아니에요.', 'This is not a secure (https) link.'));
        if (SHORT.test(p.hostname)) w.push(tx('단축 주소라 실제로 어디로 가는지 알 수 없어요.', 'This is a short link, so the real destination is hidden.'));
        if (/^\d+\.\d+\.\d+\.\d+$/.test(p.hostname)) w.push(tx('도메인 대신 숫자 IP 주소예요. 피싱에 자주 쓰여요.', 'It uses a raw IP address instead of a domain, common in phishing.'));
        if (/xn--/.test(p.hostname)) w.push(tx('비슷하게 생긴 글자로 위장한 주소일 수 있어요.', 'The domain may use look-alike characters.'));
        if (/\.(apk|exe|ipa)(\?|$)/i.test(p.pathname)) w.push(tx('앱 설치 파일을 내려받는 링크예요. 절대 설치하지 마세요.', 'This link downloads an app installer. Do not install it.'));
        return w;
    }
    function show(text) {
        const R = $('qs-res'); let type = tx('텍스트', 'Text'), body = '', acts = [], warn = '';
        const copyBtn = (v, l) => '<button class="btn sub" data-copy="' + esc(v) + '"><i class="fa-regular fa-copy"></i>' + (l || tx('복사', 'Copy')) + '</button>';
        if (/^https?:\/\//i.test(text)) {
            type = tx('링크', 'Link'); let host = ''; try { host = new URL(text).hostname; } catch (e) { }
            body = '<p class="qs-val">' + esc(text) + '</p>' + (host ? '<div class="qs-kv"><b>' + tx('도메인', 'Domain') + '</b><span>' + esc(host) + '</span></div>' : '');
            const w = urlWarn(text);
            warn = w.length ? '<p class="qs-warn"><i class="fa-solid fa-triangle-exclamation"></i> ' + w.map(esc).join('<br>') + '</p>'
                : '<p class="qs-warn ok"><i class="fa-solid fa-circle-info"></i> ' + tx('주소가 아는 곳인지 확인하고 열어 주세요. 문자·전단지 QR은 큐싱일 수 있어요.', 'Make sure you recognize this address before opening. QR codes on flyers or texts can be phishing.') + '</p>';
            acts = ['<a class="btn" href="' + esc(text) + '" target="_blank" rel="noopener noreferrer nofollow"><i class="fa-solid fa-arrow-up-right-from-square"></i>' + tx('링크 열기', 'Open link') + '</a>', copyBtn(text)];
        } else if (/^WIFI:/i.test(text)) {
            const f = parseWifi(text); type = tx('와이파이', 'Wi-Fi');
            body = '<div class="qs-kv"><b>' + tx('이름', 'Network') + '</b><span>' + esc(f.ssid) + '</span><b>' + tx('비밀번호', 'Password') + '</b><span>' + esc(f.pass || tx('(없음)', '(none)')) + '</span><b>' + tx('보안', 'Security') + '</b><span>' + esc(f.type) + '</span></div>';
            acts = [f.pass ? copyBtn(f.pass, tx('비밀번호 복사', 'Copy password')) : '', copyBtn(f.ssid, tx('이름 복사', 'Copy name'))];
        } else if (/^tel:/i.test(text)) {
            const n = text.slice(4); type = tx('전화번호', 'Phone');
            body = '<p class="qs-val">' + esc(n) + '</p>'; acts = ['<a class="btn" href="tel:' + esc(n) + '"><i class="fa-solid fa-phone"></i>' + tx('전화 걸기', 'Call') + '</a>', copyBtn(n)];
        } else if (/^mailto:/i.test(text)) {
            const m = text.slice(7).split('?')[0]; type = tx('이메일', 'Email');
            body = '<p class="qs-val">' + esc(m) + '</p>'; acts = ['<a class="btn" href="' + esc(text) + '"><i class="fa-solid fa-envelope"></i>' + tx('메일 쓰기', 'Write email') + '</a>', copyBtn(m)];
        } else if (/^(SMSTO|SMS):/i.test(text)) {
            const p = text.split(':'); type = tx('문자', 'SMS');
            body = '<div class="qs-kv"><b>' + tx('받는 번호', 'To') + '</b><span>' + esc(p[1] || '') + '</span><b>' + tx('내용', 'Message') + '</b><span>' + esc(p.slice(2).join(':')) + '</span></div>';
            warn = '<p class="qs-warn"><i class="fa-solid fa-triangle-exclamation"></i> ' + tx('QR로 문자를 보내게 하는 건 유료 문자 사기일 수 있어요.', 'QR codes that make you send a text can be premium-SMS scams.') + '</p>';
            acts = [copyBtn(text)];
        } else if (/^BEGIN:VCARD/i.test(text) || /^MECARD:/i.test(text)) {
            type = tx('연락처', 'Contact');
            const g = re => { const m = text.match(re); return m ? m[1].replace(/\\(.)/g, '$1').trim() : ''; };
            const name = g(/(?:^|\n)FN[^:]*:(.*)/i) || g(/MECARD:N:([^;]*)/i) || g(/(?:^|\n)N[^:]*:(.*)/i), tel = g(/TEL[^:]*:([^\n;]*)/i), mail = g(/EMAIL[^:]*:([^\n;]*)/i);
            body = '<div class="qs-kv"><b>' + tx('이름', 'Name') + '</b><span>' + esc(name) + '</span>' + (tel ? '<b>' + tx('전화', 'Phone') + '</b><span>' + esc(tel) + '</span>' : '') + (mail ? '<b>' + tx('이메일', 'Email') + '</b><span>' + esc(mail) + '</span>' : '') + '</div>';
            acts = [copyBtn(text, tx('전체 복사', 'Copy all'))];
        } else {
            body = '<p class="qs-val">' + esc(text) + '</p>'; acts = [copyBtn(text)];
        }
        R.innerHTML = '<span class="qs-type">' + type + '</span>' + body + warn + '<div class="qs-btns">' + acts.filter(Boolean).join('') + '</div>';
        R.hidden = false; R.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (navigator.vibrate) try { navigator.vibrate(40); } catch (e) { }
    }
    $('qs-res').addEventListener('click', async e => {
        const b = e.target.closest('[data-copy]'); if (!b) return;
        try { await navigator.clipboard.writeText(b.dataset.copy); toast(tx('복사했어요.', 'Copied.')); } catch (er) { toast(tx('복사하지 못했어요.', 'Could not copy.')); }
    });

    /* ---------- 카메라 ---------- */
    let stream = null, timer = 0;
    async function startCam() {
        msg(''); $('qs-res').hidden = true;
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { msg(tx('이 브라우저는 카메라를 쓸 수 없어요. 사진에서 읽기를 써 주세요.', 'This browser cannot use the camera. Try Read from image.')); return; }
        try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false }); }
        catch (e) { msg(tx('카메라를 켤 수 없어요. 카메라 권한을 허용했는지 확인해 주세요.', 'Could not start the camera. Please check camera permission.')); return; }
        const v = $('qs-video'); v.srcObject = stream; $('qs-cam').hidden = false; $('drop').hidden = true; await v.play().catch(() => { });
        msg(tx('QR을 네모 칸 안에 맞춰 주세요', 'Fit the QR code inside the square'));
        getDetector(); if (!detector) jsqr().catch(() => msg(tx('읽기 모듈을 불러오지 못했어요. 새로고침해 주세요.', 'Could not load the reader. Please refresh.')));
        const loop = async () => {
            if (!stream) return;
            if (v.readyState >= 2 && v.videoWidth) {
                try { const t = await decode(v, v.videoWidth, v.videoHeight); if (t) { stopCam(); msg(''); show(t); return; } } catch (e) { }
            }
            timer = setTimeout(loop, 180);
        };
        loop();
    }
    function stopCam() {
        clearTimeout(timer); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null;
        $('qs-cam').hidden = true; $('drop').hidden = false;
    }
    $('qs-cam-go').onclick = () => { if (stream) stopCam(); else startCam(); };
    $('qs-stop').onclick = () => { stopCam(); msg(''); };
    document.addEventListener('visibilitychange', () => { if (document.hidden && stream) stopCam(); });

    /* ---------- 사진에서 읽기 ---------- */
    async function fromFile(f) {
        if (!f || !/^image\//.test(f.type)) { toast(tx('사진 파일만 읽을 수 있어요.', 'Only image files can be read.')); return; }
        stopCam(); msg(tx('읽는 중…', 'Reading…'));
        const url = URL.createObjectURL(f), img = new Image();
        img.onload = async () => {
            try {
                let t = await decode(img, img.naturalWidth, img.naturalHeight);
                if (!t) { // 큰 캡처에서 작은 QR: 원본 크기로 한 번 더
                    const lib = await jsqr(); const s = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
                    cv.width = Math.round(img.naturalWidth * s); cv.height = Math.round(img.naturalHeight * s); cx.drawImage(img, 0, 0, cv.width, cv.height);
                    const d = cx.getImageData(0, 0, cv.width, cv.height), r = lib(d.data, d.width, d.height, { inversionAttempts: 'attemptBoth' }); t = r ? r.data : null;
                }
                if (t) { msg(''); show(t); } else { msg(tx('사진에서 QR을 찾지 못했어요. QR 부분만 크게 잘라서 다시 넣어 보세요.', 'No QR code found. Try cropping closer to the QR code.')); $('qs-res').hidden = true; }
            } catch (e) { msg(tx('읽기 모듈을 불러오지 못했어요. 새로고침해 주세요.', 'Could not load the reader. Please refresh.')); }
            URL.revokeObjectURL(url);
        };
        img.onerror = () => { msg(tx('이 사진은 열 수 없어요.', 'This image cannot be opened.')); URL.revokeObjectURL(url); };
        img.src = url;
    }
    const inp = $('file'), drop = $('drop');
    inp.addEventListener('change', () => { fromFile(inp.files[0]); inp.value = ''; });
    ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', e => fromFile((e.dataTransfer.files || [])[0]));
    document.addEventListener('paste', e => { const it = [...(e.clipboardData ? e.clipboardData.items : [])].find(x => /^image\//.test(x.type)); if (it) fromFile(it.getAsFile()); });
    window.ZAP_SCAN = { show, decode, parseWifi, urlWarn };
})();
