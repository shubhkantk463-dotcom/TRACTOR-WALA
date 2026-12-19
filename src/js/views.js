/* =============================================================
   TRACTOR WALA — Views part 1
   home · diary (chronological) · new work · kisan khata
   ============================================================= */
(function () {
  const TW = (window.TW = window.TW || {});
  const U = TW.ui;
  const V = (TW.views = TW.views || {});

  /* ---------------------------------------------------------
     shared bits
     --------------------------------------------------------- */
  const head = (title, sub, actions) =>
    '<div class="page-head"><div><div class="page-title">' + title + '</div>' +
    (sub ? '<div class="page-sub">' + sub + '</div>' : '') + '</div>' +
    (actions ? '<div class="page-actions">' + actions + '</div>' : '') + '</div>';

  const statTile = (k, v, d, cls, icon) =>
    '<div class="stat ' + (cls || '') + '"><div class="stat-k">' + U.svg(icon || 'money') + k + '</div>' +
    '<div class="stat-v" data-count="' + v + '">' + v + '</div>' +
    (d ? '<div class="stat-d">' + d + '</div>' : '') + '</div>';

  V.head = head;

  function seasonPillBar(activeId) {
    return TW.seasonList().map((s) => {
      const pl = TW.seasonPL(s.id);
      return '<button class="pill' + (s.id === activeId ? ' active' : '') + '" data-season="' + s.id + '">' +
        TW.esc(s.label.replace(' सीजन ', ' ')) +
        (pl.entries.length ? ' <span style="opacity:.7;font-size:11px">' + pl.entries.length + '</span>' : '') +
        '</button>';
    }).join('');
  }

  /* =============================================================
     HOME
     ============================================================= */
  V.home = {
    render: function () {
      const t = TW.today();
      const todayEntries = TW.db.entries.filter((e) => e.date === t).sort(TW.sortEntries);
      const season = TW.activeSeason();
      const pl = TW.seasonPL(season.id);
      const allBilled = TW.sum(TW.db.entries, (e) => e.amount);
      const allPaid = TW.sum(TW.db.entries, (e) => e.paid);
      const allPending = Math.max(0, allBilled - allPaid);
      const todayBilled = TW.sum(todayEntries, (e) => e.amount);
      const todayPaid = TW.sum(todayEntries, (e) => e.paid);
      const todayPending = TW.sum(todayEntries, (e) => e.amount - e.paid);
      const monthKey = TW.monthKey(t);
      const monthDiesel = TW.sum(TW.db.diesel.filter((d) => TW.monthKey(d.date) === monthKey), (d) => d.amount);
      const salary = TW.sum(TW.db.drivers, (d) => d.salary);

      const pend = TW.pendingList(season.id).slice(0, 4);
      const series = TW.seasonSeries().slice(-6);
      const crops = TW.groupSum(TW.db.entries.filter((e) => e.seasonId === season.id), 'crop')
        .map((c, i) => ({ label: c.label, value: c.value, color: ['#2e4a3b', '#d8a441', '#a87038', '#b23a2e', '#2f4257', '#3f6b52'][i % 6] }));

      let html = '<div class="view stack">';
      html += '<section class="farm-hero" aria-labelledby="farmTitle">' +
        '<svg class="farm-landscape" viewBox="0 0 420 220" aria-hidden="true" focusable="false">' +
        '<circle cx="316" cy="62" r="37" fill="#f9cb70"/><path fill="#779855" d="M0 155Q95 66 201 124T420 96V220H0Z"/>' +
        '<path fill="#a4b866" d="M0 177Q187 101 420 146V220H0Z"/><path fill="#e3b65f" d="M0 197Q209 127 420 165V220H0Z"/>' +
        '<path fill="none" stroke="#776034" stroke-width="4" opacity=".6" d="M71 220Q211 158 420 173M177 220Q283 176 420 184M295 220Q352 195 420 195"/>' +
        '<g transform="translate(240 96)"><path fill="#26392a" d="M13 44h82v14H13zM23 41V7h39l12 33h-8L57 14H31v29zM85 36V17h6v19z"/><path fill="#ca653a" d="M13 40h48l12-11h27v20H13z"/><circle cx="28" cy="53" r="17" fill="#243629"/><circle cx="28" cy="53" r="7" fill="#e8c786"/><circle cx="86" cy="55" r="12" fill="#243629"/><circle cx="86" cy="55" r="5" fill="#e8c786"/></g></svg>' +
        '<div class="farm-copy"><span class="farm-kicker">खेत से खाते तक</span>' +
        '<h1 id="farmTitle">ट्रैक्टर बही-खाता</h1><p>' + TW.esc(TW.fmtDay(t) + ', ' + TW.fmtDate(t) + ' · सीजन: ' + season.label) + '</p>' +
        '<button class="btn btn-primary" data-act="new-work">' + U.svg('plus') + 'नया काम</button></div></section>';

      /* --- सेव-स्टेटस पट्टी: डेटा कहाँ-कहाँ सेव हो रहा है (साफ़ दिखे) --- */
      try {
        const st = (TW.sync && TW.sync.status) ? TW.sync.status() : null;
        if (st) {
          const fb = st.firebase;
          const fbOk = fb.on && fb.state && fb.state.state === 'ok';
          const last = st.lastPush ? new Date(st.lastPush).toLocaleTimeString('hi-IN') : '—';
          html += '<div class="card" style="padding:12px 14px">' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px">' +
            '<span style="font-weight:700;color:#2e4a3b">डेटा सेव:</span>' +
            '<span class="chip" style="background:' + (fbOk ? '#e7f2ea' : (fb.on ? '#fdf4e0' : '#fdeeee')) + ';color:' + (fbOk ? '#2e6a4a' : (fb.on ? '#8a5a2b' : '#b23a2e')) + '">' +
            (fbOk ? '✓ Firebase में सेव हो रहा है' : (fb.on ? 'Firebase जुड़ रहा है…' : 'Firebase बंद')) + '</span>' +
            (function () {
              const sb = st.supabase || {};
              const sbOk = sb.on && sb.state === 'ok';
              return '<span class="chip" style="background:' + (sbOk ? '#e7f2ea' : '#f3ead6') + ';color:' + (sbOk ? '#2e6a4a' : '#6b5a48') + '">' +
                (sbOk ? '✓ Supabase में सेव' : 'Supabase: ' + (sb.on ? TW.esc(sb.msg || 'जुड़ रहा है…') : 'बंद')) + '</span>';
            })() +
            '<span class="chip" style="background:#f3ead6;color:#6b5a48">आख़िरी सेव: ' + last + '</span>' +

            '</div></div>';
        }
      } catch (e) {}

      /* --- पीक सीज़न बैनर (उत्तर बिहार: अक्टू.–नव. सबसे व्यस्त) --- */
      const mo = new Date().getMonth() + 1;
      if (mo >= 10 && mo <= 11) {
        html += '<div class="peak-banner"><span class="pb-ic">🔥</span><span><b>बुकी हुई — अक्टूबर–नवंबर!</b> ' +
          'धान की कटाई + दंवरी/थ्रेशर + रबी की बुवाई एक साथ चलती है, इसलिए काम पहले से तय कर लें और पैसे जल्दी ले लें।</span></div>';
      }

      /* --- demo notice --- */
      if (TW.db.settings && TW.db.settings.demo) {
        html += '<div class="note-box" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:space-between">' +
          '<span>👋 यह <b>नमूना डेटा</b> है — ऐप कैसे दिखता है यह देखने के लिए। असली हिसाब शुरू करें तो इसे हटा दें।</span>' +
          '<button class="btn btn-sm" data-act="clear-demo">' + U.svg('trash') + 'नमूना डेटा हटाएँ</button></div>';
      }

      /* --- stat tiles --- */
      html += '<div class="grid g-4">';
      html += '<div class="stat gold"><div class="stat-k">' + U.svg('rupee') + 'आज का बिल</div><div class="stat-v" data-count="' + todayBilled + '">₹' + todayBilled.toLocaleString('en-IN') + '</div><div class="stat-d">' + todayEntries.length + ' काम आज</div></div>';
      html += '<div class="stat good"><div class="stat-k">' + U.svg('check') + 'आज जमा हुआ</div><div class="stat-v" data-count="' + todayPaid + '">₹' + todayPaid.toLocaleString('en-IN') + '</div><div class="stat-d">नगद + ऑनलाइन</div></div>';
      html += '<div class="stat warn"><div class="stat-k">' + U.svg('alert') + 'आज का बकाया</div><div class="stat-v" data-count="' + todayPending + '">₹' + todayPending.toLocaleString('en-IN') + '</div><div class="stat-d">जमा नहीं हुआ</div></div>';
      html += '<div class="stat indigo"><div class="stat-k">' + U.svg('money') + 'कुल बकाया (सब)</div><div class="stat-v" data-count="' + allPending + '">₹' + allPending.toLocaleString('en-IN') + '</div><div class="stat-d">कुल बिल ₹' + allBilled.toLocaleString('en-IN') + '</div></div>';
      html += '</div>';

      /* --- quick actions --- */
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('sparkle') + 'तुरंत काम</div></div><div class="row">';
      const qa = [
        ['khata', 'khata', 'किसान खाता'],
        ['slip', 'file', 'रसीद / फर्दा'], ['hisab', 'hisab', 'सीजन हिसाब'],
        ['diesel', 'fuel', 'डीजल व खर्चा'], ['driver', 'user', 'ड्राइवर'],
        ['calculator', 'calc', 'रेट कैलकुलेटर']
      ];
      qa.forEach((q) => { html += '<button class="btn btn-sm" data-act="' + q[0] + '">' + U.svg(q[1]) + q[2] + '</button>'; });
      html += '</div></div>';

      /* --- charts --- */
      html += '<div class="grid g-2-1">';
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('chart') + 'सीजन के हिसाब से कमाई व खर्चा</div><div class="card-sub">3D व्यू</div></div>' +
        '<div class="chart-box"><canvas id="chSeason"></canvas></div>' +
        '<div class="chart-legend"><span><i style="background:#2e4a3b"></i>कुल बिल</span><span><i style="background:#d8a441"></i>कुल जमा</span><span><i style="background:#b23a2e"></i>खर्चा</span></div></div>';
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('wheat') + 'फसल-वार अलग हिसाब</div></div>' +
        '<div class="chart-box" style="position:relative"><canvas id="chCrop" height="220"></canvas>' +
        '<div class="chart-center"><div style="text-align:center"><span id="cropTotal">' + TW.money(pl.billed) + '</span><small>' + TW.esc(season.label) + '</small></div></div></div>' +
        '<div class="chart-legend">' + crops.slice(0, 6).map((c) => '<span><i style="background:' + c.color + '"></i>' + TW.esc(c.label) + ' ' + TW.moneyShort(c.value) + '</span>').join('') + '</div></div>';
      html += '</div>';

      /* --- season P&L mini --- */
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('scale') + 'सीजन मुनाफ़ा और बचत — ' + TW.esc(season.label) + '</div>' +
        '<button class="btn btn-sm" data-act="hisab">पूरा हिसाब</button></div>';
      html += '<div class="grid g-4">' +
        statTile('कुल बिल (बिल किया)', pl.billed, pl.entries.length + ' काम', 'gold', 'rupee') +
        statTile('कुल वसूली', pl.paid, 'नगद + ऑनलाइन', 'good', 'check') +
        statTile('मार्केट में फंसा', pl.pending, 'अभी लेना है', 'warn', 'alert') +
        statTile('सीजन का खर्चा', pl.expenses, 'डीजल ' + TW.money(pl.diesel) + ' · पगार ' + TW.money(pl.salary) + ' · रिपेयर ' + TW.money(pl.maint), 'indigo', 'wrench') +
        '</div>';
      html += '<div class="divider"></div>';
      html += '<div class="calc-line"><span>सीजन का असली शुद्ध बचत (जमा − खर्चा)</span><span class="big ' + (pl.net >= 0 ? 'pos' : 'neg') + '">' + TW.money(pl.net) + '</span></div>';
      html += '</div>';

      /* --- today diary --- */
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('diary') + 'आज की डायरी (' + todayEntries.length + ')</div>' +
        '<button class="btn btn-sm" data-act="diary">पूरी डायरी</button></div>';
      if (!todayEntries.length) {
        html += '<div class="empty"><div class="e-ic">' + U.svg('diary') + '</div><h4>आज अभी कोई एंट्री नहीं</h4>' +
          '<p>माइक बटन दबाकर बोलिए — जैसे “रामजी यादव का जीनपुर टोला दस टीना जुताई दर सौ रुपया” — सिस्टम अपने आप भर देगा।</p></div>';
      } else {
        html += '<div class="diary">' + todayEntries.map((e) => entryRow(e)).join('') + '</div>';
      }
      html += '</div>';

      /* --- pending --- */
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('bell') + 'पैसे लगने वाले किसान</div>' +
        '<button class="btn btn-sm" data-act="hisab">सब देखें</button></div>';
      if (!pend.length) html += '<div class="note-box">🎉 कोई बकाया नहीं — सारे हिसाब चुक गए।</div>';
      else {
        html += '<div class="stack" style="gap:9px">' + pend.map((p) => {
          const f = TW.farmerById(p.farmerId);
          return '<div class="farmer-card" data-open-farmer="' + p.farmerId + '" style="cursor:default">' +
            '<div class="fc-av">' + TW.esc(p.name.charAt(0)) + '</div>' +
            '<div class="fc-main"><div class="fc-name">' + TW.esc(p.name) + '</div>' +
            '<div class="fc-sub">' + p.count + ' काम · सबसे पुराना ' + TW.fmtDateShort(p.oldest) + '</div></div>' +
            '<div class="fc-amt"><b>' + TW.money(p.pending) + '</b><span>बकाया</span></div>' +
            '<button class="btn btn-sm btn-green" data-remind="' + p.farmerId + '">' + U.svg('whatsapp') + 'याद दिलाएँ</button>' +
            '</div>';
        }).join('') + '</div>';
      }
      html += '</div>';

      /* --- driver + diesel quick --- */
      html += '<div class="grid g-2">';
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('user') + 'ड्राइवर पगार (महीना)</div>' +
        '<button class="btn btn-sm" data-act="driver">ड्राइवर</button></div>' +
        TW.db.drivers.map((d) => {
          const at = TW.db.attendance.filter((a) => a.driverId === d.id && a.status === 'present' && TW.monthKey(a.date) === monthKey).length;
          return '<div class="kv"><span>' + TW.esc(d.name) + ' <span class="tag gray">इस महीने ' + at + ' दिन</span></span><b>' + TW.money(d.salary) + '</b></div>';
        }).join('') +
        '<div class="divider"></div><div class="kv"><span class="muted">इस महीने का डीजल खर्च</span><b class="neg">' + TW.money(monthDiesel) + '</b></div>' +
        '<div class="kv"><span class="muted">सीजन का कुल डीजल</span><b class="neg">' + TW.money(pl.diesel) + ' (' + pl.litres + ' ली.)</b></div>';
      html += '</div>';
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('tractor') + 'ट्रैक्टर व इम्प्लीमेंट</div>' +
        '<button class="btn btn-sm" data-act="calculator">रेट देखें</button></div>' +
        TW.IMPLEMENTS.map((im) => {
          const rate = TW.db.rates[im.id] || im.rates;
          const u = (im.units || [''])[0];
          return '<div class="kv"><span>' + TW.esc(im.name) + '</span><b>' + TW.money(rate[u]) + '/' + u + '</b></div>';
        }).join('');
      html += '</div></div>';

      html += '</div>';
      return html;
    },
    mount: function (root) {
      const season = TW.activeSeason();
      const series = TW.seasonSeries().slice(-6);
      if (series.length) {
        TW.charts.bar3D(document.getElementById('chSeason'), {
          labels: series.map((s) => s.label),
          series: [
            { name: 'कुल बिल', color: '#2e4a3b', values: series.map((s) => s.billed) },
            { name: 'कुल जमा', color: '#d8a441', values: series.map((s) => s.paid) },
            { name: 'खर्चा', color: '#b23a2e', values: series.map((s) => s.expenses) }
          ]
        });
      }
      const crops = TW.groupSum(TW.db.entries.filter((e) => e.seasonId === season.id), 'crop')
        .map((c, i) => ({ label: c.label, value: c.value, color: ['#2e4a3b', '#d8a441', '#a87038', '#b23a2e', '#2f4257', '#3f6b52'][i % 6] }));
      if (document.getElementById('chCrop')) {
        TW.charts.donut(document.getElementById('chCrop'), { items: crops });
        const el = document.getElementById('cropTotal');
        if (el) U.countTo(el, TW.seasonPL(season.id).billed, { format: (v) => TW.money(v) });
      }
      // animated counters
      root.querySelectorAll('[data-count]').forEach((el) => {
        const v = TW.num(el.dataset.count);
        U.countTo(el, v, { prefix: '₹', format: (x) => Math.round(x).toLocaleString('en-IN') });
      });
      bindCommon(root);
    }
  };

  /* ---------------------------------------------------------
     entry row (used in diary + home)
     --------------------------------------------------------- */
  function entryRow(e, i, list) {
    const pend = e.amount - e.paid;
    const prev = (list && list[i - 1]) ? list[i - 1] : null;
    const next = (list && list[i + 1]) ? list[i + 1] : null;
    let tags = '<span class="tag crop">' + TW.esc(e.crop || '—') + '</span>' +
      '<span class="tag green">' + TW.esc(e.implName || '') + '</span>' +
      '<span class="tag">' + e.qty + ' ' + TW.esc(e.unit) + ' × ' + TW.money(e.rate) + '</span>' +
      (e.fieldName ? '<span class="tag gray">' + TW.esc(e.fieldName) + '</span>' : '');
    if (pend > 0.5) tags += '<span class="tag red">बकाया ' + TW.money(pend) + '</span>';
    else tags += '<span class="tag green">पूरा जमा</span>';
    if (prev) tags += '<span class="proof-chip">पहले: ' + TW.esc(TW.farmerName(prev.farmerId)) + '</span>';
    if (next) tags += '<span class="proof-chip">बाद: ' + TW.esc(TW.farmerName(next.farmerId)) + '</span>';

    return '<div class="diary-entry" data-entry="' + e.id + '">' +
      '<div class="de-main">' +
        '<div class="de-name">' + TW.esc(TW.farmerName(e.farmerId)) +
        '<span class="seq-badge">क्रम #' + e.seq + '</span>' +
        '<span class="lock-badge">' + U.svg('lock') + 'डायरी में लॉक</span></div>' +
        '<div class="de-desc">' + TW.fmtDateFull(e.date) + ' (' + TW.fmtDay(e.date) + ') · ' + TW.fmtTime(e.time) + ' · ' + TW.esc(e.fieldName || '') + '</div>' +
        '<div class="de-tags">' + tags + '</div>' +
      '</div>' +
      '<div class="de-amt">' + TW.money(e.amount) + '<small>जमा ' + TW.money(e.paid) + '</small>' +
        '<div class="row" style="justify-content:flex-end;gap:6px;margin-top:6px">' +
        '<button class="btn btn-sm" data-slip="' + e.id + '">' + U.svg('file') + 'रसीद</button>' +
        '<button class="btn btn-sm" data-wa-entry="' + e.id + '">' + U.svg('whatsapp') + 'भेजें</button>' +
        '</div></div>' +
    '</div>';
  }
  V.entryRow = entryRow;

  /* =============================================================
     DIARY — chronological audit trail
     ============================================================= */
  V.diary = {
    render: function () {
      const q = (V.diary.q || '').trim().toLowerCase();
      const crop = V.diary.crop || 'all';
      const list = TW.db.entries.slice().sort(TW.sortEntries).filter((e) => {
        if (crop !== 'all' && e.crop !== crop) return false;
        if (!q) return true;
        const f = TW.farmerName(e.farmerId).toLowerCase();
        return f.indexOf(q) >= 0 || (e.fieldName || '').toLowerCase().indexOf(q) >= 0 ||
          (e.implName || '').toLowerCase().indexOf(q) >= 0 || String(e.seq) === q;
      });
      const byDay = {};
      list.forEach((e) => { (byDay[e.date] = byDay[e.date] || []).push(e); });
      const allDays = Object.keys(byDay).sort().reverse();
      /* बहुत सारी एंट्री हो तो DOM भारी हो जाता है (रैग) — इसलिए दिन-दिन के हिसाब से
         पेजिंग: पहले 8 दिन, फिर "और दिखाएँ" दबाने पर और */
      const PAGE = 8;
      const want = Math.max(PAGE, Number(V.diary.more) || PAGE);
      const days = allDays.slice(0, want);

      let html = '<div class="view stack">';
      html += head('क्रोनोलॉजिकल डायरी', 'हर एंट्री तारीख + क्रम के हिसाब से लॉक — 6 महीने बाद भी सबूत मौजूद',
        '<button class="btn btn-primary" data-act="new-work">' + U.svg('plus') + 'नया काम</button>');

      html += '<div class="card"><div class="row" style="gap:12px">' +
        '<div class="search-wrap">' + U.svg('search') + '<input class="input" id="diarySearch" placeholder="किसान / खेत / काम / क्रम नं. खोजें" value="' + TW.esc(V.diary.q || '') + '"></div>' +
        '<div class="chip-row">' + ['all'].concat(TW.CROPS).map((c) =>
          '<button class="chip' + (crop === c ? ' active' : '') + '" data-crop="' + c + '">' + (c === 'all' ? 'सभी फसल' : c) + '</button>').join('') +
        '</div></div>' +
        '<div class="note-box" style="margin-top:12px">🔒 डायरी का क्रम नहीं बदल सकता — हर एंट्री के साथ “पहले / बाद” का सबूत दिखता है। किसी का नाम ऊपर या नीचे लिखा था, यह साफ़ दिखेगा।</div>' +
        '</div>';

      if (!days.length) {
        html += '<div class="empty"><div class="e-ic">' + U.svg('diary') + '</div><h4>कोई एंट्री नहीं मिली</h4><p>खोज बदलें या नया काम दर्ज करें।</p></div>';
      } else {
        html += '<div class="diary">';
        days.forEach((d) => {
          const rows = byDay[d];
          const billed = TW.sum(rows, (e) => e.amount);
          html += '<div class="day-block">' +
            '<div class="day-head"><span class="day-dot"></span>' +
            '<div><div class="day-title">' + (TW.relDate(d) ? TW.relDate(d) + ' · ' : '') + TW.fmtDate(d) + '</div>' +
            '<div class="day-meta">' + TW.fmtDay(d) + ' · ' + rows.length + ' काम · ' + TW.money(billed) + '</div></div></div>';
          rows.forEach((e, i) => { html += entryRow(e, i, rows); });
          html += '</div>';
        });
        if (allDays.length > days.length) {
          html += '<div class="row center mt" style="margin:14px 0 4px">' +
            '<button class="btn" id="diaryMore">और ' + (allDays.length - days.length) + ' दिन दिखाएँ</button></div>';
        } else if (allDays.length > PAGE) {
          html += '<div class="row center mt" style="margin:14px 0 4px">' +
            '<button class="btn btn-ghost" id="diaryLess">ऊपर दिखाएँ (कम करें)</button></div>';
        }
        html += '</div>';
      }
      html += '</div>';
      return html;
    },
    mount: function (root) {
      const s = document.getElementById('diarySearch');
      if (s) {
        let tm;
        s.addEventListener('input', () => {
          clearTimeout(tm);
          tm = setTimeout(() => { V.diary.q = s.value; V.diary.more = 8; TW.app.refresh(); setTimeout(() => { const el = document.getElementById('diarySearch'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 30); }, 320);
        });
      }
      root.querySelectorAll('[data-crop]').forEach((b) => b.addEventListener('click', () => { V.diary.crop = b.dataset.crop; V.diary.more = 8; TW.app.refresh(); }));
      const more = document.getElementById('diaryMore');
      if (more) more.addEventListener('click', () => { V.diary.more = (Number(V.diary.more) || 8) + 8; TW.app.refresh(); });
      const less = document.getElementById('diaryLess');
      if (less) less.addEventListener('click', () => { V.diary.more = 8; TW.app.refresh(); });
      bindCommon(root);
    }
  };

  /* =============================================================
     NEW WORK — voice first
     ============================================================= */
  const F = { date: '', farmer: '', field: '', area: '', crop: '', implId: '', unit: '', qty: '', rate: '', paid: '', mode: 'cash', driver: '', note: '', voice: '' };

  /* मिथिला की इकाइयों का असली मतलब */
  function unitHint(u) {
    if (u === 'ढाला') return 'ढाला = बोझा — बिहार की सरकारी मजदूरी की इकाई (काटी फसल के 10 में से 1 बोझा)। दंवरी/थ्रेशर की दर ₹500 प्रति ढाला।';
    if (u === 'कट्ठा') return 'उत्तर बिहार में 1 एकड़ ≈ 20–22 कट्ठा (जिले के हिसाब से बदलता है)।';
    if (u === 'टीना') return 'टीना = टिन का पात्र (लगभग 15–20 किलो अनाज)।';
    if (u === 'बेर') return 'बेर = कटा हुआ एक बोझा (लगभग 10 किलो)।';
    if (u === 'एकड़') return 'रकबा एकड़ में — मिथिला में ज़्यादातर कट्ठा-आधारित रकबा होता है।';
    return '';
  }

  V.newWork = {
    render: function () {
      if (!F.date) F.date = TW.today();
      if (!F.implId || !TW.IMPLEMENTS.some((i) => i.id === F.implId)) F.implId = (TW.IMPLEMENTS[0] || {}).id || 'jutaai';
      if (!F.crop) F.crop = 'धान';
      const impl = TW.IMPLEMENTS.find((i) => i.id === F.implId) || TW.IMPLEMENTS[0];
      const rates = TW.db.rates[F.implId] || impl.rates || {};
      const mult = TW.db.region.multiplier || 1;
      if (!F.unit || !impl.units.includes(F.unit)) F.unit = impl.units[0];
      if (!F.rate) F.rate = Math.round((rates[F.unit] || 0) * mult);
      if (!F.driver && TW.db.drivers[0]) F.driver = TW.db.drivers[0].id;
      const amount = TW.num(F.qty) * TW.num(F.rate);
      const paid = F.mode === 'pending' ? 0 : TW.num(F.paid);

      let html = '<div class="view stack">';
      html += head('नया काम दर्ज करें', 'भरा हुआ फ़ॉर्म — एक बार में सेव हो जाएगा');



      /* form */
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('edit') + 'काम का विवरण</div>' +
        '<div class="card-sub">भरा हुआ फ़ॉर्म · आप बदल भी सकते हैं</div></div>' +
        '<div class="grid g-2">' +
        field('तारीख', '<input class="input" type="date" id="fDate" value="' + F.date + '">') +
        field('समय', '<input class="input" type="time" id="fTime" value="' + (F.time || TW.nowTime()) + '">') +
        field('किसान का नाम', '<input class="input" id="fFarmer" list="farmerList" placeholder="नाम बोलिए या लिखिए" value="' + TW.esc(F.farmer) + '">' +
          '<datalist id="farmerList">' + TW.db.farmers.map((f) => '<option value="' + TW.esc(f.name) + '">' + TW.esc(f.village || '') + '</option>').join('') + '</datalist>' +
          '<span class="hint">नया नाम होगा तो खाता अपने आप बन जाएगा</span>') +
        field('खेती का नाम (टोला/खेत)', '<input class="input" id="fField" placeholder="जीनपुर टोला" value="' + TW.esc(F.field) + '">') +
        field('खेती का रकबा (एकड़)', '<input class="input" type="number" id="fArea" step="0.25" placeholder="12" value="' + TW.esc(F.area) + '">') +
        field('फसल', '<select class="select" id="fCrop">' + TW.CROPS.map((c) => '<option' + (c === F.crop ? ' selected' : '') + '>' + c + '</option>').join('') + '</select>') +
        field('काम / इम्प्लीमेंट', '<select class="select" id="fImpl">' + TW.IMPLEMENTS.map((i) => '<option value="' + i.id + '"' + (i.id === F.implId ? ' selected' : '') + '>' + TW.esc(i.name) + '</option>').join('') + '</select>') +
        '</div>' +
        '<div class="divider"></div>' +
        '<div class="field"><label>माप (यूनिट) — टीना / ढाला / कट्ठा</label><div class="unit-toggle" id="unitToggle">' +
        impl.units.map((u) => '<button class="unit-btn' + (u === F.unit ? ' active' : '') + '" data-unit="' + u + '">' + u + '</button>').join('') +
        '</div><span class="hint">यहाँ घंटा नहीं — स्थानीय माप (टीना/आदमी/कट्ठा) से हिसाब होता है</span></div>' +
        '<div class="grid g-2 mt">' +
        field('कितना माप', '<input class="input" type="number" id="fQty" step="0.5" placeholder="10" value="' + TW.esc(F.qty) + '">') +
        field('दर (₹ प्रति माप)', '<input class="input" type="number" id="fRate" step="5" placeholder="120" value="' + TW.esc(F.rate) + '">') +
        '</div>' +
        '<div id="unitHint" class="note-box" style="margin-top:8px;font-size:11.5px">' + unitHint(F.unit) + '</div>' +
        '<div class="calc-line mt"><span>इस बार का बिल = <span id="calcQty">' + (F.qty || 0) + '</span> ' + TW.esc(F.unit || '') + ' × ₹<span id="calcRate">' + (F.rate || 0) + '</span></span><span class="big">₹' + amount.toLocaleString('en-IN') + '</span></div>' +
        '<div class="divider"></div>' +
        '<div class="field"><label>जमा / बकाया</label><div class="unit-toggle" id="modeToggle">' +
        '<button class="unit-btn' + (F.mode === 'cash' ? ' active' : '') + '" data-mode="cash">नगद दिया</button>' +
        '<button class="unit-btn' + (F.mode === 'upi' ? ' active' : '') + '" data-mode="upi">ऑनलाइन / UPI</button>' +
        '<button class="unit-btn' + (F.mode === 'pending' ? ' active' : '') + '" data-mode="pending">अभी बकाया</button>' +
        '</div></div>' +
        '<div class="grid g-2 mt">' +
        field('जमा की रकम (₹)', '<input class="input" type="number" id="fPaid" step="10" placeholder="0" value="' + TW.esc(F.paid) + '">' +
          (F.mode === 'pending' ? '<span class="hint">बकाया रखा जाएगा</span>' : '')) +
        field('ड्राइवर', TW.db.drivers.length
          ? '<select class="select" id="fDriver">' + TW.db.drivers.map((d) => '<option value="' + d.id + '"' + (d.id === F.driver ? ' selected' : '') + '>' + TW.esc(d.name) + '</option>').join('') + '</select>'
          : '<div class="note-box" style="font-size:12px">कोई ड्राइवर नहीं — ड्राइवर जोड़ने के लिए <b>ड्राइवर</b> स्क्रीन खोलें।</div>') +
        '</div>' +
        '<div class="field mt">' + field('नोट (खेत की हालत, काम की खास बात)', '<textarea class="textarea" id="fNote" placeholder="जैसे: खेत में पथर ज़्यादा था, दोबारा आना पड़ेगा">' + TW.esc(F.note) + '</textarea>') + '</div>' +
        '<div class="row mt" style="gap:10px">' +
        '<button class="btn btn-primary" id="btnSave">' + U.svg('check') + 'खाते में सुरक्षित करें</button>' +
        '<button class="btn" id="btnSaveSlip">' + U.svg('file') + 'सेव करके रसीद बनाएँ</button>' +
        '<button class="btn btn-ghost" id="btnResetF">' + U.svg('refresh') + 'फिर से</button>' +
        '</div>' +
        '</div>';
      html += '</div>';
      return html;
    },
    mount: function (root) {
      const g = (id) => document.getElementById(id);
      const impl = TW.IMPLEMENTS.find((i) => i.id === F.implId);
      const rates = TW.db.rates[F.implId] || impl.rates;

      /* unit buttons */
      root.querySelectorAll('[data-unit]').forEach((b) => b.addEventListener('click', () => {
        F.unit = b.dataset.unit;
        const uh = document.getElementById('unitHint');
        if (uh) { uh.innerHTML = unitHint(F.unit); uh.style.display = F.unit ? '' : 'none'; }
        F.rate = Math.round((rates[F.unit] || 0) * (TW.db.region.multiplier || 1));
        TW.app.refresh();
      }));
      root.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { F.mode = b.dataset.mode; TW.app.refresh(); }));

      g('fDate').addEventListener('change', (e) => { F.date = e.target.value; });
      if (g('fTime')) g('fTime').addEventListener('change', (e) => { F.time = e.target.value; });
      g('fFarmer').addEventListener('input', (e) => { F.farmer = e.target.value; });
      g('fField').addEventListener('input', (e) => { F.field = e.target.value; });
      g('fArea').addEventListener('input', (e) => { F.area = e.target.value; });
      g('fCrop').addEventListener('change', (e) => { F.crop = e.target.value; });
      g('fImpl').addEventListener('change', (e) => {
        F.implId = e.target.value;
        const im = TW.IMPLEMENTS.find((x) => x.id === F.implId);
        F.unit = im.units[0];
        F.rate = Math.round((TW.db.rates[F.implId][F.unit] || 0) * (TW.db.region.multiplier || 1));
        TW.app.refresh();
      });
      g('fQty').addEventListener('input', (e) => { F.qty = e.target.value; recalc(); });
      g('fRate').addEventListener('input', (e) => { F.rate = e.target.value; recalc(); });
      g('fPaid').addEventListener('input', (e) => { F.paid = e.target.value; });
      /* ड्राइवर न हो तो यह सिलेक्ट नहीं बनता — तो सुनने वाला भी नहीं (पहले यहीं टूटता था) */
      const fdrv = g('fDriver');
      if (fdrv) fdrv.addEventListener('change', (e) => { F.driver = e.target.value; });
      g('fNote').addEventListener('input', (e) => { F.note = e.target.value; });

      function recalc() {
        const q = g('fQty'), r = g('fRate');
        const a = TW.num(q.value) * TW.num(r.value);
        const cq = g('calcQty'), cr = g('calcRate');
        if (cq) cq.textContent = q.value || 0;
        if (cr) cr.textContent = r.value || 0;
        const big = document.querySelector('.calc-line .big');
        if (big) big.textContent = TW.money(a);
      }

      /* save */
      g('btnSave').addEventListener('click', () => saveEntry(false));
      g('btnSaveSlip').addEventListener('click', () => saveEntry(true));
      g('btnResetF').addEventListener('click', () => {
        F.farmer = F.field = F.area = F.qty = F.rate = F.paid = F.note = F.voice = F.time = '';
        TW.app.refresh();
      });

      function saveEntry(makeSlip) {
        if (!F.farmer.trim()) { U.toast('किसान का नाम बोलिए या लिखिए', 'err'); return; }
        const amount = TW.num(F.qty) * TW.num(F.rate);
        if (!amount) { U.toast('माप और दर भरिए', 'err'); return; }
        const res = TW.ensureFarmer(F.farmer.trim(), '');
        const fl = TW.ensureField(res.farmer.id, F.field.trim() || 'मुख्य खेत', F.area);
        const season = TW.seasonForDate(F.date || TW.today(), F.crop || null);
        const implObj = TW.IMPLEMENTS.find((i) => i.id === F.implId);
        const paid = F.mode === 'pending' ? 0 : Math.min(amount, TW.num(F.paid));
        const e = TW.addEntry({
          date: F.date || TW.today(), time: F.time || TW.nowTime(),
          farmerId: res.farmer.id, fieldId: fl.id, fieldName: fl.name,
          crop: F.crop, seasonId: season ? season.id : null,
          implId: F.implId, implName: implObj.name, unit: F.unit, qty: TW.num(F.qty), rate: TW.num(F.rate),
          amount, paid, mode: F.mode === 'pending' ? 'pending' : F.mode,
          driverId: F.driver || (TW.db.drivers[0] ? TW.db.drivers[0].id : ''),
          note: F.note, voice: F.voice
        });
        if (res.created) U.toast('नया किसान खाता बन गया: ' + res.farmer.name, 'info');
        const btn = document.getElementById('btnSave');
        const r = btn.getBoundingClientRect();
        U.checkPop(r.left + r.width / 2, r.top + r.height / 2);
        U.confetti(r.left + r.width / 2, r.top, 36);
        U.toast('काम सुरक्षित हो गया ✅ क्रम #' + e.seq, 'ok');
        if (makeSlip) {
          TW.app.go('new');
          setTimeout(() => TW.views.slipModal(e.id), 260);
        }
        F.farmer = F.field = F.area = F.qty = F.rate = F.paid = F.note = F.voice = F.time = '';
        TW.app.refresh();
      }

      bindCommon(root);
    }
  };

  /* =============================================================
     KISAN KHATA — list + profile
     ============================================================= */
  /* हर सीजन का हिसाब — एक लाइन में (खाता कार्ड के अंदर) */
  const seasonBlock = (seasons) => {
    if (!seasons.length) return '';
    return '<div class="fc-seasons">' + seasons.map((s) =>
      '<div class="fs-row"><span class="fs-l">' + TW.esc(String(s.label).replace(' सीजन ', ' ')) + '</span>' +
      '<span class="fs-v">बिल ' + TW.money(s.billed) + '</span>' +
      '<span class="fs-v">मिला ' + TW.money(s.paid) + '</span>' +
      '<span class="fs-v ' + (s.pending > 0.5 ? 'neg' : 'pos') + '">बकाया ' + TW.money(s.pending) + '</span></div>').join('') + '</div>';
  };

  V.khata = {
    render: function () {
      const q = (V.khata.q || '').trim().toLowerCase();
      /* ── एक नाम = एक खाता: सारे सीजन एक साथ, हर सीजन का अलग हिसाब ── */
      const groups = {};
      (TW.db.farmers || []).forEach((f) => {
        if (f.archived) return;                       /* हटाए गए — यहाँ नहीं दिखेंगे */
        const key = TW.normName(f.name);
        (groups[key] = groups[key] || []).push(f);
      });
      const rows = Object.keys(groups).map((key) => {
        const fs = groups[key];
        const ids = fs.map((f) => f.id);
        const st = TW.farmerStats(ids, 'all');
        const di = TW.doneInfo(fs[0].id);
        const hay = fs.map((f) => (f.name || '') + ' ' + (f.phone || '') + ' ' + (f.village || '')).join(' ').toLowerCase();
        return {
          key: key, name: fs[0].name, ids: ids, f: fs[0], fs: fs, st: st,
          seasons: TW.farmerSeasonRows(ids), done: di.done, doneAt: di.doneAt, hay: hay
        };
      }).filter((x) => !q || x.hay.indexOf(q) >= 0);

      const active = rows.filter((r) => !r.done).sort((a, b) => {
        if (V.khata.sort === 'name') return a.name.localeCompare(b.name);
        return b.st.pending - a.st.pending || a.name.localeCompare(b.name);
      });
      const complete = rows.filter((r) => r.done).sort((a, b) => ((a.doneAt || '') < (b.doneAt || '') ? 1 : -1));
      const archived = (TW.db.farmers || []).filter((f) => f.archived);

      let html = '<div class="view stack">';
      html += head('किसान खाता', active.length + ' चालू खाता' + (complete.length ? ' · ' + complete.length + ' पूरे हिसाब' : '') + ' · कुल बकाया ' + TW.money(TW.sum(TW.db.entries, (e) => e.amount - e.paid)),
        '<button class="btn btn-primary" data-act="new-farmer">' + U.svg('plus') + 'नया किसान</button>');
      html += '<div class="card"><div class="row">' +
        '<div class="search-wrap">' + U.svg('search') + '<input class="input" id="khataSearch" placeholder="किसान का नाम, मोबाइल या गाँव खोजें" value="' + TW.esc(V.khata.q || '') + '"></div>' +
        '<button class="btn btn-sm" data-act="sort-balance">' + U.svg('scale') + 'बकाये के हिसाब से</button>' +
        '<button class="btn btn-sm" data-act="sort-name">' + U.svg('list') + 'नाम के हिसाब से</button>' +
        '</div></div>';

      if (!active.length && !complete.length) {
        html += '<div class="empty"><div class="e-ic">' + U.svg('users') + '</div><h4>कोई किसान नहीं मिला</h4><p>नया किसान जोड़ें या सर्च बदलें।</p></div>';
      }

      if (active.length) {
        html += '<div class="grid g-3">' + active.map((x) => {
          const fl = TW.fieldsOf(x.ids);
          return '<div class="farmer-card" data-open-farmer="' + x.f.id + '" role="button" tabindex="0">' +
            '<div class="fc-av">' + TW.esc(x.name.charAt(0)) + '</div>' +
            '<div class="fc-main"><div class="fc-name">' + TW.esc(x.name) + '</div>' +
            '<div class="fc-sub">' + TW.esc(x.f.village || '—') + ' · ' + fl.length + ' खेत · ' + x.st.count + ' काम' +
            (x.fs.length > 1 ? ' · ' + x.fs.length + ' खाते' : '') + '</div>' +
            '<div class="fc-sub">कुल बिल ' + TW.money(x.st.billed) + ' · जमा ' + TW.money(x.st.paid) + '</div>' +
            seasonBlock(x.seasons) +
            '<button type="button" class="btn btn-sm btn-red farmer-delete-link" data-act="farmer-del" data-id="' + x.f.id + '" title="किसान और linked डेटा हमेशा के लिए मिटाएँ">' +
              U.svg('trash') + 'हमेशा मिटाएँ</button>' +
            '</div>' +
            '<div class="fc-amt' + (x.st.pending <= 0.5 ? ' clear' : '') + '"><b>' + TW.money(x.st.pending) + '</b><span>' + (x.st.pending > 0.5 ? 'बकाया' : 'चुक गया') + '</span></div>' +
            '</div>';
        }).join('') + '</div>';
      }

      /* ── ✅ पूरे हिसाब (टिक वाले) ── */
      if (complete.length) {
        html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('check') + '✅ पूरे हिसाब (' + complete.length + ')</div>' +
          '<div class="card-sub">जिसका हिसाब पूरा हो गया — यहाँ से हटाया भी जा सकता है</div></div>' +
          '<div class="stack" style="gap:7px">' + complete.map((x) =>
            '<div class="kv done-kv"><span><b>' + TW.esc(x.name) + '</b> <span class="tag green">हिसाब पूरा</span>' +
            '<small style="color:var(--ink-3)"> · ' + TW.esc(x.doneAt ? TW.fmtDateFull(x.doneAt) : '') + '</small>' +
            ' · बिल ' + TW.money(x.st.billed) + '</span>' +
            '<span class="row farmer-row-actions" style="gap:6px">' +
            '<button class="btn btn-sm" data-act="farmer-open" data-id="' + x.f.id + '">खोलें</button>' +
            '<button class="btn btn-sm btn-green" data-act="farmer-clear" data-id="' + x.f.id + '">' + U.svg('check') + 'हिसाब क्लियर करो</button>' +
            '<button class="btn btn-sm btn-red" data-act="farmer-del" data-id="' + x.f.id + '">' + U.svg('trash') + 'मिटाएँ</button>' +
            '</span></div>').join('') + '</div></div>';
      }

      /* ── ✅ हिसाब क्लियर (बंद हुए खाते — खेत भी खाली) ── */
      const cleared = TW.clearedList ? TW.clearedList() : [];
      if (cleared.length) {
        html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('check') + '✅ हिसाब क्लियर (' + cleared.length + ')</div>' +
          '<div class="card-sub">हिसाब पूरा हो गया — खाता और खेत दोनों क्लियर। चाहें तो वापस ला सकते हैं।</div></div>' +
          '<div class="stack" style="gap:7px">' + cleared.map((f) =>
            '<div class="kv" style="flex-wrap:wrap"><span><b>' + TW.esc(f.name) + '</b> <small style="color:var(--ink-3)"> · ' + TW.esc(f.village || '') + '</small>' +
            ' <span class="tag green">क्लियर</span></span>' +
            '<span class="farmer-row-actions"><button class="btn btn-sm" data-act="farmer-restore" data-id="' + f.id + '">वापस लाओ</button>' +
            '<button class="btn btn-sm btn-red" data-act="farmer-del" data-id="' + f.id + '">' + U.svg('trash') + 'हमेशा मिटाएँ</button></span></div>').join('') + '</div></div>';
      }

      /* ── हटाए गए (वापस ला सकते हैं) ── */
      if (archived.length) {
        html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('trash') + 'हटाए गए खाते (' + archived.length + ')</div>' +
          '<div class="card-sub">डेटा सर्वर पर सुरक्षित है — यहाँ से वापस ला सकते हैं</div></div>' +
          '<div class="stack" style="gap:7px">' + archived.map((f) =>
            '<div class="kv" style="flex-wrap:wrap"><span><b>' + TW.esc(f.name) + '</b> <small style="color:var(--ink-3)">' + TW.esc(f.village || '') + '</small></span>' +
            '<span class="farmer-row-actions"><button class="btn btn-sm" data-act="farmer-restore" data-id="' + f.id + '">वापस लाओ</button>' +
            '<button class="btn btn-sm btn-red" data-act="farmer-del" data-id="' + f.id + '">' + U.svg('trash') + 'हमेशा मिटाएँ</button></span></div>').join('') + '</div></div>';
      }

      html += '</div>';
      return html;
    },
    mount: function (root) {
      const s = document.getElementById('khataSearch');
      if (s) {
        let tm;
        s.addEventListener('input', () => {
          clearTimeout(tm);
          tm = setTimeout(() => { V.khata.q = s.value; TW.app.refresh(); setTimeout(() => { const el = document.getElementById('khataSearch'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 30); }, 300);
        });
      }
      root.querySelectorAll('[data-open-farmer]').forEach((el) => el.addEventListener('click', (ev) => {
        /* कार्ड के अंदर delete/open बटन दबे तो पहले कार्ड profile न खोलें */
        if (ev.target.closest && ev.target.closest('[data-act]')) return;
        TW.app.openFarmer(el.dataset.openFarmer);
      }));
      bindCommon(root);
    }
  };

  /* ---------- profile ---------- */
  V.profile = {
    render: function (id) {
      const f = TW.farmerById(id);
      if (!f) return '<div class="view"><div class="empty"><h4>खाता नहीं मिला</h4></div></div>';
      const seasonId = V.profile.season || 'all';
      /* एक नाम = एक प्रोफ़ाइल — इसी नाम वाले सारे खाते एक साथ */
      const gids = TW.sameNameIds(id);
      const di = TW.doneInfo(id);
      const seasonRows = TW.farmerSeasonRows(gids);
      const st = TW.farmerStats(gids, seasonId);
      const crops = TW.cropSplit(gids, seasonId);
      const ob = TW.openingBalance(gids, seasonId);
      const entries = st.entries.slice().reverse();
      const seasons = TW.seasonList().filter((s) => TW.entriesOf(gids).some((e) => e.seasonId === s.id));
      const series = seasons.slice().reverse().map((s) => {
        const p = TW.seasonPL(s.id);
        return { label: s.label.replace(' सीजन ', ' '), billed: p.billed, paid: p.paid, expenses: p.expenses, id: s.id };
      });
      const monthly = TW.monthSeries(8, seasonId);

      let html = '<div class="view stack">';
      /* head */
      html += '<div class="profile-head">' +
        '<div class="ph-avatar">' + TW.esc(f.name.charAt(0)) + '</div>' +
        '<div class="ph-info"><div class="ph-name">' + TW.esc(f.name) + (di.done ? ' <span class="tag green">✅ हिसाब पूरा</span>' : '') + '</div>' +
        '<div class="ph-meta"><span>' + U.svg('phone') + ' ' + TW.esc(f.phone || 'मोबाइल नहीं') + '</span>' +
        '<span>' + U.svg('pin') + ' ' + TW.esc(f.village || '—') + '</span>' +
        '<span>' + U.svg('clock') + ' खाता खुला: ' + TW.fmtDateShort(new Date(f.createdAt).toISOString().slice(0, 10)) + '</span></div></div>' +
        '<div class="ph-stats">' +
        '<div class="ph-stat"><b>' + TW.money(st.billed) + '</b><span>कुल बिल</span></div>' +
        '<div class="ph-stat"><b>' + TW.money(st.paid) + '</b><span>जमा</span></div>' +
        '<div class="ph-stat"><b style="color:#ffd9a0">' + TW.money(st.pending) + '</b><span>बकाया</span></div>' +
        '</div></div>';

      /* actions */
      html += '<div class="row">' +
        '<button class="btn btn-primary" data-act="profile-new-work" data-id="' + id + '">' + U.svg('plus') + 'नया काम जोड़ें</button>' +
        '<button class="btn" data-act="profile-pay" data-id="' + id + '">' + U.svg('money') + 'पैसा दर्ज करें</button>' +
        '<button class="btn" data-act="profile-opening" data-id="' + id + '">' + U.svg('box') + 'पुराना बकाया जोड़ें</button>' +
        '<button class="btn" data-act="profile-slip" data-id="' + id + '">' + U.svg('file') + 'रसीद बनाएँ</button>' +
        '<button class="btn" data-act="profile-image" data-id="' + id + '">' + U.svg('image') + 'इमेज भेजें</button>' +
        '<button class="btn" data-act="profile-settle" data-id="' + id + '">' + U.svg('check') + 'पूरा हिसाब चुकाएँ</button>' +
        '<button class="btn ' + (di.done ? 'btn-ghost' : 'btn-green') + '" data-act="farmer-done" data-id="' + id + '">' + U.svg('check') + (di.done ? 'फिर से चालू करें' : 'हिसाब पूरा करें ✅') + '</button>' +
        '<button class="btn btn-green" data-act="farmer-clear" data-id="' + id + '">' + U.svg('check') + 'हिसाब क्लियर करो</button>' +
        '<button class="btn btn-red" data-act="profile-close" data-id="' + id + '">' + U.svg('trash') + 'किसान मिटाएँ / खाता बंद करें</button>' +
        '</div>';

      /* हर सीजन का अलग हिसाब (एक नाम = एक प्रोफ़ाइल) */
      if (seasonRows.length) {
        html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('calendar') + 'सीजन के हिसाब से</div>' +
          '<div class="card-sub">इसी नाम के सारे सीजन एक जगह</div></div>' +
          seasonBlock(seasonRows) + '</div>';
      }

      /* दर्ज किए गए पिछला बकाया (Sheet: पिछला_बकाया) */
      const myOpen = TW.openingsOf(gids);
      if (myOpen.length) {
        html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('box') + 'पुराने सीजन का बकाया</div>' +
          '<div class="card-sub">पैसा आने पर पहले यही चुकता है</div></div>' +
          myOpen.map((o) => '<div class="kv"><span>' + TW.esc(o.crop || '—') + ' · <span class="tag gray">' + TW.esc(o.oldSeason || 'पुराना') + '</span></span>' +
            '<b class="' + (o.amount - o.paid > 0.5 ? 'neg' : 'pos') + '">' + TW.money(o.amount) +
            (o.paid > 0.5 ? ' <small style="color:var(--ink-3)">(चुका ' + TW.money(o.paid) + ')</small>' : '') + '</b></div>').join('') +
          '</div>';
      }

      /* opening balance */
      if (ob.total > 0.5) {
        html += '<div class="open-balance"><div class="ob-ic">' + U.svg('alert') + '</div>' +
          '<div><h4>पिछला बकाया (पुराने सीजन का)</h4>' +
          '<div class="ob-break">' + ob.years.map((y) => '<span class="tag red">' + TW.esc(y.label) + ' · ' + TW.money(y.amount) + '</span>').join('') + '</div>' +
          '</div><div class="ob-val">' + TW.money(ob.total) + '</div></div>';
      }

      /* season pills */
      html += '<div class="card"><div class="row" style="gap:7px">' +
        '<button class="pill' + (seasonId === 'all' ? ' active' : '') + '" data-pseason="all">सभी सीजन</button>' +
        seasons.map((s) => '<button class="pill' + (seasonId === s.id ? ' active' : '') + '" data-pseason="' + s.id + '">' + TW.esc(s.label.replace(' सीजन ', ' ')) + '</button>').join('') +
        '</div></div>';

      /* stats */
      html += '<div class="grid g-4">' +
        statTile('कुल बिल', st.billed, st.count + ' काम', 'gold', 'rupee') +
        statTile('जमा हुआ', st.paid, 'नगद + ऑनलाइन', 'good', 'check') +
        statTile('बकाया', st.pending, st.pending > 0.5 ? 'लेना है' : 'सब चुक गया', 'warn', 'alert') +
        statTile('कुल रकबा', st.area + ' एकड़', st.days + ' दिन काम', 'indigo', 'leaf') +
        '</div>';

      /* crop segregation */
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('wheat') + 'फसल-वार अलग हिसाब</div>' +
        '<div class="card-sub">हर फसल का पैसा अलग खाते में</div></div>' +
        (crops.length ? '<div class="grid g-3">' + crops.map((c) => {
          const pc = c.billed ? Math.round((c.paid / c.billed) * 100) : 0;
          return '<div class="crop-card"><div class="cc-h"><span class="cc-name">' + TW.esc(c.crop) + '</span><span class="tag crop">' + c.count + ' काम</span></div>' +
            '<div class="cc-row"><span>कुल बिल</span><b>' + TW.money(c.billed) + '</b></div>' +
            '<div class="cc-row"><span>जमा</span><b class="pos">' + TW.money(c.paid) + '</b></div>' +
            '<div class="cc-row"><span>बकाया</span><b class="' + (c.pending > 0.5 ? 'neg' : '') + '">' + TW.money(c.pending) + '</b></div>' +
            '<div class="bar"><i style="width:' + pc + '%"></i></div></div>';
        }).join('') + '</div>' : '<div class="note-box">अभी कोई एंट्री नहीं।</div>') +
        '</div>';

      /* charts */
      html += '<div class="grid g-2">';
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('chart') + 'सीजन-वार कमाई (3D)</div></div>' +
        '<div class="chart-box"><canvas id="chFarmer"></canvas></div>' +
        '<div class="chart-legend"><span><i style="background:#2e4a3b"></i>कुल बिल</span><span><i style="background:#d8a441"></i>जमा</span><span><i style="background:#b23a2e"></i>खर्चा</span></div></div>';
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('chart') + 'महीने-वार हिसाब</div></div>' +
        '<div class="chart-box"><canvas id="chMonths" height="230"></canvas></div>' +
        '<div class="chart-legend"><span><i style="background:#2e4a3b"></i>कुल बिल</span><span><i style="background:#d8a441"></i>जमा</span></div></div>';
      html += '</div>';

      /* ledger table */
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('list') + 'पूरा खाता (डायरी के क्रम में)</div>' +
        '<div class="card-sub">' + entries.length + ' एंट्री</div></div>';
      if (!entries.length) html += '<div class="note-box">अभी कोई काम दर्ज नहीं।</div>';
      else {
        html += '<div class="table-wrap"><table class="tbl"><thead><tr>' +
          '<th>क्रम</th><th>तारीख</th><th>खेती का नाम</th><th>फसल</th><th>काम</th><th>माप</th><th>दर</th><th>बिल</th><th>जमा</th><th>बकाया</th><th></th></tr></thead><tbody>';
        entries.forEach((e) => {
          const pend = e.amount - e.paid;
          html += '<tr><td><span class="seq-badge">#' + e.seq + '</span></td><td>' + TW.fmtDateFull(e.date) + '<br><span style="font-size:11px;color:#8a7864">' + TW.fmtDay(e.date) + ' · ' + TW.fmtTime(e.time) + '</span></td>' +
            '<td>' + TW.esc(e.fieldName || '—') + '</td><td><span class="tag crop">' + TW.esc(e.crop || '—') + '</span></td>' +
            '<td>' + TW.esc(e.implName || '') + '</td><td>' + e.qty + ' ' + TW.esc(e.unit) + '</td>' +
            '<td class="t-num">' + TW.money(e.rate) + '</td><td class="t-num">' + TW.money(e.amount) + '</td>' +
            '<td class="t-num pos">' + TW.money(e.paid) + '</td><td class="t-num ' + (pend > 0.5 ? 'neg' : '') + '">' + TW.money(pend) + '</td>' +
            '<td style="white-space:nowrap"><button class="btn btn-sm" data-slip="' + e.id + '">' + U.svg('file') + '</button> ' +
            '<button class="btn btn-sm" data-del-entry="' + e.id + '">' + U.svg('trash') + '</button></td></tr>';
        });
        html += '<tr class="total-row"><td colspan="7">कुल</td><td class="t-right">' + TW.money(st.billed) + '</td><td class="t-right">' + TW.money(st.paid) + '</td><td class="t-right">' + TW.money(st.pending) + '</td><td></td></tr>';
        html += '</tbody></table></div>';
      }
      html += '</div>';
      html += '</div>';
      return html;
    },
    mount: function (root) {
      const id = V.profile.current;
      const seasonId = V.profile.season || 'all';
      root.querySelectorAll('[data-pseason]').forEach((b) => b.addEventListener('click', () => { V.profile.season = b.dataset.pseason; TW.app.refresh(); }));
      const seasons = TW.seasonList().filter((s) => TW.entriesOf(TW.sameNameIds(id)).some((e) => e.seasonId === s.id));
      const series = seasons.slice().reverse().map((s) => {
        const p = TW.seasonPL(s.id);
        return { label: s.label.replace(' सीजन ', ' '), billed: p.billed, paid: p.paid, expenses: p.expenses };
      });
      if (document.getElementById('chFarmer') && series.length) {
        TW.charts.bar3D(document.getElementById('chFarmer'), {
          labels: series.map((s) => s.label),
          series: [
            { name: 'बिल', color: '#2e4a3b', values: series.map((s) => s.billed) },
            { name: 'जमा', color: '#d8a441', values: series.map((s) => s.paid) },
            { name: 'खर्चा', color: '#b23a2e', values: series.map((s) => s.expenses) }
          ]
        });
      }
      if (document.getElementById('chMonths')) {
        const m = TW.monthSeries(8, seasonId);
        TW.charts.line(document.getElementById('chMonths'), {
          labels: m.map((x) => x.label),
          series: [
            { name: 'बिल', color: '#2e4a3b', values: m.map((x) => x.billed) },
            { name: 'जमा', color: '#d8a441', values: m.map((x) => x.paid) }
          ]
        });
      }
      root.querySelectorAll('[data-count]').forEach((el) => {
        U.countTo(el, TW.num(el.dataset.count), { prefix: '₹', format: (x) => Math.round(x).toLocaleString('en-IN') });
      });
      bindCommon(root);
    }
  };

  /* ---------------------------------------------------------
     helpers
     --------------------------------------------------------- */
  function field(label, inner) { return '<div class="field"><label>' + label + '</label>' + inner + '</div>'; }

  /* common action bindings (defined in app.js as TW.app.act) */
  function bindCommon(root) {
    root.querySelectorAll('[data-act]').forEach((el) => el.addEventListener('click', () => {
      const act = el.dataset.act;
      if (TW.app.actions[act]) TW.app.actions[act](el);
    }));
    root.querySelectorAll('[data-slip]').forEach((el) => el.addEventListener('click', (ev) => {
      ev.stopPropagation(); TW.views.slipModal(el.dataset.slip);
    }));
    root.querySelectorAll('[data-wa-entry]').forEach((el) => el.addEventListener('click', (ev) => {
      ev.stopPropagation(); TW.views.waEntry(el.dataset.waEntry);
    }));
    root.querySelectorAll('[data-del-entry]').forEach((el) => el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      U.confirm('एंट्री हटाएँ?', 'यह डायरी की एंट्री हमेशा के लिए मिट जाएगी। फिर से नहीं आएगी।', () => {
        TW.removeEntry(el.dataset.delEntry); U.toast('एंट्री हटा दी गई', 'ok'); TW.app.refresh();
      });
    }));
    root.querySelectorAll('[data-remind]').forEach((el) => el.addEventListener('click', (ev) => {
      ev.stopPropagation(); TW.views.remind(el.dataset.remind);
    }));
  }
  V.bindCommon = bindCommon;

  /* ---------- slip modal ---------- */
  V.slipModal = function (entryId) {
    const e = TW.entryById(entryId);
    if (!e) { U.toast('एंट्री नहीं मिली', 'err'); return; }
    const f = TW.farmerById(e.farmerId);
    const season = TW.seasonById(e.seasonId);
    const st = TW.farmerStats(e.farmerId, e.seasonId);
    const driver = TW.db.drivers.find((d) => d.id === e.driverId);
    const fl = TW.db.fields.find((x) => x.id === e.fieldId);
    const data = {
      serial: 'TW-' + String(e.seq).padStart(4, '0'),
      date: TW.fmtDate(e.date), time: e.time,
      farmerName: f ? f.name : '—', farmerPhone: f ? f.phone : '', village: f ? f.village : '',
      fieldName: e.fieldName, area: fl ? fl.area : 0,
      crop: e.crop, seasonLabel: season ? season.label.replace(' सीजन ', ' ') : '',
      implName: e.implName, unit: e.unit, qty: e.qty, rate: e.rate, amount: e.amount, paid: e.paid,
      seasonBilled: st.billed, seasonPaid: st.paid, seasonPending: st.pending,
      driverName: driver ? driver.name : '', note: e.note, seed: e.seq
    };
    const m = U.modal({
      title: 'पेपर-फड़ रसीद (कागज़ की पर्ची)',
      body: '<div class="slip-preview"><canvas id="slipCanvas"></canvas></div>' +
        '<div class="note-box" style="margin-top:12px">📸 यही फोटो WhatsApp पर भेजी जा सकती है — जैसे डायरी से फर्दा फाड़कर दिया हो।</div>',
      footer: '<button class="btn btn-ghost" data-close>बंद</button>' +
        '<button class="btn" id="slipPrint">' + U.svg('print') + 'प्रिंट</button>' +
        '<button class="btn" id="slipWa">' + U.svg('whatsapp') + 'WhatsApp</button>' +
        '<button class="btn btn-primary" id="slipDl">' + U.svg('download') + 'फोटो सेव करें</button>'
    });
    const cv = document.getElementById('slipCanvas');
    const paint = () => { if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => TW.slip.renderSlip(cv, data)); else TW.slip.renderSlip(cv, data); };
    paint();
    setTimeout(paint, 400);
    m.root.querySelector('#slipDl').addEventListener('click', () => { TW.slip.download(cv, 'fasda-' + data.serial + '.png'); U.toast('फोटो सेव हो गई', 'ok'); });
    m.root.querySelector('#slipPrint').addEventListener('click', () => {
      const w = window.open('', '_blank');
      if (!w) { U.toast('पॉपअप ब्लॉक है', 'err'); return; }
      /* HTML टैग जोड़कर लिखे जाते हैं (ताकि कोई टूल भी इस JS string के अंदर
         कुछ इंजेक्ट न कर सके — फिर पूरा ऐप टूट जाता था) */
      const O = '<', C = '>', X = '/';
      w.document.write(O + 'html' + C + O + 'head' + C + O + 'title' + C + 'फर्दा ' + data.serial + O + X + 'title' + C +
        O + 'style' + C + 'body{margin:0;padding:12px;background:#f4ecdc}img{width:100%;max-width:760px;display:block;margin:0 auto;box-shadow:0 8px 26px rgba(0,0,0,.2)}' + O + X + 'style' + C +
        O + 'head' + C + O + 'body' + C + O + 'img src="' + cv.toDataURL('image/png') + '"' + C + O + X + 'body' + C + O + X + 'html' + C);
      w.document.close(); setTimeout(() => w.print(), 500);
    });
    m.root.querySelector('#slipWa').addEventListener('click', async () => {
      const text = 'नमस्कार ' + data.farmerName + ' जी,\n' + data.implName + ' (' + data.qty + ' ' + data.unit + ') — बिल ' + TW.money(data.amount) +
        '\nजमा ' + TW.money(data.paid) + ' · बकाया ' + TW.money(Math.max(0, data.amount - data.paid)) +
        '\n— संजय यादव, TRACTOR WALA';
      U.shareImage(cv, 'fasda-' + data.serial + '.png', text);
    });
  };

  /* ---------- whatsapp entry ---------- */
  V.waEntry = function (entryId) {
    const e = TW.entryById(entryId); if (!e) return;
    const f = TW.farmerById(e.farmerId);
    const text = 'TRACTOR WALA — काम का विवरण\n' +
      'किसान: ' + (f ? f.name : '') + '\n' +
      'खेती: ' + (e.fieldName || '') + '\n' +
      'फसल: ' + e.crop + ' | काम: ' + e.implName + '\n' +
      'माप: ' + e.qty + ' ' + e.unit + ' × ' + TW.money(e.rate) + '\n' +
      'बिल: ' + TW.money(e.amount) + ' | जमा: ' + TW.money(e.paid) + '\n' +
      'क्रम #' + e.seq + ' · ' + TW.fmtDate(e.date) + '\n— संजय यादव';
    U.openWhatsApp(f ? f.phone : '', text);
  };

  /* ---------- reminder ---------- */
  V.remind = function (farmerId) {
    const f = TW.farmerById(farmerId);
    const pend = TW.pendingList('all').find((p) => p.farmerId === farmerId);
    if (!f || !pend) { U.toast('इस किसान का कोई बकाया नहीं', 'info'); return; }
    const season = pend.entries.length ? TW.seasonById(pend.entries[0].seasonId) : null;
    const text = TW.voice.reminderText(f, pend.pending, pend.count, season ? season.label : '');
    const m = U.modal({
      title: 'पैसे की याद दिलाना',
      body: '<div class="note-box" style="font-size:14px;line-height:1.7">' + TW.esc(text).replace(/\n/g, '<br>') + '</div>' +
        '<div class="row mt"><button class="btn" id="remSpeak">' + U.svg('voice') + 'आवाज़ में सुनाएँ</button>' +
        '<button class="btn btn-ghost" id="remCopy">' + U.svg('copy') + 'कॉपी करें</button></div>',
      footer: '<button class="btn btn-ghost" data-close>बंद</button>' +
        '<button class="btn btn-primary" id="remWa">' + U.svg('whatsapp') + 'WhatsApp पर भेजें</button>'
    });
    m.root.querySelector('#remSpeak').addEventListener('click', () => {
      if (!U.speak(text)) U.toast('आवाज़ नहीं चल पाई', 'err');
    });
    m.root.querySelector('#remCopy').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(text);
        U.toast('कॉपी हो गया', 'ok');
      } catch (_) {
        U.toast('कॉपी नहीं हो पाया', 'err');
      }
    });
    m.root.querySelector('#remWa').addEventListener('click', () => U.openWhatsApp(f.phone, text));
  };
})();
