#!/usr/bin/env python3
"""लाइव जाँच — नए deploy पर (सिर्फ़ पढ़ना; लिखावट रुकी हुई)"""
import asyncio, os as _os, sys, re, json
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from safe import harden_async
from playwright.async_api import async_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "https://9li07hahma5g2.space.mcode.io"
OK, FAIL = [], []


def chk(n, c, e=""):
    (OK if c else FAIL).append(n)
    print(("  ✅ " if c else "  ❌ ") + n + (("  — " + str(e)) if e else ""))


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 1440, "height": 950})
        await harden_async(ctx, strict=False)     # लिखावट रुकी, पढ़ना चलू
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
        pg.on("console", lambda m: errs.append(f"[{m.type}] {m.text}") if (m.type == "error" and "Failed to load resource" not in m.text) else None)

        await pg.goto(URL + "/index.html", wait_until="domcontentloaded")
        await pg.wait_for_timeout(2500)
        print("\n[लाइव] URL =", URL)
        chk("ऐप खुली", await pg.evaluate("()=>!!window.TW && !!TW.app"))

        for v in ["home", "diary", "new", "khata", "hisab", "diesel", "driver", "calculator", "settings", "backup"]:
            await pg.evaluate(f"()=>TW.app.go('{v}')")
            await pg.wait_for_timeout(550)
        chk("सारे व्यू खुले, कोई JS एरर नहीं", not errs, errs[:4])

        chk("माइक नहीं है", await pg.evaluate("()=>!document.getElementById('micFab') && !document.getElementById('btnMicTop')"))
        chk("बुकिंग नहीं है", await pg.evaluate("()=>!TW.app.NAV.some(g=>g.items.some(i=>i.id==='booking'))"))
        chk("बही/प्रिंट नहीं है", await pg.evaluate("()=>!TW.app.NAV.some(g=>g.items.some(i=>i.id==='sheet'))"))

        # सेहत कार्ड — लाइव Supabase
        await pg.evaluate("()=>TW.app.go('settings')")
        await pg.wait_for_timeout(700)
        await pg.click('[data-settab="log"]')
        await pg.wait_for_timeout(3500)
        card = await pg.evaluate("""()=>{
          const t=(id)=>{const e=document.getElementById(id);return e?e.innerText.trim():''};
          return {supa:t('hSupa'), last:t('hLast'), risk:t('hRisk')};
        }""")
        print("   सेहत कार्ड:", card)
        chk("Supabase ठीक है", "ठीक" in card["supa"], card["supa"])
        chk("आख़िरी गतिविधि दिखी", card["last"] and card["last"] != "—", card["last"])
        chk("पॉज़ सुरक्षित", "सुरक्षित" in card["risk"], card["risk"])

        await pg.click("#healthCheck")
        await pg.wait_for_timeout(3000)
        card2 = await pg.evaluate("()=>({supa:(document.getElementById('hSupa')||{}).innerText, risk:(document.getElementById('hRisk')||{}).innerText})")
        chk("'अभी जाँचें' भी ठीक बताता है", "ठीक" in card2["supa"], card2["supa"])

        # बैकअप व्यू में भी 7-दिन पॉज़ सुरक्षा दिखे
        await pg.evaluate("()=>TW.app.go('backup')")
        await pg.wait_for_timeout(2500)
        bk = await pg.evaluate("()=>{const e=document.getElementById('bkHealth');return e?e.innerText.trim():''}")
        chk("बैकअप व्यू में 7-दिन पॉज़ सुरक्षा", "सुरक्षित" in bk, bk)

        await pg.screenshot(path="/workspace/.test/live_round2_settings.png", full_page=False)
        await ctx.close()

        # ---- पापा का पन्ना (लाइव, सिर्फ़ पढ़ना) ----
        print("\n[लाइव] पापा का पन्ना")
        ctx2 = await b.new_context(viewport={"width": 420, "height": 900})
        await harden_async(ctx2, strict=False)
        pg2 = await ctx2.new_page()
        e2 = []
        pg2.on("pageerror", lambda e: e2.append(str(e)))
        await pg2.goto(URL + "/entry.html", wait_until="domcontentloaded")
        await pg2.wait_for_timeout(2500)
        chk("सर्च बॉक्स है", await pg2.evaluate("()=>!!document.getElementById('farmerSearch')"))
        await pg2.fill("#pinIn", "969387")
        await pg2.wait_for_timeout(3000)
        opened = await pg2.evaluate("()=>!document.getElementById('formWrap').classList.contains('hide')")
        chk("PIN 969387 से फ़ॉर्म खुला", opened)
        n = await pg2.evaluate("()=>document.querySelectorAll('#farmerList .fl-item').length")
        chk("लाइव किसान-लिस्ट आई", n >= 1, n)
        names = await pg2.evaluate("()=>Array.from(document.querySelectorAll('#farmerList .fl-item b')).map(x=>x.textContent)")
        print("   किसान:", names)
        await pg2.fill("#farmerSearch", "yadav")
        await pg2.wait_for_timeout(800)
        m2 = await pg2.evaluate("()=>Array.from(document.querySelectorAll('#farmerList .fl-item b')).map(x=>x.textContent)")
        chk("सर्च से 'yadav' मिला", len(m2) >= 1, m2)
        chk("पापा-पन्ने का JS एरर नहीं", not e2, e2[:3])
        await pg2.screenshot(path="/workspace/.test/live_round2_entry.png", full_page=False)
        await ctx2.close()
        await b.close()

    print("\n===== लाइव नतीजा: %d पास, %d फेल =====" % (len(OK), len(FAIL)))
    for f in FAIL:
        print("  ❌", f)
    return 1 if FAIL else 0


sys.exit(asyncio.run(main()))
