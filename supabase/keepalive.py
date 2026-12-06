# -*- coding: utf-8 -*-
#!/usr/bin/env python3
"""
TRACTOR WALA — Supabase Keep-Alive (जगाए रखने वाली पिंग)
=====================================================

क्या करता है
------------
Supabase के Free Plan में प्रोजेक्ट 7 दिन तक पूरी तरह निष्क्रिय रहे तो
Supabase उसे अपने आप PAUSE कर देता है (डेटा मिटता नहीं, बस सर्वर बंद हो जाता है)।
इस स्क्रिप्ट हर बार सर्वर पर एक **बहुत हल्की रीड** भेजता है:

    HEAD  /rest/v1/tw_farmers?select=id&limit=1

• सिर्फ़ हेडर आते हैं — बॉडी 0 बाइट (कोई डेटा डाउनलोड नहीं)
• कोई पंक्ति लिखी नहीं जाती — डेटा एकदम सुरक्षित
• 1 रिक्वेस्ट, ~0.7 सेकंड

कैसे चलाएँ
-----------
    python3 supabase/keepalive.py            # एक बार पिंग
    python3 supabase/keepalive.py --deep     # हार्टबीट की उम्र भी बताए
    python3 supabase/keepalive.py --json     # मशीन-रीडेबल आउटपुट

क्रॉन (हर 3 दिन):
    0 6 1-31/3 * *  /path/to/python3 /path/to/supabase/keepalive.py >> /path/to/keepalive.log 2>&1

एग्ज़िट कोड
----------
    0  → प्रोजेक्ट ज़िंदा है (सब ठीक)
    1  → प्रोजेक्ट PAUSED है (डैशबोर्ड से Resume दबाएँ)
    2  → key/परमिशन की गड़बड़ी
    3  → नेटवर्क/टाइमआउट
    4  → कुछ और (टेबल नहीं है आदि)
"""
import os
import sys
import json
import time
import datetime
import urllib.request
import urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))
ENV_FILE = os.path.join(HERE, "keepalive.env")
LOG_FILE = os.path.join(HERE, "keepalive.log")

PROJECT_NAME = "TRACTOR WALA"

# डिफ़ॉल्ट (publishable/anon key — ये सार्वजनिक होने के लिए बनी है,
# इसलिए यहाँ रखा जा सकता है; service_role key कभी नहीं)
DEFAULTS = {
    "SUPABASE_URL": "https://kmzgjgnkdzedfnlotlzz.supabase.co",
    "SUPABASE_ANON_KEY": "sb_publishable_KLDAPB5LQ40rnNUYa7vrVA_ZdfV5xxX",
    "PING_TABLE": "tw_farmers",
}

# ---- किस एरर का क्या मतलब ----
STATE_OK = "OK"
STATE_PAUSED = "PAUSED"
STATE_KEY = "KEY_BAD"
STATE_NET = "NETWORK"
STATE_OTHER = "OTHER"

HINDI = {
    STATE_OK: "सर्वर ज़िंदा है ✅",
    STATE_PAUSED: "प्रोजेक्ट PAUSED है 😴 — Supabase डैशबोर्ड → प्रोजेक्ट → Resume दबाएँ",
    STATE_KEY: "key/परमिशन की गड़बड़ी 🔑 — anon key दोबारा जाँचें",
    STATE_NET: "नेटवर्क/टाइमआउट 🌐 — इंटरनेट देखें, बाद में फिर कोशिश करें",
    STATE_OTHER: "कुछ और — लॉग देखें",
}


def load_env_file(path=ENV_FILE):
    """keepalive.env से KEY=VALUE पढ़ो (सादा, बिना किसी लाइब्रेरी के)"""
    vals = {}
    try:
        with open(path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                vals[k.strip()] = v.strip().strip('"').strip("'")
    except Exception:
        pass
    return vals


def get_config():
    """पहले env file, फिर असली environment variable (वह सबसे ऊपर है)"""
    cfg = dict(DEFAULTS)
    cfg.update(load_env_file())
    for k in list(cfg.keys()):
        env_val = os.environ.get(k)
        if env_val:
            cfg[k] = env_val
    # CLI से ओवरराइड
    args = sys.argv[1:]
    for i, a in enumerate(args):
        if a == "--url" and i + 1 < len(args):
            cfg["SUPABASE_URL"] = args[i + 1]
        if a == "--key" and i + 1 < len(args):
            cfg["SUPABASE_ANON_KEY"] = args[i + 1]
        if a == "--table" and i + 1 < len(args):
            cfg["PING_TABLE"] = args[i + 1]
    return cfg


def classify(status, body):
    """HTTP कोड + बॉडी से पता लगाओ क्या हुआ"""
    raw = (body or "")[:400].lower()
    if status in (200, 204):
        return STATE_OK, ""
    if status in (401, 403):
        return STATE_KEY, raw
    if status == 404:
        # 404 = टेबल नहीं मिली (schema.sql नहीं चला) — पर सर्वर ज़िंदा है
        return STATE_OTHER, "टेबल नहीं मिली: " + raw
    if status in (522, 523, 524, 503, 504, 502):
        return STATE_PAUSED, "HTTP %s: %s" % (status, raw)
    if status and status >= 500:
        return STATE_OTHER, "HTTP %s: %s" % (status, raw)
    for word in ("paused", "suspend", "hibernat", "restoring", "provision"):
        if word in raw:
            return STATE_PAUSED, raw
    return STATE_OTHER, "HTTP %s: %s" % (status, raw)


def http_call(url, key, method="HEAD", timeout=20, extra_path="", extra_headers=None):
    """एक HTTP कॉल — (status, body, seconds) देता है"""
    headers = {"apikey": key, "Authorization": "Bearer " + key,
               "Accept": "application/json"}
    if extra_headers:
        headers.update(extra_headers)
    req = urllib.request.Request(url, method=method, headers=headers)
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            body = ""
            if method != "HEAD":
                try:
                    body = r.read(4000).decode("utf-8", "replace")
                except Exception:
                    body = ""
            return r.status, body, time.time() - t0
    except urllib.error.HTTPError as e:
        body = ""
        try:
            body = e.read(4000).decode("utf-8", "replace")
        except Exception:
            pass
        return e.code, body, time.time() - t0
    except Exception as e:
        return 0, str(e), time.time() - t0


def last_activity(url, key, timeout=20):
    """पिछली गतिविधि कब हुई (रात का हार्टबीट)"""
    st, body, _ = http_call(
        url.rstrip("/") + "/rest/v1/tw_sync_log?select=created_at&order=created_at.desc&limit=1",
        key, method="GET", timeout=timeout)
    if st == 200:
        try:
            arr = json.loads(body)
            if arr and arr[0].get("created_at"):
                return arr[0]["created_at"]
        except Exception:
            pass
    return None


def write_log(line):
    try:
        stamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        with open(LOG_FILE, "a", encoding="utf-8") as f:
            f.write("[%s] %s\n" % (stamp, line))
    except Exception:
        pass


def main():
    cfg = get_config()
    url = str(cfg.get("SUPABASE_URL", "")).rstrip("/")
    key = str(cfg.get("SUPABASE_ANON_KEY", "")).strip()
    table = str(cfg.get("PING_TABLE", "tw_farmers"))

    deep = "--deep" in sys.argv
    as_json = "--json" in sys.argv

    if not url or not key:
        msg = "कॉन्फ़िग नहीं मिला — SUPABASE_URL / SUPABASE_ANON_KEY चाहिए"
        write_log("ERROR " + msg)
        print("❌ " + msg)
        return 4

    ping_url = url + "/rest/v1/" + table + "?select=id&limit=1"
    status, body, secs = http_call(ping_url, key, method="HEAD", timeout=20)

    if status == 0:
        state, why = STATE_NET, body
    else:
        state, why = classify(status, body)

    out = {
        "project": PROJECT_NAME,
        "at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "state": state,
        "http": status,
        "ms": int(secs * 1000),
        "url": url,
        "message": HINDI.get(state, state),
        "detail": why[:300],
    }

    if deep and state == STATE_OK:
        la = last_activity(url, key)
        if la:
            try:
                dt = datetime.datetime.fromisoformat(la.replace("Z", "+00:00"))
                age_h = (datetime.datetime.now(datetime.timezone.utc) - dt).total_seconds() / 3600.0
                out["last_activity"] = la
                out["idle_hours"] = round(age_h, 1)
                out["idle_note"] = ("ठीक है" if age_h < 4 else
                                    "ध्यान दें" if age_h < 6 else
                                    "ख़तरा — प्रोजेक्ट पॉज़ हो सकता है")
            except Exception:
                out["last_activity"] = la
        out["heartbeat_key"] = read_heartbeat(url, key)

    write_log("%s http=%s ms=%s %s" % (state, status, out["ms"], why[:120]))

    if as_json:
        print(json.dumps(out, ensure_ascii=False, indent=2))
    else:
        print("%s | %s | HTTP %s | %s ms" % (state, PROJECT_NAME, status, out["ms"]))
        print("   " + out["message"])
        if out.get("detail"):
            print("   कारण: " + out["detail"])
        if out.get("idle_note"):
            print("   आख़िरी गतिविधि: %s (%s घंटे पहले) — %s" %
                  (out.get("last_activity"), out.get("idle_hours"), out["idle_note"]))

    return {STATE_OK: 0, STATE_PAUSED: 1, STATE_KEY: 2, STATE_NET: 3}.get(state, 4)


def read_heartbeat(url, key):
    """ऐप-साइड हार्टबीट (नया बनाया गया) कब लिखा गया"""
    st, body, _ = http_call(
        url.rstrip("/") + "/rest/v1/tw_settings?select=value&key=eq.heartbeat&limit=1",
        key, method="GET", timeout=15)
    if st == 200:
        try:
            arr = json.loads(body)
            if arr and arr[0].get("value"):
                return arr[0]["value"].get("at")
        except Exception:
            pass
    return None


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
