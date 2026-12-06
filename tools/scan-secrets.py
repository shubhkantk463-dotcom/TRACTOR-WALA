#!/usr/bin/env python3
"""
TRACTOR WALA — secret scanner (pre-commit / CI में चलाने के लिए)

जाँचता है कि repo में कोई असली निजी कुंजी तो नहीं आ गई:
  • Supabase service_role / sb_secret_ key
  • GitHub PAT (ghp_ / ghp_ / github_pat_)
  • Cloudflare API token
  • निजी .env फ़ाइलें

publishable key (sb_publishable_…) और Firebase Web API key — जानबूझकर सार्वजनिक
हैं, इसलिए वे OK हैं (और दस्तावेज़ में लिखे होने पर भी ठीक)।

चलाना:  python3 tools/scan-secrets.py
exit 0 = साफ़, exit 1 = कुछ मिला
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# (नाम, regex) — असली secret मानों के लिए
PATTERNS = [
    ("Supabase service_role (sb_secret_)", re.compile(r"sb_secret_[A-Za-z0-9_-]{20,}")),
    ("Supabase service_role (JWT)", re.compile(r"eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}")),
    ("GitHub PAT (ghp_/gho_/ghu_/ghs_)", re.compile(r"gh[pousr]_[A-Za-z0-9]{30,}")),
    ("GitHub PAT (github_pat_)", re.compile(r"github_pat_[A-Za-z0-9_]{50,}")),
    ("Cloudflare API token", re.compile(r"(?:v1\.0-)?[A-Za-z0-9_-]{40}(?=[\"']\s*$)")),
    ("Supabase PAT (sbp_)", re.compile(r"sbp_[A-Za-z0-9]{30,}")),
]

# ये फ़ाइलें repo में होनी ही नहीं चाहिए
FORBIDDEN_FILES = [
    "supabase/keepalive.env",
    "config.local.js",
    ".env",
]

SKIP_DIRS = {".git", "node_modules", "__pycache__", ".tmpzip", "dist", ".venv"}
TEXT_EXT = {".js", ".ts", ".html", ".css", ".json", ".md", ".txt", ".yml", ".yaml",
            ".py", ".sh", ".sql", ".env", ".example", ".webmanifest", ".toml", ""}


def is_texty(path):
    return os.path.splitext(path)[1].lower() in TEXT_EXT


def main():
    hits = []

    for rel in FORBIDDEN_FILES:
        if os.path.exists(os.path.join(ROOT, rel)):
            hits.append(("निजी फ़ाइल", rel, "यह फ़ाइल repo में नहीं होनी चाहिए"))

    for base, dirs, files in os.walk(ROOT):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for fn in files:
            full = os.path.join(base, fn)
            rel = os.path.relpath(full, ROOT)
            if rel in FORBIDDEN_FILES:
                continue
            if not is_texty(full):
                continue
            try:
                if os.path.getsize(full) > 3 * 1024 * 1024:
                    continue
                with open(full, encoding="utf-8", errors="ignore") as f:
                    text = f.read()
            except Exception:
                continue
            for name, rx in PATTERNS:
                for m in rx.finditer(text):
                    line = text[:m.start()].count("\n") + 1
                    hits.append((name, "%s:%d" % (rel, line), m.group(0)[:16] + "…"))

    if hits:
        print("❌ %d संदिग्ध secret मिले:\n" % len(hits))
        for name, where, preview in hits:
            print("   [%s]  %s  →  %s" % (name, where, preview))
        print("\nये हटाएँ (git rm --cached <file>) या .gitignore में डालें.")
        return 1

    print("✅ कोई निजी secret नहीं मिला — repo साफ़ है.")
    print("   (publishable Supabase key + Firebase Web key जानबूझकर सार्वजनिक हैं)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
