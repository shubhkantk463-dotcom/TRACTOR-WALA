#!/usr/bin/env python3
"""
TRACTOR WALA — "हिसाब क्लियर" + किसान कार्ड क्लिक का टेस्ट

1) किसान खाता सूची में कार्ड पर क्लिक → सही किसान का खाता खुले
   (पहले data-open-farmer टूटा था → खाली खाता खुलता था)
2) हिसाब पूरा → "हिसाब क्लियर करो" → खाता + खेत क्लियर (चालू सूची से गया)
3) "हिसाब क्लियर" सूची से "वापस लाओ" → खाता + खेत वापस
"""
import asyncio, os as _os, sys
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from playwright.async_api import async_playwright

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8899").rstrip("/")
OK, FAIL = [], []

SEED = """
(() => {
  const T = window.TW, d = T.db, today = T.today();
  d.farmers.push({ id: 'ca_f1', name: 'क्लियर टेस्ट किसान', mobile: '9000000011', village: 'जीनपुर', createdAt: Date.now() });
  d.farmers.push({ id: 'ca_f2', name: 'दूसरा किसान', mobile: '9000000012', village: 'सोहपुर', createdAt: Date.now() });
  d.fields.push({ id: 'ca_fl1', farmerId: 'ca_f1', name: 'मुख्य खेत', area: 2, unit: 'एकड़', createdAt: Date.now() });
  d.entries.push({ id: 'ca_e1', seq: 1, date: today, time: '09:00', farmerId: 'ca_f1',
    crop: 'गेहूँ', implName: 'बुवाई', qty: 2, unit: 'एकड़', rate: 1200, amount: 2400, paid: 2400,
    mode: 'cash', fieldName: 'मुख्य खेत', seasonId: '', locked: true, createdAt: Date.now() });
  try { T.save(true, true); } catch (e) {}
})()
"""


def chk(name, cond, extra=""):
    (OK if cond else FAIL).append(name)
    print(("  ✅ " if cond else "  ❌ ") + name + (("  — " + str(extra)[:150]) if extra else ""))


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 430, "height": 900})
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(BASE + "/index.html", wait_until="domcontentloaded")
        await pg.wait_for_timeout(2500)
        await pg.evaluate(SEED)

        # 1) कार्ड पर क्लिक → सही किसान
        await pg.evaluate("TW.app.go('khata')")
        await pg.wait_for_timeout(800)
        card = await pg.query_selector(".farmer-card[data-open-farmer='ca_f1']")
        chk("1a) टेस्ट किसान का कार्ड मिला", card is not None)
        attr = await pg.evaluate("(()=>{const c=document.querySelector(\".farmer-card[data-open-farmer='ca_f1']\");return c?c.getAttribute('data-open-farmer'):''})()")
        chk("1b) data-open-farmer सही है", attr == "ca_f1", attr)
        if card:
            await card.click()
            await pg.wait_for_timeout(900)
            chk("1c) खाता खुला", await pg.evaluate("TW.app.view") == "profile", await pg.evaluate("TW.app.view"))
            who = await pg.evaluate("(window.TW.views.profile.current)")
            chk("1d) सही किसान का खाता", who == "ca_f1", who)
            name = await pg.evaluate("document.querySelector('.ph-name') ? document.querySelector('.ph-name').innerText : ''")
            chk("1e) नाम सही दिखा", "क्लियर टेस्ट किसान" in name, name[:40])

        # 2) क्लियर करो
        await pg.evaluate("TW.app.go('khata')")
        await pg.wait_for_timeout(700)
        before = await pg.evaluate("TW.db.farmers.filter(f=>f.id=='ca_f1').length")
        await pg.evaluate("TW.app.actions['farmer-clear']({dataset:{id:'ca_f1'}})")
        await pg.wait_for_timeout(400)
        chk("2a) क्लियर की पुष्टि आई", await pg.evaluate("!!document.querySelector('[data-yes]')"))
        await pg.click("[data-yes]")
        await pg.wait_for_timeout(900)
        arch = await pg.evaluate("TW.db.farmers.filter(f=>f.id=='ca_f1' && f.archived).length")
        cle = await pg.evaluate("TW.db.farmers.filter(f=>f.id=='ca_f1' && f.cleared).length")
        fld = await pg.evaluate("TW.db.fields.filter(f=>f.farmerId=='ca_f1' && f.archived).length")
        chk("2b) खाता आर्काइव हुआ", arch == 1, arch)
        chk("2c) क्लियर निशाना लगा", cle == 1, cle)
        chk("2d) खेत भी क्लियर हुआ", fld == 1, fld)
        gone = await pg.evaluate("Array.from(document.querySelectorAll('.farmer-card')).map(x=>x.getAttribute('data-open-farmer')).indexOf('ca_f1') < 0")
        chk("2e) चालू सूची से हट गया", gone)
        chk("2f) 'हिसाब क्लियर' सूची में दिखा", await pg.evaluate("document.body.innerText.includes('हिसाब क्लियर')"))
        chk("2g) खेत गिनती घटी (0)", await pg.evaluate("TW.fieldsOf('ca_f1').length") == 0)

        # 3) वापस लाओ
        await pg.evaluate("TW.app.actions['farmer-restore']({dataset:{id:'ca_f1'}})")
        await pg.wait_for_timeout(700)
        back = await pg.evaluate("TW.db.farmers.filter(f=>f.id=='ca_f1' && !f.archived).length")
        flb = await pg.evaluate("TW.fieldsOf('ca_f1').length")
        chk("3a) खाता वापस आया", back == 1, back)
        chk("3b) खेत वापस आया", flb == 1, flb)
        chk("3c) कोई JS एरर नहीं", not errs, errs[:2])
        await b.close()
    print("\n===== नतीजा: %d पास, %d फेल =====" % (len(OK), len(FAIL)))
    for f in FAIL:
        print("   ❌ " + f)
    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    asyncio.run(main())
