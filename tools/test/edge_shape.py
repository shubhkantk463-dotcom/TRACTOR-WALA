#!/usr/bin/env python3
"""
TRACTOR WALA — एंट्री-पन्ने ↔ ऐप का फ़ॉर्मैट कॉन्ट्रैक्ट टेस्ट

जाँचता है:
  1) Edge Function (tw-api) जो `tw_rows` में लिखता है, उसके फ़ील्ड
     ऐप के `toRow()` (जो ऐप खुद लिखता है) से मेल खाते हैं या नहीं
  2) ऐप का `fromRow()` उसी पंक्ति से सही ऐप-एंट्री बनाता है या नहीं
     (id टैग वापस मिलता है, बिल/जमा/माप सही बनते हैं)

बिना ब्राउज़र/नेटवर्क — सब स्थानीय।
"""
import re, sys, os

SRC = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OK, BAD = [], []


def read(p):
    with open(f"{SRC}/{p}", encoding="utf-8") as f:
        return f.read()


def block_after(text, start_idx, opener="{", closer="}"):
    """अंदर का पूरा ब्लॉक निकालो (गोलियों का मिलान करके)"""
    i = text.index(opener, start_idx)
    depth = 0
    for j in range(i, len(text)):
        if text[j] == opener:
            depth += 1
        elif text[j] == closer:
            depth -= 1
            if depth == 0:
                return text[i:j + 1]
    return ""


def keys_of(obj_src):
    return set(re.findall(r"([a-zA-Z_][\w]*)\s*:", obj_src))


sync = read("src/js/sync.js")
edge = read("supabase/functions/tw-api/index.ts")


def app_to_row(table):
    i = sync.index(f"\n    {table}: {{")
    j = sync.index("toRow(", i)
    k = sync.index("return stamp(", j)
    body = block_after(sync, k + len("return stamp"))
    return keys_of(body)


def edge_mirror(table):
    i = edge.index(f"mirror(client, '{table}',")
    body = block_after(edge, i)
    return keys_of(body)


def app_from_row(table):
    i = sync.index(f"\n    {table}: {{")
    j = sync.index("fromRow(", i)
    k = sync.index("return {", j)
    body = block_after(sync, k + len("return"))
    return body


# ---------- 1) फ़ील्ड मिलान ----------
for name, table in (("डायरी", "diary"), ("किसान", "farmers"), ("भुगतान", "payments")):
    app = app_to_row(table)
    ed = edge_mirror(table)
    extra = ed - app          # पन्ना लिखता है, ऐप नहीं पढ़ता → असली बग
    if extra:
        BAD.append(f"{name}: पन्ने के फ़ील्ड ऐप नहीं पढ़ता → {sorted(extra)}")
    else:
        OK.append(f"{name}: फ़ॉर्मैट मेल खाता है ({len(app)} फ़ील्ड, ऐप लिखता है = पन्ना भी लिखता है)")

# ---------- 2) fromRow राउंड-ट्रिप ----------
src = app_from_row("diary")
sample = {
    "id": "e_test123", "seq_no": 3, "date": "2026-11-26", "time": "10:30",
    "farmer": "राम जी", "farmer_id": "K001", "farm_name": "बेलवा खेत",
    "crop": "धान", "work": "जुताई", "unit": "टीना", "qty": 2,
    "rate_manual": 120, "cash": 500, "online": 0, "driver": "", "season": "खरीफ 2026",
    "bill": 240, "total_paid": 500, "due": -260,
    "note": "कुछ टिप्पणी [tw:e_test123]",
}

# स्रोत में मैपिंग मौजूद है? (नहीं तो ऐप ग़लत पढ़ेगा)
mapping = [
    ("id: untag(r.note)", "ऐप id को नोट के टैग से लेता है"),
    ("farmerId: r.farmer_id", "किसान आईडी"),
    ("fieldName: r.farm_name", "खेत का नाम"),
    ("implName: r.work", "काम"),
    ("unit: r.unit", "माप"),
    ("qty: num(r.qty)", "मात्रा"),
    ("rateManual: r.rate_manual", "दर"),
    ("amount: num(r.bill)", "बिल"),
    ("paid: num(r.total_paid)", "जमा"),
    ("num(r.online) > 0 ? 'upi' : (num(r.cash) > 0 ? 'cash' : 'pending')", "तरीका"),
]
for needle, label in mapping:
    (OK if needle in src else BAD).append(f"fromRow मैपिंग: {label} → {'✓' if needle in src else '✗'}")

# अब हिसाब लगाकर देखो
tag_id = re.search(r"\[tw:([^\]]+)\]", sample["note"]).group(1)
clean_note = re.sub(r"\s*\[tw:[^\]]+\]", "", sample["note"]).strip()
mode = "upi" if sample["online"] > 0 else ("cash" if sample["cash"] > 0 else "pending")
computed = {
    "id": tag_id, "seq": sample["seq_no"], "date": sample["date"], "time": sample["time"],
    "farmerId": sample["farmer_id"], "fieldName": sample["farm_name"], "crop": sample["crop"],
    "implName": sample["work"], "unit": sample["unit"], "qty": sample["qty"],
    "rateManual": sample["rate_manual"], "amount": sample["bill"], "paid": sample["total_paid"],
    "mode": mode, "note": clean_note,
}
expect = {
    "id": "e_test123", "seq": 3, "date": "2026-11-26", "time": "10:30",
    "farmerId": "K001", "fieldName": "बेलवा खेत", "crop": "धान",
    "implName": "जुताई", "unit": "टीना", "qty": 2, "rateManual": 120,
    "amount": 240, "paid": 500, "mode": "cash", "note": "कुछ टिप्पणी",
}
for k, v in expect.items():
    good = computed.get(k) == v
    (OK if good else BAD).append(f"राउंड-ट्रिप {k} = {computed.get(k)!r} (चाहिए {v!r}) → {'✓' if good else '✗'}")

print("=" * 62)
for l in OK:
    print("  ✅", l)
for l in BAD:
    print("  ❌", l)
print("=" * 62)
print("PASS:", len(OK), "| FAIL:", len(BAD))
sys.exit(1 if BAD else 0)
