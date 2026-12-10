# 🧩 खुद अपना Supabase बनाओ (अपनी Gmail से)

**इस guide का मक़सद:** कोई भी व्यक्ति — आप हो या कोई और — अपनी **Gmail** से Supabase खोलकर **अपना खाता** बना सके, और ऐप का डेटा **उसी अकाउंट** में रहे। इस repo में किसी और का डेटा नहीं है।

> ⏱️ कुल समय: **10–15 मिनट** · 💰 लागत: **₹0** (Free plan)

---

## 0. पहले समझ लो — डेटा कहाँ जाएगा?

| चीज़ | कहाँ रहेगी | आपके नियंत्रण में? |
|---|---|---|
| किसान, खेत, काम, पैसा, डीज़ल, हिसाब | **आपके Supabase project** (Postgres) | ✅ पूरा — आप ही मालिक |
| फ़ोटो, एन्क्रिप्टेड ऑफ़लाइन वॉल्ट | **आपका Firebase project** (वैकल्पिक) | ✅ पूरा |
| कोड (यह repo) | GitHub — public | ✅ |

Supabase का निःशुल्क plan छोटे व्यवसाय (1–2 ट्रैक्टर) के लिए काफ़ी है।

---

## 1. Gmail से Supabase खोलें

1. [supabase.com](https://supabase.com) खोलें → **Start your project**
2. **Continue with Google** (या GitHub) → **अपनी Gmail** चुनें
3. Gmail पर आएगा verification लिंक → खोलें → खाता तैयार ✅

> ⚠️ हम कभी आपका Gmail/पासवर्ड नहीं माँगते। Sign-up आप खुद करें — इसी से सब मालिकाना आपकी रहती है।

---

## 2. नया Project बनाएँ

- **Project name**: जो चाहे (जैसे my-tractor-ledger)
- **Database password**: एक मज़बूत पासवर्ड बनाएँ और **कहीं नोट कर लें** (यह बाद में नहीं मिलेगा)
- **Region**: अपने नज़दीक (भारत के लिए **Mumbai**)
- **Plan**: **Free**

---

## 3. टेबलें बनाएँ (SQL)

1. बाईं तरफ **SQL Editor** खोलें → **New query**
2. इस repo की फ़ाइल **supabase/schema.sql** खोलें → **पूरी फ़ाइल कॉपी** करके पेस्ट करें
3. **Run** दबाएँ → "Success. No rows returned" ✅

इससे बनती हैं: 17 टेबल (farmers, fields, entries, payments, openings, drivers, attendance, diesel, maintenance, salaryPayments, bookings, settings, rates, seasons …), 4 views, RLS नीतियाँ, Realtime, Storage और pg_cron — सब एक साथ।

> schema-part2.sql चाहिए हो तो वह भी इसी तरह चलाएँ (ज़रूरी नहीं — पहली फ़ाइल में ही सब आ जाता है)।

---

## 4. अपनी कुंजी लें (2 चीज़ें)

**Project Settings → API** (बाईं तरफ ⚙️) में:

| क्या | कहाँ मिलेगा | कितना बड़ा |
|---|---|---|
| **Project URL** | Project Details | https://xxxx.supabase.co |
| **Publishable key** | API Keys → Publishable key | sb_publishable_… (नया) या anon-key (पुराना) |

> 🔒 **Project Settings → API → Secret keys** वाली service_role key **कभी** नहीं चाहिए। वह server-side चीज़ है — इसे कभी भी ब्राउज़र, config.js या GitHub पर न डालें।

---

## 5. ऐप को अपने खाते से जोड़ें

अपने repo की **config.js** खोलें:

```js
(function () {
  window.TW_CONFIG = {
    supabase: {
      url: 'https://xxxx.supabase.co',
      anonKey: 'sb_publishable_xxxxxxxxxxxx'
    },
    firebase: {
      projectId: '',            // खाली छोड़ दें — Firebase वैकल्पिक है
      apiKey: '',
      dbUrl: ''
    }
  };
})();
```

**क्रम का मतलब:** डिफ़ॉल्ट → config.js → फ़ोन की localStorage (आपका फ़ोन सबसे ऊपर)। यानी config.js बदलने पर सब जगह आपका खाता चलेगा।

---

## 6. (वैकल्पिक) पापा का एंट्री पन्ना + Edge Function

पापा का पन्ना (entry.html) Supabase **Edge Function** (smooth-responder) से बात करता है, और PIN से खुलता है।

1. Supabase → **Edge Functions → Create Function**
2. Name: smooth-responder, इस repo की supabase/functions/smooth-function/index.ts की सामग्री चिपकाकर **Deploy**
3. supabase/set-pin.sql चलाकर अपना PIN (4–8 अंक) तय करें
4. entry.html में CFG.apiNames = ['smooth-responder'] — यह पहले से है ✅

> ऐप का मुख्य हिसाब सीधे Postgres से आता है — Edge Function सिर्फ़ पापा के पन्ने के लिए चाहिए। बिना Edge Function के ऐप चलता रहेगा, बस पापा का पन्ना नहीं खुलेगा।

---

## 7. (वैकल्पिक) Firebase — एन्क्रिप्टेड ऑफ़लाइन वॉल्ट

ऐप का दूसरा हिस्सा Firebase में (एन्क्रिप्टेड vault + फ़ोटो + लॉगिन):

1. [console.firebase.google.com](https://console.firebase.google.com) → **Add project** (अपनी Gmail से)
2. **Realtime Database** बनाएँ → location चुनें → **Create**
3. **Project settings → Your apps → Web** → config कॉपी करें
4. वही चीज़ें (apiKey, projectId, databaseURL) config.js के firebase हिस्से में डालें
5. **Database → Rules** में:

```json
{ "rules": { ".read": "auth != null", ".write": "auth != null" } }
```

Firebase के बिना भी ऐप पूरा चलता है — सिर्फ़ वॉल्ट की दूसरी कॉपी नहीं बनेगी।

---

## 8. डेटा निजी रखने के नियम (पक्के करके)

- ✅ सिर्फ़ **publishable / anon** key सार्वजनिक करें
- ❌ service_role key, PAT, database password — कभी नहीं
- ❌ public repo में config.js push न करें — config.example.js रखें
- ✅ RLS पहले से चालू है (anon को केवल आपके household का डेटा दिखता है)

---

## 9. अपना डेटा निकालना (बैकअप)

- ऐप में: **सेटिंग्स → बैकअप बनाओ** → एक JSON फ़ाइल
- Supabase से: **Table editor → Export → CSV**
- सुझाव: महीने में एक बार JSON बैकअप अपने फ़ोन/Google Drive में रख लें

---

## 10. परेशानी आए तो (Troubleshooting)

| समस्या | कारण | हल |
|---|---|---|
| "टेबल नहीं है" | schema.sql नहीं चला | SQL Editor → फ़ाइल चलाएँ |
| डेटा सेव नहीं हो रहा | config.js में key ग़लत | URL https://….supabase.co, key sb_publishable_… से शुरू |
| "7-दिन पॉज़" चेतावनी | project 7 दिन से बंद नहीं था | supabase/KEEPALIVE-SETUP.md देखें (cron) |
| पापा का पन्ना नहीं खुल रहा | Edge Function नहीं है | ऊपर §6 |

---

**अब आपका हिसाब आपके अकाउंट में है — Gmail से बनाया, आपके नाम पर, आपके कंट्रोल में।** ✅---
---

## 📌 तीन बातें जो बहुत से लोग भूल जाते हैं

1. **Firebase का डोमेन** — Firebase Console → Authentication → **Authorized domains** में अपनी साइट का
   डोमेन जोड़ना ज़रूरी है (जैसे example.pages.dev या yourname.github.io), वरना फ़ोन से Firebase
   लॉगिन नहीं होगा ("unauthorized domain")। Supabase सिंक फिर भी चलता रहेगा।

2. **पुराना बिना-PIN वाला Edge Function हटा दें** — Edge Functions में अगर कोई function ऐसा बचा है जो बिना
   PIN एंट्री/किसान लिख देता है, तो वो हटा दें (वरना कोई भी बिना PIN डेटा डाल सकता है)। PIN वाला function
   smooth-responder है।

3. **नमूना डेटा साफ़** — नए ग्राहक को देने से पहले: सर्वर पर supabase/SETUP-ONE-PASTE.sql
   (डेटा पहले बैकअप टेबल में पार्क करके हटाता है, फिर निजी मोड चालू करता है) और फ़ोन में ऐप →
   **बैकअप → "नया खाता शुरू करो"**।

👉 पूरी गाइड (खरीदार के लिए): **[BUYER-GUIDE.md](BUYER-GUIDE.md)**
