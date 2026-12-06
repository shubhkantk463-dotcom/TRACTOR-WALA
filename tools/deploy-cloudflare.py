#!/usr/bin/env python3
"""
TRACTOR WALA — Cloudflare Pages पर deploy (Direct Upload API)

बिना Git integration के, सीधे फ़ाइलें अपलोड करके deploy — इसलिए हर push पर
अपने आप deploy होने के लिए Git को जोड़ने की ज़रूरत नहीं (चाहें तो बाद में जोड़ सकते हैं)।

चाहिए:
  • Cloudflare API Token  (Pages:Edit + Account:Read)
  • Account ID           (dash.cloudflare.com के URL या Account ���ेज में)

कैसे चलाएँ:
  export CLOUDFLARE_API_TOKEN=xxxxxxxx
  export CLOUDFLARE_ACCOUNT_ID=xxxxxxxx
  python3 tools/deploy-cloudflare.py

या सीधे तर्ज़:
  python3 tools/deploy-cloudflare.py --token XXX --account-id YYY

exit 0 = deploy हो गया
"""
import os
import sys
import json
import time
import hashlib
import argparse
import mimetypes
import urllib.request
import urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = "https://api.cloudflare.com/client/v4"

# ये फ़ाइलें deploy होंगी (स्रोत वाली src/, tools/ नहीं जातीं — सिर्फ़ जो serve होता है)
INCLUDE_FILES = [
    "index.html", "entry.html", "edge-check.html", "404.html",
    "config.js", "config.example.js",
    "manifest.webmanifest", "robots.txt",
    "icon-192.png", "icon-512.png", "apple-touch-icon.png",
    "assets/tractor-logo.svg",
]
INCLUDE_DIRS = ["assets"]
SKIP_NAMES = {".git", "node_modules", "__pycache__", "src", "tools", "supabase", ".github"}


def api_call(token, method, path, body=None, headers=None, raw=False):
    url = API + path
    h = {"Authorization": "Bearer " + token, "Content-Type": "application/json"}
    if headers:
        h.update(headers)
    data = body
    if isinstance(body, (dict, list)):
        data = json.dumps(body).encode("utf-8")
    req = urllib.request.Request(url, data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            raw_body = r.read()
            return r.status, (raw_body if raw else json.loads(raw_body.decode() or "{}"))
    except urllib.error.HTTPError as e:
        raw_body = e.read().decode("utf-8", "replace")
        try:
            return e.code, json.loads(raw_body)
        except Exception:
            return e.code, {"raw": raw_body[:500]}
    except Exception as e:
        return 0, {"error": str(e)}


def collect_files():
    out = []
    for rel in INCLUDE_FILES:
        p = os.path.join(ROOT, rel)
        if os.path.exists(p):
            out.append(rel)
    for d in INCLUDE_DIRS:
        base = os.path.join(ROOT, d)
        if not os.path.isdir(base):
            continue
        for fn in sorted(os.listdir(base)):
            if fn.startswith("."):
                continue
            out.append(d + "/" + fn)
    return out


def mime_of(rel):
    ext = os.path.splitext(rel)[1].lower()
    m = {
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".json": "application/json",
        ".webmanifest": "application/manifest+json",
        ".svg": "image/svg+xml",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".txt": "text/plain; charset=utf-8",
    }.get(ext) or mimetypes.guess_type(rel)[0] or "application/octet-stream"
    return m


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--token", default=os.environ.get("CLOUDFLARE_API_TOKEN", ""))
    ap.add_argument("--account-id", default=os.environ.get("CLOUDFLARE_ACCOUNT_ID", ""))
    ap.add_argument("--project", default=os.environ.get("CF_PROJECT", "tractor-wala-web"))
    ap.add_argument("--branch", default=os.environ.get("CF_BRANCH", "main"))
    args = ap.parse_args()

    if not args.token or not args.account_id:
        print("❌ CLOUDFLARE_API_TOKEN और CLOUDFLARE_ACCOUNT_ID चाहिए")
        print("   export CLOUDFLARE_API_TOKEN=…   export CLOUDFLARE_ACCOUNT_ID=…")
        return 2

    # ---- 0) टोकन जाँच ----
    st, j = api_call(args.token, "GET", "/user/tokens/verify")
    if st != 200:
        print("❌ टोकन मान्य नहीं (%s): %s" % (st, json.dumps(j)[:250]))
        return 2
    print("✓ टोकन मान्य:", j.get("result", {}).get("status", "?"))

    # ---- 1) प्रोजेक्ट बनाओ (हो तो reuse) ----
    proj_path = "/accounts/%s/pages/projects" % args.account_id
    st, j = api_call(args.token, "GET", proj_path + "/" + args.project)
    if st == 200:
        project_id = j["result"]["id"]
        print("✓ प्रोजेक्ट मौजूद:", args.project)
    else:
        st, j = api_call(args.token, "POST", proj_path, {
            "name": args.project,
            "production_branch": args.branch,
            "build_config": {"build_command": "", "destination_dir": "/", "root_dir": ""},
        })
        if st not in (200, 201):
            print("❌ प्रोजेक्ट नहीं बना (%s): %s" % (st, json.dumps(j)[:400]))
            return 1
        project_id = j["result"]["id"]
        print("✓ प्रोजेक्ट बना:", args.project)

    # ---- 2) फ़ाइलें इकट्ठी करो + manifest बनाओ ----
    files = collect_files()
    manifest = {"files": {}}
    blobs = []
    for rel in files:
        with open(os.path.join(ROOT, rel), "rb") as f:
            data = f.read()
        h = hashlib.sha256(data).hexdigest()
        manifest["files"][rel] = {"hash": h, "size": len(data)}
        blobs.append((rel, data, mime_of(rel)))
    print("✓ %d फ़ाइलें तैयार" % len(blobs))

    # ---- 3) deploy (multipart) ----
    boundary = "----TRACTORWALA" + hashlib.sha256(str(time.time()).encode()).hexdigest()[:16]
    body = bytearray()

    def field(name, value):
        body.extend(("--%s\r\n" % boundary).encode())
        body.extend(('Content-Disposition: form-data; name="%s"\r\n\r\n' % name).encode())
        body.extend(value if isinstance(value, bytes) else value.encode("utf-8"))
        body.extend(b"\r\n")

    field("branch", args.branch)
    field("commit_message", "TRACTOR WALA — deploy %s" % time.strftime("%Y-%m-%d %H:%M"))
    field("manifest", json.dumps(manifest))
    for rel, data, mime in blobs:
        body.extend(("--%s\r\n" % boundary).encode())
        body.extend(('Content-Disposition: form-data; name="%s"; filename="%s"\r\n'
                     % (rel, rel.split("/")[-1])).encode())
        body.extend(("Content-Type: %s\r\n\r\n" % mime).encode())
        body.extend(data)
        body.extend(b"\r\n")
    body.extend(("--%s--\r\n" % boundary).encode())

    st, j = api_call(
        args.token, "POST",
        "/accounts/%s/pages/projects/%s/deployments" % (args.account_id, project_id),
        body=bytes(body),
        headers={"Content-Type": "multipart/form-data; boundary=" + boundary},
    )
    if st not in (200, 201):
        print("❌ deploy नहीं हुआ (%s): %s" % (st, json.dumps(j)[:600]))
        return 1

    res = j.get("result", {})
    url = res.get("url", "")
    print("\n✅ deploy हो गया!")
    print("   URL:", url)
    print("   deployment id:", res.get("id", ""))

    # ---- 4) verify ----
    if url:
        for i in range(10):
            try:
                req = urllib.request.Request(url, headers={"User-Agent": "TRACTOR-WALA-verify"})
                with urllib.request.urlopen(req, timeout=25) as r:
                    body_txt = r.read(400000).decode("utf-8", "replace")
                    if "TRACTOR WALA" in body_txt:
                        print("   ✓ लाइव साइट जाँची गई — ऐप मिल गया (%d bytes)" % len(body_txt))
                        return 0
            except Exception as e:
                pass
            print("   … इंतज़ार (%d/10)" % (i + 1))
            time.sleep(6)
        print("   ⚠ लाइट जाँच अभी पक्की नहीं हुई — URL खोलकर देखें:", url)
    return 0


if __name__ == "__main__":
    sys.exit(main())
