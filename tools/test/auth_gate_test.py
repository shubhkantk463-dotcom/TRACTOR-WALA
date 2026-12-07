#!/usr/bin/env python3
"""
TRACTOR WALA — निजी परिवार मोड (Gmail लॉगिन) का टेस्ट

  1) सार्वजनिक मोड (requireLogin=false) → ऐप सीधे खुलता है, कोई लॉगिन नहीं
  2) निजी मोड, लॉगिन नहीं → लॉगिन की खिड़की आती है, हिसाब नहीं दिखता
  3) निजी मोड, Gmail callback + सदस्य → ऐप खुल जाता है
  4) ग़लत पहुँच कोड → "पहुँच कोड ग़लत" + ऐप बंद
  5) परिवार में नहीं जुड़ा → "परिवार में नहीं जुड़ा" + ऐप बंद

लाइव बैकएंड को छूता नहीं — सारे Supabase कॉल मॉक हैं।
"""
import asyncio, json, os as _os, sys

sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:8899"
OK, FAIL = [], []

TOKEN = {
    "access_token": "mock-access-token",
    "refresh_token": "mock-refresh-token",
    "expires_in": 3600,
    "token_type": "bearer",
    "user": {"id": "11111111-2222-3333-4444-555555555555",
             "email": "family@example.com",
             "raw_user_meta_data": {"full_name": "परीक्षण परिवार"}},
}


def chk(name, cond, extra=""):
    (OK if cond else FAIL).append(name)
    print(("  ✅ " if cond else "  ❌ ") + name + (("  — " + str(extra)) if extra else ""))


def mock_routes(members, family_code, site_mode=None):
    async def handler(route):
        u = route.request.url
        if "/auth/v1/token" in u:
            await route.fulfill(status=200, content_type="application/json", body=json.dumps(TOKEN))
            return
        if "/rest/v1/tw_members" in u:
            await route.fulfill(status=200, content_type="application/json", body=json.dumps(members))
            return
        if "tw_site_mode" in u:
            body = json.dumps(site_mode) if site_mode else "[]"
            await route.fulfill(status=200, content_type="application/json", body=body)
            return
        if "/rest/v1/tw_settings" in u:
            body = [] if not family_code else [{"key": "family_code", "value": {"code": family_code}}]
            await route.fulfill(status=200, content_type="application/json", body=json.dumps(body))
            return
        if "/rest/v1/" in u or "/functions/v1/" in u:
            await route.fulfill(status=200, content_type="application/json", body="[]")
            return
        await route.continue_()
    return handler


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])

        # ---------- 1) सार्वजनिक मोड ----------
        ctx = await b.new_context(viewport={"width": 1200, "height": 900})
        await ctx.add_init_script("""try{
            localStorage.setItem('tw_sync_cfg_v2', JSON.stringify({supabase:{on:false},firebase:{on:false},auto:false,pollSec:9999,includeDemo:false}));
            window.TW_CONFIG = window.TW_CONFIG || {};
        }catch(e){}""")
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(BASE + "/index.html", wait_until="domcontentloaded")
        await pg.wait_for_timeout(2500)
        chk("1a) TW.auth मौजूद है", await pg.evaluate("typeof TW.auth") == "object")
        chk("1b) सार्वजनिक मोड — लॉगिन बंद", await pg.evaluate("TW.auth.enabled()") is False)
        chk("1c) कोई लॉगिन खिड़की नहीं", await pg.locator("#authGate").count() == 0)
        chk("1d) ऐप का हिसाब दिख रहा है", await pg.locator("#viewRoot").count() == 1)
        chk("1e) कोई JS एरर नहीं", len(errs) == 0, errs[:1])
        await ctx.close()

        # ---------- 2) निजी मोड, लॉगिन नहीं ----------
        ctx = await b.new_context(viewport={"width": 1200, "height": 900})
        await ctx.add_init_script("""try{
            localStorage.setItem('tw_sync_cfg_v2', JSON.stringify({supabase:{on:false},firebase:{on:false},auto:false,pollSec:9999,includeDemo:false}));
            var _c=null;
            Object.defineProperty(window,'TW_CONFIG',{configurable:true,
              get:function(){return _c;},
              set:function(v){_c=v;if(v&&typeof v==='object'){v.requireLogin=true;}}});
        }catch(e){}""")
        await ctx.route("**/*", mock_routes([], ""))
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(BASE + "/index.html", wait_until="domcontentloaded")
        await pg.wait_for_timeout(2500)
        chk("2a) लॉगिन खिड़की आई", await pg.locator("#authGate").count() == 1)
        chk("2b) 'Gmail से लॉगिन करें' बटन है",
            "Gmail" in (await pg.locator("#authGo").inner_text() if await pg.locator("#authGo").count() else ""))
        chk("2c) हिसाब नहीं दिखा", await pg.evaluate("(function(){var v=document.getElementById('viewRoot');return !v || v.innerHTML.trim().length===0;})()"))
        chk("2d) कोई JS एरर नहीं", len(errs) == 0, errs[:1])
        await ctx.close()

        # ---------- 3) निजी मोड, सही लॉगिन ----------
        ctx = await b.new_context(viewport={"width": 1200, "height": 900})
        await ctx.add_init_script("""try{
            localStorage.setItem('tw_sync_cfg_v2', JSON.stringify({supabase:{on:false},firebase:{on:false},auto:false,pollSec:9999,includeDemo:false}));
            var _c=null;
            Object.defineProperty(window,'TW_CONFIG',{configurable:true,
              get:function(){return _c;},
              set:function(v){_c=v;if(v&&typeof v==='object'){v.requireLogin=true;}}});
        }catch(e){}""")
        await ctx.route("**/*", mock_routes(
            [{"user_id": "11111111-2222-3333-4444-555555555555", "role": "owner", "display_name": "परीक्षण"}], ""))
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(BASE + "/index.html?code=TESTCODE", wait_until="domcontentloaded")
        await pg.wait_for_timeout(3500)
        chk("3a) लॉगिन खिड़की बंद हो गई", await pg.locator("#authGate").count() == 0)
        chk("3b) ऐप खुल गया", await pg.evaluate("(function(){var v=document.getElementById('viewRoot');return !!(v && v.innerHTML.trim().length>0);})()"))
        chk("3c) सत्र सेव हुआ", await pg.evaluate("!!(TW.auth.session() && TW.auth.session().access_token)"))
        chk("3d) ईमेल सही", (await pg.evaluate("TW.auth.email()")) == "family@example.com")
        chk("3e) कोई JS एरर नहीं", len(errs) == 0, errs[:1])
        await ctx.close()

        # ---------- 4) ग़लत पहुँच कोड ----------
        ctx = await b.new_context(viewport={"width": 1200, "height": 900})
        await ctx.add_init_script("""try{
            localStorage.setItem('tw_sync_cfg_v2', JSON.stringify({supabase:{on:false},firebase:{on:false},auto:false,pollSec:9999,includeDemo:false}));
            sessionStorage.setItem('tw_family_code','9999');
            var _c=null;
            Object.defineProperty(window,'TW_CONFIG',{configurable:true,
              get:function(){return _c;},
              set:function(v){_c=v;if(v&&typeof v==='object'){v.requireLogin=true;}}});
        }catch(e){}""")
        await ctx.route("**/*", mock_routes(
            [{"user_id": "11111111-2222-3333-4444-555555555555", "role": "member"}], "1234"))
        pg = await ctx.new_page()
        await pg.goto(BASE + "/index.html?code=TESTCODE", wait_until="domcontentloaded")
        await pg.wait_for_timeout(3500)
        msg = await pg.locator("#authMsg").inner_text() if await pg.locator("#authMsg").count() else ""
        chk("4a) 'पहुँच कोड ग़लत' दिखा", "कोड" in msg, msg[:60])
        chk("4b) ऐप बंद रहा", await pg.locator("#authGate").count() == 1)
        await ctx.close()

        # ---------- 5) परिवार में नहीं जुड़ा ----------
        ctx = await b.new_context(viewport={"width": 1200, "height": 900})
        await ctx.add_init_script("""try{
            localStorage.setItem('tw_sync_cfg_v2', JSON.stringify({supabase:{on:false},firebase:{on:false},auto:false,pollSec:9999,includeDemo:false}));
            var _c=null;
            Object.defineProperty(window,'TW_CONFIG',{configurable:true,
              get:function(){return _c;},
              set:function(v){_c=v;if(v&&typeof v==='object'){v.requireLogin=true;}}});
        }catch(e){}""")
        await ctx.route("**/*", mock_routes([], ""))
        pg = await ctx.new_page()
        await pg.goto(BASE + "/index.html?code=TESTCODE", wait_until="domcontentloaded")
        await pg.wait_for_timeout(3500)
        msg = await pg.locator("#authMsg").inner_text() if await pg.locator("#authMsg").count() else ""
        chk("5a) 'परिवार में नहीं जुड़ा' दिखा", "परिवार" in msg, msg[:60])
        chk("5b) ऐप बंद रहा", await pg.locator("#authGate").count() == 1)
        await ctx.close()


        # ---------- 6) server khud bol raha hai 'private' (config flag ke bina) ----------
        ctx = await b.new_context(viewport={"width": 1200, "height": 900})
        await ctx.add_init_script("""try{
            localStorage.setItem('tw_sync_cfg_v2', JSON.stringify({supabase:{on:false},firebase:{on:false},auto:false,pollSec:9999,includeDemo:false}));
        }catch(e){}""")
        await ctx.route("**/*", mock_routes([], "", "private"))
        pg = await ctx.new_page()
        await pg.goto(BASE + "/index.html", wait_until="domcontentloaded")
        await pg.wait_for_timeout(3000)
        chk("6a) server ke kehne par login-gate aayi", await pg.locator("#authGate").count() == 1)
        chk("6b) GitHub bhi button hai", await pg.locator("#authGoGh").count() == 1)
        await ctx.close()

        await b.close()

    print("\n===== नतीजा: %d पास, %d फेल =====" % (len(OK), len(FAIL)))
    if FAIL:
        for f in FAIL:
            print("   ❌", f)
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
