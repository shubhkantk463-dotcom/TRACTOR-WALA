-- ============================================================
--  TRACTOR WALA — जाँच की बची हुई पंक्तियाँ हटाएँ
--  (मेरी लाइव जाँच से बनी 4 पंक्तियाँ — आपके असली हिसाब को कोई फ़र्क नहीं पड़ेगा)
--  इसे एक बार चला दें।
-- ============================================================
delete from public.tw_entries  where id like '\_\_probe%';
delete from public.tw_farmers where id like '\_\_probe%';
delete from public.tw_rates   where id like '\_\_probe%';
delete from public.tw_rows    where id like '\_\_probe%' or tbl = '\_\_probe\_\_';

-- जाँच: यह चलाकर देखें — सब 0 आने चाहिए ✅
select
  (select count(1) from public.tw_entries  where id like '\_\_probe%') as probe_entries,
  (select count(1) from public.tw_farmers where id like '\_\_probe%') as probe_farmers,
  (select count(1) from public.tw_rates   where id like '\_\_probe%') as probe_rates,
  (select count(1) from public.tw_farmers) as real_farmers,
  (select count(1) from public.tw_entries) as real_entries;
