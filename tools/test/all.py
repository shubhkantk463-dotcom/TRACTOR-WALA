import asyncio
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from safe import harden, harden_async
from playwright.async_api import async_playwright

VIEWS = ["home","diary","new","khata","hisab","diesel","driver","calculator","settings","backup"]
async def _unlock(pg, pw="SHUBHKANT@123"):
    # अब कोई पासवर्ड नहीं — ऐप सीधे खुलता है
    await pg.wait_for_timeout(600)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width":1440,"height":950})
        await harden_async(ctx, strict=True)
        # ⚠️ ज़रूरी: टेस्ट का डेटा लाइव सर्वर पर जाना नहीं चाहिए — बैकएंड बंद करो
        await ctx.add_init_script("""try{localStorage.setItem('tw_sync_cfg_v2', JSON.stringify(
            {supabase:{on:false}, firebase:{on:false}, auto:false, pollSec:9999, includeDemo:false}));}catch(e){}""")
        pg = await ctx.new_page()
        errs=[]
        pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)))
        pg.on("console", lambda m: errs.append(f"[{m.type}] {m.text}") if (m.type=="error" and "Failed to load resource" not in m.text) else None)
        await pg.goto("http://127.0.0.1:8899/index.html", wait_until="domcontentloaded")
        await _unlock(pg)
        await pg.wait_for_timeout(900)

        for v in VIEWS:
            await pg.evaluate(f"()=>TW.app.go('{v}')")
            await pg.wait_for_timeout(700)
            print(f"view {v}: ok")

        # profile actions (नए इंस्टॉल पर डेटा खाली होता है — इसलिए एक किसान बनाते हैं)
        await pg.evaluate("()=>{ if(!TW.db.farmers.length){ TW.ensureFarmer('टेस्ट किसान','9000000000','गाँव'); } }")
        await pg.wait_for_timeout(400)
        await pg.evaluate("()=>TW.app.openFarmer(TW.db.farmers[0].id)"); await pg.wait_for_timeout(900)
        # payment modal
        await pg.click('[data-act="profile-pay"]'); await pg.wait_for_timeout(600)
        print("pay modal:", await pg.evaluate("()=>!!document.querySelector('#payA')"))
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400)
        # slip modal
        await pg.click('[data-act="profile-slip"]'); await pg.wait_for_timeout(1200)
        print("slip canvas:", await pg.evaluate("()=>{const c=document.querySelector('#slipCanvas');return c?c.width+'x'+c.height:'none'}"))
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400)
        # ledger image modal
        await pg.click('[data-act="profile-image"]'); await pg.wait_for_timeout(1800)
        print("ledger canvas:", await pg.evaluate("()=>{const c=document.querySelector('#ledgerCanvas');return c?c.width+'x'+c.height:'none'}"))
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400)
        # settle
        await pg.click('[data-act="profile-settle"]'); await pg.wait_for_timeout(600)
        print("settle confirm:", await pg.evaluate("()=>!!document.querySelector('[data-yes]')"))
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400)
        # close account modal
        await pg.click('[data-act="profile-close"]'); await pg.wait_for_timeout(600)
        print("close modal:", await pg.evaluate("()=>!!document.querySelector('#closeTxt')"))
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400)
        # mini calc
        await pg.click('#miniCalcBtn'); await pg.wait_for_timeout(500)
        print("mini calc:", await pg.evaluate("()=>!!document.getElementById('miniCalcPanel')"))

        # modals from other views
        await pg.evaluate("()=>TW.app.go('settings')"); await pg.wait_for_timeout(700)
        await pg.click('[data-settab="app"]'); await pg.wait_for_timeout(700)
        await pg.evaluate("()=>TW.app.go('backup')"); await pg.wait_for_timeout(800)
        await pg.click('#bkMake'); await pg.wait_for_timeout(2500)
        await pg.evaluate("()=>TW.app.go('home')"); await pg.wait_for_timeout(500)
        print("export ok")
        await pg.evaluate("()=>TW.app.go('diesel')"); await pg.wait_for_timeout(700)
        await pg.click('[data-act="add-diesel"]'); await pg.wait_for_timeout(500)
        await pg.fill('#dlL','30'); await pg.fill('#dlR','95')
        await pg.click('#dlSave'); await pg.wait_for_timeout(800)
        print("diesel added:", await pg.evaluate("()=>TW.db.diesel.length"))
        # बुकिंग हटा दिया गया (2 Dec 2026) — अब उसका कोई बटन नहीं होना चाहिए
        print("booking removed:", await pg.evaluate("()=>!document.querySelector('[data-act=\"add-booking\"]') && !TW.app.NAV.some(n=>n.id==='booking')"))
        # reminder
        # बकाया किसान (याद दिलाएँ बटन के लिए)
        await pg.evaluate("""()=>{ const r=TW.ensureFarmer('बकाया किसान','9430011223','जीनपुर');
          const ss=TW.seasonForDate(TW.today(),'धान');
          TW.addEntry({date:TW.today(),time:'09:30',farmerId:r.farmer.id,fieldName:'खेत',crop:'धान',
            seasonId:ss?ss.id:null,implName:'जुताई',unit:'एकड़',qty:2,rate:1200,amount:2400,paid:0,mode:'pending',note:''}); }""")
        await pg.wait_for_timeout(600)
        await pg.evaluate("()=>TW.app.go('hisab')"); await pg.wait_for_timeout(900)
        # सीज़न बदल सकता है (21 नवम्बर = गेहूँ सीज़न शुरू) — "सभी सीजन" पर टिक करें
        allpill = await pg.evaluate("()=>{const b=Array.from(document.querySelectorAll('[data-gseason]')).find(x=>x.dataset.gseason==='all'); if(b){b.click();return true;} return false;}")
        if allpill: await pg.wait_for_timeout(900)
        await pg.click('[data-remind]'); await pg.wait_for_timeout(600)
        print("reminder modal:", await pg.evaluate("()=>!!document.querySelector('#remWa')"))
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(500)
        print("modal closed by ESC:", await pg.evaluate("()=>document.querySelectorAll('.modal-back').length===0"))
        # rate edit
        await pg.evaluate("()=>TW.app.go('calculator')"); await pg.wait_for_timeout(800)
        await pg.click('[data-rate-edit]'); await pg.wait_for_timeout(500)
        print("rate modal:", await pg.evaluate("()=>!!document.querySelector('#rateIn')"))
        print("ERRORS:", errs[:12] or "none")
        await b.close()
asyncio.run(main())
