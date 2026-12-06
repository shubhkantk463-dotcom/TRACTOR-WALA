# =============================================================================
#  TRACTOR WALA — Supabase Keep-Alive (सेटअप गाइड)
# =============================================================================

**मकसद:** Supabase का फ्री प्रोजेक्ट 7 दिन तक पूरी तरह निष्क्रिय रहे तो
Supabase उसे अपने आप **PAUSE** कर देता है (डेटा मिटता नहीं — बस सर्वर बंद हो
जाता है और ऐप का डेटा दिखना बंद हो जाता है)। यह पिंग उसे जगाए रखता है।

---

## 🟢 जो अभी से चल रहा है (आपको कुछ नहीं करना)

| # | क्या | कहाँ | कितनी बार |
|---|------|------|-----------|
| 1 | **pg_cron हार्टबीट** | Supabase के अंदर (सर्वर-साइड) | **रोज़ 02:17 UTC** |
| 2 | **ऐप-साइड हार्टबीट** | ऐप खुलते ही | हर **6 घंटे** में |
| 3 | **शेड्यूलर चेक** | यह एजेंट (cron task) | हर **3 दिन** |

तीनों में से कोई एक भी चलता रहे → प्रोजेक्ट कभी PAUSE नहीं होगा।
(1 और 2 पहले से चल रहे हैं — 3 Dec, 4 Dec को रात 2:17 पर क्रॉन ने लॉग लिखा है,
पक्का सबूत।)

### ऐप में कहाँ देखें
ऐप → **बैकअप → "डेटा कहाँ सेव है"** → "7-दिन पॉज़ सुरक्षा"
या ऐप → **सेटिंग्स → लॉग** → "सर्वर की सेहत" कार्ड → "अभी जाँचें" बटन।

---

## 📁 फ़ाइलें (इनका क्या काम है)

| फ़ाइल | काम |
|-------|------|
| `supabase/keepalive.py` | मुख्य स्क्रिप्ट (Python, कोई extra library नहीं चाहिए) |
| `supabase/keepalive.sh` | वही काम curl से (पुराने सिस्टम/क्रॉन के लिए) |
| `supabase/keepalive.env` | आपकी URL + key (लोकल, `.gitignore` में है) |
| `supabase/keepalive.env.example` | खाली टेम्पलेट (दूसरों को दें) |
| `supabase/keepalive.log` | हर पिंग की लाइन (ऑटो बनती है) |
| `supabase/keepalive.sql` | **वैकल्पिक** — SQL Editor में चलाने के लिए (6 घंटे का सर्वर-साइट क्रॉन) |
| `.github/workflows/keepalive.yml` | GitHub Actions वाला विकल्प (repo हो तो) |

---

## 🚀 खुद चलाना हो तो (एक बार)

```bash
cd /workspace
python3 supabase/keepalive.py --deep      # सबसे बढ़िया — आख़िरी गतिविधि भी बताता है
python3 supabase/keepalive.py --json      # मशीन-रीडेबल आउटपुट
bash supabase/keepalive.sh                 # curl वाला वर्ज़न
```

### आउटपुट कैसा दिखेगा
```
OK | TRACTOR WALA | HTTP 200 | 331 ms
   सर्वर ज़िंदा है ✅
   आख़िरी गतिविधि: 2026-12-04T02:17:00+00:00 (1.2 घंटे पहले) — ठीक है
```

### एरर का मतलब (exit code के साथ)

| एरर | exit | क्या करें |
|------|------|-----------|
| `OK` | 0 | कुछ नहीं — सब ठीक |
| `PAUSED` | 1 | **Supabase Dashboard → Project → Resume** दबाएँ |
| `KEY_BAD` | 2 | Dashboard → Project Settings → API → anon public key दोबारा देखें |
| `NETWORK` | 3 | इंटरनेट/नेटवर्क — अगली बार अपने आप ठीक हो जाएगा |
| `OTHER` | 4 | `supabase/keepalive.log` देखें |

---

## ⏰ अपनी मशीन का crontab (वैकल्पिक)

```bash
crontab -e
```
और यह लाइन डालें (हर 3 दिन, सुबह 6:10):

```
10 6 1-31/3 * * /usr/bin/python3 /पाथ/टू/supabase/keepalive.py >> /पाथ/टू/supabase/keepalive.log 2>&1
```

> `1-31/3` का मतलब: महीने की 1, 4, 7, 10 … 31 तारीख़ — यानी कभी भी **3 दिन से
> ज़्यादा** गैप नहीं होता (महीने के आख़िर में 31 → 1 का गैप 1 दिन ही रहता है,
> इसलिए कोई दिन छूटता नहीं)।

---

## 🐙 GitHub Actions (अगर repo हो तो)

1. यह फ़ाइल रखें: `.github/workflows/keepalive.yml`
2. **Settings → Secrets and variables → Actions → New repository secret** में डालें:
   - `SUPABASE_URL` = `https://kmzgjgnkdzedfnlotlzz.supabase.co`
   - `SUPABASE_ANON_KEY` = आपका anon key
3. बस। हर 3 दिन अपने आप चलेगा; प्रोजेक्ट PAUSED हो तो run लाल दिखेगा।

---

## 🔐 Key की सुरक्षा — यह ज़रूर पढ़ें

### सही समझ
Supabase में दो तरह की key होती हैं:

| key | कहाँ दिखती है | सुरक्षा |
|-----|---------------|--------|
| **anon / publishable** (`sb_publishable_…`) | ब्राउज़र के JS में — हमारे ऐप में भी | **सार्वजनिक होने के लिए बनी है** — यह ऐप की JS फ़ाइल में पहले से है, कोई चोरी नहीं हुई |
| **service_role** (`sb_secret_…` या पुराना JWT) | सिर्फ़ सर्वर पर | ⚠️ **कभी नहीं** — यह ब्राउज़र में, GitHub में, chat में, स्क्रीनशॉट में नहीं |

### सुरक्षा के नियम
1. **service_role key कभी भी सार्वजनिक जगह न डालें।** उससे पूरा डेटा पढ़ा/लिखा/मिटाया जा सकता है।
2. **repo सार्वजनिक हो तो** key को `.env` / `*.env` में रखें और `.gitignore` में
   `*.env` डालें (हमने `.gitignore` में यह पहले से डाल दिया है)।
   GitHub पर तो **Settings → Secrets** का इस्तेमाल करें — वह एन्क्रिप्टेड रहता है।
3. हमारे `keepalive.py` में key पढ़ने का क्रम है:
   **भरा हुआ environment variable → `keepalive.env` फ़ाइल → अंदर का default**।
   सबसे सुरक्षित तरीका: environment variable (सिस्टम के secret store में)।
4. **शेयर करते समय** zip/tar बनाने से पहले `keepalive.env`, `keepalive.log`
   और `node_modules` हटा दें। (हमारी `TRACTOR-WALA-Vercel-Netlify.zip` में
   ये नहीं हैं — वहाँ सिर्फ़ सार्वजनिक फ़ाइलें हैं।)
5. anon key घुमाई है तो बदलने का तरीका: Dashboard → Project Settings → API →
   anon key → Reset। ऐप में फिर नई key डालनी होगी (`js/sync.js` में
   `DEFAULT_CFG.supabase.key` और `deploy/entry.html` में `CFG.key`)।

> 💡 असली लॉक के लिए (RLS + OTP) चाहिए तो वह अलग काम है — अभी anon key से
> सारा डेटा पढ़ा जा सकता है। पूछें तो वह भी सेटअप कर दूँगा।

---

## 🧪 खुद जाँच (बिना कुछ बदले)

```bash
cd /workspace
python3 supabase/keepalive.py --deep; echo "exit=$?"

# ग़लत key डालकर एरर देखो (असली डेटा नहीं टिकेगा)
python3 supabase/keepalive.py --key sb_publishable_WRONG; echo "exit=$?"

# नेटवर्क/टाइमआउट देखो
python3 supabase/keepalive.py --url https://kuch-galat.supabase.co; echo "exit=$?"
```
