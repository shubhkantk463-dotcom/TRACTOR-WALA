-- ============================================================
--  TRACTOR WALA — एंट्री पन्ने का PIN सेट करें (बैकलाइक का तरीका)
--  ------------------------------------------------------------
--  ऐप में भी बटन है (बैकअप → एंट्री पन्ने का PIN → अपना PIN लगाओ),
--  पर अगर आप SQL से करना चाहें तो यह सबसे आसान है:
--
--  1) नीचे '4821' की जगह अपना PIN लिखें (4 से 8 अंक, जैसे 4821 या 969387)
--  2) पूरा कोड चलाएँ → PIN लग जाएगा
--  3) ऐप → बैकअप → "एंट्री पन्ने का PIN" में "अभी का हाल" बदल जाएगा ✅
--
--  PIN सीधे नहीं लिखा जाता — SHA-256 hash बनकर जाता है
--  (ऐप, पन्ना और Edge Function तीनों यही करते हैं, इसलिए मेल खाता है ✅)
--  नमूना: sha256('TRACTORWALA|969387')
--         = 7d5b73202b2819c263fc0c8dcd865d78bd19cef41352322a2880ac310de0502d
-- ============================================================

insert into public.tw_settings (id, key, value)
select
  'set_entry_pin',
  'entry_pin',
  jsonb_build_object(
    'salt',  'TRACTORWALA',
    'hash',  encode(sha256(convert_to('TRACTORWALA|4821', 'UTF8')), 'hex'),
    'at',    extract(epoch from now())::bigint,
    'len',   4
  )
on conflict (id) do update set value = excluded.value;


-- ─────────────────────────────────────────────────────────────
--  PIN बदले बिना सिर्फ़ "अंकों की संख्या" जोड़ देना हो
--  (पुराना PIN बना हुआ है, पर सेटिंग में len नहीं है → पन्ना अंक नहीं जानता)
--  नीचे '6' की जगह अपने PIN के अंक डालें (4 से 8):
--
--  update public.tw_settings
--     set value = jsonb_set(value, '{len}', '6'::jsonb)
--   where key = 'entry_pin';
-- ─────────────────────────────────────────────────────────────


-- जाँच: यह चलाकर देखें — hash आना चाहिए (PIN का पता यहाँ नहीं दिखेगा)
select key, value->>'hash' as hash, value->>'salt' as salt, value->>'len' as len
from public.tw_settings where key = 'entry_pin';


-- ─────────────────────────────────────────────────────────────
--  PIN हटाना (पन्ना बिना PIN खुलने लगेगा):
--  update public.tw_settings set value = null where key = 'entry_pin';
-- ─────────────────────────────────────────────────────────────


-- ─────────────────────────────────────────────────────────────
--  जाँच वाली पंक्तियाँ हटाना (मेरी जाँच से बची 3 पंक्तियाँ):
--  delete from public.tw_entries where id like '__probe%';
--  delete from tw_farmers where id like '__probe%';
--  delete from tw_rates where id like '__probe%';
--  delete from tw_rows where id like '__probe%' or tbl = '__probe__';
-- ─────────────────────────────────────────────────────────────
