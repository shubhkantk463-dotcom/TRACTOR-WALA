import fs from 'node:fs'
import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const sourcePath = path.join(ROOT, 'supabase/functions/tw-api/index.ts')
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-edge-test-'))
const transformedPath = path.join(tempDir, 'index.mts')
let source = fs.readFileSync(sourcePath, 'utf8')
source = source.replace(
  "import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1'",
  'const createClient = globalThis.__createClient'
)
if (source.includes('https://esm.sh/')) throw new Error('import replacement failed')
fs.writeFileSync(transformedPath, source)

let currentState
let currentCaptures
globalThis.__env = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_ANON_KEY: 'public-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'must-not-be-used',
}
globalThis.Deno = {
  env: { get: (name) => globalThis.__env[name] || null },
  serve: (handler) => { globalThis.__handler = handler },
}
globalThis.__createClient = (url, key, options) => {
  currentCaptures.client = { url, key, options }
  return makeClient(currentState, currentCaptures)
}

class Query {
  constructor(table, state, captures) {
    this.table = table; this.state = state; this.captures = captures
    this.op = 'select'; this.filters = {}; this.row = null; this.options = {}; this.singleFlag = false
  }
  select(columns, options = {}) {
    if (this.op !== 'upsert' && this.op !== 'update') this.op = 'select'
    this.columns = columns; this.options = options; return this
  }
  eq(key, value) { this.filters[key] = value; return this }
  limit(value) { this.limitN = value; return this }
  order() { return this }
  upsert(row, options = {}) { this.op = 'upsert'; this.row = row; this.options = options; return this }
  update(row) { this.op = 'update'; this.row = row; return this }
  single() { this.singleFlag = true; return this }
  then(resolve, reject) { return Promise.resolve(this.execute()).then(resolve, reject) }
  execute() {
    const { table, op, state, captures } = this
    captures.operations.push({ table, op, row: this.row, filters: this.filters, options: this.options })
    const injected = state.errors[`${table}:${op}`]
    if (injected) return { data: null, error: { message: injected }, count: null }
    if (table === 'tw_settings' && op === 'select') {
      return { data: state.settingsMissing ? [] : [{ value: state.settings }], error: null }
    }
    if (table === 'tw_farmers' && op === 'select') return { data: state.farmers, error: null }
    if (table === 'tw_farmers' && op === 'upsert') {
      return { data: { ...this.row, created_at: '2026-12-18T12:00:00+00:00' }, error: null }
    }
    if (table === 'tw_entries' && op === 'select' && this.options.head) {
      return { data: null, error: null, count: 2 }
    }
    if (table === 'tw_entries' && op === 'upsert') return { data: { ...this.row }, error: null }
    if (table === 'tw_rows' && op === 'upsert') return { data: null, error: null }
    if (table === 'tw_rows' && op === 'select') return { data: state.rows || [], error: null }
    if (op === 'select') return { data: [], error: null, count: 0 }
    return { data: null, error: null }
  }
}

function makeClient(state, captures) {
  return {
    from: (table) => new Query(table, state, captures),
    rpc: async (name) => {
      captures.rpc.push(name)
      if (state.throwRpc) throw new Error(state.throwRpc)
      if (state.errors[`rpc:${name}`]) return { data: null, error: { message: state.errors[`rpc:${name}`] } }
      return { data: { ok: true }, error: null }
    },
  }
}

await import(pathToFileURL(transformedPath).href + '?' + Date.now())
const handler = globalThis.__handler
assert.equal(typeof handler, 'function')

const salt = crypto.randomUUID()
const pin = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000))
const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + '|' + pin))))
  .map((b) => b.toString(16).padStart(2, '0')).join('')
let sequence = 0
let passed = 0

async function request(action, options = {}) {
  currentCaptures = { operations: [], rpc: [], client: null }
  currentState = {
    settings: { salt, hash, len: 6 }, settingsMissing: false,
    farmers: [{ id: 'K1', name: 'Test Farmer', created_at: '2026-12-18T12:00:00+00:00' }],
    errors: {}, ...(options.state || {}),
  }
  const method = options.method || 'POST'
  const headers = {
    Authorization: 'Bearer caller-jwt',
    'x-forwarded-for': options.ip || `198.51.100.${++sequence}`,
    ...(options.headers || {}),
  }
  let body
  if (method !== 'GET' && method !== 'OPTIONS') {
    body = options.rawBody !== undefined ? options.rawBody : JSON.stringify(options.body || {})
    headers['Content-Type'] = 'application/json'
  }
  const req = new Request(`https://functions.test/${action ? '?action=' + action : ''}`, { method, headers, body })
  const response = await handler(req)
  const text = await response.text()
  let payload = null
  try { payload = JSON.parse(text) } catch {}
  return { status: response.status, payload, text, captures: currentCaptures }
}

async function ok(name, fn) { await fn(); passed++; console.log('✅', name) }

await ok('GET is rejected and OPTIONS remains available', async () => {
  const get = await request('ping', { method: 'GET' })
  assert.equal(get.status, 405)
  const options = await request('ping', { method: 'OPTIONS' })
  assert.equal(options.status, 200)
})
await ok('ping uses read-only RPC and preserves caller JWT without service key', async () => {
  const r = await request('ping')
  assert.equal(r.status, 200); assert.equal(r.payload.ok, true)
  assert.deepEqual(r.captures.rpc, ['tw_keepalive_ping'])
  assert.equal(r.captures.client.key, 'public-anon-key')
  assert.equal(r.captures.client.options.global.headers.Authorization, 'Bearer caller-jwt')
  assert.equal(r.payload.rows, undefined)
})
await ok('ping failure is sanitized and unavailable', async () => {
  const r = await request('ping', { state: { errors: { 'rpc:tw_keepalive_ping': 'secret internal detail' } } })
  assert.equal(r.status, 503); assert.equal(r.payload.ok, false)
  assert.equal(r.text.includes('secret internal detail'), false)
})
await ok('missing PIN cannot read farmers', async () => {
  const r = await request('farmers', { body: {} })
  assert.equal(r.status, 403); assert.equal(r.payload.farmers, undefined)
})
await ok('wrong PIN cannot read farmers', async () => {
  const r = await request('farmers', { body: { pin: '000000' } })
  assert.equal(r.status, 403); assert.equal(r.payload.farmers, undefined)
})
await ok('PIN settings error fails closed', async () => {
  const r = await request('farmers', { body: { pin }, state: { errors: { 'tw_settings:select': 'RLS unavailable' } } })
  assert.equal(r.status, 403); assert.equal(r.payload.farmers, undefined)
})
await ok('missing PIN setting fails closed', async () => {
  const r = await request('farmers', { body: { pin }, state: { settingsMissing: true } })
  assert.equal(r.status, 403); assert.equal(r.payload.farmers, undefined)
})
await ok('valid ephemeral PIN returns expected farmer shape', async () => {
  const r = await request('farmers', { body: { pin } })
  assert.equal(r.status, 200); assert.equal(r.payload.ok, true)
  assert.equal(r.payload.farmers[0].id, 'K1'); assert.ok(r.payload.farmers[0].created_at)
})
await ok('five failures block even a subsequently correct PIN for that IP', async () => {
  const ip = '203.0.113.50'
  for (let i = 0; i < 5; i++) {
    const bad = await request('farmers', { ip, body: { pin: '000000' } })
    assert.equal(bad.status, 403)
  }
  const good = await request('farmers', { ip, body: { pin } })
  assert.equal(good.status, 403)
})
await ok('write-farmer preserves relational createdAt in mirror', async () => {
  const r = await request('write-farmer', { body: { pin, id: 'K_NEW', name: 'Fresh Farmer' } })
  assert.equal(r.status, 200); assert.equal(r.payload.farmer.id, 'K_NEW')
  const mirror = r.captures.operations.find((o) => o.table === 'tw_rows' && o.op === 'upsert')
  assert.ok(mirror); assert.equal(mirror.row.data.createdAt, '2026-12-18T12:00:00+00:00')
  assert.equal(r.captures.client.options.global.headers.Authorization, 'Bearer caller-jwt')
})
await ok('farmer mirror failure never returns false success', async () => {
  const r = await request('write-farmer', { body: { pin, name: 'Fresh Farmer' }, state: { errors: { 'tw_rows:upsert': 'mirror failed' } } })
  assert.equal(r.status, 500); assert.equal(r.payload.ok, false)
})
await ok('write-entry uses one sequence in relational and mirror payloads', async () => {
  const r = await request('write-entry', { body: { pin, id: 'E_NEW', farmer_id: 'K1', farmer_name: 'Test Farmer', entry_date: '2026-12-18', qty: 2, rate_manual: 100, amount: 200 } })
  assert.equal(r.status, 200); assert.equal(r.payload.seq, 3); assert.equal(r.payload.entry.seq, 3)
  const mirror = r.captures.operations.find((o) => o.table === 'tw_rows' && o.op === 'upsert')
  assert.ok(mirror); assert.equal(mirror.row.data.seq_no, 3); assert.equal(mirror.row.data.farmer_id, 'K1')
})
await ok('entry mirror failure never returns false success', async () => {
  const r = await request('write-entry', { body: { pin, farmer_id: 'K1', qty: 1 }, state: { errors: { 'tw_rows:upsert': 'mirror failed' } } })
  assert.equal(r.status, 500); assert.equal(r.payload.ok, false)
})
await ok('legacy mass import is disabled by default', async () => {
  const r = await request('import-legacy', { body: { pin } })
  assert.equal(r.status, 403); assert.equal(r.payload.ok, false)
  assert.equal(r.captures.operations.some((o) => o.table === 'tw_rows' && o.op === 'select'), false)
})
await ok('malformed and oversized JSON are rejected', async () => {
  const malformed = await request('ping', { rawBody: '{bad' })
  assert.equal(malformed.status, 400)
  const large = await request('ping', { rawBody: 'x'.repeat(65537) })
  assert.equal(large.status, 413)
})
await ok('balance secondary read errors never return false success', async () => {
  const r = await request('balance', { body: { pin, farmer_id: 'K1' }, state: { errors: { 'v_entry_fifo:select': 'fifo unavailable' } } })
  assert.equal(r.status, 400); assert.equal(r.payload.ok, false)
})
await ok('summary secondary read errors never return zero-filled success', async () => {
  const r = await request('summary', { body: { pin }, state: { errors: { 'v_evening_tally:select': 'tally unavailable' } } })
  assert.equal(r.status, 400); assert.equal(r.payload.ok, false)
})
await ok('enabled legacy import still stops on a write error', async () => {
  globalThis.__env.ALLOW_LEGACY_IMPORT = 'true'
  try {
    const r = await request('import-legacy', {
      body: { pin },
      state: {
        rows: [{ tbl: 'farmers', data: { id: 'K1', name: 'Fixture' } }],
        errors: { 'tw_farmers:upsert': 'write rejected' },
      },
    })
    assert.equal(r.status, 400); assert.equal(r.payload.ok, false)
    assert.equal(r.payload.farmers, undefined)
  } finally { delete globalThis.__env.ALLOW_LEGACY_IMPORT }
})
await ok('unhandled exception details are not returned to the client', async () => {
  const r = await request('ping', { state: { throwRpc: 'secret catch detail' } })
  assert.equal(r.status, 500); assert.equal(r.payload.ok, false)
  assert.equal(r.text.includes('secret catch detail'), false)
})

console.log(`PASS ${passed} Edge behavior checks`)
fs.rmSync(tempDir, { recursive: true, force: true })
