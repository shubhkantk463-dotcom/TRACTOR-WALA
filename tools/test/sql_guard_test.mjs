import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const db = new PGlite()
await db.waitReady
const sql = fs.readFileSync(path.join(ROOT, 'supabase/farmer-deletion-guard.sql'), 'utf8')
await db.exec(`
  create table public.tw_rows (id text primary key, tbl text not null, data jsonb not null default '{}', household_id uuid not null, v bigint not null default 0, updated_at timestamptz not null default now());
  create table public.tw_farmers (id text primary key, household_id uuid not null, name text not null, created_at timestamptz not null default now(), raw jsonb not null default '{}');
  create table public.tw_entries (id text primary key, household_id uuid not null, farmer_id text, created_at timestamptz not null default now(), raw jsonb not null default '{}');
  create table public.tw_payments (id text primary key, household_id uuid not null, farmer_id text, created_at timestamptz not null default now(), raw jsonb not null default '{}');
  create table public.tw_openings (id text primary key, household_id uuid not null, farmer_id text, created_at timestamptz not null default now(), raw jsonb not null default '{}');
  create table public.tw_bookings (id text primary key, household_id uuid not null, farmer_id text, created_at timestamptz not null default now(), raw jsonb not null default '{}');
  create table public.tw_payment_allocations (id bigserial primary key, household_id uuid not null, payment_id text not null, entry_id text not null);
`)
await db.exec(sql)
const h1 = '11111111-1111-1111-1111-111111111111'
const h2 = '22222222-2222-2222-2222-222222222222'
const h3 = '33333333-3333-3333-3333-333333333333'
const T = Date.now()
let passed = 0
async function ok(name, fn) { await fn(); passed++; console.log('✅', name) }
async function blocked(name, fn) {
  let error = ''
  try { await fn() } catch (e) { error = String(e.message || e) }
  if (!error.includes('TRACTOR_WALA_DELETED_FARMER')) throw new Error(name + ' was not blocked: ' + error)
  passed++; console.log('✅', name)
}
const row = (id, tbl, data, hh=h1) => db.query('insert into tw_rows(id,tbl,data,household_id) values($1,$2,$3::jsonb,$4)', [id,tbl,JSON.stringify(data),hh])
const relFarmer = (id, name, created, hh=h3) => db.query('insert into tw_farmers(id,household_id,name,created_at) values($1,$2,$3,to_timestamp($4/1000.0))', [id,hh,name,created])
const relEntry = (id, farmer, hh=h3, raw={}) => db.query('insert into tw_entries(id,household_id,farmer_id,raw) values($1,$2,$3,$4::jsonb)', [id,hh,farmer,JSON.stringify(raw)])
const relPayment = (id, farmer, hh=h3) => db.query('insert into tw_payments(id,household_id,farmer_id) values($1,$2,$3)', [id,hh,farmer])
await ok('epoch helper rejects zero blank negative and invalid values', async () => {
  const r = await db.query("select public.tw_deletion_epoch_ms('0') z, public.tw_deletion_epoch_ms('') b, public.tw_deletion_epoch_ms('-2') n, public.tw_deletion_epoch_ms('not-a-date') x, public.tw_deletion_epoch_ms('1000') p")
  const v = r.rows[0]; if (Number(v.z)!==0 || Number(v.b)!==0 || Number(v.n)!==0 || Number(v.x)!==0 || Number(v.p)!==1000) throw new Error(JSON.stringify(v))
})
await ok('epoch helper accepts ISO timestamps', async () => {
  const r = await db.query("select public.tw_deletion_epoch_ms('1970-01-01T00:00:01+00:00') n")
  if (Number(r.rows[0].n)!==1000) throw new Error(JSON.stringify(r.rows[0]))
})
await ok('existing stale row can be present before marker', () => row('farmers_K001','farmers',{id:'K001',name:'Ram',createdAt:T-1000}))
await ok('relational old rows can be present before marker', async () => {
  await relFarmer('R001','Rel Ram',T-1000)
  await relEntry('re_old','R001')
  await relPayment('rp_old','R001')
})
await ok('tombstone insert allowed', () => row('deletions_farmer_K001_K002','deletions',{id:'farmer_K001_K002',farmerId:'K001',farmerIds:['K001','K002'],name:'Ram',nameKey:'ram',deletedAt:T,rows:{farmers:['K001','K002'],diary:['e1'],payments:['p1'],opening:['o1'],bookings:['b1']}}))
await ok('relational tombstone insert allowed', () => row('deletions_rel','deletions',{id:'deletions_rel',farmerId:'R001',farmerIds:['R001'],name:'Rel Ram',nameKey:'rel ram',deletedAt:T,rows:{farmers:['R001'],diary:['re_old'],payments:['rp_old']}},h3))
await ok('marker does not physically delete existing row', async () => {
  const r = await db.query("select count(*)::int n from tw_rows where id='farmers_K001'")
  if (r.rows[0].n !== 1) throw new Error('stale row physically deleted')
})
await blocked('generic direct deleted farmer blocked', () => row('farmers_K002','farmers',{id:'K002',name:'Ram',createdAt:T+1000}))
await blocked('generic deleted farmer linked entry blocked', () => row('diary_e2','diary',{id:'e2',farmer_id:'K001',farmer:'Ram'}))
await blocked('captured row ID blocked even with fresh farmer ID', () => row('diary_e1','diary',{id:'e1',farmer_id:'K1000',farmer:'Ram',farmerCreatedAt:T}))
await blocked('unknown stale same-name farmer blocked', () => row('farmers_K999','farmers',{id:'K999',name:'  RAM   ',createdAt:T-1}))
await blocked('missing createdAt is not fresh proof', () => row('farmers_K3000','farmers',{id:'K3000',name:'Ram'}))
await blocked('numeric zero createdAt is not fresh proof', () => row('farmers_K4000','farmers',{id:'K4000',name:'Ram',createdAt:0}))
await ok('fresh same-name farmer ID allowed', () => row('farmers_K1000','farmers',{id:'K1000',name:'Ram',createdAt:T+1}))
await ok('same-millisecond fresh farmer ID allowed', () => row('farmers_K2000','farmers',{id:'K2000',name:'Ram',createdAt:T}))
await ok('unrelated farmer allowed', () => row('farmers_K5000','farmers',{id:'K5000',name:'Sita',createdAt:T-1}))
await ok('fresh linked entry inherits farmer proof', () => row('diary_e4','diary',{id:'e4',farmer_id:'K1000',farmer:'Ram'}))
await ok('explicit fresh linked proof allowed', () => row('diary_e6','diary',{id:'e6',farmer_id:'K6000',farmer:'Ram',farmerCreatedAt:T}))
await blocked('stale linked row cannot use its own new updatedAt as proof', () => row('diary_e7','diary',{id:'e7',farmer_id:'K7000',farmer:'Ram',createdAt:T+5000,updatedAt:T+5000}))
await blocked('deleted farmer field blocked', () => row('fields_f1','fields',{id:'f1',farmerId:'K001',name:'Main'}))
await ok('fresh farmer field allowed', () => row('fields_f2','fields',{id:'f2',farmerId:'K1000',name:'Main'}))
await ok('unrelated table keeps old behavior', () => row('expenses_x1','expenses',{id:'x1',farmer_id:'K001'}))
await ok('same farmer ID in another household allowed', () => row('farmers_h2_K001','farmers',{id:'K001',name:'Ram',createdAt:T-1000},h2))
await ok('marker update allowed', () => db.query("update tw_rows set data=jsonb_set(data,'{updatedAt}','123') where tbl='deletions'"))
await blocked('existing allowed row cannot be updated into deleted ID', async () => {
  await row('farmers_K003','farmers',{id:'K003',name:'Sita',createdAt:T-1000})
  await db.query("update tw_rows set data='{\"id\":\"K001\",\"name\":\"Ram\"}' where id='farmers_K003'")
})
await blocked('relational direct deleted farmer blocked despite fresh timestamp', () => relFarmer('R001','Rel Ram',T+1000))
await blocked('relational unknown stale same-name farmer blocked', () => relFarmer('R999','Rel Ram',T-1))
await ok('relational same-millisecond fresh farmer allowed', () => relFarmer('R1000','Rel Ram',T))
await blocked('relational deleted entry blocked', () => relEntry('re_new_deleted','R001'))
await ok('relational fresh entry allowed', () => relEntry('re_new_fresh','R1000'))
await blocked('relational deleted payment blocked', () => relPayment('rp_new_deleted','R001'))
await ok('relational fresh payment allowed', () => relPayment('rp_new_fresh','R1000'))
await blocked('allocation for captured deleted entry blocked', () => db.query('insert into tw_payment_allocations(household_id,payment_id,entry_id) values($1,$2,$3)',[h3,'rp_new_fresh','re_old']))
await ok('allocation for fresh rows allowed', () => db.query('insert into tw_payment_allocations(household_id,payment_id,entry_id) values($1,$2,$3)',[h3,'rp_new_fresh','re_new_fresh']))
console.log('PASS', passed)
await db.close()
