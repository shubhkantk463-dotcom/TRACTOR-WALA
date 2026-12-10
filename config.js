/* ============================================================================
   TRACTOR WALA — क्लाइंट कॉन्फ़िग (एक ही जगह)
   ----------------------------------------------------------------------------
   ⚠️  ये दोनों "publishable" key हैं — Supabase और Firebase इन्हें जानबूझकर
       ब्राउज़र में रखने के लिए बनाते हैं (उतनी ही सुरक्षा जितना कोई भी सार्वजनिक
       वेबसाइट का JS कोड)। service_role key, PAT या कोई निजी कुंजी कभी यहाँ नहीं।

   •  key बदलनी हो तो सिर्फ़ यही एक फ़ाइल बदलें — पूरा ऐप इसी से पढ़ता है।
   •  सेटिंग्स UI से बदला गया मान (localStorage) इससे ऊपर रहता है, तो आपका
       फ़ोन पर किया बदलाव मिटता नहीं।
   •  निजी/लोकल ओवरराइड चाहिए तो config.local.js बनाएँ और .gitignore में रखें।
   ========================================================================== */
(function () {
  window.TW_CONFIG = {
    /* परिवार लॉगिन (private mode) —
       false (सार्वजनिक): ऐप सीधे खुलता है, जैसा अब है।
       true  (निजी):     हर किसी को पहले Gmail से लॉगिन करना होगा और
                         वह परिवार का सदस्य हो (tw_members) — बाहर का कोई
                         हिसाब नहीं देख पाएगा। बदलने के लिए:
                           supabase/private-mode.sql  एक बार चलाएँ
                         फिर नीचे requireLogin: true कर दें। */
    requireLogin: false,
    supabase: {
      url: 'https://kmzgjgnkdzedfnlotlzz.supabase.co',
      anonKey: 'sb_publishable_KLDAPB5LQ40rnNUYa7vrVA_ZdfV5xxX'
    },
    firebase: {
      projectId: 'tractor-wala-96c86',
      apiKey: 'AIzaSyDAz3k1KmAACZB0jLzkx0Ay0hcj6bbORJw',
      dbUrl: 'https://tractor-wala-96c86-default-rtdb.firebaseio.com',
      authDomain: 'tractor-wala-96c86.firebaseapp.com'   // Google लॉगिन (pop-up) के लिए ज़रूरी
    }
  };

  /* config.local.js (निजी, .gitignore में) से ओवरराइड — यहाँ अगर फ़ाइल हो तो */
  try {
    var L = window.TW_CONFIG_LOCAL;
    if (L && L.supabase) Object.assign(window.TW_CONFIG.supabase, L.supabase);
    if (L && L.firebase) Object.assign(window.TW_CONFIG.firebase, L.firebase);
  } catch (e) { /* कोई लोकल ओवरराइड नहीं */ }
})();
