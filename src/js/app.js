/* =============================================================
   TRACTOR WALA — App shell: router, nav, actions, print, share
   ============================================================= */
(function () {
  const TW = (window.TW = window.TW || {});
  const U = TW.ui;
  const V = TW.views;

  const NAV = [
    { group: 'रोज़ का काम', items: [
      { id: 'home', label: 'होम', icon: 'home' },
      { id: 'diary', label: 'डायरी', icon: 'diary' },
      { id: 'new', label: 'नया काम', icon: 'plus' }
    ] },
    { group: 'पैसा और हिसाब', items: [
      { id: 'khata', label: 'किसान खाता', icon: 'khata' },
      { id: 'hisab', label: 'सीजन हिसाब', icon: 'hisab' },
      { id: 'diesel', label: 'डीजल व खर्चा', icon: 'fuel' },
      { id: 'driver', label: 'ड्राइवर', icon: 'user' },
      { id: 'calculator', label: 'रेट कैलकुलेटर', icon: 'calc' }
    ] },
    { group: 'अन्य', items: [
      { id: 'backup', label: 'बैकअप', icon: 'cloud' },
      { id: 'settings', label: 'सेटिंग्स', icon: 'gear' }
    ] }
  ];
  const BOTTOM = [
    { id: 'home', label: 'होम', icon: 'home' },
    { id: 'diary', label: 'डायरी', icon: 'diary' },
    { id: 'new', label: 'नया काम', icon: 'plus', center: true },
    { id: 'khata', label: 'खाता', icon: 'khata' },
    { id: 'hisab', label: 'हिसाब', icon: 'hisab' }
  ];

  const VIEW_ALIAS = { 'new': 'newWork' };
  const app = (TW.app = {
    view: 'home',
    params: {},
    actions: {},
    NAV: NAV,          /* नेव की सूची — टेस्ट/जाँच के लिए खुला */

    go: function (name, params) {
      app.view = name;
      app.params = params || {};
      window.scrollTo({ top: 0, behavior: 'smooth' });
      app.render();
    },
    openFarmer: function (id) {
      V.profile = V.profile || {};
      V.profile.current = id;
      V.profile.season = 'all';
      app.go('profile');
    },
    refresh: function () { app.render(); },

    render: function () {
      const root = document.getElementById('viewRoot');
      /* एक ही view दोबारा रेंडर हो रहा है (सिंक/रिफ़्रेश) → चार्ट सीधे बनाओ,
         एनिमेशन दोबारा न चले — इसी से "रैग" दूर होता है */
      const sameView = app._lastView === app.view;
      if (TW.charts) TW.charts.instant = sameView;
      app._lastView = app.view;
      const view = V[VIEW_ALIAS[app.view] || app.view] || V.home;
      let html = '';
      try {
        html = app.view === 'profile' ? V.profile.render(V.profile.current) : view.render();
      } catch (err) {
        console.error(err);
        html = '<div class="view"><div class="empty"><div class="e-ic">' + U.svg('alert') + '</div><h4>कुछ गड़बड़ हुई</h4><p>' + TW.esc(err.message) + '</p></div></div>';
      }
      root.innerHTML = html;
      U.hydrateIcons(root);
      try {
        if (app.view === 'profile') V.profile.mount(root); else view.mount(root);
      } catch (err) { console.error(err); }
      if (TW.charts) TW.charts.instant = false;
      app.paintNav();
      app.paintSeasonStrip();
      app.paintMiniCalc();
      const f = document.getElementById('footSeason');
      if (f) {
        const s = TW.activeSeason();
        f.textContent = 'सीजन: ' + s.label;
      }
      app.paintSyncPill();
      try { if (app.applyMicSupport) app.applyMicSupport(); } catch (e) {}
    },

    paintNav: function () {
      const side = document.getElementById('sideNav');
      if (side) {
        side.innerHTML = NAV.map((g) => '<div class="side-group">' + g.group + '</div>' + g.items.map((it) => {
          const active = app.view === it.id || (app.view === 'profile' && it.id === 'khata');
          let badge = '';
          if (it.id === 'khata') badge = '<span class="nav-badge">' + TW.db.farmers.length + '</span>';
          return '<button class="nav-item' + (active ? ' active' : '') + '" data-nav="' + it.id + '"' + (active ? ' aria-current="page"' : '') + '>' +
            U.svg(it.icon) + '<span>' + it.label + '</span>' + badge + '</button>';
        }).join('')).join('');
        side.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => app.go(b.dataset.nav)));
      }
      const bn = document.getElementById('bottomNav');
      if (bn) {
        bn.innerHTML = BOTTOM.map((it) => {
          const active = app.view === it.id || (app.view === 'profile' && it.id === 'khata');
          return '<button class="bn-item' + (it.center ? ' center' : '') + (active ? ' active' : '') + '" data-nav="' + it.id + '"' + (active ? ' aria-current="page"' : '') + '>' +
            U.svg(it.icon) + '<span>' + it.label + '</span></button>';
        }).join('');
        bn.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => app.go(b.dataset.nav)));
      }
    },

    paintSeasonStrip: function () {
      const st = document.getElementById('seasonStrip');
      if (!st) return;
      const active = TW.activeSeason();
      const f = TW.db.seasonFilter;
      st.innerHTML =
        '<button class="pill' + (f === 'active' ? ' active' : '') + '" data-season="active">चालू सीजन</button>' +
        '<button class="pill' + (f === 'all' ? ' active' : '') + '" data-season="all">सभी</button>' +
        TW.seasonList().slice(0, 6).map((s) =>
          '<button class="pill' + (f === s.id ? ' active' : '') + '" data-season="' + s.id + '">' +
          TW.esc(s.label.replace(' सीजन ', ' ')) + '</button>').join('');
      st.querySelectorAll('[data-season]').forEach((b) => b.addEventListener('click', () => {
        TW.db.seasonFilter = b.dataset.season; TW.save(); app.render();
      }));
    },

    paintSyncPill: function () {
      const pill = document.getElementById('syncPill');
      const txt = document.getElementById('syncPillText');
      if (!pill || !txt || !TW.sync) return;
      try { if (TW.sync.paint) { TW.sync.paint(); return; } } catch (e) {}
      pill.classList.add('off');
      txt.textContent = 'सर्वर: नहीं जुड़ा';
    },

    paintMiniCalc: function () {
      let mc = document.getElementById('miniCalcBtn');
      let panel = document.getElementById('miniCalcPanel');
      /* कैलकुलेटर खुला है तो री-रेंडर पर बंद मत करो (सिंक आने पर भी खुला रहे) */
      if (app.view !== 'profile') { if (panel) panel.remove(); if (mc) mc.remove(); return; }
      if (!mc) {
        mc = document.createElement('button');
        mc.id = 'miniCalcBtn';
        mc.className = 'mini-calc';
        mc.title = 'कैलकुलेटर खोलें';
        mc.innerHTML = U.svg('calc');
        document.body.appendChild(mc);
        mc.addEventListener('click', () => {
          const p = document.getElementById('miniCalcPanel');
          if (p) { p.remove(); return; }
          app.buildMiniCalc();
        });
      }
    },

    buildMiniCalc: function () {
      const panel = document.createElement('div');
      panel.id = 'miniCalcPanel';
      panel.className = 'mini-calc-panel glass';
      panel.innerHTML =
        '<div class="card-h"><div class="card-t">' + U.svg('calc') + 'कैलकुलेटर</div>' +
        '<button class="icon-btn" style="width:30px;height:30px" id="mcClose">' + U.svg('x') + '</button></div>' +
        '<div class="calc-display" id="mcDisp">0</div>' +
        '<div class="calc-keys" id="mcKeys">' +
        ['C', '±', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '.', '⌫', '=']
          .map((k) => '<button data-k="' + k + '" class="' + (('=÷×−+').indexOf(k) >= 0 ? 'op' : k === '=' ? 'eq' : '') + '">' + k + '</button>').join('') +
        '</div>' +
        '<div class="note-box" style="margin-top:10px;font-size:11.5px">बिल = माप × दर — रेट बदलने के लिए “रेट कैलकुलेटर” देखें।</div>';
      document.body.appendChild(panel);
      let expr = '', disp = '0';
      const D = document.getElementById('mcDisp');
      const K = document.getElementById('mcKeys');
      const upd = () => { D.textContent = disp; };
      K.addEventListener('click', (e) => {
        const k = e.target.dataset.k; if (!k) return;
        if (k === 'C') { expr = ''; disp = '0'; }
        else if (k === '⌫') { expr = expr.slice(0, -1); disp = expr || '0'; }
        else if (k === '=') {
          try {
            const v = Function('"use strict";return (' + (expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-')) + ')')();
            disp = isFinite(v) ? String(Math.round(v * 100) / 100) : '0';
            expr = disp;
          } catch (err) { disp = 'गलत'; expr = ''; }
        } else if (k === '±') { expr = expr.startsWith('-') ? expr.slice(1) : '-' + expr; disp = expr; }
        else if (k === '%') { disp = String(Math.round(TW.num(expr) / 10 * 100) / 100); expr = disp; }
        else { expr += k; disp = expr; }
        upd();
      });
      document.getElementById('mcClose').addEventListener('click', () => panel.remove());
    }
  });

  /* ---------------------------------------------------------
     actions
     --------------------------------------------------------- */
  app.actions = {
    'new-work': function () { app.go('new'); },
    'khata': function () { app.go('khata'); },
    'diary': function () { app.go('diary'); },
    'hisab': function () { app.go('hisab'); },
    'diesel': function () { app.go('diesel'); },
    'driver': function () { app.go('driver'); },
    'calculator': function () { app.go('calculator'); },
    'settings': function () { if (V.settings && V.settings.resetTab) V.settings.resetTab(); app.go('settings'); },
    'export': function () { TW.exportJSON(); U.toast('बैकअप फ़ाइल सेव हो गई', 'ok'); },
    'clear-demo': function () {
      U.confirm('नमूना डेटा हटाएँ?', 'फ़ोन से नमूना डेटा मिट जाएगा और आप अपना असली हिसाब शुरू कर पाएँगे। अगर Sheet/Firebase जुड़ा है तो वहाँ से भी सिर्फ़ नमूना हटेगा — आपका असली हिसाब कभी नहीं मिटेगा।', async () => {
        if (TW.sync && TW.sync.clearDemoRemote) {
          try { await TW.sync.clearDemoRemote(); } catch (e) { U.toast('सर्वर से नमूना नहीं हटा: ' + e.message, 'err'); }
        }
        TW.clearDemoLocal();
        U.toast('नमूना डेटा हट गया — अब अपना असली हिसाब दर्ज करें', 'ok');
        app.render();
      }, 'हाँ, हटा दें');
    },
    'edit-rates': function () { if (V.settings && V.settings.resetTab) V.settings.resetTab(); app.go('settings'); },
    'sort-balance': function () { V.khata.sort = 'balance'; app.render(); },
    'sort-name': function () { V.khata.sort = 'name'; app.render(); },

    'slip': function () {
      const m = U.modal({
        title: 'किसका रसीद बनाएँ?',
        body: '<div class="stack" style="gap:8px" id="slipPick">' +
          TW.db.entries.slice().sort(TW.sortEntries).reverse().slice(0, 25).map((e) =>
            '<button class="farmer-card" data-pick="' + e.id + '" style="width:100%;text-align:left">' +
            '<div class="fc-av">' + TW.esc(TW.farmerName(e.farmerId).charAt(0)) + '</div>' +
            '<div class="fc-main"><div class="fc-name">' + TW.esc(TW.farmerName(e.farmerId)) + '</div>' +
            '<div class="fc-sub">' + TW.fmtDateShort(e.date) + ' · ' + TW.esc(e.implName) + ' · ' + e.qty + ' ' + TW.esc(e.unit) + '</div></div>' +
            '<div class="fc-amt"><b>' + TW.money(e.amount) + '</b><span>रसीद</span></div></button>').join('') +
          '</div>'
      });
      m.root.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => {
        m.close(); V.slipModal(b.dataset.pick);
      }));
    },

    'new-farmer': function () {
      const m = U.modal({
        title: 'नया किसान खाता',
        size: 'narrow',
        body: '<div class="stack" style="gap:10px">' +
          '<div class="field"><label>नाम</label><input class="input" id="nfName" placeholder="किसान का नाम"></div>' +
          '<div class="field"><label>मोबाइल नं.</label><input class="input" id="nfPhone" placeholder="10 अंक"></div>' +
          '<div class="field"><label>गाँव / टोला</label><input class="input" id="nfVillage" placeholder="जैसे सोहपुर"></div>' +
          '<div class="field"><label>पहला खेत का नाम</label><input class="input" id="nfField" placeholder="जीनपुर टोला"></div>' +
          '<div class="field"><label>रकबा (एकड़)</label><input class="input" type="number" id="nfArea" step="0.25" placeholder="10"></div>' +
          '</div>',
        footer: '<button class="btn btn-ghost" data-close>रहने दें</button><button class="btn btn-primary" id="nfSave">खाता बनाएँ</button>'
      });
      m.root.querySelector('#nfSave').addEventListener('click', () => {
        const name = m.root.querySelector('#nfName').value.trim();
        if (!name) { U.toast('नाम लिखिए', 'err'); return; }
        const res = TW.ensureFarmer(name, m.root.querySelector('#nfPhone').value.trim(), m.root.querySelector('#nfVillage').value.trim());
        const fn = m.root.querySelector('#nfField').value.trim();
        if (fn) TW.ensureField(res.farmer.id, fn, m.root.querySelector('#nfArea').value);
        m.close();
        U.toast(res.created ? 'नया खाता बन गया: ' + name : 'खाता पहले से है — जोड़ दिया', 'ok');
        app.openFarmer(res.farmer.id);
      });
    },

    'add-diesel': function () {
      const m = U.modal({
        title: 'डीजल जोड़ें',
        size: 'narrow',
        body: '<div class="stack" style="gap:10px">' +
          '<div class="field"><label>तारीख</label><input class="input" type="date" id="dlDate" value="' + TW.today() + '"></div>' +
          '<div class="field"><label>लीटर</label><input class="input" type="number" id="dlL" placeholder="25"></div>' +
          '<div class="field"><label>भाव (₹/ली)</label><input class="input" type="number" id="dlR" placeholder="95"></div>' +
          '<div class="field"><label>वाहन</label><input class="input" id="dlV" value="Tractor 1"></div>' +
          '<div class="field"><label>सीजन</label><select class="select" id="dlS">' +
          TW.seasonList().map((s) => '<option value="' + s.id + '">' + TW.esc(s.label) + '</option>').join('') + '</select></div>' +
          '<div class="field"><label>नोट</label><input class="input" id="dlN" placeholder="कुछ खास बात"></div>' +
          '</div>',
        footer: '<button class="btn btn-ghost" data-close>रहने दें</button><button class="btn btn-primary" id="dlSave">जोड़ें</button>'
      });
      m.root.querySelector('#dlSave').addEventListener('click', () => {
        const L = TW.num(m.root.querySelector('#dlL').value);
        const R = TW.num(m.root.querySelector('#dlR').value);
        if (!L) { U.toast('लीटर भरिए', 'err'); return; }
        const date = m.root.querySelector('#dlDate').value || TW.today();
        TW.pushRow(TW.db.diesel, {
          id: TW.uid('ds'), date, seasonId: m.root.querySelector('#dlS').value,
          litres: L, rate: R, amount: L * R, vehicle: m.root.querySelector('#dlV').value || 'Tractor 1',
          note: m.root.querySelector('#dlN').value
        });
        TW.save(); m.close(); U.toast('डीजल जुड़ गया', 'ok'); app.render();
      });
    },

    'add-maint': function () {
      const m = U.modal({
        title: 'मेंटेनेंस / रिपेयर खर्चा',
        size: 'narrow',
        body: '<div class="stack" style="gap:10px">' +
          '<div class="field"><label>तारीख</label><input class="input" type="date" id="mtDate" value="' + TW.today() + '"></div>' +
          '<div class="field"><label>क्या काम हुआ</label><input class="input" id="mtP" placeholder="ऑयल बदला, टायर मरम्मत"></div>' +
          '<div class="field"><label>रकम (₹)</label><input class="input" type="number" id="mtA" placeholder="1500"></div>' +
          '<div class="field"><label>सीजन</label><select class="select" id="mtS">' +
          TW.seasonList().map((s) => '<option value="' + s.id + '">' + TW.esc(s.label) + '</option>').join('') + '</select></div>' +
          '</div>',
        footer: '<button class="btn btn-ghost" data-close>रहने दें</button><button class="btn btn-primary" id="mtSave">जोड़ें</button>'
      });
      m.root.querySelector('#mtSave').addEventListener('click', () => {
        const A = TW.num(m.root.querySelector('#mtA').value);
        if (!A) { U.toast('रकम भरिए', 'err'); return; }
        TW.pushRow(TW.db.maintenance, {
          id: TW.uid('mt'), date: m.root.querySelector('#mtDate').value || TW.today(),
          seasonId: m.root.querySelector('#mtS').value, part: m.root.querySelector('#mtP').value, amount: A, note: ''
        });
        TW.save(); m.close(); U.toast('खर्चा जुड़ गया', 'ok'); app.render();
      });
    },


    /* ---------- profile actions ---------- */
    'profile-new-work': function (el) {
      const id = el.dataset.id;
      const f = TW.farmerById(id);
      app.go('new');
      setTimeout(() => {
        const fi = document.getElementById('fFarmer');
        if (fi && f) { fi.value = f.name; fi.dispatchEvent(new Event('input')); }
      }, 140);
    },
    'profile-pay': function (el) {
      const id = el.dataset.id;
      const st = TW.farmerStats(id, 'all');
      const m = U.modal({
        title: 'पैसा दर्ज करें — ' + TW.farmerName(id),
        size: 'narrow',
        body: '<div class="note-box">कुल बकाया: <b>' + TW.money(st.pending) + '</b> (' + st.entries.filter((e) => e.amount - e.paid > 0.5).length + ' काम)</div>' +
          '<div class="stack" style="gap:10px;margin-top:12px">' +
          '<div class="field"><label>रकम (₹)</label><input class="input" type="number" id="payA" value="' + (st.pending || '') + '"></div>' +
          '<div class="field"><label>कैसे मिला</label><div class="unit-toggle" id="payM">' +
          '<button class="unit-btn active" data-pm="cash">नगद</button><button class="unit-btn" data-pm="upi">ऑनलाइन</button>' +
          '<button class="unit-btn" data-pm="crop">उपज/ढाला</button><button class="unit-btn" data-pm="mandi">मंडी-बंधी</button>' +
          '<button class="unit-btn" data-pm="advance">अग्रिम</button><button class="unit-btn" data-pm="batai">बटाई</button></div></div>' +
          '<div class="field"><label>तारीख</label><input class="input" type="date" id="payD" value="' + TW.today() + '"></div>' +
          '<div class="field"><label>नोट</label><input class="input" id="payN" placeholder="नगद ले लिया"></div>' +
          '</div>' +
          '<div class="note-box" style="margin-top:10px;font-size:11.5px">पैसा पहले सबसे पुराने बकाये में लगेगा — पुराना हिसाब (पिछला बकाया) पहले चुकता है।</div>',
        footer: '<button class="btn btn-ghost" data-close>रहने दें</button><button class="btn btn-primary" id="paySave">दर्ज करें</button>'
      });
      let mode = 'cash';
      m.root.querySelectorAll('[data-pm]').forEach((b) => b.addEventListener('click', () => {
        mode = b.dataset.pm;
        m.root.querySelectorAll('[data-pm]').forEach((x) => x.classList.toggle('active', x === b));
      }));
      m.root.querySelector('#paySave').addEventListener('click', () => {
        const amt = TW.num(m.root.querySelector('#payA').value);
        if (!amt) { U.toast('रकम भरिए', 'err'); return; }
        const r = TW.addPayment(id, amt, mode, m.root.querySelector('#payD').value, m.root.querySelector('#payN').value);
        m.close();
        U.toast(TW.money(r.allocated) + ' दर्ज हो गया' + (r.unallocated > 0 ? ' (' + TW.money(r.unallocated) + ' बकाया रहा)' : ''), 'ok');
        app.render();
      });
    },
    'profile-opening': function (el) {
      const id = el.dataset.id;
      const f = TW.farmerById(id) || {};
      const crops = TW.CROPS || [];
      const m = U.modal({
        title: 'पुराना बकाया दर्ज करें — ' + (f.name || ''),
        size: 'narrow',
        body: '<div class="note-box">पिछले सीजन का जो पैसा बाकी है उसे यहाँ डालें। पैसा आने पर <b>पहले यही बकाया चुकता है</b> (FIFO), फिर काम का बिल।</div>' +
          '<div class="stack" style="gap:10px;margin-top:12px">' +
          '<div class="field"><label>फसल</label><select class="select" id="opCrop">' +
          crops.map((c) => '<option>' + TW.esc(c) + '</option>').join('') + '</select></div>' +
          '<div class="field"><label>किस सीजन का बकाया</label><input class="input" id="opSeason" placeholder="खरीफ 2025"></div>' +
          '<div class="field"><label>रकम (₹)</label><input class="input" type="number" id="opAmt" placeholder="2500"></div>' +
          '<div class="field"><label>नोट</label><input class="input" id="opNote" placeholder="पिछले साल का बकाया"></div>' +
          '</div>',
        footer: '<button class="btn btn-ghost" data-close>रहने दें</button><button class="btn btn-primary" id="opSave">दर्ज करें</button>'
      });
      m.root.querySelector('#opSave').addEventListener('click', () => {
        const amt = TW.num(m.root.querySelector('#opAmt').value);
        if (!amt) { U.toast('रकम भरिए', 'err'); return; }
        TW.addOpening(id, m.root.querySelector('#opCrop').value, m.root.querySelector('#opSeason').value.trim(),
          amt, m.root.querySelector('#opNote').value.trim());
        m.close();
        U.toast(TW.money(amt) + ' का पुराना बकाया दर्ज हो गया', 'ok');
        app.render();
      });
    },
    'profile-slip': function (el) {
      const id = el.dataset.id;
      const entries = TW.entriesOf(id);
      if (!entries.length) { U.toast('इस किसान का कोई काम नहीं', 'err'); return; }
      V.slipModal(entries[entries.length - 1].id);
    },
    /* पूरे हिसाब वाले सेक्शन से खाता खोलें */
    'farmer-open': function (el) { app.openFarmer(el.dataset.id); },
    /* हिसाब पूरा (टिक) — फिर से चालू भी हो सकता है */
    'farmer-done': function (el) {
      const id = el.dataset.id;
      const di = TW.doneInfo(id);
      if (di.done) {
        TW.markDone(id, false);
        U.toast('खाता फिर से चालू ✅', 'ok');
        app.render();
        return;
      }
      const st = TW.farmerStats(TW.sameNameIds(id), 'all');
      U.confirm('हिसाब पूरा करें?',
        'इस खाते पर ✅ टिक लग जाएगा और यह <b>पूरे हिसाब</b> वाले सेक्शन में चला जाएगा।' +
        '<br>कुल बिल ' + TW.money(st.billed) + ' · जमा ' + TW.money(st.paid) + ' · बकाया ' + TW.money(st.pending) +
        '<br>नया काम करने पर टिक अपने आप हट जाएगा।',
        () => {
          TW.markDone(id, true);
          U.toast('हिसाब पूरा ✅ — अब "पूरे हिसाब" में है', 'ok');
          app.render();
        }, 'हाँ, टिक लगाओ');
    },
    /* हिसाब क्लियर — खाता + खेत दोनों बंद (कुछ मिटता नहीं, वापस लायक) */
    'farmer-clear': function (el) {
      const id = el.dataset.id;
      const f = TW.farmerById(id);
      const st = TW.farmerStats(TW.sameNameIds(id), 'all');
      const nf = (TW.fieldsOf ? TW.fieldsOf(id).length : 0);
      U.confirm('हिसाब क्लियर करें?',
        '<b>' + TW.esc(f ? f.name : '') + '</b> का हिसाब क्लियर हो जाएगा।' +
        '<br>• खाता चालू सूची से हट जाएगा' +
        (nf ? '<br>• ' + nf + ' खेत भी खाली हो जाएँगे' : '') +
        '<br>• कुछ भी मिटेगा नहीं — "हिसाब क्लियर" सूची से वापस ला सकते हैं' +
        '<br><br>कुल बिल ' + TW.money(st.billed) + ' · दमा ' + TW.money(st.paid) + ' · बकाया ' + TW.money(st.pending),
        () => {
          TW.setArchived(id, true);
          U.toast('हिसाब क्लियर ✅ — खाता और खेत बंद', 'ok');
          app.go('khata');
        }, 'हाँ, क्लियर करो', false);
    },
    /* स्थायी मिटाएँ — कार्ड और प्रोफ़ाइल दोनों से यही सुरक्षित flow खुलता है */
    'farmer-del': function (el) {
      app.actions['profile-close'](el);
    },
    'farmer-restore': function (el) {
      TW.setArchived(el.dataset.id, false);
      U.toast('खाता वापस आ गया ✅ — खेत भी फिर से जुड़ गए', 'ok');
      app.render();
    },
    'profile-print': function (el) { app.printFarmer(el.dataset.id); },
    'profile-image': function (el) { app.shareFarmerImage(el.dataset.id); },
    'profile-settle': function (el) {
      const id = el.dataset.id;
      const st = TW.farmerStats(id, 'all');
      if (st.pending <= 0.5) { U.toast('इसका सारा पैसा पहले ही आ गया है', 'info'); return; }
      const pend = st.entries.filter((e) => e.amount - e.paid > 0.5);
      U.confirm('पूरा हिसाब चुकाएँ?',
        'कुल <b>' + TW.money(st.pending) + '</b> — ' + pend.length + ' काम के बकाये पर एक साथ पैसा जमा मान लिया जाएगा। पुराना हिसाब पहले चुक होगा।',
        () => {
          const r = TW.addPayment(id, st.pending, 'cash', TW.today(), 'पूरा हिसाब चुकाया');
          U.toast('पूरा हिसाब चुक गया — ' + TW.money(r.allocated), 'ok');
          U.confetti(innerWidth / 2, innerHeight / 2, 60);
          app.render();
        }, 'हाँ, हिसाब पूरा करें');
    },
    'profile-close': function (el) {
      const id = el.dataset.id;
      const f = TW.farmerById(id);
      if (!f) { U.toast('किसान का खाता नहीं मिला', 'err'); return; }
      const ids = TW.sameNameIds(id);
      const st = TW.farmerStats(ids, 'all');
      const count = (key) => (TW.db[key] || []).filter((r) => ids.indexOf(r.farmerId) >= 0).length;
      const payments = count('payments'), openings = count('openings'), bookings = count('bookings');
      const fields = (TW.db.fields || []).filter((r) => ids.indexOf(r.farmerId) >= 0).length;
      const m = U.modal({
        title: 'किसान मिटाएँ या खाता बंद करें — ' + TW.esc(f.name),
        body: '<div class="note-box">कुल बिल ' + TW.money(st.billed) + ' · जमा ' + TW.money(st.paid) + ' · बकाया ' + TW.money(st.pending) + '</div>' +
          '<div class="note-box" style="margin-top:10px;border-left-color:var(--red)"><b>स्थायी delete में ये सब हटेगा:</b>' +
          '<br>• किसान' + (ids.length > 1 ? ' के ' + ids.length + ' linked खाते' : '') + ' और ' + fields + ' खेत' +
          '<br>• ' + st.count + ' काम · ' + payments + ' भुगतान · ' + openings + ' पुराना बकाया · ' + bookings + ' बुकिंग' +
          '<br>• Delete marker sync होगा, इसलिए अपडेटेड ऐप में पुरानी copy से किसान <b>वापस नहीं आएगा</b>। यह undo नहीं होगा।</div>' +
          '<div class="stack" style="gap:10px;margin-top:12px">' +
          '<button class="btn btn-green" id="closeSettle" style="justify-content:flex-start">' + U.svg('check') + 'पहले हिसाब पूरा करें (रिकॉर्ड रहेगा)</button>' +
          '<button class="btn btn-red" id="closeDelete" style="justify-content:flex-start">' + U.svg('trash') + 'हाँ, किसान व सारा linked डेटा मिटाएँ</button>' +
          '<div class="field"><label>पक्का करने के लिए लिखें: <b>HÀNA</b></label><input class="input" id="closeTxt" placeholder="HÀNA" autocomplete="off"></div>' +
          '</div>',
        footer: '<button class="btn btn-ghost" data-close>रहने दें</button>'
      });
      m.root.querySelector('#closeSettle').addEventListener('click', () => {
        if (st.pending > 0.5) TW.addPayment(id, st.pending, 'cash', TW.today(), 'खाता बंद करते समय चुकाया');
        m.close(); U.toast('हिसाब पूरा हो गया', 'ok'); U.confetti(innerWidth / 2, innerHeight / 2, 40); app.render();
      });
      m.root.querySelector('#closeDelete').addEventListener('click', () => {
        const t = m.root.querySelector('#closeTxt').value.trim().toUpperCase();
        if (t !== 'HÀNA' && t !== 'HANA') { U.toast('पक्का करने के लिए HÀNA लिखें', 'err'); return; }
        const deleted = TW.deleteFarmer(id);
        if (!deleted) { U.toast('किसान मिटाया नहीं जा सका — खाता नहीं मिला', 'err'); return; }
        m.close();
        U.toast('किसान और linked डेटा मिट गया ✅ — delete sync हो रहा है', 'ok');
        app.go('khata');
      });
    }
  };

  /* ---------------------------------------------------------
     print / image of a farmer's full ledger
     --------------------------------------------------------- */
  app.printFarmer = function (id) {
    const f = TW.farmerById(id);
    if (!f) return;
    const st = TW.farmerStats(id, 'all');
    const ob = TW.openingBalance(id, 'all');
    const crops = TW.cropSplit(id, 'all');
    const entries = TW.entriesOf(id);
    const rows = entries.map((e) =>
      '<tr><td>#' + e.seq + '</td><td>' + TW.fmtDateShort(e.date) + '</td><td>' + TW.esc(e.fieldName || '') + '</td>' +
      '<td>' + TW.esc(e.crop || '') + '</td><td>' + TW.esc(e.implName || '') + '</td><td>' + e.qty + ' ' + TW.esc(e.unit) + '</td>' +
      '<td>' + TW.money(e.rate) + '</td><td>' + TW.money(e.amount) + '</td><td>' + TW.money(e.paid) + '</td>' +
      '<td>' + TW.money(Math.max(0, e.amount - e.paid)) + '</td></tr>').join('');
    const root = document.getElementById('printRoot');
    root.innerHTML =
      '<div class="print-sheet">' +
      '<div class="p-head"><h2 style="font-family:\'Noto Serif Devanagari\',serif;margin:0">TRACTOR WALA — ट्रैक्टर बही-खाता</h2>' +
      '<div>मालिक: संजय यादव · बिहार</div>' +
      '<h3 style="margin:8px 0 2px">किसान का पूरा हिसाब</h3>' +
      '<div>' + TW.esc(f.name) + ' · ' + TW.esc(f.village || '—') + ' · ' + TW.esc(f.phone || '—') + '</div>' +
      '<div style="font-size:12px">कुल बिल ' + TW.money(st.billed) + ' · जमा ' + TW.money(st.paid) + ' · बकाया ' + TW.money(st.pending) + ' · कुल रकबा ' + st.area + ' एकड़</div></div>' +
      (ob.total > 0.5 ? '<div style="border:1px solid #b23a2e;padding:6px 9px;margin:8px 0"><b>पिछला बकाया: ' + TW.money(ob.total) + '</b> — ' +
        ob.years.map((y) => TW.esc(y.label) + ': ' + TW.money(y.amount)).join(', ') + '</div>' : '') +
      '<table><thead><tr><th>क्रम</th><th>तारीख</th><th>खेती</th><th>फसल</th><th>काम</th><th>माप</th><th>दर</th><th>बिल</th><th>जमा</th><th>बकाया</th></tr></thead>' +
      '<tbody>' + rows + '<tr><th colspan="7">कुल</th><th>' + TW.money(st.billed) + '</th><th>' + TW.money(st.paid) + '</th><th>' + TW.money(st.pending) + '</th></tr></tbody></table>' +
      (crops.length ? '<h4>फसल-वार अलग हिसाब</h4><table><thead><tr><th>फसल</th><th>बिल</th><th>जमा</th><th>बकाया</th></tr></thead><tbody>' +
        crops.map((c) => '<tr><td>' + TW.esc(c.crop) + '</td><td>' + TW.money(c.billed) + '</td><td>' + TW.money(c.paid) + '</td><td>' + TW.money(c.pending) + '</td></tr>').join('') +
        '</tbody></table>' : '') +
      '<div class="p-foot"><div>किसान के हस्ताक्षर</div><div>हस्ताक्षर — मालिक (संजय यादव)</div></div>' +
      '</div>';
    setTimeout(() => window.print(), 220);
  };

  app.shareFarmerImage = async function (id) {
    const f = TW.farmerById(id);
    if (!f) return;
    const st = TW.farmerStats(id, 'all');
    const ob = TW.openingBalance(id, 'all');
    const crops = TW.cropSplit(id, 'all');
    const cv = document.createElement('canvas');
    const m = U.modal({
      title: 'खाते का इमेज (भेजने के लिए)',
      body: '<div class="slip-preview"><canvas id="ledgerCanvas"></canvas></div>',
      footer: '<button class="btn btn-ghost" data-close>बंद</button>' +
        '<button class="btn" id="ldDl">' + U.svg('download') + 'सेव करें</button>' +
        '<button class="btn btn-primary" id="ldWa">' + U.svg('whatsapp') + 'WhatsApp</button>'
    });
    const target = document.getElementById('ledgerCanvas');
    const data = {
      farmerName: f.name, farmerPhone: f.phone, village: f.village,
      since: TW.fmtDateShort(new Date(f.createdAt).toISOString().slice(0, 10)),
      area: st.area, count: st.count, days: st.days,
      billed: st.billed, paid: st.paid, pending: st.pending,
      opening: ob, crops, entries: TW.entriesOf(id),
      printDate: TW.fmtDate(TW.today())
    };
    const paint = () => {
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => TW.slip.renderLedgerImage(target, data));
      else TW.slip.renderLedgerImage(target, data);
    };
    paint(); setTimeout(paint, 500);
    m.root.querySelector('#ldDl').addEventListener('click', () => {
      TW.slip.download(target, 'khata-' + f.name.replace(/\s+/g, '-') + '-' + TW.today() + '.png');
      U.toast('इमेज सेव हो गई', 'ok');
    });
    m.root.querySelector('#ldWa').addEventListener('click', () => {
      const text = 'नमस्कार ' + f.name + ' जी,\nआपका पूरा हिसाब (खाता-पन्ना) भेज रहा हूँ।\nकुल बिल ' + TW.money(st.billed) + '\nजमा ' + TW.money(st.paid) + '\nबकाया ' + TW.money(st.pending) + '\n— संजय यादव, TRACTOR WALA';
      U.shareImage(target, 'khata-' + f.name + '.png', text);
    });
  };

  /* ---------------------------------------------------------
     boot
     --------------------------------------------------------- */
  async function boot() {
    /* URL से सिंक कोड: index.html?sync=<code> — नए होस्ट (Vercel/Netlify) पर डेटा लाने का सबसे आसान रास्ता */
    try { if (TW.sync && TW.sync.applyUrlSync && TW.sync.applyUrlSync()) { /* वॉल्ट बदल गया */ } } catch (e) {}
    TW.boot();
    U.init();

    document.getElementById('btnKhataTop').addEventListener('click', () => app.go('khata'));
    const gear = document.getElementById('btnGearTop');
    if (gear) gear.addEventListener('click', () => { if (V.settings && V.settings.resetTab) V.settings.resetTab(); app.go('settings'); });

    /* माइक हटा दिया गया — voice.js अब सिर्फ़ "पैसे की याद" के लिए बचा है */
    app.applyMicSupport = function () {
      document.querySelectorAll('[data-mic]').forEach((el) => { el.style.display = 'none'; });
    };

    document.getElementById('btnMenuTop').addEventListener('click', () => {
      const m = U.modal({
        title: 'मेन्यू',
        body: '<div class="stack" style="gap:8px">' + NAV.map((g) =>
          '<div class="side-group" style="margin:6px 2px 2px">' + g.group + '</div>' +
          g.items.map((it) => '<button class="nav-item" data-mnav="' + it.id + '"' + (active ? ' aria-current="page"' : '') + '>' + U.svg(it.icon) + '<span>' + it.label + '</span></button>').join('')).join('') +
          '</div>'
      });
      m.root.querySelectorAll('[data-mnav]').forEach((b) => b.addEventListener('click', () => { m.close(); app.go(b.dataset.mnav); }));
    });

    /* परिवार लॉगिन (Gmail) — config.js में requireLogin:true हो तो पहले लॉगिन।
       requireLogin नहीं है (सार्वजनिक मोड) तो ऐप सीधे खुलता है, जैसे पहले। */
    if (TW.auth && TW.auth.gate) {
      const allowed = await TW.auth.gate();
      if (!allowed) return;
    }
    app.render();
    /* URL hash — manifest के शॉर्टकट (#diary, #new) और बुकमार्क सीधे खुलें */
    try {
      const hv = (location.hash || '').replace(/^#/, '').trim();
      const hashViews = ['home', 'diary', 'new', 'khata', 'hisab', 'diesel', 'driver', 'calculator', 'backup', 'settings'];
      if (hv && hashViews.indexOf(hv) >= 0) app.go(hv);
    } catch (e) {}
    /* ऑफ़लाइन-फ़र्स्ट: service worker (नेटवर्क गया तो ताज़ा, नहीं तो कैश) */
    try {
      if ('serviceWorker' in navigator && location.protocol !== 'file:') {
        navigator.serviceWorker.register('sw.js').catch(() => {});
      }
    } catch (e) {}
    startSync();
  }

  function startSync() {
    if (TW.sync && TW.sync.startAuto) {
      TW.sync.startAuto();
      setTimeout(async () => {
        /* पहले offline changes/delete भेजो. Push marker-preflight fail या कोई
           table fail हो तो server pull नहीं — dirty retry बना रहे. */
        let pushFailed = false;
        if (TW.sync.dirty && TW.sync.push) {
          try {
            const r = await TW.sync.push();
            pushFailed = !r || (r.firebase && r.firebase.err) || (r.supabase && r.supabase.err);
          } catch (e) { pushFailed = true; }
        }
        if (!pushFailed && TW.sync.pull) { try { await TW.sync.pull(); } catch (e) {} }
      }, 1500);
      /* डेटाबेस में तुरंत गतिविधि दर्ज़ करो — ताकि Supabase प्रोजेक्ट
         7 दिन खाली न रहे और अपने आप पॉज़ न हो (6 घंटे में सिर्फ़ 1 छोटा रिक्वेस्ट) */
      setTimeout(() => { if (TW.sync.sbHeartbeat) TW.sync.sbHeartbeat(false).catch(() => {}); }, 900);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
