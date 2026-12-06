# ☁️ Cloudflare Pages — Deploy गाइड (TRACTOR WALA)

100% free · unlimited bandwidth · free HTTPS · हर git push पर अपने आप deploy.

---

## रास्ता A — GitHub से अपने आप deploy (सिफ़ारिश)

Push के बाद हर बदलाव अपने आप live हो जाएगा।

### Step 1 — GitHub पर repo

```bash
gh auth login --web       # या मैं device code दे दूँगा
./tools/push.sh           # repo बनाता है + main पर push
```

### Step 2 — Cloudflare में Pages प्रोजेक्ट बनाएँ

सीधा लिंक (खोलते ही "Create a project" खुलेगा):

👉 **https://dash.cloudflare.com/?to=/:account/pages/projects/new**

बस **3 क्लिक**:

1. **Create a project** → **Pages** टैब → **Connect to Git** दबाएँ
2. GitHub अकाउंट चुनें → repo **tractor-wala-web** चुनें → **Begin setup**
3. सेटिंग:
   - **Framework preset:** None
   - **Build command:** (खाली छोड़ दें)
   - **Build output directory:** /
   - **Root directory:** (खाली — अगर repo root में है तो)

   → **Save and Deploy**

बस। 1-2 मिनट में **https://tractor-wala-web.pages.dev** live हो जाएगा
(अगर वह नाम पहले से लिया हो तो Cloudflare दूसरा नाम देगा — वही URL मिलेगा)।

---

## रास्ता B — बिना GitHub, तुरंत (Direct Upload)

GitHub से जुड़ाए बिना भी साइट जल्दी चला सकते हैं:

1. https://dash.cloudflare.com → **Workers & Pages** → **Create application** → **Pages**
2. **"Upload assets"** (Direct Upload) चुनें → project name डालें
3. रिपॉज़िटरी की TRACTOR-WALA-Vercel-Netlify.zip फ़ाइल यहाँ छोड़ दें (drag & drop)

⚠️ **ध्यान:** इस रास्ते में auto-deploy नहीं होगा — हर बदलाव पर दोबारा upload करना होगा।
सिर्फ़ "auto deploy on push" चाहिए तो रास्ता A लें।

---

## ⚙️ Build सेटिंग (रास्ता A के लिए)

| सेटिंग | मान |
|--------|-----|
| Framework preset | None |
| Build command | **(खाली)** |
| Build output directory | **/** |
| Root directory | *(खाली)* |

> Build command खाली रखने की वजह: root index.html पहले से ही बना हुआ (single-file) है —
> Cloudflare को बस वही serve करना है। जब src/ बदलें तो python3 tools/build.py
> चलाकर नया root index.html बनाकर commit करें।

---

## 🗂 क्या-क्या सेटअप है (फ़ाइलों में)

| फ़ाइल | क्या करती है |
|-------|-------------|
| _headers | कैशिंग (ऐप की फ़ाइलें no-store, आइकन 1 साल) + सुरक्षा हेडर |
| _redirects | साफ़ URL (/entry → /entry.html) + ब्रांडेड 404 |
| manifest.webmanifest | PWA — फ़ोन में "Add to Home Screen" |
| icon-192.png / icon-512.png | PWA आइकन |
| 404.html | कागज़-जैसा 404 पेज |
| robots.txt | सर्च इंजन के लिए |

---

## 🔁 अगली बार deploy

```bash
# src/ में बदलाव
python3 tools/build.py          # root index.html बनाओ
git add -A && git commit -m "…"
git push                        # Cloudflare अपने आप deploy करेगा
```

---

## ❓ आम दिक्कतें

| दिक्कत | हल |
|--------|-----|
| Deploy हुआ पर पुराना दिख रहा है | _headers में no-store है — 1-2 बार refresh करें |
| 404 आ रहा है | Build output directory / है, index.html नहीं — यह जाँचें |
| config.js 404 | वह root index.html के साथ होना चाहिए (एक ही फ़ोल्डर) |
| Build failed | Build command खाली रखें — कोई build ज़रूरी नहीं |
| GitHub का repo नहीं दिख रहा | Cloudflare में GitHub फिर से authorize करें |
