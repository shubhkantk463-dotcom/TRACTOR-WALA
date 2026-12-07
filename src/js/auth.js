/* =============================================================
   TRACTOR WALA — परिवार लॉगिन (Gmail / Google OAuth)
   ------------------------------------------------------------
   config.js में  requireLogin: true  हो तो ऐप खुलने से पहले
   Gmail से लॉगिन करना पड़ता है। हिसाब आपके Supabase project में
   रहता है और RLS सिर्फ़ परिवार के सदस्यों को दिखाता है।

   कोई बाहरी लाइब्रेरी नहीं — सीधे Supabase Auth REST + PKCE।
   ============================================================= */
(function () {
  const TW = (window.TW = window.TW || {});
  const U = TW.ui || {};
  const A = (TW.auth = {});

  const LS = 'tw_auth_v1';
  const LS_PKCE = 'tw_pkce_v1';
  const LS_CODE = 'tw_family_code';

  const conf = function () {
    const c = (window.TW_CONFIG && window.TW_CONFIG.supabase) || {};
    /* config.js mein key "anonKey" hoti hai — "key" bhi maan lo (sync.js jaisa) */
    return { url: c.url || '', key: c.anonKey || c.key || '' };
  };
  A.enabled = function () { return !!(window.TW_CONFIG && window.TW_CONFIG.requireLogin); };
  A.isPrivate = false;   /* server se pata chala ki site private hai */

  /* सर्वर से पूछो — site public है या private (RLS anon बंद है या नहीं) */
  A.mode = async function () {
    const c = conf();
    const forced = A.enabled() ? 'private' : null;
    try {
      const r = await fetch(c.url.replace(/\/$/, '') + '/rest/v1/rpc/tw_site_mode', {
        headers: { apikey: c.key || '' }
      });
      if (r.ok) {
        const t = (await r.text() || '').replace(/"/g, '').trim();
        if (t === 'private' || t === 'public') return (forced === 'private') ? 'private' : t;
      }
    } catch (e) {}
    return forced === 'private' ? 'private' : 'public';
  };

  /* ---------------- छोटे helper ---------------- */
  function b64url(buf) {
    let s = '';
    const b = new Uint8Array(buf);
    for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function randStr(n) {
    const a = new Uint8Array(n);
    (window.crypto || window.msCrypto).getRandomValues(a);
    return b64url(a);
  }
  async function sha256b64(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return b64url(buf);
  }
  function read() { try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { return null; } }
  function write(s) { try { localStorage.setItem(LS, JSON.stringify(s)); } catch (e) {} }
  function clear() { try { localStorage.removeItem(LS); } catch (e) {} }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  A.session = read;
  A.user = function () { const s = read(); return (s && s.user) || null; };
  A.email = function () { const u = A.user(); return (u && u.email) || ''; };

  /* ---------------- टोकन ---------------- */
  A.tokenSync = function () {
    const s = read();
    if (!s || !s.access_token) return null;
    if (s.expires_at && s.expires_at - 120000 < Date.now()) { A.refresh(); }
    return s.access_token;
  };
  A.token = async function () {
    let s = read();
    if (!s || !s.access_token) return null;
    if (s.expires_at && s.expires_at - 120000 < Date.now()) {
      const ok = await A.refresh();
      if (!ok) return null;
      s = read();
    }
    return s ? s.access_token : null;
  };

  A.refresh = async function () {
    const s = read();
    const c = conf();
    if (!s || !s.refresh_token || !c.url) return false;
    try {
      const r = await fetch(c.url.replace(/\/$/, '') + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        headers: { apikey: c.key || '', 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: s.refresh_token })
      });
      const j = await r.json();
      if (!r.ok || !j.access_token) return false;
      write({
        access_token: j.access_token,
        refresh_token: j.refresh_token || s.refresh_token,
        expires_at: Date.now() + (Number(j.expires_in) || 3600) * 1000,
        user: j.user || s.user || null
      });
      return true;
    } catch (e) { return false; }
  };

  A.signOut = async function () {
    const s = read();
    const c = conf();
    clear();
    try { localStorage.removeItem(LS_PKCE); } catch (e) {}
    if (s && s.access_token && c.url) {
      try {
        await fetch(c.url.replace(/\/$/, '') + '/auth/v1/logout', {
          method: 'POST',
          headers: { apikey: c.key || '', Authorization: 'Bearer ' + s.access_token }
        });
      } catch (e) {}
    }
    if (TW.app && TW.app.refresh) TW.app.refresh();
  };

  /* ---------------- Gmail magic-link (Supabase OTP) ----------------
     सबसे आसान तरीका: अपना Gmail डालो → Supabase एक लिंक भेजता है →
     क्लिक करते ही लॉगिन। न Google Cloud Console, न पासवर्ड। */
  A.sendMagicLink = async function (email) {
    const c = conf();
    if (!c.url || !email) return false;
    try {
      const r = await fetch(c.url.replace(/\/$/, '') + '/auth/v1/otp', {
        method: 'POST',
        headers: { apikey: c.key || '', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email,
          create_user: true,
          email_redirect_to: location.origin + location.pathname
        })
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.msg || j.error || j.message || ('HTTP ' + r.status));
      return true;
    } catch (e) {
      throw e;
    }
  };

  /* ---------------- Gmail (Google OAuth) ---------------- */
  A.startOAuth = async function (provider) {
    const c = conf();
    if (!c.url) return false;
    const verifier = randStr(48);
    try { localStorage.setItem(LS_PKCE, verifier); } catch (e) {}
    let challenge = '';
    try { challenge = await sha256b64(verifier); } catch (e) { return false; }
    const redirect = location.origin + location.pathname;
    const q = new URLSearchParams({
      provider: provider || 'google',
      redirect_to: redirect,
      code_challenge: challenge,
      code_challenge_method: 's256',
      access_type: 'offline'
    });
    location.href = c.url.replace(/\/$/, '') + '/auth/v1/authorize?' + q.toString();
    return true;
  };

  A.handleCallback = async function () {
    const c = conf();
    if (!c.url) return false;
    let code = null;
    try {
      const u = new URL(location.href);
      code = u.searchParams.get('code');
      const hash = u.hash ? new URLSearchParams(u.hash.replace(/^#/, '')) : null;
      if (!code && hash && hash.get('access_token')) {
        write({
          access_token: hash.get('access_token'),
          refresh_token: hash.get('refresh_token') || '',
          expires_at: Date.now() + (Number(hash.get('expires_in')) || 3600) * 1000,
          user: null
        });
        try { history.replaceState({}, document.title, location.pathname + location.hash); } catch (e) {}
        return true;
      }
    } catch (e) { code = null; }
    if (!code) return false;
    let verifier = '';
    try { verifier = localStorage.getItem(LS_PKCE) || ''; } catch (e) {}
    try {
      const r = await fetch(c.url.replace(/\/$/, '') + '/auth/v1/token?grant_type=pkce', {
        method: 'POST',
        headers: { apikey: c.key || '', 'Content-Type': 'application/json' },
        body: JSON.stringify({ auth_code: code, code_verifier: verifier })
      });
      const j = await r.json();
      if (!r.ok || !j.access_token) return false;
      write({
        access_token: j.access_token,
        refresh_token: j.refresh_token || '',
        expires_at: Date.now() + (Number(j.expires_in) || 3600) * 1000,
        user: j.user || null
      });
      try { history.replaceState({}, document.title, location.pathname + location.hash); } catch (e) {}
      return true;
    } catch (e) { return false; }
  };

  /* ---------------- आपके JWT से REST ---------------- */
  async function rest(path, opts) {
    const c = conf();
    const tok = await A.token();
    const h = Object.assign({
      apikey: c.key || '',
      Authorization: 'Bearer ' + (tok || c.key || ''),
      'Content-Type': 'application/json'
    }, (opts && opts.headers) || {});
    const r = await fetch(c.url.replace(/\/$/, '') + path, Object.assign({}, opts || {}, { headers: h }));
    const txt = await r.text();
    let j = null;
    try { j = txt ? JSON.parse(txt) : null; } catch (e) { j = null; }
    return { ok: r.ok, status: r.status, data: j };
  }
  A.rest = rest;

  /* ---------------- परिवार की जाँच ---------------- */
  A.member = async function () {
    const u = A.user();
    if (!u || !u.id) return null;
    const r = await rest('/rest/v1/tw_members?select=user_id,role,display_name&user_id=eq.' + encodeURIComponent(u.id) + '&limit=1');
    if (!r.ok || !r.data || !r.data.length) return null;
    return r.data[0];
  };
  A.familyCode = async function () {
    const r = await rest('/rest/v1/tw_settings?select=value&key=eq.family_code&limit=1');
    if (!r.ok || !r.data || !r.data.length) return '';
    const v = r.data[0].value;
    if (!v) return '';
    if (typeof v === 'object') return String(v.code || '');
    return String(v);
  };
  A.members = async function () {
    let r = await rest('/rest/v1/rpc/tw_members_list');
    if (r.ok && r.data && r.data.length) return r.data;
    r = await rest('/rest/v1/v_members?select=email,display_name,role,created_at&order=created_at');
    return (r.ok && r.data) ? r.data : [];
  };
  A.invite = async function (email) {
    const r = await rest('/rest/v1/rpc/tw_invite_member', {
      method: 'POST',
      body: JSON.stringify({ email: email })
    });
    return r.ok;
  };

  /* ---------------- जाँच: सदस्य? कोड सही? ----------------
     fail-closed: पक्का नहीं हो सकता तो अंदर मत जाने दो। */
  A.fetchUser = async function () {
    const c = conf();
    const tok = await A.token();
    if (!tok || !c.url) return null;
    try {
      const r = await fetch(c.url.replace(/\/$/, '') + '/auth/v1/user', {
        headers: { apikey: c.key || '', Authorization: 'Bearer ' + tok }
      });
      if (!r.ok) return null;
      const u = await r.json();
      if (u && u.id) {
        const s = read();
        if (s) { s.user = u; write(s); }
        return u;
      }
      return null;
    } catch (e) { return null; }
  };

  A.verify = async function () {
    const code = await A.familyCode();
    let typed = '';
    try { typed = (sessionStorage.getItem(LS_CODE) || '').trim(); } catch (e) {}
    if (code) {
      if (!typed || typed.toLowerCase() !== code.trim().toLowerCase()) return 'CODE_GALAT';
    }
    let u = A.user();
    if (!u || !u.id) u = await A.fetchUser();      /* token है पर user नहीं → server से पूछो */
    if (!u || !u.id) return 'LOGIN_ZAROORI';       /* पक्का नहीं हुआ → बंद */
    const m = await A.member();
    if (!m) return 'PARIVAR_ME_NHI';
    return true;
  };

  /* ---------------- लॉगिन की खिड़की ---------------- */
  function gateHtml(msg, kind) {
    return '<div class="auth-gate" id="authGate"><div class="auth-card">' +
      '<img class="auth-logo" src="assets/tractor-logo.svg" alt="TRACTOR WALA">' +
      '<h2 class="auth-title">परिवार का ट्रैक्टर हिसाब</h2>' +
      '<p class="auth-sub">हिसाब देखने के लिए अपने <b>Gmail</b> से लॉगिन करें।<br>' +
      'सिर्फ़ परिवार के बुलाए हुए लोग ही यह हिसाब देख सकते हैं।</p>' +
      '<input class="auth-in" id="authCode" type="password" inputmode="numeric" placeholder="पहुँच कोड (अगर माँगा हो)" autocomplete="off">' +
      '<button class="auth-btn" id="authGo">Gmail (Google) से लॉगिन करें</button>' +
      '<button class="auth-btn auth-alt" id="authGoGh">GitHub से लॉगिन करें</button>' +
      '<div class="auth-or">या</div>' +
      '<input class="auth-in" id="authMail" type="email" placeholder="आपका Gmail (लिंक भेजें)" autocomplete="email">' +
      '<button class="auth-btn auth-alt2" id="authMailBtn">मेरे Gmail को लॉगिन लिंक भेजें</button>' +
      '<div class="auth-msg ' + (kind || 'err') + '" id="authMsg">' + esc(msg || '') + '</div>' +
      '</div></div>';
  }

  function mountGate(msg, kind) {
    let el = document.getElementById('authGate');
    if (el) el.remove();
    el = document.createElement('div');
    el.innerHTML = gateHtml(msg, kind);
    document.body.appendChild(el.firstChild);
    const codeIn = document.getElementById('authCode');
    const go = document.getElementById('authGo');
    const msgEl = document.getElementById('authMsg');
    if (codeIn) codeIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') go.click(); });
    const goGh = document.getElementById('authGoGh');
    const login = async function (provider, btn) {
      const typed = (codeIn && codeIn.value ? codeIn.value : '').trim();
      try { sessionStorage.setItem(LS_CODE, typed); } catch (e) {}
      msgEl.textContent = (provider === 'github' ? 'GitHub' : 'Google') + ' खुल रहा है…';
      msgEl.className = 'auth-msg ok';
      if (btn) btn.disabled = true;
      await A.startOAuth(provider);
    };
    if (go) go.addEventListener('click', function () { login('google', go); });
    if (goGh) goGh.addEventListener('click', function () { login('github', goGh); });

    /* Gmail magic-link */
    const mailIn = document.getElementById('authMail');
    const mailBtn = document.getElementById('authMailBtn');
    if (mailBtn) mailBtn.addEventListener('click', async function () {
      const em = (mailIn && mailIn.value ? mailIn.value : '').trim();
      if (!em || em.indexOf('@') < 0) { msgEl.textContent = 'सही Gmail डालें'; msgEl.className = 'auth-msg err'; return; }
      mailBtn.disabled = true;
      msgEl.textContent = 'लिंक भेज रहे हैं…';
      msgEl.className = 'auth-msg ok';
      try {
        await A.sendMagicLink(em);
        msgEl.textContent = 'लिंक भेज दिया ✅ — अपने Gmail के इनबॉक्स में देखें (और स्पैम फ़ोल्डर भी)';
        msgEl.className = 'auth-msg ok';
      } catch (e) {
        msgEl.textContent = 'लिंक नहीं भेजा: ' + (e.message || e);
        msgEl.className = 'auth-msg err';
      }
      mailBtn.disabled = false;
    });
  }
  A.mountGate = mountGate;

  /* ---------------- दरवाज़ा (gate) ---------------- */
  A.gate = async function () {
    const mode = await A.mode();
    A.isPrivate = (mode === 'private');
    if (!A.isPrivate) return true;
    await A.handleCallback();
    const s = read();
    if (s && s.access_token) {
      const v = await A.verify();
      if (v === true) { A.keepAlive(); return true; }
      clear();
      if (v === 'PARIVAR_ME_NHI') mountGate('आपका Gmail इस परिवार में नहीं जुड़ा — मालिक (संजय जी) से अनुमति माँगें।', 'err');
      else if (v === 'CODE_GALAT') mountGate('पहुँच कोड ग़लत है — मालिक से सही कोड लें।', 'err');
      else if (v === 'LOGIN_ZAROORI') mountGate('लॉगिन पूरा नहीं हुआ — फिर से कोशिश करें।', 'err');
      else mountGate('लॉगिन फिर से करें।', 'err');
      return false;
    }
    mountGate('', '');
    return false;
  };

  /* टोकन पहले से ताज़ा रखो */
  A.keepAlive = function () {
    if (A._ka) return;
    A._ka = setInterval(function () { A.refresh(); }, 5 * 60 * 1000);
  };

  window.addEventListener('storage', function (e) {
    if (e.key === LS && !read() && A.enabled()) { location.reload(); }
  });
})();
