# 🚀 GitHub Pages पर लाइव करें (2 तरीका)

इस repo का रूट फ़ोल्डर ही **पूरा बना हुआ ऐप** है (index.html एक ही फ़ाइल में सब कुछ) — इसलिए कोई build command नहीं चाहिए।

---

## तरीका 1 — बिना एक भी code लिखे (3 क्लिक) ✅ सबसे आसान

1. यह खोलें: **https://github.com/shubhkantk463-dotcom/TRACTOR-WALA/settings/pages**
2. **Build and deployment → Source** में चुनें: **Deploy from a branch**
3. Branch: **main**, Folder: **/ (root)** → **Save**

बस। 1–2 मिनट में लाइव: **https://shubhkantk463-dotcom.github.io/TRACTOR-WALA/**

(.nojekyll पहले से repo में है, इसलिए Jekyll कुछ नहीं बदलेगा।)

---

## तरीका 2 — हर push पर अपने आप live (auto-deploy)

इसके लिए एक workflow फ़ाइल चाहिए: **.github/workflows/deploy-github-pages.yml**

यह repo की फ़ाइल यहाँ तैयार है: **docs/deploy-github-pages.yml** — खोलो, पूरा कॉपी करो, फिर:

1. **https://github.com/shubhkantk463-dotcom/TRACTOR-WALA/actions/workflows/new** खोलें
2. नाम दो: `deploy-github-pages` → ऊपर वाला editor में pasted कॉपी करो
3. **Save** (Commit) → ऐप अपने आप चलेगा → हर push पर live होगा ✅

---

## तीसरा तरीका — Cloudflare Pages (*.pages.dev*)

इसके लिए Cloudflare का अकाउंट चाहिए (3 क्लिक): **CLOUDFLARE-SETUP.md** देखें।

---

## छोटी-छोटी बातें

- **404 पन्ना** — repo में `404.html` है, GitHub Pages उसे अपने आप इस्तेमाल करता है ✅
- **manifest / PWA** — paths relative हैं (`./assets/icon.svg`), इसलिए subpath पर भी सही चलता है ✅
- **पापा का पन्ना** — `/entry.html` (PIN सुरक्षित)
- **सर्वर जाँच** — `/edge-check.html`