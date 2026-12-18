/* =============================================================
   TRACTOR WALA — Data layer (db.js)
   Local-first ledger for Sanjay Yadav (Tractor WALA, Bihar)
   ============================================================= */
(function () {
  const TW = (window.TW = window.TW || {});
  const KEY = 'tw_db_v1';

  /* ---------------------------------------------------------
     constants
     --------------------------------------------------------- */
  /* बिहार (दरभंगा/मधुबनी) की असली फसलें — कृषि विभाग व PMFBY के जिला-वार कैलेंडर के अनुसार */
  TW.CROPS = ['धान', 'गेहूँ', 'मक्का', 'मसूरी', 'अरहर', 'सरसों', 'तिल', 'आलू', 'मूँग', 'उरद', 'चना', 'जौ', 'सोयाबीन', 'सनई', 'ज्वार', 'ऊस', 'लसिम'];

  /* मिथिला की नाप की इकाइयाँ — ढाला = बोझा (बिहार की न्यूनतम मजदूरी की सरकारी इकाई)
     (नीचे दोबारा डाली गई सूची हटा दी गई — दो सूचियों से एक ही रखा, ताकि ढाला/बेर/कुंडी/मोर भी बने रहें) */

  /* पेमेंट का तरीका — बिहार की असली बातें (नकद, अग्रिम, उपज/ढाला-देय, मंडी-बंधी, बटाई) */
  TW.PAY_MODES = [
    { id: 'cash', label: 'नगद' },
    { id: 'upi', label: 'ऑनलाइन / UPI' },
    { id: 'advance', label: 'अग्रिम (बुकिंग पर)' },
    { id: 'installment', label: 'किस्त' },
    { id: 'crop', label: 'उपज / ढाला-देय' },
    { id: 'mandi', label: 'मंडी-बंधी (उपज बिक्री से)' },
    { id: 'batai', label: 'बटाई / अंश' },
    { id: 'pending', label: 'अभी बकाया' }
  ];
  TW.UNITS = ['टीना', 'आदमी', 'कट्ठा', 'बीघा', 'एकड़', 'ट्रिप', 'बोरी', 'मन', 'क्विंटल', 'घंटा', 'ढाला', 'बेर', 'कुंडी', 'मोर', 'टोला'];

  /* दरें बिहार (दरभंगा/मधुबनी) के असली बाज़ार से — अपने इलाके में बदल लें
     (कट्ठा ≈ 20–22 प्रति एकड़ उत्तर बिहार में) */
  TW.IMPLEMENTS = [
    { id: 'jutaai', name: 'जुताई', units: ['टीना', 'आदमी', 'कट्ठा', 'बीघा', 'एकड़', 'घंटा'],
      rates: { 'टीना': 120, 'आदमी': 150, 'कट्ठा': 60, 'बीघा': 700, 'एकड़': 1200, 'घंटा': 700 } },
    { id: 'buvai', name: 'बुवाई (सीड ड्रिल)', units: ['टीना', 'आदमी', 'कट्ठा', 'बीघा', 'एकड़', 'घंटा'],
      rates: { 'टीना': 90, 'आदमी': 110, 'कट्ठा': 40, 'बीघा': 550, 'एकड़': 800, 'घंटा': 400 } },
    { id: 'kaltchi', name: 'कल्ची / खेताई (रोटावेटर)', units: ['टीना', 'आदमी', 'कट्ठा', 'बीघा', 'एकड़', 'घंटा'],
      rates: { 'टीना': 110, 'आदमी': 135, 'कट्ठा': 55, 'बीघा': 650, 'एकड़': 1200, 'घंटा': 450 } },
    { id: 'niraee', name: 'निराई / गुड़ाई', units: ['टीना', 'आदमी', 'कट्ठा', 'बीघा', 'घंटा'],
      rates: { 'टीना': 80, 'आदमी': 95, 'कट्ठा': 40, 'बीघा': 500, 'घंटा': 350 } },
    { id: 'dhulai', name: 'ढुलाई (ट्रॉली)', units: ['ट्रिप', 'टीना', 'घंटा'],
      rates: { 'ट्रिप': 600, 'टीना': 150, 'घंटा': 450 } },
    { id: 'dani', name: 'दंवरी / थ्रेशर', units: ['ढाला', 'बेर', 'बोरी', 'मन', 'क्विंटल', 'ट्रिप'],
      rates: { 'ढाला': 500, 'बेर': 50, 'बोरी': 25, 'मन': 300, 'क्विंटल': 2200, 'ट्रिप': 600 } },
    { id: 'kataai', name: 'कटाई (हार्वेस्टर)', units: ['टीना', 'आदमी', 'कट्ठा', 'बीघा', 'एकड़'],
      rates: { 'टीना': 100, 'आदमी': 120, 'कट्ठा': 75, 'बीघा': 650, 'एकड़': 1500 } },
    { id: 'nalai', name: 'नलाई / सिंचाई', units: ['घंटा', 'टीना', 'एकड़'],
      rates: { 'घंटा': 600, 'टीना': 130, 'एकड़': 800 } }
  ];

  TW.MONTHS = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवम्बर', 'दिसंबर'];
  TW.DAYS = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];

  /* ---------------------------------------------------------
     small helpers
     --------------------------------------------------------- */
  const pad = (n) => String(n).padStart(2, '0');
  /* पंक्ति पर "बदला गया" का समय — सिंक में तय करने के लिए कि
     लोकल नया है या सर्वर वाला (पुराना डेटा मिटे नहीं) */
  TW.touch = function (row) { if (row) row.updatedAt = Date.now(); return row; };

  TW.uid = (p = 'x') => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  /* नई पंक्ति जोड़ो + updatedAt लगाओ
     (TW.touch(TW.db.x.push({...})) गलत था — push() नंबर लौटाता है, ऑब्जेक्ट नहीं,
      इसलिए नई पंक्ति पर updatedAt कभी नहीं लगता था और सिंक-मर्ज की टाइमस्टैम्प तुलना टूटती थी) */
  TW.pushRow = function (table, row) {
    if (!Array.isArray(table)) return null;
    const r = TW.touch(row);
    table.push(r);
    return r;
  };
  TW.num = (v) => {
    const n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, ''));
    return isNaN(n) ? 0 : n;
  };
  TW.money = (n) => '₹' + Math.round(TW.num(n)).toLocaleString('en-IN');
  TW.moneyShort = (n) => {
    n = TW.num(n);
    const a = Math.abs(n);
    if (a >= 10000000) return '₹' + (n / 10000000).toFixed(2).replace(/\.00$/, '') + 'Cr';
    if (a >= 100000) return '₹' + (n / 100000).toFixed(2).replace(/\.00$/, '') + 'L';
    if (a >= 1000) return '₹' + (n / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
    return '₹' + Math.round(n);
  };
  TW.iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  TW.today = () => TW.iso(new Date());
  TW.parseISO = (s) => { const p = String(s || '').split('-').map(Number); return new Date(p[0], (p[1] || 1) - 1, p[2] || 1); };
  TW.nowTime = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  TW.fmtDate = (iso) => { const d = TW.parseISO(iso); return d.getDate() + ' ' + TW.MONTHS[d.getMonth()] + ' ' + d.getFullYear(); };
  TW.fmtDateShort = (iso) => { const d = TW.parseISO(iso); return pad(d.getDate()) + '-' + pad(d.getMonth() + 1) + '-' + String(d.getFullYear()).slice(2); };
  TW.fmtDay = (iso) => { const d = TW.parseISO(iso); return TW.DAYS[d.getDay()]; };
  /* पूरा डेट — दिन, महीना, साल */
  TW.fmtDateFull = function (iso) {
    if (!iso) return '';
    const d = TW.parseISO(String(iso).slice(0, 10));
    if (isNaN(d.getTime())) return String(iso);
    return d.getDate() + ' ' + TW.MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  };
  /* समय — "दोपहर 5:20 बजे" */
  TW.fmtTime = function (t) {
    if (!t) return '';
    const p = String(t).split(':');
    let h = parseInt(p[0], 10); if (isNaN(h)) return String(t);
    const m = p[1] || '00';
    const ap = h < 12 ? 'सुबह' : (h < 16 ? 'दोपहर' : 'रात');
    let h12 = h % 12; if (!h12) h12 = 12;
    return ap + ' ' + h12 + ':' + m + ' बजे';
  };
  TW.relDate = (iso) => {
    const t = TW.today(), y = TW.iso(new Date(Date.now() - 864e5)), tm = TW.iso(new Date(Date.now() - 2 * 864e5));
    if (iso === t) return 'आज';
    if (iso === y) return 'कल';
    if (iso === tm) return 'परसों';
    return '';
  };
  TW.monthKey = (iso) => String(iso).slice(0, 7);
  TW.monthLabel = (mk) => { const p = mk.split('-'); return TW.MONTHS[+p[1] - 1] + ' ' + p[0]; };
  TW.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------------------------------------------------------
     seasons
     --------------------------------------------------------- */
  TW.buildSeasons = (now) => {
    const y = now.getFullYear(), list = [];
    for (let yy = y - 2; yy <= y + 1; yy++) {
      list.push({ id: 's_rice_' + yy, label: 'धान सीजन ' + yy, crop: 'धान', start: yy + '-06-10', end: yy + '-11-20', color: '#2e4a3b' });
      list.push({ id: 's_maize_' + yy, label: 'मक्का सीजन ' + yy, crop: 'मक्का', start: yy + '-03-05', end: yy + '-09-10', color: '#d8a441' });
      list.push({ id: 's_wheat_' + yy, label: 'गेहूँ सीजन ' + yy + '-' + (yy + 1), crop: 'गेहूँ', start: yy + '-10-05', end: (yy + 1) + '-03-31', color: '#a87038' });
      list.push({ id: 's_arhar_' + yy, label: 'अरहर सीजन ' + yy, crop: 'अरहर', start: yy + '-04-10', end: yy + '-09-15', color: '#2f4257' });
    }
    return list;
  };
  TW.seasonById = (id) => TW.db.seasons.find((s) => s.id === id) || null;
  TW.seasonForDate = (dateIso, crop) => {
    const list = TW.db.seasons;
    const inRange = list.filter((s) => dateIso >= s.start && dateIso <= s.end);
    if (crop) {
      const m = inRange.find((s) => s.crop === crop);
      if (m) return m;
    }
    /* फसल का अपना सीजन सहीजन (आने वाला या पिछला) — यह हमेशा फसल के सीजन में रहता है,
       किसी दूसरे फसल के सीजन में नहीं।
       (बग: पहले यहां "कोई भी सीजन" चुन लेता था,
       इसलिए हर सीजन का अलग हिसाब गलत था) */
    if (crop) {
      const byCrop = list.filter((s) => s.crop === crop).sort((a, b) => a.start.localeCompare(b.start));
      if (byCrop.length) {
        const future = byCrop.find((s) => s.end >= dateIso);
        return future || byCrop[byCrop.length - 1];
      }
    }
    if (inRange.length) return inRange.sort((a, b) => (a.crop === crop ? -1 : 1))[0];
    return list.slice().sort((a, b) => b.start.localeCompare(a.start))[0];
  };
  TW.activeSeason = () => {
    const t = TW.today();
    const cur = TW.db.seasons.find((s) => t >= s.start && t <= s.end);
    if (cur) return cur;
    return TW.db.seasons.slice().sort((a, b) => b.start.localeCompare(a.start))[0];
  };
  TW.seasonList = () => TW.db.seasons.slice().sort((a, b) => b.start.localeCompare(a.start));

  /* ---------------------------------------------------------
     default state
     --------------------------------------------------------- */
  function emptyDB() {
    const now = new Date();
    return {
      v: 1,
      createdAt: Date.now(),
      counter: 0,
      seasons: TW.buildSeasons(now),
      seasonFilter: 'active',
      rates: JSON.parse(JSON.stringify(TW.IMPLEMENTS.map((i) => ({ id: i.id, rates: i.rates })).reduce((a, x) => (a[x.id] = x.rates, a), {}))),
      region: { name: 'मधेपुर', multiplier: 1 },
      farmers: [], fields: [], entries: [], payments: [],
      openings: [], salaryPayments: [],
      drivers: [], attendance: [], diesel: [], maintenance: [], bookings: [],
      /* स्थायी किसान-delete के marker — पुरानी sync copy को वापस आने से रोकते हैं */
      deletions: [],
      settings: { slips: true, voiceReminder: true, theme: 'paper', demo: true, owner: 'संजय यादव' }
    };
  }

  /* ---------------------------------------------------------
     seed — realistic Bihar demo data (relative to today)
     --------------------------------------------------------- */
  function seedDB() {
    // नमूना (demo) डेटा अब नहीं बनता — ऐप साफ़ खुलता है, सिर्फ़ असली काम भरो
    var db = emptyDB();
    TW.db = db;
    db.settings.demo = false;
    return db;
  }

  TW.load = function () {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const d = JSON.parse(raw);
      if (!d || d.v !== 1 || !Array.isArray(d.farmers)) return null;
      return d;
    } catch (e) { return null; }
  };
  let saveTimer = null;
  TW.save = function (immediate, silent) {
    const doSave = () => {
      try { localStorage.setItem(KEY, JSON.stringify(TW.db)); } catch (e) { console.warn('save failed', e); }
      /* silent = सर्वर से आया हिसाब — वहाँ वापस भेजने की ज़रूरत नहीं (लूप बनता था) */
      if (TW.sync && !silent) { try { TW.sync.stampDirty(); TW.sync.scheduleAuto(); } catch (e) {} }
    };
    if (immediate) { clearTimeout(saveTimer); doSave(); return; }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(doSave, 180);
  };
  TW.reset = function (withSeed) {
    const old = TW.db || {};
    const keepSheet = (old.settings && old.settings.sheet) ? old.settings.sheet : null;
    const keepRegion = old.region ? old.region : null;
    const keepDeletions = Array.isArray(old.deletions) ? old.deletions.slice() : [];
    TW.db = withSeed ? seedDB() : emptyDB();
    TW.db.settings.demo = !!withSeed;
    if (keepSheet) TW.db.settings.sheet = keepSheet;      // Sheet कनेक्शन कभी नहीं टूटे
    if (keepRegion) TW.db.region = keepRegion;            // क्षेत्र/गुणक भी बना रहे
    /* reset के बाद भी पुराने server rows और reused IDs से बचाव बना रहे.
       seed/restore में कोई पुरानी पंक्ति हो तो marker तुरंत लागू करो. */
    TW.db.deletions = keepDeletions;
    TW.db.deletions.slice().forEach((d) => { if (TW.purgeDeletion) TW.purgeDeletion(d); });
    TW.save(true);
  };
  TW.exportJSON = function () {
    const blob = new Blob([JSON.stringify(TW.db, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'tractor-wala-backup-' + TW.today() + '.json';
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };

  /* मास्टर CSV — किसान + काम (एंट्री) + भुगतान, एक ही फ़ाइल।
     पुराना "मास्टर Excel" एक स्थिर Google-Sheet स्नैपशॉट था (हमेशा पुराना) —
     अब यह लाइव डेटा से बनता है, इसलिए कहीं कोई बाइनरी फ़ाइल नहीं चाहिए।
     Excel/LibreOffice में सीधे खुलती है (UTF-8 BOM + CRLF)। */
  TW.exportCSV = function () {
    const db = TW.db || {};
    const fBy = {}; (db.farmers || []).forEach(f => { fBy[f.id] = f; });
    const dBy = {}; (db.drivers || []).forEach(d => { dBy[d.id] = d; });
    const q = (v) => {
      const s = (v === undefined || v === null) ? '' : String(v);
      return (/[",\n\r]/.test(s)) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [];
    const block = (title, head, rows) => {
      lines.push(title);
      lines.push(head.map(q).join(','));
      rows.forEach(r => lines.push(r.map(q).join(',')));
      lines.push('');
    };
    block('किसान', ['नाम', 'मोबाइल', 'गाँव', 'हिसाब पूरा', 'आर्काइव'],
      (db.farmers || []).map(f => [f.name || '', f.phone || '', f.village || '', f.done ? 'हाँ' : '', f.archived ? 'हाँ' : '']));
    block('काम (एंट्री)', ['क्रम', 'तारीख़', 'समय', 'किसान', 'गाँव', 'खेत', 'फ़सल/काम', 'मशीन', 'माप', 'इकाई', 'दर', 'बिल', 'जमा', 'बकाया', 'ड्राइवर', 'नोट'],
      (db.entries || []).slice().sort(TW.sortEntries).map(e => {
        const f = fBy[e.farmerId] || {}; const dr = dBy[e.driverId] || {};
        const amt = TW.num(e.amount), pd = TW.num(e.paid);
        return [e.seq, e.date || '', e.time || '', f.name || '', f.village || '', e.fieldName || '',
          e.crop || '', e.implName || '', TW.num(e.qty), e.unit || '', TW.num(e.rate), amt, pd, amt - pd,
          dr.name || '', e.note || ''];
      }));
    block('भुगतान', ['तारीख़', 'किसान', 'रकम', 'तरीका', 'नोट'],
      (db.payments || []).map(p => {
        const f = fBy[p.farmerId] || {};
        return [p.date || '', f.name || '', TW.num(p.amount), p.mode || '', p.note || ''];
      }));
    const csv = '\ufeff' + lines.join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'TRACTOR-WALA-hisab-' + TW.today() + '.csv';
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    return true;
  };
  TW.importJSON = function (text) {
    const d = JSON.parse(text);
    if (!d || !Array.isArray(d.farmers)) throw new Error('गलत फ़ाइल');
    const currentDeletions = TW.db && Array.isArray(TW.db.deletions) ? TW.db.deletions : [];
    TW.db = d;
    /* मौजूदा markers + backup के markers — पुरानी backup file से deleted farmer वापस न आए */
    TW.db.deletions = currentDeletions.concat(Array.isArray(TW.db.deletions) ? TW.db.deletions : []);
    TW.db.deletions.slice().forEach((d) => { if (TW.applyDeletion) TW.applyDeletion(d); });
    TW.save(true); return true;
  };

  /* ---------------------------------------------------------
     CRUD
     --------------------------------------------------------- */
  TW.farmerById = (id) => TW.db.farmers.find((f) => f.id === id) || null;
  /* नाम साफ़ करो (लिखावट का फ़र्क न रहे) */
  TW.normName = function (s) {
    return String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' ');
  };
  /* हिसाब पूरा (टिक) — पूरे नाम-समूह पर लगता है, ताकि एक ही नाम वाले सारे खाते एक साथ चलें */
  TW.isDone = function (id) {
    const ids = TW.sameNameIds(id);
    return (TW.db.farmers || []).some((f) => ids.indexOf(f.id) >= 0 && f.done);
  };
  TW.doneInfo = function (id) {
    const ids = TW.sameNameIds(id);
    const f = (TW.db.farmers || []).find((x) => ids.indexOf(x.id) >= 0 && x.done);
    return { done: !!f, doneAt: f ? (f.doneAt || '') : '' };
  };
  TW.markDone = function (id, on, date) {
    const ids = TW.sameNameIds(id);
    let n = 0;
    (TW.db.farmers || []).forEach((f) => {
      if (ids.indexOf(f.id) < 0) return;
      if (on) { f.done = true; f.doneAt = date || TW.today(); }
      else { delete f.done; delete f.doneAt; }
      TW.touch(f); n++;
    });
    TW.save();
    return n;
  };
  /* हटाओ — ऐप से छिप जाता है (सर्वर पर डेटा मिटता नहीं, वापस ला सकते हैं) */
  TW.isArchived = function (id) {
    const ids = TW.sameNameIds(id);
    return (TW.db.farmers || []).some((f) => ids.indexOf(f.id) >= 0 && f.archived);
  };
  /* क्लियर = खाता हटा + उसका खेत भी खाली (सब वापस लायक)
     — "डेटा कभी नहीं मिटता": यह आर्काइव है, "हिसाब क्लियर" नाम से दिखता है */
  TW.setArchived = function (id, on) {
    const ids = TW.sameNameIds(id);
    let n = 0;
    (TW.db.farmers || []).forEach((f) => {
      if (ids.indexOf(f.id) < 0) return;
      if (on) {
        f.archived = true; f.archivedAt = TW.today();
        f.cleared = true; f.clearedAt = TW.today();
      } else {
        delete f.archived; delete f.archivedAt;
        delete f.cleared; delete f.clearedAt;
      }
      TW.touch(f); n++;
    });
    /* खेत भी — क्लियर के बाद खेत खाली दिखे, वापस लाने पर फिर दिखे */
    (TW.db.fields || []).forEach((fl) => {
      if (ids.indexOf(fl.farmerId) < 0) return;
      if (on) { fl.archived = true; fl.archivedAt = TW.today(); }
      else { delete fl.archived; delete fl.archivedAt; }
      TW.touch(fl);
    });
    TW.save();
    return n;
  };
  /* जिनका हिसाब क्लियर हुआ — अलग सूची (बेचने/होम पर साफ़ दिखे) */
  TW.clearedList = function () {
    return (TW.db.farmers || []).filter((f) => f.cleared);
  };
  /* हर सीजन का अलग हिसाब (एक नाम = एक प्रोफ़ाइल) */
  TW.farmerSeasonRows = function (farmerId) {
    /* सारे सीजन एक नाम के नीचे हैं (एक नाम = एक प्रोफाइल) */
    let ids;
    if (Array.isArray(farmerId)) {
      ids = farmerId;
    } else {
      const g = TW.sameNameIds ? TW.sameNameIds(farmerId) : [];
      ids = g.length ? g : TW.idsOf(farmerId);
    }
    const list = TW.entriesOf(ids);
    const map = {};
    list.forEach((e) => {
      const k = e.seasonId || 'old';
      const s = TW.seasonById(k);
      map[k] = map[k] || { id: k, label: s ? s.label : 'पुराना हिसाब', billed: 0, paid: 0, count: 0, first: e.date, last: e.date };
      map[k].billed += TW.num(e.amount);
      map[k].paid += TW.num(e.paid);
      map[k].count++;
      if (e.date && e.date < map[k].first) map[k].first = e.date;
      if (e.date && e.date > map[k].last) map[k].last = e.date;
    });
    return Object.keys(map).map((k) => map[k]).map((m) => {
      m.pending = Math.max(0, m.billed - m.paid);
      return m;
    }).sort((a, b) => (a.id < b.id ? 1 : (a.id > b.id ? -1 : 0)));
  };

  /* ID या ID-समूह — दोनों चलते हैं (एक नाम = एक प्रोफ़ाइल) */
  TW.idsOf = function (fid) { return Array.isArray(fid) ? fid : [fid]; };
  /* एक ही नाम वाले सारे खातों के ID — इसी नाम की सारी एंट्री एक प्रोफ़ाइल में */
  TW.sameNameIds = function (id) {
    const f = TW.farmerById(id);
    if (!f) return [];
    const n = TW.normName(f.name);
    const ids = (TW.db.farmers || []).filter((x) => TW.normName(x.name) === n).map((x) => x.id);
    return ids.length ? ids : [id];
  };

  /* ---------------------------------------------------------
     स्थायी किसान-delete (sync-safe)
     ---------------------------------------------------------
     पहले "खाता बंद करें" सिर्फ़ local rows हटाता था; अगली pull में सर्वर
     की पुरानी कॉपी किसान को वापस ले आती थी। अब हर delete का एक marker
     (`deletions`) भी sync होता है। marker पहले पहुँचता/लागू होता है और
     पुराने farmer + उसके linked rows को merge में कभी दुबारा जोड़ने नहीं देता।
     सामान्य "हिसाब क्लियर" पहले जैसा recoverable archive ही रहता है। */
  const DELETE_LOCAL = { farmers: 'farmers', diary: 'entries', payments: 'payments', opening: 'openings', bookings: 'bookings' };
  const uniqueIds = (v) => Array.from(new Set((Array.isArray(v) ? v : (v == null || v === '' ? [] : [v]))
    .filter((x) => x != null && String(x)).map((x) => String(x))));
  const deletionTime = (v) => {
    if (v == null || String(v).trim() === '') return 0;
    const n = Number(v);
    if (isFinite(n)) return n > 0 ? n : 0;
    const parsed = Date.parse(String(v));
    return isNaN(parsed) ? 0 : parsed;
  };
  const freshForDeletion = (d, value) => {
    const createdAt = deletionTime(value), deletedAt = deletionTime(d.deletedAt);
    /* valid deletedAt + same millisecond delete/recreate fresh हो सकता है;
       missing createdAt या deletedAt कभी fresh proof नहीं. updatedAt use नहीं होता. */
    return createdAt > 0 && deletedAt > 0 && createdAt >= deletedAt;
  };
  function deletionNameHit(d, row, local) {
    const marker = TW.normName(d.nameKey || d.name || '');
    if (!marker) return false;
    return [row && row.name, row && row.farmer, row && row.farmerName, local && local.name]
      .some((name) => !!TW.normName(name) && TW.normName(name) === marker);
  }
  function staleFarmerForMarker(d, row) {
    const id = String(row && row.id || '');
    const local = id && TW.farmerById ? TW.farmerById(id) : null;
    if (!deletionNameHit(d, row, local)) return false;
    const createdAt = deletionTime(row.createdAt || row.created_at) || deletionTime(local && local.createdAt);
    return !freshForDeletion(d, createdAt);
  }
  function staleLinkedForMarker(d, row, farmerId) {
    const local = farmerId && TW.farmerById ? TW.farmerById(farmerId) : null;
    if (!deletionNameHit(d, row, local)) return false;
    /* linked row का अपना नया timestamp काफी नहीं; referenced farmer fresh होना चाहिए. */
    const createdAt = deletionTime(local && local.createdAt) ||
      deletionTime(row.farmerCreatedAt || row.farmer_created_at);
    return !freshForDeletion(d, createdAt);
  }

  function normalizeDeletion(d) {
    if (!d) return null;
    const farmerIds = uniqueIds(d.farmerIds && d.farmerIds.length ? d.farmerIds : d.farmerId);
    if (!farmerIds.length) return null;
    const deletedAt = deletionTime(d.deletedAt);
    const rows = {};
    Object.keys(DELETE_LOCAL).forEach((t) => { rows[t] = uniqueIds(d.rows && d.rows[t]); });
    return {
      id: String(d.id || ('farmer_' + farmerIds.slice().sort().join('_'))),
      farmerId: String(d.farmerId || farmerIds[0]),
      farmerIds: farmerIds,
      name: String(d.name || ''), nameKey: String(d.nameKey || TW.normName(d.name || '')),
      deletedAt: deletedAt, updatedAt: deletionTime(d.updatedAt) || deletedAt,
      rows: rows
    };
  }

  /* कोई sync row किस delete marker से रोकी जाएगी? Direct ID/captured row ID
     हमेशा block होता है. Same-name match में केवल proven fresh ID छूटता है. */
  TW.deletionForRow = function (table, row) {
    if (!row || table === 'deletions' || !DELETE_LOCAL[table]) return null;
    const id = String(row.id || '');
    const farmerId = String(row.farmerId || row.farmer_id || '');
    const list = (TW.db && Array.isArray(TW.db.deletions) ? TW.db.deletions : []);
    for (const raw of list) {
      const d = normalizeDeletion(raw);
      if (!d) continue;
      const farmerHit = table === 'farmers' ? d.farmerIds.indexOf(id) >= 0 : d.farmerIds.indexOf(farmerId) >= 0;
      if (farmerHit || (d.rows[table] || []).indexOf(id) >= 0) return d;
      const staleName = table === 'farmers' ? staleFarmerForMarker(d, row) : staleLinkedForMarker(d, row, farmerId);
      if (staleName) return d;
    }
    return null;
  };
  TW.isFarmerDeleted = (id) => !!TW.deletionForRow('farmers', { id: id });
  /* push को पता रहे कि empty table भी remote cleanup माँग सकती है */
  TW.deletionAffectsTable = function (table) {
    if (!DELETE_LOCAL[table] || !TW.db || !Array.isArray(TW.db.deletions)) return false;
    return TW.db.deletions.some((d) => !!normalizeDeletion(d));
  };

  /* marker के farmer + captured row IDs — दोनों तरह की पुरानी कॉपी हटाओ.
     Marker late आने पर already-local stale same-name IDs भी शामिल करो;
     proven fresh IDs और unrelated farmers/linked rows सुरक्षित रहेंगे. */
  TW.purgeDeletion = function (input) {
    const d = normalizeDeletion(input);
    if (!d || !TW.db) return 0;
    const farmerIds = d.farmerIds.slice();
    (TW.db.farmers || []).forEach((row) => {
      const id = String(row && row.id || '');
      if (id && farmerIds.indexOf(id) < 0 && staleFarmerForMarker(d, row)) farmerIds.push(id);
    });
    let removed = 0;
    Object.keys(DELETE_LOCAL).forEach((t) => {
      const key = DELETE_LOCAL[t];
      const arr = Array.isArray(TW.db[key]) ? TW.db[key] : [];
      const rowIds = d.rows[t] || [];
      TW.db[key] = arr.filter((r) => {
        const id = String(r && r.id || '');
        const farmerId = String(r && (r.farmerId || r.farmer_id) || '');
        const hit = rowIds.indexOf(id) >= 0 ||
          (t === 'farmers' ? farmerIds.indexOf(id) >= 0 : farmerIds.indexOf(farmerId) >= 0);
        if (hit) removed++;
        return !hit;
      });
    });
    TW.db.fields = (TW.db.fields || []).filter((f) => {
      const hit = farmerIds.indexOf(String(f && f.farmerId || '')) >= 0;
      if (hit) removed++;
      return !hit;
    });
    return removed;
  };

  /* दूर के device से आया marker मिलाओ, फिर स्थानीय पुरानी पंक्तियाँ साफ़ करो */
  TW.applyDeletion = function (input) {
    const d = normalizeDeletion(input);
    if (!d || !TW.db) return 0;
    TW.db.deletions = Array.isArray(TW.db.deletions) ? TW.db.deletions : [];
    const idx = TW.db.deletions.findIndex((x) => { const n = normalizeDeletion(x); return n && n.id === d.id; });
    let changed = 0, effective = d;
    if (idx < 0) {
      TW.db.deletions.push(d); changed = 1;
    } else {
      const ex = normalizeDeletion(TW.db.deletions[idx]);
      const before = JSON.stringify(ex);
      const newer = d.updatedAt >= ex.updatedAt;
      const merged = newer ? Object.assign({}, ex, d) : Object.assign({}, d, ex);
      merged.farmerIds = uniqueIds((ex.farmerIds || []).concat(d.farmerIds || []));
      merged.rows = {};
      Object.keys(DELETE_LOCAL).forEach((t) => {
        merged.rows[t] = uniqueIds(((ex.rows && ex.rows[t]) || []).concat((d.rows && d.rows[t]) || []));
      });
      merged.updatedAt = Math.max(deletionTime(ex.updatedAt), deletionTime(d.updatedAt));
      effective = normalizeDeletion(merged);
      TW.db.deletions[idx] = effective;
      if (JSON.stringify(effective) !== before) changed = 1;
    }
    return changed + TW.purgeDeletion(effective);
  };

  /* UI से permanent delete — एक नाम वाले linked खाते एक profile हैं, इसलिए
     confirmation में बताकर उनका पूरा समूह और linked हिसाब एक साथ हटता है। */
  TW.deleteFarmer = function (id) {
    const f = TW.farmerById(id);
    if (!f) return null;
    const farmerIds = uniqueIds(TW.sameNameIds(id).concat([id]));
    const inGroup = (r) => farmerIds.indexOf(String(r && r.farmerId || '')) >= 0;
    const now = Date.now();
    const rows = {
      farmers: farmerIds.slice(),
      diary: (TW.db.entries || []).filter(inGroup).map((r) => r.id),
      payments: (TW.db.payments || []).filter(inGroup).map((r) => r.id),
      opening: (TW.db.openings || []).filter(inGroup).map((r) => r.id),
      bookings: (TW.db.bookings || []).filter(inGroup).map((r) => r.id)
    };
    const d = normalizeDeletion({
      id: 'farmer_' + farmerIds.slice().sort().join('_'), farmerId: id, farmerIds: farmerIds,
      name: f.name, nameKey: TW.normName(f.name), deletedAt: now, updatedAt: now, rows: rows
    });
    TW.applyDeletion(d);
    TW.save(true);                 /* localStorage तुरंत + auto-sync schedule */
    return (TW.db.deletions || []).find((x) => x && x.id === d.id) || d;
  };

  TW.farmerName = (id) => { const f = TW.farmerById(id); return f ? f.name : 'अज्ञात'; };
  TW.fieldsOf = (fid) => { const ids = TW.idsOf(fid); return TW.db.fields.filter((x) => ids.indexOf(x.farmerId) >= 0 && !x.archived); };
  TW.entriesOf = (fid) => { const ids = TW.idsOf(fid); return TW.db.entries.filter((e) => ids.indexOf(e.farmerId) >= 0).sort(TW.sortEntries); };
  TW.sortEntries = (a, b) => (a.date === b.date ? a.seq - b.seq : a.date < b.date ? -1 : 1);
  TW.entryById = (id) => TW.db.entries.find((e) => e.id === id) || null;

  TW.findFarmer = (name) => {
    const n = String(name || '').trim().toLowerCase();
    if (!n) return null;
    const active = (TW.db.farmers || []).filter((x) => !TW.isFarmerDeleted(x.id));
    let f = active.find((x) => x.name.toLowerCase() === n);
    if (f) return f;
    f = active.find((x) => x.name.toLowerCase().includes(n) || n.includes(x.name.toLowerCase()));
    return f || null;
  };
  TW.ensureFarmer = (name, phone, village) => {
    const existing = TW.findFarmer(name);
    if (existing) {
      if (phone && !existing.phone) { existing.phone = phone; TW.touch(existing); TW.save(); }
      /* नया काम शुरू हो गया तो खाता फिर से चालू (हिसाब पूरा/हटाया हट जाए) */
      const gids = TW.sameNameIds(existing.id);
      let revived = false;
      (TW.db.farmers || []).forEach((f) => {
        if (gids.indexOf(f.id) < 0) return;
        if (f.archived) { delete f.archived; delete f.archivedAt; revived = true; }
        if (f.done) { delete f.done; delete f.doneAt; revived = true; }
        if (revived) TW.touch(f);
      });
      if (revived) TW.save();
      return { farmer: existing, created: false };
    }
    /* ID = K001, K002… — शीट के किसान-सूची टेम्पलेट से exactly मेल खाता है,
       इसलिए शीट और Firebase दोनों में एक ही किसान की ID एक जैसी रहती है */
    const used = {};
    (TW.db.farmers || []).forEach((x) => { if (x && x.id) used[String(x.id).toUpperCase()] = 1; });
    /* मिटाए ID दोबारा use न हों — नहीं तो उनका पुराना delete marker नए किसान को भी रोक देगा */
    (TW.db.deletions || []).forEach((d) => {
      const ids = Array.isArray(d.farmerIds) && d.farmerIds.length ? d.farmerIds : [d.farmerId];
      ids.forEach((x) => { if (x) used[String(x).toUpperCase()] = 1; });
    });
    let n = 1, id = '';
    do { id = 'K' + String(n).padStart(3, '0'); n++; } while (used[id]);
    const f = TW.touch({ id: id, name: String(name).trim(), phone: phone || '', village: village || '', note: '', createdAt: Date.now() });
    TW.db.farmers.push(f); TW.save();
    return { farmer: f, created: true };
  };
  TW.ensureField = (farmerId, name, area) => {
    const n = String(name || '').trim();
    let fl = TW.db.fields.find((x) => x.farmerId === farmerId && x.name.toLowerCase() === n.toLowerCase());
    if (!fl) {
      fl = TW.touch({ id: TW.uid('fl'), farmerId, name: n || 'मुख्य खेत', area: TW.num(area) || 0, unit: 'एकड़', createdAt: Date.now() });
      TW.db.fields.push(fl); TW.save();
    }
    return fl;
  };
  TW.nextSeq = function () { TW.db.counter = (TW.db.counter || 0) + 1; return TW.db.counter; };

  TW.addEntry = function (e) {
    e.id = TW.uid('e');
    e.seq = TW.nextSeq();
    e.createdAt = Date.now();
    e.locked = true;
    e.paid = TW.num(e.paid);
    e.amount = TW.num(e.amount);
    TW.touch(e);
    TW.db.entries.push(e);
    /* नया काम = हिसाब फिर से चालू (टिक हट जाए) */
    if (e.farmerId && TW.markDone) {
      const gids = TW.sameNameIds(e.farmerId);
      let revived = false;
      (TW.db.farmers || []).forEach((f) => {
        if (gids.indexOf(f.id) < 0) return;
        if (f.done) { delete f.done; delete f.doneAt; revived = true; TW.touch(f); }
        if (f.archived) { delete f.archived; delete f.archivedAt; revived = true; TW.touch(f); }
      });
      if (revived) TW.save();
    }
    TW.save();
    return e;
  };
  TW.updateEntry = function (id, patch) {
    const e = TW.entryById(id); if (!e) return null;
    Object.assign(e, patch);
    TW.touch(e);
    TW.save(); return e;
  };
  TW.removeEntry = function (id) {
    TW.db.entries = TW.db.entries.filter((e) => e.id !== id);
    TW.db.payments = TW.db.payments.filter((p) => !(p.allocations || []).some((a) => a.entryId === id));
    TW.save();
  };

  /* payments — FIFO allocation: पहले पुराना बकाया, फिर सबसे पुरानी डायरी एंट्री */
  TW.addPayment = function (farmerId, amount, mode, date, note) {
    amount = TW.num(amount);
    let left = amount;
    const allocations = [];
    const opAlloc = [];

    /* 1) पिछला बकाया (opening) — सबसे पुराने से */
    const opens = (TW.db.openings || []).filter((o) => o.farmerId === farmerId)
      .sort((a, b) => String(a.oldSeason || a.createdAt).localeCompare(String(b.oldSeason || b.createdAt)));
    opens.forEach((o) => {
      if (left <= 0.5) return;
      const due = TW.num(o.amount) - TW.num(o.paid);
      if (due <= 0.5) return;
      const give = Math.min(due, left);
      o.paid = TW.num(o.paid) + give;
      opAlloc.push({ openingId: o.id, amt: give });
      left -= give;
    });

    /* 2) काम की एंट्री (FIFO — सबसे पुरानी पहले) */
    const pend = TW.entriesOf(farmerId).filter((e) => e.amount - e.paid > 0.5);
    pend.forEach((e) => {
      if (left <= 0.5) return;
      const due = e.amount - e.paid;
      const give = Math.min(due, left);
      e.paid = TW.num(e.paid + give);
      if (e.mode === 'pending' && give > 0) e.mode = mode === 'upi' ? 'upi' : 'cash';
      allocations.push({ entryId: e.id, amt: give });
      left -= give;
    });
    const p = TW.touch({
      id: TW.uid('p'), farmerId: farmerId, amount, mode: mode || 'cash', date: date || TW.today(),
      note: note || '', allocations, openingAllocations: opAlloc, createdAt: Date.now()
    });
    TW.db.payments.push(p);
    TW.save();
    return { payment: p, allocated: amount - left, unallocated: left };
  };

  /* पुराने सीजन का बकाया (Sheet: पिछला_बकाया) */
  TW.addOpening = function (farmerId, crop, oldSeason, amount, note) {
    const o = TW.touch({
      id: TW.uid('op'), farmerId: farmerId, crop: crop || 'धान',
      oldSeason: oldSeason || '', amount: TW.num(amount), paid: 0,
      note: note || '', createdAt: Date.now()
    });
    TW.db.openings = TW.db.openings || [];
    TW.db.openings.push(o);
    TW.save();
    return o;
  };
  TW.openingsOf = function (farmerId) {
    const ids = TW.idsOf(farmerId);
    return (TW.db.openings || []).filter((o) => ids.indexOf(o.farmerId) >= 0);
  };
  TW.openingDue = function (farmerId) {
    return TW.sum(TW.openingsOf(farmerId), (o) => Math.max(0, TW.num(o.amount) - TW.num(o.paid)));
  };
  TW.openingPaid = function (farmerId) {
    return TW.sum(TW.openingsOf(farmerId), (o) => TW.num(o.paid));
  };

  /* ड्राइवर को पगार देना (Sheet: पगार_भुगतान) */
  TW.addSalaryPayment = function (driverId, forMonth, amount, date, note) {
    const p = TW.touch({
      id: TW.uid('sp'), driverId: driverId, forMonth: forMonth || TW.monthKey(date || TW.today()),
      amount: TW.num(amount), date: date || TW.today(), note: note || '', createdAt: Date.now()
    });
    TW.db.salaryPayments = TW.db.salaryPayments || [];
    TW.db.salaryPayments.push(p);
    TW.save();
    return p;
  };
  TW.salaryPaidOf = function (driverId, monthKey) {
    return TW.sum((TW.db.salaryPayments || []).filter((p) => p.driverId === driverId && (!monthKey || p.forMonth === monthKey)), (p) => p.amount);
  };
  TW.driverById = function (id) {
    return (TW.db.drivers || []).find((d) => d.id === id) || null;
  };
  /* ड्राइवर का नाम → ID (सर्वर पर नाम के साथ भेजा गया था, अब ID वापस चाहिए) */
  TW.driverIdByName = function (name) {
    const n = String(name || '').trim().toLowerCase();
    if (!n) return '';
    const list = TW.db.drivers || [];
    const hit = list.find((d) => String(d.name || '').trim().toLowerCase() === n);
    return hit ? hit.id : '';
  };
  /* एंट्री पर ड्राइवर का लिंक वापस जोड़ो — सिंक के बाद
     (टेबल-ऑर्डर में डायरी ड्राइवर से पहले मिलती है, इसलिए नाम से दोबारा देखना पड़ता है) */
  TW.resolveEntryDrivers = function () {
    let n = 0;
    (TW.db.entries || []).forEach((e) => {
      if (e.driverId) return;
      const nm = e.driverName || '';
      if (!nm) return;
      const id = TW.driverIdByName(nm);
      if (id) { e.driverId = id; n++; }
    });
    return n;
  };

  /* नया खाता — इस फ़ोन का सारा डेटा साफ़ (रेट कार्ड/PIN/सेटिंग बनी रहती हैं)
     सर्वर का डेटा नहीं हटता — वो अलग (SQL) से साफ़ होता है। */
  TW.resetLocal = function () {
    ['farmers', 'fields', 'entries', 'payments', 'openings', 'salaryPayments',
     'drivers', 'attendance', 'diesel', 'maintenance', 'bookings', 'rows'].forEach((k) => {
      if (TW.db[k]) TW.db[k] = [];
    });
    TW.db.counter = 0;
    TW.save(true, true);
    return true;
  };
  /* सिर्फ़ नमूना (demo) डेटा हटाओ — असली रिकॉर्ड कभी नहीं */
  TW.clearDemoLocal = function () {
    const keep = (arr) => (arr || []).filter((x) => !x.demo);
    TW.db.farmers = keep(TW.db.farmers);
    TW.db.fields = keep(TW.db.fields);
    TW.db.entries = keep(TW.db.entries);
    TW.db.payments = keep(TW.db.payments);
    TW.db.openings = keep(TW.db.openings);
    TW.db.salaryPayments = keep(TW.db.salaryPayments);
    TW.db.drivers = keep(TW.db.drivers);
    TW.db.attendance = keep(TW.db.attendance);
    TW.db.diesel = keep(TW.db.diesel);
    TW.db.maintenance = keep(TW.db.maintenance);
    TW.db.bookings = keep(TW.db.bookings);
    if (TW.db.settings) TW.db.settings.demo = false;
    TW.save(true);
    return true;
  };

  /* ड्राइवर — नाम, मोबाइल, महीने की फिक्स पगार */
  TW.addDriver = function (name, phone, salary, joinedAt) {
    const n = String(name || '').trim();
    if (!n) return null;
    const d = TW.touch({
      id: TW.uid('d'), name: n, phone: String(phone || '').trim(),
      salary: TW.num(salary) || 0, joinedAt: joinedAt || TW.today(),
      leftAt: '', status: 'चालू', createdAt: Date.now()
    });
    TW.db.drivers.push(d);
    TW.save();
    return d;
  };
  TW.setDriverSalary = function (id, amount) {
    const d = TW.db.drivers.find((x) => x.id === id);
    if (!d) return null;
    d.salary = TW.num(amount) || 0;
    TW.touch(d);
    TW.save();
    return d;
  };
  /* इस महीने की पगार दी जा चुकी है या नहीं — salaryPayments से (वो सिंक होता है) */
  TW.driverSalaryPaid = function (driverId, monthKey) {
    return (TW.db.salaryPayments || []).find(
      (p) => p.driverId === driverId && (p.forMonth || TW.monthKey(p.date)) === monthKey) || null;
  };
  TW.driverMonthWork = function (driverId, monthKey) {
    const list = TW.db.entries.filter((e) => e.driverId === driverId && TW.monthKey(e.date) === monthKey);
    return { count: list.length, billed: TW.sum(list, (e) => e.amount), paid: TW.sum(list, (e) => e.paid), list: list };
  };

  /* ---------------------------------------------------------
     सफ़ाई: टेस्ट/नमूना डेटा जो गलती से सर्वर पर चला गया हो — उसे बही से हटा दो
     (डेटा कभी सर्वर से मिटता नहीं, पर लोकल बही में दिखना भी नहीं चाहिए)
     --------------------------------------------------------- */
  const JUNK_NAMES = ['टेस्ट किसान', 'बकाया किसान', 'टेस्ट बुकिंग', 'मोहन सिंह'];
  /* एक बार की सफ़ाई — 26-29 नवम्बर की टेस्टिंग से बची हुई पंक्तियाँ
     (मेरे टेस्ट ने ग़लती से लाइव सर्वर पर पहुँच गई थीं — अब बही में नहीं दिखेंगी) */
  const CLEANUP_IDS = {
    farmers: ['farmers_K001', 'farmers_K002'],
    diary: ['diary_e_mwxhihdk4s7f4', 'diary_e_mwxhihdka7yuv', 'diary_e_mwxhhwo5l36hs', 'diary_e_mwyuilzojutsr', 'diary_e_mx17gok1a3xt2', 'diary_e_mwyl2g1p3e5gj', 'diary_e_mwxh9nu16arik', 'diary_e_mwzrnxrm9i0bh', 'diary_e_mx17jzi46cxzj', 'diary_e_mx1j3vyry43yv', 'diary_e_mwxhbadbykq3i', 'diary_e_mx1iux0qevs5n', 'diary_e_mwzt7qj8pv9v1'],
    payments: ['payments_p_mwxhihdkyhm0e'],
    bookings: ['bookings_bk_mwxhhw1kuu04g', 'bookings_bk_mwyl2feqbxh4o', 'bookings_bk_mwyuilc9sfuow', 'bookings_bk_mx17gnx3fa22e', 'bookings_bk_mwxh9n70vs7dj', 'bookings_bk_mwzrnx4tqj8qq', 'bookings_bk_mx17jyurfn0j7', 'bookings_bk_mx1j3vbkvwsgq', 'bookings_bk_mwxhb9povpr6u', 'bookings_bk_mx1iuwd240gv1', 'bookings_bk_mwzt7pvndq89u', 'bookings_b_mwxhihdlebmbe'],
    expenses: ['expenses_ds_mwxhihdk3s6s4', 'expenses_ds_mwxhhu9t7omhx', 'expenses_ds_mwyl2da4986p5', 'expenses_ds_mwyuijc07jozj', 'expenses_ds_mwzrnuu999ecv', 'expenses_ds_mx17gm0p6v763', 'expenses_ds_mwxh9lghkuzyj', 'expenses_ds_mx17jwvep6k6t', 'expenses_ds_mx1iuua0gow36', 'expenses_ds_mx1j3tedpoc5h', 'expenses_ds_mwxhb7ymhknj9', 'expenses_ds_mwzt7np2mqyea'],
    drivers: ['drivers_d_mwxhihdkl67lp'],
  };
  TW.sweepTestData = function () {
    const junk = {};
    (TW.db.farmers || []).forEach((f) => {
      if (f && JUNK_NAMES.indexOf(String(f.name || '').trim()) >= 0) junk[f.id] = 1;
    });
    const hasJunk = Object.keys(junk).length > 0;
    const byName = (arr) => (arr || []).filter((x) => JUNK_NAMES.indexOf(String(x.name || '').trim()) < 0);
    const before = JSON.stringify(TW.db).length;
    if (hasJunk) {
      TW.db.farmers = (TW.db.farmers || []).filter((f) => !junk[f.id]);
      TW.db.fields = (TW.db.fields || []).filter((x) => !junk[x.farmerId]);
      TW.db.entries = (TW.db.entries || []).filter((e) => !junk[e.farmerId]);
      TW.db.payments = (TW.db.payments || []).filter((p) => !junk[p.farmerId]);
      TW.db.openings = (TW.db.openings || []).filter((o) => !junk[o.farmerId]);
    }
    /* टेस्ट से बची ठीक-ठीक पंक्तियाँ (ID से) */
    const dropIds = (arr, tbl) => (arr || []).filter((x) => (CLEANUP_IDS[tbl] || []).indexOf(x.id) < 0);
    TW.db.farmers = dropIds(TW.db.farmers, 'farmers');
    TW.db.entries = dropIds(TW.db.entries, 'diary');
    TW.db.payments = dropIds(TW.db.payments, 'payments');
    TW.db.bookings = dropIds(TW.db.bookings, 'bookings');
    TW.db.diesel = dropIds(TW.db.diesel, 'expenses');
    TW.db.maintenance = dropIds(TW.db.maintenance, 'expenses');
    TW.db.drivers = dropIds(TW.db.drivers, 'drivers');

    TW.db.bookings = byName(TW.db.bookings);
    TW.db.drivers = byName(TW.db.drivers);
    TW.db.diesel = (TW.db.diesel || []).filter((d) => !/टेस्ट/.test(String(d.note || '') + String(d.vehicle || '')));
    TW.db.maintenance = (TW.db.maintenance || []).filter((d) => !/टेस्ट/.test(String(d.part || '') + String(d.note || '')));
    const after = JSON.stringify(TW.db).length;
    if (after !== before) { TW.save(true); return true; }
    return false;
  };

  /* ---------------------------------------------------------
     computations
     --------------------------------------------------------- */

  TW.sum = (arr, fn) => arr.reduce((a, x) => a + TW.num(fn ? fn(x) : x), 0);

  TW.farmerStats = function (farmerId, seasonId) {
    let list = TW.entriesOf(farmerId);
    if (seasonId && seasonId !== 'all') list = list.filter((e) => e.seasonId === seasonId);
    const billed = TW.sum(list, (e) => e.amount);
    const paidEntry = TW.sum(list, (e) => e.paid);
    const opens = TW.openingsOf(farmerId);
    const openingDue = TW.sum(opens, (o) => Math.max(0, TW.num(o.amount) - TW.num(o.paid)));
    const openingPaid = TW.sum(opens, (o) => TW.num(o.paid));
    const paid = paidEntry + openingPaid;
    const pending = Math.max(0, billed - paidEntry + openingDue);
    const area = TW.sum(TW.fieldsOf(farmerId), (f) => f.area);
    const days = new Set(list.map((e) => e.date)).size;
    return { entries: list, billed, paid, pending, openingDue, openingPaid, area, days, count: list.length };
  };

  TW.cropSplit = function (farmerId, seasonId) {
    let list = TW.entriesOf(farmerId);
    if (seasonId && seasonId !== 'all') list = list.filter((e) => e.seasonId === seasonId);
    const map = {};
    list.forEach((e) => {
      const k = e.crop || 'अन्य';
      map[k] = map[k] || { crop: k, billed: 0, paid: 0, pending: 0, count: 0, area: 0, qty: 0, unit: e.unit, opening: 0 };
      map[k].billed += e.amount; map[k].paid += e.paid; map[k].count += 1; map[k].qty += e.qty;
      if (e.unit === 'एकड़' || e.unit === 'बीघा' || e.unit === 'कट्ठा' || e.unit === 'टीना') map[k].area += e.qty;
    });
    /* पिछला बकाया भी उसी फसल के साथ जोड़ो (फसलें आपस में कभी नहीं मिलतीं) */
    TW.openingsOf(farmerId).forEach((o) => {
      const k = o.crop || 'अन्य';
      map[k] = map[k] || { crop: k, billed: 0, paid: 0, pending: 0, count: 0, area: 0, qty: 0, unit: '', opening: 0 };
      map[k].opening += Math.max(0, TW.num(o.amount) - TW.num(o.paid));
    });
    Object.values(map).forEach((m) => { m.pending = Math.max(0, m.billed - m.paid + m.opening); });
    return Object.values(map).sort((a, b) => b.billed - a.billed);
  };

  /* carry-forward: pending from seasons BEFORE the given one */
  TW.openingBalance = function (farmerId, seasonId) {
    if (!seasonId || seasonId === 'all') {
      const pend = TW.entriesOf(farmerId).filter((e) => e.amount - e.paid > 0.5);
      const map = {};
      pend.forEach((e) => {
        const ss = TW.seasonById(e.seasonId);
        const k = ss ? ss.label : (e.seasonId || 'पुराना हिसाब');
        map[k] = (map[k] || 0) + (e.amount - e.paid);
      });
      const years = Object.keys(map).map((k) => ({ label: k, amount: map[k] }));
      return { total: years.reduce((a, y) => a + y.amount, 0), years };
    }
    const s = TW.seasonById(seasonId);
    if (!s) return { total: 0, years: [] };
    const pend = TW.entriesOf(farmerId).filter((e) => e.seasonId && e.seasonId !== seasonId && e.seasonId < seasonId);
    const map = {};
    pend.forEach((e) => {
      const due = e.amount - e.paid;
      if (due <= 0.5) return;
      const ss = TW.seasonById(e.seasonId);
      const k = ss ? ss.label : (e.seasonId || 'पुराना');
      map[k] = (map[k] || 0) + due;
    });
    const years = Object.keys(map).map((k) => ({ label: k, amount: map[k] }));
    return { total: years.reduce((a, y) => a + y.amount, 0), years };
  };

  /* season P&L */
  TW.seasonPL = function (seasonId) {
    const s = TW.seasonById(seasonId);
    const list = TW.db.entries.filter((e) => e.seasonId === seasonId);
    const billed = TW.sum(list, (e) => e.amount);
    const paid = TW.sum(list, (e) => e.paid);
    const pending = Math.max(0, billed - paid);
    const diesel = TW.sum(TW.db.diesel.filter((d) => d.seasonId === seasonId), (d) => d.amount);
    const maint = TW.sum(TW.db.maintenance.filter((d) => d.seasonId === seasonId), (d) => d.amount);
    const litres = TW.sum(TW.db.diesel.filter((d) => d.seasonId === seasonId), (d) => d.litres);
    // driver salary — months overlapped inside the season window
    let salary = 0;
    if (s) {
      const end = s.end < TW.today() ? s.end : TW.today();
      const months = new Set();
      let cur = new Date(s.start + 'T00:00:00');
      const stop = new Date(end + 'T00:00:00');
      let guard = 0;
      while (cur <= stop && guard++ < 40) { months.add(cur.getFullYear() + '-' + (cur.getMonth() + 1)); cur.setMonth(cur.getMonth() + 1); }
      salary = TW.sum(TW.db.drivers, (d) => d.salary) * months.size;
    }
    const expenses = diesel + maint + salary;
    const net = paid - expenses;
    const onAcc = billed - paid;
    return {
      season: s, entries: list, billed, paid, pending: onAcc, receivable: pending,
      diesel, maint, salary, litres, expenses, net,
      profitOnBilled: billed - expenses,
      farmers: new Set(list.map((e) => e.farmerId)).size,
      byCrop: TW.groupSum(list, 'crop'),
      byImpl: TW.groupSum(list, 'implName')
    };
  };
  TW.groupSum = function (list, key) {
    const m = {};
    list.forEach((e) => { const k = e[key] || 'अन्य'; m[k] = (m[k] || 0) + e.amount; });
    return Object.keys(m).map((k) => ({ label: k, value: m[k] })).sort((a, b) => b.value - a.value);
  };

  /* all-season series for charts */
  TW.seasonSeries = function () {
    return TW.seasonList().slice().reverse().filter((s) => {
      const pl = TW.seasonPL(s.id);
      return pl.entries.length || pl.diesel || pl.maint;
    }).map((s) => {
      const pl = TW.seasonPL(s.id);
      return { label: s.label.replace(' सीजन ', ' '), billed: pl.billed, paid: pl.paid, expenses: pl.expenses, net: pl.net, id: s.id };
    });
  };

  TW.monthSeries = function (months, seasonId) {
    const out = [];
    const now = new Date();
    for (let i = months - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const mk = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      let list = TW.db.entries.filter((e) => TW.monthKey(e.date) === mk);
      if (seasonId && seasonId !== 'all') list = list.filter((e) => e.seasonId === seasonId);
      out.push({ label: TW.MONTHS[d.getMonth()], billed: TW.sum(list, (e) => e.amount), paid: TW.sum(list, (e) => e.paid) });
    }
    return out;
  };

  /* daily driver tally */
  TW.driverTally = function (driverId, date) {
    const list = TW.db.entries.filter((e) => e.driverId === driverId && e.date === date);
    return {
      date, driverId, count: list.length,
      cash: TW.sum(list.filter((e) => e.mode === 'cash'), (e) => e.paid),
      upi: TW.sum(list.filter((e) => e.mode === 'upi'), (e) => e.paid),
      pending: TW.sum(list.filter((e) => e.mode === 'pending'), (e) => e.amount - e.paid),
      billed: TW.sum(list, (e) => e.amount),
      entries: list
    };
  };

  TW.pendingList = function (seasonId) {
    let list = TW.db.entries.filter((e) => e.amount - e.paid > 0.5);
    if (seasonId && seasonId !== 'all') list = list.filter((e) => e.seasonId === seasonId);
    const map = {};
    list.forEach((e) => {
      map[e.farmerId] = map[e.farmerId] || { farmerId: e.farmerId, name: TW.farmerName(e.farmerId), pending: 0, count: 0, oldest: e.date, entries: [] };
      const r = map[e.farmerId];
      r.pending += e.amount - e.paid; r.count += 1; r.entries.push(e);
      if (e.date < r.oldest) r.oldest = e.date;
    });
    /* पुराना बकाया भी जोड़ो */
    (TW.db.openings || []).forEach((o) => {
      const due = Math.max(0, TW.num(o.amount) - TW.num(o.paid));
      if (due <= 0.5) return;
      map[o.farmerId] = map[o.farmerId] || { farmerId: o.farmerId, name: TW.farmerName(o.farmerId), pending: 0, count: 0, oldest: o.oldSeason || o.createdAt, entries: [] };
      map[o.farmerId].pending += due;
    });
    return Object.values(map).sort((a, b) => b.pending - a.pending);
  };

  /* पुराने फ़ोन/ब्राउज़र में बचा नमूना डेटा — एक बार में हटा दो (असली रिकॉर्ड कभी नहीं) */
  TW.purgeDemo = function () {
    var d = TW.db; if (!d) return 0;
    var n = 0;
    ['farmers', 'fields', 'entries', 'payments', 'openings', 'salaryPayments', 'drivers',
      'attendance', 'diesel', 'maintenance', 'bookings'].forEach(function (k) {
      var arr = d[k] || [];
      var before = arr.length;
      d[k] = arr.filter(function (x) { return !x || !x.demo; });
      n += before - d[k].length;
    });
    if (d.settings) d.settings.demo = false;
    return n;
  };

  TW.boot = function () {
    TW.db = TW.load() || seedDB();
    TW.db.deletions = Array.isArray(TW.db.deletions) ? TW.db.deletions : [];
    /* पुराने localStorage में बची पंक्ति भी delete marker के बाद नहीं दिखेगी */
    var deletedRows = 0;
    TW.db.deletions.slice().forEach((d) => { deletedRows += TW.purgeDeletion(d); });
    var purged = TW.purgeDemo();
    if (purged || deletedRows) { try { TW.save(true); } catch (e) {} }
    /* टेस्ट/नमूना डेटा जो गलती से सर्वर पर चला गया हो — बही से हटा दो */
    try { if (TW.sweepTestData()) { /* सफ़ाई हो गई */ } } catch (e) {}
    TW.save(true);
  };
})();
