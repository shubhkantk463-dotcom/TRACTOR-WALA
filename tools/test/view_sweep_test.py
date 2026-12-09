#!/usr/bin/env python3
"""
TRACTOR WALA — हर व्यू का runtime sweep (असली डेटा के साथ)

कहानी: डायरी सेक्शन लाइव पर नहीं खुल रहा था — TW.fmtTime() में
"const h12 = ...; h12 = 12" था (TypeError) → पूरा व्यू गिर जाता था।
वह बग टेस्टों से बच गया क्योंकि टेस्ट खाली डेटा पर चलते थे (डेमो हटा दिया
गया था), इसलिए समय वाली एंट्री कभी render नहीं हुई।

यह टेस्ट असली डेटा (समय, बकाया, ड्राइवर, डीजल) डालकर हर व्यू खोलता है
और (1) कोई JS एरर, (2) "कुछ गड़बड़ हुई" fallback — दोनों पकड़ता है।

इस्तेमाल:  python3 tools/test/view_sweep_test.py [base_url]
"""
import asyncio, os as _os, sys
sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
from playwright.async_api import async_playwright

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8899").rstrip("/")
VIEWS = ["home", "diary", "new", "khata", "hisab", "diesel", "driver", "calculator", "backup", "settings"]
OK, FAIL = [], []

SEED = """
(() => {
  const T = (window.TW);
  const d = T.db;
  const today = T.today();
  const season = T.activeSeason ? T.activeSeason() : null;
  d.farmers = d.farmers || [];
  d.farmers.push({ id: 'sw_f1', name: 'रामजी यादव', mobile: '9000000001', village: 'जीनपुर', createdAt: Date.now() });
  d.farmers.push({ id: 'sw_f2', name: 'बाबू जी', mobile: '9000000002', village: 'सोहपुर', createdAt: Date.now() });
  const mk = (id, seq, time, far, amt, paid, date, crop) => ({
    id: id, seq: seq, date: date || today, time: time, farmerId: far,
    crop: crop || 'गेहूँ', implName: 'बुवाई', qty: 2, unit: 'एकड़', rate: 1200,
    amount: amt, paid: paid, mode: 'cash', fieldName: 'जीनपुर',
    seasonId: season ? season.id : '', locked: true, createdAt: Date.now()
  });
  d.entries = d.entries || [];
  d.entries.push(mk('sw_e1', 1, '09:00', 'sw_f1', 2400, 0));
  d.entries.push(mk('sw_e2', 2, '13:30', 'sw_f2', 1200, 1200));
  d.entries.push(mk('sw_e3', 3, '00:15', 'sw_f1', 900, 0));
  d.entries.push(mk('sw_e4', 4, '12:00', 'sw_f2', 1500, 500));
  d.entries.push(mk('sw_e5', 5, '18:45', 'sw_f1', 800, 0, T.today()));
  d.payments = d.payments || [];
  d.payments.push({ id: 'sw_p1', farmerId: 'sw_f1', amount: 1000, mode: 'cash', date: today, allocations: [], createdAt: Date.now() });
  d.openings = d.openings || [];
  d.openings.push({ id: 'sw_o1', farmerId: 'sw_f2', amount: 3000, paid: 0, date: today, note: 'पिछला बकाया', createdAt: Date.now() });
  d.drivers = d.drivers || [];
  d.drivers.push({ id: 'sw_d1', name: 'सोहन', phone: '9000000003', salary: 8000, joinedAt: today, leftAt: '', status: 'चालू', createdAt: Date.now() });
  d.attendance = d.attendance || [];
  d.attendance.push({ id: 'sw_a1', driverId: 'sw_d1', date: today, status: 'हाज़िर', createdAt: Date.now() });
  d.diesel = d.diesel || [];
  d.diesel.push({ id: 'sw_x1', date: today, amount: 1500, liters: 10, note: 'डीजल', createdAt: Date.now() });
  d.expenses = d.expenses || [];
  d.expenses.push({ id: 'sw_e_p1', date: today, amount: 300, category: 'मरम्मत', note: 'टायर', createdAt: Date.now() });
  d.bookings = d.bookings || [];
  d.bookings.push({ id: 'sw_b1', date: today, farmerId: 'sw_f1', status: 'चालू', createdAt: Date.now() });
  d.rates = d.rates || {};
  if (!d.rates.jutaai) d.rates.jutaai = [{ unit: 'टीना', rate: 120 }, { unit: 'एकड़', rate: 1200 }];
  d.settings = d.settings || {};
  d.settings.owner = 'संजय यादव';
  try { T.save(true, true); } catch (e) {}
  return (d.entries || []).length;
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
        n = await pg.evaluate(SEED)
        chk("0) असली डेटा डाला (समय वाली एंट्री)", n and n >= 5, "%s एंट्री" % n)
        for v in VIEWS:
            errs.clear()
            await pg.evaluate("v => { try { TW.app.go(v); } catch(e) { window.__err = e.message; } }", v)
            await pg.wait_for_timeout(700)
            body = await pg.evaluate("document.body.innerText")
            fallback = "कुछ गड़बड़ हुई" in body
            content = await pg.evaluate("!!(document.getElementById('viewRoot') && document.getElementById('viewRoot').children.length)")
            ok = (not errs) and (not fallback) and content
            chk("व्यू '%s' खुला" % v, ok,
                ("error=" + errs[0][:110]) if errs else ("fallback" if fallback else ("" if content else "viewRoot खाली")))
            if v == "diary":
                chk("  डायरी में एंट्री दिखी", await pg.evaluate("document.querySelectorAll('.diary-entry').length") > 0,
                    await pg.evaluate("document.querySelectorAll('.diary-entry').length"))
                chk("  समय सही दिखी (सुबह/दोपहर/रात)",
                    await pg.evaluate("/सुबह|दोपहर|रात/.test(document.getElementById('viewRoot').innerText)"))
        await b.close()
    print("\n===== नतीजा: %d पास, %d फेल =====" % (len(OK), len(FAIL)))
    for f in FAIL:
        print("   ❌ " + f)
    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    asyncio.run(main())
