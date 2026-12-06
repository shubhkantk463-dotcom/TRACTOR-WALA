/* =============================================================
   TRACTOR WALA — Canvas engine
   1) Torn-paper "फर्दा / रसीद" slip (WhatsApp visual slip)
   2) Full farmer ledger page as a printable image
   ============================================================= */
(function () {
  const TW = (window.TW = window.TW || {});
  const S = (TW.slip = {});

  const SCALE = 2;                 // internal supersampling
  const INK = '#2a2119', INK2 = '#5b4b3a', INK3 = '#8b7a66';
  const RED = '#b23a2e', EARTH = '#8a5a2b', WHEAT = '#d8a441', GREEN = '#2f4739';

  function mulberry(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function font(ctx, weight, size, serif) {
    ctx.font = weight + ' ' + size + 'px ' + (serif ? '"Noto Serif Devanagari", serif' : '"Noto Sans Devanagari", sans-serif');
  }
  function fit(ctx, text, maxW, size, weight, serif) {
    font(ctx, weight || '600', size, serif);
    if (ctx.measureText(text).width <= maxW) return text;
    while (text.length > 2 && ctx.measureText(text + '…').width > maxW) text = text.slice(0, -1);
    return text + '…';
  }

  /* ---------- tiny tractor emblem drawn on canvas ---------- */
  function drawTractor(ctx, x, y, s, color) {
    ctx.save();
    ctx.translate(x, y); ctx.scale(s / 100, s / 100);
    ctx.strokeStyle = color; ctx.fillStyle = color;
    ctx.lineWidth = 3.4; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // bonnet (filled body)
    ctx.beginPath();
    ctx.moveTo(44, 34); ctx.lineTo(52, 14); ctx.lineTo(78, 14); ctx.lineTo(84, 30); ctx.closePath();
    ctx.globalAlpha = .88; ctx.fill(); ctx.globalAlpha = 1;
    // chassis
    ctx.beginPath(); ctx.moveTo(10, 34); ctx.lineTo(48, 34); ctx.stroke();
    // canopy frame
    ctx.beginPath(); ctx.moveTo(12, 34); ctx.lineTo(12, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7, 7); ctx.lineTo(42, 6); ctx.stroke();
    // exhaust stack
    ctx.beginPath(); ctx.moveTo(56, 13); ctx.lineTo(58, 2); ctx.stroke();
    // seat + steering
    ctx.beginPath(); ctx.moveTo(28, 32); ctx.lineTo(28, 22); ctx.lineTo(40, 22); ctx.lineTo(40, 32); ctx.stroke();
    ctx.beginPath(); ctx.arc(47, 20, 4, 0, Math.PI * 2); ctx.stroke();
    // wheels
    ctx.beginPath(); ctx.arc(24, 41, 13, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(80, 46, 9, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(24, 41, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(80, 46, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  S.drawTractor = drawTractor;

  /* ---------- torn edge path ---------- */
  function tornPath(ctx, W, H, rng) {
    ctx.beginPath();
    ctx.moveTo(0, 16);
    // top torn edge
    let x = 0;
    while (x < W) {
      const step = 16 + rng() * 26;
      x = Math.min(W, x + step);
      const y = 6 + rng() * 18;
      ctx.lineTo(x, y);
    }
    // right edge (slight wave) then torn bottom-right corner
    ctx.lineTo(W, H * 0.62);
    ctx.lineTo(W - 26, H * 0.66);
    ctx.lineTo(W - 8, H * 0.70);
    ctx.lineTo(W - 34, H * 0.74);
    ctx.lineTo(W, H * 0.80);
    ctx.lineTo(W, H - 12);
    // bottom torn edge (right → left)
    let bx = W;
    while (bx > 0) {
      const step = 16 + rng() * 26;
      bx = Math.max(0, bx - step);
      ctx.lineTo(bx, H - (5 + rng() * 20));
    }
    ctx.lineTo(0, 18);
    ctx.closePath();
  }

  function paperBg(ctx, W, H) {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#fffdf6'); g.addColorStop(.45, '#fbf5e7'); g.addColorStop(1, '#f3ead6');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // ruled lines
    ctx.strokeStyle = 'rgba(57,99,134,.11)'; ctx.lineWidth = 1;
    for (let y = 120; y < H - 20; y += 34) { ctx.beginPath(); ctx.moveTo(56, y); ctx.lineTo(W - 40, y); ctx.stroke(); }
    // red margin (double line) like a diary page
    ctx.strokeStyle = 'rgba(178,58,46,.55)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(96, 0); ctx.lineTo(96, H); ctx.stroke();
    ctx.strokeStyle = 'rgba(178,58,46,.30)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(106, 0); ctx.lineTo(106, H); ctx.stroke();
    // fibre speckles
    const rng = mulberry(7);
    for (let i = 0; i < 340; i++) {
      const px = rng() * W, py = rng() * H;
      ctx.fillStyle = 'rgba(139,122,102,' + (0.03 + rng() * 0.06) + ')';
      ctx.fillRect(px, py, 1.6, 1.6);
    }
    // fold crease
    const cg = ctx.createLinearGradient(0, H * 0.5 - 26, 0, H * 0.5 + 26);
    cg.addColorStop(0, 'rgba(0,0,0,0)'); cg.addColorStop(.5, 'rgba(90,70,40,.055)'); cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg; ctx.fillRect(0, H * 0.5 - 26, W, 52);
  }

  /* =============================================================
     1) TORN-PAPER SLIP
     ============================================================= */
  S.renderSlip = function (canvas, d) {
    const W = 900;
    const P = 46;
    const rows = [];
    const push = (label, value, opt) => rows.push(Object.assign({ label, value }, opt || {}));

    push('किसान का नाम', d.farmerName, { big: true });
    if (d.farmerPhone) push('मोबाइल नं.', d.farmerPhone);
    if (d.village) push('गाँव / टोला', d.village);
    push('खेती का नाम', d.fieldName || '—');
    if (d.area) push('खेती का रकबा', d.area + ' एकड़');
    push('फसल (सीजन)', d.crop + ' · ' + (d.seasonLabel || ''));
    push('काम / इम्प्लीमेंट', d.implName);
    push('माप (यूनिट)', d.unit + ' — ' + d.qty);
    push('दर', TW.money(d.rate) + ' प्रति ' + d.unit);
    push('इस बार का बिल', TW.money(d.amount), { big: true, hi: true });
    push('जमा / कटौती', TW.money(d.paid));
    push('इस काम का बकाया', TW.money(Math.max(0, d.amount - d.paid)), { big: true, hi: true });
    if (d.seasonBilled != null) push('सीजन का कुल बिल', TW.money(d.seasonBilled));
    if (d.seasonPending != null) push('सीजन का कुल बकाया', TW.money(d.seasonPending), { hi: true });
    if (d.driverName) push('ड्राइवर', d.driverName);
    if (d.note) push('नोट', d.note);

    const H = 520 + rows.length * 46;
    canvas.width = W * SCALE; canvas.height = H * SCALE;
    canvas.style.width = '100%'; canvas.style.aspectRatio = W + '/' + H;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const rng = mulberry(d.seed || 42);
    const L = 116, R = W - 46;          // content zone (right of the red margin)

    // shadow + paper
    ctx.save();
    ctx.shadowColor = 'rgba(70,48,22,.35)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 10;
    tornPath(ctx, W, H, rng);
    ctx.fillStyle = '#fbf5e7'; ctx.fill();
    ctx.restore();

    ctx.save();
    tornPath(ctx, W, H, rng);
    ctx.clip();
    paperBg(ctx, W, H);

    // ------- header -------
    let y = 54;
    drawTractor(ctx, L, y - 26, 82, GREEN);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    font(ctx, '700', 30, true); ctx.fillStyle = GREEN;
    ctx.fillText('TRACTOR WALA', L + 100, y + 2);
    font(ctx, '600', 15); ctx.fillStyle = INK2;
    ctx.fillText('ट्रैक्टर बही-खाता  ·  मालिक: संजय यादव', L + 100, y + 30);

    ctx.textAlign = 'right';
    font(ctx, '700', 13); ctx.fillStyle = INK3;
    ctx.fillText('फर्दा / रसीद', R, y - 10);
    font(ctx, '600', 12); ctx.fillStyle = INK3;
    ctx.fillText('क्रमांक: ' + (d.serial || '—'), R, y + 12);
    ctx.fillText('दिनांक: ' + (d.date || ''), R, y + 30);

    // title strip
    y += 56;
    const tg = ctx.createLinearGradient(L, 0, R, 0);
    tg.addColorStop(0, 'rgba(138,90,43,.16)'); tg.addColorStop(1, 'rgba(216,164,65,.16)');
    ctx.fillStyle = tg;
    ctx.fillRect(L, y, R - L, 46);
    ctx.fillStyle = EARTH; ctx.fillRect(L, y, 5, 46);
    ctx.textAlign = 'left';
    font(ctx, '700', 21, true); ctx.fillStyle = GREEN;
    ctx.fillText('काम का फर्दा (कागज़ की पर्ची)', L + 18, y + 31);

    y += 46 + 24;

    // ------- rows -------
    const labelX = L + 14, valueX = R;
    rows.forEach((r) => {
      ctx.strokeStyle = 'rgba(139,122,102,.45)'; ctx.lineWidth = 1.4;
      ctx.setLineDash([2, 5]);
      font(ctx, '600', r.big ? 19 : 17);
      const lw = ctx.measureText(r.label).width;
      const vtxt = String(r.value == null ? '' : r.value);
      font(ctx, r.big ? '700' : '600', r.big ? 19 : 17);
      const vw = ctx.measureText(vtxt).width;
      ctx.beginPath(); ctx.moveTo(labelX + lw + 10, y - 5); ctx.lineTo(valueX - vw - 10, y - 5); ctx.stroke();
      ctx.setLineDash([]);
      ctx.textAlign = 'left';
      font(ctx, '600', r.big ? 19 : 17); ctx.fillStyle = r.hi ? RED : INK2;
      ctx.fillText(r.label, labelX, y);
      ctx.textAlign = 'right';
      font(ctx, r.big ? '700' : '600', r.big ? 19 : 17); ctx.fillStyle = r.hi ? RED : INK;
      ctx.fillText(vtxt, valueX, y);
      y += 46;
    });

    // ------- summary box -------
    y += 8;
    ctx.strokeStyle = 'rgba(178,58,46,.45)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(R, y); ctx.stroke();
    y += 26;
    ctx.textAlign = 'left';
    font(ctx, '700', 17, true); ctx.fillStyle = GREEN;
    ctx.fillText('सीजन का पूरा हिसाब', L, y);
    y += 30;
    const cols = [
      ['कुल बिल', TW.money(d.seasonBilled || 0)],
      ['जमा हुआ', TW.money(d.seasonPaid || 0)],
      ['कुल बकाया', TW.money(d.seasonPending || 0)]
    ];
    const cw = (R - L) / 3;
    cols.forEach((c, i) => {
      const x = L + cw * i;
      ctx.fillStyle = i === 2 ? 'rgba(178,58,46,.12)' : 'rgba(255,255,255,.55)';
      ctx.fillRect(x, y, cw - 10, 66);
      ctx.strokeStyle = 'rgba(122,84,43,.25)'; ctx.lineWidth = 1; ctx.strokeRect(x, y, cw - 10, 66);
      ctx.textAlign = 'center';
      font(ctx, '600', 13); ctx.fillStyle = INK3; ctx.fillText(c[0], x + (cw - 10) / 2, y + 24);
      font(ctx, '700', 20, true); ctx.fillStyle = i === 2 ? RED : EARTH;
      ctx.fillText(c[1], x + (cw - 10) / 2, y + 52);
    });
    y += 100;

    // ------- signatures -------
    const sy = y;
    ctx.strokeStyle = 'rgba(43,33,25,.55)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(L, sy + 34); ctx.lineTo(L + 250, sy + 34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(R - 250, sy + 34); ctx.lineTo(R, sy + 34); ctx.stroke();
    ctx.textAlign = 'left'; font(ctx, '600', 14); ctx.fillStyle = INK2;
    ctx.fillText('किसान के हस्ताक्षर', L, sy + 56);
    ctx.textAlign = 'right';
    ctx.fillText('हस्ताक्षर — मालिक (संजय यादव)', R, sy + 56);

    // ------- round stamp (between the two signature blocks) -------
    ctx.save();
    ctx.translate(W / 2, sy + 22);
    ctx.rotate(-0.2);
    ctx.globalAlpha = .5;
    ctx.strokeStyle = RED; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 36, 0, Math.PI * 2); ctx.stroke();
    ctx.textAlign = 'center';
    font(ctx, '700', 14, true); ctx.fillStyle = RED;
    ctx.fillText('हस्ता', 0, -5); ctx.fillText('क्षरित', 0, 14);
    ctx.restore();

    // ------- footer -------
    ctx.textAlign = 'center'; font(ctx, '600', 12); ctx.fillStyle = INK3;
    ctx.fillText('यह फर्दा डायरी से जुड़ा हुआ सबूत है · समय ' + (d.time || ''), W / 2, H - 18);

    ctx.restore();  // end clip

    // torn edge fibres
    ctx.save();
    ctx.globalAlpha = .5;
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 60; i++) {
      const px = rng() * W, py = rng() * 18;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + (rng() - .5) * 10, py + rng() * 9); ctx.stroke();
    }
    ctx.restore();
    return canvas;
  };

  /* =============================================================
     2) FULL LEDGER PAGE (image)
     ============================================================= */
  S.renderLedgerImage = function (canvas, d) {
    const W = 1400;
    const P = 44;
    const entries = d.entries || [];
    const rowH = 42, headH = 44;
    const hasCrops = d.crops && d.crops.length;
    const hasOb = d.opening && d.opening.total > 0.5;
    const H = (hasCrops ? 702 : 572) + entries.length * rowH + (hasOb ? 60 : 0);
    canvas.width = W * SCALE; canvas.height = H * SCALE;
    canvas.style.width = '100%'; canvas.style.aspectRatio = W + '/' + H;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const rng = mulberry(3);
    ctx.save();
    ctx.shadowColor = 'rgba(70,48,22,.35)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#fbf5e7'; ctx.fillRect(P * .4, P * .4, W - P * .8, H - P * .8);
    ctx.restore();

    ctx.save();
    ctx.translate(P * .4, P * .4);
    const w = W - P * .8, h = H - P * .8;
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#fffdf6'); g.addColorStop(1, '#f2e8d5');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(57,99,134,.10)'; ctx.lineWidth = 1;
    for (let y = 90; y < h; y += 32) { ctx.beginPath(); ctx.moveTo(52, y); ctx.lineTo(w - 40, y); ctx.stroke(); }
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = 'rgba(139,122,102,' + (0.03 + rng() * 0.05) + ')';
      ctx.fillRect(rng() * w, rng() * h, 1.6, 1.6);
    }
    ctx.strokeStyle = 'rgba(178,58,46,.5)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(84, 0); ctx.lineTo(84, h); ctx.stroke();

    let y = 44;
    drawTractor(ctx, 46, y - 22, 70, GREEN);
    ctx.textAlign = 'left';
    font(ctx, '700', 30, true); ctx.fillStyle = GREEN;
    ctx.fillText('TRACTOR WALA', 132, y + 2);
    font(ctx, '600', 14); ctx.fillStyle = INK2;
    ctx.fillText('ट्रैक्टर बही-खाता  ·  मालिक: संजय यादव', 132, y + 26);

    ctx.textAlign = 'right';
    font(ctx, '700', 22, true); ctx.fillStyle = EARTH;
    ctx.fillText('किसान का पूरा हिसाब (खाता-पन्ना)', w - 44, y - 4);
    font(ctx, '600', 13); ctx.fillStyle = INK3;
    ctx.fillText('प्रिंट तारीख: ' + (d.printDate || ''), w - 44, y + 20);

    y += 54;
    // farmer info block
    ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(44, y, w - 88, 96);
    ctx.strokeStyle = 'rgba(122,84,43,.3)'; ctx.lineWidth = 1.4; ctx.strokeRect(44, y, w - 88, 96);
    ctx.textAlign = 'left';
    font(ctx, '700', 26, true); ctx.fillStyle = INK;
    ctx.fillText(d.farmerName, 62, y + 34);
    font(ctx, '600', 14); ctx.fillStyle = INK2;
    ctx.fillText('मोबाइल: ' + (d.farmerPhone || '—') + '   ·   गाँव: ' + (d.village || '—') +
      '   ·   खाता खुला: ' + (d.since || '—'), 62, y + 60);
    font(ctx, '600', 14); ctx.fillStyle = INK2;
    ctx.fillText('कुल खेती रकबा: ' + (d.area || '0') + ' एकड़  ·  कुल काम: ' + (d.count || 0) +
      ' बार  ·  कुल दिन: ' + (d.days || 0), 62, y + 84);

    // right side totals
    const tot = [
      ['कुल बिल', TW.money(d.billed || 0), EARTH],
      ['जमा हुआ', TW.money(d.paid || 0), GREEN],
      ['कुल बकाया', TW.money(d.pending || 0), RED]
    ];
    tot.forEach((t, i) => {
      const ty = y + 4 + i * 30;
      ctx.textAlign = 'right';
      font(ctx, '600', 14); ctx.fillStyle = INK3; ctx.fillText(t[0], w - 62, ty);
      font(ctx, '700', 18, true); ctx.fillStyle = t[2]; ctx.fillText(t[1], w - 175, ty);
    });
    y += 112;

    // opening balance box
    if (d.opening && d.opening.total > 0) {
      ctx.fillStyle = 'rgba(178,58,46,.12)'; ctx.fillRect(44, y, w - 88, 46);
      ctx.strokeStyle = 'rgba(178,58,46,.5)'; ctx.lineWidth = 1.6; ctx.strokeRect(44, y, w - 88, 46);
      ctx.textAlign = 'left'; font(ctx, '700', 16, true); ctx.fillStyle = RED;
      ctx.fillText('पिछला बकाया (Opening Balance): ' + TW.money(d.opening.total), 62, y + 29);
      ctx.textAlign = 'right'; font(ctx, '600', 13); ctx.fillStyle = INK2;
      ctx.fillText((d.opening.years || []).map((yy) => yy.label + ' ' + TW.money(yy.amount)).join('  |  '), w - 62, y + 29);
      y += 60;
    }

    // ------- table -------
    const cols = [
      { k: '#', w: 54, a: 'left' },
      { k: 'तारीख', w: 108, a: 'left' },
      { k: 'खेती का नाम', w: 160, a: 'left' },
      { k: 'फसल', w: 78, a: 'left' },
      { k: 'काम', w: 168, a: 'left' },
      { k: 'माप', w: 112, a: 'left' },
      { k: 'दर', w: 92, a: 'right' },
      { k: 'बिल', w: 110, a: 'right' },
      { k: 'जमा', w: 110, a: 'right' },
      { k: 'बकाया', w: 110, a: 'right' }
    ];
    const totalW = cols.reduce((a, c) => a + c.w, 0);
    const scale = (w - 88) / totalW;
    const xs = [];
    let acc = 44;
    cols.forEach((c) => { c.W = c.w * scale; xs.push(acc); acc += c.W; });

    // head
    ctx.fillStyle = 'rgba(138,90,43,.14)'; ctx.fillRect(44, y, w - 88, headH);
    ctx.strokeStyle = 'rgba(122,84,43,.4)'; ctx.lineWidth = 1.2;
    ctx.strokeRect(44, y, w - 88, headH);
    ctx.textBaseline = 'middle';
    cols.forEach((c, i) => {
      ctx.textAlign = c.a === 'right' ? 'right' : 'left';
      font(ctx, '700', 13); ctx.fillStyle = INK2;
      const tx = c.a === 'right' ? xs[i] + c.W - 12 : xs[i] + 12;
      ctx.fillText(c.k, tx, y + headH / 2);
    });
    y += headH;

    entries.forEach((e, ri) => {
      const ry = y + ri * rowH;
      if (ri % 2) { ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(44, ry, w - 88, rowH); }
      ctx.strokeStyle = 'rgba(122,84,43,.14)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(44, ry + rowH); ctx.lineTo(w - 44, ry + rowH); ctx.stroke();
      const vals = [
        '#' + e.seq, TW.fmtDateShort(e.date), e.fieldName || '—', e.crop || '—', e.implName || '—',
        e.qty + ' ' + e.unit, TW.money(e.rate), TW.money(e.amount), TW.money(e.paid),
        TW.money(Math.max(0, e.amount - e.paid))
      ];
      cols.forEach((c, i) => {
        ctx.textAlign = c.a === 'right' ? 'right' : 'left';
        font(ctx, i >= 7 ? '700' : '500', 13.5);
        ctx.fillStyle = i === 9 && TW.num(vals[9]) > 0 ? RED : (i === 8 ? GREEN : INK);
        const tx = c.a === 'right' ? xs[i] + c.W - 12 : xs[i] + 12;
        ctx.fillText(fit(ctx, String(vals[i]), c.W - 20, 13.5, i >= 7 ? '700' : '500'), tx, ry + rowH / 2);
      });
    });
    y += entries.length * rowH;

    // total row
    ctx.fillStyle = 'rgba(216,164,65,.22)'; ctx.fillRect(44, y, w - 88, rowH);
    ctx.strokeStyle = 'rgba(122,84,43,.5)'; ctx.lineWidth = 1.4; ctx.strokeRect(44, y, w - 88, rowH);
    const totVals = ['', 'कुल', '', '', '', '', '', TW.money(d.billed || 0), TW.money(d.paid || 0), TW.money(d.pending || 0)];
    cols.forEach((c, i) => {
      ctx.textAlign = c.a === 'right' ? 'right' : 'left';
      font(ctx, '700', 14, true); ctx.fillStyle = i === 9 ? RED : GREEN;
      const tx = c.a === 'right' ? xs[i] + c.W - 12 : xs[i] + 12;
      if (i === 7) { ctx.textAlign = 'left'; ctx.fillStyle = GREEN; ctx.fillText('कुल →', xs[1] + 12, y + rowH / 2); return; }
      ctx.fillText(totVals[i], tx, y + rowH / 2);
    });
    y += rowH + 26;

    // crop segregation
    if (d.crops && d.crops.length) {
      ctx.textAlign = 'left'; font(ctx, '700', 16, true); ctx.fillStyle = GREEN;
      ctx.fillText('फसल-वार अलग हिसाब (किसी भी फसल का पैसा दूसरे में मिलाया नहीं गया)', 44, y);
      y += 26;
      const cw = (w - 88) / Math.max(1, d.crops.length);
      d.crops.forEach((c, i) => {
        const x = 44 + cw * i;
        ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(x, y, cw - 10, 84);
        ctx.strokeStyle = 'rgba(122,84,43,.28)'; ctx.lineWidth = 1.2; ctx.strokeRect(x, y, cw - 10, 84);
        ctx.textAlign = 'center';
        font(ctx, '700', 15, true); ctx.fillStyle = EARTH; ctx.fillText(c.crop, x + (cw - 10) / 2, y + 24);
        font(ctx, '600', 12.5); ctx.fillStyle = INK2;
        ctx.fillText('बिल ' + TW.money(c.billed), x + (cw - 10) / 2, y + 46);
        ctx.fillStyle = GREEN; ctx.fillText('जमा ' + TW.money(c.paid), x + (cw - 10) / 2, y + 64);
        ctx.fillStyle = c.pending > 0 ? RED : INK3;
        ctx.fillText('बकाया ' + TW.money(c.pending), x + (cw - 10) / 2, y + 78);
      });
      y += 104;
    }

    // signatures
    const sy = H - 152;
    ctx.strokeStyle = 'rgba(43,33,25,.55)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(44, sy + 52); ctx.lineTo(340, sy + 52); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w - 340, sy + 52); ctx.lineTo(w - 44, sy + 52); ctx.stroke();
    ctx.textAlign = 'left'; font(ctx, '600', 14); ctx.fillStyle = INK2;
    ctx.fillText('किसान के हस्ताक्षर', 44, sy + 74);
    ctx.textAlign = 'right';
    ctx.fillText('हस्ताक्षर — मालिक (संजय यादव), TRACTOR WALA', w - 44, sy + 74);

    ctx.save();
    ctx.translate(w - 205, sy + 4); ctx.rotate(-0.2); ctx.globalAlpha = .5;
    ctx.strokeStyle = RED; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 33, 0, Math.PI * 2); ctx.stroke();
    ctx.textAlign = 'center'; font(ctx, '700', 13, true); ctx.fillStyle = RED;
    ctx.fillText('हस्ता', 0, -4); ctx.fillText('क्षरित', 0, 13);
    ctx.restore();

    ctx.textAlign = 'center'; font(ctx, '600', 12); ctx.fillStyle = INK3;
    ctx.fillText('TRACTOR WALA · डिजिटल ट्रैक्टर डायरी · डेटा डायरी के क्रम से लॉक है', w / 2, H - 30);

    ctx.restore();
    return canvas;
  };

  /* ---------- download helper ---------- */
  S.download = function (canvas, filename) {
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = filename;
    a.click();
  };
})();
