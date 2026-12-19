/* =============================================================
   TRACTOR WALA — Views part 3
   यूनिफ़ाइड सेटिंग्स:  गूगल शीट (Apps Script)  +  Firebase  +  ऐप  +  लॉग
   ============================================================= */
(function () {
  const TW = (window.TW = window.TW || {});
  const U = TW.ui;
  const V = TW.views;
  const S = TW.sync;

  const head = V.head;
  const baseSettings = V.settings;          // views2.js वाला ऐप-सेटिंग्स (रेट/सीजन/डेटा)
  const state = { tab: 'app' };

  /* Google का असली निशान (4 रंग) — बटन में */
  const G_ICON = '<svg viewBox="0 0 24 24" width="17" height="17" style="vertical-align:-3px" aria-hidden="true">' +
    '<path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.4-.19-2.06H12v3.9h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.9-1.75 2.98-4.33 2.98-7.37z"/>' +
    '<path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.61-2.42l-3.24-2.51c-.9.6-2.05.96-3.37.96-2.6 0-4.8-1.75-5.59-4.11H3.06v2.59A10 10 0 0 0 12 22z"/>' +
    '<path fill="#FBBC05" d="M6.41 13.92A6 6 0 0 1 6.1 12c0-.67.12-1.32.31-1.92V7.49H3.06A10 10 0 0 0 2 12c0 1.61.39 3.14 1.06 4.51l3.35-2.59z"/>' +
    '<path fill="#EA4335" d="M12 5.95c1.47 0 2.79.5 3.83 1.5l2.86-2.86C16.96 2.98 14.7 2 12 2a10 10 0 0 0-8.94 5.49l3.35 2.59C7.2 7.68 9.4 5.95 12 5.95z"/></svg>';

  /* Google लॉगिन वाला बटन — हर जगह एक जैसा चले */
  function bindGoogleBtn(btn) {
    if (!btn) return;
    btn.addEventListener('click', async () => {
      const old = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = 'Google से जुड़ रहे…';
      try {
        await S.fbGoogleSignIn();
        U.toast('Google से जुड़ गया ✅', 'ok');
        TW.app.refresh();
      } catch (e) {
        U.toast(e.message || 'Google लॉगिन नहीं हो पाया', 'err');
        btn.disabled = false;
        btn.innerHTML = old;
      }
    });
  }

  /* असली शीट के 19 टैब (वेबसाइट_कनेक्ट के हिसाब से) */
  const SHEET_TABS = [
    ['पढ़ें_पहले', 'शीट कैसे चलती है — रंग, नियम, नक्शा'],
    ['वेबसाइट_कनेक्ट', 'वेबसाइट ↔ शीट का नक्शा — कौन-सा फ़ील्ड किस कॉलम में'],
    ['सेटिंग्स', 'मालिक का नाम, क्षेत्र, गुणक, सीजन, ड्रॉपडाउन सूचियाँ'],
    ['रेट_कार्ड', 'काम × माप की दर (लागू दर = बेस × गुणक)'],
    ['किसान_सूची', 'हर किसान की एक पंक्ति — नाम, मोबाइल, गाँव, रकबा'],
    ['पिछला_बकाया', 'पुराने सीजन का बकाया (पेमेंट में सबसे पहले कटता है)'],
    ['डायरी', 'क्रोनोलॉजिकल डायरी — पहले/बाद, बिल, FIFO, बकाया'],
    ['भुगतान', 'बाद में मिला पैसा (FIFO से सबसे पुराने बकाये पर)'],
    ['किसान_खाता', 'हर किसान का पूरा हिसाब + WhatsApp संदेश'],
    ['फसल_हिसाब', 'किसान × फसल अलग हिसाब (फसलें आपस में नहीं मिलतीं)'],
    ['खर्चा', 'डीजल (लीटर × दर) + रिपेयरिंग/मेंटेनेंस/अन्य'],
    ['ड्राइवर', 'ड्राइवर सूची — मासिक फिक्स पगार'],
    ['हाज़िरी', 'रोज़ हाज़िर / गैरहाज़िर / आधा दिन'],
    ['पगार_भुगतान', 'कब कितना पगार दिया'],
    ['पगार_हिसाब', 'ड्राइवर × महीना — देय, दिया, बाकी'],
    ['शाम_की_ताली', 'दिन भर का हिसाब एक जगह (नगद/ऑनलाइन/बचत)'],
    ['बुकिंग', 'बुकिंग / क्यू — पीक सीजन से पहले'],
    ['सीजन_P&L', 'सीजन मुनाफ़ा और बचत + फसल/काम/महीना-वार'],
    ['जाँच', '22 अपने-आप की जाँचें — सब ✔ होनी चाहिए']
  ];

  const TABS = [
    { id: 'app', label: 'ऐप', icon: 'gear' },
    { id: 'log', label: 'लॉग', icon: 'list' }
  ];

  function tabBar(active) {
    return '<div class="set-tabs">' + TABS.map((t) =>
      '<button class="set-tab' + (active === t.id ? ' active' : '') + '" data-settab="' + t.id + '">' +
      (U.svg && U.svg(t.icon) ? U.svg(t.icon) : '') + '<span>' + t.label + '</span></button>').join('') + '</div>';
  }
  function timeAgo(ts) {
    if (!ts) return 'अभी तक नहीं';
    const s = Math.max(1, Math.round((Date.now() - ts) / 1000));
    if (s < 60) return s + ' सेकंड पहले';
    if (s < 3600) return Math.round(s / 60) + ' मिनट पहले';
    return Math.round(s / 3600) + ' घंटे पहले';
  }
  const stTag = (st) => {
    if (!st) return '<span class="tag gray">बंद</span>';
    if (st.state === 'ok') return '<span class="tag green">ठीक है</span>';
    if (st.state === 'err') return '<span class="tag red">दिक्कत</span>';
    if (st.state === 'busy') return '<span class="tag gold">चल रहा है</span>';
    return '<span class="tag gray">बंद</span>';
  };

  /* ---------------- गूगल शीट सेक्शन ---------------- */

  function step(n, t, d) {
    return '<div class="row" style="gap:12px;align-items:flex-start">' +
      '<div class="fc-av" style="width:34px;height:34px;border-radius:11px;font-size:15px">' + n + '</div>' +
      '<div style="flex:1;min-width:200px"><b>' + t + '</b><div style="font-size:13px;color:var(--ink-2);margin-top:2px">' + d + '</div></div></div>';
  }

  /* ---------------- Firebase सेक्शन ---------------- */

  /* ---------------- सर्वर सेहत कार्ड ----------------
     "Supabase 7 दिन बाद डेटा हटा देता है" — यह डर ख़त्म करने के लिए:
     रात का pg_cron रोज़ डेटाबेस में पंक्ति लिखता है, यानी रोज़ गतिविधि रहती है।
     यह कार्ड दिखाता है कि आख़िरी गतिविधि कब हुई और पॉज़ का ख़तरा कितना है। */
  function ageText(ageH) {
    if (ageH == null) return 'पता नहीं';
    if (ageH < 1 / 60) return 'अभी-अभी';
    if (ageH < 1) return Math.max(1, Math.round(ageH * 60)) + ' मिनट पहले';
    if (ageH < 24) return Math.round(ageH) + ' घंटे पहले';
    const d = Math.floor(ageH / 24);
    return d + ' दिन पहले';
  }
  function healthCardHtml() {
    const h = S.sbHealthCached();
    const risk = S.sbPauseRisk(h && h.state === 'ok' ? h.days : null);
    let live = '<span class="tag gray">जाँच हो रही है…</span>';
    if (h) {
      if (h.state === 'off') live = '<span class="tag gray">बंद</span>';
      else if (h.state === 'err') live = '<span class="tag red">दिक्कत</span>';
      else live = '<span class="tag green">ठीक है</span>';
    }
    const riskTag = h && h.state === 'ok'
      ? '<span class="tag ' + risk.cls + '">' + risk.label + '</span>'
      : '<span class="tag gray">जाँच बाकी</span>';
    return '<div class="card connection-card" id="healthCard"><div class="card-h">' +
      '<div class="card-t">' + U.svg('cloud') + 'सर्वर की सेहत</div>' +
      '<button class="btn btn-sm" id="healthCheck">' + U.svg('refresh') + 'अभी जाँचें</button></div>' +
      '<div class="card-sub">डेटाबेस की पहुँच और आख़िरी गतिविधि</div>' +
      '<div class="kv"><span>Supabase (असली हिसाब)</span><b id="hSupa">' + live + '</b></div>' +
      '<div class="kv"><span>आख़िरी गतिविधि</span><b id="hLast">—</b></div>' +
      '<div class="kv"><span>7-दिन पॉज़ का ख़तरा</span><b id="hRisk">' + riskTag + '</b></div>' +
      '<div class="note-box" style="margin-top:10px;font-size:12px">' +
      'स्वास्थ्य जाँच से पता चलता है कि सर्वर जवाब दे रहा है। इससे प्रोजेक्ट के कभी पॉज़ न होने की गारंटी नहीं मिलती।' +
      '<br><a href="supabase/keepalive.sql" download style="color:#8a5a2b;font-weight:700">' +
      'और मज़बूती का इंतज़ाम (keepalive.sql) डाउनलोड करें</a>' +
      ' — हर 6 घंटे का हार्टबीट (चाहें तो Supabase → SQL Editor में एक बार चला दें)।' +
      '</div></div>';
  }
  function paintHealth(h) {
    const risk = S.sbPauseRisk(h && h.state === 'ok' ? h.days : null);
    const supa = document.getElementById('hSupa');
    const last = document.getElementById('hLast');
    const rk = document.getElementById('hRisk');
    if (supa) {
      supa.innerHTML = h.state === 'off' ? '<span class="tag gray">बंद</span>'
        : h.state === 'err' ? '<span class="tag red">दिक्कत</span>'
        : '<span class="tag green">ठीक है' + (h.ms ? ' (' + h.ms + ' ms)' : '') + '</span>';
      if (h.state === 'err' && h.msg) supa.title = h.msg;
    }
    if (last) {
      last.innerHTML = h.state === 'ok'
        ? (ageText(h.ageH) + (h.tbl === 'recompute' ? ' · रात का हार्टबीट' : ''))
        : (h.state === 'err' ? (h.msg || 'नहीं मिला') : '—');
    }
    if (rk) {
      rk.innerHTML = h.state === 'ok'
        ? '<span class="tag ' + risk.cls + '">' + risk.label + '</span>'
        : (h.state === 'err' ? '<span class="tag red">जाँच करें</span>' : '<span class="tag gray">जाँच बाकी</span>');
    }
  }

  /* ---------------- लॉग सेक्शन ---------------- */
  function logPane() {
    const logs = S.logs || [];
    let html = '<div class="stack">';
    html += healthCardHtml();
    html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('list') + 'सिंक का लॉग</div>' +
      '<button class="btn btn-sm" id="logClear">' + U.svg('trash') + 'लॉग मिटाएँ</button></div>';
    if (!logs.length) html += '<div class="note-box">अभी कोई सिंक घटना नहीं हुई।</div>';
    else html += '<div class="stack" style="gap:7px">' + logs.map((e) => {
      const cls = e.kind === 'ok' ? 'green' : e.kind === 'err' ? 'red' : e.kind === 'warn' ? 'gold' : 'gray';
      return '<div class="kv"><span><span class="tag ' + cls + '">' + (e.kind === 'err' ? 'गड़बड़' : e.kind === 'ok' ? 'ठीक' : e.kind === 'warn' ? 'ध्यान' : 'जानकारी') + '</span> ' + TW.esc(e.msg) + '</span>' +
        '<b style="font-size:11.5px;color:var(--ink-3)">' + TW.esc(e.t) + '</b></div>';
    }).join('') + '</div>';
    html += '</div>';

    /* सर्वर (Supabase Postgres) से गिना हिसाब — view: v_farmer_balance */
    html += '<div class="card" id="sbLedgerCard"><div class="card-h"><div class="card-t">' + U.svg('cloud') + 'Supabase का relational हिसाब</div>' +
      '<div class="card-sub" id="sbLedgerSub">यह रिपोर्ट relational tables की है; मुख्य ऐप का सिंक tw_rows में देखें।</div></div>' +
      '<div id="sbLedgerBody"><div class="note-box">लोड हो रहा है…</div></div></div>';
    html += '</div>';
    return html;
  }

  /* ---------------- परिवार कार्ड (Gmail लॉगिन वाला निजी मोड) ---------------- */
  function familyCardHtml() {
    return '<div class="card" id="famCard"><div class="card-h"><div class="card-t">परिवार — कौन कौन हिसाब देख सकता है</div>' +
      '<div class="card-sub">Gmail से लॉगिन करने वाले ही हिसाब देख सकते हैं</div></div>' +
      '<div class="kv"><span>आप</span><b id="famMe">—</b></div>' +
      '<div class="row mt" style="gap:9px;flex-wrap:wrap">' +
      '<input class="input" id="famEmail" type="email" placeholder="परिवार वाले का Gmail" style="flex:1;min-width:210px">' +
      '<button class="btn btn-primary" id="famInvite">' + U.svg('plus') + 'बुलाएँ</button>' +
      '<button class="btn" id="famOut">बाहर करें</button></div>' +
      '<div class="note-box" style="font-size:11.5px;margin-top:10px">बुलाया गया Gmail जब पहली बार लॉगिन करेगा, वह अपने आप परिवार में जुड़ जाएगा। डेटा कभी मिटता नहीं।</div>' +
      '<div id="famList" class="stack mt" style="gap:6px"></div></div>';
  }

  /* Firebase कार्ड — सेटिंग्स में (अब तक यह UI था ही नहीं, सिर्फ़ मृत हैंडलर) */
  function firebaseCardHtml() {
    const c = (S.cfg() || {}).firebase || {};
    const st = S.state.firebase || {};
    const user = S.fbAuthUser ? S.fbAuthUser() : '';
    const prov = S.fbAuthProvider ? S.fbAuthProvider() : '';
    let h = '<div class="card connection-card"><div class="card-h"><div class="card-t">' + U.svg('lock') + 'Firebase — दूसरी एन्क्रिप्टेड कॉपी</div>' +
      '<div class="card-sub">Google से जोड़ें — दूसरे फ़ोन पर भी वही हिसाब</div></div>';
    h += '<div class="kv"><span>हाल</span><b>' + (user ? (prov === 'google' ? '✓ Google — ' : '✓ ') + TW.esc(user) : (st.state === 'ok' ? '✓ जुड़ा हुआ (अपने आप)' : 'बंद')) + '</b></div>';
    h += '<div class="row mt" style="gap:9px;flex-wrap:wrap;align-items:center">' +
      '<button class="btn btn-primary" id="fbGoogleSet">' + G_ICON + 'Google से जोड़ें</button>' +
      (user ? '<button class="btn" id="fbSignOut">' + (prov === 'google' ? 'Google हटाएँ' : 'साइन-आउट') + '</button>' : '') +
      '</div>';
    h += '<div class="divider"></div>';
    h += '<div class="grid g-2">' +
      '<div class="field"><label for="fbProject">Project ID</label><input class="input" id="fbProject" value="' + TW.esc(c.projectId || '') + '"></div>' +
      '<div class="field"><label for="fbKey">API Key</label><input class="input" id="fbKey" value="' + TW.esc(c.apiKey || '') + '"></div>' +
      '</div>';
    h += '<div class="field mt"><label for="fbUrl">Database URL</label><input class="input" id="fbUrl" value="' + TW.esc(c.dbUrl || '') + '"></div>';
    h += '<div class="field mt"><label for="fbMail">अपना ईमेल (ऐप का अकाउंट)</label><input class="input" id="fbMail" type="email" value="' + TW.esc(c.email || '') + '"></div>';
    h += '<div class="row mt" style="gap:9px;flex-wrap:wrap">' +
      '<button class="btn" id="fbConnect">सेटिंग लगाएँ</button>' +
      '<button class="btn" id="fbTest">टेस्ट करें</button>' +
      '<button class="btn" id="fbPush">अभी भेजें</button>' +
      '<button class="btn" id="fbPull">अभी लाओ</button>' +
      '</div>';
    h += '<div class="divider"></div>';
    h += '<div class="grid g-2">' +
      '<div class="field"><label for="fbEmail">ईमेल से साइन-इन</label><input class="input" id="fbEmail" type="email" placeholder="aap@example.com"></div>' +
      '<div class="field"><label for="fbPass">पासवर्ड</label><input class="input" id="fbPass" type="password" placeholder="••••••••"></div>' +
      '</div>';
    h += '<div class="row mt" style="gap:9px;flex-wrap:wrap">' +
      '<button class="btn" id="fbSignIn">साइन-इन</button>' +
      '<button class="btn" id="fbSignUp">खाता बनाएँ</button>' +
      '<button class="btn btn-ghost" id="copyFb">सेटअप नोट कॉपी</button>' +
      '<a class="btn btn-ghost" id="fbOpen" href="#" target="_blank" rel="noopener">Firebase Console</a>' +
      '</div>';
    h += '<div class="note-box" style="font-size:11.5px;margin-top:10px">Google लॉगिन के लिए Firebase Console → Authentication → Settings → Authorized domains में <b>' + TW.esc(location.host) + '</b> ज़रूर होना चाहिए — नहीं तो "unauthorized-domain" आएगा।</div>';
    h += '</div>';
    return h;
  }

  /* ---------------- यूनिफ़ाइड सेटिंग्स व्यू ---------------- */
  function settingsView(tab) {
    state.tab = tab || state.tab || 'app';
    let html = '<div class="view stack">';
    html += head('सेटिंग्स', 'ऐप की अपनी सेटिंग्स — रेट, सीज़न, क्षेत्र, डेटा',
      '<button class="btn btn-primary" id="setSyncNow">' + U.svg('refresh') + 'अभी सिंक करें</button>');
    html += tabBar(state.tab);
    if (state.tab === 'log') html += logPane();
    else {
      html += baseSettings.render(true);
      html += firebaseCardHtml();
    }
    if (TW.auth && ((TW.auth.enabled && TW.auth.enabled()) || TW.auth.isPrivate)) html += familyCardHtml();
    html += '</div>';
    return html;
  }

  V.settings = {
    render: function () { return settingsView(state.tab); },
    resetTab: function () { state.tab = 'app'; },        /* गियर/नेव से खोलो तो मुख्य टैब दिखे */
    mount: function (root) {
      const $ = (id) => document.getElementById(id);
      root.querySelectorAll('[data-settab]').forEach((b) => b.addEventListener('click', () => {
        state.tab = b.dataset.settab; TW.app.refresh();
      }));

      /* ---- सर्वर की सेहत — पॉज़ का ख़तरा कितना है ---- */
      (async function health() {
        const cached = S.sbHealthCached();
        if (cached) paintHealth(cached);
        const h = await S.sbHealth();
        paintHealth(h);
        if (h.state === 'err' && h.paused) U.toast('सर्वर पॉज़ है — Supabase डैशबोर्ड से Resume दबाएँ', 'err');
      })();
      const hBtn = $('healthCheck');
      if (hBtn) hBtn.addEventListener('click', async () => {
        hBtn.disabled = true;
        U.toast('सर्वर जाँचा जा रहा है…', 'info');
        const h = await S.sbHealth();
        paintHealth(h);
        hBtn.disabled = false;
        if (h.state === 'ok') {
          const risk = S.sbPauseRisk(h.days);
          U.toast('सर्वर ठीक है ✅ · ' + risk.label, risk.key === 'ok' ? 'ok' : 'info');
        } else {
          U.toast('दिक्कत: ' + (h.msg || 'सर्वर से जवाब नहीं'), 'err');
        }
      });

      /* ---- सामान्य ---- */
      const syncNow = $('setSyncNow');
      if (syncNow) syncNow.addEventListener('click', async () => {
        syncNow.disabled = true;
        U.toast('सिंक हो रहा है…', 'info');
        try {
          const p = await S.push();
          const pushError = [p.firebase, p.supabase].find(b => b && (b.err || b.bad));
          if (pushError || p.ok === false) throw new Error((pushError && pushError.err) || 'डेटा भेजना पूरा नहीं हुआ');
          const r = await S.pull();
          if (!r.ok) throw new Error('सर्वर से पूरा डेटा नहीं मिल पाया — सिंक लॉग देखें');
          if (!p.supabase || !p.supabase.ok) {
            U.toast('जाँच पूरी — इस बार Supabase में नई पंक्ति नहीं लिखी गई' + (r.changed ? ' · ' + r.changed + ' पंक्ति आई' : ''), 'info');
          } else U.toast('Supabase ने ' + p.supabase.ok + ' पंक्तियों की पुष्टि की ✅' + (r && r.changed ? ' · ' + r.changed + ' पंक्ति आई' : ''), 'ok');
        } catch (e) { U.toast('सिंक में दिक्कत: ' + e.message, 'err'); }
        finally { syncNow.disabled = false; }
        TW.app.refresh();
      });
      const auto = $('syncAuto');
      if (auto) auto.addEventListener('change', () => {
        S.saveCfg({ auto: auto.checked });
        U.toast(auto.checked ? 'लाइव सिंक चालू ✅' : 'लाइव सिंक बंद', 'info');
        if (auto.checked) S.startAuto();
      });
      const demo = $('syncDemo');
      if (demo) demo.addEventListener('change', () => {
        S.saveCfg({ includeDemo: demo.checked });
        U.toast(demo.checked ? 'नमूना डेटा भी भेजा जाएगा — टेस्ट के बाद हटा दें' : 'सिर्फ़ असली डेटा भेजा जाएगा ✅', 'info');
      });

      /* ---- सर्वर से आया लाइव हिसाब (Supabase Postgres व्यू) ---- */
      (async function sbLedger() {
        const body = $('sbLedgerBody'), sub = $('sbLedgerSub');
        if (!body) return;
        try {
          const rows = await S.sbView('v_farmer_balance',
            'select=farmer_name,billed,paid,pending,opening_due,entry_count&limit=50');
          if (sub) sub.textContent = rows.length + ' किसान · Postgres से गिना';
          if (!rows.length) {
            body.innerHTML = '<div class="note-box">अभी सर्वर पर कोई हिसाब नहीं — ऐप में एंट्री डालते ही यहाँ दिखेगा।</div>';
            return;
          }
          body.innerHTML = '<div class="table-wrap"><table class="tbl"><thead><tr><th>किसान</th><th>कुल बिल</th><th>जमा</th><th>बकाया</th><th>एंट्री</th></tr></thead><tbody>' +
            rows.map((a) => '<tr><td><b>' + TW.esc(a.farmer_name || a.farmer_id || '—') + '</b></td>' +
              '<td class="t-num">' + TW.money(a.billed) + '</td>' +
              '<td class="t-num pos">' + TW.money(a.paid) + '</td>' +
              '<td class="t-num neg">' + TW.money(a.pending) + '</td>' +
              '<td class="t-num">' + (a.entry_count || 0) + '</td></tr>').join('') +
            '</tbody></table></div>';
        } catch (e) {
          if (body) body.innerHTML = '<div class="note-box">सर्वर से हिसाब नहीं आया — ' + TW.esc(e.message || '') + '</div>';
        }
      })();

      /* ---- Firebase ---- */
      bindGoogleBtn($('fbGoogleSet'));
      const fbConnect = $('fbConnect');
      if (fbConnect) fbConnect.addEventListener('click', async () => {
        S.saveCfg({ firebase: { projectId: $('fbProject').value.trim(), apiKey: $('fbKey').value.trim(), dbUrl: $('fbUrl').value.trim(), email: (($('fbMail') || {}).value || '').trim(), on: true } });
        try {
          await S.connectFirebase($('fbProject').value.trim(), $('fbKey').value.trim(), $('fbUrl').value.trim());
          U.toast('Firebase से जुड़ गया ✅', 'ok');
        } catch (e) { U.toast('जुड़ नहीं पाया: ' + e.message, 'err'); }
        TW.app.refresh();
      });
      const fbTest = $('fbTest');
      if (fbTest) fbTest.addEventListener('click', async () => {
        try { const r = await S.test(); U.toast(r.firebase === 'ok' ? 'Firebase टेस्ट पास' : 'Firebase: ' + r.firebase, r.firebase === 'ok' ? 'ok' : 'err'); }
        catch (e) { U.toast('टेस्ट फेल: ' + e.message, 'err'); }
        TW.app.refresh();
      });
      const fbPush = $('fbPush');
      if (fbPush) fbPush.addEventListener('click', async () => {
        try {
          if (!S.status().firebase.on) throw new Error('Firebase बंद है');
          const r = await S.push();
          if (!r.firebase || r.firebase.err || r.firebase.bad) throw new Error((r.firebase && r.firebase.err) || 'Firebase पर भेजना पूरा नहीं हुआ');
          U.toast('Firebase में ' + (r.firebase.ok || 0) + ' पंक्ति लिखी गईं', 'ok');
        }
        catch (e) { U.toast('भेजने में दिक्कत: ' + e.message, 'err'); }
        TW.app.refresh();
      });
      const fbPull = $('fbPull');
      if (fbPull) fbPull.addEventListener('click', async () => {
        try {
          if (!S.status().firebase.on) throw new Error('Firebase बंद है');
          const r = await S.pull(undefined, 'fb');
          if (!r.ok) throw new Error('Firebase से पूरा डेटा नहीं मिल पाया — सिंक लॉग देखें');
          U.toast('Firebase पुल पूरा', 'ok');
        }
        catch (e) { U.toast('लाने में दिक्कत: ' + e.message, 'err'); }
        TW.app.refresh();
      });
      const fbSignInBtn = $('fbSignIn');
      if (fbSignInBtn) fbSignInBtn.addEventListener('click', async () => {
        const em = (($('fbEmail') || {}).value || ($('fbMail') || {}).value || '').trim();
        const pw = ($('fbPass') || {}).value || '';
        if (!em || !pw) { U.toast('ईमेल और पासवर्ड डालें', 'err'); return; }
        U.toast('साइन-इन हो रहा है…', 'info');
        try {
          S.saveCfg({ firebase: { email: em } });
          await S.fbSignIn(em, pw);
          U.toast('साइन-इन हो गया ✅', 'ok');
          await S.pull();
        } catch (e) { U.toast(e.message, 'err'); }
        TW.app.refresh();
      });
      const fbSignUpBtn = $('fbSignUp');
      if (fbSignUpBtn) fbSignUpBtn.addEventListener('click', async () => {
        const em = (($('fbEmail') || {}).value || ($('fbMail') || {}).value || '').trim();
        const pw = ($('fbPass') || {}).value || '';
        if (!em || !pw) { U.toast('ईमेल और पासवर्ड डालें', 'err'); return; }
        U.toast('खाता बन रहा है…', 'info');
        try {
          S.saveCfg({ firebase: { email: em } });
          await S.fbSignUp(em, pw);
          U.toast('खाता बन गया ✅ सिंक चालू', 'ok');
          await S.pull();
        } catch (e) { U.toast(e.message, 'err'); }
        TW.app.refresh();
      });
      const fbOut = $('fbSignOut');
      if (fbOut) fbOut.addEventListener('click', () => { S.fbSignOut(); U.toast('साइन-आउट हो गया', 'info'); TW.app.refresh(); });

      const fbOpen = $('fbOpen');
      if (fbOpen) fbOpen.href = 'https://console.firebase.google.com/project/' + encodeURIComponent(S.cfg().firebase.projectId || '');

      const copyFb = $('copyFb');
      if (copyFb) copyFb.addEventListener('click', async () => {
        const c = S.cfg().firebase;
        const txt = 'TRACTOR WALA — Firebase सेटअप:\n' +
          'Project ID: ' + c.projectId + '\n' +
          'Database URL: ' + c.dbUrl + '\n' +
          'API Key: ' + c.apiKey + '\n' +
          '(असली key Firebase Console → Project Settings → Your apps → Web API Key से लें)';
        try { await navigator.clipboard.writeText(txt); U.toast('नोट कॉपी हो गया', 'ok'); }
        catch (e) { U.toast('कॉपी नहीं हो पाया', 'err'); }
      });
      const logClear = $('logClear');
      if (logClear) logClear.addEventListener('click', () => { S.clearLog(); TW.app.refresh(); });

      /* ---- परिवार: लोग जोड़ें / बाहर करें ---- */
      (async function family() {
        if (!TW.auth || !((TW.auth.enabled && TW.auth.enabled()) || TW.auth.isPrivate)) return;
        const me = $('famMe');
        if (me) me.textContent = (TW.auth.email && TW.auth.email()) || '—';
        const list = $('famList');
        const members = await TW.auth.members();
        if (list) {
          if (!members.length) list.innerHTML = '<div class="note-box" style="font-size:12px">अभी कोई सदस्य नहीं — पहला Gmail बुलाएँ।</div>';
          else list.innerHTML = members.map((m) => '<div class="kv"><span>' + TW.esc(m.display_name || '—') +
            ' <small style="color:var(--ink-3)">' + TW.esc(m.email || '') + '</small></span><b>' + TW.esc(m.role || 'member') + '</b></div>').join('');
        }
      })();
      const famInvite = $('famInvite');
      if (famInvite) famInvite.addEventListener('click', async () => {
        const em = (($('famEmail') || {}).value || '').trim();
        if (!em || em.indexOf('@') < 0) { U.toast('सही Gmail डालें', 'err'); return; }
        famInvite.disabled = true;
        try {
          const ok = await TW.auth.invite(em);
          U.toast(ok ? 'बुलाया गया ✅ — पहली बार लॉगिन करते ही जुड़ जाएगा' : 'नहीं बुला पाया', ok ? 'ok' : 'err');
          if (ok) { const i = $('famEmail'); if (i) i.value = ''; }
        } catch (e) { U.toast('बुलाने में दिक्कत: ' + e.message, 'err'); }
        famInvite.disabled = false;
      });
      const famOut = $('famOut');
      if (famOut) famOut.addEventListener('click', async () => {
        await TW.auth.signOut();
        U.toast('लॉग आउट हो गया', 'info');
        location.reload();
      });

      /* ---- ऐप टैब (views2.js वाला सेटिंग्स) ---- */
      if (state.tab === 'app' && baseSettings.mount) baseSettings.mount(root);
      else V.bindCommon(root);
    }
  };

  /* =============================================================
     बैकअप / ऐडमिन — पासवर्ड-प्रोटेक्टेड
     ============================================================= */
  V.backup = {
    render: function () {
      const st = S.status();
      let html = '<div class="view stack">';
      html += head('बैकअप', 'एक बटन — पूरा हिसाब आपके फ़ोन में और सर्वर पर', '');

      /* --- एक ही बटन: बैकअप --- */
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('download') + 'बैकअप</div>' +
        '<div class="card-sub">एक क्लिक — फ़ाइल सेव + सर्वर पर डेटा</div></div>' +
        '<button class="btn btn-primary" id="bkMake" style="width:100%;padding:16px;font-size:16px">' +
        U.svg('download') + 'बैकअप बनाओ</button>' +
        '<div class="note-box" style="margin-top:12px">पूरा हिसाब एक JSON फ़ाइल में आपके फ़ोन/लैप्टॉप में सेव हो जाएगा, ' +
        'और सर्वर (Firebase + Supabase) में भी डेटा चला जाएगा। कभी भी यहाँ से वापस ला सकते हैं।</div>' +
        '<div class="row mt" style="gap:9px;flex-wrap:wrap">' +
        '<button class="btn btn-sm" id="bkImpBtn">' + U.svg('upload') + 'पुरानी बैकअप फ़ाइल से लाएँ</button>' +
        '<a class="btn btn-sm" href="entry.html" target="_blank" style="text-decoration:none">' +
        U.svg('plus') + 'एंट्री पन्ना (पापा के लिए)</a>' +
        '<button class="btn btn-sm" id="bkCsv">' +
        U.svg('download') + 'मास्टर CSV लें</button>' +
        '<input type="file" id="bkImpFile" accept="application/json" style="display:none">' +
        '</div>' +
        '<div class="note-box" style="margin-top:10px;font-size:11.5px">मास्टर CSV में किसान, काम (एंट्री) और भुगतान तीनों — ' +
        'Excel/LibreOffice में सीधे खुलती है, हमेशा आज का सही डेटा।</div></div>';

      /* --- नया खाता (सब डेटा साफ़) --- */
      html += '<div class="card" style="border-color:#c9b98f"><div class="card-h"><div class="card-t">' +
        U.svg('trash') + 'नया खाता शुरू करो</div>' +
        '<div class="card-sub">इस फ़ोन का सारा हिसाब साफ़</div></div>' +
        '<div class="note-box" style="font-size:12.5px">नई दुकान या नए ग्राहक के लिए — इस फ़ोन का सारा किसान-काम मिट जाएगा ' +
        '(रेट कार्ड, सीज़न और PIN बने रहेंगे)। <b>पहले "बैकअप बनाओ" दबाकर फ़ाइल ज़रूर सेव कर लें</b> — मिटाने के बाद वापस नहीं आएगा।</div>' +
        '<button class="btn btn-red" id="bkReset" style="width:100%;padding:13px">' + U.svg('trash') + 'सब डेटा साफ़ करो</button></div>';

      /* --- एंट्री पन्ने का PIN (पापा के पन्ने की चाबी) --- */
      html += '<div class="card" style="border-color:#c9b98f"><div class="card-h"><div class="card-t">' +
        U.svg('plus') + 'एंट्री पन्ने का PIN</div>' +
        '<div class="card-sub">पापा का पन्ना खोलने की चाबी</div></div>' +
        '<div class="note-box" style="font-size:12.5px">पापा का पन्ना आपके <b>PIN</b> से खुलता है (4 से 8 अंक — 6 अंक सबसे मज़बूत है)। ' +
        'नीचे अपना PIN लिखकर "यही PIN लगाओ" दबाएँ, या "नया PIN बनाओ" दबाकर छह अंक का नया PIN बनवा लें। ' +
        'PIN यहीं दिखेगा, इसे पापा को बता दें। ' +
        'PIN सीधे सर्वर पर <b>hash</b> (हैश) के रूप में जाता है, साफ़ लिखा नहीं जाता।</div>' +
        '<div class="kv"><span>अभी का हाल</span><b id="pinState">जाँच हो रही है…</b></div>' +
        '<div id="pinNewBox" style="display:none;margin-top:10px">' +
        '<div class="ok" style="text-align:center"><div style="font-size:12px">नया PIN</div>' +
        '<div class="big" id="pinNewVal" style="letter-spacing:6px;font-size:30px">—</div></div>' +
        '<div class="row mt" style="gap:9px;flex-wrap:wrap;margin-top:9px">' +
        '<button class="btn btn-sm" id="pinCopy">PIN कॉपी करें</button>' +
        '<a class="btn btn-sm" href="entry.html" target="_blank" style="text-decoration:none">पन्ना खोलकर देखें</a>' +
        '</div></div>' +
        '<div class="row mt" style="gap:9px;flex-wrap:wrap;align-items:center">' +
        '<input class="input" id="pinCustom" inputmode="numeric" placeholder="अपना PIN (4–8 अंक)" style="flex:1;min-width:140px">' +
        '<button class="btn btn-sm" id="pinUse">यही PIN लगाओ</button></div>' +
        '<div class="row mt" style="gap:9px;flex-wrap:wrap">' +
        '<button class="btn btn-primary btn-sm" id="pinMake">नया 6-अंकों का PIN बनाओ</button>' +
        '<button class="btn btn-sm" id="pinOff">PIN हटाओ (बंद करो)</button>' +
        '</div></div>';

      /* --- बैकएंड स्थिति (सिर्फ़ जानकारी — कोई सेटिंग नहीं) --- */
      const sbState = st.supabase && st.supabase.state || {};
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('cloud') + 'डेटा कहाँ सेव है</div></div>' +
        '<div class="kv"><span>Firebase</span><b class="' + (st.firebase.on && st.firebase.state.state === 'ok' ? 'pos' : '') + '">' +
        (st.firebase.on ? (st.firebase.state.state === 'ok' ? 'कनेक्शन ठीक' : TW.esc(st.firebase.state.msg || 'प्रतीक्षा')) : 'बंद') + '</b></div>' +
        '<div class="kv"><span>Supabase</span><b class="' + (st.supabase && st.supabase.on && sbState.state === 'ok' ? 'pos' : '') + '">' +
        (st.supabase && st.supabase.on ? (sbState.state === 'ok' ? 'कनेक्शन ठीक' : TW.esc(sbState.msg || 'प्रतीक्षा')) : 'बंद') + '</b></div>' +
        (st.supabase && st.supabase.state && st.supabase.state.state === 'err' && /टेबल नहीं है/.test(st.supabase.state.msg || '') ?
          '<div class="note-box" style="font-size:12px">Supabase की टेबल बनानी है? ' +
          '<a href="supabase/schema.sql" download style="color:#8a5a2b;font-weight:700">schema.sql</a> ' +
          'डाउनलोड करें → Supabase → SQL Editor → Run (एक बार) ✅</div>' : '') +
        '<div class="kv"><span>Supabase की आख़िरी लिखने की पुष्टि</span><b>' + timeAgo(st.lastSupabaseWrite) + '</b></div>' +
        '<div class="kv"><span>Supabase स्वास्थ्य</span><b id="bkHealth">—</b></div>' +
        '<div class="note-box" style="margin-top:12px;font-size:11.5px">मुख्य ऐप का Supabase सिंक: Table Editor → <b>tw_rows</b> → <b>tbl</b> पर farmers, entries या payments फ़िल्टर करें। विवरण <b>data</b> में है। deletions सिंक मार्कर हैं; पुराने रिकॉर्ड की कच्ची पंक्ति दिख सकती है।</div>' +
        '<div class="row mt" style="gap:9px;flex-wrap:wrap">' +
        '<button class="btn btn-sm" id="copySync">' + U.svg('download') + 'सिंक कोड कॉपी करें</button>' +
        '</div>' +
        '<div class="note-box" style="margin-top:10px;font-size:11.5px">नए फ़ोन या नई होस्ट (Vercel/Netlify) पर डेटा लाना हो तो "सिंक कोड" नीचे डालें — डेटा और कुंजी दोनों आ जाएँगे।</div>' +
        '<div class="row mt" style="gap:9px;flex-wrap:wrap;align-items:center">' +
        '<input class="input" id="syncCodeIn" placeholder="सिंक कोड यहाँ चिपकाएँ (उदा. v1234….abcd…)" style="flex:1;min-width:180px">' +
        '<button class="btn btn-primary" id="syncApply">सिंक कोड लगाओ</button>' +
        '</div>' +
        '<div class="row mt" style="gap:9px;flex-wrap:wrap;align-items:center">' +
        (S.fbAuthUser && S.fbAuthUser()
          ? '<span class="tag green">' + (S.fbAuthProvider && S.fbAuthProvider() === 'google' ? '✓ Google: ' : '') + TW.esc(S.fbAuthUser()) + '</span><button class="btn btn-sm" id="fbOutBtn">' + (S.fbAuthProvider && S.fbAuthProvider() === 'google' ? 'हटाएँ' : 'साइन-आउट') + '</button>'
          : '<button class="btn btn-sm" id="fbLoginBtn">' + U.svg('lock') + 'Firebase लॉगिन (वैकल्पिक दूसरी कॉपी)</button>') +
        '<button class="btn btn-sm" id="fbGoogleBtn">' + G_ICON + 'Google से जोड़ें</button>' +
        '</div>' +
        (S.fbAuthUser && S.fbAuthUser() && (!S.fbAuthProvider || S.fbAuthProvider() !== 'google')
          ? '<div class="note-box" style="font-size:11.5px;margin-top:8px">Firebase अभी अपने-आप बने खाते से जुड़ा है — सेव जारी है। अपने Gmail से जोड़ना हो तो "Google से जोड़ें" दबाएँ।</div>' : '') +
        '</div>';

      html += '</div>';
      return html;
    },

    mount: function (root) {
      const $ = (id) => document.getElementById(id);

      /* --- 7-दिन पॉज़ सुरक्षा (सर्वर की सेहत) --- */
      (async function bkHealth() {
        const el = $('bkHealth');
        if (!el) return;
        const cached = S.sbHealthCached();
        const show = (h) => {
          if (!h) { el.innerHTML = '—'; return; }
          if (h.state === 'off') { el.innerHTML = '<span class="tag gray">बंद</span>'; return; }
          if (h.state === 'err') { el.innerHTML = '<span class="tag red">दिक्कत</span>'; return; }
          const risk = S.sbPauseRisk(h.days);
          el.innerHTML = '<span class="tag ' + risk.cls + '">' + risk.label + '</span>';
        };
        show(cached);
        show(await S.sbHealth());
      })();

      /* --- एंट्री पन्ने का PIN --- */
      const pinState = $('pinState');
      const pinNewBox = $('pinNewBox');
      const pinNewVal = $('pinNewVal');
      const PIN_SALT = 'TRACTORWALA';

      async function pinShow() {
        if (!pinState) return;
        try {
          const v = await S.sbGetSetting('entry_pin');
          if (v && v.hash) {
            const n = parseInt(v.len || 0, 10);
            pinState.innerHTML = 'लगा हुआ है ✅' + (n ? ' (' + n + ' अंक)' : '') +
              ' (PIN याद रखें — यहाँ नहीं दिखेगा)';
            pinState.className = 'pos';
            if (pinNewBox) pinNewBox.style.display = 'none';
          } else {
            pinState.innerHTML = 'अभी नहीं लगा — कोई भी 4 अंक चल जाएँगे';
            pinState.className = '';
          }
        } catch (e) {
          pinState.innerHTML = 'पता नहीं चला (' + (e.message || '') + ') — पहले <b>schema.sql</b> चलाएँ';
          pinState.className = '';
        }
      }
      pinShow();

      /* PIN लगाने का असली काम — एक जगह (कस्टम या रैंडम दोनों) */
      async function pinSet(pin, btn) {
        const p = String(pin || '').replace(/[^0-9]/g, '');
        if (p.length < 4 || p.length > 8) { U.toast('PIN 4 से 8 अंक का होना चाहिए', 'err'); return false; }
        try {
          const hash = await S.sha256hex(PIN_SALT + '|' + p);
          await S.sbSetSetting('entry_pin', { salt: PIN_SALT, hash: hash, at: Date.now(), len: p.length });
          if (pinNewVal) pinNewVal.textContent = p;
          if (pinNewBox) pinNewBox.style.display = 'block';
          if (pinState) { pinState.innerHTML = 'लगा हुआ है ✅ — यह PIN पापा को बता दें'; pinState.className = 'pos'; }
          U.toast('PIN लग गया ✅ — यह ' + p.length + ' अंक पापा को बता दें', 'ok');
          return true;
        } catch (e) {
          U.toast('PIN नहीं लगा: ' + (e.message || e), 'err');
          return false;
        }
      }

      /* खुद का PIN लगाओ (4–8 अंक) */
      const pinUse = $('pinUse');
      if (pinUse) pinUse.addEventListener('click', async () => {
        const box = $('pinCustom');
        pinUse.disabled = true;
        try { await pinSet(box ? box.value : '', null); }
        finally { pinUse.disabled = false; }
      });
      if (pinUse) {
        pinUse.addEventListener('keydown', (e) => { if (e.key === 'Enter') pinUse.click(); });
      }

      const pinMake = $('pinMake');
      if (pinMake) pinMake.addEventListener('click', async () => {
        pinMake.disabled = true; pinMake.textContent = 'बना रहे हैं…';
        try {
          const pin = String(Math.floor(100000 + Math.random() * 900000));   /* हमेशा 6 अंक */
          await pinSet(pin, pinMake);
        } finally {
          pinMake.disabled = false; pinMake.textContent = 'नया 6-अंकों का PIN बनाओ';
        }
      });

      const pinOff = $('pinOff');
      if (pinOff) pinOff.addEventListener('click', () => {
        /* एक ग़लत टैप से पापा का पन्ना बिना PIN खुल जाता है — इसलिए पक्का करो */
        U.confirm('PIN हटाएँ?',
          'पापा का एंट्री-पन्ना अब बिना PIN खुलेगा — कोई भी लिख सकेगा। अगर पक्का नहीं है तो <b>रहने दें</b> दबाएँ।',
          async () => {
            pinOff.disabled = true;
            try {
              await S.sbSetSetting('entry_pin', null);
              if (pinNewBox) pinNewBox.style.display = 'none';
              if (pinState) { pinState.innerHTML = 'PIN हट गया — पन्ना बिना PIN खुलेगा'; pinState.className = ''; }
              U.toast('PIN हट गया ✅', 'ok');
            } catch (e) { U.toast('हटा नहीं जा सका: ' + (e.message || e), 'err'); }
            finally { pinOff.disabled = false; }
          }, 'हाँ, PIN हटाओ', true);
      });

      const pinCopy = $('pinCopy');
      if (pinCopy) pinCopy.addEventListener('click', async () => {
        const v = (pinNewVal && pinNewVal.textContent) || '';
        if (!v || v === '—') { U.toast('पहले नया PIN बनाएँ', 'info'); return; }
        try { await navigator.clipboard.writeText(v); U.toast('PIN कॉपी हो गया ✅', 'ok'); }
        catch (e) { U.toast('कॉपी नहीं हुआ — ऊपर से देख लें', 'err'); }
      });

      /* --- एक बटन: बैकअप बनाओ --- */
      const make = $('bkMake');
      if (make) make.addEventListener('click', async () => {
        U.toast('बैकअप बन रहा है…', 'info');
        try { TW.exportJSON(); } catch (e) { U.toast('फ़ाइल नहीं बनी: ' + e.message, 'err'); }
        try {
          const r = await S.push();
          const n = (r.firebase ? r.firebase.ok : 0) + (r.supabase ? r.supabase.ok : 0);
          U.toast('बैकअप हो गया ✅' + (n ? ' · सर्वर पर ' + n + ' पंक्ति भेजी गई' : ''), 'ok');
        } catch (e) {
          U.toast('फ़ाइल तो बन गई, पर सर्वर पर नहीं भेज सका: ' + e.message, 'err');
        }
        TW.app.refresh();
      });



      /* नया खाता — सब डेटा साफ़ (पक्का करने के लिए HÀNA लिखना होगा) */
      const resetBtn = $('bkReset');
      if (resetBtn) resetBtn.addEventListener('click', () => {
        const m = U.modal({
          title: 'सब डेटा साफ़ करें?',
          size: 'narrow',
          body: '<p style="font-size:14px;line-height:1.6">इस फ़ोन का सारा किसान, काम, भुगतान और ड्राइवर मिट जाएगा।' +
            '<br><b>पहले "बैकअप बनाओ" दबाकर फ़ाइल सेव कर लें</b> — मिटाने के बाद वापस नहीं आएगा।' +
            '<br><br>पक्का करने के लिए नीचे <b>HÀNA</b> लिखें:</p>' +
            '<input class="input" id="resetTxt" placeholder="HÀNA" style="text-transform:uppercase">',
          footer: '<button class="btn btn-ghost" data-close>रहने दें</button>' +
                  '<button class="btn btn-red" data-reset-yes>हाँ, साफ़ करो</button>'
        });
        const yes = m.root.querySelector('[data-reset-yes]');
        if (yes) yes.addEventListener('click', () => {
          const box = m.root.querySelector('#resetTxt');
          const t = (box && box.value || '').trim().toUpperCase();
          if (t !== 'HÀNA' && t !== 'HANA') { U.toast('पक्का करने के लिए HÀNA लिखें', 'err'); return; }
          try {
            TW.resetLocal();
            m.close();
            U.toast('सब डेटा साफ़ ✅ — नया खाता शुरू', 'ok');
            TW.app.go('home');
          } catch (e) { U.toast('साफ़ नहीं हुआ: ' + e.message, 'err'); }
        });
      });

      /* सिंक कोड लगाओ — नया फ़ोन/होस्ट पर डेटा लाओ */
      const syncApply = $('syncApply');
      const syncIn = $('syncCodeIn');
      if (syncApply && syncIn) syncApply.addEventListener('click', () => {
        try {
          S.setVaultCode(syncIn.value);
          U.toast('सिंक कोड लग गया ✅ — अब डेटा आ रहा है…', 'ok');
          setTimeout(() => location.reload(), 900);
        } catch (e) { U.toast(e.message || 'सिंक कोड सही नहीं', 'err'); }
      });

      /* सिंक कोड कॉपी */
      const copySync = $('copySync');
      if (copySync) copySync.addEventListener('click', async () => {
        const code = (S.vaultId ? S.vaultId() : '') + '.' + (S.vaultKey ? S.vaultKey() : '');
        if (!code || code === '.') { U.toast('वॉल्ट नहीं मिला', 'err'); return; }
        try { await navigator.clipboard.writeText(code); U.toast('सिंक कोड कॉपी हो गया ✅ — नए फ़ोन में यही डालें', 'ok'); }
        catch (e) { U.toast('कॉपी नहीं हुआ', 'err'); }
      });

      /* Google से जोड़ें (बैकअप स्क्रीन) */
      bindGoogleBtn($('fbGoogleBtn'));

      /* Firebase लॉगिन (बैकअप स्क्रीन में ही — कोई settings पेज नहीं) */
      const fbLogin = $('fbLoginBtn');
      if (fbLogin) fbLogin.addEventListener('click', () => {
        const m = U.modal({
          title: 'Firebase लॉगिन — दूसरी कॉपी (DB)',
          size: 'narrow',
          body: '<div class="note-box">Sheet पर डेटा पहले से सेव हो रहा है। Firebase पर्याप्त रूप से दूसरी कॉपी रखता है।</div>' +
            '<div class="field mt"><label>ईमेल</label><input class="input" type="email" id="fbLgMail" placeholder="aap@example.com"></div>' +
            '<div class="field mt"><label>पासवर्ड</label><input class="input" type="password" id="fbLgPass" placeholder="••••••••"></div>',
          footer: '<button class="btn btn-ghost" data-close>रहने दें</button>' +
            '<button class="btn" id="fbLgGoogle">' + G_ICON + 'Google</button>' +
            '<button class="btn" id="fbLgUp">खाता बनाएँ</button>' +
            '<button class="btn btn-primary" id="fbLgIn">साइन-इन</button>'
        });
        const email = () => (m.root.querySelector('#fbLgMail') || {}).value || '';
        const pass = () => (m.root.querySelector('#fbLgPass') || {}).value || '';
        const up = m.root.querySelector('#fbLgUp');
        const inb = m.root.querySelector('#fbLgIn');
        const gb = m.root.querySelector('#fbLgGoogle');
        if (gb) gb.addEventListener('click', async () => {
          gb.disabled = true;
          try { await S.fbGoogleSignIn(); U.toast('Google से जुड़ गया ✅', 'ok'); m.close(); TW.app.refresh(); }
          catch (e) { U.toast(e.message || 'Google लॉगिन नहीं हो पाया', 'err'); gb.disabled = false; }
        });
        if (up) up.addEventListener('click', async () => {
          try { await S.fbSignUp(email().trim(), pass()); U.toast('खाता बन गया ✅', 'ok'); m.close(); TW.app.refresh(); }
          catch (e) { U.toast(e.message, 'err'); }
        });
        if (inb) inb.addEventListener('click', async () => {
          try { await S.fbSignIn(email().trim(), pass()); U.toast('साइन-इन हो गया ✅', 'ok'); m.close(); TW.app.refresh(); }
          catch (e) { U.toast(e.message, 'err'); }
        });
      });
      const fbOut = $('fbOutBtn');
      if (fbOut) fbOut.addEventListener('click', () => {
        if (S.fbSignOut) S.fbSignOut();
        U.toast('साइन-आउट हो गया', 'info'); TW.app.refresh();
      });

      const csvBtn = $('bkCsv');
      if (csvBtn) csvBtn.addEventListener('click', () => {
        try { TW.exportCSV(); U.toast('मास्टर CSV बन गई ✅ — Excel में खोल लें', 'ok'); }
        catch (err) { U.toast('CSV नहीं बनी: ' + err.message, 'err'); }
      });

      const impBtn = $('bkImpBtn');
      if (impBtn) impBtn.addEventListener('click', () => $('bkImpFile').click());
      const impFile = $('bkImpFile');
      if (impFile) impFile.addEventListener('change', (e) => {
        const f = e.target.files[0]; if (!f) return;
        const r = new FileReader();
        r.onload = () => {
          try { TW.importJSON(r.result); U.toast('बैकअप लोड हो गया ✅', 'ok'); TW.app.refresh(); }
          catch (err) { U.toast('फ़ाइल सही नहीं है', 'err'); }
        };
        r.readAsText(f);
      });

      V.bindCommon(root);
    }
  };

})();

