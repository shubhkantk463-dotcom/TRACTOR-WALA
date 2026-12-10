#!/usr/bin/env python3
"""
TRACTOR WALA — Firebase Google लॉगिन टेस्ट
=====================================
• सेटिंग्स में Firebase कार्ड ज़िंदा है (मृत पैनल नहीं)
• बैकअप पेज + बैकअप मोडल में Google बटन
• SDK (gstatic) असली में लोड होता है, सही authDomain के साथ
• पॉप-अप ब्लॉक होने पर हिंदी में साफ़ एरर (कोई JS एरर नहीं)
• Google से जुड़ने पर UI "✓ Google" दिखाती है, हटाने पर जुड़ाव हटता है

चलाना:  python3 google_login_test.py [BASE_URL]
"""
import asyncio, os as _os, sys
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from playwright.async_api import async_playwright

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8899").rstrip("/")
FAIL, OK = [], []


def log(cond, name, extra=""):
    (OK if cond else FAIL).append(name)
    print(("  ✅ " if cond else "  ❌ ") + name + ((" — " + str(extra)) if (extra and not cond) else ""), flush=True)


OFF = """try{
  localStorage.setItem('tw_sync_cfg_v2', JSON.stringify({supabase:{on:false},firebase:{on:false},auto:false,pollSec:9999,includeDemo:false}));
  localStorage.removeItem('tw_fb_auth_v1');
  localStorage.removeItem('tw_fb_off_v1');
}catch(e){}"""


async def toast_text(pg):
    return await pg.evaluate("""() => {
      const t = document.querySelectorAll('.toast, .toast-msg, #toastBox');
      let s = '';
      t.forEach(x => s += ' ' + (x.innerText || x.textContent || ''));
      return s;
    }""")


async def main():
    is_live = "localhost" not in BASE and "127.0.0.1" not in BASE
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 390, "height": 844})
        if not is_live:
            await ctx.add_init_script(OFF)
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: errs.append("console: " + m.text) if m.type == "error" else None)
        await pg.goto(BASE + "/index.html", wait_until="domcontentloaded")
        await pg.wait_for_timeout(2500)

        # ---------- 1. सेटिंग्स में Firebase कार्ड ----------
        await pg.evaluate("TW.app.go('settings')")
        await pg.wait_for_timeout(800)
        ids = await pg.evaluate("""() => {
          const want = ['fbGoogleSet','fbProject','fbKey','fbUrl','fbMail','fbConnect','fbTest',
                        'fbPush','fbPull','fbEmail','fbPass','fbSignIn','fbSignUp','fbOpen','copyFb'];
          const have = want.filter(i => !!document.getElementById(i));
          return {have: have, missing: want.filter(i => !document.getElementById(i))};
        }""")
        log(not ids["missing"], "सेटिंग्स में Firebase कार्ड पूरा", ids["missing"])
        gtxt = await pg.evaluate("(document.getElementById('fbGoogleSet')||{}).innerText || ''")
        log("Google" in gtxt, "सेटिंग्स में Google बटन", gtxt)

        # ---------- 2. बैकअप पेज + मोडल ----------
        await pg.evaluate("TW.app.go('backup')")
        await pg.wait_for_timeout(700)
        has_b = await pg.evaluate("!!document.getElementById('fbGoogleBtn')")
        log(has_b, "बैकअप पेज पर Google बटन")
        await pg.click("#fbGoogleBtn")
        await pg.wait_for_timeout(400)
        # यह असली पॉप-अप खोलेगा — हम बंद कर देते हैं (और ब्लॉक करके परखते हैं)
        for pp in ctx.pages:
            if pp != pg:
                await pp.close()
        await pg.wait_for_timeout(600)
        for pp in ctx.pages:
            if pp != pg:
                await pp.close()

        # ---------- 3. मोडल में Google बटन ----------
        await pg.evaluate("TW.app.go('backup')")
        await pg.wait_for_timeout(600)
        await pg.click("#fbLoginBtn")
        await pg.wait_for_timeout(600)
        has_m = await pg.evaluate("!!document.querySelector('#fbLgGoogle')")
        log(has_m, "बैकअप मोडल में Google बटन")
        await pg.keyboard.press("Escape")
        await pg.wait_for_timeout(400)

        # ---------- 4. SDK असली में लोड होता है (authDomain सहित) ----------
        await pg.evaluate("""() => {
          window.__opened = 0;
          window.open = function () { window.__opened++; return null; };
        }""")
        res = await pg.evaluate("""async () => {
          try {
            await TW.sync.fbGoogleSignIn();
            return {ok: true};
          } catch (e) {
            return {ok: false, msg: String(e && e.message || e)};
          }
        }""")
        sdk = await pg.evaluate("""() => ({
          has: !!(window.firebase && window.firebase.auth),
          ad: (window.firebase && window.firebase.apps && window.firebase.apps[0]) ? window.firebase.apps[0].options.authDomain : '',
          pid: (window.firebase && window.firebase.apps && window.firebase.apps[0]) ? window.firebase.apps[0].options.projectId : ''
        })""")
        log(sdk["has"], "Firebase SDK (gstatic) लोड हुआ", sdk)
        log(sdk["ad"] == "tractor-wala-96c86.firebaseapp.com", "सही authDomain", sdk["ad"])
        log(sdk["pid"] == "tractor-wala-96c86", "सही projectId", sdk["pid"])
        log(res.get("ok") is False, "पॉप-अप के बिना लॉगिन नहीं हुआ (उम्मीद थी)", res)
        msg = res.get("msg", "")
        has_deva = any('\u0900' <= c <= '\u097F' for c in msg)
        log(has_deva and len(msg) > 10, "एरर हिंदी में + काम का निर्देश", msg[:120])

        # ---------- 5. कोई JS एरर नहीं ----------
        js_errs = [e for e in errs if "favicon" not in e and "404" not in e]
        log(not js_errs, "कोई JS एरर नहीं", js_errs[:3])

        # ---------- 6. Google से जुड़ा हुआ दिखना चाहिए ----------
        # (बूट के बाद localStorage में डाला — ताकि ऐप का अपने-आप लॉगिन उसे न उखाड़े)
        await pg.evaluate("""() => {
          localStorage.setItem('tw_fb_auth_v1', JSON.stringify({
            email: 'qa.google@gmail.com', idToken: 'x', refreshToken: 'y',
            expiresAt: Date.now() + 3600000, provider: 'google', name: 'QA Google'
          }));
        }""")
        await pg.evaluate("TW.app.go('backup')")
        await pg.wait_for_timeout(700)
        body = await pg.evaluate("document.body.innerText")
        log("Google" in body and "qa.google@gmail.com" in body, "बैकअप पेज पर Google खाता दिखा")
        outbtn = await pg.evaluate("(document.getElementById('fbOutBtn')||{}).innerText || ''")
        log("हटाएँ" in outbtn, "Google होने पर बटन 'हटाएँ' बनी", outbtn)

        await pg.evaluate("TW.app.go('settings')")
        await pg.wait_for_timeout(700)
        sbody = await pg.evaluate("document.body.innerText")
        log("qa.google@gmail.com" in sbody, "सेटिंग्स में भी Google खाता दिखा")
        sbtn = await pg.evaluate("(document.getElementById('fbSignOut')||{}).innerText || ''")
        log("Google हटाएँ" in sbtn, "सेटिंग्स में 'Google हटाएँ' बटन", sbtn)

        # ---------- 7. हटाने पर पहचान हटे, पर सेव जारी रहे ----------
        await pg.click("#fbSignOut")
        await pg.wait_for_timeout(1600)
        after = await pg.evaluate("""() => {
          let a = null;
          try { a = JSON.parse(localStorage.getItem('tw_fb_auth_v1') || 'null'); } catch (e) {}
          return { provider: a ? (a.provider || 'email') : '', email: a ? a.email : '' };
        }""")
        log(after["provider"] != "google", "हटाने पर Google पहचान हट गई", after)
        log(after["provider"] == "email", "सेव जारी — ऐप ने अपने-आप के खाते से जोड़ दिया", after)

        await pg.evaluate("TW.app.go('backup')")
        await pg.wait_for_timeout(700)
        bbody = await pg.evaluate("document.body.innerText")
        log("अपने-आप बने खाते से जुड़ा है" in bbody, "बैकअप पेज पर हिंदी सूचना दिखी")

        await b.close()

    print("\n===== नतीजा: %d पास, %d फेल =====" % (len(OK), len(FAIL)))
    if FAIL:
        for f in FAIL:
            print("   फेल:", f)
        sys.exit(1)


asyncio.run(main())
