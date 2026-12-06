/* =============================================================
   TRACTOR WALA — Voice engine
   Fast Hindi/local speech recognition + live field parser
   ============================================================= */
(function () {
  const TW = (window.TW = window.TW || {});
  const V = (TW.voice = {});

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  V.supported = !!SR;

  let rec = null, active = false, wantOn = false;
  let finalText = '', lastError = null;
  let handlers = {};

  /* ---------------------------------------------------------
     recognition control
     --------------------------------------------------------- */
  V.start = function (opts) {
    handlers = opts || {};
    if (!V.supported) {
      handlers.onError && handlers.onError('voice_unsupported');
      return false;
    }
    finalText = '';
    wantOn = true;
    createRec();
    try { rec.start(); } catch (e) { /* already started */ }
    active = true;
    handlers.onState && handlers.onState(true);
    return true;
  };

  V.stop = function () {
    wantOn = false; active = false;
    if (rec) { try { rec.stop(); } catch (e) {} }
    handlers.onState && handlers.onState(false);
  };
  V.toggle = function (opts) { if (active) V.stop(); else V.start(opts); };

  function createRec() {
    if (!SR) return;
    rec = new SR();
    rec.lang = 'hi-IN';
    rec.continuous = true;          // capture long speech without gaps
    rec.interimResults = true;     // show words instantly
    rec.maxAlternatives = 1;

    rec.onresult = (ev) => {
      let interim = '', fin = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i];
        const txt = r[0] ? r[0].transcript : '';
        if (r.isFinal) fin += txt;
        else interim += txt;
      }
      if (fin) {
        finalText = (finalText + ' ' + fin).trim();
        handlers.onFinal && handlers.onFinal(finalText, fin.trim());
      }
      if (interim) handlers.onInterim && handlers.onInterim(interim.trim(), (finalText + ' ' + interim).trim());
    };

    rec.onerror = (ev) => {
      lastError = ev.error;
      if (ev.error === 'no-speech' || ev.error === 'aborted') return;   // auto-restart
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        wantOn = false; active = false;
        handlers.onError && handlers.onError('mic_denied');
        handlers.onState && handlers.onState(false);
      }
    };

    rec.onend = () => {
      if (wantOn) {                        // Chrome stops after silence → restart fast
        try { rec.start(); } catch (e) { setTimeout(() => { try { rec.start(); } catch (e2) {} }, 220); }
      } else {
        active = false;
        handlers.onState && handlers.onState(false);
      }
    };
  }

  /* ---------------------------------------------------------
     Hindi number words
     --------------------------------------------------------- */
  const NUM = {
    'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'छ': 6, 'सात': 7, 'आठ': 8,
    'नौ': 9, 'दस': 10, 'ग्यारह': 11, 'बारह': 12, 'तेरह': 13, 'चौदह': 14, 'पंद्रह': 15, 'पन्दह': 15,
    'सोलह': 16, 'सत्रह': 17, 'अठारह': 18, 'उन्नीस': 19, 'बीस': 20, 'इक्कीस': 21, 'बाईस': 22,
    'तेईस': 23, 'चौबीस': 24, 'पच्चीस': 25, 'पचास': 25, 'छब्बीस': 26, 'सत्ताईस': 27, 'अट्ठाइस': 28,
    'उनतीस': 29, 'तीस': 30, 'इकतीस': 31, 'बत्तीस': 32, 'तैंतीस': 33, 'चौंतीस': 34, 'पैंतीस': 35,
    'छत्तीस': 36, 'सैंतीस': 37, 'अड़तीस': 38, 'उनतालीस': 39, 'चालीस': 40, 'चालीस': 40,
    'पैंतालीस': 45, 'पचास': 50, 'पचास': 50, 'साठ': 60, 'सत्तर': 70, 'अस्सी': 80, 'नब्बे': 90,
    'सौ': 100, 'सो': 100, 'हजार': 1000, 'हज़ार': 1000
  };
  const UNIT_WORDS = {
    'टीना': 'टीना', 'टीना': 'टीना', 'टिना': 'टीना', 'टीना': 'टीना',
    'आदमी': 'आदमी', 'आदमी': 'आदमी', 'आदमी': 'आदमी',
    'कट्ठा': 'कट्ठा', 'कठ्ठा': 'कट्ठा', 'कटा': 'कट्ठा', 'कट्ठे': 'कट्ठा',
    'बीघा': 'बीघा', 'बीघा': 'बीघा', 'बीघे': 'बीघा',
    'एकड़': 'एकड़', 'एकड़': 'एकड़', 'एकड़ा': 'एकड़', 'एकड़े': 'एकड़',
    'ट्रिप': 'ट्रिप', 'ट्रिप': 'ट्रिप', 'फेरा': 'ट्रिप', 'ट्रिप्स': 'ट्रिप',
    'बोरी': 'बोरी', 'बोरी': 'बोरी', 'बोरिया': 'बोरी',
    'मन': 'मन', 'मन': 'मन', 'मण': 'मन',
    'क्विंटल': 'क्विंटल', 'क्विन्टल': 'क्विंटल', 'क्विंटल': 'क्विंटल',
    'घंटा': 'घंटा', 'घंटे': 'घंटा', 'घण्टा': 'घंटा',
    'टोला': 'टोला', 'खेत': 'खेत'
  };
  const CROP_WORDS = {
    'धान': 'धान', 'दान': 'धान', 'पान': 'धान', 'धान': 'धान', 'राइस': 'धान',
    'गेहूँ': 'गेहूँ', 'गेहूं': 'गेहूँ', 'गेहु': 'गेहूँ', 'गेहूँ': 'गेहूँ', 'गेहू': 'गेहूँ', 'गेहू': 'गेहूँ',
    'मक्का': 'मक्का', 'मक्का': 'मक्का', 'मक्का': 'मक्का', 'भुट्टा': 'मक्का', 'मक्का': 'मक्का',
    'अरहर': 'अरहर', 'अरहर': 'अरहर', 'अरहर': 'अरहर', 'तुलसी': 'अरहर',
    'सोयाबीन': 'सोयाबीन', 'सोयाबीन': 'सोयाबीन',
    'सनई': 'सनई', 'ज्वार': 'ज्वार', 'ऊस': 'ऊस', 'लसिम': 'लसिम'
  };
  const IMPL_WORDS = {
    'जुताई': 'jutaai', 'जोत': 'jutaai', 'जोताई': 'jutaai', 'जुताई': 'jutaai',
    'बुवाई': 'buvai', 'बुआई': 'buvai', 'बोई': 'buvai', 'बोवाई': 'buvai', 'सीडड्रिल': 'buvai', 'ड्रिल': 'buvai',
    'कल्ची': 'kaltchi', 'खेताई': 'kaltchi', 'रोटावेटर': 'kaltchi', 'रोटा': 'kaltchi', 'कल्ची': 'kaltchi',
    'निराई': 'niraee', 'गुड़ाई': 'niraee', 'गड़ाई': 'niraee', 'निराई': 'niraee', 'गुडाई': 'niraee',
    'ढुलाई': 'dhulai', 'ढोई': 'dhulai', 'ट्रॉली': 'dhulai', 'ट्रोली': 'dhulai', 'मिट्टी': 'dhulai', 'बालू': 'dhulai', 'ढुलाई': 'dhulai',
    'दंवरी': 'dani', 'दनवरी': 'dani', 'दंवरि': 'dani', 'थ्रेशर': 'dani', 'थरेशर': 'dani', 'थ्रेशर': 'dani',
    'कटाई': 'kataai', 'कटनी': 'kataai', 'हार्वेस्टर': 'kataai', 'हार्वेस्टर': 'kataai',
    'नलाई': 'nalai', 'सिंचाई': 'nalai', 'सिंचाई': 'nalai', 'पानी': 'nalai'
  };
  const PAY_CASH = ['जमा', 'नगद', 'कैश', 'cash', 'नकद'];
  const PAY_UPI = ['उपी', 'upi', 'ऑनलाइन', 'ओनलाइन', 'online', 'बैंक', 'transfer'];
  const PAY_PENDING = ['बकाया', 'बाकी', 'बाकी है', 'नहीं दिया', 'नहि दिया', 'नहींदिया', 'pending', 'देना है'];
  const PAID_FULL = ['दे दिया', 'दे दिए', 'भर दिया', 'भर दिए', 'चुकाया', 'चुकाया है', 'दे देना है'];

  function norm(t) {
    return String(t || '')
      .replace(/[०-९]/g, (d) => '०१२३४५६७८९'.indexOf(d))
      .replace(/[।॥,]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function numFromTokens(tok, i) {
    let total = 0, last = 0, saw = false, j = i;
    while (j < tok.length) {
      const t = tok[j];
      if (/^\d+(\.\d+)?$/.test(t)) { last = parseFloat(t); saw = true; j++; continue; }
      if (NUM[t] !== undefined) {
        const v = NUM[t];
        if (v === 100) { total += (last || 1) * 100; last = 0; }
        else if (v === 1000) { total += (last || 1) * 1000; last = 0; }
        else last = v;
        saw = true; j++; continue;
      }
      break;
    }
    return { value: total + last, next: j, saw };
  }
  /* read a contiguous run of number words tokens[start..end] */
  function numRun(tok, start, end) {
    let total = 0, last = 0, saw = false;
    for (let i = start; i <= end; i++) {
      const t = tok[i];
      if (/^\d+(\.\d+)?$/.test(t)) { last = parseFloat(t); saw = true; continue; }
      if (NUM[t] !== undefined) {
        const v = NUM[t];
        if (v === 100) { total += (last || 1) * 100; last = 0; }
        else if (v === 1000) { total += (last || 1) * 1000; last = 0; }
        else last = v;
        saw = true; continue;
      }
      break;
    }
    return { value: total + last, saw };
  }
  /* number right before index idx (handles “पाँच सौ”, “सौ”, “दस”) */
  function findNumberBefore(tok, idx) {
    let s = idx - 1;
    if (s < 0) return null;
    if (!numRun(tok, s, s).saw) return null;
    while (s - 1 >= 0) {
      const prev = tok[s - 1];
      if (NUM[prev] !== undefined || /^\d+(\.\d+)?$/.test(prev)) {
        const r = numRun(tok, s - 1, idx - 1);
        if (!r.saw) break;
        s = s - 1; continue;
      }
      break;
    }
    const r = numRun(tok, s, idx - 1);
    return r.saw ? r.value : null;
  }
  /* number right after index idx (skips filler words like “प्रति”, “रुपया”) */
  function findNumberAfter(tok, idx) {
    const FILL = ['प्रति', 'का', 'की', 'के', 'रुपया', 'रुपये', 'रूपये', 'रुपए', 'रूप', 'भाव', 'दर'];
    let j = idx + 1;
    while (j < tok.length && FILL.indexOf(tok[j]) >= 0) j++;
    if (j >= tok.length) return null;
    const r = numRun(tok, j, Math.min(tok.length - 1, j + 3));
    return r.saw ? r.value : null;
  }

  /* ---------------------------------------------------------
     parse spoken Hindi into structured work-slip fields
     --------------------------------------------------------- */
  V.parse = function (text) {
    const raw = norm(text);
    const low = raw.toLowerCase();
    const tok = raw.split(' ').filter(Boolean);
    const out = { raw, tokens: tok, farmerName: '', fieldName: '', crop: '', implId: '', unit: '', qty: null, rate: null, paid: null, mode: '', note: '' };

    // ---- command routing ----
    if (/^(खाता खोलो|खाता देखो|प्रोफाइल)/.test(low)) { out.cmd = 'open-profile'; }
    else if (/डायरी/.test(low)) { out.cmd = 'diary'; }
    else if (/हिसाब|पीएल/.test(low)) { out.cmd = 'hisab'; }
    else if (/नया काम|एंट्री/.test(low)) { out.cmd = 'new'; }

    // ---- crops ----
    for (const w of tok) {
      const c = CROP_WORDS[w] || CROP_WORDS[w.replace(/[ँं]/g, '')];
      if (c) { out.crop = c; break; }
    }
    // ---- implement ----
    for (let i = 0; i < tok.length; i++) {
      const key = tok[i] + ' ' + (tok[i + 1] || '');
      if (IMPL_WORDS[key]) { out.implId = IMPL_WORDS[key]; break; }
      if (IMPL_WORDS[tok[i]]) { out.implId = IMPL_WORDS[tok[i]]; break; }
    }
    // ---- unit + qty ----
    for (let i = 0; i < tok.length; i++) {
      const t = tok[i].replace(/[ँं]/g, '');
      if (t === 'टोला' || t === 'खेत') continue;
      const u = UNIT_WORDS[t];
      if (u) {
        const q = findNumberBefore(tok, i);
        if (q != null) { out.unit = u; out.qty = q; break; }
        out.unit = u;
      }
    }
    // ---- rate ("दर 500 रुपया" / "500 रुपया") ----
    const rateIdx = tok.findIndex((w) => w === 'दर' || w === 'रेट' || w === 'भाव' || w === 'rate');
    if (rateIdx >= 0) {
      const r1 = findNumberAfter(tok, rateIdx);
      if (r1 != null) out.rate = r1;
      else {
        // "दर नगद दो सौ" → number after the payment word is the rate
        const nxt = (tok[rateIdx + 1] || '').toLowerCase();
        if (PAY_CASH.concat(PAY_UPI).indexOf(nxt) >= 0) {
          const r2 = findNumberAfter(tok, rateIdx + 1);
          if (r2 != null) out.rate = r2;
        }
      }
    }
    if (out.rate == null) {
      const rupIdx = tok.findIndex((w) => ['रुपया', 'रुपये', 'रूपये', 'रुपए', 'रूप', 'रुपए'].indexOf(w) >= 0);
      if (rupIdx >= 0) out.rate = findNumberBefore(tok, rupIdx);
    }
    // ---- payment ----
    let payIdx = -1, payKind = '';
    PAY_PENDING.forEach((w) => { const i = tok.findIndex((t) => t === w); if (i >= 0) { payIdx = i; payKind = 'pending'; } });
    if (payIdx < 0) {
      PAY_UPI.forEach((w) => { const i = tok.findIndex((t) => t.toLowerCase() === w); if (i >= 0) { payIdx = i; payKind = 'upi'; } });
    }
    if (payIdx < 0) {
      PAY_CASH.forEach((w) => { const i = tok.findIndex((t) => t.toLowerCase() === w); if (i >= 0) { payIdx = i; payKind = 'cash'; } });
    }
    const fullIdx = tok.findIndex((w) => PAID_FULL.some((p) => w.startsWith(p)));
    if (fullIdx >= 0) { payKind = 'cash'; payIdx = fullIdx; out.paidFull = true; }
    if (payIdx >= 0) {
      out.mode = payKind;
      const pv = findNumberAfter(tok, payIdx);
      if (pv != null) out.paid = pv;
      else if (!out.paidFull) out.paidFull = true;   // "जमा दिया" without amount → पूरा जमा
    }

    // ---- farmer name + field name ----
    const NAME_STOP = ['का', 'के', 'की', 'को', 'से', 'और', 'भाई', 'जी', 'है', 'हैं', 'को'];
    let markerIdx = -1;
    for (let i = 0; i < tok.length; i++) {
      const t = tok[i].replace(/[ँं]/g, '');
      if (t === 'खेत' || t === 'टोला') { markerIdx = i; break; }
    }
    let stopIdx = tok.length;
    for (let i = 0; i < tok.length; i++) {
      if (i === markerIdx) continue;
      const w = tok[i].replace(/[ँं]/g, '');
      if (CROP_WORDS[tok[i]] || IMPL_WORDS[tok[i]] || IMPL_WORDS[tok[i] + ' ' + (tok[i + 1] || '')] ||
        (UNIT_WORDS[w] && w !== 'खेत' && w !== 'टोला') || NUM[tok[i]] !== undefined || /^\d+$/.test(tok[i])) { stopIdx = i; break; }
    }
    // known farmer match (longest wins)
    let matched = '';
    const farmers = (TW.db && TW.db.farmers) ? TW.db.farmers : [];
    farmers.forEach((f) => {
      const ft = String(f.name).trim().split(/\s+/);
      if (ft.length > matched.split(/\s+/).filter(Boolean).length && tok.length >= ft.length &&
        tok.slice(0, ft.length).join(' ').toLowerCase() === String(f.name).trim().toLowerCase()) matched = String(f.name).trim();
    });
    let name = '', fieldStart = -1;
    if (matched) {
      name = matched;
      fieldStart = matched.split(/\s+/).filter(Boolean).length;
    } else {
      const limit = markerIdx >= 0 ? markerIdx : stopIdx;
      let k = -1;
      for (let i = 0; i < limit; i++) if (NAME_STOP.indexOf(tok[i]) >= 0) k = i;
      if (k >= 1) { name = tok.slice(0, k).join(' '); fieldStart = k + 1; }
      else if (markerIdx >= 2) { name = tok.slice(0, 2).join(' '); fieldStart = 2; }
      else {
        const n = [];
        for (let i = 0; i < limit && n.length < 3; i++) {
          if (NAME_STOP.indexOf(tok[i]) >= 0) break;
          n.push(tok[i]);
        }
        name = n.join(' ');
      }
    }
    if (fieldStart >= 0) {
      const end = (markerIdx >= 0 ? markerIdx + 1 : stopIdx);
      out.fieldName = tok.slice(fieldStart, Math.max(fieldStart, end))
        .filter((w) => NAME_STOP.indexOf(w) < 0).join(' ');
    }
    out.farmerName = cleanName(name);
    if (!out.fieldName) {
      const ti = tok.findIndex((t) => t.replace(/[ँं]/g, '') === 'टोला');
      if (ti > 1) out.fieldName = tok.slice(Math.max(0, ti - 2), ti + 1).join(' ');
    }
    return out;
  };

  function cleanName(s) {
    let t = String(s || '').replace(/\s+/g, ' ').trim();
    t = t.replace(/^(किसान|आदमी|नाम)\s+/, '');
    t = t.replace(/\s+(का|के|की|का खेत)$/, '');
    t = t.replace(/^(का|के|की)\s+/, '');
    t = t.replace(/\s+(का|के|की)$/, '');
    t = t.trim();
    if (!t || t.length < 2) return '';
    if (/^\d+$/.test(t)) return '';
    return t;
  }

  V.cleanName = cleanName;

  /* ---------------------------------------------------------
     reminder message builder (WhatsApp voice/text)
     --------------------------------------------------------- */
  V.reminderText = function (farmer, pending, count, seasonLabel) {
    const n = farmer.name;
    return 'नमस्कार ' + n + ' जी 🙏\n' +
      'TRACTOR WALA (संजय यादव) की तरफ से आपका ' + (seasonLabel ? seasonLabel + ' ' : '') + 'खेत का हिसाब:\n' +
      'कुल बकाया: ' + TW.money(pending) + ' (' + count + ' काम)\n' +
      'कृपया जब सुविधा हो पैसे भेज दें।\n' +
      'फर्दा/रसीद मैं भेज रहा हूँ।\n— संजय यादव, TRACTOR WALA';
  };
})();
