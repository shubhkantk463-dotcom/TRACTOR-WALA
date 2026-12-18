# 🛒 TRACTOR WALA — खरीदार के लिए पूरी गाइड

> **बिहार का डिजिटल ट्रैक्टर बही-खाता** — हिंदी में बोलकर एंट्री, किसान खाता, टीना-आधारित हिसाब,
> सीज़न P&L, WhatsApp रसीद, ऑफ़लाइन-फ़र्स्ट PWA और निजी परिवार मोड।
> डेटा **आपके** अपने Supabase में रहता है — आप किसी के सर्वर पर निर्भर नहीं।

---

## 1️⃣ आपको क्या मिला

| फ़ोल्डर/फ़ाइल | क्या है |
|---|---|
| `index.html` | पूरा ऐप (एक ही फ़ाइल — कुछ अलग से बनाना नहीं) |
| `entry.html` | पापा का एंट्री पन्ना (PIN से सुरक्षित, बोलकर एंट्री) |
| `edge-check.html` | सर्वर जाँच पन्ना |
| `config.js` | एक ही जगह — Supabase/Firebase की key यहाँ |
| `src/` | असली स्रोत (HTML + CSS + JS) — बदलाव करने लायक |
| `tools/build.py` | `src/` से `index.html` बनाता है (Python 3, कोई npm नहीं) |
| `tools/export-project.py`, `tools/migrate.py` | डेटा निकालना / दूसरे प्रोजेक्ट में ले जाना |
| `supabase/schema.sql` | पूरा डेटाबेस (17 टेबल + RLS + व्यू + cron) |
| `supabase/private-mode.sql` | निजी परिवार मोड (Gmail लॉगिन, anon बंद) |
| `supabase/SETUP-ONE-PASTE.sql` | नमूना डेटा साफ़ + निजी मोड (एक पेस्ट) |
| `supabase/functions/` | Edge Function (पापा के पन्ने का सर्वर) |
| `tools/test/` | 6 टेस्ट सूट (100+ जाँच) |
| `sw.js`, `manifest.webmanifest` | PWA (ऑफ़लाइन + फ़ोन में इंस्टॉल) |

---

## 2️⃣ 10 मिनट में अपना ऐप चलाएँ

1. **[supabase.com](https://supabase.com)** → अपनी **Gmail** से sign up → **New project**
   (plan **Free**, database password याद रखें, region चुनें)।
2. **SQL Editor → New query** → इस repo की `supabase/schema.sql` **पूरी** फ़ाइल पेस्ट → **Run**.
   (17 टेबल, RLS, व्यू, रात का cron — सब बन जाते हैं।)
3. **Project Settings → API** → **Project URL** + **Publishable key** (`sb_publishable_…`) कॉपी करें।
4. `config.js` में ये दो लाइनें भरें:

```js
supabase: {
  url: 'https://आपका-प्रोजेक्ट.supabase.co',
  anonKey: 'sb_publishable_आपकी-कुंजी'
}
```

5. `index.html` खोलकर देख लें — हिसाब आपका सेव होने लगेगा ✅

> 🔐 `service_role` key, PAT या database password कभी `config.js` में या public repo में न डालें।
> सिर्फ़ **publishable** key सार्वजनिक हो सकती है (वैसा ही बनाया गया है)।

---

## 3️⃣ Firebase (एन्क्रिप्टेड वॉल्ट — वैकल्पिक लेकिन बढ़िया)

Firebase पर ऐप का **एन्क्रिप्टेड बैकअप** रहता है (फ़ोन के बाहर भी सुरक्षित)।

1. [console.firebase.google.com](https://console.firebase.google.com) → नया project → **Realtime Database** बनाएँ।
2. **Project Settings → Web API Key** + `databaseURL` कॉपी करें → `config.js` के `firebase` हिस्से में डालें।
   `authDomain` भी भर दें: `आपका-प्रोजेक्ट-ID.firebaseapp.com` (Google लॉगिन के लिए)।
3. Firebase → Authentication → **Email/Password** चालू करें (ऐप अपना वॉल्ट ईमेल-पासवर्ड से बनाता है)।
4. **Google से लॉगिन** चाहिए (एक क्लिक, बिना पासवर्ड) तो:
   - Authentication → **Sign-in method** → **Google** → **Enable**
   - Authentication → **Settings** → **Authorized domains** → **Add domain** → अपनी साइट का डोमेन
     (`example.pages.dev` / `user.github.io` / अपना डोमेन)
   ℹ️ डोमेन न जोड़ने पर ऐप हिंदी में "unauthorized-domain" बता देगा। ईमेल-पासवर्ड वाले वॉल्ट के लिए यह ज़रूरी नहीं।
5. ऐप में **बैकअप → "Google से जोड़ें"** (या सेटिंग्स → Firebase कार्ड) दबाएँ।
6. Realtime Database के Rules में `auth != null` रखें (डिफ़ॉल्ट ही ऐसा है) — बिना लॉगिन कोई न पढ़ सके।

Firebase बंद रहा तो भी ऐप चलता है — सिर्फ़ सर्वर-सिंक Supabase से होगा।

---

## 4️⃣ पापा का एंट्री पन्ना (Edge Function)

`entry.html` (बोलकर एंट्री) सर्वर पर लिखने के लिए **Edge Function** इस्तेमाल करता है — PIN से सुरक्षित।

1. Supabase → **Edge Functions** → **Deploy with GitHub** या `supabase/functions/smooth-function` से deploy।
2. Function के **Secrets** में `SUPABASE_SERVICE_ROLE_KEY` डालें (वरना PIN के बावजूद लिखा नहीं जाएगा)।
3. `config.js`/ऐप में function का नाम डालें (डिफ़ॉल्ट `smooth-responder`).
4. **एंट्री पन्ने का PIN** ऐप के **बैकअप → एंट्री पन्ने का PIN** से बदलें (सिर्फ़ hash सर्वर पर जाता है)।
5. ⚠️ **पुराना बिना-PIN वाला function हटा दें** (Edge Functions → Delete) — वरना कोई भी बिना PIN एंट्री डाल सकता है।

---

## 5️⃣ अपना नाम/ब्रांड लगाना (5 मिनट)

| क्या | कहाँ |
|---|---|
| ऐप का नाम, मालिक का नाम | `src/index.html` (title, हेडर) और `config.js` → `settings.owner` |
| सर्वर की key | `config.js` |
| आइकन/लोगो | `assets/icon.svg`, `assets/tractor-logo.svg` |
| रंग/थीम | `src/css/styles.css` (ऊपर `:root` में रंग) |
| PWA नाम | `manifest.webmanifest` |
| नया build बनाना | `python3 tools/build.py` → root `index.html` |

> बदलाव के बाद `python3 tools/build.py` ज़रूर चलाएँ (deploy होने वाली फ़ाइल `index.html` ही है)।

---

## 6️⃣ Deploy करें (अपने होस्ट पर)

| होस्ट | कैसे |
|---|---|
| **GitHub Pages** | repo push → Settings → Pages → Deploy from branch → `main` → `/` |
| **Cloudflare Pages** | Pages → Create → Connect to Git → Build command **खाली** → Output `/` |
| **Netlify / Vercel** | Build command खाली, Publish directory `/` |

हर जगर यही चाहिए: **कोई build command नहीं, output = `/`** (क्योंकि `index.html` पहले से बना हुआ है)।
गाइड: [GITHUB-PAGES-SETUP.md](GITHUB-PAGES-SETUP.md) · [CLOUDFLARE-SETUP.md](CLOUDFLARE-SETUP.md)

---

## 7️⃣ निजी परिवार मोड (चाहें तो)

10-15 लोग, सब अपने Gmail से लॉगिन, डेटा बाहर वालों को न दिखे।

1. Supabase → SQL Editor → `supabase/private-mode.sql` → सबसे ऊपर `OWNER_EMAIL_YAHAN_DALEN` की जगह **अपना Gmail** → Run
2. Auth → **URL Configuration** → Site URL + Redirect URLs में अपनी साइट डालें
3. ऐप में: सेटिंग्स → **परिवार** → Gmail डालकर "बुलाएँ"

ऐप खुद सर्वर से पूछ लेता है (config बदलने की ज़रूरत नहीं)। गाइड: [SUPABASE-FAMILY-SETUP.md](SUPABASE-FAMILY-SETUP.md)

---

## 8️⃣ नमूना डेटा हटाना (बेचने/नए ग्राहक के लिए)

- **सर्वर का नमूना डेटा:** `supabase/SETUP-ONE-PASTE.sql` (पहले बैकअप टेबल में पार्क करता है, फिर हटाता है)।
- **फ़ोन का डेटा:** ऐप → **बैकअप** → "नया खाता शुरू करो" → "HÀNA" लिखकर पक्का करें।
- रेट कार्ड, सीज़न और PIN बने रहते हैं ✅

---

## 9️⃣ रोज़ का इस्तेमाल (छोटा-सा जानकारी)

| काम | कैसे |
|---|---|
| एंट्री | 🎤 माइक बटन — हिंदी में बोलिए ("रामजी यादव का जीनपुर टोला दस टीना जुताई दर सौ रुपया") |
| एंट्री (लिखकर) | **नया काम** → किसान, खेत, काम, माप, दर |
| किसान का हिसाब | **खाता** → किसान के कार्ड पर क्लिक → पूरा खाता, WhatsApp रसीद, प्रिंट |
| हिसाब पूरा हुआ? | खाते में **"हिसाब क्लियर करो"** → खाता + खेत क्लियर (वापस भी ला सकते हैं) |
| रसीद/फ़र्दा | किसी एंट्री के सामने **रसीद** → PNG → WhatsApp |
| बैकअप | **बैकअप** → "बैकअप बनाओ" (JSON + CSV + सर्वर) |
| दूसरा फ़ोन | **बैकअप** → "सिंक कोड" (वही code दूसरे फ़ोन में) |

---

## 🔐 सुरक्षा (जो पहले से बनी हुई है)

- **PIN से सुरक्षित एंट्री पन्ना** — 4-8 अंक, सिर्फ़ hash सर्वर पर
- **PIN brute-force रोक** — 5 ग़लती → 10 मिनट ब्लॉक
- **RLS** — anon (बिना लॉगिन) को सार्वजनिक मोड में भी सिर्फ़ डिफ़ॉल्ट घर का डेटा
- **निजी मोड में** — anon को एक भी पंक्ति नहीं, व्यू/RPC/grant सब बंद
- **आर्काइव वापस लाया जा सकता है** — "हिसाब क्लियर" में कुछ मिटता नहीं; "हमेशा मिटाएँ" में किसान + linked डेटा हटता है और delete marker sync होता है
- **कोई निजी key repo में नहीं** — सिर्फ़ publishable keys

---

## 🧪 टेस्ट (चाहें तो चलाकर देखें)

```bash
python3 -m http.server 8899 --directory .
python3 tools/test/round2_test.py        # 66 जाँच
python3 tools/test/view_sweep_test.py    # हर व्यू + असली डेटा
python3 tools/test/clear_account_test.py # हिसाब क्लियर
python3 tools/test/auth_gate_test.py     # निजी मोड
python3 tools/test/private_sync_test.py  # JWT + सिंक
python3 tools/test/live_pages_test.py    # लाइव साइट
```

---

## ❓ अक्सर पूछे जाने वाले सवाल

**Q: क्या ऐप इंटरनेट के बिना चलेगा?** हाँ — PWA + service worker (नेटवर्क गया तो ताज़ा, नहीं तो कैश)।
हिसाब फ़ोन में localStorage में रहता है, सिंक बाद में हो जाता है।

**Q: डेटा कहाँ है?** आपके Supabase project + आपके Firebase vault में। किसी और के सर्वर पर नहीं।

**Q: किसी ने डेटा हटा दिया तो?** "हिसाब क्लियर" सिर्फ़ आर्काइव करता है और वापस लाया जा सकता है। "हमेशा मिटाएँ" में `HÀNA`/`HANA` लिखकर पुष्टि करनी होती है; किसान और linked हिसाब हटकर delete marker सिंक होता है, इसलिए यह undo नहीं होता।

**Q: पैसे का लेन-देन कैसे दिखेगा?** मास्टर CSV (किसान + काम + भुगतान) — Excel/LibreOffice में सीधे खुल जाती है।

**Q: लाइसेंस?** MIT — बेच सकते हैं, बदल सकते हैं, अपना नाम लगा सकते हैं।

---

📞 **सहायता:** repo के issues, या सीधे बेचने वाले से पूछ लें।
