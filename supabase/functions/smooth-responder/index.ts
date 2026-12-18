/* =============================================================
   TRACTOR WALA — shared Supabase Edge Entry API
   ------------------------------------------------------------
   यह सर्वर-साइड API है — यहीं CPU लगता है:
     • एंट्री लिखना (बिल/दर अपने आप)
     • FIFO भुगतान बँटवारा
     • किसान/बकाया/डैशबोर्ड का हिसाब
     • "डालने वाला पन्ना" (पापा) यहीं से लिखता है

   डिप्लॉय (entry fallback order में तीनों पर same source):
     supabase functions deploy smooth-responder
     supabase functions deploy smooth-function
     supabase functions deploy tw-api
   (Dashboard → Edge Functions; JWT verification ON रखें)

   पुकार:
     POST https://<project>.supabase.co/functions/v1/tw-api?action=write-entry
     Header: Authorization: Bearer <ऐप/पापा का JWT>
     Body  : { ... }

   सुरक्षा:
     • कॉलर का JWT आगे बढ़ता है → Postgres की RLS लागू होती है
     • service-role key से RLS bypass नहीं किया जाता
     • डेटा पढ़ने/लिखने के लिए valid PIN ज़रूरी; error par fail-closed
     • कोई DELETE नहीं — डेटा कभी मिटता नहीं
   ============================================================= */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1'

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' },
  })
}

const now = (): string => new Date().toISOString()
const num = (v: unknown): number => {
  const n = parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, ''))
  return isNaN(n) ? 0 : n
}
const uid = (p: string): string => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
const today = (): string => new Date().toISOString().slice(0, 10)

async function sha256hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

/* PIN guess karna band — 5 galti ke baad 10 min ke liye block.
   PIN setting/error par fail-closed: unknown state ko open nahi maana जाता. */
const PIN_FAILS = new Map<string, { n: number; until: number }>()

function pinBlocked(ip: string): boolean {
  const f = PIN_FAILS.get(ip)
  if (!f) return false
  /* until is zero while counting the first four failures; do not mistake
     that for an expired block and erase the count on every next attempt. */
  if (f.until > 0 && Date.now() > f.until) { PIN_FAILS.delete(ip); return false }
  return f.n >= 5
}
function pinFail(ip: string) {
  const f = PIN_FAILS.get(ip) || { n: 0, until: 0 }
  f.n += 1
  if (f.n >= 5) f.until = Date.now() + 10 * 60 * 1000
  PIN_FAILS.set(ip, f)
}
async function pinAllowed(client: any, pin: string, ip: string): Promise<boolean> {
  if (pinBlocked(ip)) return false
  const ok = await pinOk(client, pin)
  if (!ok) { pinFail(ip); return false }
  PIN_FAILS.delete(ip)
  return true
}

async function pinOk(client: any, pin: string): Promise<boolean> {
  if (!pin) return false
  const { data, error } = await client
    .from('tw_settings')
    .select('value')
    .eq('key', 'entry_pin')
    .limit(1)
  /* RLS/network/schema errors must never turn into anonymous access. */
  if (error) {
    console.error('PIN settings read failed', error.message)
    return false
  }
  if (!data || !data.length) return false
  const v = data[0].value
  if (!v || !v.hash) return false
  const h = await sha256hex(String(v.salt || '') + '|' + pin)
  return h === String(v.hash)
}

/* पुराने सादे टेबल (tw_rows) में भी लिखो — ऐप आज भी वहीं से पढ़ता है,
   इसलिए पापा की एंट्री ऐप में तुरंत दिखेगी (नई टेबल सिर्फ़ हिसाब/रिपोर्ट के लिए) */
async function mirror(client: any, tbl: string, id: string, data: any): Promise<boolean> {
  const { error } = await client.from('tw_rows').upsert({
    id: String(tbl) + '_' + String(id),
    tbl: String(tbl),
    v: Date.now(),
    data: Object.assign({}, data, { updatedAt: Date.now() }),
    updated_at: now(),
  }, { onConflict: 'id' })
  if (error) console.error('mirror failed', tbl, error.message)
  return !error
}

/* ऐप के हिसाब-नक्शे वाली पंक्ति (नोट में id का टैग — ऐप वहीं से id पढ़ता है) */
const tag = (id: string, note: string): string =>
  String(note || '') + ' [tw:' + String(id) + ']'

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  /* PIN ko URL query string mein leak hone se rokne ke liye sirf POST. */
  if (req.method !== 'POST') return json({ ok: false, error: 'POST required' }, 405)

  /* Read only the two public configuration values and the explicit import
     flag. Never snapshot the environment (which contains service-role secrets). */
  const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || ''
  const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_KEY') || ''
  const auth = req.headers.get('Authorization') || ('Bearer ' + SUPABASE_ANON_KEY)
  const u = new URL(req.url)
  const action = u.searchParams.get('action') || 'ping'
  const ip = req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || 'unknown'

  let body: any = {}
  try {
    const txt = await req.text()
    if (txt.length > 65536) return json({ ok: false, error: 'request body too large' }, 413)
    body = txt ? JSON.parse(txt) : {}
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return json({ ok: false, error: 'JSON object required' }, 400)
    }
  } catch (e) {
    return json({ ok: false, error: 'body JSON नहीं पढ़ा जा सका' }, 400)
  }

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return json({ ok: false, error: 'SUPABASE_URL / SUPABASE_ANON_KEY सेट नहीं है' }, 500)
  }

  /* Never substitute the service-role key: the caller's JWT and Postgres
     RLS remain the authorization boundary in both public and private mode. */
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  })

  try {
    switch (action) {
      /* ---------------- जाँच ---------------- */
      case 'ping': {
        /* Health only: do not expose farmer rows or counts to an unauthenticated
           caller. The read-only RPC is installed by production-hardening.sql. */
        const { error } = await client.rpc('tw_keepalive_ping')
        if (error) return json({ ok: false, error: 'database health check failed' }, 503)
        return json({ ok: true, server: now(), actions: ACTIONS })
      }

      /* ---------------- किसान सूची ---------------- */
      case 'farmers': {
        /* PIN लगा हो तो पढ़ने पर भी माँगो (सिर्फ़ लिखने पर नहीं) */
        if (!(await pinAllowed(client, String(body.pin || ''), ip))) {
          return json({ ok: false, error: 'PIN ग़लत है' }, 403)
        }
        const { data, error } = await client
          .from('tw_farmers')
          .select('id,name,mobile,village,field_name,land_acres,label,status,created_at')
          .order('name', { ascending: true })
          .limit(500)
        if (error) return json({ ok: false, error: error.message }, 400)
        return json({ ok: true, farmers: data || [] })
      }

      /* ---------------- नया किसान ---------------- */
      case 'write-farmer': {
        if (!(await pinAllowed(client, String(body.pin || ''), ip))) {
          return json({ ok: false, error: 'PIN ग़लत है' }, 403)
        }
        const name = String(body.name || '').trim()
        if (!name) return json({ ok: false, error: 'किसान का नाम ज़रूरी है' }, 400)
        const row = {
          id: String(body.id || uid('K')),
          name,
          mobile: String(body.mobile || '').trim() || null,
          village: String(body.village || '').trim() || null,
          field_name: String(body.field_name || '').trim() || null,
          land_acres: body.land_acres != null ? num(body.land_acres) : null,
          label: String(body.label || '').trim() || null,
          status: 'active',
          raw: body.raw || {},
        }
        const { data, error } = await client.from('tw_farmers').upsert(row, { onConflict: 'id' }).select().single()
        if (error) return json({ ok: false, error: error.message }, 400)
        /* ऐप के पढ़ने वाले फ़ॉर्मैट में भी (ताकि ऐप में तुरंत दिखे) */
        const mirrored = await mirror(client, 'farmers', row.id, {
          id: row.id, name: row.name, mobile: row.mobile || '', village: row.village || '',
          farm_name: row.field_name || '', acres: row.land_acres || 0, status: 'चालू',
          note: tag(row.id, String(body.note || '')),
          createdAt: (data && data.created_at) || body.createdAt || body.created_at || 0,
        })
        if (!mirrored) return json({ ok: false, error: 'farmer mirror write failed' }, 500)
        return json({ ok: true, farmer: data || row })
      }

      /* ---------------- नई एंट्री (बिल/दर अपने आप) ---------------- */
      case 'write-entry': {
        if (!(await pinAllowed(client, String(body.pin || ''), ip))) {
          return json({ ok: false, error: 'PIN ग़लत है' }, 403)
        }
        const farmerId = String(body.farmer_id || '').trim()
        if (!farmerId) return json({ ok: false, error: 'किसान चुनना ज़रूरी है' }, 400)

        /* रेट कार्ड से दर (या हाथ की दर) */
        let rate = num(body.rate_manual)
        if (!rate && body.impl_id && body.unit) {
          const { data: r, error: rateError } = await client
            .from('tw_rates')
            .select('rate')
            .eq('impl_id', String(body.impl_id))
            .eq('unit', String(body.unit))
            .limit(1)
          if (rateError) return json({ ok: false, error: rateError.message }, 400)
          if (r && r.length) rate = num(r[0].rate)
        }
        const qty = num(body.qty)
        const amount = body.amount != null && num(body.amount) !== 0 ? num(body.amount) : Math.round(qty * rate * 100) / 100
        const entryDate = String(body.entry_date || today())

        /* seq calculate karne ke baad hi row insert ho, taaki relational aur
           mirror dono mein same sequence number rahe. */
        let seq = num(body.seq)
        if (!seq) {
          const { count, error: seqError } = await client
            .from('tw_entries')
            .select('id', { count: 'exact', head: true })
            .eq('entry_date', entryDate)
          if (seqError) return json({ ok: false, error: seqError.message }, 400)
          seq = (count || 0) + 1
        }
        if (!seq) seq = 1

        const row = {
          id: String(body.id || uid('e')),
          seq,
          entry_date: entryDate,
          entry_time: String(body.entry_time || '').trim() || null,
          farmer_id: farmerId,
          field_name: String(body.field_name || '').trim() || null,
          crop: String(body.crop || '').trim() || null,
          season_id: String(body.season_id || '').trim() || null,
          impl_id: String(body.impl_id || '').trim() || null,
          impl_name: String(body.impl_name || '').trim() || null,
          unit: String(body.unit || '').trim() || null,
          qty,
          rate_manual: num(body.rate_manual) || null,
          rate_applied: rate,
          amount,
          paid: 0,
          mode: String(body.mode || 'cash'),
          note: String(body.note || '').trim() || null,
          locked: true,
          created_by: String(body.created_by || 'entry-page'),
          raw: body.raw || {},
        }
        const { data, error } = await client.from('tw_entries').upsert(row, { onConflict: 'id' }).select().single()
        if (error) return json({ ok: false, error: error.message }, 400)

        /* ऐप के पढ़ने वाले फ़ॉर्मैट में भी (नक्शा हिसाब से) */
        const paidNow = num(body.paid_now)
        const cash = (row.mode === 'cash' || row.mode === 'advance' || row.mode === 'installment') ? paidNow : 0
        const online = row.mode === 'upi' ? paidNow : 0
        const farmerName = String(body.farmer_name || '')
        const mirrored = await mirror(client, 'diary', row.id, {
          id: row.id, seq_no: seq, date: row.entry_date, time: row.entry_time || '',
          farmer: farmerName, farmer_id: farmerId,
          farm_name: row.field_name || '', crop: row.crop || '', work: row.impl_name || '',
          unit: row.unit || '', qty, rate_manual: num(body.rate_manual) || rate,
          cash, online, driver: '', season: String(body.season_label || ''),
          bill: amount, total_paid: paidNow, due: Math.round((amount - paidNow) * 100) / 100,
          note: tag(row.id, String(body.note || '')),
        })
        if (!mirrored) return json({ ok: false, error: 'entry mirror write failed' }, 500)

        return json({ ok: true, entry: data || row, amount, rate, seq })
      }

      /* ---------------- भुगतान (FIFO बँटवारा सर्वर पर) ---------------- */
      case 'write-payment': {
        if (!(await pinAllowed(client, String(body.pin || ''), ip))) {
          return json({ ok: false, error: 'PIN ग़लत है' }, 403)
        }
        const farmerId = String(body.farmer_id || '').trim()
        const amount = num(body.amount)
        if (!farmerId || amount <= 0) return json({ ok: false, error: 'किसान और रकम चाहिए' }, 400)

        const pay = {
          id: String(body.id || uid('p')),
          farmer_id: farmerId,
          pay_date: String(body.pay_date || today()),
          amount,
          mode: String(body.mode || 'cash'),
          note: String(body.note || '').trim() || null,
          created_by: String(body.created_by || 'entry-page'),
          raw: body.raw || {},
        }
        const { error } = await client.from('tw_payments').upsert(pay, { onConflict: 'id' })
        if (error) return json({ ok: false, error: error.message }, 400)

        /* FIFO: पहले पिछला बकाया, फिर सबसे पुरानी एंट्री */
        let left = amount
        const alloc: { entry_id: string; amount: number }[] = []

        const { data: opens, error: opensError } = await client
          .from('tw_openings')
          .select('id,amount,paid')
          .eq('farmer_id', farmerId)
          .limit(200)
        if (opensError) return json({ ok: false, error: opensError.message }, 400)
        for (const o of (opens || [])) {
          if (left <= 0.01) break
          const due = num(o.amount) - num(o.paid)
          if (due <= 0.01) continue
          const take = Math.min(left, due)
          const { error: openingError } = await client
            .from('tw_openings').update({ paid: num(o.paid) + take }).eq('id', o.id)
          if (openingError) return json({ ok: false, error: openingError.message }, 400)
          left = Math.round((left - take) * 100) / 100
        }

        const { data: entries, error: entriesError } = await client
          .from('tw_entries')
          .select('id,amount,paid,entry_date,seq')
          .eq('farmer_id', farmerId)
          .order('entry_date', { ascending: true })
          .order('seq', { ascending: true })
          .limit(500)
        if (entriesError) return json({ ok: false, error: entriesError.message }, 400)
        for (const e of (entries || [])) {
          if (left <= 0.01) break
          const due = num(e.amount) - num(e.paid)
          if (due <= 0.01) continue
          const take = Math.min(left, due)
          const { error: aerr } = await client
            .from('tw_payment_allocations')
            .upsert(
              { payment_id: pay.id, entry_id: e.id, amount: take },
              { onConflict: 'payment_id,entry_id' }
            )
          if (aerr) return json({ ok: false, error: aerr.message }, 400)
          alloc.push({ entry_id: e.id, amount: take })
          const { error: entryPaidError } = await client
            .from('tw_entries').update({ paid: num(e.paid) + take }).eq('id', e.id)
          if (entryPaidError) return json({ ok: false, error: entryPaidError.message }, 400)
          left = Math.round((left - take) * 100) / 100
        }

        /* ऐप के पढ़ने वाले फ़ॉर्मैट में भी */
        const mirrored = await mirror(client, 'payments', pay.id, {
          id: pay.id, date: pay.pay_date,
          farmer: String(body.farmer_name || ''), farmer_id: farmerId,
          crop: String(body.crop || ''), amount,
          mode: pay.mode === 'upi' ? 'ऑनलाइन' : 'नगद',
          season: String(body.season_label || ''),
          note: tag(pay.id, String(body.note || '')),
        })
        if (!mirrored) return json({ ok: false, error: 'payment mirror write failed' }, 500)

        return json({ ok: true, payment: pay, allocated: alloc, remaining: Math.max(0, left) })
      }

      /* ---------------- किसान का हिसाब ---------------- */
      case 'balance': {
        if (!(await pinAllowed(client, String(body.pin || ''), ip))) {
          return json({ ok: false, error: 'PIN ग़लत है' }, 403)
        }
        const { data, error } = await client
          .from('v_farmer_balance')
          .select('*')
          .eq('farmer_id', String(body.farmer_id || ''))
          .limit(1)
        if (error) return json({ ok: false, error: error.message }, 400)
        const { data: fifo, error: fifoError } = await client
          .from('v_entry_fifo')
          .select('*')
          .eq('farmer_id', String(body.farmer_id || ''))
          .order('entry_date', { ascending: true })
          .order('seq', { ascending: true })
        if (fifoError) return json({ ok: false, error: fifoError.message }, 400)
        return json({ ok: true, balance: (data || [])[0] || null, entries: fifo || [] })
      }

      /* ---------------- डैशबोर्ड के आँकड़े ---------------- */
      case 'summary': {
        if (!(await pinAllowed(client, String(body.pin || ''), ip))) {
          return json({ ok: false, error: 'PIN ग़लत है' }, 403)
        }
        const { data: bal, error: balanceError } = await client.from('v_farmer_balance').select('*').limit(500)
        if (balanceError) return json({ ok: false, error: balanceError.message }, 400)
        const { data: tally, error: tallyError } = await client
          .from('v_evening_tally')
          .select('*')
          .order('day', { ascending: false })
          .limit(30)
        if (tallyError) return json({ ok: false, error: tallyError.message }, 400)
        const { data: pnl, error: pnlError } = await client.from('v_season_pnl').select('*').limit(20)
        if (pnlError) return json({ ok: false, error: pnlError.message }, 400)
        const rows = bal || []
        const sum = (k: string) => rows.reduce((a: number, r: any) => a + num(r[k]), 0)
        return json({
          ok: true,
          farmers: rows.length,
          billed: sum('billed'),
          paid: sum('paid'),
          pending: sum('pending'),
          opening_due: sum('opening_due'),
          tally: tally || [],
          seasons: pnl || [],
        })
      }

      /* ---------------- पुराना डेटा (tw_rows) → नई टेबल ---------------- */
      case 'import-legacy': {
        if (!(await pinAllowed(client, String(body.pin || ''), ip))) {
          return json({ ok: false, error: 'PIN ग़लत है' }, 403)
        }
        /* Mass import is a deliberate migration operation, not an entry-page
           action. It stays disabled unless an operator explicitly enables it. */
        if (Deno.env.get('ALLOW_LEGACY_IMPORT') !== 'true') {
          return json({ ok: false, error: 'legacy import is disabled' }, 403)
        }
        const { data: rows, error } = await client.from('tw_rows').select('*').limit(5000)
        if (error) return json({ ok: false, error: error.message }, 400)
        let farmers = 0, entries = 0, payments = 0
        for (const r of rows || []) {
          const d = (r.data || {}) as any
          const tbl = String(r.tbl || '')
          if (tbl === 'farmers' && d.id) {
            const { error: farmerError } = await client.from('tw_farmers').upsert({
              id: String(d.id), name: String(d.name || '—'), mobile: d.mobile || null,
              village: d.village || null, field_name: d.fieldName || d.field_name || null,
              land_acres: d.land != null ? num(d.land) : null, label: d.label || null,
              status: 'active', raw: d,
            }, { onConflict: 'id' })
            if (farmerError) return json({ ok: false, error: farmerError.message }, 400)
            farmers++
          } else if (tbl === 'diary' && d.id) {
            const { error: entryError } = await client.from('tw_entries').upsert({
              id: String(d.id), seq: d.seq != null ? num(d.seq) : null,
              entry_date: String(d.date || today()), entry_time: d.time || null,
              farmer_id: String(d.farmerId || ''), field_name: d.fieldName || null,
              crop: d.crop || null, season_id: d.seasonId || null,
              impl_id: d.implId || null, impl_name: d.implName || null, unit: d.unit || null,
              qty: num(d.qty), rate_manual: d.rate != null ? num(d.rate) : null,
              amount: num(d.amount), paid: num(d.paid), mode: d.mode || null,
              note: d.note || null, locked: true, raw: d,
            }, { onConflict: 'id' })
            if (entryError) return json({ ok: false, error: entryError.message }, 400)
            entries++
          } else if (tbl === 'payments' && d.id) {
            const { error: paymentError } = await client.from('tw_payments').upsert({
              id: String(d.id), farmer_id: String(d.farmerId || ''),
              pay_date: String(d.date || today()), amount: num(d.amount),
              mode: d.mode || null, note: d.note || null, raw: d,
            }, { onConflict: 'id' })
            if (paymentError) return json({ ok: false, error: paymentError.message }, 400)
            payments++
          }
        }
        return json({ ok: true, farmers, entries, payments, total: (rows || []).length })
      }

      default:
        return json({ ok: false, error: 'अज्ञात काम: ' + action, actions: ACTIONS }, 400)
    }
  } catch (e) {
    console.error('Unhandled Edge request error', e)
    return json({ ok: false, error: 'server request failed' }, 500)
  }
})

const ACTIONS = [
  'ping', 'farmers', 'write-farmer', 'write-entry', 'write-payment',
  'balance', 'summary', 'import-legacy',
]
