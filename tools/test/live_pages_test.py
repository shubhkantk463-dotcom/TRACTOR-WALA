#!/usr/bin/env python3
"""Live check — GitHub Pages पर नया build"""
import asyncio, json, os as _os, sys
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from playwright.async_api import async_playwright

BASE = "https://shubhkantk463-dotcom.github.io/TRACTOR-WALA"
OK, FAIL = [], []
def chk(n, c, e=""):
    (OK if c else FAIL).append(n)
    print(("  ✅ " if c else "  ❌ ") + n + (("  — " + str(e)[:120]) if e else ""))

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 1200, "height": 900}, accept_downloads=True)
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        console_err = []
        pg.on("console", lambda m: console_err.append(m.text) if m.type == "error" else None)
        await pg.goto(BASE + "/index.html", wait_until="domcontentloaded")
        await pg.wait_for_timeout(3500)
        chk("1) ऐप खुला", await pg.evaluate("!!(window.TW && TW.app)"), await pg.title())
        chk("2) कोई JS एरर नहीं", not errs, errs[:2])
        # config सही project से जुड़ा है?
        cfg = await pg.evaluate("(window.TW_CONFIG||{}).supabase||{}")
        chk("3) Supabase config सही", "kmzgjgnkdzedfnlotlzz" in str(cfg.get("url","")), str(cfg.get("url",""))[:60])
        # मोड पूछो
        mode = await pg.evaluate("TW.auth && TW.auth.mode ? TW.auth.mode() : 'n/a'")
        chk("4) site mode पूछा गया", mode in ("public","private"), mode)
        # किसान लिस्ट आई?
        html = await pg.content()
        chk("5) हिसाब का UI आया", ("किसान" in html) or ("खाता" in html) or ("हिसाब" in html))
        # CSV एक्सपोर्ट (live)
        try:
            await pg.evaluate("TW.app.go('backup')")
            await pg.wait_for_timeout(900)
            async with pg.expect_download(timeout=15000) as dl:
                await pg.click("#bkCsv")
            d = await dl.value
            path = await d.path()
            size = __import__("os").path.getsize(path) if path else 0
            chk("6) लाइव CSV एक्सपोर्ट", size > 200, "%d bytes" % size)
        except Exception as e:
            chk("6) लाइव CSV एक्सपोर्ट", False, str(e)[:120])
        # पापा का पन्ना
        pg2 = await ctx.new_page()
        e2 = []
        pg2.on("pageerror", lambda e: e2.append(str(e)))
        await pg2.goto(BASE + "/entry.html", wait_until="domcontentloaded")
        await pg2.wait_for_timeout(2200)
        chk("7) पापा का पन्ना खुला", await pg2.evaluate("!!document.querySelector('body')"), await pg2.title())
        chk("8) पापा-पन्ने का एरर नहीं", not e2, e2[:2])
        await b.close()
    print("\n===== नतीजा: %d पास, %d फेल =====" % (len(OK), len(FAIL)))
    for f in FAIL: print("   ❌ " + f)
    sys.exit(1 if FAIL else 0)

if __name__ == "__main__":
    asyncio.run(main())
