/* =============================================================
   TRACTOR WALA — सिंक इंजन (दो बैकएंड, एक हिसाब)

   1) SUPABASE (Postgres) — असली हिसाब
      REST: <url>/rest/v1/tw_rows  (पुराना सादा टेबल)
            <url>/rest/v1/tw_entries, tw_farmers, tw_payments…  (नया रिलेशनल)
      Realtime चालू → डेटा आते ही ऐप अपने-आप ताज़ा

   2) FIREBASE REALTIME DATABASE (tractor-wala-96c86)
      REST: https://<project>-default-rtdb.firebaseio.com/<table>/<id>.json
      एन्क्रिप्टेड ऑफ़लाइन वॉल्ट + मिरर (सादा हिसाब) + फ़ोटो

   ❌ GOOGLE SHEET हटा दिया गया (26 Nov 2026) — अब सिर्फ़ ये दो बैकएंड हैं।

   नियम: सामान्य "हटाओ/क्लियर" recoverable archive है। यूज़र द्वारा चुना गया
   स्थायी किसान-delete एक `deletions` marker के साथ sync होता है, ताकि पुरानी
   कॉपी दूसरे फ़ोन या अगली pull में किसान को वापस न ला सके।
   नमूना (demo) डेटा अलग चिह्नित रहता है और साफ़ करते समय हटता है।
   ============================================================= */
(function () {
  const TW = (window.TW = window.TW || {});
  const S = (TW.sync = {});
  const LS_KEY = 'tw_sync_cfg_v2';

  /* ---------------- कॉन्फ़िग ---------------- */
  const DEFAULT_CFG = {
    firebase: {
      on: true,           // डिफ़ॉल्ट रूप से जुड़ा हुआ — ऐप खुलते ही लाइव सिंक
      projectId: 'tractor-wala-96c86',
      apiKey: 'AIzaSyDAz3k1KmAACZB0jLzkx0Ay0hcj6bbORJw',   // ✅ वैलिड key (टेस्ट हो चुका है)
      dbUrl: 'https://tractor-wala-96c86-default-rtdb.firebaseio.com',
      authDomain: 'tractor-wala-96c86.firebaseapp.com',   // Google लॉगिन के लिए (pop-up)
      email: ''            // Firebase Auth का खाता (ईमेल)
    },
    supabase: {
      on: true,           // डिफ़ॉल्ट चालू — कोई सेटअप नहीं
      url: 'https://kmzgjgnkdzedfnlotlzz.supabase.co',
      key: 'sb_publishable_KLDAPB5LQ40rnNUYa7vrVA_ZdfV5xxX',
      table: 'tw_rows'
    },
    auto: true,          // हर बदलाव अपने आप दोनों में
    pollSec: 10,         // हर 10 सेकंड में सर्वर से नया हिसाब लाओ (live)
    includeDemo: false,  // नमूना डेटा सर्वर पर नहीं भेजा जाए (जब तक आप टॉगल न खोलें)
    lastPush: 0, lastPull: 0, lastSupabaseWrite: 0
  };

  /* config.js से क्लाइंट सेटिंग — सारी key/URL एक ही जगह (root/config.js) */
  function externalCfg() {
    const c = (typeof window !== 'undefined' && window.TW_CONFIG) ? window.TW_CONFIG : {};
    const out = {};
    if (c.supabase && c.supabase.url) {
      out.supabase = { url: c.supabase.url, key: c.supabase.anonKey || c.supabase.key || '' };
    }
    if (c.firebase && c.firebase.projectId) {
      out.firebase = { projectId: c.firebase.projectId, apiKey: c.firebase.apiKey || '', dbUrl: c.firebase.dbUrl || '', authDomain: c.firebase.authDomain || '' };
    }
    return out;
  }
  function cfg() {
    let c = null;
    try { c = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) {}
    const base = JSON.parse(JSON.stringify(DEFAULT_CFG));
    /* क्रम: डिफ़ॉल्ट < config.js < localStorage (आपका फ़ोन का बदलाव सबसे ऊपर) */
    const ext = externalCfg();
    if (ext.firebase) base.firebase = Object.assign(base.firebase, ext.firebase);
    if (ext.supabase) base.supabase = Object.assign(base.supabase, ext.supabase);
    if (c && typeof c === 'object') {
      base.firebase = Object.assign(base.firebase, c.firebase || {});
      base.supabase = Object.assign(base.supabase, c.supabase || {});
      ['auto', 'pollSec', 'lastPush', 'lastPull', 'lastSupabaseWrite', 'includeDemo'].forEach((k) => { if (c[k] !== undefined) base[k] = c[k]; });
    }
    return base;
  }
  function saveCfg(patch) {
    const c = cfg();
    if (patch) {
      if (patch.firebase) Object.assign(c.firebase, patch.firebase);
      if (patch.supabase) Object.assign(c.supabase, patch.supabase);
      if (patch.auto !== undefined) c.auto = !!patch.auto;
      if (patch.includeDemo !== undefined) c.includeDemo = !!patch.includeDemo;
      if (patch.lastPush !== undefined) c.lastPush = Number(patch.lastPush) || 0;
      if (patch.lastSupabaseWrite !== undefined) c.lastSupabaseWrite = Number(patch.lastSupabaseWrite) || 0;
      if (patch.lastPull !== undefined) c.lastPull = Number(patch.lastPull) || 0;
      if (patch.pollSec !== undefined) c.pollSec = Math.max(5, Number(patch.pollSec) || 10);
    }
    try { localStorage.setItem(LS_KEY, JSON.stringify(c)); } catch (e) {}
    return c;
  }
  S.cfg = cfg; S.saveCfg = saveCfg;

  /* ---------------- लॉग ---------------- */
  const LOG_MAX = 80;
  const _logSeen = {};
  function log(msg, kind) {
    S.logs = S.logs || [];
    /* एक ही एरर बार-बार न दोहराए (लाल शोर से लगता था सब बंद है) */
    const _m = String(msg);
    if (kind === 'err' && _logSeen[_m]) { try { paintPill(); } catch (e) {} return; }
    if (kind === 'err') _logSeen[_m] = 1;
    S.logs.unshift({ t: new Date().toLocaleTimeString('hi-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }), msg: _m, kind: kind || 'info' });
    if (S.logs.length > LOG_MAX) S.logs.length = LOG_MAX;
    try { paintPill(); } catch (e) {}
  }
  S.log = log;
  S.clearLog = function () { S.logs = []; try { paintPill(); } catch (e) {} };

  /* ---------------- छोटे हेल्पर ---------------- */
  const num = (v) => (TW.num ? TW.num(v) : parseFloat(v) || 0);
  const timeValue = (v) => {
    if (v == null || String(v).trim() === '') return 0;
    const n = Number(v);
    /* Date.parse('0') year-2000 बना देता है; numeric zero/negative date नहीं. */
    if (isFinite(n)) return n > 0 ? n : 0;
    const parsed = Date.parse(String(v));
    return isNaN(parsed) ? 0 : parsed;
  };
  const esc = (s) => (TW.esc ? TW.esc(s) : String(s == null ? '' : s));
  const label = (farmerId) => {
    const f = TW.farmerById ? TW.farmerById(farmerId) : null;
    if (!f) return '';
    return (f.name || '') + (f.village ? ' – ' + f.village : '');
  };
  const seasonLabel = (sid) => {
    const s = TW.seasonById ? TW.seasonById(sid) : null;
    return s ? s.label : '';
  };
  const sheetFarmerId = (fid) => {
    const map = TW.db.farmerSheetId || {};
    return map[fid] || fid || '';
  };
  const seasonOf = (date) => {
    const s = TW.seasonForDate ? TW.seasonForDate(date, null) : null;
    return s ? s.label : '';
  };
  const TAG = (id) => '[tw:' + id + ']';
  /* नोट में ऐप का id टैग + नमूना-चिन्ह (ताकि नमूना साफ़ करने में पहचान आए) */
  const withTag = (r, note) => (r && r.demo ? '[demo] ' : '') + String(note || '') + ' ' + TAG(r.id);
  const untag = (note) => {
    const m = String(note || '').match(/\[tw:([^\]]+)\]/);
    return m ? m[1] : '';
  };
  const stripTag = (note) => String(note || '').replace(/\s*\[tw:[^\]]+\]/g, '').trim();
  const stamp = (row) => { row.updatedAt = Date.now(); return row; };

  /* ---------------- टेबल नक्शा (Sheet के कॉलम नंबर के साथ) ---------------- */
  const TABLES = {
    /* सबसे पहले: delete marker लागू हुए बिना पुरानी farmer/diary rows merge न हों */
    deletions: {
      sheet: 'हटाए_गए_किसान', label: 'स्थायी डिलीट मार्कर', icon: '🗑️',
      local: () => TW.db.deletions || (TW.db.deletions = []),
      toRow(d) {
        return stamp({
          id: d.id, farmerId: d.farmerId, farmerIds: d.farmerIds || [d.farmerId],
          name: d.name || '', nameKey: d.nameKey || '', deletedAt: Number(d.deletedAt) || 0,
          rows: d.rows || {}
        });
      },
      fromRow(r) { return Object.assign({}, r); }
    },
    farmers: {
      sheet: 'किसान_सूची', label: 'किसान सूची', icon: '👨‍🌾',
      cols: { id: 1, name: 2, mobile: 3, village: 4, farm_name: 5, acres: 6, status: 8, note: 9 },
      local: () => TW.db.farmers,
      toRow(f) {
        const fl = TW.fieldsOf ? TW.fieldsOf(f.id) : [];
        const main = fl[0] ? fl[0].name : '';
        const acres = TW.sum ? TW.sum(fl, (x) => x.area) : 0;
        return stamp({
          id: f.id, name: f.name, mobile: f.phone || '', village: f.village || '',
          createdAt: timeValue(f.createdAt),
          farm_name: main, acres: acres, status: f.status || 'चालू',
          done: f.done ? 1 : 0, done_at: f.doneAt || '',
          archived: f.archived ? 1 : 0, archived_at: f.archivedAt || '',
          note: withTag(f, f.note)
        });
      },
      fromRow(r) {
        const out = {
          id: untag(r.note) || r.id,
          name: r.name || '', phone: r.mobile || '', village: r.village || '',
          note: stripTag(r.note), status: r.status || 'चालू',
          done: Number(r.done) ? true : false, doneAt: r.done_at || '',
          archived: Number(r.archived) ? true : false, archivedAt: r.archived_at || ''
        };
        /* Missing createdAt ko 0 se overwrite mat karo; इसकी मौजूदगी ही
           same-name delete marker में fresh-ID का proof है. */
        const createdAt = timeValue(r.createdAt || r.created_at);
        if (createdAt) out.createdAt = createdAt;
        return out;
      }
    },
    opening: {
      sheet: 'पिछला_बकाया', label: 'पिछला बकाया', icon: '📦',
      cols: { id: 2, farmer: 1, farmer_id: 2, crop: 3, old_season: 4, amount: 5, note: 6 },
      local: () => TW.db.openings || (TW.db.openings = []),
      toRow(o) {
        const f = TW.farmerById ? TW.farmerById(o.farmerId) : null;
        return stamp({
          id: o.id, farmer: label(o.farmerId), farmer_id: sheetFarmerId(o.farmerId),
          crop: o.crop || '', old_season: o.oldSeason || '', amount: num(o.amount),
          note: withTag(o, o.note)
        });
      },
      fromRow(r) {
        return {
          id: untag(r.note) || r.id || '', farmerId: r.farmer_id || '', crop: r.crop || '',
          oldSeason: r.old_season || '', amount: num(r.amount), note: stripTag(r.note)
        };
      }
    },
    diary: {
      sheet: 'डायरी', label: 'काम की डायरी', icon: '📓',
      cols: { id: 23, date: 2, farmer: 3, farmer_id: 4, farm_name: 6, crop: 7, work: 8, unit: 9, qty: 10, rate_manual: 11, cash: 14, online: 15, note: 23, seq_no: 1, time: 4, driver: 17 },
      local: () => TW.db.entries,
      toRow(e) {
        const cash = (e.mode === 'cash' || e.mode === 'advance' || e.mode === 'installment') ? num(e.paid) : 0;
        const online = e.mode === 'upi' ? num(e.paid) : 0;
        const d = e.driverId && TW.driverById ? TW.driverById(e.driverId) : null;
        const modeNote = (e.mode && e.mode !== 'cash' && e.mode !== 'upi' && e.mode !== 'pending')
          ? '[' + (TW.PAY_MODES ? (TW.PAY_MODES.find((m) => m.id === e.mode) || {}).label : e.mode) + '] ' : '';
        return stamp({
          id: e.id, seq_no: e.seq, date: e.date, time: e.time || '',
          farmer: label(e.farmerId), farmer_id: sheetFarmerId(e.farmerId),
          farm_name: e.fieldName || '', crop: e.crop || '', work: e.implName || '',
          unit: e.unit || '', qty: num(e.qty),
          /* लागू दर (हाथ से दर) — ऐप जितना बिल गिनता है, शीट का फ़ॉर्मूला भी उतना ही गिने।
             खाली होने पर शीट अपने रेट-कार्ड से दर देखता, जो गुणक के कारण अलग पड़ता था। */
          rate_manual: e.rateManual || appliedRate(e),
          cash: cash, online: online, driver: d ? d.name : '', driver_id: e.driverId || '',
          season: seasonLabel(e.seasonId),
          /* गिने-हुए आँकड़े भी साथ भेजो ताकि वापस लाने पर हिसाब टूटे नहीं
             (Sheet अपना हिसाब खुद निकालता है — ये सिर्फ़ Firebase मिरर के लिए) */
          bill: num(e.amount), total_paid: num(e.paid), due: num(e.amount) - num(e.paid),
          note: modeNote + withTag(e, e.note)
        });
      },
      fromRow(r) {
        /* ड्राइवर — ID सीधे लौटे तो सही; नहीं तो नाम से खोजो
           (पहले driver नाम लिखा जाता था पर वापस नहीं पढ़ा जाता था —
            इसलिए सिंक के बाद एंट्री से ड्राइवर का लिंक टूट जाता था) */
        const dId = r.driver_id || (TW.driverIdByName ? TW.driverIdByName(r.driver) : '');
        return {
          id: untag(r.note) || r.id || '', seq: num(r.seq_no), date: r.date || '', time: r.time || '',
          farmerId: r.farmer_id || '', fieldName: r.farm_name || '', crop: r.crop || '',
          implName: r.work || '', unit: r.unit || '', qty: num(r.qty),
          rateManual: r.rate_manual || '', amount: num(r.bill), paid: num(r.total_paid),
          mode: num(r.online) > 0 ? 'upi' : (num(r.cash) > 0 ? 'cash' : 'pending'),
          driverId: dId, driverName: r.driver || '',
          note: stripTag(r.note)
        };
      }
    },
    payments: {
      sheet: 'भुगतान', label: 'बाद का भुगतान', icon: '💰',
      cols: { id: 9, date: 2, farmer: 3, farmer_id: 4, crop: 5, amount: 6, mode: 7, season: 8, note: 9 },
      local: () => TW.db.payments,
      toRow(p) {
        const first = (p.allocations || []).length ? (p.allocations[0].entryId || '') : '';
        const e = first && TW.entryById ? TW.entryById(first) : null;
        const pm = TW.PAY_MODES ? (TW.PAY_MODES.find((m) => m.id === p.mode) || {}) : {};
        const sheetMode = p.mode === 'upi' ? 'ऑनलाइन' : 'नगद';
        const modeNote = (p.mode && p.mode !== 'cash' && p.mode !== 'upi') ? '[' + (pm.label || p.mode) + '] ' : '';
        return stamp({
          id: p.id, date: p.date || TW.today(), farmer: label(p.farmerId), farmer_id: sheetFarmerId(p.farmerId),
          crop: e ? (e.crop || '') : '', amount: num(p.amount),
          mode: sheetMode,
          season: e ? seasonLabel(e.seasonId) : '',
          note: modeNote + withTag(p, p.note)
        });
      },
      fromRow(r) {
        return {
          id: untag(r.note) || r.id || '', date: r.date || '', farmerId: r.farmer_id || '',
          amount: num(r.amount), mode: r.mode === 'ऑनलाइन' ? 'upi' : 'cash',
          note: stripTag(r.note)
        };
      }
    },
    expenses: {
      sheet: 'खर्चा', label: 'डीजल व खर्चा', icon: '⛽',
      cols: { id: 9, date: 2, type: 3, litres: 4, rate_per_litre: 5, amount: 6, season: 8, note: 9 },
      local: () => (TW.db.diesel || []).concat(TW.db.maintenance || []),
      toRow(x) {
        const isD = x.litres !== undefined;
        const type = isD ? 'डीजल' : (x.part === 'ऑयल बदला' ? 'रिपेयरिंग' : (x.part || 'मेंटेनेंस'));
        return stamp({
          id: x.id, date: x.date || TW.today(), type: type,
          litres: isD ? num(x.litres) : '', rate_per_litre: isD ? num(x.rate) : '',
          amount: num(x.amount), season: seasonLabel(x.seasonId),
          note: withTag(x, x.note || (isD ? (x.vehicle || '') : (x.part || '')))
        });
      },
      fromRow(r) {
        return {
          id: untag(r.note) || r.id || '', date: r.date || '', type: r.type || '',
          litres: r.litres === '' ? undefined : num(r.litres),
          rate: r.rate_per_litre === '' ? undefined : num(r.rate_per_litre),
          amount: num(r.amount), note: stripTag(r.note)
        };
      }
    },
    drivers: {
      sheet: 'ड्राइवर', label: 'ड्राइवर', icon: '👷',
      cols: { id: 1, name: 2, salary: 3, start_date: 4, end_date: 5, status: 6 },
      local: () => TW.db.drivers,
      toRow(d) {
        return stamp({
          id: d.id, name: d.name, salary: num(d.salary),
          start_date: d.joinedAt || '', end_date: d.leftAt || '',
          status: d.leftAt ? 'बंद' : 'चालू', phone: d.phone || ''
        });
      },
      fromRow(r) {
        return {
          id: r.id || ('d_' + String(r.name || '').replace(/\s+/g, '_')), name: r.name || '',
          salary: num(r.salary), joinedAt: r.start_date || '', leftAt: r.end_date || '',
          status: r.status || 'चालू', phone: r.phone || ''
        };
      }
    },
    attendance: {
      sheet: 'हाज़िरी', label: 'ड्राइवर हाज़िरी', icon: '🗓️',
      cols: { id: 5, date: 1, driver: 2, driver_id: 2, status: 3, note: 5 },
      local: () => TW.db.attendance,
      toRow(a) {
        const d = a.driverId && TW.driverById ? TW.driverById(a.driverId) : null;
        const st = a.status === 'present' ? 'हाज़िर' : (a.status === 'half' ? 'आधा दिन' : 'गैरहाज़िर');
        return stamp({
          id: a.id, date: a.date || TW.today(), driver: d ? d.name : '', driver_id: a.driverId || '',
          status: st, note: withTag(a, (d ? d.name + ' ' : '') + (a.note || ''))
        });
      },
      fromRow(r) {
        const nm = (stripTag(r.note || '') || '').split(' ')[0] || r.driver || '';
        const st = r.status === 'हाज़िर' ? 'present' : (r.status === 'आधा दिन' ? 'half' : (r.status === 'गैरहाज़िर' ? 'absent' : ''));
        return { id: untag(r.note) || r.id || '', date: r.date || '', driverId: r.driver_id || '', driverName: nm, status: st, note: stripTag(r.note) };
      }
    },
    salary_payments: {
      sheet: 'पगार_भुगतान', label: 'पगार भुगतान', icon: '💵',
      cols: { id: 7, date: 2, driver: 3, for_month: 4, amount: 5, note: 7 },
      local: () => (TW.db.salaryPayments || (TW.db.salaryPayments = [])),
      toRow(p) {
        const d = p.driverId && TW.driverById ? TW.driverById(p.driverId) : null;
        return stamp({
          id: p.id, date: p.date || TW.today(), driver: d ? d.name : '', driver_id: p.driverId || '',
          for_month: p.forMonth || '', amount: num(p.amount),
          note: withTag(p, (d ? d.name + ' ' : '') + (p.note || ''))
        });
      },
      fromRow(r) {
        const nm = (stripTag(r.note || '') || '').split(' ')[0] || r.driver || '';
        return { id: untag(r.note) || r.id || '', date: r.date || '', driverId: r.driver_id || '', driverName: nm, forMonth: r.for_month || '', amount: num(r.amount), note: stripTag(r.note) };
      }
    },
    bookings: {
      sheet: 'बुकिंग', label: 'बुकिंग / क्यू', icon: '📅',
      cols: { id: 12, date: 2, farmer: 3, farmer_id: 3, work: 5, unit: 6, qty: 7, expected_date: 8, status: 9, advance: 10, note: 12 },
      local: () => TW.db.bookings,
      toRow(b) {
        const stMap = { booked: 'बुकिंग', confirmed: 'पक्का', done: 'हो गया' };
        return stamp({
          id: b.id, date: b.date || TW.today(), farmer: b.name || '', farmer_id: b.farmerId || '',
          field: b.field || '', crop: b.crop || '', work: b.implName || '', unit: b.unit || '',
          qty: num(b.qty), expected_date: b.expectedDate || b.date || '',
          status: stMap[b.status] || 'बुकिंग', advance: num(b.advance),
          note: withTag(b, (b.field ? b.field + ' ' : '') + (b.note || ''))
        });
      },
      fromRow(r) {
        return {
          id: untag(r.note) || r.id || '', name: r.farmer || '', farmerId: r.farmer_id || '',
          field: r.field || '', crop: r.crop || '', implName: r.work || '', unit: r.unit || '',
          qty: num(r.qty), expectedDate: r.expected_date || '', advance: num(r.advance),
          status: r.status === 'पक्का' ? 'confirmed' : (r.status === 'हो गया' ? 'done' : 'booked'),
          note: stripTag(r.note)
        };
      }
    },
    evening: {
      sheet: 'शाम की ताली', label: 'शाम की ताली', icon: '🌙',
      cols: { id: 1, date: 1 },
      local: () => {
        const days = {};
        (TW.db.entries || []).forEach((e) => {
          const d = days[e.date] || (days[e.date] = { demo: true });
          if (!e.demo) d.demo = false;          // असली एंट्री है तो यह असली दिन है
        });
        const all = Object.keys(days).sort();
        const cut = all.length > 90 ? all.slice(-90) : all;   // आख़िरी 90 दिन
        return cut.map((d) => ({ id: 'ev_' + d, date: d, demo: days[d].demo }));
      },
      toRow(x) { return stamp({ id: x.id, date: x.date }); },
      fromRow(r) { return { id: 'ev_' + r.date, date: r.date }; }
    },
    rate_card: {
      sheet: 'रेट_कार्ड', label: 'रेट कार्ड', icon: '💲',
      cols: { work: 1, unit: 2, base_rate: 3, key: 5, note: 6 },
      local: () => {
        const out = [];
        Object.keys(TW.db.rates || {}).forEach((implId) => {
          const impl = (TW.IMPLEMENTS || []).find((x) => x.id === implId);
          const rates = TW.db.rates[implId] || {};
          Object.keys(rates).forEach((unit) => {
            out.push({ id: implId + '|' + unit, work: impl ? impl.name : implId, unit: unit, base_rate: num(rates[unit]) });
          });
        });
        return out;
      },
      /* कुंजी = काम|माप (नाम से, जैसे शीट में पहले से है) — VLOOKUP इसी से चलता है */
      toRow(x) {
        const work = x.work || '', unit = x.unit || '';
        return stamp({ id: work + '|' + unit, work: work, unit: unit, base_rate: num(x.base_rate),
          key: work + '|' + unit, note: 'ऐप से अपडेट' });
      },
      fromRow(r) { return { id: r.work + '|' + r.unit, work: r.work, unit: r.unit, base_rate: num(r.base_rate) }; }
    },
    settings: {
      sheet: 'सेटिंग्स', label: 'सेटिंग्स (नाम/क्षेत्र/गुणक)', icon: '⚙️',
      cols: { owner: 2, region: 3, multiplier: 2 },
      local: () => [{
        id: 'settings', owner: (TW.db.settings && TW.db.settings.owner) || 'संजय यादव',
        region: (TW.db.region && TW.db.region.name) || 'बिहार', multiplier: (TW.db.region && TW.db.region.multiplier) || 1
      }],
      toRow(x) { return stamp(x); },
      fromRow(r) { return r; }
    }
  };

  /* Sheet से पढ़ी जाने वाली गणना-वाली टेबल (सिर्फ़ GET) */
  const READ_TABLES = ['accounts', 'crop_accounts', 'season_pnl', 'salary_calc', 'checks'];
  S.TABLES = TABLES; S.READ_TABLES = READ_TABLES;

  /* ---------------- स्थिति / पिल ---------------- */
  S.state = { firebase: { on: false, state: 'idle', msg: '' },
    supabase: { on: false, state: 'idle', msg: '' } };
  function paintPill() {
    const pill = document.getElementById('syncPill');
    const txt = document.getElementById('syncPillText');
    if (!pill || !txt) return;
    const c = cfg();
    const on = c.firebase.on || (c.supabase && c.supabase.on);
    const busy = S.state.firebase.state === 'busy' || S.state.supabase.state === 'busy';
    pill.className = 'sync-pill ' + (busy ? 'busy' : (on ? 'on' : 'off'));
    const fbOk = c.firebase.on && S.state.firebase.state === 'ok';
    const sbOk = c.supabase && c.supabase.on && S.state.supabase.state === 'ok';
    const bits = [];
    if (c.firebase.on) bits.push(fbOk ? 'Firebase ✓' : 'Firebase');
    if (c.supabase && c.supabase.on) bits.push(sbOk ? 'Supabase ✓' : 'Supabase');
    txt.textContent = bits.length ? (busy ? 'सिंक हो रहा…' : bits.join(' · ')) : 'सर्वर: नहीं जुड़ा';
    pill.title = 'Firebase: ' + (fbOk ? 'सेव हो रहा है ✅ (एन्क्रिप्टेड)' : (c.firebase.on ? 'जुड़ रहा है…' : 'बंद')) +
      '\nSupabase: ' + (sbOk ? 'सेव हो रहा है ✅' : (c.supabase.on ? 'जुड़ रहा है…' : 'बंद'));
  }
  S.paint = paintPill;

  /* ---------------- नेटवर्क हेल्पर ---------------- */
  function fetchTimeout(ms) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    return { signal: ctl.signal, done: () => clearTimeout(t) };
  }
  async function httpJSON(url, opts) {
    const ms = opts && opts.timeout ? opts.timeout : 15000;
    const t = fetchTimeout(ms);
    try {
      const r = await fetch(url, Object.assign({}, opts && opts.fetchOpts, { signal: t.signal }));
      const text = await r.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
      return { ok: r.ok, status: r.status, data: data, text: text };
    } catch (e) {
      /* टाइमआउट/नेटवर्क — आज का साफ़ संदेश (नेटवर्क धीमा हो तो पता चले) */
      const msg = (e && e.name === 'AbortError')
        ? 'सर्वर ने ' + Math.round(ms / 1000) + ' सेकंड में जवाब नहीं दिया — नेटवर्क धीमा है, दोबारा कोशिश करें'
        : ('नेटवर्क गड़बड़: ' + (e && e.message ? e.message : 'कनेक्ट नहीं हो पाया'));
      return { ok: false, status: 0, data: null, text: '', errMsg: msg };
    } finally { t.done(); }
  }

  /* ---------------- FIREBASE AUTH (ईमेल + पासवर्ड) ---------------- */
  const AUTH_KEY = 'tw_fb_auth_v1';
  function fbAuth() {
    try { return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); } catch (e) { return null; }
  }
  function fbAuthSave(a) { try { a ? localStorage.setItem(AUTH_KEY, JSON.stringify(a)) : localStorage.removeItem(AUTH_KEY); } catch (e) {} }
  function fbAuthUser() { const a = fbAuth(); return a && a.email ? a.email : ''; }
  function fbAuthValid(a) { return !!(a && a.idToken && a.expiresAt && a.expiresAt > Date.now() + 20000); }

  /* साइन-इन: Firebase Auth REST */
  async function fbSignIn(email, password) {
    const c = cfg().firebase;
    const key = String(c.apiKey || '').trim();
    if (!key) throw new Error('पहले API Key डालें (सेटिंग्स → Firebase)');
    const url = 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + encodeURIComponent(key);
    const r = await httpJSON(url, {
      timeout: 20000,
      fetchOpts: { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email, password: password, returnSecureToken: true }) }
    });
    const d = r.data || {};
    if (!r.ok || !d.idToken) {
      const msg = (d.error && d.error.message) || ('Firebase ' + r.status);
      if (/API key not valid/i.test(msg)) throw new Error('API key ग़लत है — Firebase Console → Project Settings → Web API Key से असली key लें');
      if (/EMAIL_NOT_FOUND|PASSWORD_INVALID|INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD/i.test(msg)) throw new Error('ईमेल या पासवर्ड ग़लत है');
      if (/OPERATION_NOT_ALLOWED|EMAIL_PASSWORD/i.test(msg)) throw new Error('Firebase Auth में Email/Password चालू नहीं है — Console → Authentication → Sign-in method → Enable करें');
      if (/USER_DISABLED/i.test(msg)) throw new Error('यह खाता बंद है');
      throw new Error(msg);
    }
    const a = { email: email, idToken: d.idToken, refreshToken: d.refreshToken, expiresAt: Date.now() + (Number(d.expiresIn) || 3600) * 1000 };
    fbAuthSave(a);
    try { autoCredSave({ email: email, pass: password }); } catch (e) {}   /* ऑटो-लॉगिन भी इसी खाते से */
    S.state.firebase = { on: true, state: 'ok', msg: '✓ ' + email + ' साइन-इन' };
    log('Firebase में साइन-इन हो गया ✅ (' + email + ')', 'ok');
    paintPill();
    return a;
  }
  S.fbSignIn = fbSignIn;

  /* खाता बनाएँ (Sign up) — कंसोल में जाने की ज़रूरत नहीं */
  async function fbSignUp(email, password) {
    const c = cfg().firebase;
    const key = String(c.apiKey || '').trim();
    if (!key) throw new Error('पहले API Key डालें');
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('सही ईमेल डालें');
    if (!password || password.length < 6) throw new Error('पासवर्ड कम से कम 6 अक्षर का');
    const r = await httpJSON('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + encodeURIComponent(key), {
      timeout: 20000,
      fetchOpts: { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email, password: password, returnSecureToken: true }) }
    });
    const d = r.data || {};
    if (!r.ok || !d.idToken) {
      const msg = (d.error && d.error.message) || ('Firebase ' + r.status);
      if (/API key not valid/i.test(msg)) throw new Error('API key ग़लत है — Project Settings → Web API Key से असली key लें');
      if (/EMAIL_EXISTS/i.test(msg)) throw new Error('यह ईमेल पहले से बना है — साइन-इन करें');
      if (/OPERATION_NOT_ALLOWED|EMAIL_PASSWORD/i.test(msg)) throw new Error('Console → Authentication → Email/Password चालू करें');
      if (/WEAK_PASSWORD/i.test(msg)) throw new Error('पासवर्ड कमज़ोर है — 6+ अक्षर, अंग्रेज़ी + नंबर');
      throw new Error(msg);
    }
    fbAuthSave({ email: email, idToken: d.idToken, refreshToken: d.refreshToken, expiresAt: Date.now() + (Number(d.expiresIn) || 3600) * 1000 });
    S.state.firebase = { on: true, state: 'ok', msg: '✓ खाता बन गया' };
    log('Firebase खाता बन गया ✅ (' + email + ')', 'ok');
    paintPill();
    return { email: email };
  }
  S.fbSignUp = fbSignUp;
  S.fbAuthUser = fbAuthUser;

  /* ---------------- FIREBASE AUTH (Google) ----------------
     Google से लॉगिन के लिए Firebase की आधिकारिक लाइब्रेरी (compat CDN) चाहिए —
     वह सिर्फ़ तब लोड होती है जब यूज़र "Google से जोड़ें" दबाएँ.
     ऐप हल्का और ऑफ़लाइन-फ़र्स्ट बना रहता है. */
  const FB_SDK_BASE = 'https://www.gstatic.com/firebasejs/10.12.2/';
  let fbSdkPromise = null;
  function fbSdkLoad() {
    if (window.firebase && window.firebase.auth) return Promise.resolve(window.firebase);
    if (fbSdkPromise) return fbSdkPromise;
    fbSdkPromise = new Promise(function (resolve, reject) {
      var files = ['firebase-app-compat.js', 'firebase-auth-compat.js'];
      var i = 0;
      function next() {
        if (i >= files.length) {
          if (window.firebase && window.firebase.auth) return resolve(window.firebase);
          return reject(new Error('Firebase लाइब्रेरी लोड नहीं हुई — इंटरनेट देखें'));
        }
        var f = files[i++];
        var s = document.createElement('script');
        s.src = FB_SDK_BASE + f;
        s.async = false;
        s.onload = function () { setTimeout(next, 0); };
        s.onerror = function () { fbSdkPromise = null; reject(new Error('Firebase लाइब्रेरी लोड नहीं हुई — इंटरनेट कनेक्शन देखें')); };
        document.head.appendChild(s);
      }
      next();
    });
    return fbSdkPromise;
  }

  /* Google पॉप-अप के लिए डोमेन — config.js में दिया हो तो वही, नहीं तो project से */
  function fbAuthDomain() {
    const c = cfg().firebase;
    const d = String(c.authDomain || '').trim();
    if (d) return d;
    const pid = String(c.projectId || '').trim();
    return pid ? pid + '.firebaseapp.com' : '';
  }

  async function fbGetAuth() {
    const c = cfg().firebase;
    if (!String(c.apiKey || '').trim()) throw new Error('Firebase API Key सेट नहीं है — सेटिंग्स → Firebase देखें');
    if (!String(c.projectId || '').trim()) throw new Error('Firebase Project ID सेट नहीं है');
    const fb = await fbSdkLoad();
    try {
      if (!fb.apps || !fb.apps.length) {
        fb.initializeApp({ apiKey: c.apiKey, projectId: c.projectId, authDomain: fbAuthDomain() });
      }
    } catch (e) {
      /* पहले से इनिट हो चुका है (duplicate app) — कोई बात नहीं */
      if (!/already exists/i.test((e && e.message) || '')) throw e;
    }
    return fb.auth();
  }

  /* JWT से expiry निकालो (base64url पैडिंग संभालते हुए) */
  function fbJwtExp(tok) {
    try {
      let p = String(tok || '').split('.')[1] || '';
      p = p.replace(/-/g, '+').replace(/_/g, '/');
      while (p.length % 4) p += '=';
      const j = JSON.parse(atob(p));
      return (j && j.exp) ? Number(j.exp) * 1000 : 0;
    } catch (e) { return 0; }
  }

  /* Firebase के एरर — हमारी भाषा में, काम का निर्देश सहित */
  function fbGoogleErrMsg(e) {
    const code = String((e && e.code) || '');
    const msg = String((e && e.message) || e || '');
    const both = code + ' ' + msg;
    if (/popup-closed-by-user|cancelled-popup-request/i.test(both)) return 'Google लॉगिन बंद कर दिया — कोई बात नहीं, दोबारा दबाएँ';
    if (/unauthorized-domain/i.test(both)) return 'यह वेबसाइट Firebase में अनुमति-योग्य नहीं है — Firebase Console → Authentication → Settings → Authorized domains में "' + location.host + '" जोड़ें, फिर दोबारा दबाएँ';
    if (/popup-blocked/i.test(both)) return 'पॉप-अप ब्लॉक हो गया — ब्राउज़र में पॉप-अप की अनुमति दें';
    if (/operation-not-allowed/i.test(both)) return 'Firebase Console → Authentication → Sign-in method → Google को "Enable" करें';
    if (/account-exists-with-different-credential/i.test(both)) return 'यह ईमेल पहले से किसी और तरीक़े से बना है — नीचे ईमेल/पासवर्ड से साइन-इन करें';
    if (/network-request-failed/i.test(both)) return 'नेटवर्क नहीं चल रहा — इंटरनेट देखकर दोबारा दबाएँ';
    if (/api-key-not-valid|API key not valid/i.test(both)) return 'Firebase API key ग़लत है — Project Settings → Web API Key से असली key लें';
    if (/quota|too-many-requests/i.test(both)) return 'बहुत बार कोशिश हो गई — कुछ देर बाद दोबारा दबाएँ';
    return 'Google लॉगिन नहीं हो पाया: ' + msg;
  }

  /* Google से साइन-इन — ब्राउज़र में Google का पॉप-अप */
  async function fbGoogleSignIn() {
    const auth = await fbGetAuth();
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    let cred = null;
    try {
      cred = await auth.signInWithPopup(provider);
    } catch (e) {
      throw new Error(fbGoogleErrMsg(e));
    }
    const u = cred && cred.user;
    if (!u) throw new Error('Google लॉगिन पूरा नहीं हुआ — दोबारा कोशिश करें');
    let idToken = '';
    try { idToken = await u.getIdToken(true); } catch (e) { idToken = ''; }
    if (!idToken) throw new Error('Google से टोकन नहीं मिला — दोबारा कोशिश करें');
    const email = String(u.email || '').trim();
    const name = String(u.displayName || '').trim();
    const exp = fbJwtExp(idToken);
    const a = {
      email: email,
      idToken: idToken,
      refreshToken: u.refreshToken || '',
      expiresAt: exp || (Date.now() + 3600 * 1000),
      provider: 'google',
      name: name
    };
    fbAuthSave(a);
    autoCredSave(null);            /* Google में पासवर्ड नहीं — ऑटो खाता हटा दिया */
    try { S.saveCfg({ firebase: { email: email } }); } catch (e) {}
    S.state.firebase = { on: true, state: 'ok', msg: '✓ Google: ' + (email || name || 'जुड़ गया') };
    log('Google से साइन-इन हो गया ✅ (' + (email || name) + ')', 'ok');
    paintPill();
    return a;
  }
  S.fbGoogleSignIn = fbGoogleSignIn;
  S.fbAuthProvider = function () { const a = fbAuth(); return (a && a.provider) ? a.provider : (a ? 'email' : ''); };

  /* ---------------- अपने-आप Firebase खाता ----------------
     Rules बंद हैं (auth != null) — इसलिए ऐप को लॉगिन चाहिए।
     अब मैन्युअल लॉगिन की ज़रूरत नहीं: ऐप पहली बार अपना ही खाता बना लेता है
     (रैंडम पासवर्ड, सिर्फ़ इस फ़ोन में सेव) और आगे उसी से साइन-इन करता है। */
  const AUTO_KEY = 'tw_fb_auto_v2';
  function autoCred() { try { return JSON.parse(localStorage.getItem(AUTO_KEY) || 'null'); } catch (e) { return null; } }
  function autoCredSave(c) { try { c ? localStorage.setItem(AUTO_KEY, JSON.stringify(c)) : localStorage.removeItem(AUTO_KEY); } catch (e) {} }

  async function fbAutoAuth() {
    if (fbAuthUser()) return true;                       /* पहले से लॉगिन है */
    const c = cfg().firebase;
    if (!String(c.apiKey || '').trim() || !String(c.dbUrl || '').trim()) return false;
    const saved = autoCred();
    if (saved && saved.email && saved.pass) {
      try { await fbSignIn(saved.email, saved.pass); return true; }
      catch (e) { /* खाता मिट गया? नया बनाते हैं */ }
    }
    try {
      const email = 'tw-' + String(Math.random().toString(36).slice(2, 10)) + '@example.com';
      const pass = 'Tw' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-6);
      await fbSignUp(email, pass);
      autoCredSave({ email: email, pass: pass });
      log('Firebase खाता अपने आप बन गया ✅ (' + email + ') — लॉगिन की ज़रूरत नहीं', 'ok');
      return true;
    } catch (e) {
      log('Firebase खाता अपने आप नहीं बना पाया: ' + (e && e.message || e), 'warn');
      return false;
    }
  }
  S.fbAutoAuth = fbAutoAuth;
  S.fbAutoEmail = function () { const a = autoCred(); return a && a.email ? a.email : ''; };
  S.fbSignOut = function () {
    const wasGoogle = S.fbAuthProvider() === 'google';
    fbAuthSave(null);
    S.state.firebase = { on: true, state: 'busy', msg: 'फिर से जुड़ रहा है…' }; paintPill();
    /* साइन-आउट के बाद भी डेटा सेव होता रहे — इसी फ़ोन के खाते से अपने-आप लॉगिन */
    setTimeout(async () => {
      try {
        await fbAutoAuth();
        log(wasGoogle ? 'Google हटा दिया ✅ — Firebase अपने-आप के खाते से सेव कर रहा है' : 'Firebase से फिर से जुड़ गया ✅ — सेव जारी', 'ok');
      }
      catch (e) { log('Firebase से जुड़ नहीं पाया: ' + (e && e.message || e), 'warn'); }
      try { paintPill(); } catch (e) {}
    }, 700);
  };

  /* टोकन ज़रूरत हो तो refresh */
  async function fbToken() {
    let a = fbAuth();
    if (!a) {
      /* कोई लॉगिन नहीं — अपने-आप फिर से जुड़ जाओ (सेव कभी नहीं रुके) */
      try { await fbAutoAuth(); } catch (e) {}
      a = fbAuth();
      if (!a) return '';
    }
    if (fbAuthValid(a)) return a.idToken;
    if (!a.refreshToken) {
      fbAuthSave(null);
      try { await fbAutoAuth(); } catch (e) {}
      a = fbAuth();
      if (a && fbAuthValid(a)) return a.idToken;
      return '';
    }
    const c = cfg().firebase;
    try {
      const r = await httpJSON('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(c.apiKey || ''), {
        timeout: 15000,
        fetchOpts: { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ grant_type: 'refresh_token', refresh_token: a.refreshToken }) }
      });
      if (r.ok && r.data && r.data.id_token) {
        a.idToken = r.data.id_token;
        a.expiresAt = Date.now() + (Number(r.data.expires_in) || 3600) * 1000;
        fbAuthSave(a);
        return a.idToken;
      }
    } catch (e) {}
    fbAuthSave(null);
    return '';
  }

  S.fbToken = fbToken;
  S.fbAuthSave = fbAuthSave;


  /* ---------------- SUPABASE ----------------
     सीधे REST (PostgREST) से — कोई SDK नहीं, इसलिए ऐप एक ही फ़ाइल में रहती है
     और किसी भी होस्ट (Vercel/Netlify/GitHub Pages) पर बिना build के चलती है। */
  const SB_TOKEN_KEY = 'tw_sb_session_v1';
  function sbCfg() { return cfg().supabase || {}; }
  /* परिवार लॉगिन वाला अपना JWT (नहीं तो publishable key) */
  function sbUserToken() {
    return (TW.auth && TW.auth.tokenSync) ? (TW.auth.tokenSync() || '') : '';
  }
  function sbHeaders(c, extra) {
    /* परिवार लॉगिन (private mode) हो तो आपके अपने JWT से जाए — RLS तभी पहचान लेता है */
    const tok = sbUserToken();
    const h = Object.assign({
      apikey: c.key || '',
      Authorization: 'Bearer ' + (tok || c.key || ''),
      'Content-Type': 'application/json'
    }, extra || {});
    return h;
  }
  /* Supabase का एरर हमारी भाषा में — सबसे आम: 42501 = GRANT नहीं है */
  function sbErrMsg(status, j) {
    const raw = (j && (j.message || j.hint || j.error)) || ('HTTP ' + status);
    if (status === 404) return 'सर्वर पर यह टेबल/व्यू नहीं मिली — नया schema.sql एक बार चलाएँ'
      + (j && j.message ? ' (' + j.message + ')' : '');
    if (status === 42501) return 'Supabase ने परमिशन नहीं दी (tw_rows पर GRANT नहीं है) — schema.sql एक बार चलाएँ';
    if (status === 401 || status === 403) return 'Supabase कुंजी/परमिशन की गड़बड़ी — schema.sql चलाकर GRANT ठीक करें';
    if (status === 409) return 'Supabase में एक ही ID दो बार जा रहा है — दोबारा सेव करें';
    return raw;
  }
  /* अनाम (anonymous) लॉगिन — चालू हो तो उपयोग होता है, नहीं तो publishable key से चलता है
     ध्यान दें: प्रोजेक्ट में anonymous sign-in बंद है (422) — इसलिए एक बार कोशिश करके
     याद रख लेते हैं, फिर कभी नहीं कोशिश करते (हर लोड पर एक फेलिंग रिक्वेस्ट नहीं) */
  const SB_NOANON_KEY = 'tw_sb_noanon_v1';
  let sbNoAnon = null;
  async function sbSession(c) {
    try {
      const saved = JSON.parse(localStorage.getItem(SB_TOKEN_KEY) || 'null');
      if (saved && saved.token && saved.exp && saved.exp > Date.now() + 60000) return saved.token;
    } catch (e) {}
    /* पहले ही पता है कि anonymous बंद है → सीधे publishable key से चलो */
    if (sbNoAnon === null) {
      try {
        const raw = Number(localStorage.getItem(SB_NOANON_KEY) || 0);
        sbNoAnon = (raw && (Date.now() - raw) < 864e5) ? 1 : 0;   /* 24 घंटे में दोबारा जाँच */
      } catch (e) { sbNoAnon = 0; }
    }
    if (sbNoAnon) return '';
    try {
      const r = await fetch(c.url + '/auth/v1/signup', {
        method: 'POST', headers: sbHeaders(c, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({})
      });
      if (r.ok) {
        const j = await r.json();
        if (j && j.access_token) {
          const rec = { token: j.access_token, exp: Date.now() + ((Number(j.expires_in) || 3600) * 1000) };
          try { localStorage.setItem(SB_TOKEN_KEY, JSON.stringify(rec)); } catch (e) {}
          return rec.token;
        }
      } else {
        sbNoAnon = 1;
        try { localStorage.setItem(SB_NOANON_KEY, String(Date.now())); } catch (e) {}
      }
    } catch (e) {}
    return '';
  }
  async function sbAuthHeaders(c) {
    /* पहले publishable key से चलो — हर कॉल पर एक अनावश्यक लॉगिन कॉल न हो.
       अगर कहीं 401/403 मिले तो तब anonymous session बनाकर दोबारा कोशिश होगी
       (सिर्फ़ तब, जब project में RLS के लिए लॉगिन ज़रूरी हो) */
    const h = sbHeaders(c);
    /* ⚠️ निजी मोड: परिवार लॉगिन है तो उसका JWT ही रहना चाहिए। पहले यहाँ
       पुराना anonymous session टोकन उस JWT को ओवरराइट कर देता था — RLS
       फिर "गैर-सदस्य" समझकर खाली हिसाब दिखाता था (ऐप खाली दिखता)। */
    if (sbUserToken()) return h;
    const tok = await sbTokenOnly(c);
    if (tok) h.Authorization = 'Bearer ' + tok;
    return h;
  }
  /* सिर्फ़ पहले से बना हुआ anonymous session (नया नहीं बनाता) */
  async function sbTokenOnly(c) {
    try {
      const saved = JSON.parse(localStorage.getItem(SB_TOKEN_KEY) || 'null');
      if (saved && saved.token && saved.exp && saved.exp > Date.now() + 60000) return saved.token;
    } catch (e) {}
    return '';
  }
  /* 401/403 आने पर एक बार anonymous session बनाकर कोशिश करो */
  async function sbAuthHeadersRetry(c) {
    const h = sbHeaders(c);
    /* परिवार लॉगिन है → टोकन expire हुआ हो तो refresh करके दोबारा भेजो,
       anonymous session कभी नहीं (वह RLS में member को बाहर वाला समझेगा) */
    if (TW.auth && TW.auth.user && TW.auth.user()) {
      const fresh = (TW.auth.token) ? await TW.auth.token() : null;
      if (fresh) h.Authorization = 'Bearer ' + fresh;
      return h;
    }
    const tok = await sbSession(c);
    if (tok) h.Authorization = 'Bearer ' + tok;
    return h;
  }
  /* Supabase कॉल — 401/403 आए तो ही anonymous session बनाकर दोबारा कोशिश
     (सामान्य रास्ते में एक भी अनावश्यक लॉगिन कॉल नहीं) */
  async function sbFetch(c, url, opts) {
    const o = opts || {};
    const h1 = await sbAuthHeaders(c);
    let r = await fetch(url, Object.assign({}, o, {
      headers: Object.assign({}, sbHeaders(c, h1), o.headers || {})
    }));
    if (r.status === 401 || r.status === 403) {
      const h2 = await sbAuthHeadersRetry(c);
      r = await fetch(url, Object.assign({}, o, {
        headers: Object.assign({}, sbHeaders(c, h2), o.headers || {})
      }));
    }
    return r;
  }

  /* पंक्तियाँ लिखो (एक ही कॉल में सब) */
  async function sbUpsert(c, table, rows) {
    if (!rows.length) return { ok: 0 };
    const v = Date.now();
    const body = rows.map((row, i) => ({
      id: String(table) + '_' + String(row.id || ('r' + i)),
      tbl: String(table), v: v, data: row, updated_at: new Date(v).toISOString()
    }));
    const url = c.url + '/rest/v1/' + c.table + '?on_conflict=id&select=id,v';
    const r = await sbFetch(c, url, {
      method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify(body)
    });
    if (!r.ok) {
      let j = null;
      try { j = await r.json(); } catch (e) {}
      throw new Error(sbErrMsg(r.status, j));
    }
    // A successful HTTP code alone does not prove that these rows were accepted.
    let written;
    try { written = await r.json(); } catch (_) {}
    const confirmed = new Map(Array.isArray(written) ? written.filter(Boolean).map(x => [x.id, Number(x.v)]) : []);
    if (!body.every(x => confirmed.get(x.id) === v)) {
      throw new Error('Supabase ने भेजी गई सभी रिकॉर्ड IDs की पुष्टि नहीं की');
    }
    return { ok: body.length };
  }
  /* पंक्तियाँ पढ़ो */
  async function sbRead(c, table) {
    const url = c.url + '/rest/v1/' + c.table + '?select=data&tbl=eq.' + encodeURIComponent(table);
    const r = await sbFetch(c, url, {});
    if (!r.ok) {
      let j = null;
      try { j = await r.json(); } catch (e) {}
      throw new Error(sbErrMsg(r.status, j));
    }
    const arr = await r.json();
    return (arr || []).map((x) => x && x.data).filter(Boolean);
  }
  S.sbRead = sbRead;

  /* Delete markers की पूरी list keyset pagination से पढ़ो. अकेला request
     PostgREST max-rows पर कट सकता है; कटा marker list fail-open नहीं होना चाहिए. */
  async function sbReadDeletionMarkers(c) {
    const out = [];
    let after = '';
    for (let page = 0; page < 1000; page++) {
      const url = c.url + '/rest/v1/' + c.table + '?select=id,data&tbl=eq.deletions&order=id.asc&limit=1000'
        + (after ? '&id=gt.' + encodeURIComponent(after) : '');
      const r = await sbFetch(c, url, {});
      if (!r.ok) {
        let j = null; try { j = await r.json(); } catch (e) {}
        throw new Error(sbErrMsg(r.status, j));
      }
      const arr = await r.json();
      if (!Array.isArray(arr)) throw new Error('delete marker list का जवाब सही नहीं है');
      if (!arr.length) return out;
      arr.forEach((x) => {
        if (!x || !x.id || !x.data) throw new Error('delete marker list अधूरी है');
        out.push(x.data);
      });
      const last = String(arr[arr.length - 1].id || '');
      if (!last || last === after) throw new Error('delete marker pagination रुकी');
      after = last;
    }
    throw new Error('delete marker list बहुत बड़ी है — sync सुरक्षा के लिए रुका');
  }
  S.sbReadDeletionMarkers = sbReadDeletionMarkers;

  /* सारी टेबल एक ही रिक्वेस्ट में पढ़ो (पहले हर टेबल के लिए अलग कॉल → 10 कॉल हर पुल में)
     अब 1 कॉल — तेज़, कम डेटा, कम बैटरी */
  async function sbReadAll(c) {
    const url = c.url + '/rest/v1/' + c.table + '?select=data,tbl';
    const r = await sbFetch(c, url, {});
    if (!r.ok) {
      let j = null; try { j = await r.json(); } catch (e) {}
      throw new Error(sbErrMsg(r.status, j));
    }
    const arr = await r.json();
    const byTbl = {};
    (arr || []).forEach((x) => {
      const t = x && x.tbl; if (!t || !x.data) return;
      (byTbl[t] = byTbl[t] || []).push(x.data);
    });
    return byTbl;
  }
  S.sbReadAll = sbReadAll;
  /* सेटिंग (key/value) — जैसे एंट्री पन्ने का PIN */
  async function sbSetSetting(key, value) {
    const c = cfg().supabase;
    if (!c || !c.url || !c.key) throw new Error('Supabase बंद है');
    const row = { id: 'set_' + key, key: key, value: value, v: Date.now() };
    const r = await sbFetch(c, c.url + '/rest/v1/tw_settings?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([row])
    });
    if (!r.ok) {
      let j = null; try { j = await r.json(); } catch (e) {}
      throw new Error(sbErrMsg(r.status, j));
    }
    return true;
  }
  async function sbGetSetting(key) {
    const c = cfg().supabase;
    if (!c || !c.url || !c.key) throw new Error('Supabase बंद है');
    const r = await sbFetch(c, c.url + '/rest/v1/tw_settings?select=value&key=eq.' + encodeURIComponent(key) + '&limit=1', {});
    if (!r.ok) {
      let j = null; try { j = await r.json(); } catch (e) {}
      throw new Error(sbErrMsg(r.status, j));
    }
    const arr = await r.json();
    return (arr && arr.length) ? arr[0].value : null;
  }
  S.sbSetSetting = sbSetSetting; S.sbGetSetting = sbGetSetting;
  /* SHA-256 (ब्राउज़र में) — PIN को साफ़ नहीं, सिर्फ़ hash करके रखने के लिए */
  async function sha256hex(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  S.sha256hex = sha256hex;
  /* Postgres का व्यू पढ़ो (v_farmer_balance, v_evening_tally, v_season_pnl…) — server से गिना हिसाब */
  async function sbView(view, params) {
    const c = cfg().supabase;
    if (!c || !c.url || !c.key) throw new Error('Supabase बंद है');
    const h = await sbAuthHeaders(c);
    let url = c.url + '/rest/v1/' + encodeURIComponent(view);
    if (params) url += '?' + params;
    const r = await fetch(url, { headers: sbHeaders(c, h) });
    if (!r.ok) {
      let j = null; try { j = await r.json(); } catch (e) {}
      throw new Error(sbErrMsg(r.status, j));
    }
    const arr = await r.json();
    return Array.isArray(arr) ? arr : [];
  }
  S.sbView = sbView;

  /* =========================================================
     सर्वर की सेहत (health) — "7 दिन बाद डेटा हटा देता है" की जाँच
     Supabase का फ्री प्रोजेक्ट 7 दिन की रुकत के बाद पॉज़ हो जाता है।
     हमारा रात का pg_cron (tw-nightly-ledger) रोज़ डेटाबेस में एक पंक्ति
     लिखता है → रोज़ गतिविधि → प्रोजेक्ट कभी पॉज़ नहीं होगा।
     यह फ़ंक्शन बताता है कि आख़िरी गतिविधि कब हुई और ख़तरा कितना है।
     ========================================================= */
  const SB_HEALTH_KEY = 'tw_sb_health_v1';
  function sbHealthStore(h) {
    try { localStorage.setItem(SB_HEALTH_KEY, JSON.stringify({ h: h, at: Date.now() })); } catch (e) {}
    return h;
  }
  function sbHealthCached() {
    try {
      const raw = JSON.parse(localStorage.getItem(SB_HEALTH_KEY) || 'null');
      if (raw && raw.h) return raw.h;
    } catch (e) {}
    return null;
  }
  /* Supabase पॉज़ होने पर क्या एरर आता है */
  function sbIsPaused(status, raw) {
    const t = String(raw || '');
    if (/paus|suspend|hibernat|restoring|provision/i.test(t)) return true;
    if (status === 522 || status === 523 || status === 524 || status === 503 || status === 504) return true;
    return false;
  }
  async function sbHealth() {
    const c = cfg().supabase;
    if (!c || !c.url || !c.key) {
      return sbHealthStore({ on: false, state: 'off', msg: 'Supabase बंद है', risk: 'unknown', at: Date.now() });
    }
    const t0 = Date.now();
    try {
      /* एक ही सस्ता GET — tw_sync_log में आख़िरी गतिविधि + हार्टबीट */
      const url = c.url + '/rest/v1/tw_sync_log?select=created_at,note,tbl&order=created_at.desc&limit=1';
      const r = await sbFetch(c, url, {});
      const ms = Date.now() - t0;
      if (!r.ok) {
        let j = null; try { j = await r.json(); } catch (e) {}
        const raw = (j && (j.message || j.error || j.hint)) || ('HTTP ' + r.status);
        const paused = sbIsPaused(r.status, raw);
        return sbHealthStore({
          on: true, state: 'err', paused: paused, ms: ms,
          msg: paused
            ? 'प्रोजेक्ट पॉज़ है — Supabase डैशबोर्ड से "Resume" दबाएँ'
            : sbErrMsg(r.status, j),
          risk: 'danger', at: Date.now()
        });
      }
      const arr = await r.json();
      const row = (arr && arr.length) ? arr[0] : null;
      const last = row ? row.created_at : null;
      const lastMs = last ? Date.parse(last) : 0;
      const ageH = lastMs ? (Date.now() - lastMs) / 36e5 : null;
      const days = (ageH == null) ? null : ageH / 24;
      let risk = 'ok';
      if (days == null) risk = 'unknown';
      else if (days >= 6) risk = 'danger';
      else if (days >= 4) risk = 'warn';
      return sbHealthStore({
        on: true, state: 'ok', ms: ms, last: last, ageH: ageH, days: days,
        note: (row && row.note) || '', tbl: (row && row.tbl) || '',
        risk: risk, at: Date.now()
      });
    } catch (e) {
      return sbHealthStore({
        on: true, state: 'err', paused: false, msg: (e && e.message) || String(e),
        risk: 'danger', at: Date.now()
      });
    }
  }
  S.sbHealth = sbHealth;
  S.sbHealthCached = sbHealthCached;
  S.sbHealthStore = sbHealthStore;

  /* =========================================================
     ऐप-साइड हार्टबीट — 7-दिन पॉज़ का दूसरा क़िला
     रात का क्रॉन (server पर) रोज़ जागाता है। यह काम ख़ुद ऐप करता है:
     जब भी ऐप खुलेगा, कम से कम 6 घंटे में एक छोटी पंक्ति tw_settings
     में लिख देगा → डेटाबेस में गतिविधि → प्रोजेक्ट कभी पॉज़ नहीं होगा।
     ख़र्च: 6 घंटे में सिर्फ़ 1 छोटा रिक्वेस्ट।
     ========================================================= */
  const SB_HB_KEY = 'tw_sb_hb_v1';
  const SB_HB_EVERY = 6 * 3600 * 1000;      /* 6 घंटे */
  async function sbHeartbeat(force) {
    const c = cfg().supabase;
    if (!c || !c.url || !c.key || !c.on) return false;
    let last = 0;
    try { last = Number(localStorage.getItem(SB_HB_KEY) || 0); } catch (e) {}
    if (!force && last && (Date.now() - last) < SB_HB_EVERY) return false;
    try {
      await sbSetSetting('heartbeat', { at: Date.now(), by: 'app' });
      try { localStorage.setItem(SB_HB_KEY, String(Date.now())); } catch (e) {}
      return true;
    } catch (e) {
      return false;                         /* हार्टबीट न हो तो भी ऐप चलता रहे */
    }
  }
  S.sbHeartbeat = sbHeartbeat;
  /* ख़तरे का इंतज़ार — 4 दिन से ज़्यादा खाली हो तो "warn", 6 दिन से ज़्यादा हो तो "danger" */
  S.sbPauseRisk = function (days) {
    if (days == null) return { key: 'unknown', label: 'पता नहीं', cls: 'gray' };
    if (days >= 6) return { key: 'danger', label: 'ख़तरा — प्रोजेक्ट पॉज़ हो सकता है', cls: 'red' };
    if (days >= 4) return { key: 'warn', label: 'ध्यान दें — कल-परसों हार्टबीट चाहिए', cls: 'gold' };
    return { key: 'ok', label: 'सुरक्षित — रोज़ हार्टबीट चल रहा है', cls: 'green' };
  };

  /* ---------------- FIREBASE ---------------- */
  const fbUrl = (c, path) => (c.dbUrl || ('https://' + c.projectId + '-default-rtdb.firebaseio.com')).replace(/\/$/, '') + '/' + path;
  /* ---------------- सुरक्षित वॉल्ट ----------------
     Firebase के नियम सिर्फ़ "लॉगिन ज़रूरी" हैं — यानी कोई भी लॉग-इन वाला
     दूसरा खाता आपका डेटा पढ़ सकता है। नियम आपके कंसोल से बदलने होते हैं,
     इसलिए ऐप खुद डेटा को एन्क्रिप्ट करके रखता है (AES-GCM) और अपना
     अलग-अलग रास्ता (वॉल्ट) बनाता है। कुंजी सिर्फ़ इस फ़ोन में रहती है। */
  const VAULT_KEY = 'tw_vault_v1';
  function vault() {
    try {
      let v = JSON.parse(localStorage.getItem(VAULT_KEY) || 'null');
      if (v && v.id && v.key) return v;
    } catch (e) {}
    const hex = (n) => {
      const b = new Uint8Array(n);
      if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(b);
      else for (let i = 0; i < n; i++) b[i] = Math.floor(Math.random() * 256);
      return Array.from(b).map((x) => x.toString(16).padStart(2, '0')).join('');
    };
    const id = 'v' + hex(16);          /* वॉल्ट का रास्ता */
    const key = hex(32);               /* 256-बिट कुंजी (hex) */
    v = { id: id, key: key, created: Date.now() };
    try { localStorage.setItem(VAULT_KEY, JSON.stringify(v)); } catch (e) {}
    return v;
  }
  S.vaultId = function () { return vault().id; };
  S.vaultKey = function () { return vault().key; };

  /* सिंक कोड डालो (नया फ़ोन / नया होस्ट — Vercel/Netlify) — यही डेटा ला देगा */
  S.setVaultCode = function (code) {
    const raw = String(code || '').trim();
    if (!raw) throw new Error('सिंक कोड खाली है');
    const parts = raw.split('.');
    const id = (parts[0] || '').trim();
    const key = (parts[1] || '').trim();
    if (!/^v[0-9a-f]{32}$/i.test(id)) throw new Error('सिंक कोड सही नहीं लगा (पहला हिस्सा ग़लत)');
    if (!/^[0-9a-f]{64}$/i.test(key)) throw new Error('सिंक कोड सही नहीं लगा (कुंजी ग़लत)');
    try { localStorage.setItem(VAULT_KEY, JSON.stringify({ id: id, key: key, created: Date.now() })); }
    catch (e) { throw new Error('ब्राउज़र में सेव नहीं हो पाया (प्राइवेट मोड बंद करें)'); }
    S.state.firebase = { on: true, state: 'busy', msg: 'नया वॉल्ट लग रहा है…' };
    return { id: id, key: key };
  };
  /* URL से सिंक कोड: index.html?sync=<code>  (नए होस्ट पर डेटा लाने का सबसे आसान तरीक़ा) */
  S.applyUrlSync = function () {
    try {
      const q = new URLSearchParams(location.search);
      const code = q.get('sync');
      if (!code) return false;
      S.setVaultCode(code);
      try { history.replaceState(null, '', location.pathname); } catch (e) {}
      return true;
    } catch (e) { return false; }
  };

  /* base64 <-> bytes (IV सिफ़र के लिए) */
  function b64e(buf) {
    const b = new Uint8Array(buf); let s = '';
    for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s);
  }
  function b64d(str) {
    const s = atob(str); const b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  }
  /* hex कुंजी -> bytes (32 बाइट = 256 बिट) */
  function hexBytes(hex) {
    const h = String(hex || '');
    const b = new Uint8Array(Math.floor(h.length / 2));
    for (let i = 0; i < b.length; i++) b[i] = parseInt(h.substr(i * 2, 2), 16) || 0;
    return b;
  }
  async function vaultKeyBytes() {
    const v = vault();
    return crypto.subtle.importKey('raw', hexBytes(v.key), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  }
  /* टेक्स्ट एन्क्रिप्ट/डिक्रिप्ट — WebCrypto नहीं हो तो सादा पाठ (सुरक्षित फ़ॉलबैक) */
  async function encText(txt) {
    try {
      if (!window.crypto || !crypto.subtle) return 'PLAIN:' + txt;
      const key = await vaultKeyBytes();
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(String(txt)));
      return 'ENC:' + b64e(iv) + '.' + b64e(ct);
    } catch (e) { return 'PLAIN:' + txt; }
  }
  async function decText(s) {
    try {
      s = String(s == null ? '' : s);
      if (s.indexOf('PLAIN:') === 0) return s.slice(6);
      if (s.indexOf('ENC:') !== 0) return s;
      const parts = s.slice(4).split('.');
      const key = await vaultKeyBytes();
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(parts[0]) }, key, b64d(parts[1]));
      return new TextDecoder().decode(pt);
    } catch (e) { return ''; }
  }
  S.encText = encText; S.decText = decText;

  /* Firebase से पूछो — 401 आए तो अपने-आप फिर से जुड़कर एक बार फिर कोशिश */
  async function fbJSON(c, path, opts) {
    let r = await httpJSON(await fbUrlAuth(c, path), opts);
    if (r && (r.status === 401 || r.status === 403)) {
      fbAuthSave(null);
      try { await fbAutoAuth(); } catch (e) {}
      r = await httpJSON(await fbUrlAuth(c, path), opts);
    }
    return r;
  }

  /* auth टोकन जोड़ो (Rules बंद होने पर ज़रूरी) */
  async function fbUrlAuth(c, path) {
    const tok = await fbToken();
    const sep = path.indexOf('?') >= 0 ? '&' : '?';
    return fbUrl(c, path) + (tok ? sep + 'auth=' + encodeURIComponent(tok) : '');
  }

  /* Rules में अक्सर root की नहीं, टेबल-वार अनुमति होती है — इसलिए टेबल टेस्ट करते हैं */
  const FB_PROBES = ['settings', 'rate_card', 'diary', 'farmers', 'payments', 'expenses'];
  let fbProbeOk = '';      /* जो टेबल चली उसका नाम कैश (हर बार 6 टेबल टेस्ट नहीं) */
  async function fbPing() {
    const c = cfg().firebase;
    let lastErr = null;
    const probes = fbProbeOk ? [fbProbeOk].concat(FB_PROBES.filter((x) => x !== fbProbeOk)) : FB_PROBES;
    for (const t of probes) {
      try {
        const r = await fbJSON(c, fbPath(t) + '.json?shallow=true', { timeout: 12000 });
        if (r.ok) { fbProbeOk = t; return { ok: true, table: t, keys: r.data ? Object.keys(r.data) : [], auth: fbAuthUser() }; }
        lastErr = fbErr(r);
        if (!/साइन-इन चाहिए|मना किया/.test(lastErr)) break;
      } catch (e) { lastErr = e.message; }
    }
    throw new Error(lastErr || 'Firebase से संपर्क नहीं हो पाया');
  }
  function fbErr(r) {
    if (r.status === 401 || r.status === 403) {
      return fbAuthUser()
        ? 'Firebase ने मना किया — फिर से जोड़ने की कोशिश हो रही है'
        : 'Firebase फिर से जुड़ रहा है (आपको कुछ करने की ज़रूरत नहीं)';
    }
    return 'Firebase ' + r.status + (r.text ? ' — ' + String(r.text).slice(0, 120) : '');
  }
  /* लागू दर = बिल ÷ मात्रा (ताकि शीट का "इस बार का बिल" बिल्कुल वही निकले जो ऐप ने गिना) */
  function appliedRate(e) {
    const q = num(e.qty);
    if (!q) return e.rateManual ? num(e.rateManual) : '';
    const r = num(e.amount) / q;
    if (!isFinite(r)) return e.rateManual ? num(e.rateManual) : '';
    return Math.round(r * 100) / 100;
  }

  /* ---------------- Firebase structure ----------------
     vaults/<vaultId>/
        manifest.json   ← structure की सूची (कौन-सी टेबल, क्या फ़ील्ड, कब अपडेट)
        <table>         ← एन्क्रिप्टेड पंक्तियाँ  {e:'ENC:...'}
        mirror/<table>  ← सादा हिसाब (रिपोर्ट/छपाई के लिए)
        _meta           ← बदलाव का संकेत
     -------------------------------------------------- */
  const MIRROR_TABLES = ['deletions', 'farmers', 'diary', 'payments', 'expenses', 'drivers',
    'attendance', 'salary_payments', 'bookings', 'evening', 'rate_card', 'settings', 'opening'];

  /* किसी raw sync row को delete marker से मिलाओ. पुराने format में असली ID
     note के [tw:...] tag में हो सकती है, इसलिए fromRow भी जाँचो. */
  function deletionMatch(table, row) {
    if (!row || !TW.deletionForRow) return null;
    const direct = TW.deletionForRow(table, row);
    if (direct) return direct;
    const def = TABLES[table];
    if (!def || !def.fromRow) return null;
    try { return TW.deletionForRow(table, def.fromRow(row)); } catch (e) { return null; }
  }

  /* मिरर: शीट-स्क्रिप्ट के लिए सादा हिसाब. सामान्य write पहले जैसा full PUT है;
     delete marker होने पर targeted PATCH — unrelated remote rows सुरक्षित रहें. */
  async function fbWriteMirror(c, table, def, rows, purgeDeleted) {
    const mir = {};
    let n = 0, purged = 0;
    if (purgeDeleted) {
      const old = await fbJSON(c, fbPath('mirror/' + table) + '.json', { timeout: 20000 });
      if (!old.ok) throw new Error(fbErr(old));
      const existing = (old.data && typeof old.data === 'object') ? old.data : {};
      Object.keys(existing).forEach((key) => {
        if (deletionMatch(table, existing[key])) { mir[key] = null; purged++; }
      });
    }
    for (const r of (rows || [])) {
      let row = null;
      try { row = def.toRow(r); } catch (e) { row = null; }
      if (!row) continue;
      if (row.demo && !cfg().includeDemo) continue;
      mir[fbSafeKey(row.id, n)] = row;
      n++;
    }
    const r = await fbJSON(c, fbPath('mirror/' + table) + '.json', {
      timeout: 30000,
      fetchOpts: { method: purgeDeleted ? 'PATCH' : 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(mir) }
    });
    if (!r.ok) throw new Error(fbErr(r));
    return { ok: n, purged: purged };
  }

  /* मैनिफ़ेस्ट — structure की साफ़ सूची (नया फ़ोन/होस्ट खुद समझ सके) */
  async function fbWriteManifest(c) {
    const m = {
      app: 'TRACTOR WALA', version: '2.3', id: vault().id,
      updated: new Date().toISOString(),
      tables: MIRROR_TABLES,
      schema: {
        deletions: ['id', 'farmerId', 'farmerIds', 'name', 'nameKey', 'deletedAt', 'updatedAt', 'rows'],
        farmers: ['id', 'name', 'mobile', 'village', 'createdAt', 'farm_name', 'acres', 'status', 'note'],
        diary: ['id', 'seq_no', 'date', 'time', 'farmer', 'farmer_id', 'farm_name', 'crop', 'work',
          'unit', 'qty', 'rate_manual', 'cash', 'online', 'bill', 'total_paid', 'due', 'season', 'note'],
        payments: ['id', 'date', 'farmer', 'farmer_id', 'amount', 'mode', 'note'],
        expenses: ['id', 'date', 'type', 'litres', 'rate_per_litre', 'amount', 'season', 'note'],
        drivers: ['id', 'name', 'phone', 'salary', 'start_date', 'end_date', 'status'],
        attendance: ['id', 'date', 'driver', 'status', 'note'],
        salary_payments: ['id', 'date', 'driver', 'for_month', 'amount', 'note'],
        bookings: ['id', 'date', 'farmer', 'farmer_id', 'work', 'unit', 'qty', 'expected_date', 'status', 'advance', 'note'],
        evening: ['id', 'date'],
        rate_card: ['id', 'work', 'unit', 'base_rate', 'key', 'note'],
        settings: ['id', 'owner', 'region', 'multiplier'],
        opening: ['id', 'farmer_id', 'amount', 'note']
      },
      note: 'एन्क्रिप्टेड टेबल = सुरक्षित कॉपी · mirror = सादा हिसाब (शीट स्क्रिप्ट इसी को भरता है)'
    };
    await fbJSON(c, fbPath('manifest') + '.json', {   /* 'manifest.json.json' नहीं — Firebase डॉट वाला नोड नाम नहीं लेता */
      timeout: 20000,
      fetchOpts: { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(m) }
    });
    return m;
  }
  S.fbWriteManifest = fbWriteManifest;

  /* एक ही PATCH — सारी पंक्तियाँ एक बार में (id के हिसाब से merge, कुछ भी मिटता नहीं) */
  /* Firebase कुंजी में . $ # [ ] / नहीं चलते — रेट कार्ड जैसे नाम ("कल्ची / खेताई")
     इसलिए हर स्लैश को '-' बना देते हैं (पंक्ति का असली id उसके अंदर रहता है) */
  function fbSafeKey(s, fb) {
    const k = String(s == null ? '' : s).replace(/[.$#\[\]\/]/g, '-').trim();
    return k || ('r' + (fb || Math.random().toString(36).slice(2, 9)));
  }

  /* Firebase पाथ — हर डिवाइस का अपना वॉल्ट: vaults/<वॉल्ट-आईडी>/<टेबल> */
  function fbPath(path) { return 'vaults/' + vault().id + '/' + path; }
  /* वॉल्ट का रूट — सारी टेबल एक ही रिक्वेस्ट में (पहले हर टेबल अलग = 11 कॉल) */
  function fbVaultRoot() { return 'vaults/' + vault().id; }

  /* सारा वॉल्ट एक ही कॉल में पढ़ो → टेबल के हिसाब से बाँटो */
  async function fbPullAll() {
    const c = cfg().firebase;
    const r = await fbJSON(c, fbVaultRoot() + '.json', { timeout: 20000 });
    if (!r.ok) throw new Error(fbErr(r));
    const d = (r.data && typeof r.data === 'object') ? r.data : {};
    const byTbl = {};
    for (const tbl of Object.keys(d)) {
      const sub = d[tbl];
      if (!sub || typeof sub !== 'object') continue;
      const rows = [];
      for (const k of Object.keys(sub)) {
        const v = sub[k];
        let row = null;
        if (v && typeof v === 'object' && typeof v.e === 'string') {
          try { row = JSON.parse(await decText(v.e)); } catch (e) { row = null; }
        } else if (v && typeof v === 'object') row = v;        /* पुराना (सादा) फ़ॉर्मैट */
        if (row) { if (!row.id) row.id = k; rows.push(row); }
      }
      if (rows.length) byTbl[tbl] = rows;
    }
    return byTbl;
  }
  S.fbPullAll = fbPullAll;

  async function fbPushTable(table, rows, purgeDeleted) {
    const c = cfg().firebase;
    const body = {};
    let i = 0, purged = 0;
    if (purgeDeleted) {
      /* PATCH में null सिर्फ़ marker से मिली remote keys हटाता है. पूरा table
         PUT करने पर नया/अधूरा device अनजाने में दूसरे किसानों का data मिटा सकता था. */
      const old = await fbJSON(c, fbPath(table) + '.json', { timeout: 20000 });
      if (!old.ok) throw new Error(fbErr(old));
      const existing = (old.data && typeof old.data === 'object') ? old.data : {};
      for (const key of Object.keys(existing)) {
        const v = existing[key];
        let row = null;
        if (v && typeof v === 'object' && typeof v.e === 'string') {
          try { row = JSON.parse(await decText(v.e)); } catch (e) { row = null; }
        } else if (v && typeof v === 'object') row = v;
        if (deletionMatch(table, row)) { body[key] = null; purged++; }
      }
    }
    for (const row of rows) {
      const key = fbSafeKey(row.id, i++);
      /* हर पंक्ति एन्क्रिप्ट — DB में सिर्फ़ सिफ़र टेक्स्ट दिखेगा */
      body[key] = { e: await encText(JSON.stringify(row)) };
    }
    const r = await fbJSON(c, fbPath(table) + '.json', {
      timeout: 30000,
      fetchOpts: { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    });
    if (!r.ok) throw new Error(fbErr(r));
    return { ok: rows.length, bad: [], purged: purged };
  }
  async function fbPullTable(table, strict) {
    const c = cfg().firebase;
    const r = await fbJSON(c, fbPath(table) + '.json', { timeout: 15000 });
    if (!r.ok) throw new Error(fbErr(r));
    const d = r.data || {};
    const out = [];
    for (const k of Object.keys(d)) {
      const v = d[k];
      let row = null;
      if (v && typeof v === 'object' && typeof v.e === 'string') {
        try {
          const plain = await decText(v.e);
          if (!plain) throw new Error('empty plaintext');
          row = JSON.parse(plain);
        } catch (e) {
          /* marker decrypt/parse failure को खाली list मानना fail-open होगा. */
          if (strict) throw new Error('Delete marker पढ़ा/खोला नहीं जा सका — sync रुका');
          row = null;
        }
      } else if (v && typeof v === 'object') row = v;      /* पुराना (सादा) फ़ॉर्मैट */
      else if (strict && v != null) throw new Error('Delete marker का format सही नहीं है');
      if (row) { if (!row.id) row.id = k; out.push(row); }
    }
    return out;
  }
  async function fbDelete(table, ids) {
    const c = cfg().firebase;
    for (const id of ids) {
      await httpJSON(await fbUrlAuth(c, fbPath(table) + '/' + encodeURIComponent(fbSafeKey(id)) + '.json'), { timeout: 12000, fetchOpts: { method: 'DELETE' } });
    }
    return true;
  }

  S.fbDelete = fbDelete;

  /* ---------------- PUSH ---------------- */
  const pushed = {};                       // table → { rowId : hash }
  function hashOf(s) {
    let h = 0; const str = String(s);
    for (let i = 0; i < str.length; i++) { h = ((h << 5) - h + str.charCodeAt(i)) | 0; }
    return String(h);
  }
  function rowHash(row) {
    const o = {};
    Object.keys(row).forEach((k) => { if (k !== 'updatedAt') o[k] = row[k]; });
    return hashOf(JSON.stringify(o));
  }

  /* हर टेबल का हल्का "फ़िंगरप्रिंट" — बदला है या नहीं (पंक्तियाँ + सबसे नया बदलाव) */
  const sigFb = {}, sigSb = {};   /* हर बैकएंड के लिए अलग फ़िंगरप्रिंट */
  function tableSig(t) {
    const def = TABLES[t]; if (!def) return '';
    let rows = [];
    try { rows = def.local() || []; } catch (e) { return ''; }
    let newest = 0;
    rows.forEach((r) => {
      const v = Math.max(Number(r.updatedAt) || 0, Number(r.createdAt) || 0);
      if (v > newest) newest = v;
    });
    return rows.length + '|' + newest;
  }

  /* पुश का पेलोड बनाओ — हर पंक्ति के साथ उसका असली "बदला गया" समय (updatedAt)
     तभी दूसरा फ़ोन तय कर पाता है कि उसकी कॉपी पुरानी है या नहीं */
  function buildPayload(def, rows) {
    return rows.map((r) => {
      const p = def.toRow(r);
      if (p) p.updatedAt = Number(r.updatedAt || r.createdAt || 0);
      return p;
    }).filter(Boolean);
  }
  S.buildPayload = buildPayload;

  /* Push/pull दोनों से पहले remote tombstones जानना जरूरी है: पुरानी backup
     वाला device marker pull से पहले stale rows upload/merge न कर सके. एक
     backend का marker पढ़कर दूसरे का data merge करना भी सुरक्षित नहीं. */
  async function preflightDeletionMarkers(c, doFb, doSb) {
    const out = { changed: 0, errors: { firebase: '', supabase: '' } };
    if (doFb) {
      try {
        const rows = await fbPullTable('deletions', true);
        out.changed += mergeTable('deletions', rows);
      } catch (e) { out.errors.firebase = e.message || String(e); }
    }
    if (doSb) {
      try {
        const rows = await sbReadDeletionMarkers(c.supabase);
        out.changed += mergeTable('deletions', rows);
      } catch (e) { out.errors.supabase = e.message || String(e); }
    }
    return out;
  }

  async function pushNow(only) {
    const c = cfg();
    const dirtyVersion = S.dirtyVersion || 0;
    const doFb = c.firebase.on;
    const doSb0 = !!(c.supabase && c.supabase.on && c.supabase.url && c.supabase.key);
    if (!doFb && !doSb0) {
      log('कोई बैकएंड जुड़ा नहीं है', 'warn');
      return { ok: false, firebase: { ok: 0, bad: 0, purged: 0, err: 'कोई बैकएंड जुड़ा नहीं है' },
        supabase: { ok: 0, bad: 0, err: 'कोई बैकएंड जुड़ा नहीं है' } };
    }
    /* Firebase — लॉगिन अपने आप (खाता पहली बार खुद बन जाता है) */
    if (doFb && !fbAuthUser()) {
      try { await fbAutoAuth(); } catch (e) {}
    }
    const pre = await preflightDeletionMarkers(c, doFb, doSb0);
    const preRes = { firebase: { ok: 0, bad: 0, purged: 0, err: pre.errors.firebase },
      supabase: { ok: 0, bad: 0, err: pre.errors.supabase }, preflightChanged: pre.changed };
    if (pre.errors.firebase) S.state.firebase = { on: true, state: 'err', msg: pre.errors.firebase };
    if (pre.errors.supabase) S.state.supabase = { on: true, state: 'err', msg: pre.errors.supabase };
    if (pre.changed) { try { TW.save(true, true); } catch (e) {} }
    /* कोई configured backend marker fail करे तो data upload नहीं; dirty retry. */
    if (pre.errors.firebase || pre.errors.supabase) {
      S.dirty = true; paintPill();
      return preRes;
    }
    /* पहली बार सब जाता है (फ़िंगरप्रिंट खाली = बदला हुआ), उसके बाद सिर्फ़ जो बदला है */
    const allTables = Object.keys(TABLES);
    let tables = only ? [only] : allTables;
    if (!only) {
      const changed = tables.filter((t) => {
        const cur = tableSig(t);
        if (doFb && sigFb[t] !== cur) return true;
        if (doSb0 && sigSb[t] !== cur) return true;
        return false;
      });
      if (changed.length && changed.length < tables.length) {
        tables = changed;
      }
    }
    const res = { firebase: { ok: 0, bad: 0, purged: 0, err: '' },
      supabase: { ok: 0, bad: 0, err: '' } };
    const doSb = !!(c.supabase && c.supabase.on && c.supabase.url && c.supabase.key);

    for (const t of tables) {
      const def = TABLES[t]; if (!def) continue;
      let localRows = [];
      try { localRows = def.local() || []; } catch (e) { continue; }
      const purgeDeleted = TW.deletionAffectsTable ? TW.deletionAffectsTable(t) : false;
      /* Mirror और encrypted payload दोनों के लिए एक ही filtered local list.
         Demo rows भी mirror में leak न हों. */
      let rows = localRows.filter((r) => !(TW.deletionForRow && TW.deletionForRow(t, r)));
      if (!cfg().includeDemo) rows = rows.filter((r) => !(r && r.demo));
      let payload = buildPayload(def, rows);
      /* mapped farmer_id/note tag के बाद भी marker वाली पंक्ति upload न हो */
      if (TW.deletionForRow) payload = payload.filter((p) => !TW.deletionForRow(t, p));
      /* delete के बाद table खाली हो सकती है — तब भी Firebase cleanup चलना चाहिए */
      if (!payload.length && !purgeDeleted) continue;
      pushed[t] = pushed[t] || {};

      /* ---- Firebase ---- */
      if (doFb) {
        S.state.firebase.state = 'busy'; paintPill();
        try {
          const r = await fbPushTable(t, payload, purgeDeleted);
          res.firebase.ok += r.ok; res.firebase.bad += r.bad.length;
          res.firebase.purged += r.purged || 0;
          if (r.bad.length) throw new Error(r.bad.join(', '));
          /* शीट-स्क्रिप्ट के लिए सादा मिरर. Error छिपाना नहीं — retry रहे. */
          await fbWriteMirror(c.firebase, t, def, rows, purgeDeleted);
          sigFb[t] = tableSig(t);            /* encrypted + mirror दोनों लिखे गए */
          S.state.firebase = { on: true, state: 'ok', msg: '✓ ' + r.ok + ' पंक्ति' };
        } catch (e) {
          res.firebase.err = e.message; S.state.firebase = { on: true, state: 'err', msg: e.message };
          log('Firebase लिखना रुका: ' + e.message, 'err');
        }
        paintPill();
      }

      /* ---- Supabase ---- */
      if (doSb && payload.length) {
        S.state.supabase.state = 'busy'; paintPill();
        try {
          const full = payload.filter((p) => cfg().includeDemo || !p.demo);
          const sr = await sbUpsert(c.supabase, t, full);
          sigSb[t] = tableSig(t);          /* सफलतापूर्वक लिखा ✅ */
          res.supabase = res.supabase || { ok: 0, err: '' };
          res.supabase.ok += sr.ok;
          S.state.supabase = { on: true, state: 'ok', msg: '✓ ' + sr.ok + ' पंक्ति' };
        } catch (e) {
          res.supabase = res.supabase || { ok: 0, err: '' };
          res.supabase.err = e.message;
          S.state.supabase = { on: true, state: 'err', msg: e.message };
          log('Supabase लिखना रुका: ' + e.message, 'err');
        }
        paintPill();
      } else if (doSb) {
        /* generic tw_rows में DELETE grant नहीं; marker अलग table में sync होता है */
        sigSb[t] = tableSig(t);
      }

    }
    /* बदलाव-संकेत (meta) — दूसरे फ़ोन/लैप्टॉप को पता चल जाए कि कुछ बदला है */
    const fbChanged = res.firebase.ok + res.firebase.purged;
    if (doFb && fbChanged) {
      try {
        await fbJSON(c.firebase, fbPath('_meta') + '.json', {
          timeout: 10000,
          fetchOpts: { method: 'PATCH', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ v: Date.now() }) }
        });
      } catch (e) {}
    }
    /* structure की सूची (manifest) — नया होस्ट/फ़ोन खुद समझ सके */
    if (doFb && fbChanged) { try { await fbWriteManifest(c.firebase); } catch (e) {} }
    const any = fbChanged + (res.supabase ? res.supabase.ok : 0);
    if (any) {
      log('भेजा गया — Firebase: ' + res.firebase.ok
        + (res.firebase.purged ? ' · पुरानी हटाई: ' + res.firebase.purged : '')
        + (res.supabase ? ' · Supabase: ' + res.supabase.ok : '') + ' पंक्ति', 'ok');
    }
    /* असफल sync अगली auto-tick पर फिर कोशिश होगा; push के दौरान आया नया
       बदलाव (dirtyVersion बदला) गलती से clear नहीं होगा। */
    const failed = (doFb && !!res.firebase.err) || (doSb && !!(res.supabase && res.supabase.err));
    if (res.supabase.ok > 0 && !res.supabase.err) saveCfg({ lastSupabaseWrite: Date.now() });
    if (any && !failed) saveCfg({ lastPush: Date.now() });
    if (failed) S.dirty = true;
    else if (!only && (S.dirtyVersion || 0) === dirtyVersion) S.dirty = false;
    return res;
  }
  /* startup/auto/manual push एक-दूसरे के ऊपर न चलें; dirty deletion से पहले
     initial pull race न करे. असफल call अगली queued call को नहीं रोकती. */
  let pushTail = Promise.resolve();
  function push(only) {
    const run = pushTail.then(() => pushNow(only), () => pushNow(only));
    pushTail = run.catch(() => {});
    return run;
  }
  S.push = push;

  /* ---------------- PULL ---------------- */
  function mergeTable(t, rows) {
    const def = TABLES[t]; if (!def) return 0;
    let changed = 0;

    /* स्थायी delete marker — बाकी किसी table से पहले लागू करो */
    if (t === 'deletions') {
      (rows || []).forEach((rw) => {
        const obj = def.fromRow(rw);
        if (obj && TW.applyDeletion) changed += TW.applyDeletion(obj);
      });
      return changed;
    }

    /* रेट कार्ड — ऐप के रेट सीधे बदलें */
    if (t === 'rate_card') {
      (TW.IMPLEMENTS || []).forEach((im) => {
        rows.forEach((r) => {
          if (r.work !== im.name) return;
          const u = r.unit;
          if (!u) return;
          TW.db.rates[im.id] = TW.db.rates[im.id] || {};
          if (Math.round(TW.num(TW.db.rates[im.id][u])) !== Math.round(TW.num(r.base_rate))) {
            TW.db.rates[im.id][u] = Math.round(TW.num(r.base_rate));
            changed++;
          }
        });
      });
      return changed;
    }

    /* सेटिंग्स — मालिक का नाम / क्षेत्र / गुणक */
    if (t === 'settings') {
      const r = rows[0]; if (!r) return 0;
      if (r.owner && TW.db.settings.owner !== r.owner) { TW.db.settings.owner = r.owner; changed++; }
      if (r.region && TW.db.region.name !== r.region) { TW.db.region.name = r.region; changed++; }
      if (r.multiplier !== '' && r.multiplier !== undefined && Math.abs(TW.num(TW.db.region.multiplier) - TW.num(r.multiplier)) > 0.0001) {
        TW.db.region.multiplier = TW.num(r.multiplier) || 1; changed++;
      }
      return changed;
    }

    const local = def.local();
    const byId = {};
    local.forEach((r) => { byId[r.id] = r; });
    rows.forEach((rw) => {
      /* नमूना/टेस्ट डेटा (demo=true) कभी लोकल बही में नहीं आए */
      if (rw && rw.demo) return;
      const obj = def.fromRow(rw); if (!obj) return;
      if (!obj.id) return;
      /* खाली टेबल-लाइन (सिर्फ़ ID वाली) असली रिकॉर्ड नहीं है */
      if (t === 'farmers' && !String(obj.name || '').trim()) return;
      /* पुरानी sync copy को farmer delete के बाद कभी वापस न जोड़ो */
      /* raw row में farmer नाम/createdAt हो तो वह भी जाँचो; fromRow के बाद
         note-tag ID और local fresh-farmer fallback deletionMatch खुद देखता है. */
      const deleted = deletionMatch(t, rw);
      if (deleted) {
        if (TW.applyDeletion) changed += TW.applyDeletion(deleted);
        return;
      }
      let ex = byId[obj.id];

      /* नाम से मिलान (ड्राइवर/हाज़िरी/पगार/बुकिंग) — farmer कभी नहीं:
         same-name UI grouping अलग चीज़ है, sync identity ID ही है. */
      if (!ex && t !== 'farmers' && obj.name) ex = local.find((x) => x.name && x.name === obj.name);
      if (!ex && t === 'attendance') {
        const nm = (stripTag(rw.note || '') || '').split(' ')[0];
        ex = local.find((x) => x.date === obj.date && nm && x.driverName === nm);
      }
      if (!ex && t === 'salary_payments') {
        const nm = (stripTag(rw.note || '') || '').split(' ')[0];
        ex = local.find((x) => x.date === obj.date && nm && x.driverName === nm);
      }
      if (!ex && t === 'bookings') ex = local.find((x) => x.name === obj.name && x.date === obj.date);

      if (ex) {
        /* ---- नया vs पुराना: लोकल नया है तो सर्वर वाला पुराना मत मारो ----
           (बिना इसके सर्वर से आई पुरानी कॉपी नई एडिट मिटा देती थी) */
        const remoteTs = Number((rw && rw.data && rw.data.updatedAt) || (rw && rw.updatedAt) || 0);
        const localTs  = Number(ex.updatedAt || ex.createdAt || 0);
        if (remoteTs > 0 && localTs > 0 && remoteTs < localTs) {
          S.skippedOld = (S.skippedOld || 0) + 1;   /* नया लोकल बचा रहा */
          return;
        }
        let diff = false;
        Object.keys(obj).forEach((k) => {
          if (k === 'id') return;
          const v = obj[k];
          if (v === undefined || v === null || v === '') return;
          if (String(ex[k] == null ? '' : ex[k]) !== String(v)) { ex[k] = v; diff = true; }
        });
        if (remoteTs > 0 && remoteTs >= localTs) ex.updatedAt = remoteTs;
        if (diff) changed++;
      } else {
        const fresh = Object.assign({}, obj);
        /* Remote creation time preserve करो; arrival time से replace करने पर
           fresh-ID proof अगली pull/reload में बदल सकता था. */
        fresh.createdAt = timeValue(obj.createdAt) || Date.now();
        fresh.updatedAt = Date.now();
        const rts = Number((rw && rw.data && rw.data.updatedAt) || (rw && rw.updatedAt) || 0);
        if (rts > 0) fresh.updatedAt = rts;
        if (t === 'expenses') {
          if (fresh.type === 'डीजल') TW.db.diesel.push(fresh); else TW.db.maintenance.push(fresh);
        } else if (t === 'opening') { TW.db.openings = TW.db.openings || []; TW.db.openings.push(fresh); }
        else if (t === 'salary_payments') { TW.db.salaryPayments = TW.db.salaryPayments || []; TW.db.salaryPayments.push(fresh); }
        else if (t === 'diary') { TW.db.entries.push(fresh); }
        else if (t === 'payments') { TW.db.payments.push(fresh); }
        else if (t === 'farmers') { TW.db.farmers.push(fresh); }
        else if (t === 'drivers') { TW.db.drivers.push(fresh); }
        else if (t === 'attendance') { TW.db.attendance.push(fresh); }
        else if (t === 'bookings') { TW.db.bookings.push(fresh); }
        changed++;
      }
    });
    return changed;
  }

  S.mergeTable = mergeTable;   /* टेस्ट के लिए खुला */
  async function pull(only, src) {
    /* Firebase — लॉगिन अपने आप */
    if ((!src || src === 'fb') && cfg().firebase.on && !fbAuthUser()) {
      try { await fbAutoAuth(); } catch (e) {}
    }
    const c = cfg();
    const doFb = c.firebase.on;
    const doSb = !!(c.supabase && c.supabase.on && c.supabase.url && c.supabase.key);
    if (!doFb && !doSb) return { ok: false, changed: 0 };
    const tables = only ? [only] : Object.keys(TABLES).filter((t) => t !== 'settings');

    /* Global marker gate: एक backend का marker दूसरे backend के data से पहले
       लागू होना जरूरी है. किसी भी configured marker की failure पर दोनों
       backends का non-marker data रुके — वरना पुरानी copy बीच में लौट सकती है. */
    const pre = await preflightDeletionMarkers(c, doFb, doSb);
    let changed = pre.changed;
    let ok = !pre.errors.firebase && !pre.errors.supabase;
    const markersOk = ok;
    const markerError = pre.errors.firebase || pre.errors.supabase || '';

    if (doFb) {
      S.state.firebase.state = 'busy'; paintPill();
      const denied = markersOk ? [] : ['deletions'];
      try {
        if (markersOk) {
          const otherTables = tables.filter((t) => t !== 'deletions');
          if (only) {
            for (const t of otherTables) {
              try {
                const rows = await fbPullTable(t);
                if (rows.length) changed += mergeTable(t, rows);
              } catch (e2) { denied.push(t); }
            }
          } else if (otherTables.length) {
            try {
              /* global preflight के बाद सारा वॉल्ट एक call में. */
              const byTbl = await fbPullAll();
              for (const t of otherTables) {
                const rows = byTbl[t] || [];
                if (rows.length) changed += mergeTable(t, rows);
              }
            } catch (e2) {
              /* root read denied हो तो table-level fallback; marker दोबारा नहीं. */
              for (const t of otherTables) {
                try {
                  const rows = await fbPullTable(t);
                  if (rows.length) changed += mergeTable(t, rows);
                } catch (e3) { denied.push(t); }
              }
            }
          }
        }
        if (denied.length) {
          ok = false;
          const noAuth = !S.fbAuthUser || !S.fbAuthUser();
          S.state.firebase = { on: true, state: 'err', msg: !markersOk
            ? 'Delete marker पूरी तरह नहीं मिले — data merge रुका'
            : (noAuth ? 'लॉगिन चाहिए — नीचे बटन से साइन-इन करें'
              : 'कुछ टेबल नहीं पढ़ी जा सकीं (' + denied.length + ')') };
          log(!markersOk ? 'Firebase data merge रुका — delete marker gate: ' + markerError
            : 'Firebase: ये टेबल नहीं पढ़ी जा सकीं — ' + denied.join(', ')
              + (noAuth ? ' (साइन-इन चाहिए)' : ' (Rules की अनुमति देखें)'), 'warn');
        } else {
          S.state.firebase = { on: true, state: 'ok', msg: '✓ ताज़ा' };
        }
      } catch (e) {
        ok = false;
        S.state.firebase = { on: true, state: 'err', msg: e.message };
        log('Firebase से पढ़ना रुका: ' + e.message, 'err');
      }
      paintPill();
    }

    if (doSb) {
      S.state.supabase.state = 'busy'; paintPill();
      let sbErr = markersOk ? '' : markerError;
      if (!markersOk) {
        S.state.supabase = { on: true, state: 'err', msg: 'Delete marker पूरी तरह नहीं मिले — data merge रुका' };
        log('Supabase data merge रुका — delete marker gate: ' + sbErr, 'err');
      } else {
        try {
          /* Markers preflight में apply हो चुके हैं; अब सिर्फ़ data पढ़ो. */
          const byTbl = {};
          if (!only || only !== 'deletions') Object.assign(byTbl, await sbReadAll(c.supabase));
          for (const t of tables) {
            if (t === 'deletions') continue;
            try {
              const rows = byTbl[t] || [];
              if (!rows.length) continue;
              changed += mergeTable(t, rows);
            } catch (e2) { if (!sbErr) sbErr = e2.message; }
          }
          if (sbErr) {
            ok = false;
            S.state.supabase = { on: true, state: 'err', msg: sbErr };
            log('Supabase से पढ़ना रुका: ' + sbErr, 'err');
          } else {
            S.state.supabase = { on: true, state: 'ok', msg: '✓ ताज़ा' };
          }
        } catch (e) {
          ok = false;
          S.state.supabase = { on: true, state: 'err', msg: e.message };
          log('Supabase से पढ़ना रुका: ' + e.message, 'err');
        }
      }
      paintPill();
    }

    /* Marker gate fail होने पर local data में भी कोई secondary merge नहीं. */
    if (markersOk) {
      try {
        const fixed = TW.resolveEntryDrivers ? TW.resolveEntryDrivers() : 0;
        if (fixed) changed += fixed;
      } catch (e) {}
    }

    if (changed) {
      TW.save(true, true);   /* marker/purge भी तुरंत persist हों */
      log('सर्वर से ' + changed + ' नई/बदली हुई पंक्ति आई', 'ok');
      try { TW.app && TW.app.render && TW.app.render(); } catch (e) {}
    }
    saveCfg({ lastPull: Date.now() });
    /* डेटाबेस में गतिविधि दर्ज़ करो — ताकि प्रोजेक्ट 7 दिन खाली न रहे (पॉज़ न हो) */
    try { await sbHeartbeat(false); } catch (e) {}
    return { ok: ok, changed: changed, errors: pre.errors };
  }
  S.pull = pull;

  /* ---------------- नमूना डेटा हटाओ (दोनों जगह से) ---------------- */
  async function clearDemo() {
    const demoIds = {};
    Object.keys(TABLES).forEach((t) => {
      const def = TABLES[t];
      let rows = []; try { rows = def.local() || []; } catch (e) {}
      demoIds[t] = rows.filter((r) => r.demo).map((r) => r.id);
    });
    const c = cfg();
    if (c.firebase.on) {
      try {
        for (const t of Object.keys(demoIds)) if (demoIds[t].length) await fbDelete(t, demoIds[t]);
        log('Firebase से नमूना डेटा हटाया (' + demoIds.diary.length + ' डायरी पंक्ति)', 'ok');
      } catch (e) { log('Firebase से नमूना हटाने में दिक्कत: ' + e.message, 'err'); }
    }
    return demoIds;
  }
  S.clearDemoRemote = clearDemo;

  /* ---------------- ऑटो सिंक ---------------- */
  let autoTimer = null, pollTimer = null;
  S.stampDirty = function () {
    const c = cfg();
    if (!c.auto) return;
    S.dirty = true;
    S.dirtyVersion = (S.dirtyVersion || 0) + 1;
    S.scheduleAuto();
  };
  S.scheduleAuto = function () {
    if (!cfg().auto) return;
    if (autoTimer) clearTimeout(autoTimer);
    autoTimer = setTimeout(() => { autoTimer = null; push().catch(() => {}); }, 1200);
  };
  /* हल्का चेक: पहले बस "क्या कुछ बदला?" देखो (1-2 छोटे रिक्वेस्ट),
     बदला हो तभी पूरा पुल करो — इससे ऐप हल्का रहता है (रैग नहीं) */
  let lastFbMeta = 0, tickCount = 0;
  async function fbMetaV() {
    const c = cfg().firebase;
    const r = await httpJSON(await fbUrlAuth(c, fbPath('_meta') + '.json'), { timeout: 10000 });
    if (!r.ok) return -1;
    return (r.data && Number(r.data.v)) || 0;
  }
  async function autoTick() {
    const c = cfg();
    if (!c.auto) return;
    if (!c.firebase.on && !(c.supabase && c.supabase.on)) return;
    if (typeof document !== 'undefined' && document.hidden) return;   /* फ़ोन जेब में हो तो रुको */
    /* offline में हुआ delete/बदलाव नेटवर्क आते ही अपने-आप फिर से भेजो.
       असफल push के बाद pull नहीं: वरना पुरानी server copy local पर चढ़ सकती है. */
    if (S.dirty) {
      try {
        const r = await push();
        if (!r || (r.firebase && r.firebase.err) || (r.supabase && r.supabase.err)) return;
      } catch (e) { return; }
    }
    tickCount++;
    /* 7-दिन पॉज़ से बचाव — हर टिक पर (ख़ुद 6 घंटे में एक बार) डेटाबेस में गतिविधि दर्ज़ करो */
    try { await sbHeartbeat(false); } catch (e) {}
    const full = (tickCount % 5 === 0);   /* हर 50 सेकंड में एक बार पूरा पुल (सुरक्षा जाल) */
    let needFb = full;
    if (!full) {
      if (c.firebase.on) {
        try { const v = await fbMetaV(); if (v !== lastFbMeta && v >= 0) { lastFbMeta = v; needFb = true; } } catch (e) {}
      }
    }
    /* एक ही पुल — Firebase + Supabase दोनों साथ आ जाते हैं */
    if (needFb) await pull(null, 'fb');
  }
  S.autoTick = autoTick;

  S.startAuto = function () {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(() => { autoTick().catch(() => {}); }, Math.max(5000, (cfg().pollSec || 10) * 1000));
    if (typeof document !== 'undefined') {
      if (!docVis) {
        docVis = true;
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) return;
          docVis = true;
          autoTick().catch(() => {});     /* वापस आते ही तुरंत बदलाव लाओ */
        });
      }
    }
  };
  let docVis = false;
  S.stopAuto = function () { if (pollTimer) clearInterval(pollTimer); pollTimer = null; };;

  S.connectFirebase = async function (projectId, apiKey, dbUrl) {
    saveCfg({ firebase: { on: true, projectId: String(projectId || '').trim(), apiKey: String(apiKey || '').trim(), dbUrl: String(dbUrl || '').trim() } });
    const r = await fbPing();
    S.state.firebase = { on: true, state: 'ok', msg: '✓ जुड़ गया' };
    log('Firebase से जुड़ गया ✅', 'ok');
    paintPill();
    return r;
  };
  S.test = async function () {
    const out = {};
    const c = cfg();
    if (c.firebase.on) {
      try { await fbPing(); out.firebase = 'ok'; log('Firebase टेस्ट: ठीक है ✅', 'ok'); }
      catch (e) { out.firebase = 'err: ' + e.message; log('Firebase टेस्ट: ' + e.message, 'err'); }
    } else out.firebase = 'बंद';
    return out;
  };
  /* स्क्रिप्ट का संस्करण — 2.0 या उससे नया = नया कोड लगा है ✅ */
  function scriptIsNew(v) {
    if (!v || v === 'old') return false;
    const n = parseFloat(String(v).replace(/^v/i, ''));
    return isFinite(n) && n >= 2.0;
  }
  S.scriptIsNew = scriptIsNew;
  TW.scriptIsNew = scriptIsNew;      /* views3 इसे TW.scriptIsNew से पढ़ता है */

  S.status = function () {
    const c = cfg();
    return {
      scriptV: S.scriptV || '',
      firebase: { on: !!c.firebase.on, cfg: c.firebase, state: S.state.firebase },
      supabase: { on: !!(c.supabase && c.supabase.on && c.supabase.url), cfg: c.supabase || {}, state: S.state.supabase },
      auto: c.auto, lastPush: c.lastPush, lastPull: c.lastPull, lastSupabaseWrite: c.lastSupabaseWrite
    };
  };
  S.remote = S.remote || {};

  /* बूट पर अपने आप Firebase से जुड़ जाओ (क्लिक नहीं करना पड़ेगा) */
  (function autoConnect() {
    const c = cfg();
    if (!c.firebase.on) return;
    setTimeout(async function () {
      try {
        const r = await fbPing();
        S.state.firebase = { on: true, state: 'ok', msg: '✓ जुड़ा हुआ' };
        log('Firebase से अपने आप जुड़ गया ✅ — हिसाब अब लाइव सुरक्षित है', 'ok');
        paintPill();
        S.startAuto();
        /* initial pull app.startSync में dirty push के बाद होता है; यहाँ दूसरा
           स्वतंत्र pull रखेंगे तो वही race वापस आ जाएगा. */
      } catch (e) {
        S.state.firebase = { on: true, state: 'err', msg: e.message };
        log('Firebase से जुड़ नहीं पाया: ' + e.message + ' — सेटिंग्स → Firebase देखें', 'err');
        paintPill();
      }
    }, 600);
  })();

  paintPill();
})();
