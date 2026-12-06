/* =============================================================
   TRACTOR WALA — canvas chart engine (3D bars, donut, line, gauge)
   ============================================================= */
(function () {
  const TW = (window.TW = window.TW || {});
  const C = (TW.charts = {});
  const registry = new WeakMap();
  /* हाइट एक बार पकड़ो — वरना हर redraw पर canvas.height attribute दोगुना हो जाता था
     (और dpr=2 वाले फ़ोन पर चार्ट 128000px ऊँचा होकर गायब हो जाता था) */
  const heights = new WeakMap();
  const sizes = new WeakMap();

  function setup(canvas, redraw) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let h = heights.get(canvas);
    if (h == null) {
      h = parseInt(canvas.getAttribute('height') || '', 10);
      if (!h || isNaN(h) || h < 40 || h > 2000) h = 240;
      heights.set(canvas, h);
    }
    const box = canvas.parentElement;
    let w = canvas.clientWidth || (box && box.clientWidth) || 0;
    if (!w) { const r = canvas.getBoundingClientRect(); w = r.width || 320; }
    w = Math.max(240, Math.round(w));
    canvas.style.width = '100%';
    canvas.style.height = h + 'px';
    canvas.style.maxWidth = '100%';
    canvas.style.display = 'block';
    const pxW = Math.max(1, Math.round(w * dpr));
    const pxH = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }
  function observe(canvas, draw) {
    registry.set(canvas, draw);
    if (canvas.__ro) canvas.__ro.disconnect();
    const target = canvas.parentElement || canvas;
    if (window.ResizeObserver) {
      canvas.__ro = new ResizeObserver(() => {
        const w = Math.round(target.clientWidth || canvas.clientWidth || 0);
        const prev = sizes.get(canvas);
        if (prev != null && Math.abs(prev - w) < 2) return;   // चौड़ाई वही है → दोबारा मत बनाओ
        sizes.set(canvas, w);
        const d = registry.get(canvas);
        if (d) d();
      });
      canvas.__ro.observe(target);
    }
  }
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  function niceMax(v) {
    if (v <= 0) return 10;
    const mag = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / mag;
    const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return step * mag;
  }
  function shortNum(n) {
    n = Number(n) || 0;
    const a = Math.abs(n);
    if (a >= 10000000) return (n / 10000000).toFixed(1).replace(/\.0$/, '') + 'Cr';
    if (a >= 100000) return (n / 100000).toFixed(1).replace(/\.0$/, '') + 'L';
    if (a >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
    return String(Math.round(n));
  }
  C.shortNum = shortNum;

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function grad(ctx, x, y, h, c1, c2) {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, c1); g.addColorStop(1, c2);
    return g;
  }

  /* ---------------------------------------------------------
     3D BAR CHART
     --------------------------------------------------------- */
  C.bar3D = function (canvas, opt) {
    if (!canvas) return null;
    const labels = opt.labels || [], series = opt.series || [];
    const fmt = opt.format || shortNum;
    const depth = opt.depth == null ? 11 : opt.depth;
    let anim = 0, raf = null;
    function draw() {
      if (C.instant) anim = 1;          /* दोबारा रेंडर पर एनिमेशन नहीं (रैग कम) */
      const { ctx, w, h } = setup(canvas, draw);
      ctx.clearRect(0, 0, w, h);
      const padL = 52, padR = 14, padT = 22, padB = 42;
      const plotW = w - padL - padR, plotH = h - padT - padB;
      let max = 0;
      series.forEach((s) => s.values.forEach((v) => { if (v > max) max = v; }));
      max = niceMax(max || 10);
      const t = easeOut(anim);

      // grid
      ctx.save();
      ctx.font = '600 10px "Noto Sans Devanagari", sans-serif';
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      for (let i = 0; i <= 4; i++) {
        const y = padT + plotH - (plotH / 4) * i;
        ctx.strokeStyle = 'rgba(122,84,43,' + (i === 0 ? .30 : .13) + ')';
        ctx.lineWidth = i === 0 ? 1.4 : 1;
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
        ctx.fillStyle = '#8a7864';
        ctx.fillText(fmt((max / 4) * i), padL - 8, y);
      }
      ctx.restore();

      const n = labels.length || 1;
      const slot = plotW / n;
      const groupW = Math.min(slot * 0.66, 58);
      const barW = Math.max(5, (groupW - (series.length - 1) * 4) / series.length);

      labels.forEach((lb, i) => {
        const gx = padL + slot * i + slot / 2 - groupW / 2;
        series.forEach((s, si) => {
          const v = (s.values[i] || 0) * t;
          const bh = Math.max(1.5, (v / max) * plotH);
          const x = gx + si * (barW + 4);
          const y = padT + plotH - bh;
          const c1 = s.color, c2 = shade(s.color, -28);

          // side face (right) — parallelogram: front-top → back-top → back-bottom → front-bottom
          ctx.beginPath();
          ctx.moveTo(x + barW, y); ctx.lineTo(x + barW + depth, y - depth);
          ctx.lineTo(x + barW + depth, y + bh - depth); ctx.lineTo(x + barW, y + bh);
          ctx.closePath();
          ctx.fillStyle = shade(s.color, -46); ctx.fill();

          // top face
          ctx.beginPath();
          ctx.moveTo(x, y); ctx.lineTo(x + depth, y - depth);
          ctx.lineTo(x + barW + depth, y - depth); ctx.lineTo(x + barW, y);
          ctx.closePath();
          ctx.fillStyle = shade(s.color, 26); ctx.fill();

          // front face
          const g = grad(ctx, x, y, bh, c1, c2);
          roundRect(ctx, x, y, barW, bh, Math.min(5, barW / 3));
          ctx.fillStyle = g; ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1; ctx.stroke();

          // value label
          if (opt.showValues !== false && v > 0) {
            ctx.save();
            ctx.font = '700 10px "Noto Sans Devanagari", sans-serif';
            ctx.fillStyle = '#55463a'; ctx.textAlign = 'center';
            ctx.fillText(fmt(s.values[i] || 0), x + barW / 2 + depth / 2, y - 8);
            ctx.restore();
          }
        });
        // category label
        ctx.save();
        ctx.font = '600 10.5px "Noto Sans Devanagari", sans-serif';
        ctx.fillStyle = '#55463a'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        const lw = ctx.measureText(lb).width;
        let tx = padL + slot * i + slot / 2;
        ctx.fillText(lw > slot - 6 ? lb.slice(0, Math.max(2, Math.floor((slot - 6) / 6.2))) + '…' : lb, tx, padT + plotH + 9);
        ctx.restore();
      });

      // floor shadow
      ctx.save();
      ctx.fillStyle = 'rgba(122,84,43,.07)';
      ctx.beginPath();
      ctx.moveTo(padL, padT + plotH + 2); ctx.lineTo(padL + depth, padT + plotH + 2 - depth);
      ctx.lineTo(w - padR + depth, padT + plotH + 2 - depth); ctx.lineTo(w - padR, padT + plotH + 2);
      ctx.closePath(); ctx.fill();
      ctx.restore();

      if (anim < 1) { anim = Math.min(1, anim + 0.055); raf = requestAnimationFrame(draw); }
    }
    function shade(hex, amt) {
      const c = hex.replace('#', '');
      const n = parseInt(c.length === 3 ? c.split('').map((x) => x + x).join('') : c, 16);
      let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
      r = Math.max(0, Math.min(255, r + amt)); g = Math.max(0, Math.min(255, g + amt)); b = Math.max(0, Math.min(255, b + amt));
      return 'rgb(' + r + ',' + g + ',' + b + ')';
    }
    observe(canvas, draw);
    draw();
    return { redraw: () => { anim = 0; draw(); } };
  };

  /* ---------------------------------------------------------
     DONUT
     --------------------------------------------------------- */
  C.donut = function (canvas, opt) {
    if (!canvas) return null;
    const items = (opt.items || []).filter((i) => i.value > 0);
    const total = items.reduce((a, i) => a + i.value, 0);
    let anim = 0;
    function draw() {
      if (C.instant) anim = 1;          /* दोबारा रेंडर पर एनिमेशन नहीं (रैग कम) */
      const { ctx, w, h } = setup(canvas, draw);
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2, cy = h / 2;
      const R = Math.min(w, h) / 2 - 14, r = R * 0.58;
      const t = easeOut(anim);
      if (!total) {
        ctx.strokeStyle = 'rgba(122,84,43,.15)'; ctx.lineWidth = R - r;
        ctx.beginPath(); ctx.arc(cx, cy, (R + r) / 2, 0, Math.PI * 2); ctx.stroke();
        return;
      }
      let a0 = -Math.PI / 2;
      const gap = 0.028;
      items.forEach((it, i) => {
        const span = (it.value / total) * Math.PI * 2 * t;
        ctx.beginPath();
        ctx.arc(cx, cy, (R + r) / 2, a0 + gap / 2, a0 + span - gap / 2);
        ctx.strokeStyle = it.color; ctx.lineWidth = R - r; ctx.lineCap = 'butt';
        ctx.stroke();
        a0 += span;
      });
      // inner shadow ring
      ctx.beginPath(); ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(122,84,43,.13)'; ctx.lineWidth = 2; ctx.stroke();
      if (anim < 1) { anim = Math.min(1, anim + 0.06); requestAnimationFrame(draw); }
    }
    observe(canvas, draw);
    draw();
    return { redraw: () => { anim = 0; draw(); } };
  };

  /* ---------------------------------------------------------
     LINE / AREA
     --------------------------------------------------------- */
  C.line = function (canvas, opt) {
    if (!canvas) return null;
    const labels = opt.labels || [], series = opt.series || [];
    const fmt = opt.format || shortNum;
    let anim = 0;
    function draw() {
      if (C.instant) anim = 1;          /* दोबारा रेंडर पर एनिमेशन नहीं (रैग कम) */
      const { ctx, w, h } = setup(canvas, draw);
      ctx.clearRect(0, 0, w, h);
      const padL = 46, padR = 12, padT = 16, padB = 28;
      const plotW = w - padL - padR, plotH = h - padT - padB;
      let max = 0;
      series.forEach((s) => s.values.forEach((v) => { if (v > max) max = v; }));
      max = niceMax(max || 10);
      const t = easeOut(anim);
      ctx.font = '600 9.5px "Noto Sans Devanagari", sans-serif';
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      for (let i = 0; i <= 3; i++) {
        const y = padT + plotH - (plotH / 3) * i;
        ctx.strokeStyle = 'rgba(122,84,43,.12)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
        ctx.fillStyle = '#8a7864'; ctx.fillText(fmt((max / 3) * i), padL - 7, y);
      }
      const n = labels.length || 1;
      const X = (i) => padL + (plotW / Math.max(1, n - 1)) * i;
      const Y = (v) => padT + plotH - (v / max) * plotH * t;

      series.forEach((s) => {
        const pts = s.values.map((v, i) => [X(i), Y(v)]);
        if (!pts.length) return;
        // area
        const g = ctx.createLinearGradient(0, padT, 0, padT + plotH);
        g.addColorStop(0, hexA(s.color, .32)); g.addColorStop(1, hexA(s.color, 0));
        ctx.beginPath(); ctx.moveTo(pts[0][0], padT + plotH);
        smoothPath(ctx, pts); ctx.lineTo(pts[pts.length - 1][0], padT + plotH); ctx.closePath();
        ctx.fillStyle = g; ctx.fill();
        // stroke
        ctx.beginPath(); smoothPath(ctx, pts);
        ctx.strokeStyle = s.color; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.shadowColor = hexA(s.color, .35); ctx.shadowBlur = 8; ctx.stroke(); ctx.shadowBlur = 0;
        // dots
        pts.forEach((p) => {
          ctx.beginPath(); ctx.arc(p[0], p[1], 3.2, 0, Math.PI * 2);
          ctx.fillStyle = '#fffdf6'; ctx.fill();
          ctx.strokeStyle = s.color; ctx.lineWidth = 2; ctx.stroke();
        });
      });
      ctx.save();
      ctx.font = '600 9.5px "Noto Sans Devanagari", sans-serif';
      ctx.fillStyle = '#8a7864'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      labels.forEach((l, i) => { if (n > 8 && i % 2) return; ctx.fillText(l, X(i), padT + plotH + 8); });
      ctx.restore();
      if (anim < 1) { anim = Math.min(1, anim + 0.06); requestAnimationFrame(draw); }
    }
    observe(canvas, draw);
    draw();
    return { redraw: () => { anim = 0; draw(); } };
  };

  function smoothPath(ctx, pts) {
    if (pts.length < 2) { if (pts.length) ctx.lineTo(pts[0][0], pts[0][1]); return; }
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i === 0 ? 0 : i - 1], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1x = p1[0] + (p2[0] - p0[0]) / 6.5, c1y = p1[1] + (p2[1] - p0[1]) / 6.5;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6.5, c2y = p2[1] - (p3[1] - p1[1]) / 6.5;
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, p2[0], p2[1]);
    }
  }
  function hexA(hex, a) {
    const c = hex.replace('#', '');
    const n = parseInt(c.length === 3 ? c.split('').map((x) => x + x).join('') : c, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  C.hexA = hexA;

  /* ---------------------------------------------------------
     GAUGE (diesel / efficiency)
     --------------------------------------------------------- */
  C.gauge = function (canvas, opt) {
    if (!canvas) return null;
    let anim = 0;
    function draw() {
      if (C.instant) anim = 1;          /* दोबारा रेंडर पर एनिमेशन नहीं (रैग कम) */
      const { ctx, w, h } = setup(canvas, draw);
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2, cy = h * 0.60, R = Math.min(w / 2 - 16, h * 0.48);
      const t = easeOut(anim);
      const max = opt.max || 100, val = Math.min(max, opt.value || 0);
      const a0 = Math.PI * 0.82, a1 = Math.PI * 2.18;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(cx, cy, R, a0, a1);
      ctx.strokeStyle = 'rgba(122,84,43,.14)'; ctx.lineWidth = 13; ctx.stroke();
      const frac = (val / max) * t;
      ctx.beginPath(); ctx.arc(cx, cy, R, a0, a0 + (a1 - a0) * frac);
      const g = ctx.createLinearGradient(cx - R, cy, cx + R, cy);
      g.addColorStop(0, '#2e4a3b'); g.addColorStop(.55, '#d8a441'); g.addColorStop(1, '#b23a2e');
      ctx.strokeStyle = g; ctx.lineWidth = 13; ctx.stroke();
      // needle
      const na = a0 + (a1 - a0) * frac;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(na) * (R - 12), cy + Math.sin(na) * (R - 12));
      ctx.strokeStyle = '#55463a'; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fillStyle = '#55463a'; ctx.fill();
      ctx.font = '700 15px "Noto Serif Devanagari", serif'; ctx.fillStyle = '#241c14';
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.fillText(opt.label || '', cx, cy - 10);
      ctx.font = '600 10px "Noto Sans Devanagari", sans-serif'; ctx.fillStyle = '#8a7864';
      ctx.fillText(opt.sub || '', cx, cy + 4);
      if (anim < 1) { anim = Math.min(1, anim + 0.06); requestAnimationFrame(draw); }
    }
    observe(canvas, draw);
    draw();
    return { redraw: () => { anim = 0; draw(); } };
  };
})();
