/* ============================================================================
   TRACTOR WALA — क्लाइंट कॉन्फ़िग (टेम्पलेट)
   ----------------------------------------------------------------------------
   अपना config.js बनाने के लिए इसी को कॉपी करके भरें:

       cp config.example.js config.js

   👉 Supabase की पूरी स्टेप्स: SUPABASE-SELF-SETUP.md
   👉 Supabase → Settings → API से "Project URL" + "Publishable key" लें।

   ⚠️ service_role key / PAT / database password यहाँ कभी न डालें —
      ये सिर्फ़ "publishable" (सार्वजनिक) key के लिए है।
   ⚠️ public repo में config.js push न करें — config.example.js रखें।
   ========================================================================== */
(function () {
  window.TW_CONFIG = {
    supabase: {
      url: 'https://YOUR-PROJECT-REF.supabase.co',
      anonKey: 'sb_publishable_YOUR_PUBLISHABLE_KEY'
    },
    firebase: {
      projectId: 'YOUR-FIREBASE-PROJECT-ID',
      apiKey: 'YOUR_FIREBASE_WEB_API_KEY',
      dbUrl: 'https://YOUR-FIREBASE-PROJECT-ID-default-rtdb.firebaseio.com',
      authDomain: 'YOUR-FIREBASE-PROJECT-ID.firebaseapp.com'   // Google लॉगिन के लिए
    }
  };
})();
