# 👨‍👩‍👧‍👦 TRACTOR WALA — निजी परिवार मोड (Gmail लॉगिन)

> **10-15 लोग, एक ही हिसाब, सिर्फ़ आपके परिवार को दिखे।**
> सब लोग अपने **Gmail** से लॉगिन करते हैं — बाहर का कोई व्यक्ति डेटा नहीं देख सकता।

---

## 🔒 यह क्या बदलता है

| | पहले (सार्वजनिक) | अब (निजी परिवार मोड) |
|---|---|---|
| ऐप खुलते ही | हिसाब सीधे दिख जाता है | पहले **Gmail से लॉगिन** |
| डेटा कौन देख सकता है | URL वाला कोई भी | **सिर्फ़ बुलाए हुए Gmail** |
| RLS | anon को चलता था | `authenticated` + सदस्य जाँच |
| पापा का एंट्री पन्ना | PIN | PIN (वही चलता है) |
| डेटा कहाँ | आपका Supabase project | **आपका Supabase project** (कोई बदलाव नहीं) |

पुराना ढंग (सार्वजनिक) भी अभी चालू है — `config.js` में `requireLogin: false` है। जब तक आप `true` नहीं करते, ऐप बिल्कुल पहले जैसा ही चलेगा ✅

---

## 1️⃣ अपना Supabase project (Gmail से)

अगर अभी नहीं बनाया तो पहले यह करें: **[SUPABASE-SELF-SETUP.md](SUPABASE-SELF-SETUP.md)** (§1–§4)

हो जाए तो आगे बढ़ें — आपके पास ये दो चीज़ें हैं:

- **Project URL** — `https://xxxx.supabase.co`
- **Publishable key** — `sb_publishable_…`

---

## 2️⃣ private-mode.sql चलाएँ (RLS सख़्त + बुलावट)

1. Supabase → **SQL Editor → New query**
2. इस repo की फ़ाइल **supabase/private-mode.sql** खोलें
3. ⚠️ सबसे ऊपर `OWNER_EMAIL_YAHAN_DALEN` की जगह **अपना Gmail** डालें
4. पूरी फ़ाइल पेस्ट करके **Run** ✅

इससे क्या होता है:

- anon (बिना लॉगिन) को हिसाब दिखना बंद
- नई टेबल `tw_invites` (बुलावट की सूची)
- पहली बार लॉगिन करते ही बुलाया हुआ Gmail अपने आप परिवार में जुड़ जाए
- सेटिंग `family_code` — पहुँच कोड (खाली = कोड नहीं माँगा जाएगा)

---

## 3️⃣ Gmail (Google) लॉगिन चालू करें

Supabase Dashboard → **Authentication → Providers → Google** → Enable

Google की कुंजी चाहिए:

1. [console.cloud.google.com](https://console.cloud.google.com) → अपनी **Gmail** से नया project → **APIs & Services → Credentials**
2. **Create Credentials → OAuth client ID → Web application**
3. **Authorized redirect URIs** में डालें:
   `https://<आपका-प्रोजेक्ट-ref>.supabase.co/auth/v1/callback`
4. **Client ID** और **Client Secret** Supabase के Google provider में डालें → Save

**Authentication → URL Configuration** में:

- **Site URL**: आपकी साइट का URL (जैसे `https://tractor-wala.pages.dev/`)
- **Redirect URLs**: वही + `http://localhost:8899/` (टेस्ट के लिए)

---

## 4️⃣ पापा का एंट्री पन्ना (Edge Function)

private mode में पापा का पन्ना बिना लॉगिन चलता है, इसलिए function को service-role key चाहिए (PIN से सुरक्षित):

1. Supabase → **Edge Functions → smooth-responder** → **Edit** → इस repo की `supabase/functions/smooth-function/index.ts` की सामग्री चिपकाकर Deploy
2. **Edge Functions → Secrets → Add new secret**:
   - Name: `SUPABASE_SERVICE_ROLE_KEY`
   - Value: Project Settings → API → **Secret keys** → `sb_secret_…`
3. ⚠️ PIN ज़रूरी है (private mode में बिना PIN के पन्ना बंद रहेगा):
   `supabase/set-pin.sql` चलाकर अपना PIN तय करें (4–8 अंक)

---

## 📮 सबसे आसान लॉगिन — Gmail magic-link (बिना Google Cloud Console!)

ऐप में अब **तीन** तरीके हैं:

| बटन | क्या चाहिए |
|---|---|
| **Gmail (Google) से लॉगिन** | Supabase → Google provider ON + Google Cloud का Client ID/Secret |
| **GitHub से लॉगिन** | Supabase → GitHub provider ON + GitHub OAuth app |
| **मेरे Gmail को लॉगिन लिंक भेजें** | **कुछ नहीं** — सिर्फ़ email provider ON (पहले से है ✅) |

**Magic-link कैसे चलता है:** लॉगिन स्क्रीन पर अपना Gmail डालो → "लॉगिन लिंक भेजें" →
Supabase आपके इनबॉक्स में लिंक भेजेगा → क्लिक करते ही लॉगिन ✅ (कोई पासवर्ड नहीं)।

⚠️ ज़रूरी: Supabase → **Authentication → URL Configuration** में
अपनी ऐप की URL ज़रूर डालें (नहीं तो लिंक खुलेगा ही नहीं):

- **Site URL**: आपकी ऐप की URL (जैसे https://tractor-wala.pages.dev/)
- **Redirect URLs**: वही + http://localhost:8899/

(Free plan पर email की limit thodi hoti hai — 10-15 logins ke liye kaafi hai;
zyada chahiye to Supabase → Authentication → SMTP me apna email sender laga sakte ho.)

---

## 5️⃣ config.js में तीन बदलाव

```js
window.TW_CONFIG = {
  requireLogin: true,                                  // ← निजी परिवार मोड ON
  supabase: {
    url: 'https://आपका-प्रोजेक्ट.supabase.co',
    anonKey: 'sb_publishable_आपकी-कुंजी'
  },
  firebase: { /* वही रहेगा */ }
}
```

---

## 6️⃣ पहला लॉगिन (मालिक)

1. ऐप खोलें → **Gmail से लॉगिन करें** → अपना Gmail चुनें
2. आप पहले ही बुलाए हुए थे (private-mode.sql में आपका Gmail डाला था) → अपने आप जुड़ जाएँगे ✅
3. मालिक बनाना हो तो SQL Editor में:
   ```sql
   update public.tw_members set role = 'owner'
   where user_id = (select id from auth.users where email = 'आपका-EMAIL');
   ```

---

## 7️⃣ 10-15 लोगों को बुलाएँ

ऐप में: **सेटिंग्स → परिवार** कार्ड में →

1. वह Gmail डालें जिसे बुलाना है → **बुलाएँ**
2. वह व्यक्ति जब पहली बार उसी Gmail से लॉगिन करेगा → **अपने आप परिवार में जुड़ जाएगा** ✅
3. उसके फ़ोन पर वही ऐप URL खोलें → Gmail से लॉगिन → पूरा हिसाब दिखेगा

> हर सदस्य का डेटा एक ही हिसाब में जुड़ता है — यही ट्रैक्टर का असली बही है।

---

## 8️⃣ डेटा यहाँ से वहाँ ले जाएँ (अगर पुराना डेटा है)

पुराने प्रोजेक्ट का डेटा:

```bash
python3 tools/export-project.py --out data-export.zip
```

नए प्रोजेक्ट में (पहले ड्राई-रन):

```bash
python3 tools/migrate.py --from-json data-export.zip --to-url https://xxxx.supabase.co --to-key sb_publishable_... --dry-run
python3 tools/migrate.py --from-json data-export.zip --to-url https://xxxx.supabase.co --to-key sb_publishable_...
```

सीधे प्रोजेक्ट-टू-प्रोजेक्ट भी होता है:

```bash
python3 tools/migrate.py --from-url https://पुराना.supabase.co --from-key sb_publishable_... \
                       --to-url https://नया.supabase.co   --to-key sb_publishable_...
```

> माइग्रेशन के बाद पुराना प्रोजेक्ट **खाली मत करो** — वह बैकअप के तौर पर रहने दो।
> डेटा कभी delete नहीं होता।

---

## 9️⃣ वापस सार्वजनिक करना हो तो

1. `config.js` → `requireLogin: false`
2. SQL Editor → `supabase/schema.sql` **फिर से** चलाएँ (पुरानी anon नीतियाँ वापस आ जाती हैं)
3. `requireLogin: false` वाला लॉगिन स्क्रीन हट जाएगा

---

## 🆘 परेशानी आए तो

| समस्या | कारण | हल |
|---|---|---|
| "आपका Gmail इस परिवार में नहीं जुड़ा" | बुलाया नहीं गया | सेटिंग्स → परिवार → उस Gmail को बुलाएँ |
| "पहुँच कोड ग़लत" | `family_code` सेट है | `update public.tw_settings set value='{"code":""}'::jsonb where key='family_code';` |
| Google लॉगिन की स्क्रीन नहीं आ रही | Redirect URL सेट नहीं | Authentication → URL Configuration में अपनी साइट का URL डालें |
| "invalid code" | पुराना callback | URL से `?code=` हटाकर फिर खोलें |
| पापा का पन्ना बंद | service-role secret नहीं | Edge Functions → Secrets → `SUPABASE_SERVICE_ROLE_KEY` डालें |
| हिसाब खाली दिख रहा है | RLS बंद, सदस्य नहीं | पहले अपना Gmail `tw_invites` में डालकर लॉगिन करें |

---

**अब हिसाब आपका है — आपके Supabase project में, आपके परिवार के लोगों के Gmail से, बाहर के किसी को न दिखे।** 🔒
---

## 🛡️ private-mode.sql अब क्या-क्या बंद करता है (v2 — असली PostgreSQL पर जाँचा हुआ)

यह फ़ाइल असली PostgreSQL 15 पर चलाकर **हमले के परीक्षणों** से जाँची गई है
(anon / "लॉगिन है पर सदस्य नहीं" / "सदस्य" — तीनों हालतों में)। जो ठीक किया गया:

| परत | पहले | अब |
|---|---|---|
| RLS नियम | 15 टेबल पर ✅ | वही ✅ |
| **GRANT (हक़)** | anon के पास INSERT/UPDATE का हक़ बाक़ी था | **हटा दिया** — anon को सिर्फ़ पढ़ने का हक़ |
| नई टेबल पर default हक़ | anon को लिखने का हक़ | **बंद** (alter default privileges) |
| व्यू पर लिखना | संभव था | **बंद** |
| tw_recompute_ledger() | कोई भी logged-in व्यक्ति गिनती देख सकता था | **सिर्फ़ service_role** (रात का cron postgres है, वो चलता रहेगा) |
| tw_health() | anon को "कितने किसान" बताता था | **सिर्फ़ परिवार को** (बाक़ी को सादा जवाब) |
| tw_allowed / tw_home / tw_allocate_payment | anon चला सकता था | **बंद** (anon को सिर्फ़ tw_site_mode पूछने का हक़) |

⚠️ **जब तक यह फ़ाइल नहीं चलती, प्रोजेक्ट "सार्वजनिक" है** — publishable key ऐप के
अंदर ही होती है, इसलिए कोई भी बाहर वाला tw_farmers पढ़ सकता है (किसान का नाम/मोबाइल)।
यह फ़ाइल चलाते ही anon को 0 पंक्ति मिलने लगती हैं और ऐप अपने आप **लॉगिन-गेट**
लगा लेता है (ऐप में कुछ बदलने की ज़रूरत नहीं — tw_site_mode() से पूछ लेता है)।
