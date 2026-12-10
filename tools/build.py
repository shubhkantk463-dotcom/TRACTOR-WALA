#!/usr/bin/env python3
"""
TRACTOR WALA — single-file build
================================
src/ के अंदर के हिस्सों (index.html + css + js + logo + config) को जोड़कर
रूट का index.html बनाता है — एक ही फ़ाइल, बिना किसी build tool के।

क्यों? ताकि Cloudflare Pages को कोई build command न चाहिए:
    Build command      : (खाली छोड़ दें)
    Build output dir   : /

चलाना:  python3 tools/build.py
"""
import os
import re
import base64
import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "src")
OUT = os.path.join(ROOT, "index.html")

# क्रम में पहले config.js (बाकी सब इसे पढ़ते हैं)
SCRIPTS = [
    "config.js",
    "js/db.js", "js/ui.js", "js/auth.js", "js/charts.js", "js/slip.js", "js/voice.js", "js/sync.js",
    "js/views.js", "js/views2.js", "js/views3.js", "js/app.js",
]


# जो फ़ाइल src/ से पढ़नी हैं (config.js रूट पर है — वहीं से serve होती है)
FROM_SRC = {"index.html", "css/styles.css", "assets/tractor-logo.svg"}


def strip_css(css):
    """CSS ke comments hata do — file chhoti hoti hai, kaam koi nahi bigadta."""
    return re.sub(r"/\*.*?\*/", "", css, flags=re.S)


def strip_js_comments(js):
    """पूरी-पंक्ति के कॉमेंट हटा दो — बिल्ट की फ़ाइल ~35 KB हल्की हो जाती है।
    src/ में कॉमेंट बाक़ी रहते हैं (पढ़ने के लिए), सिर्फ़ बिल्ड में हटते हैं।
    छँटा हुआ JS node से जाँचा जाता है — टूटा तो मूल (कॉमेंट वाला) रख दिया जाता है।"""
    out, in_block = [], False
    for line in js.split("\n"):
        t = line.strip()
        if in_block:
            if "*/" in line:
                in_block = False
                rest = line.split("*/", 1)[1].strip()
                if rest:
                    out.append(rest)
            continue
        if t.startswith("/*"):
            if "*/" not in t[2:]:
                in_block = True
            continue
        if t.startswith("//"):
            continue
        out.append(line)
    return "\n".join(out)


def js_ok(js):
    """node --check — node नहीं है तो None (पता नहीं), टूटा तो False"""
    import subprocess, tempfile
    try:
        with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as f:
            f.write(js)
            path = f.name
        r = subprocess.run(["node", "--check", path], capture_output=True, text=True, timeout=60)
        try:
            os.unlink(path)
        except OSError:
            pass
        if r.returncode != 0:
            print("   ⚠️  node --check: %s" % (r.stderr.strip().splitlines()[:1]))
        return r.returncode == 0
    except Exception:
        return None


def read(rel):
    base = SRC if rel in FROM_SRC or rel.startswith("js/") else ROOT
    with open(os.path.join(base, rel), encoding="utf-8") as f:
        return f.read()


def ensure_icons():
    """PNG आइकन repo में binary नहीं रखते (टेक्स्ट-ओनली repo) —
    assets/icons.base64.json से ज़रूरत पड़ने पर बना लेते हैं।"""
    need = ["icon-192.png", "icon-512.png", "apple-touch-icon.png"]
    adir = os.path.join(ROOT, "assets")
    if all(os.path.exists(os.path.join(adir, x)) for x in need):
        return
    src = os.path.join(adir, "icons.base64.json")
    if not os.path.exists(src):
        print("   (आइकन PNG नहीं मिले — assets/icons.base64.json भी नहीं)")
        return
    import json
    with open(src, encoding="utf-8") as f:
        data = json.load(f)
    for name, b64 in data.items():
        out = os.path.join(adir, name)
        if os.path.exists(out):
            continue
        with open(out, "wb") as f:
            f.write(base64.b64decode(b64))
        print("   आइकन बनाया: assets/%s" % name)


def main():
    ensure_icons()
    html = read("index.html")
    css = strip_css(read("css/styles.css"))
    svg = read("assets/tractor-logo.svg")
    svg_inline = re.sub(r"<\?xml[^>]*\?>", "", svg).strip()
    svg_inline = svg_inline.replace('id="rough"', 'id="roughS"').replace('id="body"', 'id="bodyS"')
    svg_inline = svg_inline.replace("url(#rough)", "url(#roughS)").replace("url(#body)", "url(#bodyS)")
    svg_data = "data:image/svg+xml;base64," + base64.b64encode(svg.encode("utf-8")).decode()

    html = html.replace(
        "</head>",
        '<meta name="build" content="%s">\n</head>' % datetime.datetime.now().strftime("%Y-%m-%d %H:%M"),
    )

    # CSS अंदर
    html = html.replace('<link rel="stylesheet" href="css/styles.css" />', "<style>\n%s\n</style>" % css)

    # apple-touch-icon: अगर PNG बनी हो तो उसे अंदर ही data-URI बना दो
    # (ताकि repo में कोई binary फ़ाइल न रहे और build हर जगह एक जैसा चले)
    png = os.path.join(ROOT, "assets", "apple-touch-icon.png")
    if os.path.exists(png):
        import base64 as _b64
        uri = "data:image/png;base64," + _b64.b64encode(open(png, "rb").read()).decode()
        html = html.replace('<link rel="apple-touch-icon" href="icon-192.png" />',
                            '<link rel="apple-touch-icon" href="%s" />' % uri)
        print("   apple-touch-icon अंदर कर दिया (%.1f KB)" % (len(uri) / 1024))

    # लोगो अंदर + favicon
    html = html.replace(
        '<img src="assets/tractor-logo.svg" alt="TRACTOR WALA logo" style="width:86%;height:86%">',
        svg_inline,
    )
    html = html.replace(
        '<link rel="icon" href="assets/tractor-logo.svg" />',
        '<link rel="icon" href="%s" />' % svg_data,
    )

    # JS अंदर
    html = re.sub(r'<script src="js/[a-z0-9]+\.js"></script>', "", html)
    scripts = []
    for f in SCRIPTS:
        src = read(f)
        small = strip_js_comments(src)
        if js_ok(small) is False:
            print("   ⚠️  %s — कॉमेंट हटाने से JS टूटा, मूल रखा" % f)
            small = src
        scripts.append("/* ===== %s ===== */\n%s" % (f, small))
    html = html.replace("</body>", "<script>\n%s\n</script>\n</body>" % "\n".join(scripts))

    with open(OUT, "w", encoding="utf-8") as f:
        f.write(html)

    print("बना: %s  (%.1f KB)" % (OUT, os.path.getsize(OUT) / 1024))
    print("   स्रोत: src/  →  रूट index.html (Cloudflare Pages इसी को serve करेगा)")


if __name__ == "__main__":
    main()
