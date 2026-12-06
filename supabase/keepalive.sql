-- ============================================================================
--  TRACTOR WALA — Supabase "7 दिन का पॉज़" का इलाज
--  ----------------------------------------------------------------------------
--  दिक्कत: Supabase का फ्री प्रोजेक्ट 7 दिन तक खाली रहे तो अपने आप पॉज़ हो
--  जाता है (और डेटा मिटा नहीं, पर बंद हो जाता है)।
--
--  इलाज (दो क़िले, दोनों साथ चलें):
--    1) रात का क्रॉन  →  पहले से चल रहा है (tw-nightly-ledger, रोज़ 02:17 UTC)
--       यह हर रात डेटाबेस में एक पंक्ति लिखता है = रोज़ गतिविधि = कोई पॉज़ नहीं।
--    2) यह फ़ाइल      →  हर 6 घंटे में एक हार्टबीट + tw_health() फ़ंक्शन
--
--  कैसे चलाएँ:
--    Supabase डैशबोर्ड → SQL Editor → New query → इस फ़ाइल का सारा कॉपी पेस्ट करें
--    → Run (एक बार)। बस। कुछ नहीं टूटेगा — यह सिर्फ़ हार्टबीट जोड़ता है।
--
--  जाँच:
--    select public.tw_health();
-- ============================================================================

-- ── 1) हार्टबीट फ़ंक्शन ──────────────────────────────────────────────────────
-- यह बस tw_sync_log में एक छोटी पंक्ति लिखता है = "डेटाबेस ज़िंदा है" का निशाना।
create or replace function public.tw_keepalive() returns jsonb
language plpgsql
security definer
set search_path = public
as $tw$
declare
  v_at timestamptz := now();
begin
  insert into public.tw_sync_log (tbl, row_id, note)
  values ('keepalive', 'hb',
          format('heartbeat at %s', to_char(v_at, 'YYYY-MM-DD HH24:MI:SS')));

  -- पुराने हार्टबीट साफ़ करो (बिना डेटा हटाए — log ही है)
  delete from public.tw_sync_log
   where tbl = 'keepalive'
     and created_at < now() - interval '30 days';

  return jsonb_build_object('ok', true, 'at', v_at);
end $tw$;

-- ── 2) हर 6 घंटे में हार्टबीट (cron) ───────────────────────────────────────
do $tw$
begin
  create extension if not exists pg_cron;
exception when others then
  raise notice 'pg_cron नहीं मिला (ठीक है): %', sqlerrm;
end $tw$;

do $tw$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    -- पुराना जॉब हटाकर नया (बार-बार चलाने पर दोहरा न हो)
    begin
      perform cron.unschedule('tw-keepalive');
    exception when others then
      raise notice 'पुराना keepalive जॉब नहीं था: %', sqlerrm;
    end;
    perform cron.schedule('tw-keepalive', '7 */6 * * *', $cmd$
      select public.tw_keepalive();
    $cmd$);
    raise notice 'OK: हर 6 घंटे का हार्टबीट लग गया';
  else
    raise notice 'pg_cron नहीं है — रात का ट्व-नाइटली जॉब ही काम करेगा';
  end if;
exception when others then
  raise notice 'FAIL keepalive cron: %', sqlerrm;
end $tw$;

-- ── 3) सेहत की जाँच वाला फ़ंक्शन (ऐप इसे पढ़ सकता है) ───────────────────────
create or replace function public.tw_health() returns jsonb
language sql
stable
security definer
set search_path = public
as $tw$
  select jsonb_build_object(
    'ok',            true,
    'last_activity', (select max(created_at) from public.tw_sync_log),
    'idle_hours',    (select round(extract(epoch from (now() - max(created_at))) / 3600.0, 1)
                        from public.tw_sync_log),
    'idle_days',     (select round(extract(epoch from (now() - max(created_at))) / 86400.0, 2)
                        from public.tw_sync_log),
    'heartbeats_24h',(select count(*) from public.tw_sync_log
                        where tbl = 'keepalive' and created_at > now() - interval '24 hours'),
    'nightly_ok',    (select count(*) > 0 from public.tw_sync_log
                        where tbl = 'recompute' and created_at > now() - interval '48 hours'),
    'entries',       (select count(*) from public.tw_entries),
    'farmers',       (select count(*) from public.tw_farmers),
    'at',            now()
  );
$tw$;

-- ── 4) फ़ंक्शन चलाने की अनुमति ──────────────────────────────────────────────
grant execute on function public.tw_keepalive() to anon, authenticated, service_role;
grant execute on function public.tw_health()   to anon, authenticated, service_role;

-- ── 5) पुराना रात वाला जॉब दोबारा पक्का करो (अगर कभी हट गया हो) ──────────────
do $tw$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if not exists (select 1 from cron.job where jobname = 'tw-nightly-ledger') then
      perform cron.schedule('tw-nightly-ledger', '17 2 * * *', $cmd$
        select public.tw_recompute_ledger();
      $cmd$);
      raise notice 'OK: रात का जॉब दोबारा लग गया';
    else
      raise notice 'OK: रात का जॉब पहले से लगा है';
    end if;
  end if;
exception when others then
  raise notice 'FAIL nightly: %', sqlerrm;
end $tw$;

-- ── 6) आख़िरी जाँच ─────────────────────────────────────────────────────────
select public.tw_health();
