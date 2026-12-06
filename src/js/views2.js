/* =============================================================
   TRACTOR WALA — Views part 2
   hisab (season P&L) · driver · diesel · booking · calculator · settings
   ============================================================= */
(function () {
  const TW = (window.TW = window.TW || {});
  const U = TW.ui;
  const V = TW.views;

  const head = V.head;
  const statTile = (k, v, d, cls, icon) =>
    '<div class="stat ' + (cls || '') + '"><div class="stat-k">' + U.svg(icon || 'money') + k + '</div>' +
    '<div class="stat-v" data-count="' + v + '">' + (typeof v === 'number' ? '₹' + v.toLocaleString('en-IN') : v) + '</div>' +
    (d ? '<div class="stat-d">' + d + '</div>' : '') + '</div>';

  const seasonOf = () => {
    const f = TW.db.seasonFilter;
    if (f === 'active') return TW.activeSeason();
    if (f === 'all') return null;
    return TW.seasonById(f) || TW.activeSeason();
  };

  /* =============================================================
     HISAB — season profit & loss
     ============================================================= */
  V.hisab = {
    render: function () {
      const s = seasonOf();
      const sid = s ? s.id : 'all';
      const pl = s ? TW.seasonPL(s.id) : null;
      const billed = pl ? pl.billed : TW.sum(TW.db.entries, (e) => e.amount);
      const paid = pl ? pl.paid : TW.sum(TW.db.entries, (e) => e.paid);
      const pending = Math.max(0, billed - paid);
      const diesel = pl ? pl.diesel : TW.sum(TW.db.diesel, (d) => d.amount);
      const maint = pl ? pl.maint : TW.sum(TW.db.maintenance, (d) => d.amount);
      const salary = pl ? pl.salary : 0;
      const expenses = diesel + maint + salary;
      const net = paid - expenses;
      const series = TW.seasonSeries();
      const monthly = TW.monthSeries(8, sid);
      const crops = TW.groupSum(TW.db.entries.filter((e) => sid === 'all' || e.seasonId === sid), 'crop');
      const impls = TW.groupSum(TW.db.entries.filter((e) => sid === 'all' || e.seasonId === sid), 'implName');
      const pend = TW.pendingList(sid);
      const carry = TW.pendingList('all').filter((p) => {
        const st = TW.farmerStats(p.farmerId, 'all');
        return st.pending > 0.5;
      });

      let html = '<div class="view stack">';
      html += head('सीजन हिसाब (मुनाफ़ा और बचत)',
        s ? s.label + ' · ' + (pl.farmers) + ' किसान · ' + pl.entries.length + ' काम' : 'सभी सीजन मिला कर',
        '<button class="btn" data-act="export">' + U.svg('download') + 'बैकअप</button>');

      /* season pills */
      html += '<div class="card"><div class="row" style="gap:7px">' +
        '<button class="pill' + (TW.db.seasonFilter === 'active' ? ' active' : '') + '" data-gseason="active">चालू सीजन</button>' +
        '<button class="pill' + (TW.db.seasonFilter === 'all' ? ' active' : '') + '" data-gseason="all">सभी सीजन</button>' +
        TW.seasonList().map((x) => '<button class="pill' + (TW.db.seasonFilter === x.id ? ' active' : '') + '" data-gseason="' + x.id + '">' + TW.esc(x.label.replace(' सीजन ', ' ')) + '</button>').join('') +
        '</div></div>';

      /* headline numbers */
      html += '<div class="grid g-4">' +
        statTile('कुल बिल (Total Billed)', billed, 'जो काम किया गया', 'gold', 'rupee') +
        statTile('कुल वसूली (मिला)', paid, 'नगद + ऑनलाइन', 'good', 'check') +
        statTile('मार्केट में फंसा (Pending)', pending, pend.length + ' किसान बकाया', 'warn', 'alert') +
        statTile('सीजन का खर्चा', expenses, 'डीजल ' + TW.money(diesel) + ' · पगार ' + TW.money(salary) + ' · रिपेयर ' + TW.money(maint), 'indigo', 'wrench') +
        '</div>';

      html += '<div class="card" style="background:linear-gradient(135deg, rgba(46,74,59,.10), rgba(216,164,65,.12))">' +
        '<div class="calc-line" style="border:none;background:transparent">' +
        '<span style="font-size:15px">असली शुद्ध बचत (जमा − डीजल − पगार − रिपेयर)</span>' +
        '<span class="big ' + (net >= 0 ? 'pos' : 'neg') + '" style="font-size:30px">' + TW.money(net) + '</span></div>' +
        '<div class="row" style="gap:14px;margin-top:8px;font-size:12.5px;color:#55463a">' +
        '<span>बिल पर हिसाब से अनुमानित मुनाफ़ा: <b class="pos">' + TW.money(billed - expenses) + '</b></span>' +
        '<span>कुल काम: <b>' + (pl ? pl.entries.length : TW.db.entries.length) + '</b></span>' +
        '<span>किसान: <b>' + TW.db.farmers.length + '</b></span></div></div>';

      /* charts */
      html += '<div class="grid g-2">';
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('chart') + 'सीजन-वार कमाई व खर्चा (3D)</div></div>' +
        '<div class="chart-box"><canvas id="chPL" height="250"></canvas></div>' +
        '<div class="chart-legend"><span><i style="background:#2e4a3b"></i>कुल बिल</span><span><i style="background:#d8a441"></i>जमा</span><span><i style="background:#b23a2e"></i>खर्चा</span></div></div>';
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('chart') + 'महीने-वार हिसाब</div></div>' +
        '<div class="chart-box"><canvas id="chPLm" height="250"></canvas></div>' +
        '<div class="chart-legend"><span><i style="background:#2e4a3b"></i>कुल बिल</span><span><i style="background:#d8a441"></i>जमा</span></div></div>';
      html += '</div>';

      /* crop + impl tables */
      html += '<div class="grid g-2">';
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('wheat') + 'फसल-वार हिसाब</div></div>' +
        '<div class="table-wrap"><table class="tbl"><thead><tr><th>फसल</th><th>बिल</th><th>हिस्सा</th></tr></thead><tbody>' +
        (crops.length ? crops.map((c) => '<tr><td><span class="tag crop">' + TW.esc(c.label) + '</span></td><td class="t-num">' + TW.money(c.value) + '</td><td>' +
          '<div class="bar"><i style="width:' + (billed ? Math.round(c.value / billed * 100) : 0) + '%"></i></div></td></tr>').join('') : '<tr><td colspan="3">कोई डेटा नहीं</td></tr>') +
        '</tbody></table></div></div>';
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('tractor') + 'काम-वार हिसाब</div></div>' +
        '<div class="table-wrap"><table class="tbl"><thead><tr><th>काम</th><th>बिल</th><th>काम की संख्या</th></tr></thead><tbody>' +
        (impls.length ? impls.map((c) => '<tr><td>' + TW.esc(c.label) + '</td><td class="t-num">' + TW.money(c.value) + '</td><td>' +
          (TW.db.entries.filter((e) => e.implName === c.label && (sid === 'all' || e.seasonId === sid)).length) + '</td></tr>').join('') : '<tr><td colspan="3">कोई डेटा नहीं</td></tr>') +
        '</tbody></table></div></div>';
      html += '</div>';

      /* pending + reminders */
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('bell') + 'पैसे लगने वाले किसान (' + pend.length + ')</div>' +
        '<div class="card-sub">आवाज़ या WhatsApp से याद दिलाएँ</div></div>';
      if (!pend.length) html += '<div class="note-box">🎉 इस सीजन का सारा पैसा आ गया।</div>';
      else {
        html += '<div class="table-wrap"><table class="tbl"><thead><tr><th>किसान</th><th>गाँव</th><th>काम</th><th>सबसे पुराना</th><th>बकाया</th><th></th></tr></thead><tbody>' +
          pend.map((p) => {
            const f = TW.farmerById(p.farmerId) || {};
            return '<tr><td><b>' + TW.esc(p.name) + '</b></td><td>' + TW.esc(f.village || '—') + '</td><td>' + p.count + '</td>' +
              '<td>' + TW.fmtDateShort(p.oldest) + '</td><td class="t-num neg">' + TW.money(p.pending) + '</td>' +
              '<td style="white-space:nowrap"><button class="btn btn-sm btn-green" data-remind="' + p.farmerId + '">' + U.svg('whatsapp') + 'याद</button> ' +
              '<button class="btn btn-sm" data-open-farmer="' + p.farmerId + '">' + U.svg('khata') + 'खाता</button></td></tr>';
          }).join('') + '</tbody></table></div>';
      }
      html += '</div>';

      /* carry forward */
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('refresh') + 'पिछला बकाया (Carry-Forward)</div>' +
        '<div class="card-sub">पुराने सीजन का पैसा नया सीजन में उलझना नहीं चाहिए</div></div>';
      if (!carry.length) html += '<div class="note-box">कोई पुराना बकाया नहीं — सब साफ़ है।</div>';
      else {
        html += '<div class="grid g-3">' + carry.map((p) => {
          const ob = TW.openingBalance(p.farmerId, seasonOf() ? seasonOf().id : 'all');
          return '<div class="crop-card" style="border-color:rgba(178,58,46,.4)">' +
            '<div class="cc-h"><span class="cc-name">' + TW.esc(p.name) + '</span><span class="tag red">' + p.count + ' काम</span></div>' +
            '<div class="cc-row"><span>कुल बकाया</span><b class="neg">' + TW.money(p.pending) + '</b></div>' +
            '<div style="font-size:11.5px;color:#8a7864">' + (ob.years.map((y) => TW.esc(y.label) + ': ' + TW.money(y.amount)).join(' · ') || '—') + '</div>' +
            '<button class="btn btn-sm" data-open-farmer="' + p.farmerId + '">' + U.svg('khata') + 'खाता खोलें</button></div>';
        }).join('') + '</div>';
      }
      html += '</div>';

      html += '</div>';
      return html;
    },
    mount: function (root) {
      root.querySelectorAll('[data-gseason]').forEach((b) => b.addEventListener('click', () => {
        TW.db.seasonFilter = b.dataset.gseason; TW.save(); TW.app.refresh();
      }));
      const series = TW.seasonSeries();
      if (document.getElementById('chPL') && series.length) {
        TW.charts.bar3D(document.getElementById('chPL'), {
          labels: series.map((s) => s.label),
          series: [
            { name: 'बिल', color: '#2e4a3b', values: series.map((s) => s.billed) },
            { name: 'जमा', color: '#d8a441', values: series.map((s) => s.paid) },
            { name: 'खर्चा', color: '#b23a2e', values: series.map((s) => s.expenses) }
          ]
        });
      }
      const s = seasonOf();
      if (document.getElementById('chPLm')) {
        const m = TW.monthSeries(8, s ? s.id : 'all');
        TW.charts.line(document.getElementById('chPLm'), {
          labels: m.map((x) => x.label),
          series: [
            { name: 'बिल', color: '#2e4a3b', values: m.map((x) => x.billed) },
            { name: 'जमा', color: '#d8a441', values: m.map((x) => x.paid) }
          ]
        });
      }
      root.querySelectorAll('[data-count]').forEach((el) => {
        const raw = el.dataset.count;
        U.countTo(el, TW.num(raw), { prefix: '₹', format: (x) => Math.round(x).toLocaleString('en-IN') });
      });
      root.querySelectorAll('[data-open-farmer]').forEach((el) => el.addEventListener('click', () => TW.app.openFarmer(el.dataset.openFarmer)));
      V.bindCommon(root);
    }
  };

  /* =============================================================
     DRIVER — पगार + हाज़िरी + शाम की ताली (पूरा सही)
     ============================================================= */
  V.driver = {
    render: function () {
      const monthKey = TW.monthKey(TW.today());
      const date = V.driver.date || TW.today();
      const drivers = TW.db.drivers || [];
      let html = '<div class="view stack">';
      html += head('ड्राइवर — पगार, हाज़िरी और शाम की ताली', 'पगार महीने के हिसाब से फिक्स · कैश/ऑनलाइन की शाम को ताली');

      /* नया ड्राइवर जोड़ने का बटन — हमेशा दिखे */
      html += '<div class="row" style="gap:9px;flex-wrap:wrap;margin-bottom:12px">' +
        '<button class="btn btn-primary btn-sm" data-act="driver-add">' + U.svg('plus') + 'नया ड्राइवर जोड़ें</button>' +
        '<span class="hint">' + (drivers.length ? drivers.length + ' ड्राइवर' : 'अभी कोई ड्राइवर नहीं') + '</span>' +
        '</div>';

      if (!drivers.length) {
        html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('user') + 'कोई ड्राइवर नहीं</div></div>' +
          '<div class="note-box">ड्राइवर जोड़ेंगे तो — उसकी महीने की फिक्स पगार, रोज़ की हाज़िरी और शाम की ताली (कितना नगद/ऑनलाइन मिला) सब यहीं दिखेगी।<br>' +
          'नया ड्राइवर जोड़ने के लिए ऊपर <b>"नया ड्राइवर जोड़ें"</b> दबाएँ।</div>' +
          '<button class="btn btn-primary" data-act="driver-add" style="width:100%;margin-top:10px">' + U.svg('plus') + 'नया ड्राइवर जोड़ें</button>' +
          '</div>';
      }

      /* ड्राइवर कार्ड */
      html += '<div class="grid g-2">';
      drivers.forEach((d) => {
        const at = (TW.db.attendance || []).filter((a) => a.driverId === d.id);
        const pMonth = at.filter((a) => TW.monthKey(a.date) === monthKey && a.status === 'present').length;
        const hMonth = at.filter((a) => TW.monthKey(a.date) === monthKey && a.status === 'half').length;
        const work = TW.driverMonthWork ? TW.driverMonthWork(d.id, monthKey) : { count: 0, billed: 0, paid: 0 };
        const paidRec = TW.driverSalaryPaid ? TW.driverSalaryPaid(d.id, monthKey) : null;
        const tally = TW.driverTally(d.id, date);
        html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('user') + TW.esc(d.name) +
          '<button class="btn btn-sm btn-ghost" style="margin-left:auto" data-act="driver-salary" data-driver="' + d.id + '">' +
          U.svg('edit') + 'पगार बदलें</button></div>' +
          '<div class="card-sub">' + TW.esc(d.phone || 'मोबाइल नहीं') +
          (d.joinedAt ? ' · ' + TW.esc(TW.fmtDateShort(d.joinedAt)) + ' से' : '') + '</div></div>' +
          '<div class="grid g-3">' +
          statTile('महीने की पगार', TW.money(d.salary || 0), 'फिक्स', 'gold', 'money') +
          statTile('इस महीने हाज़िर', pMonth + ' दिन', hMonth + ' आधा दिन', 'good', 'check') +
          statTile('इस महीने काम', TW.money(work.billed), work.count + ' एंट्री · मिला ' + TW.money(work.paid), 'indigo', 'rupee') +
          '</div>' +
          '<div class="divider"></div>' +
          '<div class="row" style="gap:8px;flex-wrap:wrap">' +
          '<button class="btn btn-sm" data-act="att-present" data-driver="' + d.id + '">' + U.svg('check') + 'आज हाज़िर</button>' +
          '<button class="btn btn-sm" data-act="att-absent" data-driver="' + d.id + '">' + U.svg('x') + 'गैरहाज़िर</button>' +
          '<button class="btn btn-sm" data-act="att-half" data-driver="' + d.id + '">' + U.svg('clock') + 'आधा दिन</button>' +
          '<button class="btn btn-sm ' + (paidRec ? '' : 'btn-green') + '" data-act="pay-salary" data-driver="' + d.id + '">' +
          U.svg('money') + (paidRec ? 'पगार दी गई ✅' : 'पगार दें') + '</button>' +
          '<button class="btn btn-sm btn-ghost" data-act="driver-ledger" data-driver="' + d.id + '">' +
          U.svg('file') + 'पूरा हिसाब</button>' +
          '</div>' +
          '<div class="note-box" style="margin-top:10px;font-size:12px">' +
          '<b>' + TW.esc(TW.monthLabel(monthKey)) + ' का हिसाब:</b> बिल ' + TW.money(work.billed) +
          ' · मिला ' + TW.money(work.paid) +
          ' · बकाया ' + TW.money(Math.max(0, work.billed - work.paid)) +
          (paidRec ? ' · <b class="pos">पगार दी गई ' + TW.money(paidRec.amount) + '</b>' : ' · पगार बाकी') +
          '<br>' +
          '<b>' + TW.esc(TW.fmtDateShort(date)) + ' की ताली:</b> ' + tally.count + ' काम · नगद ' + TW.money(tally.cash) +
          ' · ऑनलाइन ' + TW.money(tally.upi) + ' · बकाया ' + TW.money(tally.pending) +
          '</div></div>';
      });
      html += '</div>';

      /* शाम की ताली */
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('scale') + 'शाम की ताली (कैश + ऑनलाइन)</div>' +
        '<div class="row"><input class="input" type="date" id="tallyDate" style="width:auto" value="' + date + '">' +
        '<button class="btn btn-sm" id="tallyGo">दिखाएँ</button></div></div>';
      if (drivers.length) {
        html += '<div class="grid g-3">';
        drivers.forEach((d) => {
          const t = TW.driverTally(d.id, date);
          html += '<div class="crop-card"><div class="cc-h"><span class="cc-name">' + TW.esc(d.name) + '</span><span class="tag">' + t.count + ' काम</span></div>' +
            '<div class="cc-row"><span>नगद मिला</span><b class="pos">' + TW.money(t.cash) + '</b></div>' +
            '<div class="cc-row"><span>ऑनलाइन (UPI)</span><b>' + TW.money(t.upi) + '</b></div>' +
            '<div class="cc-row"><span>बकाया</span><b class="' + (t.pending > 0.5 ? 'neg' : '') + '">' + TW.money(t.pending) + '</b></div>' +
            '<div class="cc-row"><span>कुल बिल</span><b>' + TW.money(t.billed) + '</b></div>' +
            '<div class="bar"><i style="width:' + (t.billed ? Math.round((t.cash + t.upi) / t.billed * 100) : 0) + '%"></i></div></div>';
        });
        html += '</div>';
      }
      html += '<div class="divider"></div><div class="table-wrap"><table class="tbl"><thead><tr><th>ड्राइवर</th><th>किसान</th><th>खेती</th><th>काम</th><th>बिल</th><th>जमा</th><th>तरीका</th></tr></thead><tbody>' +
        (TW.db.entries.filter((e) => e.date === date).length
          ? TW.db.entries.filter((e) => e.date === date).map((e) => '<tr><td>' + TW.esc((TW.db.drivers.find((d) => d.id === e.driverId) || {}).name || '—') + '</td>' +
            '<td>' + TW.esc(TW.farmerName(e.farmerId)) + '</td><td>' + TW.esc(e.fieldName || '') + '</td><td>' + TW.esc(e.implName) + '</td>' +
            '<td class="t-num">' + TW.money(e.amount) + '</td><td class="t-num pos">' + TW.money(e.paid) + '</td>' +
            '<td><span class="tag ' + (e.mode === 'cash' ? 'green' : e.mode === 'upi' ? 'indigo' : 'red') + '">' +
            (e.mode === 'cash' ? 'नगद' : e.mode === 'upi' ? 'ऑनलाइन' : 'बकाया') + '</span></td></tr>').join('')
          : '<tr><td colspan="7" style="text-align:center;color:#8a7864;padding:14px">इस दिन कोई एंट्री नहीं</td></tr>') +
        '</tbody></table></div></div>';

      /* हाज़िरी का रिकॉर्ड */
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('calendar') + 'हाज़िरी का रिकॉर्ड</div></div>';
      if (!drivers.length) {
        html += '<div class="note-box">कोई ड्राइवर नहीं — हाज़िरी का रिकॉर्ड यहाँ आएगा।</div>';
      } else {
        html += '<div class="table-wrap"><table class="tbl"><thead><tr><th>तारीख</th>' +
          drivers.map((d) => '<th>' + TW.esc(d.name) + '</th>').join('') + '</tr></thead><tbody>' +
          (Array.from(new Set((TW.db.attendance || []).map((a) => a.date))).sort().reverse().slice(0, 30).length
            ? Array.from(new Set((TW.db.attendance || []).map((a) => a.date))).sort().reverse().slice(0, 30).map((dt) => {
                return '<tr><td>' + TW.fmtDateShort(dt) + '</td>' + drivers.map((d) => {
                  const a = (TW.db.attendance || []).find((x) => x.driverId === d.id && x.date === dt);
                  const st = a ? a.status : '—';
                  const cls = st === 'present' ? 'green' : st === 'half' ? 'gold' : st === 'absent' ? 'red' : 'gray';
                  return '<td><span class="tag ' + cls + '">' + (st === 'present' ? 'हाज़िर' : st === 'half' ? 'आधा' : st === 'absent' ? 'गैरहाज़िर' : '—') + '</span></td>';
                }).join('') + '</tr>';
              }).join('')
            : '<tr><td colspan="' + (drivers.length + 1) + '" style="text-align:center;color:#8a7864;padding:14px">अभी कोई हाज़िरी दर्ज नहीं</td></tr>') +
          '</tbody></table></div>';
      }
      html += '</div>';

      html += '</div>';
      return html;
    },
    mount: function (root) {
      const d = document.getElementById('tallyDate');
      if (d) d.addEventListener('change', (e) => { V.driver.date = e.target.value; TW.app.refresh(); });
      const g = document.getElementById('tallyGo');
      if (g) g.addEventListener('click', () => { if (d) V.driver.date = d.value; TW.app.refresh(); });

      /* नया ड्राइवर */
      root.querySelectorAll('[data-act="driver-add"]').forEach((b) => {
        b.addEventListener('click', () => {
          const m = U.modal({
            title: 'नया ड्राइवर जोड़ें',
            size: 'narrow',
            body: '<div class="stack" style="gap:10px">' +
              '<div class="field"><label>ड्राइवर का नाम *</label><input class="input" id="drName" placeholder="जैसे: राजेश सिंह"></div>' +
              '<div class="field"><label>मोबाइल</label><input class="input" id="drPhone" inputmode="numeric" placeholder="10 अंक"></div>' +
              '<div class="field"><label>महीने की फिक्स पगार (₹)</label><input class="input" id="drSalary" type="number" step="500" placeholder="8000"></div>' +
              '<div class="field"><label>काम से जुड़े</label><input class="input" id="drDate" type="date" value="' + TW.today() + '"></div>' +
              '<div class="note-box" style="font-size:11.5px">पगार बाद में भी बदल सकते हैं — "पगार बदलें" बटन से।</div>' +
              '</div>',
            footer: '<button class="btn btn-ghost" data-close>रहने दें</button><button class="btn btn-primary" id="drSave">जोड़ें</button>'
          });
          m.root.querySelector('#drSave').addEventListener('click', () => {
            const name = m.root.querySelector('#drName').value.trim();
            if (!name) { U.toast('ड्राइवर का नाम डालें', 'err'); return; }
            const d = TW.addDriver(name, m.root.querySelector('#drPhone').value.trim(),
              m.root.querySelector('#drSalary').value, m.root.querySelector('#drDate').value);
            m.close();
            if (d) { U.toast(d.name + ' जुड़ गए ✅', 'ok'); TW.app.refresh(); }
          });
        });
      });

      /* पगार बदलें */
      root.querySelectorAll('[data-act="driver-salary"]').forEach((b) => {
        b.addEventListener('click', () => {
          const drv = TW.db.drivers.find((x) => x.id === b.dataset.driver);
          if (!drv) { U.toast('ड्राइवर नहीं मिला', 'err'); return; }
          const m = U.modal({
            title: drv.name + ' — महीने की पगार',
            size: 'narrow',
            body: '<div class="field"><label>फिक्स पगार (₹)</label>' +
              '<input class="input" id="dsSal" type="number" step="500" value="' + (drv.salary || 0) + '"></div>' +
              '<div class="note-box" style="font-size:11.5px">यही रकम हर महीने "पगार दें" पर दिखेगी।</div>',
            footer: '<button class="btn btn-ghost" data-close>रहने दें</button><button class="btn btn-primary" id="dsSave">सेव करें</button>'
          });
          m.root.querySelector('#dsSave').addEventListener('click', () => {
            const amt = TW.num(m.root.querySelector('#dsSal').value);
            TW.setDriverSalary(drv.id, amt);
            m.close();
            U.toast('पगार सेट: ' + TW.money(amt), 'ok');
            TW.app.refresh();
          });
        });
      });

      /* हाज़िरी */
      root.querySelectorAll('[data-act="att-present"],[data-act="att-absent"],[data-act="att-half"]').forEach((b) => {
        b.addEventListener('click', () => {
          const driverId = b.dataset.driver;
          const drv = TW.db.drivers.find((x) => x.id === driverId);
          if (!drv) { U.toast('ड्राइवर नहीं मिला', 'err'); return; }
          const status = b.dataset.act === 'att-present' ? 'present' : b.dataset.act === 'att-half' ? 'half' : 'absent';
          const date = TW.today();
          const ex = (TW.db.attendance || []).find((a) => a.driverId === driverId && a.date === date);
          if (ex) { ex.status = status; TW.touch(ex); }
          else TW.pushRow(TW.db.attendance, { id: TW.uid('at'), driverId, date, status, note: '' });
          TW.save();
          U.toast(drv.name + ' — ' + (status === 'present' ? 'हाज़िर' : status === 'half' ? 'आधा दिन' : 'गैरहाज़िर'), 'ok');
          TW.app.refresh();
        });
      });

      /* पगार दें */
      root.querySelectorAll('[data-act="pay-salary"]').forEach((b) => {
        b.addEventListener('click', () => {
          const drv = TW.db.drivers.find((x) => x.id === b.dataset.driver);
          if (!drv) { U.toast('ड्राइवर नहीं मिला', 'err'); return; }
          const monthKey = TW.monthKey(TW.today());
          const ex = TW.driverSalaryPaid(drv.id, monthKey);
          if (ex) {
            U.toast('इस महीने की पगार पहले ही दी जा चुकी है — ' + TW.money(ex.amount), 'info');
            return;
          }
          const m = U.modal({
            title: drv.name + ' — पगार दें (' + TW.monthLabel(monthKey) + ')',
            size: 'narrow',
            body: '<div class="stack" style="gap:10px">' +
              '<div class="field"><label>रकम (₹)</label><input class="input" id="spAmt" type="number" step="100" value="' + (drv.salary || '') + '" placeholder="' + (drv.salary || 0) + '"></div>' +
              '<div class="field"><label>तरीका</label><select class="select" id="spMode">' +
              '<option value="cash">नगद</option><option value="upi">ऑनलाइन / UPI</option></select></div>' +
              '<div class="field"><label>तारीख</label><input class="input" id="spDate" type="date" value="' + TW.today() + '"></div>' +
              '</div>',
            footer: '<button class="btn btn-ghost" data-close>रहने दें</button><button class="btn btn-primary" id="spSave">पगार दें</button>'
          });
          m.root.querySelector('#spSave').addEventListener('click', () => {
            const amt = TW.num(m.root.querySelector('#spAmt').value) || TW.num(drv.salary);
            if (!amt) { U.toast('रकम डालें', 'err'); return; }
            const date = m.root.querySelector('#spDate').value || TW.today();
            TW.addSalaryPayment(drv.id, monthKey, amt, date, 'मासिक पगार (' + (m.root.querySelector('#spMode').value === 'upi' ? 'ऑनलाइन' : 'नगद') + ')');
            m.close();
            U.toast(drv.name + ' की पगार दर्ज: ' + TW.money(amt), 'ok');
            TW.app.refresh();
          });
        });
      });

      /* पूरा हिसाब — ड्राइवर की महीने की पूरी बही (पगार तय करने के लिए) */
      root.querySelectorAll('[data-act="driver-ledger"]').forEach((b) => {
        b.addEventListener('click', () => {
          const drv = TW.db.drivers.find((x) => x.id === b.dataset.driver);
          if (!drv) { U.toast('ड्राइवर नहीं मिला', 'err'); return; }
          const mk = TW.monthKey(TW.today());
          const work = TW.driverMonthWork(drv.id, mk);
          const at = (TW.db.attendance || []).filter((a) => a.driverId === drv.id && TW.monthKey(a.date) === mk);
          const pDays = at.filter((a) => a.status === 'present').length;
          const hDays = at.filter((a) => a.status === 'half').length;
          const aDays = at.filter((a) => a.status === 'absent').length;
          const paidRec = TW.driverSalaryPaid(drv.id, mk);
          const due = Math.max(0, work.billed - work.paid);
          const rows = work.list.slice().sort((a, b2) => (a.date < b2.date ? 1 : (a.date > b2.date ? -1 : 0)));

          const body =
            '<div class="stack" style="gap:10px">' +
            '<div class="grid g-3">' +
            statTile('कुल बिल', TW.money(work.billed), work.count + ' एंट्री', 'indigo', 'rupee') +
            statTile('जो मिला', TW.money(work.paid), 'नगद + ऑनलाइन', 'good', 'check') +
            statTile('बकाया', TW.money(due), due > 0.5 ? 'किसान से लेना है' : 'सब मिल गया', due > 0.5 ? 'warn' : 'good', 'money') +
            '</div>' +
            '<div class="grid g-2">' +
            statTile('हाज़िरी', pDays + ' दिन', hDays + ' आधा · ' + aDays + ' गैरहाज़िर', 'gold', 'calendar') +
            statTile('महीने की पगार', TW.money(paidRec ? paidRec.amount : (drv.salary || 0)),
              paidRec ? 'दी गई ✅ ' + TW.esc(paidRec.date || '') : 'अभी बाकी', paidRec ? 'good' : 'warn', 'money') +
            '</div>' +
            (due > 0.5 ? '<div class="note-box" style="font-size:12px"><b class="neg">बकाया ' + TW.money(due) + '</b> — यह किसानों से लेना है, ड्राइवर से नहीं।</div>' : '') +
            '<div class="divider"></div>' +
            '<div class="card-t" style="margin-bottom:6px">इस महीने की एंट्री (' + TW.esc(TW.monthLabel(mk)) + ')</div>' +
            (rows.length
              ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>तारीख</th><th>किसान</th><th>खेती</th><th>काम</th><th>बिल</th><th>मिला</th></tr></thead><tbody>' +
                rows.map((e) => '<tr><td>' + TW.esc(TW.fmtDateShort(e.date)) + '</td>' +
                  '<td>' + TW.esc(TW.farmerName(e.farmerId) || '—') + '</td>' +
                  '<td>' + TW.esc(e.fieldName || '') + '</td>' +
                  '<td>' + TW.esc(e.implName || '') + '</td>' +
                  '<td class="t-num">' + TW.money(e.amount) + '</td>' +
                  '<td class="t-num pos">' + TW.money(e.paid) + '</td></tr>').join('') +
                '</tbody></table></div>'
              : '<div class="note-box">इस महीने अभी कोई एंट्री नहीं।</div>') +
            '</div>';

          U.modal({
            title: drv.name + ' — पूरा हिसाब (' + TW.monthLabel(mk) + ')',
            size: 'wide',
            body: body,
            footer: '<button class="btn btn-primary" data-close>बंद करें</button>'
          });
        });
      });

      root.querySelectorAll('[data-count]').forEach((el) => {
        const raw = el.dataset.count;
        if (/^[\d.]+$/.test(raw)) U.countTo(el, TW.num(raw), { prefix: '₹', format: (x) => Math.round(x).toLocaleString('en-IN') });
      });
      V.bindCommon(root);
    }
  };

  /* =============================================================
     DIESEL & KHARCHA — season wise
     ============================================================= */
  V.diesel = {
    render: function () {
      const s = seasonOf();
      const sid = s ? s.id : 'all';
      const list = TW.db.diesel.filter((d) => sid === 'all' || d.seasonId === sid);
      const maint = TW.db.maintenance.filter((d) => sid === 'all' || d.seasonId === sid);
      const litres = TW.sum(list, (d) => d.litres);
      const cost = TW.sum(list, (d) => d.amount);
      const avg = litres ? cost / litres : 0;
      const earned = TW.sum(TW.db.entries.filter((e) => sid === 'all' || e.seasonId === sid), (e) => e.amount);
      const per1000 = earned ? (cost / earned) * 1000 : 0;
      const monthly = TW.monthSeries(8, sid).map((m, i) => {
        const mk = TW.monthSeries(8, sid);
        return mk[i];
      });
      const dMonths = [];
      for (let i = 7; i >= 0; i--) {
        const now = new Date();
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const mk = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
        const dl = TW.db.diesel.filter((x) => TW.monthKey(x.date) === mk && (sid === 'all' || x.seasonId === sid));
        dMonths.push({ label: TW.MONTHS[d.getMonth()], value: TW.sum(dl, (x) => x.amount), litres: TW.sum(dl, (x) => x.litres) });
      }

      let html = '<div class="view stack">';
      html += head('डीजल और खर्चा', 'डीजल का हिसाब महीने का नहीं — पूरे सीजन का होता है',
        '<button class="btn btn-primary" data-act="add-diesel">' + U.svg('plus') + 'डीजल जोड़ें</button>');

      html += '<div class="card"><div class="row" style="gap:7px">' +
        '<button class="pill' + (TW.db.seasonFilter === 'active' ? ' active' : '') + '" data-gseason="active">चालू सीजन</button>' +
        '<button class="pill' + (TW.db.seasonFilter === 'all' ? ' active' : '') + '" data-gseason="all">सभी सीजन</button>' +
        TW.seasonList().slice(0, 6).map((x) => '<button class="pill' + (TW.db.seasonFilter === x.id ? ' active' : '') + '" data-gseason="' + x.id + '">' + TW.esc(x.label.replace(' सीजन ', ' ')) + '</button>').join('') +
        '</div></div>';

      html += '<div class="grid g-4">' +
        statTile('कुल डीजल', litres + ' ली.', cost ? '= ' + TW.money(cost) : '', 'gold', 'fuel') +
        statTile('औसत भाव', TW.money(avg) + '/ली', 'बढ़ता हुआ महँगा', 'warn', 'rupee') +
        statTile('मेंटेनेंस + रिपेयर', TW.money(TW.sum(maint, (m) => m.amount)), maint.length + ' बार', 'indigo', 'wrench') +
        statTile('₹1000 कमाई पर डीजल', TW.money(per1000), 'कम = बेहतर', 'good', 'chart') +
        '</div>';

      html += '<div class="grid g-2">';
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('fuel') + 'महीने-वार डीजल खर्च</div></div>' +
        '<div class="chart-box"><canvas id="chDiesel" height="240"></canvas></div>' +
        '<div class="chart-legend"><span><i style="background:#b23a2e"></i>डीजल खर्च</span></div></div>';
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('gauge') + 'डीजल दक्षता</div></div>' +
        '<div class="chart-box"><canvas id="chGauge" height="240"></canvas></div>' +
        '<div class="note-box" style="margin-top:8px">हर ₹1000 कमाई पर डीजल खर्च — नीचे आने का मतलब ट्रैक्टर सस्ता चल रहा है।</div></div>';
      html += '</div>';

      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('list') + 'डीजल खाता (' + list.length + ')</div>' +
        '<button class="btn btn-sm" data-act="add-diesel">' + U.svg('plus') + 'नया</button></div>' +
        '<div class="table-wrap"><table class="tbl"><thead><tr><th>तारीख</th><th>सीजन</th><th>वाहन</th><th>लीटर</th><th>भाव</th><th>कुल</th><th>नोट</th><th></th></tr></thead><tbody>' +
        list.slice().sort((a, b) => a.date < b.date ? 1 : -1).map((d) => {
          const ss = TW.seasonById(d.seasonId);
          return '<tr><td>' + TW.fmtDateShort(d.date) + '</td><td><span class="tag crop">' + TW.esc(ss ? ss.label.replace(' सीजन ', ' ') : '—') + '</span></td>' +
            '<td>' + TW.esc(d.vehicle || 'Tractor 1') + '</td><td class="t-num">' + d.litres + '</td><td class="t-num">' + TW.money(d.rate) + '</td>' +
            '<td class="t-num neg">' + TW.money(d.amount) + '</td><td>' + TW.esc(d.note || '') + '</td>' +
            '<td><button class="btn btn-sm" data-del-diesel="' + d.id + '">' + U.svg('trash') + '</button></td></tr>';
        }).join('') + '</tbody></table></div></div>';

      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('wrench') + 'मेंटेनेंस / रिपेयर खर्चा</div>' +
        '<button class="btn btn-sm" data-act="add-maint">' + U.svg('plus') + 'जोड़ें</button></div>' +
        '<div class="table-wrap"><table class="tbl"><thead><tr><th>तारीख</th><th>सीजन</th><th>काम</th><th>रकम</th><th></th></tr></thead><tbody>' +
        maint.slice().sort((a, b) => a.date < b.date ? 1 : -1).map((m) => {
          const ss = TW.seasonById(m.seasonId);
          return '<tr><td>' + TW.fmtDateShort(m.date) + '</td><td>' + TW.esc(ss ? ss.label.replace(' सीजन ', ' ') : '—') + '</td>' +
            '<td>' + TW.esc(m.part || '') + '</td><td class="t-num neg">' + TW.money(m.amount) + '</td>' +
            '<td><button class="btn btn-sm" data-del-maint="' + m.id + '">' + U.svg('trash') + '</button></td></tr>';
        }).join('') + '</tbody></table></div></div>';

      html += '</div>';
      return html;
    },
    mount: function (root) {
      root.querySelectorAll('[data-gseason]').forEach((b) => b.addEventListener('click', () => { TW.db.seasonFilter = b.dataset.gseason; TW.save(); TW.app.refresh(); }));
      const s = seasonOf(); const sid = s ? s.id : 'all';
      if (document.getElementById('chDiesel')) {
        const arr = [];
        for (let i = 7; i >= 0; i--) {
          const now = new Date();
          const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
          const mk = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
          const dl = TW.db.diesel.filter((x) => TW.monthKey(x.date) === mk && (sid === 'all' || x.seasonId === sid));
          arr.push({ label: TW.MONTHS[d.getMonth()], value: TW.sum(dl, (x) => x.amount) });
        }
        TW.charts.bar3D(document.getElementById('chDiesel'), {
          labels: arr.map((a) => a.label),
          series: [{ name: 'डीजल', color: '#b23a2e', values: arr.map((a) => a.value) }]
        });
      }
      if (document.getElementById('chGauge')) {
        const list = TW.db.diesel.filter((d) => sid === 'all' || d.seasonId === sid);
        const litres = TW.sum(list, (d) => d.litres), cost = TW.sum(list, (d) => d.amount);
        const earned = TW.sum(TW.db.entries.filter((e) => sid === 'all' || e.seasonId === sid), (e) => e.amount);
        const per1000 = earned ? (cost / earned) * 1000 : 0;
        TW.charts.gauge(document.getElementById('chGauge'), { value: Math.min(100, per1000), max: 100, label: TW.money(per1000), sub: 'प्रति ₹1000 कमाई' });
      }
      root.querySelectorAll('[data-count]').forEach((el) => {
        const raw = el.dataset.count;
        if (/^[\d.]+$/.test(raw)) U.countTo(el, TW.num(raw), { prefix: '₹', format: (x) => Math.round(x).toLocaleString('en-IN') });
      });
      root.querySelectorAll('[data-del-diesel]').forEach((b) => b.addEventListener('click', () => {
        TW.db.diesel = TW.db.diesel.filter((x) => x.id !== b.dataset.delDiesel); TW.save(); U.toast('डीजल हटा दिया', 'ok'); TW.app.refresh();
      }));
      root.querySelectorAll('[data-del-maint]').forEach((b) => b.addEventListener('click', () => {
        TW.db.maintenance = TW.db.maintenance.filter((x) => x.id !== b.dataset.delMaint); TW.save(); U.toast('खर्चा हटा दिया', 'ok'); TW.app.refresh();
      }));
      V.bindCommon(root);
    }
  };

  /* =============================================================
     RATE CALCULATOR (multi implement)
     ============================================================= */
  V.calculator = {
    render: function () {
      const implId = V.calculator.impl || 'jutaai';
      const impl = TW.IMPLEMENTS.find((i) => i.id === implId) || TW.IMPLEMENTS[0];
      const rates = TW.db.rates[implId] || impl.rates || {};
      const mult = TW.db.region.multiplier || 1;
      const unit = (impl.units || []).includes(V.calculator.unit) ? V.calculator.unit : ((impl.units || [''])[0]);
      const qty = TW.num(V.calculator.qty || 1);

      let html = '<div class="view stack">';
      html += head('रेट कैलकुलेटर', 'इम्प्लीमेंट बदलते ही रेट अपने आप बदल जाते हैं — टीना/कट्ठा/ट्रिप के हिसाब से',
        '<button class="btn" data-act="edit-rates">' + U.svg('edit') + 'रेट कार्ड बदलें</button>');

      html += '<div class="card"><div class="chip-row">' +
        TW.IMPLEMENTS.map((i) => '<button class="chip' + (i.id === implId ? ' active' : '') + '" data-impl="' + i.id + '">' + TW.esc(i.name) + '</button>').join('') +
        '</div></div>';

      html += '<div class="grid g-2">';
      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('tractor') + TW.esc(impl.name) + ' — रेट कार्ड</div>' +
        '<div class="card-sub">क्षेत्र: ' + TW.esc(TW.db.region.name) + ' ×' + mult + '</div></div>' +
        '<div class="table-wrap"><table class="tbl"><thead><tr><th>माप (यूनिट)</th><th>दर (₹)</th><th>कटौती</th></tr></thead><tbody>' +
        impl.units.map((u) => '<tr><td><b>' + u + '</b></td><td class="t-num">' + TW.money(Math.round((rates[u] || 0) * mult)) + '</td>' +
          '<td><button class="btn btn-sm" data-rate-edit="' + u + '">' + U.svg('edit') + '</button></td></tr>').join('') +
        '</tbody></table></div>' +
        '<div class="note-box" style="margin-top:12px">यही दर “नया काम” के फॉर्म में अपने आप लग जाती है — दोबारा टाइप नहीं करना पड़ता।</div></div>';

      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('calc') + 'तुरंत हिसाब निकालें</div></div>' +
        '<div class="field"><label>माप चुनें</label><div class="unit-toggle">' +
        impl.units.map((u) => '<button class="unit-btn' + (u === unit ? ' active' : '') + '" data-cunit="' + u + '">' + u + '</button>').join('') +
        '</div></div>' +
        '<div class="field mt"><label>कितना</label><input class="input" type="number" id="calcQ" value="' + (V.calculator.qty || 1) + '"></div>' +
        '<div class="calc-line mt"><span>कुल बिल</span><span class="big" id="calcOut">' + TW.money(qty * (rates[unit] || 0) * mult) + '</span></div>' +
        '<div class="row mt" style="gap:8px"><button class="btn btn-primary" id="calcUse">' + U.svg('check') + 'इसे नया काम बनाओ</button></div>' +
        '</div>';
      html += '</div>';

      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('list') + 'सारे इम्प्लीमेंट के रेट एक नज़र में</div></div>' +
        '<div class="table-wrap"><table class="tbl"><thead><tr><th>काम</th><th>टीना</th><th>आदमी</th><th>कट्ठा</th><th>बीघा</th><th>ट्रिप</th><th>बोरी</th><th>मन</th><th>घंटा</th></tr></thead><tbody>' +
        TW.IMPLEMENTS.map((i) => {
          const r = TW.db.rates[i.id] || i.rates;
          return '<tr><td><b>' + TW.esc(i.name) + '</b></td>' +
            ['टीना', 'आदमी', 'कट्ठा', 'बीघा', 'ट्रिप', 'बोरी', 'मन', 'घंटा'].map((u) =>
              '<td class="t-num">' + (r[u] ? TW.money(Math.round(r[u] * mult)) : '—') + '</td>').join('') + '</tr>';
        }).join('') + '</tbody></table></div></div>';

      html += '</div>';
      return html;
    },
    mount: function (root) {
      root.querySelectorAll('[data-impl]').forEach((b) => b.addEventListener('click', () => {
        V.calculator.impl = b.dataset.impl;
        const im = TW.IMPLEMENTS.find((i) => i.id === V.calculator.impl) || TW.IMPLEMENTS[0];
        V.calculator.unit = (im.units || [''])[0];
        TW.app.refresh();
      }));
      root.querySelectorAll('[data-cunit]').forEach((b) => b.addEventListener('click', () => { V.calculator.unit = b.dataset.cunit; TW.app.refresh(); }));
      const q = document.getElementById('calcQ');
      if (q) {
        const upd = () => {
          V.calculator.qty = q.value;
          const implId = V.calculator.impl || 'jutaai';
          const impl = TW.IMPLEMENTS.find((i) => i.id === implId);
          const rates = TW.db.rates[implId] || impl.rates;
          const out = document.getElementById('calcOut');
          if (out) out.textContent = TW.money(TW.num(q.value) * (rates[V.calculator.unit] || 0) * (TW.db.region.multiplier || 1));
        };
        q.addEventListener('input', upd);
      }
      const use = document.getElementById('calcUse');
      if (use) use.addEventListener('click', () => {
        const implId = (V.calculator.impl && TW.IMPLEMENTS.some((i) => i.id === V.calculator.impl)) ? V.calculator.impl : 'jutaai';
        const impl = TW.IMPLEMENTS.find((i) => i.id === implId) || TW.IMPLEMENTS[0];
        const rates = TW.db.rates[implId] || impl.rates || {};
        V.calculator.impl = implId;
        V.calculator.unit = (impl.units || []).includes(V.calculator.unit) ? V.calculator.unit : (impl.units || [''])[0];
        TW.app.actions['new-work'](null);
        setTimeout(() => {
          const ims = document.getElementById('fImpl'), u = document.getElementById('fQty'), r = document.getElementById('fRate');
          if (ims) { ims.value = implId; ims.dispatchEvent(new Event('change')); }
          setTimeout(() => {
            const ut = document.querySelector('[data-unit="' + V.calculator.unit + '"]');
            if (ut) ut.click();
            setTimeout(() => { if (u) u.value = V.calculator.qty || 1; if (r) r.value = Math.round((rates[V.calculator.unit] || 0) * (TW.db.region.multiplier || 1)); }, 60);
          }, 60);
        }, 120);
      });
      root.querySelectorAll('[data-rate-edit]').forEach((b) => b.addEventListener('click', () => {
        const u = b.dataset.rateEdit;
        const implId = V.calculator.impl || 'jutaai';
        const impl = TW.IMPLEMENTS.find((i) => i.id === implId) || TW.IMPLEMENTS[0];
        const rates = TW.db.rates[implId] || impl.rates || {};
        const cur = rates[u];
        U.modal({
          title: 'दर बदलें — ' + impl.name + ' (' + u + ')',
          size: 'narrow',
          body: '<div class="field"><label>₹ प्रति ' + u + '</label><input class="input" type="number" id="rateIn" value="' + (cur || 0) + '"></div>' +
            '<div class="note-box" style="margin-top:10px">क्षेत्र ' + TW.esc(TW.db.region.name) + ' की गुणक ' + (TW.db.region.multiplier || 1) + ' इसमें पहले से लगी है।</div>',
          footer: '<button class="btn btn-ghost" data-close>रहने दें</button><button class="btn btn-primary" id="rateSave">सेव करें</button>'
        }).root.querySelector('#rateSave').addEventListener('click', (e) => {
          const inp = e.target.closest('.modal').querySelector('#rateIn');
          rates[u] = TW.num(inp.value);
          TW.save(); U.toast('दर सेव हो गई', 'ok');
          e.target.closest('.modal-back').remove();
          TW.app.refresh();
        });
      }));
      V.bindCommon(root);
    }
  };

  /* =============================================================
     SETTINGS
     ============================================================= */
  V.settings = {
    render: function (noHead) {
      let html = '<div class="view stack">';
      if (!noHead) html += head('सेटिंग्स', 'रेट, क्षेत्र, डेटा बैकअप');

      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('pin') + 'क्षेत्र और रेट</div></div>' +
        '<div class="grid g-2">' +
        '<div class="field"><label>क्षेत्र का नाम</label><input class="input" id="setRegion" value="' + TW.esc(TW.db.region.name) + '"><span class="hint">जैसे — मधेपुर, सोहपुर</span></div>' +
        '<div class="field"><label>गुणक (मल्टीप्लायर)</label><input class="input" type="number" step="0.05" id="setMult" value="' + (TW.db.region.multiplier || 1) + '"><span class="hint">1.10 = सब दर 10% ज़्यादा</span></div>' +
        '</div>' +
        '<div class="row mt"><button class="btn btn-primary" id="saveRegion">' + U.svg('check') + 'सेव करें</button></div></div>';

      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('tractor') + 'पूरा रेट कार्ड</div><div class="card-sub">हर इम्प्लीमेंट × माप</div></div>' +
        '<div class="table-wrap"><table class="tbl"><thead><tr><th>काम</th><th>माप</th><th>दर (₹)</th></tr></thead><tbody>' +
        TW.IMPLEMENTS.map((i) => {
          const r = TW.db.rates[i.id] || {};
          return i.units.map((u, ui) => '<tr>' + (ui === 0 ? '<td rowspan="' + i.units.length + '"><b>' + TW.esc(i.name) + '</b></td>' : '') +
            '<td>' + u + '</td><td><input class="input" style="width:120px" type="number" data-impl="' + i.id + '" data-unit="' + u + '" value="' + (r[u] || 0) + '"></td></tr>').join('');
        }).join('') + '</tbody></table></div></div>';

      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('calendar') + 'सीजन</div></div>' +
        '<div class="table-wrap"><table class="tbl"><thead><tr><th>सीजन</th><th>फसल</th><th>काम</th><th>बिल</th><th>डीजल</th><th>शुद्ध</th></tr></thead><tbody>' +
        TW.seasonList().map((s) => {
          const p = TW.seasonPL(s.id);
          return '<tr><td><b>' + TW.esc(s.label) + '</b></td><td><span class="tag crop">' + TW.esc(s.crop) + '</span></td>' +
            '<td>' + p.entries.length + '</td><td class="t-num">' + TW.money(p.billed) + '</td><td class="t-num neg">' + TW.money(p.diesel) + '</td>' +
            '<td class="t-num ' + (p.net >= 0 ? 'pos' : 'neg') + '">' + TW.money(p.net) + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';

      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('file') + 'डेटा</div>' +
        '<div class="card-sub">बैकअप → नेव में "बैकअप" (एक बटन)</div></div>' +
        '<div class="note-box">🔒 सारा डेटा इसी फ़ोन के अंदर (localStorage) सुरक्षित है — इंटरनेट की ज़रूरत नहीं। ' +
        'Firebase + Supabase में अपने आप सेव होता है। बैकअप फ़ाइल नेव के "बैकअप" बटन से बनती है।</div>' +
        '<div class="divider"></div>' +
        '<div class="kv"><span>कुल किसान</span><b>' + TW.db.farmers.length + '</b></div>' +
        '<div class="kv"><span>कुल एंट्री</span><b>' + TW.db.entries.length + '</b></div>' +
        '<div class="kv"><span>डीजल एंट्री</span><b>' + TW.db.diesel.length + '</b></div>' +
        '<div class="kv"><span>स्टोरेज इस्तेमाल</span><b>' + Math.round((JSON.stringify(TW.db).length / 1024)) + ' KB</b></div>' +
        '</div>';

      html += '<div class="card"><div class="card-h"><div class="card-t">' + U.svg('tractor') + 'ब्रांड</div></div>' +
        '<div class="row" style="gap:14px;align-items:center">' +
        '<div style="width:96px;height:76px;background:radial-gradient(circle at 40% 30%,#fffdf6,#f0e2c6);border:1px solid var(--border-2);border-radius:14px;display:grid;place-items:center">' +
        '<span style="display:block;width:62px;height:62px;color:var(--green)">' + U.svg('tractor') + '</span></div>' +
        '<div><div style="font-family:var(--font-ser);font-size:20px;color:var(--green)">TRACTOR WALA</div>' +
        '<div style="font-size:13px;color:#8a7864">ट्रैक्टर बही-खाता · मालिक: संजय यादव · बिहार</div>' +
        '<div style="font-size:12px;color:#8a7864;margin-top:4px">आवाज़ से एंट्री · टीना-आधारित हिसाब · पेपर-फड़ रसीद · डायरी का सबूत</div></div></div></div>';

      html += '</div>';
      return html;
    },
    mount: function (root) {
      document.getElementById('saveRegion').addEventListener('click', () => {
        TW.db.region.name = document.getElementById('setRegion').value || 'मधेपुर';
        TW.db.region.multiplier = TW.num(document.getElementById('setMult').value) || 1;
        TW.save(); U.toast('सेटिंग सेव हो गई', 'ok'); TW.app.refresh();
      });
      root.querySelectorAll('[data-impl][data-unit]').forEach((inp) => {
        inp.addEventListener('change', () => {
          TW.db.rates[inp.dataset.impl] = TW.db.rates[inp.dataset.impl] || {};
          TW.db.rates[inp.dataset.impl][inp.dataset.unit] = TW.num(inp.value);
          TW.save(); U.toast('दर सेव हो गई', 'ok');
        });
      });
      V.bindCommon(root);
    }
  };
})();
