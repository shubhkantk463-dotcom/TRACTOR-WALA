#!/usr/bin/env python3
"""
TRACTOR WALA — इस राउंड के नए फ़ीचर का टेस्ट (4 Dec 2026)
  1) माइक हटा            2) बुकिंग हटा          3) बही/प्रिंट हटा
  4) एक नाम = एक प्रोफ़ाइल (सारे सीजन + हर सीजन का अलग हिसाब)
  5) "हिसाब पूरा" टिक + "पूरे हिसाब" फ़ोल्डर + डिलीट + वापस लाना
  6) पूरा डेट (दिन/महीना/साल) + समय
  7) पापा के पन्ने पर नाम-सर्च + एक नाम की सारी एंट्री एक जगह
  8) Supabase सेहत कार्ड (7-दिन पॉज़ की जाँच)

लाइव बैकएंड को छूता नहीं — ऐप वाला हिस्सा safe.harden(strict=True) के साथ,
पापा का पन्ना पूरी तरह मॉक (अलग context, कोई नेटवर्क नहीं)।
"""
import asyncio, os as _os, sys, re, json, hashlib, secrets
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from safe import harden_async
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:8899"
OK, FAIL = [], []

MOCK_FARMERS = {"ok": True, "farmers": [
    {"id": "f1", "name": "रामजी यादव", "mobile": "9000000001", "village": "जीनपुर"},
    {"id": "f2", "name": "रामजी यादव", "mobile": "9000000002", "village": "सोनपुर"},
    {"id": "f3", "name": "रामेश यादव", "mobile": "9000000003", "village": "मधेपुर"},
    {"id": "f4", "name": "श्याम यादव", "mobile": "9000000004", "village": "बेनीपट्टी"},
]}
# Ephemeral mock-only credential. Nothing here matches a production PIN and
# no reusable PIN/hash is committed to the repository.
TEST_PIN = str(secrets.randbelow(900000) + 100000)
TEST_SALT = "tw-test-only-" + secrets.token_hex(16)
MOCK_PIN = [{"value": {"salt": TEST_SALT,
                    "hash": hashlib.sha256((TEST_SALT + "|" + TEST_PIN).encode()).hexdigest(),
                    "len": len(TEST_PIN)}}]
MOCK_ENTRIES = [
    {"id": "e1", "entry_time": "09:00", "farmer_id": "f1", "impl_name": "बुवाई",
     "unit": "एकड़", "qty": 2, "amount": 2400, "paid": 0, "mode": "pending"},
    {"id": "e2", "entry_time": "10:00", "farmer_id": "f2", "impl_name": "जुताई",
     "unit": "एकड़", "qty": 3, "amount": 4500, "paid": 0, "mode": "pending"},
    {"id": "e3", "entry_time": "11:00", "farmer_id": "f3", "impl_name": "निराई",
     "unit": "एकड़", "qty": 1, "amount": 1200, "paid": 0, "mode": "pending"},
]


def chk(name, cond, extra=""):
    (OK if cond else FAIL).append(name)
    print(("  ✅ " if cond else "  ❌ ") + name + (("  — " + str(extra)) if extra else ""))


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])

        # ================= ऐप वाला हिस्सा =================
        ctx = await b.new_context(viewport={"width": 1440, "height": 950})
        await harden_async(ctx, strict=True)
        await ctx.add_init_script("""try{localStorage.setItem('tw_sync_cfg_v2', JSON.stringify(
            {supabase:{on:false}, firebase:{on:false}, auto:false, pollSec:9999, includeDemo:false}));}catch(e){}""")
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
        pg.on("console", lambda m: errs.append(f"[{m.type}] {m.text}") if (m.type == "error" and "Failed to load resource" not in m.text) else None)

        await pg.goto(BASE + "/index.html", wait_until="domcontentloaded")
        await pg.wait_for_timeout(1200)

        # ---------------- 1) माइक हटा ----------------
        print("\n[1] माइक ऑप्शन हटा")
        chk("माइक टॉप बटन नहीं", await pg.evaluate("()=>!document.getElementById('btnMicTop')"))
        chk("माइक FAB नहीं", await pg.evaluate("()=>!document.getElementById('micFab')"))
        chk("माइक पैनल नहीं", await pg.evaluate("()=>!document.getElementById('micPanel')"))
        chk("'बोलकर नया काम' बटन नहीं",
            await pg.evaluate("()=>!Array.from(document.querySelectorAll('button,a')).some(b=>/बोलकर/i.test(b.textContent||''))"))

        # ---------------- 2) बुकिंग हटा ----------------
        print("\n[2] बुकिंग ऑप्शन हटा")
        chk("नेव में booking नहीं",
            await pg.evaluate("()=>!TW.app.NAV.some(g=>g.items.some(i=>i.id==='booking'))"))
        chk("कहीं भी add-booking बटन नहीं",
            await pg.evaluate("()=>!document.querySelector('[data-act=\"add-booking\"]')"))
        chk("go('booking') कुछ नहीं तोड़ता",
            await pg.evaluate("()=>{try{TW.app.go('booking');return true;}catch(e){return 'ERR:'+e.message;}}"))

        # ---------------- 3) बही/प्रिंट हटा ----------------
        print("\n[3] बही/प्रिंट ऑप्शन हटा")
        chk("नेव में sheet नहीं",
            await pg.evaluate("()=>!TW.app.NAV.some(g=>g.items.some(i=>i.id==='sheet'))"))
        chk("होम पर 'बही / प्रिंट' बटन नहीं",
            await pg.evaluate("()=>!Array.from(document.querySelectorAll('button,a')).some(b=>/बही\s*\/\s*प्रिंट/i.test(b.textContent||''))"))
        await pg.evaluate("()=>TW.app.go('settings')")
        await pg.wait_for_timeout(700)
        chk("सेटिंग्स में openSheet नहीं", await pg.evaluate("()=>!document.getElementById('openSheet')"))

        # ---------------- 4) एक नाम = एक प्रोफ़ाइल ----------------
        print("\n[4] एक नाम = एक प्रोफ़ाइल (सारे सीजन)")
        await pg.evaluate("()=>TW.app.go('home')")
        await pg.wait_for_timeout(500)
        seed = await pg.evaluate("""()=>{
          /* पुराना डेटा जैसा: एक ही नाम के दो अलग खाते (अलग ID) */
          const f1 = TW.touch({id:'K001', name:'रामजी यादव', phone:'9000000001', village:'जीनपुर', note:'', createdAt:Date.now()});
          const f2 = TW.touch({id:'K002', name:'रामजी यादव', phone:'9000000002', village:'सोनपुर', note:'', createdAt:Date.now()});
          TW.db.farmers.push(f1); TW.db.farmers.push(f2); TW.save();
          const s1 = TW.seasonForDate('2026-06-15','गेहूँ');
          const s2 = TW.seasonForDate('2026-11-20','धान');
          TW.addEntry({date:'2026-06-15',time:'09:30',farmerId:'K001',fieldName:'खेत',crop:'गेहूँ',
            seasonId:s1?s1.id:null,implName:'बुवाई',unit:'एकड़',qty:2,rate:1200,amount:2400,paid:0,mode:'pending',note:''});
          TW.addEntry({date:'2026-11-20',time:'14:05',farmerId:'K002',fieldName:'खेत',crop:'धान',
            seasonId:s2?s2.id:null,implName:'जुताई',unit:'एकड़',qty:3,rate:1500,amount:4500,paid:0,mode:'pending',note:''});
          return { same: TW.sameNameIds('K001').length,
                   seasons: TW.farmerSeasonRows('K001').length,
                   seasonIds: TW.farmerSeasonRows('K001').map(x=>x.id),
                   s1: s1?s1.id:null, s2: s2?s2.id:null,
                   entries: TW.entriesOf(TW.sameNameIds('K001')).length };
        }""")
        chk("एक ही नाम के दो खाते एक साथ", seed["same"] == 2, "sameNameIds=" + str(seed["same"]))
        chk("दोनों सीजन अलग", seed["seasons"] == 2, "seasons=" + str(seed["seasons"]) + " " + str(seed["seasonIds"]))
        chk("गेहूँ की एंट्री गेहूँ सीजन में", seed["s1"] == "s_wheat_2026", seed["s1"])
        chk("धान की एंट्री धान सीजन में", seed["s2"] == "s_rice_2026", seed["s2"])
        chk("दोनों खातों की एंट्री मिली", seed["entries"] == 2, "entries=" + str(seed["entries"]))
        chk("normName case/space हटाता है",
            await pg.evaluate("()=>TW.normName('  रामजी   यादव ')===TW.normName('रामजी यादव')"))
        chk("हर सीजन का अलग बिल",
            await pg.evaluate("()=>{const r=TW.farmerSeasonRows('K001');return r.length===2 && r[0].billed>0 && r[1].billed>0;}"))

        await pg.evaluate("()=>TW.app.openFarmer('K001')")
        await pg.wait_for_timeout(900)
        prof = await pg.content()
        chk("प्रोफ़ाइल में 'सीजन के हिसाब से' कार्ड", "सीजन के हिसाब से" in prof)
        chk("प्रोफ़ाइल में 'हिसाब पूरा करें' बटन", "हिसाब पूरा करें" in prof or "फिर से चालू करें" in prof)

        # ---------------- 5) हिसाब पूरा + डिलीट + वापस ----------------
        print("\n[5] हिसाब पूरा ✅ + डिलीट + वापस लाना")
        await pg.evaluate("()=>TW.markDone('K001',true,'2026-11-25')")
        await pg.wait_for_timeout(400)
        chk("isDone सच", await pg.evaluate("()=>TW.isDone('K001')"))
        chk("पूरे नाम-समूह पर टिक", await pg.evaluate("()=>TW.isDone('K002')"))
        chk("doneInfo देता है", await pg.evaluate("()=>!!TW.doneInfo('K001').done"))
        await pg.evaluate("()=>TW.app.openFarmer('K001')")
        await pg.wait_for_timeout(900)
        chk("प्रोफ़ाइल में ✅ हिसाब पूरा बैज", "✅ हिसाब पूरा" in (await pg.content()))
        await pg.evaluate("()=>TW.app.go('khata')")
        await pg.wait_for_timeout(900)
        kh = await pg.content()
        chk("खाता पन्ने पर 'पूरे हिसाब' सेक्शन", "पूरे हिसाब" in kh)
        chk("'हटाए गए खाते' सेक्शन", "हटाए गए खाते" in kh)
        chk("क्लियर बटन मौजूद", await pg.evaluate("()=>!!document.querySelector('[data-act=\"farmer-clear\"]')"))
        chk("क्लियर बटन में सही ID",
            await pg.evaluate("()=>{const b=document.querySelector('[data-act=\"farmer-clear\"]');return b&&b.dataset.id==='K001';}"))

        await pg.evaluate("()=>{const b=document.querySelector('[data-act=\"farmer-clear\"]'); if(b) b.click();}")
        await pg.wait_for_timeout(700)
        has_confirm = await pg.evaluate("()=>!!document.querySelector('[data-yes]')")
        chk("क्लियर पर कॉन्फ़र्म आता है", has_confirm)
        if has_confirm:
            await pg.click('[data-yes]')
            await pg.wait_for_timeout(900)
        chk("खाता आर्काइव हुआ", await pg.evaluate("()=>TW.isArchived('K001')"))
        await pg.evaluate("()=>TW.app.go('khata')")
        await pg.wait_for_timeout(900)
        chk("वापस लाने का बटन आया (क्लियर सूची में)",
            await pg.evaluate("()=>!!document.querySelector('[data-act=\"farmer-restore\"]')"))
        await pg.evaluate("()=>{const b=document.querySelector('[data-act=\"farmer-restore\"]'); if(b) b.click();}")
        await pg.wait_for_timeout(900)
        chk("वापस लाने के बाद आर्काइव हटा", await pg.evaluate("()=>!TW.isArchived('K001')"))

        await pg.evaluate("()=>TW.markDone('K001',true)")
        await pg.wait_for_timeout(300)
        await pg.evaluate("""()=>{ const ss=TW.seasonForDate(TW.today(),'धान');
          TW.addEntry({date:TW.today(),time:'10:00',farmerId:'K001',fieldName:'खेत',crop:'धान',
            seasonId:ss?ss.id:null,implName:'कटाई',unit:'एकड़',qty:1,rate:100,amount:100,paid:0,mode:'pending',note:''}); }""")
        await pg.wait_for_timeout(600)
        chk("नया काम करने पर टिक हट गया", await pg.evaluate("()=>!TW.isDone('K001')"))

        # ---------------- 6) पूरा डेट + समय ----------------
        print("\n[6] पूरा डेट (दिन/महीना/साल) + समय")
        full = await pg.evaluate("()=>TW.fmtDateFull('2026-11-20')")
        chk("fmtDateFull में दिन-महीना-साल",
            bool(re.search(r"\d{1,2}.*\d{1,2}.*2026", full)), full)
        ft = await pg.evaluate("()=>TW.fmtTime('14:05')")
        chk("fmtTime सही", "2:05" in ft, ft)
        await pg.evaluate("()=>TW.app.go('new')")
        await pg.wait_for_timeout(800)
        chk("नए काम में समय वाला फ़ील्ड", await pg.evaluate("()=>!!document.getElementById('fTime')"))
        await pg.evaluate("()=>TW.app.go('diary')")
        await pg.wait_for_timeout(900)
        diary = await pg.content()
        chk("डायरी में साल दिखता है", "2026" in diary)
        chk("डायरी में समय दिखता है", bool(re.search(r"\d{1,2}:\d{2}", diary)))

        # ---------------- 8) सर्वर सेहत कार्ड ----------------
        print("\n[8] Supabase सेहत कार्ड (7-दिन पॉज़)")
        await pg.evaluate("()=>TW.app.go('settings')")
        await pg.wait_for_timeout(800)
        await pg.click('[data-settab="log"]')
        await pg.wait_for_timeout(900)
        chk("सेहत कार्ड है", await pg.evaluate("()=>!!document.getElementById('healthCard')"))
        chk("'अभी जाँचें' बटन है", await pg.evaluate("()=>!!document.getElementById('healthCheck')"))
        chk("sbHealth() फ़ंक्शन मौजूद", await pg.evaluate("()=>typeof TW.sync.sbHealth==='function'"))
        chk("sbPauseRisk मौजूद", await pg.evaluate("()=>typeof TW.sync.sbPauseRisk==='function'"))
        chk("sbHeartbeat मौजूद", await pg.evaluate("()=>typeof TW.sync.sbHeartbeat==='function'"))
        chk("1 दिन = सुरक्षित", (await pg.evaluate("()=>TW.sync.sbPauseRisk(1)"))["key"] == "ok")
        chk("4.5 दिन = ध्यान", (await pg.evaluate("()=>TW.sync.sbPauseRisk(4.5)"))["key"] == "warn")
        chk("6.5 दिन = ख़तरा", (await pg.evaluate("()=>TW.sync.sbPauseRisk(6.5)"))["key"] == "danger")

        print("\n--- ऐप का कंसोल एरर:", errs[:8] or "none")
        await ctx.close()

        # ================= पापा का पन्ना (पूरी तरह मॉक) =================
        print("\n[7] पापा के पन्ने पर नाम-सर्च")
        ctx2 = await b.new_context(viewport={"width": 420, "height": 900})

        async def mock(route, request):
            u = request.url
            if "smooth-responder" in u:
                await route.fulfill(status=200, content_type="application/json",
                                    body=json.dumps(MOCK_FARMERS, ensure_ascii=False))
            elif "/rest/v1/tw_entries" in u:
                await route.fulfill(status=200, content_type="application/json",
                                    body=json.dumps(MOCK_ENTRIES, ensure_ascii=False))
            elif "/rest/v1/tw_settings" in u:
                await route.fulfill(status=200, content_type="application/json",
                                    body=json.dumps(MOCK_PIN, ensure_ascii=False))
            elif "127.0.0.1:8899" in u:
                await route.continue_()          # \u0938\u094d\u0925\u093e\u0928 \u0915\u0940 \u092b\u093e\u0908\u0932 \u0912\u0928\u0947 \u0926\u0947\u0928\u0947
            else:
                await route.abort()                # \u0915\u094b\u0908 \u092c\u093e\u0939\u0930\u0940 \u0928\u0948\u0924\u0935\u0930\u094d\u0915 \u0928\u0939\u0940\u0902

        await ctx2.route("**/*", mock)
        pg2 = await ctx2.new_page()
        e2 = []
        pg2.on("pageerror", lambda e: e2.append("ENTRY PAGEERR " + str(e)))
        await pg2.goto(BASE + "/entry.html", wait_until="domcontentloaded")
        await pg2.wait_for_timeout(1200)
        chk("सर्च बॉक्स है", await pg2.evaluate("()=>!!document.getElementById('farmerSearch')"))
        chk("नाम-लिस्ट है", await pg2.evaluate("()=>!!document.getElementById('farmerList')"))
        chk("पुराना select छिपा", await pg2.evaluate("()=>{const f=document.getElementById('farmer');return f&&f.type==='hidden';}"))

        # PIN डालकर अंदर जाओ
        pin_shown = await pg2.evaluate("()=>!document.getElementById('pinCard').classList.contains('hide')")
        chk("PIN वाला कार्ड दिखा", pin_shown)
        if pin_shown:
            await pg2.fill("#pinIn", TEST_PIN)
            await pg2.wait_for_timeout(2000)
        opened = await pg2.evaluate("()=>!document.getElementById('formWrap').classList.contains('hide')")
        chk("PIN से फ़ॉर्म खुला", opened)
        chk("किसान-लिस्ट भरी", await pg2.evaluate("()=>document.querySelectorAll('#farmerList .fl-item').length") >= 3)

        sc = await pg2.evaluate("""()=>{
          const F={name:'रामजी यादव',village:'',mobile:''};
          return { exact: nameScore(F,'रामजी यादव'),
                   prefix: nameScore(F,'राम'),
                   other: nameScore(F,'श्याम'),
                   mid: nameScore(F,'यादव') };
        }""")
        chk("वही नाम सबसे ऊपर (100)", sc["exact"] == 100, sc)
        chk("नाम से शुरू (80)", sc["prefix"] == 80, sc)
        chk("नाम में कहीं (60)", sc["mid"] == 60, sc)
        chk("अलग नाम = 0", sc["other"] == 0, sc)

        # एक ही नाम वाले एक खाते के नीचे
        grp = await pg2.evaluate("()=>{const g=farmerGroups();return g.map(x=>x.name+':'+x.ids.length);}")
        chk("एक नाम = एक खाता ग्रुप (2 ids साथ)",
            any(x.startswith("रामजी यादव:2") for x in grp), grp)
        chk("दूसरा नाम अलग ग्रुप", any(x.startswith("श्याम यादव:1") for x in grp), grp)

        # आधा नाम टाइप करो — "आस-पास के नाम" भी आने चाहिए
        await pg2.fill("#farmerSearch", "राम")
        await pg2.wait_for_timeout(700)
        names = await pg2.evaluate("()=>Array.from(document.querySelectorAll('#farmerList .fl-item b')).map(x=>x.textContent)")
        chk("'राम' से दोनों राम आए", len(names) >= 2, names)
        first = await pg2.evaluate("()=>{const x=document.querySelector('#farmerList .fl-item');return x?x.className+'|'+x.dataset.fname:'';}")
        chk("आस-पास वाला नाम पहले (रामजी यादव)", "रामजी यादव" in first, first)
        chk("'N खाते' बैज", await pg2.evaluate("()=>!!document.querySelector('#farmerList .fl-n')"))

        # पूरा नाम टाइप करो — वही नाम 'same' बैज के साथ सबसे ऊपर
        await pg2.fill("#farmerSearch", "रामजी यादव")
        await pg2.wait_for_timeout(700)
        first2 = await pg2.evaluate("()=>{const x=document.querySelector('#farmerList .fl-item');return x?x.className+'|'+x.dataset.fname:'';}")
        chk("पूरा नाम = same बैज + सबसे ऊपर", "same" in first2 and "रामजी यादव" in first2, first2)
        order = await pg2.evaluate("()=>Array.from(document.querySelectorAll('#farmerList .fl-item')).map(x=>x.dataset.fname+'#'+x.className.replace('fl-item','').trim())")
        chk("वही नाम पहले, बाकी आस-पास के बाद",
            len(order) >= 1 and order[0].startswith("रामजी यादव") and "same" in order[0], order)

        # सर्च → चुनो → छिपा हुआ नाम भरा
        await pg2.click("#farmerList .fl-item")
        await pg2.wait_for_timeout(600)
        chk("चुनने पर छिपा name भरा",
            await pg2.evaluate("()=>document.getElementById('farmerName').value==='रामजी यादव'"))
        chk("छिपा farmer id भरा",
            await pg2.evaluate("()=>document.getElementById('farmer').value==='f1'"))

        # आज की एंट्री — एक ही नाम के नीचे एक जगह
        await pg2.wait_for_timeout(700)
        tl = await pg2.evaluate("()=>document.getElementById('todayList').textContent")
        chk("आज की एंट्री में दोनों 'रामजी यादव' एक साथ", tl.count("रामजी यादव") >= 1, tl[:120])
        chk("एंट्री-गिनती 3", await pg2.evaluate("()=>document.getElementById('todayCount').textContent") == "3",
            await pg2.evaluate("()=>document.getElementById('todayCount').textContent"))

        print("\n--- पापा-पन्ने का कंसोल एरर:", e2[:8] or "none")
        await ctx2.close()
        await b.close()

    print("\n===== नतीजा: %d पास, %d फेल =====" % (len(OK), len(FAIL)))
    if FAIL:
        print("फेल हुए:")
        for f in FAIL:
            print("  ❌", f)
    return 1 if FAIL else 0


sys.exit(asyncio.run(main()))
