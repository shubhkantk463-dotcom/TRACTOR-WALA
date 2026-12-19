/* =============================================================
   TRACTOR WALA — UI kit (icons, toast, modal, motion fx)
   ============================================================= */
(function () {
  const TW = (window.TW = window.TW || {});
  const UI = (TW.ui = {});

  /* ---------------------------------------------------------
     icon set — 24x24 stroke icons
     --------------------------------------------------------- */
  const P = {
    home: '<path d="M4 11.5 12 4l8 7.5"/><path d="M6 10.5V20h12v-9.5"/><path d="M10 20v-5h4v5"/>',
    diary: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v18H6.5A1.5 1.5 0 0 1 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 1 6.5 18H19"/><path d="M9 8h7M9 12h7"/>',
    khata: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v14H6.5A2.5 2.5 0 0 0 4 19.5z"/><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20v4H6.5A2.5 2.5 0 0 1 4 19.5z"/><path d="M9 7.5h7M9 11h5"/>',
    hisab: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5z"/><path d="M3 10h18"/><circle cx="7" cy="14.5" r="1.4"/><circle cx="12" cy="14.5" r="1.4"/>',
    mic: '<rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21M8.5 21h7"/>',
    micOff: '<path d="M9 5.5A3 3 0 0 1 15 6v4"/><path d="M15 13a3 3 0 0 1-6-1.5V8"/><path d="M5.5 11a6.5 6.5 0 0 0 10.2 5.3M18.5 11v.5"/><path d="M12 17.5V21M8.5 21h7"/><path d="M3 3l18 18"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="M4.5 12.5 9.5 17.5 19.5 7"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    print: '<path d="M7 9V3h10v6"/><path d="M5 9h14a2 2 0 0 1 2 2v6h-4"/><path d="M7 17H3v-6a2 2 0 0 1 2-2"/><rect x="7" y="14" width="10" height="7"/>',
    share: '<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="M8.2 10.8 15.8 6.8M8.2 13.2l7.6 4"/>',
    download: '<path d="M12 3v11"/><path d="M8 10.5 12 14.5l4-4"/><path d="M4 17v3h16v-3"/>',
    upload: '<path d="M12 15V4"/><path d="M8 7.5 12 3.5l4 4"/><path d="M4 17v3h16v-3"/>',
    whatsapp: '<path d="M3.5 20.5 5 16.4A8 8 0 1 1 8 19.2z"/><path d="M9 9.2c0 3.2 2.6 5.6 5.6 5.6.5 0 .9-.4.9-.9v-.9l-1.7-.8-.9.9c-1.1-.5-2-1.4-2.4-2.4l.9-.9-.8-1.7h-.9c-.5 0-.7.4-.7 1.1z"/>',
    image: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="8.5" cy="10" r="1.6"/><path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5"/>',
    trash: '<path d="M4 7h16"/><path d="M9.5 7V4.5h5V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10.5 11v5M13.5 11v5"/>',
    edit: '<path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M14.5 7.5 17 10"/>',
    lock: '<rect x="5" y="10" width="14" height="10" rx="2.5"/><path d="M8.5 10V7.5a3.5 3.5 0 0 1 7 0V10"/>',
    phone: '<path d="M6 3.5h3l1.5 4-2 1.5a12 12 0 0 0 6.5 6.5l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4 5.7 2 2 0 0 1 6 3.5z"/>',
    rupee: '<path d="M7 4h10M7 8.5h10M16 4c0 3.2-2.2 4.5-5 4.5H7l8 11.5"/>',
    tractor: '<circle cx="7" cy="17.5" r="4"/><circle cx="17.5" cy="18.5" r="2.8"/><path d="M7 13.5V7h4l2.5 5.5"/><path d="M13.5 12.5h4.2l1.5 3.5"/><path d="M9.5 7V4.5h2"/>',
    wheat: '<path d="M12 21V9"/><path d="M12 9c0-3 2-5 4.5-5 0 3-2 5-4.5 5z"/><path d="M12 9c0-3-2-5-4.5-5 0 3 2 5 4.5 5z"/><path d="M12 14c0-3 2-5 4.5-5 0 3-2 5-4.5 5z"/><path d="M12 14c0-3-2-5-4.5-5 0 3 2 5 4.5 5z"/>',
    pin: '<path d="M12 21s6.5-6.1 6.5-11a6.5 6.5 0 1 0-13 0C5.5 14.9 12 21 12 21z"/><circle cx="12" cy="10" r="2.4"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1.2"/><circle cx="4" cy="12" r="1.2"/><circle cx="4" cy="18" r="1.2"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    alert: '<path d="M12 3.5 21 19H3z"/><path d="M12 9.5v4M12 16.3v.2"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
    users: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 19.5a6.5 6.5 0 0 1 13 0"/><path d="M16 5.6a3.5 3.5 0 0 1 0 6.8M17.5 14.6a6.5 6.5 0 0 1 4 4.9"/>',
    fuel: '<path d="M5 21V5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v16"/><path d="M4 21h11"/><path d="M7 7h5"/><path d="M14 10h2.5a2 2 0 0 1 2 2v4.5a1.8 1.8 0 0 0 3.5 0V9l-3-3"/>',
    wrench: '<path d="M15.5 3.5a5.5 5.5 0 0 0-5 7.8L3.6 18.2a2 2 0 0 0 2.8 2.8l6.9-6.9a5.5 5.5 0 0 0 7.2-7.2l-3 3-2.8-.7-.7-2.8z"/>',
    box: '<path d="M12 3 3.5 7.5v9L12 21l8.5-4.5v-9z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="16" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    calc: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8 7h8"/><circle cx="9" cy="12" r=".9"/><circle cx="12" cy="12" r=".9"/><circle cx="15" cy="12" r=".9"/><circle cx="9" cy="16" r=".9"/><circle cx="12" cy="16" r=".9"/><circle cx="15" cy="16" r=".9"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M4.5 12H2.1M21.9 12h-2.4M6.3 6.3 4.6 4.6M19.4 19.4l-1.7-1.7M6.3 17.7l-1.7 1.7M19.4 4.6l-1.7 1.7"/>',
    bell: '<path d="M6 16V10a6 6 0 0 1 12 0v6l1.5 2.5h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M18.5 16.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
    send: '<path d="M21 3 10.5 13.5"/><path d="M21 3 14.5 21l-4-7.5L3 9.5z"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M15 5.5A1.5 1.5 0 0 0 13.5 4H5.5A1.5 1.5 0 0 0 4 5.5v8A1.5 1.5 0 0 0 5.5 15"/>',
    file: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4"/><path d="M9 12h6M9 16h4"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-1.6 6"/><path d="M20 4.5V11h-6.5"/>',
    voice: '<path d="M4 13v-2a8 8 0 0 1 16 0v2"/><path d="M4 12h2v5H4zM18 12h2v5h-2z"/><path d="M10 18.5h4"/>',
    play: '<path d="M7 4.5 19 12 7 19.5z"/>',
    undo: '<path d="M4 9h11a5 5 0 0 1 0 10h-6"/><path d="M8 5 4 9l4 4"/>',
    filter: '<path d="M3.5 5.5h17l-6.5 7.5v6l-4 2v-8z"/>',
    star: '<path d="M12 3.5 14.6 9l6 .9-4.3 4.2 1 6-5.3-2.8L6.7 20l1-6L3.4 9.9l6-.9z"/>',
    scale: '<path d="M12 3.5v17M6 7h12"/><path d="M6 7 3 14h6zM18 7l-3 7h6z"/>',
    money: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6 10v4M18 10v4"/>',
    leaf: '<path d="M20 4C10 4 4 9 4 16v4"/><path d="M20 4c0 10-6 12-10 12H6"/>',
    table: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M3 9.5h18M3 15h18M9 4.5v15M15 4.5v15"/>',
    cloud: '<path d="M6.5 19a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 17.8 9a4 4 0 0 1-.3 8H6.5z"/>',
    link: '<path d="M10 13.5a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7L11.5 6"/><path d="M14 10.5a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.4-1.3"/>',
    wifi: '<path d="M4 9.5a12 12 0 0 1 16 0M7 13a8 8 0 0 1 10 0M10 16.5a3.5 3.5 0 0 1 4 0"/><circle cx="12" cy="19.5" r="1.2"/>',
    external: '<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 14v5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 19V8a1.5 1.5 0 0 1 1.5-1.5H10"/>'
  };
  UI.icons = P;
  UI.svg = function (name, cls) {
    const d = P[name] || P.box;
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"' +
      (cls ? ' class="' + cls + '"' : '') + ' aria-hidden="true">' + d + '</svg>';
  };
  UI.esc = function (s) { return TW.esc ? TW.esc(s) : String(s == null ? '' : s); };
  UI.hydrateIcons = function (root) {
    (root || document).querySelectorAll('[data-icon]').forEach((el) => {
      if (el.dataset.iconDone) return;
      el.innerHTML = UI.svg(el.dataset.icon);
      el.dataset.iconDone = '1';
    });
  };

  /* ---------------------------------------------------------
     toast
     --------------------------------------------------------- */
  UI.toast = function (msg, type = 'ok', ms = 3200) {
    const root = document.getElementById('toastRoot');
    const t = document.createElement('div');
    t.className = 'toast ' + type;
    const ic = type === 'ok' ? 'check' : type === 'err' ? 'alert' : 'bell';
    t.innerHTML = '<span class="t-ic">' + UI.svg(ic) + '</span>';
    const message = document.createElement('span');
    message.textContent = String(msg ?? '');
    t.appendChild(message);
    root.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, ms);
    return t;
  };

  /* ---------------------------------------------------------
     modal
     --------------------------------------------------------- */
  UI.modal = function (opts) {
    const back = document.createElement('div');
    back.className = 'modal-back';
    const size = opts.size ? ' ' + opts.size : '';
    back.innerHTML =
      '<div class="modal' + size + '">' +
        '<div class="modal-h"><h3>' + (opts.title || '') + '</h3>' +
          '<button class="icon-btn" data-close aria-label="बंद">' + UI.svg('x') + '</button></div>' +
        '<div class="modal-b"></div>' +
        (opts.footer === false ? '' : '<div class="modal-f"></div>') +
      '</div>';
    const body = back.querySelector('.modal-b');
    const foot = back.querySelector('.modal-f');
    if (typeof opts.body === 'string') body.innerHTML = opts.body; else if (opts.body) body.appendChild(opts.body);
    if (opts.footer) foot.innerHTML = opts.footer;
    else if (foot) foot.remove();

    const close = () => {
      back.style.animation = 'fadeIn .18s reverse';
      setTimeout(() => back.remove(), 160);
      document.removeEventListener('keydown', esc);
    };
    const esc = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc);
    back.addEventListener('click', (e) => { if (e.target === back) close(); });
    back.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    document.getElementById('modalRoot').appendChild(back);
    UI.hydrateIcons(back);
    if (opts.onOpen) opts.onOpen(back, close);
    return { root: back, body, foot, close };
  };
  UI.confirm = function (title, msg, onYes, yesLabel = 'हाँ, पक्का', danger = true) {
    const m = UI.modal({
      title, size: 'narrow',
      body: '<p style="font-size:14px;line-height:1.6">' + msg + '</p>',
      footer: '<button class="btn btn-ghost" data-close>रहने दें</button>' +
              '<button class="btn ' + (danger ? 'btn-red' : 'btn-primary') + '" data-yes>' + yesLabel + '</button>'
    });
    m.root.querySelector('[data-yes]').addEventListener('click', () => { m.close(); onYes && onYes(); });
    return m;
  };

  /* ---------------------------------------------------------
     animated counter
     --------------------------------------------------------- */
  UI.countTo = function (el, to, opts) {
    if (!el) return;
    opts = opts || {};
    const dur = opts.duration || 1100, fmt = opts.format || ((v) => Math.round(v).toLocaleString('en-IN'));
    const from = opts.from || 0;
    const pre = opts.prefix || '', suf = opts.suffix || '';
    const start = performance.now();
    function frame(now) {
      const p = Math.min(1, (now - start) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      el.textContent = pre + fmt(from + (to - from) * e) + suf;
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  };

  /* ---------------------------------------------------------
     success check pop
     --------------------------------------------------------- */
  UI.checkPop = function (x, y) {
    const d = document.createElement('div');
    d.className = 'check-pop';
    d.innerHTML = UI.svg('check');
    d.style.left = (x - 37) + 'px';
    d.style.top = (y - 37) + 'px';
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 1100);
  };

  /* ---------------------------------------------------------
     confetti (light)
     --------------------------------------------------------- */
  let fxCanvas, fxCtx, fxParts = [], fxRaf = null;
  function fxSetup() {
    fxCanvas = document.getElementById('fxCanvas');
    fxCtx = fxCanvas.getContext('2d');
    resizeFx();
    window.addEventListener('resize', resizeFx);
  }
  function resizeFx() {
    if (!fxCanvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    fxCanvas.width = innerWidth * dpr; fxCanvas.height = innerHeight * dpr;
    fxCanvas.style.width = innerWidth + 'px'; fxCanvas.style.height = innerHeight + 'px';
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  UI.confetti = function (x, y, n = 46) {
    if (!fxCanvas) fxSetup();
    const colors = ['#d8a441', '#8a5a2b', '#2e4a3b', '#3f6b52', '#b23a2e', '#f1dcb0'];
    const ox = x == null ? innerWidth / 2 : x, oy = y == null ? innerHeight / 3 : y;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 7;
      fxParts.push({
        x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 3,
        w: 5 + Math.random() * 6, h: 3 + Math.random() * 5,
        c: colors[(Math.random() * colors.length) | 0], rot: Math.random() * 6.3, vr: (Math.random() - .5) * .3, life: 70
      });
    }
    if (!fxRaf) fxLoop();
  };
  function fxLoop() {
    if (!fxCtx) return;
    fxCtx.clearRect(0, 0, innerWidth, innerHeight);
    fxParts = fxParts.filter((p) => {
      p.vy += 0.22; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life--;
      if (p.life < 0) return false;
      fxCtx.save(); fxCtx.translate(p.x, p.y); fxCtx.rotate(p.rot);
      fxCtx.fillStyle = p.c; fxCtx.globalAlpha = Math.min(1, p.life / 30);
      fxCtx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); fxCtx.restore();
      return true;
    });
    if (fxParts.length) fxRaf = requestAnimationFrame(fxLoop);
    else { fxRaf = null; fxCtx.clearRect(0, 0, innerWidth, innerHeight); }
  }

  /* ---------------------------------------------------------
     ripple on buttons
     --------------------------------------------------------- */
  UI.ripple = function (e, el) {
    const target = el || e.currentTarget;
    if (!target || typeof target.getBoundingClientRect !== 'function') return;
    const r = target.getBoundingClientRect();
    const s = Math.max(r.width, r.height);
    const sp = document.createElement('span');
    sp.style.cssText = 'position:absolute;border-radius:50%;transform:scale(0);opacity:.45;pointer-events:none;' +
      'width:' + s + 'px;height:' + s + 'px;left:' + (e.clientX - r.left - s / 2) + 'px;top:' + (e.clientY - r.top - s / 2) + 'px;' +
      'background:currentColor;transition:transform .55s cubic-bezier(.22,.75,.26,1),opacity .55s;z-index:0;';
    target.appendChild(sp);
    requestAnimationFrame(() => { sp.style.transform = 'scale(2.6)'; sp.style.opacity = '0'; });
    setTimeout(() => sp.remove(), 600);
  };
  UI.bindRipples = function (root) {
    (root || document).addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('.btn, .icon-btn, .pill, .unit-btn, .bn-item, .nav-item');
      if (b) UI.ripple(e, b);
    }, true);
  };

  /* ---------------------------------------------------------
     speak (Hindi voice reminder)
     --------------------------------------------------------- */
  UI.speak = function (text, lang) {
    try {
      if (!window.speechSynthesis) { UI.toast('इस फ़ोन में आवाज़ सुनाने की सुविधा नहीं है', 'err'); return false; }
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang || 'hi-IN'; u.rate = .95; u.pitch = 1;
      const vs = speechSynthesis.getVoices();
      const v = vs.find((x) => x.lang && x.lang.toLowerCase().indexOf('hi') === 0);
      if (v) u.voice = v;
      speechSynthesis.speak(u);
      return true;
    } catch (e) { return false; }
  };
  UI.stopSpeak = function () { try { window.speechSynthesis.cancel(); } catch (e) {} };

  /* ---------------------------------------------------------
     WhatsApp helpers
     --------------------------------------------------------- */
  UI.waLink = function (phone, text) {
    const p = String(phone || '').replace(/\D/g, '');
    const num = p.length === 10 ? '91' + p : p;
    return 'https://wa.me/' + (num || '') + '?text=' + encodeURIComponent(text || '');
  };
  UI.openWhatsApp = function (phone, text) { window.open(UI.waLink(phone, text), '_blank', 'noopener'); };
  UI.shareImage = async function (canvas, filename, text) {
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
    const file = new File([blob], filename, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'TRACTOR WALA', text: text || '' });
        return 'shared';
      } catch (e) { if (e && e.name === 'AbortError') return 'aborted'; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    UI.toast('फोटा डाउनलोड हो गया — अब WhatsApp पर भेजें', 'info');
    return 'downloaded';
  };

  /* ---------------------------------------------------------
     boot helpers
     --------------------------------------------------------- */
  UI.init = function () { fxSetup(); UI.hydrateIcons(document); UI.bindRipples(document); };
})();
