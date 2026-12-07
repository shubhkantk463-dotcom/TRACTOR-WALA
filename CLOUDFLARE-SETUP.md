# ☁️ Cloudflare पर लाइव करें

यह repo **पहले से बना हुआ** है — रूट `index.html` ही पूरा ऐप है (सब JS/CSS अंदर)। इसलिए **build command खाली** रखना है, कुछ build करने की ज़रूरत नहीं।

---

## तरीका A — Pages (*.pages.dev*) ✅ सबसे साफ़

1. [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages** → **Create application** → **Pages** → **Connect to Git**
2. GitHub अकाउंट चुनें → repo **TRACTOR-WALA** → **Begin setup**
3. सेटिंग:
   - **Framework preset**: None
   - **Build command**: *(खाली छोड़ दें)*
   - **Build output directory**: `/`
4. **Save and Deploy** → 1-2 मिनट में `https://TRACTOR-WALA.pages.dev` live ✅

> हर push पर अपने आप deploy होगा (auto)।

---

## तरीका B — Workers (*.workers.dev*)

अगर आपने **Worker** बनाया है (Create → Workers → Git से जोड़ा), तो इस repo में
`wrangler.toml` + `worker.js` पहले से हैं ✅ — इसलिए build काम करेगा:

- **Build command**: *(खाली)*
- **Deploy command**: `npx wrangler deploy`
- **Root directory**: `/`

⚠️ **पहले यह error आता था**:

```
✘ [ERROR] Missing entry-point: The entry-point should be specified via the command line (e.g. wrangler deploy path/to/script) or the main config field.
```

— यानी repo में `wrangler.toml` नहीं था। अब **repo में जुड़ गया है** ✅ (साथ में `worker.js`,
जो repo की फ़ाइलें static assets की तरह serve करता है)।

स्टेटस यहाँ देखो:
**dash.cloudflare.com → Workers & Pages → tractor-wala → Deployments**

---

## 🔒 निजी परिवार मोड (Gmail लॉगिन) — Cloudflare पर

Cloudflare deploy होने के बाद अगर हिसाब **सिर्फ़ अपने परिवार को** दिखना है:

1. अपने Supabase project में `supabase/private-mode.sql` चलाएँ (पहले अपना Gmail डालें)
2. **Authentication → Providers → Google** on करें + redirect URL डालें
3. `config.js` में अपनी Supabase URL + publishable key और `requireLogin: true`
4. Edge Function में `SUPABASE_SERVICE_ROLE_KEY` secret

पूरी गाइड: **SUPABASE-FAMILY-SETUP.md**

---

## 🆘 अगर फिर भी fail हो

| एरर | हल |
|---|---|
| `Missing entry-point` | repo में `wrangler.toml` नहीं है — नया push करें (या Build → Root directory `/` रखें) |
| `404`/सफ़ेद पन्ना | `wrangler.toml` में `assets.directory = "./"` सही है या नहीं देखें |
| `Authentication error` | Settings → Build → **Build API token** फिर से बनाएँ |
| `pages.dev` नहीं मिल रहा | आप Worker बना रहे हैं — Pages के लिए नया Pages प्रोजेक्ट बनाएँ (तरीका A) |

---

**बस इतना ही करना है — बाकी ऐप पहले से तैयार है।** 🚜