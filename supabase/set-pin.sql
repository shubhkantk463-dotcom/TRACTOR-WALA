-- ============================================================
-- TRACTOR WALA — set the entry PIN from a private SQL session
-- ============================================================
-- WARNING: this operation REPLACES the existing entry PIN. Do not run it as
-- part of routine deployment or keep-alive setup.
--
-- 1) Open a private SQL editor; never paste a real PIN into GitHub, chat,
--    a public URL, browser console, workflow, or diagnostic page.
-- 2) Replace BOTH occurrences of REPLACE_WITH_PRIVATE_PIN below with a new
--    4–8 digit PIN, and REPLACE_WITH_PRIVATE_SALT with a long random salt.
-- 3) Run the INSERT. The database stores only salt + SHA-256 hash, not the
--    plaintext PIN. The app and Edge Functions use the same salt|PIN format.
-- 4) Clear the editor/history according to your organization's policy.
-- ============================================================

insert into public.tw_settings (id, key, value)
select
  'set_entry_pin',
  'entry_pin',
  jsonb_build_object(
    'salt',  'REPLACE_WITH_PRIVATE_SALT',
    'hash',  encode(sha256(convert_to(
      'REPLACE_WITH_PRIVATE_SALT|REPLACE_WITH_PRIVATE_PIN', 'UTF8'
    )), 'hex'),
    'at',    extract(epoch from now())::bigint,
    'len',   length('REPLACE_WITH_PRIVATE_PIN')
  )
on conflict (id) do update set
  value = excluded.value,
  updated_at = now();

-- Safe verification: returns only whether a PIN setting exists and its length.
-- It does not return the salt or hash.
select key, coalesce((value->>'len')::int, length(value->>'hash')) as pin_length
from public.tw_settings
where key = 'entry_pin';

-- To remove the PIN gate deliberately (not part of deployment), run this in a
-- private SQL session after understanding that entry reads/writes become open
-- according to the selected public/private RLS mode:
-- update public.tw_settings set value = null where key = 'entry_pin';
