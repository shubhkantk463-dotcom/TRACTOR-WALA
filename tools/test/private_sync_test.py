#!/usr/bin/env python3
"""
TRACTOR WALA — निजी मोड में Supabase हेडर टेस्ट

असली बग: sync.js में पुराना "anonymous session" टोकन, लॉगिन किए हुए
सदस्य के JWT को ओवरराइट कर देता था → PostgREST role=anon → RLS member को
0 पंक्ति दिखाता → ऐप खाली दिखता।

यह टेस्ट बताता है:
  A) सदस्य लॉगिन है → हर Supabase कॉल में member का JWT (ANON टोकन नहीं)
  B) सार्वजनिक मोड (कोई लॉगिन नहीं) → पुराना व्यवहार ज्यों का त्यों
"""
import asyncio, json, os as _os, sys

sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:8899"
OK, FAIL = [], []

USER_JWT = "USER-MEMBER-JWT-111"
ANON_JWT = "STALE-ANON-JWT-999"
CFG = """try{
  localStorage.setItem('tw_sync_cfg_v2', JSON.stringify({supabase:{on:true,url:'https://demo.supabase.co',key:'sb_publishable_TEST',table:'tw_rows'},firebase:{on:false},auto:false,pollSec:9999,includeDemo:false}));
}catch(e){}"""


def chk(name, cond, extra=""):
    (OK if cond else FAIL).append(name)
    print(("  ✅ " if cond else "  ❌ ") + name + (("  — " + str(extra)) if extra else ""))


async def collect(ctx, expect_member):
    seen = []

    async def handler(route):
        u = route.request.url
        if "/rest/v1/" in u or "/functions/v1/" in u:
            h = route.request.headers
            seen.append((u, h.get("authorization", ""), h.get("apikey", "")))
            await route.fulfill(status=200, content_type="application/json", body="[]")
            return
        await route.continue_()

    await ctx.route("**/*", handler)
    pg = await ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.goto(BASE + "/index.html", wait_until="domcontentloaded")
    await pg.wait_for_timeout(1800)
    # सिंक चलाओ (पुश + पुल)
    try:
        await pg.evaluate("window.TW && TW.sync && TW.sync.push && TW.sync.push()")
    except Exception:
        pass
    await pg.wait_for_timeout(1500)
    try:
        await pg.evaluate("window.TW && TW.sync && TW.sync.pull && TW.sync.pull()")
    except Exception:
        pass
    await pg.wait_for_timeout(1200)
    await pg.close()
    return seen, errs


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])

        # ---------- A) निजी मोड: सदस्य लॉगिन + पुराना anonymous टोकन मौजूद ----------
        ctx = await b.new_context(viewport={"width": 1200, "height": 900})
        await ctx.add_init_script(CFG + """
try{
  localStorage.setItem('tw_auth_v1', JSON.stringify({access_token:'%s',refresh_token:'R',expires_at:%d,user:{id:'11111111-2222-3333-4444-555555555555',email:'family@example.com'}}));
  localStorage.setItem('tw_sb_session_v1', JSON.stringify({token:'%s',exp:%d}));
}catch(e){}""" % (USER_JWT, 4102444800000, ANON_JWT, 4102444800000))
        seen, errs = await collect(ctx, True)
        auths = [a for (_u, a, _k) in seen]
        # tw_site_mode जानबूझकर सिर्फ़ apikey से पूछा जाता है (लॉगिन से पहले)
        data_auths = [a for (u, a, _k) in seen if "tw_site_mode" not in u]
        chk("A1) Supabase कॉल हुईं", len(seen) > 0, "%d कॉल" % len(seen))
        chk("A2) हर डेटा कॉल में member का JWT",
            bool(data_auths) and all(a == "Bearer " + USER_JWT for a in data_auths),
            sorted(set(auths))[:3])
        chk("A3) पुराना anonymous टोकन कहीं नहीं गया",
            not any(ANON_JWT in a for a in auths))
        chk("A4) कोई JS एरर नहीं", not errs, errs[:2])
        await ctx.close()

        # ---------- B) सार्वजनिक मोड: कोई लॉगिन नहीं → पुराना व्यवहार ----------
        ctx2 = await b.new_context(viewport={"width": 1200, "height": 900})
        await ctx2.add_init_script(CFG)
        seen2, errs2 = await collect(ctx2, False)
        auths2 = [a for (_u, a, _k) in seen2]
        chk("B1) Supabase कॉल हुईं", len(seen2) > 0, "%d कॉल" % len(seen2))
        chk("B2) कोई member JWT नहीं मिला",
            not any(USER_JWT in a for a in auths2))
        chk("B3) apikey हर कॉल में", all(k for (_u, _a, k) in seen2))
        chk("B4) कोई JS एरर नहीं", not errs2, errs2[:2])
        await ctx2.close()
        await b.close()

    print("\n===== नतीजा: %d पास, %d फेल =====" % (len(OK), len(FAIL)))
    for f in FAIL:
        print("   ❌ " + f)
    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    asyncio.run(main())
