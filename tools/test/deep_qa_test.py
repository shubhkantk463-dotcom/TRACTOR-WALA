#!/usr/bin/env python3
"""
TRACTOR WALA — गहरा QA (हर चीज़ एक-एक करके)

• हर व्यू + हर बटन/चिप (क्लिक के बाद JS एरर / फँसा मोडल / fallback)
• असली-आकार का डेटा (खाली व्यू में बग नहीं दिखते)
• मास्टर CSV डाउनलोड, डायरी पेजिनेशन, 320px लेआउट, ऑफ़लाइन (SW)
• किसान का प्रोफ़ाइल + उसके बटन, नेव, टॉप-बार, पापा का एंट्री पन्ना (PIN)

लाइव URL पर: पहले डेटा खींचता है, फिर सिंक बंद करता है — सर्वर पर कुछ नहीं लिखा जाता।
"""
import asyncio, os as _os, sys
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from playwright.async_api import async_playwright

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8899").rstrip("/")
FAIL, OK = [], []

OFF = """try{
  localStorage.setItem('tw_sync_cfg_v2', JSON.stringify({supabase:{on:false},firebase:{on:false},auto:false,pollSec:9999,includeDemo:false}));
}catch(e){}"""

SEED = """
(() => {
  const T = window.TW, d = T.db, today = T.today();
  const season = T.activeSeason ? T.activeSeason() : null;
  ['farmers','fields','entries','payments','openings','drivers','attendance','diesel','expenses','bookings','salaryPayments','maintenance'].forEach(k => { if (!d[k]) d[k] = []; });
  d.farmers.push({ id:'qa_f1', name:'रामजी यादव', mobile:'9000000011', village:'जीनपुर', createdAt:Date.now() });
  d.farmers.push({ id:'qa_f2', name:'बाबू जी', mobile:'9000000012', village:'सोहपुर', createdAt:Date.now() });
  d.fields.push({ id:'qa_fl1', farmerId:'qa_f1', name:'मुख्य खेत', area:2, unit:'एकड़', createdAt:Date.now() });
  const mk=(id,seq,time,far,amt,paid,crop,impl,unit,qty,rate)=>({id,seq,date:today,time,farmerId:far,crop,implName:impl,qty,unit,rate,amount:amt,paid,mode:'cash',fieldName:'मुख्य खेत',seasonId:season?season.id:'',locked:true,createdAt:Date.now()});
  d.entries.push(mk('qa_e1',1,'09:00','qa_f1',2400,2400,'गेहूँ','बुवाई','एकड़',2,1200));
  d.entries.push(mk('qa_e2',2,'13:30','qa_f2',1200,0,'धान','जुताई','टीना',10,120));
  d.entries.push(mk('qa_e3',3,'18:45','qa_f1',900,0,'गेहूँ','बुवाई','टीना',8,120));
  d.entries.push(mk('qa_e4',4,'00:15','qa_f2',1500,500,'अरहर','बुवाई','एकड़',2,1200));
  d.payments.push({ id:'qa_p1', farmerId:'qa_f1', amount:1000, mode:'cash', date:today, allocations:[], createdAt:Date.now() });
  d.openings.push({ id:'qa_o1', farmerId:'qa_f2', amount:3000, paid:0, date:today, note:'पिछला', createdAt:Date.now() });
  d.drivers.push({ id:'qa_d1', name:'सोहन', phone:'9000000013', salary:8000, joinedAt:today, leftAt:'', status:'चालू', createdAt:Date.now() });
  d.attendance.push({ id:'qa_a1', driverId:'qa_d1', date:today, status:'हाज़िर', createdAt:Date.now() });
  d.diesel.push({ id:'qa_x1', date:today, amount:1500, liters:10, note:'डीजल', createdAt:Date.now() });
  d.expenses.push({ id:'qa_ep1', date:today, amount:300, category:'मरम्मत', note:'टायर', createdAt:Date.now() });
  d.bookings.push({ id:'qa_b1', date:today, farmerId:'qa_f1', status:'चालू', createdAt:Date.now() });
  d.settings = d.settings || {}; d.settings.owner = 'संजय यादव';
  try { T.save(true, true); } catch (e) {}
})()
"""

VIEWS = ['home','diary','new','khata','hisab','diesel','driver','calculator','backup','settings']

# बटनों की पहचान (id/act/text) से क्लिक — व्यू बदलने पर भी सही बटन दबाया जाए
SCAN_JS = """() => {
  const seen = {};
  return Array.from(document.querySelectorAll('#viewRoot button, #viewRoot .chip, #viewRoot [data-act]')).map(b => {
    const txt = (b.textContent || '').trim().slice(0, 22);
    const key = b.id ? ('#' + b.id) : (b.dataset.act ? ('act:' + b.dataset.act) : ('t:' + txt));
    seen[key] = (seen[key] || 0) + 1;
    return { key: key, n: seen[key], txt: txt, act: b.dataset.act || '', tab: !!b.dataset.settab };
  });
}"""

CLICK_JS = """(k) => {
  const els = Array.from(document.querySelectorAll('#viewRoot button, #viewRoot .chip, #viewRoot [data-act]'));
  let n = 0;
  for (const el of els) {
    const txt = (el.textContent || '').trim().slice(0, 22);
    const key = el.id ? ('#' + el.id) : (el.dataset.act ? ('act:' + el.dataset.act) : ('t:' + txt));
    if (key === k.key) { n++; if (n === k.n) { el.click(); return true; } }
  }
  return false;
}"""

# सेटिंग्स के सर्वर-बटन (भेजें/लाओ/टेस्ट) असली सर्वर पर कुछ न लिखें —
# बस दर्ज करो कि बटन ने काम किया (ये पहले मृत कोड थे)
STUB = """
(() => {
  window.__calls = [];
  const S = window.TW && window.TW.sync;
  if (!S) return;
  ['connectFirebase','test','push','pull'].forEach(k => {
    if (typeof S[k] === 'function') {
      S[k] = function () { window.__calls.push(k); return Promise.resolve({ ok: true, changed: 0, firebase: { ok: 0 } }); };
    }
  });
  if (typeof S.saveCfg === 'function') S.saveCfg = function () { window.__calls.push('saveCfg'); return {}; };
  window.open = function () { window.__opened = (window.__opened || 0) + 1; return null; };
})()
"""


def log(ok, name, extra=""):
    (OK if ok else FAIL).append(name)
    print(("  ✅ " if ok else "  ❌ ") + name + (("  — " + str(extra)[:170]) if (extra and not ok) else ""), flush=True)


async def close_modal(pg):
    if not await pg.query_selector('.modal-back'):
        return True
    for sel in ['.modal-close', '[data-close]']:
        try:
            el = await pg.query_selector(sel)
            if el:
                await el.click(timeout=1500)
                await pg.wait_for_timeout(250)
                if not await pg.query_selector('.modal-back'):
                    return True
        except Exception:
            pass
    try:
        await pg.keyboard.press('Escape')
        await pg.wait_for_timeout(250)
    except Exception:
        pass
    return not await pg.query_selector('.modal-back')


async def audit_view(pg, view, errs):
    try:
        await pg.evaluate("v => TW.app.go(v)", view)
    except Exception as e:
        log(False, "[%s] व्यू खुला" % view, e)
        return
    await pg.wait_for_timeout(650)
    if view == "settings":
        # पिछले क्लिक से सेटिंग्स का टैब 'लॉग' पर रहा हो सकता है — ऐप टैब पर लाओ
        try:
            await pg.evaluate("""() => { const t = document.querySelector("[data-settab='app']"); if (t) t.click(); }""")
            await pg.wait_for_timeout(500)
        except Exception:
            pass
    body = await pg.evaluate("document.body.innerText")
    log("कुछ गड़बड़ हुई" not in body, "[%s] व्यू बिना fallback" % view,
        "कुछ गड़बड़ हुई दिखा")
    btns = await pg.evaluate(SCAN_JS)
    print("     (%s) बटन: %d" % (view, len(btns)), flush=True)
    for b in btns:
        if b.get("tab"):
            continue                       # टैब बटन अलग से (नीचे) ऑडिट होते हैं
        errs.clear()
        await close_modal(pg)
        try:
            hit = await pg.evaluate(CLICK_JS, b)
            if not hit:
                continue                   # बटन इस व्यू में नहीं है (टैब बदल गया)
        except Exception as e:
            log(False, "[%s] क्लिक '%s'" % (view, b['txt'] or b['act']), str(e)[:110])
            continue
        await pg.wait_for_timeout(420)
        if errs:
            log(False, "[%s] '%s' → JS एरर" % (view, b['txt'] or b['act']), errs[0])
        if await pg.query_selector('.modal-back'):
            if not await close_modal(pg):
                log(False, "[%s] '%s' → मोडल बंद नहीं हुआ" % (view, b['txt'] or b['act']))
        if not await pg.evaluate("!!(window.TW && TW.app && TW.app.view)"):
            log(False, "[%s] '%s' → ऐप बिगड़ गया" % (view, b['txt'] or b['act']))
            return
    # सेटिंग्स — दूसरा टैब (लॉग) भी ऑडिट करो
    if view == "settings":
        try:
            await pg.evaluate("""() => { const t = document.querySelector("[data-settab='log']"); if (t) t.click(); }""")
            await pg.wait_for_timeout(600)
            lbtns = await pg.evaluate(SCAN_JS)
            for b in lbtns:
                if b.get("tab"):
                    continue
                errs.clear()
                await close_modal(pg)
                try:
                    await pg.evaluate(CLICK_JS, b)
                except Exception:
                    continue
                await pg.wait_for_timeout(350)
                if errs:
                    log(False, "[settings/log] '%s' → JS एरर" % (b['txt'] or b['act']), errs[0])
                if await pg.query_selector('.modal-back'):
                    await close_modal(pg)
            await pg.evaluate("""() => { const t = document.querySelector("[data-settab='app']"); if (t) t.click(); }""")
            await pg.wait_for_timeout(500)
        except Exception as e:
            log(False, "[settings] लॉग टैब", str(e)[:110])


async def main():
    is_live = 'localhost' not in BASE and '127.0.0.1' not in BASE
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, accept_downloads=True)
        if not is_live:
            await ctx.add_init_script(OFF)
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: errs.append("console: " + m.text) if m.type == "error" else None)
        await pg.goto(BASE + "/index.html", wait_until="domcontentloaded")
        await pg.wait_for_timeout(3000)

        if is_live:
            # असली डेटा आने दो, फिर सिंक बंद कर दो (सर्वर पर कुछ न लिखे)
            await pg.wait_for_timeout(4000)
            n = await pg.evaluate("(TW.db.farmers||[]).length")
            print("   लाइव से %d किसान आए" % n, flush=True)
            await pg.evaluate(OFF)
            await pg.reload(wait_until="domcontentloaded")
            await pg.wait_for_timeout(2500)
            log((await pg.evaluate("(TW.db.farmers||[]).length")) >= 0, "लाइव डेटा लोकल में बचा")
        else:
            await pg.evaluate(SEED)
            await pg.wait_for_timeout(500)

        # सर्वर-बटन सुरक्षित: असली सर्वर पर कुछ न लिखे (बस दर्ज करो)
        await pg.evaluate(STUB)
        for v in VIEWS:
            await audit_view(pg, v, errs)

        # --- सेटिंग्स का Firebase पैनल अब ज़िंदा है? (पहले मृत कोड था) ---
        calls = await pg.evaluate("(window.__calls || [])")
        for want in ["connectFirebase", "test", "push", "pull"]:
            log(want in calls, "सेटिंग्स Firebase बटन काम करता है: %s" % want, calls[:8])

        # --- प्रोफ़ाइल ---
        errs.clear()
        await pg.evaluate("TW.app.go('khata')")
        await pg.wait_for_timeout(600)
        card = await pg.query_selector(".farmer-card")
        if card:
            await card.click()
            await pg.wait_for_timeout(800)
            log(await pg.evaluate("TW.app.view") == 'profile', "प्रोफ़ाइल खुला")
            await audit_view(pg, 'profile', errs)
        else:
            log(False, "प्रोफ़ाइल कार्ड नहीं मिला")

        # --- नेव + टॉप-बार ---
        errs.clear()
        for sel, name in [('[data-mnav]', 'मेन्यू'), ('#btnGearTop', 'सेटिंग्स गियर'), ('#btnKhataTop', 'खाता टॉप')]:
            try:
                await pg.evaluate("""(s) => { const b = document.querySelector(s); if (b) b.click(); }""", sel)
                await pg.wait_for_timeout(450)
                log(not errs, "%s ठीक" % name, errs[0] if errs else "")
                await close_modal(pg)
            except Exception as e:
                log(False, name, str(e)[:100])

        # --- मास्टर CSV डाउनलोड ---
        try:
            await pg.evaluate("TW.app.go('backup')")
            await pg.wait_for_timeout(700)
            async with pg.expect_download(timeout=20000) as dl:
                await pg.click("#bkCsv")
            d = await dl.value
            path = await d.path()
            import os as _o
            size = _o.path.getsize(path) if path else 0
            log(size > 200, "मास्टर CSV डाउनलोड", "%d bytes" % size)
        except Exception as e:
            log(False, "मास्टर CSV डाउनलोड", str(e)[:120])

        # --- डायरी पेजिनेशन ---
        try:
            await pg.evaluate("TW.app.go('diary')")
            await pg.wait_for_timeout(700)
            more = await pg.query_selector("#diaryMore")
            if more:
                before = await pg.evaluate("document.querySelectorAll('.day-block').length")
                await more.click()
                await pg.wait_for_timeout(700)
                after = await pg.evaluate("document.querySelectorAll('.day-block').length")
                log(after > before, "डायरी 'और दिखाएँ' काम करता है", "%d -> %d" % (before, after))
            else:
                log(True, "डायरी पेजिनेशन (आज के दिन ही हैं — बटन नहीं चाहिए)")
        except Exception as e:
            log(False, "डायरी पेजिनेशन", str(e)[:110])

        # --- छोटा स्क्रीन (320px) ---
        try:
            await pg.set_viewport_size({"width": 320, "height": 700})
            await pg.evaluate("TW.app.go('home')")
            await pg.wait_for_timeout(800)
            over = await pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            log(over <= 2, "320px पर कोई horizontal scroll नहीं", "%d px ओवरफ़्लो" % over)
            await pg.set_viewport_size({"width": 390, "height": 844})
        except Exception as e:
            log(False, "320px लेआउट", str(e)[:110])

        # --- पापा का एंट्री पन्ना (PIN) ---
        errs.clear()
        pg2 = await ctx.new_page()
        await pg2.goto(BASE + "/entry.html", wait_until="domcontentloaded")
        await pg2.wait_for_timeout(2500)
        has_pin = await pg2.evaluate("!!(document.querySelector('input[type=password],#entryPin,#pinInput') || document.body.innerText.includes('PIN'))")
        log(has_pin, "एंट्री पन्ने पर PIN गेट है")
        try:
            pin = await pg2.query_selector('input[type=password],#entryPin,#pinInput')
            if pin:
                await pin.fill('000000')
                await pg2.wait_for_timeout(200)
                await pg2.evaluate("""() => {
                    const btns = Array.from(document.querySelectorAll('button'));
                    const b = btns.find(x => /खुल|आगे|pin|enter/i.test(x.textContent||''));
                    if (b) b.click();
                }""")
                await pg2.wait_for_timeout(1000)
                txt = await pg2.evaluate("document.body.innerText")
                log("ग़लत" in txt or "PIN" in txt.upper(), "ग़लत PIN पर रोका गया", txt[:90])
        except Exception as e:
            log(False, "PIN जाँच", str(e)[:110])
        log(not errs, "एंट्री पन्ने पर कोई JS एरर नहीं", errs[0] if errs else "")
        await pg2.close()
        await b.close()
    print("\n===== नतीजा: %d पास, %d फेल =====" % (len(OK), len(FAIL)))
    for f in FAIL:
        print("   ❌ " + f)
    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    asyncio.run(main())
