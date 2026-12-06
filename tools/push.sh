#!/usr/bin/env bash
# =============================================================================
#  TRACTOR WALA — एक कमांड में GitHub पुश
# =============================================================================
#  यह स्क्रिप्ट:
#    1) अगर repo नहीं है → GitHub API से बना देगा (public)
#    2) remote जोड़ेगा
#    3) main ब्रांच पर push करेगा
#    4) Cloudflare Pages अपने आप deploy हो जाएगा
#
#  टोकन कैसे दें (कोई एक तरीका):
#    A) environment variable:
#         export GITHUB_TOKEN=ghp_xxxxxxxx
#         ./tools/push.sh
#    B) यहाँ डालकर (फिर यह फ़ाइल git से हटा देना):
#         echo "GITHUB_TOKEN=ghp_xxx" > ~/.tw_github_token
#
#  टोकन को कभी repo में commit न करें!
# =============================================================================
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

REPO_NAME="${REPO_NAME:-tractor-wala-web}"
DESCRIPTION="TRACTOR WALA — बिहार का डिजिटल ट्रैक्टर बही-खाता (static · Cloudflare Pages)"

# ---- टोकन ढूँढो ----
# 1) gh CLI से logged-in? (device-flow / gh auth login के बाद अपने आप मिल जाता है)
TOKEN=""
if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
  TOKEN="$(gh auth token 2>/dev/null | head -1)"
  [ -n "$TOKEN" ] && echo "→ gh CLI से टोकन मिल गया"
fi
# 2) environment variable
if [ -z "$TOKEN" ]; then
  TOKEN="${GITHUB_TOKEN:-}"
fi
# 3) निजी फ़ाइल
if [ -z "$TOKEN" ] && [ -f "$HOME/.tw_github_token" ]; then
  TOKEN="$(sed -n 's/^GITHUB_TOKEN=//p' "$HOME/.tw_github_token" | head -1)"
fi
if [ -z "$TOKEN" ]; then
  echo "❌ GitHub टोकन नहीं मिला।"
  echo "   gh auth login --web        # एक बार — फिर यह स्क्रिप्ट अपने आप चलेगी"
  echo "   या export GITHUB_TOKEN=ghp_xxxxxxxx"
  exit 2
fi

AUTH="Authorization: Bearer $TOKEN"
API="https://api.github.com"

# ---- 1) repo है या नहीं ----
echo "→ GitHub पर '$REPO_NAME' देख रहे हैं…"
CODE=$(curl -s -o /tmp/_repo.json -w '%{http_code}' "$API/repos/$REPO_NAME" -H "$AUTH" -H "Accept: application/vnd.github+json")
if [ "$CODE" = "200" ]; then
  echo "   ✓ पहले से मौजूद है — अपडेट कर रहे हैं"
else
  echo "→ नया repo बना रहे हैं…"
  CODE=$(curl -s -o /tmp/_new.json -w '%{http_code}' -X POST "$API/user/repos"     -H "$AUTH" -H "Accept: application/vnd.github+json" -H "Content-Type: application/json" \
    -d "{\"name\":\"$REPO_NAME\",\"description\":\"$DESCRIPTION\",\"private\":false,\"auto_init\":false}")
  if [ "$CODE" != "201" ]; then
    echo "❌ repo नहीं बना ($(cat /tmp/_new.json | head -c 300))"
    exit 1
  fi
  echo "   ✓ बन गया"
fi

USER=$(curl -s "$API/user" -H "$AUTH" -H "Accept: application/vnd.github+json" | sed -n 's/.*"login": *"\([^"]*\)".*/\1/p' | head -1)
REMOTE="https://github.com/$USER/$REPO_NAME.git"
echo "   → $REMOTE"

# ---- 2) remote ----
git remote remove origin 2>/dev/null
git remote add origin "$REMOTE"

# ---- 3) commit + push ----
git add -A
if git diff --cached --quiet; then
  echo "→ नया कुछ नहीं (सब commit हो चुका है)"
else
  git commit -q -m "feat: TRACTOR WALA — एक फ़ोल्डर वाला किसान खाता, पापा का एंट्री पन्ना, Cloudflare Pages सेटअप"
  echo "   ✓ commit हो गया"
fi
git branch -M main
git push -u origin main
echo
echo "✅ पुश हो गया → $REMOTE"
echo "   Cloudflare Pages अब अपने आप deploy करेगा."
