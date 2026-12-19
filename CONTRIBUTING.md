# Tractor Wala — योगदान और रिलीज़

- मुख्य ऐप के बदलाव `src/` में करें। रूट `index.html` build से बनता है। `entry.html` अलग PIN वाला एंट्री पेज है।
- स्थानीय चित्र `assets/` में रखें; फ़ाइल का आकार मोबाइल के लिए छोटा रखें। नए ज़रूरी offline asset को `sw.js` में शामिल करें। होम का किसान और ट्रैक्टर चित्र AI-generated है।
- सामान्य UI बदलावों के लिए production data, access rules या PIN न बदलें। `config.js` में केवल browser-facing configuration रखें; निजी keys Git में न डालें।

## PR से पहले

```sh
python3 tools/build.py
node tools/test/full_qa_test.js
npm ci --prefix tools/test
bash tools/test/run_hardening_tests.sh
python3 tools/scan-secrets.py
git diff --check
```

PR में test results लिखें। Merge के बाद GitHub Pages और Vercel दोनों पर deploy status देखें। Homepage, entry page और assets को फ़ोन तथा desktop पर जाँचें। स्थानीय regression पास होना live upload या browser layout की पुष्टि नहीं है।
