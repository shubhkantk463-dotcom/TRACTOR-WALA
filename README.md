# TRACTOR WALA 🚜 — बिहार का डिजिटल ट्रैक्टर बही-खाता

> **Digital tractor ledger / khata for Bihar & UP** — voice-first, offline-first, WhatsApp रसीद, seasonal P&L, diesel और ड्राइवर की पगार।
> अपनी **Gmail** से अपना **Supabase** बनाकर चलाओ — डेटा हमेशा **आपके अपने अकाउंट** में रहेगा।

[![Live](https://img.shields.io/badge/live-GitHub%20Pages-2ea44f?style=flat-square)](https://shubhkantk463-dotcom.github.io/TRACTOR-WALA/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)

**खोज के शब्द / Search keywords:** tractor ledger · tractor khata · ट्रैक्टर बही · ट्रैक्टर खाता · tractor billing app · tractor rent ledger Bihar · किसान हिसाब · khata ledger app · Hindi ledger app · Bhojpuri ledger · diesel & driver salary app · offline first billing PWA · WhatsApp रसीद · tractor hire accounting

---

## ✨ क्या-क्या है (Features)

| | |
|---|---|
| 📅 **क्रॉनोलॉजिकल डायरी** | हर काम की एंट्री तारीख़+समय के साथ, पुराना-पहले क्रम में |
| 🧾 **किसान खाता** | एक नाम = एक प्रोफ़ाइल · बकाया · जमा · "हिसाब पूरा ✅" |
| 🗣️ **बोलकर एंट्री** | पापा के पन्ने (entry.html) पर 🎤 — हिंदी में बोलकर माप/काम/खेत भरें, PIN से सुरक्षित |
| 🧮 **टीना-आधारित हिसाब** | माप × दर = बिल, FIFO कैरी-फ़ॉरवर्ड, सीज़न-वार P&L |
| ⛽ **डीज़ल** | हर एंट्री पर डीज़ल, सीज़न का कुल डीज़ल खर्च |
| 👨‍✈️ **ड्राइवर** | फ़िक्स पगार, हाज़िरी, शाम की ताली, "पूरा हिसाब" मोडल |
| 🏷️ **सीज़न** | गेहूँ / धान / सब्ज़ी — हर सीज़न का अलग हिसाब + मुनाफ़ा-घाटा |
| 📲 **WhatsApp रसीद** | फ़र्दे/रसीद का इमेज़ → WhatsApp पर भेजें |
| 📱 **ऑफ़लाइन-फ़र्स्ट PWA** | इंटरनेट गए बिना भी चलता है, फिर सिंक हो जाता है |
| 🔒 **PIN + एन्क्रिप्टेड वॉल्ट** | पापा का पन्ना 6 अंक के PIN से; Firebase वॉल्ट एन्क्रिप्टेड |
| 🗄️ **डेटा कभी नहीं मिटता** | "डिलीट" = आर्काइव; वापस लाने का विकल्प हमेशा मौजूद |
| 📊 **मास्टर CSV** | किसान + काम + भुगतान — एक फ़ाइल, Excel/LibreOffice में खुलती है |
| 🔐 **निजी परिवार मोड** | Gmail से लॉगिन — 10-15 लोग, एक हिसाब, बाहर वालों को कुछ नहीं दिखे |

---

## 🚀 खुद अपना Supabase बनाओ (अपनी Gmail से) — 10 मिनट

**यही सबसे ज़रूरी हिस्सा है।** कोई भी — आप हो या कोई और — अपनी Gmail से Supabase खोलकर अपना खाता बना सकता है। डेटा **आपके** Supabase project में रहेगा; यह repo सिर्फ़ कोड है।

👉 **पूरी स्टेप-बाय-स्टेप गाइड:** [SUPABASE-SELF-SETUP.md](SUPABASE-SELF-SETUP.md)

संक्षेप में:

1. [supabase.com](https://supabase.com) खोलें → **अपनी Gmail** से sign up (या GitHub से)
2. **New project** → नाम डालें, database password याद रखें, region चुनें, plan **Free**
3. **SQL Editor** → **supabase/schema.sql** की पूरी फ़ाइल चिपकाकर **Run** (17 टेबल + RLS बन जाती है)
4. **Project Settings → API** → *Project URL* + *Publishable key* (sb_publishable_…) कॉपी करें
5. **config.js** में ये दो लाइनें भरें:

```js
supabase: {
  url: 'https://आपका-प्रोजेक्ट.supabase.co',
  anonKey: 'sb_publishable_आपकी-कुंजी'
}
```

6. ऐप खोलें — आपका हिसाब आपके अकाउंट में सेव होने लगेगा ✅

> 🔐 कभी **service_role** key / PAT / database password को config.js में या किसी भी public repo में न डालें। सिर्फ़ **publishable** key ही सार्वजनिक हो सकती है (वैसा ही बनाया गया है)।


---

## 👨‍👩‍👧‍👦 निजी परिवार मोड (10-15 लोग, Gmail से लॉगिन)

**हिसाब सार्वजनिक नहीं होना चाहिए** — तो यह मोड चालू करें:

| |
|---|---|
| 🔑 **लॉगिन** | हर किसी को पहले अपने **Gmail** से लॉगिन करना होगा |
| 🚪 **RLS** | anon (बिना लॉगिन) को कुछ नहीं दिखता — सिर्फ़ बुलाए हुए सदस्य |
| ➕ **बुलाना** | सेटिंग्स → परिवार → Gmail डालकर "बुलाएँ" → वो पहली बार लॉगिन करते ही जुड़ जाए |
| 🔑 **पहुँच कोड** | चाहें तो family_code सेट करके एक और परत लगा सकते हैं |
| 👴 **पापा का पन्ना** | वैसा ही चलता है (PIN) |

👉 **पूरी गाइड:** [SUPABASE-FAMILY-SETUP.md](SUPABASE-FAMILY-SETUP.md)

चालू करने के लिए बस दो काम:

1. Supabase → SQL Editor → `supabase/private-mode.sql` चलाएँ (अपना Gmail पहले डालें)
2. `config.js` में `requireLogin: true`

---

## 🚚 डेटा एक जगह से दूसरी जगह ले जाएँ (माइग्रेशन)

~~~bash
# पुराने प्रोजेक्ट का डेटा निकालो (JSON + हर टेबल का CSV)
python3 tools/export-project.py --out data-export.zip

# नए प्रोजेक्ट में उठाओ (पहले --dry-run ज़रूर)
python3 tools/migrate.py --from-json data-export.zip --to-url https://xxxx.supabase.co --to-key sb_publishable_... --dry-run
python3 tools/migrate.py --from-json data-export.zip --to-url https://xxxx.supabase.co --to-key sb_publishable_...
~~~

ID सहित सारी पंक्तियाँ जाती हैं, और घर (household) का ID भी मिला दिया जाता है ताकि RLS उन्हें दिखाए।
---

## 🌐 लाइव (Live) — खुद देख लो

| कहाँ | लिंक |
|---|---|
| **मुख्य ऐप** (GitHub Pages) | https://shubhkantk463-dotcom.github.io/TRACTOR-WALA/ |
| **पापा का एंट्री पन्ना** (PIN सुरक्षित) | https://shubhkantk463-dotcom.github.io/TRACTOR-WALA/entry.html |
| **सर्वर जाँच पन्ना** | https://shubhkantk463-dotcom.github.io/TRACTOR-WALA/edge-check.html |
| **दूसरा लाइव mirror** | https://i6gp8yfbsf1q7.space.mcode.io/ |

ऐप में कोई लॉगिन/कनेक्ट-स्क्रीन नहीं है — सिंक अपने आप चलता है।

---

## 🏗️ Repo की बनावट (Structure)

```
src/                     असली स्रोत (index.html + css + js)
  index.html             ऐप की हड्डी (HTML)
  css/styles.css         पेपर-बही वाली थीम
  js/db.js               लोकल डेटा-मॉडल + सेव + exportJSON/exportCSV
  js/sync.js             Supabase + Firebase सिंक
  js/views*.js           स्क्रीन (डायरी, किसान खाता, ड्राइवर, सेटिंग…)
  js/voice.js            हिंदी बोलकर एंट्री
  js/slip.js             कैनवास रसीद/फ़र्दा
tools/build.py           src/ → रूट index.html (single-file build)
tools/test/              प्लेराइट टेस्ट (66+ जाँच + लॉगिन-गेट 18)
tools/export-project.py   प्रोजेक्ट का डेटा निकालो (JSON + CSV)
tools/migrate.py          डेटा एक प्रोजेक्ट से दूसरे में ले जाओ
tools/deploy-cloudflare.py  Cloudflare Pages Direct Upload
supabase/                schema.sql, RLS, pg_cron, Edge Functions, keepalive
config.js                ← अपनी Supabase/Firebase यहाँ डालें
```

**Build:** python3 tools/build.py — src/ को जोड़कर एक index.html बनाता है (Cloudflare/GitHub Pages को build command चाहिए ही नहीं)।

---

## 🚀 Deploy कैसे करें (अपने खाते में)

| तरीका | काम |
|---|---|
| **GitHub Pages** (सबसे आसान) | **Settings → Pages → Deploy from a branch → main → /** → Save (3 क्लिक, बिना code लिखे) ✅ — पूरी गाइड: [GITHUB-PAGES-SETUP.md](GITHUB-PAGES-SETUP.md) |
| **Cloudflare Pages** (*.pages.dev*) | Dashboard → Pages → Connect to Git → repo **TRACTOR-WALA** चुनो → Build command **खाली** → Output directory **/** → Save and Deploy। पूरी गाइड: [CLOUDFLARE-SETUP.md](CLOUDFLARE-SETUP.md) |
| **Vercel / Netlify** | इस repo का zip (TRACTOR-WALA-Vercel-Netlify.zip) सीधे अपलोड करो — कोई build नहीं चाहिए |

---

## 🗄️ डेटा कहाँ रहता है

- **Supabase (Postgres)** — असली हिसाब: farmers, fields, entries, payments, openings, drivers, attendance, diesel, maintenance, salaryPayments, bookings, settings, rates, seasons (+ 4 views, RLS, Realtime, Storage, pg_cron)
- **Firebase Realtime DB** — एन्क्रिप्टेड ऑफ़लाइन वॉल्ट + फ़ोटो + लॉगिन
- दोनों का सर्वर आपका अपना होता है — कोई third-party डेटा स्टोर नहीं

**बैकअप:** ऐप में सेटिंग्स → "बैकअप बनाओ" → एक JSON फ़ाइल (फ़ोन/लैप्टॉप में) + सर्वर पर पुश।

---

## ✅ टेस्ट

```bash
python3 tools/test/round2_test.py     # 66 जाँच
python3 tools/test/all.py             # पूरा सूट
python3 tools/test/edge_shape.py      # Edge Function सुरक्षा-आकार (28/28)
python3 tools/scan-secrets.py         # रिपॉ में कोई private secret नहीं ✅
```

---

## 📄 लाइसेंस

MIT — [LICENSE](LICENSE)। कोड लेकर अपना हिसाब बनाना पूरी तरह आज़ाद है।
config.js में सिर्फ़ **publishable** key होती है — अपनी key डालोगे तो तुम्हारा डेटा तुम्हारा।

---

**बनाया गया बिहार के ट्रैक्टर मालिकों के लिए — हिंदी में, आसान भाषा में, बिना किसी ट्रेनिंग के।** 🚜