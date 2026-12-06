#!/usr/bin/env bash
# =============================================================================
#  TRACTOR WALA — Supabase Keep-Alive (curl वाला हल्का वर्ज़न)
# =============================================================================
#  सर्वर पर एक छोटी सी रीड (सिर्फ़ हेडर — बॉडी 0 बाइट):
#      HEAD /rest/v1/tw_farmers?select=id&limit=1
#  कोई डेटा नहीं लिखा जाता, कोई पंक्ति नहीं जोड़ी जाती।
#
#  क्रॉन (हर 3 दिन, सुबह 6 बजे):
#      0 6 1-31/3 * *  /bin/bash /path/to/supabase/keepalive.sh >> /path/to/keepalive.log 2>&1
#
#  exit 0 = ज़िंदा | 1 = PAUSED | 2 = key गड़बड़ | 3 = नेटवर्क | 4 = कुछ और
# =============================================================================
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# 1) .env फ़ाइल से पढ़ो (अगर हो)
if [ -f "$HERE/keepalive.env" ]; then
  set -a; . "$HERE/keepalive.env"; set +a
fi

URL="${SUPABASE_URL:-https://kmzgjgnkdzedfnlotlzz.supabase.co}"
KEY="${SUPABASE_ANON_KEY:-sb_publishable_KLDAPB5LQ40rnNUYa7vrVA_ZdfV5xxX}"
TABLE="${PING_TABLE:-tw_farmers}"
LOG="${KEEPALIVE_LOG:-$HERE/keepalive.log}"

TS="$(date '+%Y-%m-%d %H:%M:%S')"

if [ -z "$KEY" ]; then
  echo "[$TS] ERROR key नहीं मिला"
  exit 4
fi

OUT="$(curl -sS -I -o /dev/null \
        -w '%{http_code} %{time_total}' \
        --max-time 25 \
        "$URL/rest/v1/$TABLE?select=id&limit=1" \
        -H "apikey: $KEY" -H "Authorization: Bearer $KEY" 2>&1)"

CODE="$(echo "$OUT" | awk '{print $1}')"
TIME="$(echo "$OUT" | awk '{print $2}')"
MS="$(awk -v t="$TIME" 'BEGIN{printf "%d", (t||0)*1000}')"

case "$CODE" in
  200|204)
    MSG="सर्वर ज़िंदा है ✅"
    RC_OUT=0 ;;
  401|403)
    MSG="key/परमिशन की गड़बड़ी 🔑 — anon key दोबारा जाँचें"
    RC_OUT=2 ;;
  404)
    MSG="टेबल नहीं मिली (schema.sql नहीं चला) — पर सर्वर ज़िंदा है"
    RC_OUT=4 ;;
  522|523|524|503|504|502)
    MSG="प्रोजेक्ट PAUSED है 😴 — Supabase डैशबोर्ड → Resume दबाएँ"
    RC_OUT=1 ;;
  000|"")
    MSG="नेटवर्क/टाइमआउट 🌐 — इंटरनेट देखें"
    RC_OUT=3 ;;
  *)
    MSG="कुछ और — HTTP $CODE"
    RC_OUT=4 ;;
esac

LINE="[$TS] HTTP=$CODE ms=$MS $MSG"
echo "$LINE" >> "$LOG"
echo "$LINE"

exit $RC_OUT
