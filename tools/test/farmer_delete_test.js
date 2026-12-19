#!/usr/bin/env node
/* TRACTOR WALA — permanent farmer delete regression test
 * Run: node tools/test/farmer_delete_test.js
 * No network, no Playwright and no live backend required.
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { webcrypto } = require('crypto');

const ROOT = path.resolve(__dirname, '../..');
const store = new Map();
const localStorage = {
  getItem: (k) => store.has(k) ? store.get(k) : null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k)
};
localStorage.setItem('tw_sync_cfg_v2', JSON.stringify({
  firebase: { on: false }, supabase: { on: false }, auto: false,
  pollSec: 9999, includeDemo: false
}));

const document = {
  hidden: false,
  readyState: 'loading',
  getElementById: () => null,
  addEventListener: () => {},
  removeEventListener: () => {}
};
const context = {
  console, localStorage, document,
  setTimeout: () => 0, clearTimeout: () => {},
  setInterval: () => 0, clearInterval: () => {},
  fetch: async () => { throw new Error('Unexpected network call in offline test'); },
  AbortController, TextEncoder, TextDecoder, URLSearchParams,
  crypto: webcrypto,
  btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
  atob: (s) => Buffer.from(s, 'base64').toString('binary'),
  location: { protocol: 'file:', search: '', pathname: '/index.html', hash: '', host: 'localhost' },
  history: { replaceState: () => {} },
  addEventListener: () => {}, removeEventListener: () => {}
};
context.window = context;
context.globalThis = context;
vm.createContext(context);

function load(rel) {
  const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  vm.runInContext(code, context, { filename: rel });
}
function ids(arr) { return (arr || []).map((x) => x.id).sort(); }
function check(name, condition) {
  assert.ok(condition, name);
  console.log('  ✅ ' + name);
}

if (process.env.TW_TEST_BUILT === '1') {
  // Test the actual single-file artifact served by GitHub Pages, not only src/.
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const scripts = Array.from(html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))
    .map((m) => m[1]).filter((s) => s.trim());
  assert.ok(scripts.length > 0, 'built inline script missing');
  scripts.forEach((code, i) => vm.runInContext(code, context, { filename: 'index.html:inline-' + i }));
  vm.runInContext('TW.boot()', context);
  console.log('Testing built index.html (' + scripts.length + ' inline script)');
} else {
  load('src/js/db.js');
  vm.runInContext('TW.boot()', context);
  load('src/js/sync.js');
}

const TW = context.TW;
const now = Date.now();
const farmer = (id, name) => ({ id, name, phone: '', village: '', note: '', createdAt: now, updatedAt: now });
const linked = (id, farmerId) => ({ id, farmerId, createdAt: now, updatedAt: now });

// Recoverable archive must retain its old meaning.
TW.db.farmers = [farmer('K003', 'सीता देवी')];
TW.setArchived('K003', true);
check('archive farmer record recoverable rehta hai', TW.isArchived('K003') && !!TW.farmerById('K003'));
TW.setArchived('K003', false);

// Two IDs with the same name form one profile; K003 must remain untouched.
TW.db.farmers = [farmer('K001', 'रामजी यादव'), farmer('K002', 'रामजी यादव'), farmer('K003', 'सीता देवी')];
TW.db.fields = [linked('fl1', 'K001'), linked('fl2', 'K002'), linked('fl3', 'K003')];
TW.db.entries = [linked('e1', 'K001'), linked('e2', 'K002'), linked('e3', 'K003')];
TW.db.payments = [linked('p1', 'K001'), linked('p2', 'K002'), linked('p3', 'K003')];
TW.db.openings = [linked('o1', 'K001'), linked('o2', 'K002'), linked('o3', 'K003')];
TW.db.bookings = [linked('b1', 'K001'), linked('b2', 'K002'), linked('b3', 'K003')];

const deleted = TW.deleteFarmer('K001');
check('delete marker banta hai', !!deleted && TW.db.deletions.length === 1);
check('same-name linked accounts delete hote hain', JSON.stringify(ids(TW.db.farmers)) === JSON.stringify(['K003']));
check('linked fields delete hote hain', JSON.stringify(ids(TW.db.fields)) === JSON.stringify(['fl3']));
check('linked entries delete hote hain', JSON.stringify(ids(TW.db.entries)) === JSON.stringify(['e3']));
check('linked payments delete hote hain', JSON.stringify(ids(TW.db.payments)) === JSON.stringify(['p3']));
check('linked openings delete hote hain', JSON.stringify(ids(TW.db.openings)) === JSON.stringify(['o3']));
check('linked bookings delete hote hain', JSON.stringify(ids(TW.db.bookings)) === JSON.stringify(['b3']));
check('doosra farmer aur uska data safe rehta hai', TW.farmerById('K003') && !TW.isFarmerDeleted('K003'));
check('marker mein saare linked row IDs capture hote hain',
  JSON.stringify((deleted.rows.diary || []).slice().sort()) === JSON.stringify(['e1', 'e2']) &&
  JSON.stringify((deleted.rows.payments || []).slice().sort()) === JSON.stringify(['p1', 'p2']));

const persisted = JSON.parse(localStorage.getItem('tw_db_v1'));
check('delete localStorage mein turant persist hota hai',
  !persisted.farmers.some((f) => f.id === 'K001') && persisted.deletions.length === 1);

// A new farmer with the same name must get a fresh ID, not a tombstoned ID.
const replacement = TW.ensureFarmer('रामजी यादव', '9999999999', 'नया गाँव');
check('usi naam ke naye farmer ko fresh ID milti hai', replacement.created && replacement.farmer.id === 'K004');
check('naya farmer purane delete marker se block nahi hota', !TW.isFarmerDeleted(replacement.farmer.id));
const replacementPayload = TW.sync.buildPayload(TW.sync.TABLES.farmers, [replacement.farmer])[0];
check('farmer createdAt sync payload aur fromRow round-trip mein preserve hota hai',
  Number(replacementPayload.createdAt) === Number(replacement.farmer.createdAt) &&
  Number(TW.sync.TABLES.farmers.fromRow(replacementPayload).createdAt) === Number(replacement.farmer.createdAt));
const zeroCreatedPayload = TW.sync.buildPayload(TW.sync.TABLES.farmers,
  [Object.assign({}, replacement.farmer, { createdAt: 0 })])[0];
check('numeric zero createdAt galat Date.parse date nahi banta', zeroCreatedPayload.createdAt === 0);

// Simulate stale rows arriving from Firebase/Supabase after deletion.
TW.sync.mergeTable('farmers', [{ id: 'K001', name: 'रामजी यादव', mobile: 'old', village: 'old', note: '[tw:K001]', updatedAt: 1 }]);
check('stale farmer sync se wapas nahi aata', !TW.farmerById('K001'));
check('stale same-name row naye farmer ko overwrite nahi karta', TW.farmerById('K004').phone === '9999999999');

// Reproduce the reported return-after-refresh with a different remote ID.
// Name-only matching used to overwrite K004; ID-only matching alone would
// incorrectly resurrect K999 as another visible same-name account.
TW.sync.mergeTable('farmers', [{ id: 'K999', name: 'रामजी यादव', mobile: 'OLD', note: '[tw:K999]', updatedAt: now + 1000 }]);
check('unknown stale same-name ID na overwrite karta hai na wapas aata hai',
  !TW.farmerById('K999') && TW.farmerById('K004').phone === '9999999999');
TW.sync.mergeTable('farmers', [{ id: 'K1000', name: 'रामजी यादव', mobile: 'NEW', note: '[tw:K1000]',
  createdAt: now + 2000, updatedAt: now + 2000 }]);
check('explicit fresh createdAt wala same-name remote ID safe sync hota hai',
  !!TW.farmerById('K1000') && TW.farmerById('K1000').phone === 'NEW' &&
  Number(TW.farmerById('K1000').createdAt) === now + 2000 &&
  TW.farmerById('K004').phone === '9999999999' && TW.farmerById('K004').id !== TW.farmerById('K1000').id);

// A legacy update has no createdAt; the existing local fresh ID is its proof.
// Equality covers delete and recreate happening within the same millisecond.
replacement.farmer.createdAt = deleted.deletedAt;
TW.sync.mergeTable('farmers', [{ id: 'K004', name: 'रामजी यादव', mobile: 'FRESH-UPDATE', note: '[tw:K004]', updatedAt: now + 3000 }]);
check('same-ms fresh local ID ka legacy remote update block nahi hota',
  TW.farmerById('K004').phone === 'FRESH-UPDATE' && TW.farmerById('K1000').phone === 'NEW');

TW.sync.mergeTable('diary', [{ id: 'e1', seq_no: 1, date: '2026-01-01', farmer_id: 'K001', bill: 100, total_paid: 0, note: '[tw:e1]', updatedAt: 1 }]);
TW.sync.mergeTable('payments', [{ id: 'p1', date: '2026-01-01', farmer_id: 'K001', amount: 100, note: '[tw:p1]', updatedAt: 1 }]);
TW.sync.mergeTable('opening', [{ id: 'o1', farmer_id: 'K001', amount: 100, note: '[tw:o1]', updatedAt: 1 }]);
TW.sync.mergeTable('bookings', [{ id: 'b1', date: '2026-01-01', farmer_id: 'K001', note: '[tw:b1]', updatedAt: 1 }]);
check('stale linked rows bhi wapas nahi aate',
  !TW.db.entries.some((r) => r.id === 'e1') && !TW.db.payments.some((r) => r.id === 'p1') &&
  !TW.db.openings.some((r) => r.id === 'o1') && !TW.db.bookings.some((r) => r.id === 'b1'));

// A genuinely new row for the replacement farmer must still sync normally.
TW.sync.mergeTable('diary', [{ id: 'e4', seq_no: 4, date: '2026-02-01', farmer_id: 'K004', bill: 200, total_paid: 0, note: '[tw:e4]', updatedAt: now + 1 }]);
check('naye farmer ki nai entry sync hoti hai', TW.db.entries.some((r) => r.id === 'e4' && r.farmerId === 'K004'));
TW.sync.mergeTable('opening', [{ id: 'o4', farmer_id: 'K004', amount: 50, note: '[tw:o4]', updatedAt: now + 1 }]);
check('surviving farmer ka opening balance bhi sync hota hai', TW.db.openings.some((r) => r.id === 'o4' && r.farmerId === 'K004' && r.amount === 50));

// Simulate a second/new device: marker arrives first, then stale backend rows.
const markerPayload = TW.sync.buildPayload(TW.sync.TABLES.deletions, [deleted])[0];
TW.reset(false);
check('local reset par bhi delete marker preserve rehta hai', TW.db.deletions.length === 1);
const originalPurge = TW.purgeDeletion;
let resetPurgeCalls = 0;
TW.purgeDeletion = function (d) { resetPurgeCalls++; return originalPurge(d); };
TW.reset(true);
TW.purgeDeletion = originalPurge;
check('reset(true) preserved markers ko turant reapply karta hai', resetPurgeCalls > 0 && TW.db.deletions.length === 1 && !TW.farmerById('K001'));
// Ab genuinely fresh device simulate karo (uske paas purana local marker ho hi nahi sakta).
TW.db.deletions = [];
TW.save(true, true);
check('naye device par shuru mein marker nahi hota', TW.db.deletions.length === 0);
TW.sync.mergeTable('deletions', [markerPayload]);
check('doosre device par delete marker apply hota hai', TW.db.deletions.length === 1 && TW.isFarmerDeleted('K001'));
TW.sync.mergeTable('farmers', [
  { id: 'K001', name: 'रामजी यादव', note: '[tw:K001]', updatedAt: 1 },
  { id: 'K003', name: 'सीता देवी', note: '[tw:K003]', updatedAt: 1 }
]);
check('naye device par bhi deleted farmer block, baaki farmer allowed',
  !TW.farmerById('K001') && !!TW.farmerById('K003'));

// Even if an old row is manually present in localStorage, boot purges it.
TW.db.farmers.push(farmer('K001', 'रामजी यादव'));
TW.save(true, true);
TW.boot();
check('reload/boot par purani local copy bhi purge hoti hai', !TW.farmerById('K001') && !!TW.farmerById('K003'));

// An old backup without markers must not undo a permanent delete either.
const oldBackup = JSON.parse(JSON.stringify(TW.db));
oldBackup.farmers.push(farmer('K001', 'रामजी यादव'));
oldBackup.deletions = [];
TW.importJSON(JSON.stringify(oldBackup));
check('purani backup import par bhi deleted farmer wapas nahi aata', !TW.farmerById('K001') && TW.db.deletions.length === 1);

// UI wiring smoke checks (the data/sync behavior above is executed, not mocked).
const views = fs.readFileSync(path.join(ROOT, 'src/js/views.js'), 'utf8');
const app = fs.readFileSync(path.join(ROOT, 'src/js/app.js'), 'utf8');
check('har active farmer card par delete button hai', views.includes('farmer-delete-link') && views.includes('data-act="farmer-del"'));
check('UI naya sync-safe delete function call karta hai', app.includes('TW.deleteFarmer(id)'));
check('delete ke liye explicit HANA confirmation hai', app.includes("t !== 'HÀNA' && t !== 'HANA'"));
const deletionGuard = fs.readFileSync(path.join(ROOT, 'supabase/farmer-deletion-guard.sql'), 'utf8');
check('SQL write guard household-scoped hai aur marker/fresh-ID rules rakhta hai',
  deletionGuard.includes('r.household_id = NEW.household_id') &&
  deletionGuard.includes("r.data->'farmerIds' ? v_farmer_id") &&
  deletionGuard.includes("if v_table = 'deletions' then return NEW; end if;") &&
  deletionGuard.includes('nameKey') &&
  deletionGuard.includes('v_created >= v_deleted') &&
  deletionGuard.includes("'fields'") &&
  deletionGuard.includes('tw_payment_allocations'));
check('SQL guard teeno setup paths aur standalone migration mein same hai',
  ['schema.sql', 'private-mode.sql', 'SETUP-ONE-PASTE.sql'].every((name) =>
    fs.readFileSync(path.join(ROOT, 'supabase', name), 'utf8').includes(deletionGuard.trim())));
const edgeNames = ['smooth-responder', 'smooth-function', 'tw-api'];
const edgeSources = edgeNames.map((name) =>
  fs.readFileSync(path.join(ROOT, 'supabase', 'functions', name, 'index.ts'), 'utf8'));
check('Edge farmer list aur mirror fresh createdAt proof dete hain',
  edgeSources.every((source) =>
    source.includes('label,status,created_at') && source.includes('createdAt: (data && data.created_at)')));
check('Teeno entry Edge fallbacks par same tested source hai',
  edgeSources.every((source) => source === edgeSources[0]));
check('Edge PIN/method/mirror failures fail-closed hain aur service key bypass nahi hai',
  edgeSources.every((source) =>
    source.includes("if (req.method !== 'POST')") &&
    source.includes('if (f.until > 0 && Date.now() > f.until)') &&
    source.includes("if (Deno.env.get('ALLOW_LEGACY_IMPORT') !== 'true')") &&
    source.includes('if (!mirrored) return json') &&
    !source.includes('Deno.env.toObject') &&
    !source.includes('env.SUPABASE_SERVICE_ROLE_KEY') &&
    !source.includes('env.SUPABASE_SERVICE_KEY')));

function reply(data, status = 200) {
  const text = typeof data === 'string' ? data : JSON.stringify(data == null ? null : data);
  return {
    ok: status >= 200 && status < 300, status,
    text: async () => text,
    json: async () => (text ? JSON.parse(text) : null)
  };
}
function parsedBody(opts) {
  if (!opts || !opts.body || typeof opts.body !== 'string') return null;
  try { return JSON.parse(opts.body); } catch (e) { return opts.body; }
}
function afterMarkerPage(url) { return /[?&]id=gt\./.test(String(url)); }
function markerReply(url, rows, status = 200) {
  return reply(afterMarkerPage(url) ? [] : rows, status);
}

async function mockedBackendChecks() {
  const S = TW.sync;
  const vaultId = 'v' + '1'.repeat(32);
  localStorage.setItem('tw_vault_v1', JSON.stringify({ id: vaultId, key: '22'.repeat(32), created: now }));
  localStorage.setItem('tw_fb_auth_v1', JSON.stringify({
    email: 'offline@test.invalid', idToken: 'fb-token', expiresAt: Date.now() + 3600000
  }));
  localStorage.setItem('tw_sync_cfg_v2', JSON.stringify({
    firebase: { on: true, projectId: 'firebase-test', apiKey: 'test', dbUrl: 'https://firebase.test', authDomain: '' },
    supabase: { on: false, url: 'https://sb.test', key: 'public-key', table: 'tw_rows' },
    auto: false, pollSec: 9999, includeDemo: false
  }));
  TW.reset(false);
  TW.db.deletions = [S.TABLES.deletions.fromRow(markerPayload)];
  TW.db.farmers = [farmer('K003', 'सीता देवी')];
  TW.db.fields = []; TW.db.payments = []; TW.db.openings = []; TW.db.bookings = [];
  TW.db.entries = [linked('e_local_stale', 'K001'), linked('e_local_keep', 'K003')];
  TW.save(true, true);

  const remoteDiary = {
    e_remote_stale: { id: 'e_remote_stale', seq_no: 1, date: '2026-01-01', farmer_id: 'K001', bill: 10, total_paid: 0, note: '[tw:e_remote_stale]', updatedAt: 1 },
    e_remote_keep: { id: 'e_remote_keep', seq_no: 2, date: '2026-01-01', farmer_id: 'K003', bill: 20, total_paid: 0, note: '[tw:e_remote_keep]', updatedAt: 1 }
  };
  const fbCalls = [];
  let encryptedPatch = null, mirrorPatch = null;
  context.fetch = async (url, opts = {}) => {
    const method = String(opts.method || 'GET').toUpperCase();
    const call = { url: String(url), method, opts, body: parsedBody(opts) };
    fbCalls.push(call);
    if (method === 'GET' && call.url.includes('/mirror/diary.json')) return reply(remoteDiary);
    if (method === 'GET' && call.url.includes('/diary.json')) return reply(remoteDiary);
    if (method === 'PATCH' && call.url.includes('/mirror/diary.json')) { mirrorPatch = call.body; return reply(call.body || {}); }
    if (method === 'PATCH' && call.url.includes('/diary.json')) { encryptedPatch = call.body; return reply(call.body || {}); }
    return reply({});
  };

  const fbResult = await S.push('diary');
  check('Firebase payload aur mirror se deleted local row upload nahi hota',
    encryptedPatch && encryptedPatch.e_local_keep && !encryptedPatch.e_local_stale &&
    mirrorPatch && mirrorPatch.e_local_keep && !mirrorPatch.e_local_stale);
  check('Firebase remote cleanup targeted hai, unrelated row preserve rehta hai',
    encryptedPatch.e_remote_stale === null && mirrorPatch.e_remote_stale === null &&
    !Object.prototype.hasOwnProperty.call(encryptedPatch, 'e_remote_keep') &&
    !Object.prototype.hasOwnProperty.call(mirrorPatch, 'e_remote_keep') && fbResult.firebase.purged === 1);

  // Deletion can leave the local table empty; cleanup must still run.
  TW.db.entries = [];
  encryptedPatch = null; mirrorPatch = null;
  await S.push('diary');
  check('empty-payload push bhi encrypted aur plain mirror stale rows purge karta hai',
    encryptedPatch && encryptedPatch.e_remote_stale === null && mirrorPatch && mirrorPatch.e_remote_stale === null &&
    !Object.prototype.hasOwnProperty.call(encryptedPatch, 'e_remote_keep') &&
    !Object.prototype.hasOwnProperty.call(mirrorPatch, 'e_remote_keep'));

  // Encrypted write succeeding must not hide a failed mirror write.
  const fbTableBackup = Object.assign({}, S.TABLES);
  Object.keys(S.TABLES).forEach((k) => { if (k !== 'deletions') delete S.TABLES[k]; });
  let failMirror = true, mirrorAttempts = 0;
  context.fetch = async (url, opts = {}) => {
    const method = String(opts.method || 'GET').toUpperCase();
    if (method === 'PUT' && String(url).includes('/mirror/deletions.json')) {
      mirrorAttempts++;
      return failMirror ? reply({ message: 'mirror offline' }, 503) : reply({});
    }
    return reply({});
  };
  try {
    TW.db.deletions = [S.TABLES.deletions.fromRow(markerPayload)];
    S.dirty = true; S.dirtyVersion = (S.dirtyVersion || 0) + 1;
    const failed = await S.push();
    check('Firebase mirror failure encrypted success ke baad bhi dirty retry rakhti hai',
      !!failed.firebase.err && S.dirty === true && mirrorAttempts === 1);
    failMirror = false;
    await S.push();
    check('mirror retry successful hone par dirty clear hota hai', S.dirty === false && mirrorAttempts === 2);
  } finally {
    Object.keys(S.TABLES).forEach((k) => delete S.TABLES[k]);
    Object.assign(S.TABLES, fbTableBackup);
  }

  // Firebase table-specific pull must not bypass or fail open on markers.
  let fbMarkerMode = 'http', fbFarmerReads = 0;
  const fbPullCalls = [];
  context.fetch = async (url, opts = {}) => {
    const call = { url: String(url), method: String(opts.method || 'GET').toUpperCase() };
    fbPullCalls.push(call);
    if (call.url.includes('/deletions.json')) {
      if (fbMarkerMode === 'http') return reply({ message: 'offline' }, 503);
      if (fbMarkerMode === 'decrypt') return reply({ bad: { e: 'ENC:bad' } });
      const row = Object.assign({}, markerPayload, { id: markerPayload.id });
      return reply({ marker: row });
    }
    if (call.url.includes('/farmers.json')) {
      fbFarmerReads++;
      return reply({
        K001: { id: 'K001', name: 'पुराना रामजी', note: '[tw:K001]', updatedAt: 1 },
        K003: { id: 'K003', name: 'सीता देवी', note: '[tw:K003]', updatedAt: 1 }
      });
    }
    return reply({});
  };
  TW.db.farmers = []; TW.db.deletions = []; fbFarmerReads = 0;
  await S.pull('farmers', 'fb');
  check('Firebase marker HTTP failure par koi farmer row merge nahi hota',
    fbFarmerReads === 0 && TW.db.farmers.length === 0 && S.state.firebase.state === 'err');
  fbMarkerMode = 'decrypt'; fbFarmerReads = 0;
  await S.pull('farmers', 'fb');
  check('Firebase marker decrypt failure bhi fail-closed rehta hai',
    fbFarmerReads === 0 && TW.db.farmers.length === 0 && S.state.firebase.state === 'err');
  fbMarkerMode = 'ok'; fbFarmerReads = 0; fbPullCalls.length = 0;
  await S.pull('farmers', 'fb');
  const fbMarkerAt = fbPullCalls.findIndex((c) => c.url.includes('/deletions.json'));
  const fbFarmerAt = fbPullCalls.findIndex((c) => c.url.includes('/farmers.json'));
  check('Firebase table pull marker pehle apply karke stale farmer block karta hai',
    fbMarkerAt >= 0 && fbFarmerAt > fbMarkerAt && !TW.farmerById('K001') && !!TW.farmerById('K003'));

  // Generic Supabase tw_rows transport + member JWT + marker-first pull.
  localStorage.setItem('tw_sync_cfg_v2', JSON.stringify({
    firebase: { on: false }, supabase: { on: true, url: 'https://sb.test', key: 'public-key', table: 'tw_rows' },
    auto: false, pollSec: 9999, includeDemo: false
  }));
  localStorage.setItem('tw_sb_hb_v1', String(Date.now()));
  const previousAuth = TW.auth;
  TW.auth = { tokenSync: () => 'member-jwt', user: () => ({ id: 'member-1' }), token: async () => 'member-jwt' };
  const sbCalls = [];
  let denyMarkerRead = false, sbSecondMarker = null;
  const sbRemote = [
    { tbl: 'deletions', data: markerPayload },
    { tbl: 'farmers', data: { id: 'K001', name: 'पुराना रामजी', note: '[tw:K001]', updatedAt: 1 } },
    { tbl: 'farmers', data: { id: 'K003', name: 'सीता देवी', note: '[tw:K003]', updatedAt: 1 } },
    { tbl: 'diary', data: remoteDiary.e_remote_stale }
  ];
  context.fetch = async (url, opts = {}) => {
    const method = String(opts.method || 'GET').toUpperCase();
    const call = { url: String(url), method, opts, body: parsedBody(opts) };
    sbCalls.push(call);
    if (method === 'POST' && call.url.includes('/rest/v1/tw_rows')) return reply(call.body.map(({id, v}) => ({id, v})));
    if (method === 'GET' && call.url.includes('tbl=eq.deletions')) {
      if (denyMarkerRead) return reply({ message: 'RLS denied' }, 403);
      const m = /[?&]id=gt\.([^&]+)/.exec(call.url);
      const after = m ? decodeURIComponent(m[1]) : '';
      if (after) return reply(sbSecondMarker && after !== sbSecondMarker.id ? [sbSecondMarker] : []);
      return reply([{ id: 'deletions_' + markerPayload.id, data: markerPayload }]);
    }
    if (method === 'GET' && call.url.includes('/rest/v1/tw_rows')) {
      // Bulk response deliberately omits the marker; dedicated read must supply it.
      const bulk = sbRemote.filter((r) => r.tbl !== 'deletions');
      if (sbSecondMarker) bulk.push({ tbl: 'farmers', data: { id: 'K004', name: 'नया रामजी', note: '[tw:K004]', updatedAt: now + 2 } });
      return reply(bulk);
    }
    return reply({});
  };
  await S.push('deletions');
  const sbPost = sbCalls.find((c) => c.method === 'POST');
  check('Supabase generic tw_rows mein deletions marker upsert hota hai',
    sbPost && Array.isArray(sbPost.body) && sbPost.body[0].tbl === 'deletions' &&
    sbPost.body[0].data.farmerIds.indexOf('K001') >= 0 && sbPost.body[0].id.indexOf('deletions_') === 0);
  check('Supabase private member JWT request mein use hota hai',
    sbPost && sbPost.opts.headers.Authorization === 'Bearer member-jwt');

  TW.db.farmers = []; TW.db.entries = []; TW.db.deletions = [];
  await S.pull();
  const sbGet = sbCalls.find((c) => c.method === 'GET');
  const dedicatedMarkerGet = sbCalls.find((c) => c.method === 'GET' && c.url.includes('tbl=eq.deletions'));
  check('pull marker pehle apply karke stale Supabase rows block karta hai',
    !TW.farmerById('K001') && !!TW.farmerById('K003') &&
    !TW.db.entries.some((e) => e.id === 'e_remote_stale') && TW.db.deletions.length === 1);
  check('bulk response se marker chhootne par dedicated deletion read use hota hai', !!dedicatedMarkerGet);
  check('Supabase pull bhi member JWT use karta hai', sbGet && sbGet.opts.headers.Authorization === 'Bearer member-jwt');

  denyMarkerRead = true;
  TW.db.farmers = []; TW.db.entries = []; TW.db.deletions = [];
  await S.pull();
  check('dedicated marker read fail ho to bulk Supabase rows merge nahi hote',
    TW.db.farmers.length === 0 && TW.db.entries.length === 0 && TW.db.deletions.length === 0 && S.state.supabase.state === 'err');
  denyMarkerRead = false;

  sbSecondMarker = { id: 'deletions_farmer_K003', data: {
    id: 'farmer_K003', farmerId: 'K003', farmerIds: ['K003'], name: 'सीता देवी',
    deletedAt: now, updatedAt: now, rows: { diary: [] }
  } };
  TW.db.farmers = []; TW.db.entries = []; TW.db.deletions = [];
  const markerCallsBefore = sbCalls.filter((c) => c.method === 'GET' && c.url.includes('tbl=eq.deletions')).length;
  await S.pull('farmers');
  const markerCallsAfter = sbCalls.filter((c) => c.method === 'GET' && c.url.includes('tbl=eq.deletions')).length;
  check('Supabase marker page 2 bhi apply hota hai aur fresh farmer safe rehta hai',
    markerCallsAfter - markerCallsBefore === 3 && !TW.farmerById('K001') && !TW.farmerById('K003') &&
    !!TW.farmerById('K004') && TW.db.deletions.length === 2);
  sbSecondMarker = null;

  // Restrict the real push loop to one table, then fail once and retry via autoTick.
  const tableBackup = Object.assign({}, S.TABLES);
  Object.keys(S.TABLES).forEach((k) => { if (k !== 'deletions') delete S.TABLES[k]; });
  let attempts = 0, failPush = true, emptyAck = false;
  context.fetch = async (url, opts = {}) => {
    const method = String(opts.method || 'GET').toUpperCase();
    if (method === 'POST' && String(url).includes('/rest/v1/tw_rows')) {
      attempts++;
      return failPush ? reply({ message: 'offline' }, 503) : reply(emptyAck ? [] : parsedBody(opts).map(({id, v}) => ({id, v})));
    }
    return reply([]);
  };
  localStorage.setItem('tw_sync_cfg_v2', JSON.stringify({
    firebase: { on: false }, supabase: { on: true, url: 'https://sb.test', key: 'public-key', table: 'tw_rows' },
    auto: true, pollSec: 9999, includeDemo: false
  }));
  TW.db.deletions = [S.TABLES.deletions.fromRow(markerPayload)];
  S.dirty = true; S.dirtyVersion = (S.dirtyVersion || 0) + 1;
  let dirtyAfterFailure = false, dirtyAfterRetry = true;
  try {
    await S.autoTick();
    dirtyAfterFailure = S.dirty;
    failPush = false;
    emptyAck = true;
    await S.autoTick();
    check('HTTP success without row confirmation stays dirty and leaves confirmation time blank', S.dirty && !S.status().lastSupabaseWrite);
    emptyAck = false;
    await S.autoTick();
    dirtyAfterRetry = S.dirty;
  } finally {
    Object.keys(S.TABLES).forEach((k) => delete S.TABLES[k]);
    Object.assign(S.TABLES, tableBackup);
  }
  check('offline failed push dirty rehta hai aur auto-tick par retry hota hai',
    attempts === 3 && dirtyAfterFailure === true && dirtyAfterRetry === false && S.status().lastSupabaseWrite > 0);

  S.dirty = false;
  TW.boot();
  check('boot local save initial dirty push ke liye mark karta hai', S.dirty === true);
  S.dirty = false;
  const startSync = app.slice(app.indexOf('function startSync'));
  const pushAt = startSync.indexOf('await TW.sync.push()');
  const pullAt = startSync.indexOf('await TW.sync.pull()');
  check('startup dirty push initial pull se pehle hota hai', pushAt >= 0 && pullAt > pushAt);
  const syncSource = process.env.TW_TEST_BUILT === '1'
    ? fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
    : fs.readFileSync(path.join(ROOT, 'src/js/sync.js'), 'utf8');
  const autoConnect = syncSource.slice(syncSource.indexOf('(function autoConnect()'));
  check('sync auto-connect ka alag initial pull startup race nahi banata', !autoConnect.includes('setTimeout(() => pull()'));

  if (previousAuth) TW.auth = previousAuth; else delete TW.auth;
}

async function crossBackendMarkerChecks() {
  const S = TW.sync;
  const previousAuth = TW.auth;
  TW.auth = { tokenSync: () => 'member-jwt', user: () => ({ id: 'member-1' }), token: async () => 'member-jwt' };
  localStorage.setItem('tw_vault_v1', JSON.stringify({ id: 'v' + '1'.repeat(32), key: '22'.repeat(32), created: now }));
  localStorage.setItem('tw_fb_auth_v1', JSON.stringify({
    email: 'offline@test.invalid', idToken: 'fb-token', expiresAt: Date.now() + 3600000
  }));
  localStorage.setItem('tw_sb_hb_v1', String(Date.now()));
  localStorage.setItem('tw_sync_cfg_v2', JSON.stringify({
    firebase: { on: true, projectId: 'firebase-test', apiKey: 'test', dbUrl: 'https://firebase.test', authDomain: '' },
    supabase: { on: true, url: 'https://sb.test', key: 'public-key', table: 'tw_rows' },
    auto: false, pollSec: 9999, includeDemo: false
  }));

  let fbMarkerStatus = 200, sbMarkerStatus = 503;
  let fbFarmerReads = 0, sbBulkReads = 0;
  const stale = { id: 'K001', name: 'रामजी यादव', mobile: 'OLD', note: '[tw:K001]', updatedAt: now + 1000 };
  context.fetch = async (url, opts = {}) => {
    const call = String(url);
    const method = String(opts.method || 'GET').toUpperCase();
    if (method === 'GET' && call.includes('/deletions.json')) {
      return fbMarkerStatus === 200 ? reply({}) : reply({ message: 'firebase marker offline' }, fbMarkerStatus);
    }
    if (method === 'GET' && call.includes('/farmers.json')) { fbFarmerReads++; return reply({ K001: stale }); }
    if (method === 'GET' && call.includes('tbl=eq.deletions')) {
      return sbMarkerStatus === 200 ? reply([]) : reply({ message: 'supabase marker offline' }, sbMarkerStatus);
    }
    if (method === 'GET' && call.includes('/rest/v1/tw_rows')) {
      sbBulkReads++;
      return reply([{ tbl: 'farmers', data: stale }]);
    }
    return reply({});
  };

  TW.reset(false); TW.db.deletions = []; TW.db.farmers = [];
  fbFarmerReads = 0; sbBulkReads = 0;
  const fbDataResult = await S.pull('farmers');
  check('Supabase marker fail ho to Firebase ka stale farmer bhi merge nahi hota',
    fbFarmerReads === 0 && !TW.farmerById('K001') && fbDataResult.ok === false);

  fbMarkerStatus = 503; sbMarkerStatus = 200;
  TW.reset(false); TW.db.deletions = []; TW.db.farmers = [];
  fbFarmerReads = 0; sbBulkReads = 0;
  const sbDataResult = await S.pull('farmers');
  check('Firebase marker fail ho to Supabase ka stale farmer bhi merge nahi hota',
    sbBulkReads === 0 && !TW.farmerById('K001') && sbDataResult.ok === false);

  if (previousAuth) TW.auth = previousAuth; else delete TW.auth;
}

async function lateMarkerCleanupChecks() {
  const S = TW.sync;
  const deletedAt = Number(markerPayload.deletedAt) || now;
  const name = markerPayload.name;
  TW.reset(false);
  TW.db.deletions = [];
  const stale = farmer('K999', name); stale.createdAt = deletedAt - 1000;
  const freshEqual = farmer('K2000', name); freshEqual.createdAt = deletedAt;
  const freshRemote = farmer('K1000', name); freshRemote.createdAt = deletedAt + 1000;
  TW.db.farmers = [stale, freshEqual, freshRemote, farmer('K003', 'सीता देवी')];
  ['fields', 'entries', 'payments', 'openings', 'bookings'].forEach((key, i) => {
    TW.db[key] = ['K999', 'K2000', 'K1000', 'K003'].map((fid, j) => linked(key + '_' + j, fid));
  });

  // Marker arrives after the stale row is already local.
  S.mergeTable('deletions', [markerPayload]);
  const linkedClean = ['fields', 'entries', 'payments', 'openings', 'bookings'].every((key) =>
    !TW.db[key].some((r) => r.farmerId === 'K999') &&
    TW.db[key].some((r) => r.farmerId === 'K2000') &&
    TW.db[key].some((r) => r.farmerId === 'K1000') &&
    TW.db[key].some((r) => r.farmerId === 'K003'));
  check('late marker existing stale same-name farmer aur saare linked rows saaf karta hai',
    !TW.farmerById('K999') && !!TW.farmerById('K2000') && !!TW.farmerById('K1000') &&
    !!TW.farmerById('K003') && linkedClean);

  S.mergeTable('diary', [
    { id: 'e999_new', seq_no: 90, date: '2026-03-01', farmer: name, farmer_id: 'K999', bill: 90, note: '[tw:e999_new]', updatedAt: now + 4000 },
    { id: 'e1000_new', seq_no: 91, date: '2026-03-01', farmer: name, farmer_id: 'K1000', bill: 91, note: '[tw:e1000_new]', updatedAt: now + 4000 }
  ]);
  check('stale unknown farmer ki nai linked row block aur fresh farmer ki row allowed rehti hai',
    !TW.entryById('e999_new') && !!TW.entryById('e1000_new'));

  // An old backup can contain the same already-resurrected unknown ID.
  const backup = JSON.parse(JSON.stringify(TW.db));
  backup.deletions = [];
  const backupStale = farmer('K998', name); backupStale.createdAt = deletedAt - 1;
  const backupFresh = farmer('K1001', name); backupFresh.createdAt = deletedAt + 1;
  backup.farmers.push(backupStale, backupFresh);
  backup.entries.push(linked('e998', 'K998'), linked('e1001', 'K1001'));
  TW.importJSON(JSON.stringify(backup));
  check('old backup mein stale same-name ID purge aur fresh ID preserve hota hai',
    !TW.farmerById('K998') && !TW.entryById('e998') &&
    !!TW.farmerById('K1001') && !!TW.entryById('e1001') && !!TW.farmerById('K003'));

  TW.reset(false); TW.db.deletions = [];
  const epochFresh = farmer('KZERO', name); epochFresh.createdAt = 1000;
  TW.db.farmers = [epochFresh]; TW.db.entries = [linked('e_zero', 'KZERO')];
  TW.applyDeletion(Object.assign({}, markerPayload, {
    id: 'farmer_zero', farmerId: 'KZ', farmerIds: ['KZ'], deletedAt: 0, updatedAt: 0, rows: {}
  }));
  check('zero deletedAt galat date nahi banta aur incomplete marker fail-closed rehta hai',
    !TW.farmerById('KZERO') && !TW.entryById('e_zero') && TW.db.deletions[0].deletedAt === 0);
}

function makeEntryContext(fetchImpl, session) {
  const elements = {};
  function element(id) {
    if (elements[id]) return elements[id];
    const el = {
      id, value: '', innerHTML: '', textContent: '', disabled: false,
      style: id === 'newFarmerCard' ? { display: 'none' } : {}, dataset: {},
      selectedOptions: [{ text: 'जुताई' }], listeners: {},
      classList: { add() {}, remove() {}, toggle() {} },
      addEventListener(type, fn) { this.listeners[type] = fn; },
      querySelectorAll() { return []; }, focus() {}, select() {}, dispatchEvent() {},
      click() { if (this.listeners.click) return this.listeners.click(); }
    };
    elements[id] = el;
    return el;
  }
  const ls = new Map();
  if (session) ls.set('tw_auth_v1', JSON.stringify(session));
  const local = {
    getItem: (k) => ls.has(k) ? ls.get(k) : null,
    setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k)
  };
  const alerts = [];
  const ctx = {
    console, localStorage: local, fetch: fetchImpl, AbortController,
    setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
    document: { getElementById: element, querySelectorAll: () => [] },
    TW_CONFIG: { supabase: { url: 'https://sb.test', anonKey: 'public-key' } },
    alert: (m) => alerts.push(String(m)), confirm: () => true, Event: function () {},
    location: { reload() {} }
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  const html = fs.readFileSync(path.join(ROOT, 'entry.html'), 'utf8');
  const scripts = Array.from(html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))
    .map((m) => m[1]).filter((s) => s.trim());
  assert.strictEqual(scripts.length, 1, 'entry inline script missing');
  const code = scripts[0].split('/* ---- शुरुआती तैयारी ---- */')[0];
  vm.runInContext(code, ctx, { filename: 'entry.html:inline-test' });
  return { context: ctx, elements, local, alerts, apiCalls: [] };
}

async function entryPageChecks() {
  const markerRows = [{ id: 'deletions_' + markerPayload.id, data: markerPayload }];
  const successCalls = [];
  let okMarkerRows = markerRows;
  const okPage = makeEntryContext(async (url, opts = {}) => {
    successCalls.push({ url: String(url), opts });
    if (String(url).includes('/rest/v1/tw_entries')) return reply([]);
    return markerReply(url, okMarkerRows);
  }, { access_token: 'member-jwt', expires_at: Date.now() + 3600000, user: { id: 'member-1' } });
  okPage.context.api = async (action, body) => {
    okPage.apiCalls.push({ action, body });
    return { ok: true, farmers: [{ id: 'K001', name: 'रामजी यादव' }, { id: 'K003', name: 'सीता देवी' }] };
  };
  const loaded = await okPage.context.loadFarmers();
  check('entry page successful marker load ke baad hi ready hota hai', loaded === true && okPage.context.ENTRY_READY === true && okPage.elements.saveBtn.disabled === false);
  check('entry page deleted farmer list se filter hota hai',
    okPage.context.FARMERS.length === 1 && okPage.context.FARMERS[0].id === 'K003' && okPage.context.DELETED_FARMERS.K001 === true);
  check('entry page deleted linked entries bhi filter karta hai',
    JSON.stringify(okPage.context.visibleEntries([
      { id: 'e1', farmer_id: 'K001' }, { id: 'e2', farmer_id: 'K002' }, { id: 'e3', farmer_id: 'K003' }
    ]).map((e) => e.id)) === JSON.stringify(['e3']));
  const markerRequest = successCalls.find((c) => c.url.includes('tbl=eq.deletions'));
  check('entry page private marker request member JWT use karta hai',
    markerRequest && markerRequest.opts.headers.Authorization === 'Bearer member-jwt');
  const rejectedPick = okPage.context.pickFarmer('K001', 'रामजी यादव');
  const rejectedValue = okPage.context.$('farmer').value;
  const acceptedPick = okPage.context.pickFarmer('K003', 'सीता देवी');
  check('entry pickFarmer deleted ID reject aur visible ID accept karta hai',
    rejectedPick === false && rejectedValue === '' && acceptedPick === true && okPage.context.$('farmer').value === 'K003');

  okPage.context.$('farmer').value = 'K001'; okPage.context.$('farmerName').value = 'रामजी यादव'; okPage.context.$('eQty').value = '1';
  okPage.elements.saveBtn.listeners.click();
  await new Promise((resolve) => setImmediate(resolve));
  check('entry save guard deleted/stale farmer ko write nahi karne deta',
    !okPage.apiCalls.some((c) => c.action === 'write-entry'));

  const sameNameMarkers = markerRows.concat([{ id: 'deletions_farmer_KOLD', data: {
    id: 'farmer_KOLD', farmerId: 'KOLD', farmerIds: ['KOLD'], name: 'Incomplete Marker',
    nameKey: 'incomplete marker', deletedAt: 0, updatedAt: 0, rows: {}
  } }]);
  const sameNamePage = makeEntryContext(async (url) => {
    if (String(url).includes('/rest/v1/tw_entries')) return reply([]);
    return markerReply(url, sameNameMarkers);
  }, { access_token: 'member-jwt', expires_at: Date.now() + 3600000 });
  const entryDeletedAt = Number(markerPayload.deletedAt) || now;
  const sameNameFarmers = [
    { id: 'K999', name: markerPayload.name },
    { id: 'K2000', name: markerPayload.name, created_at: new Date(entryDeletedAt).toISOString() },
    { id: 'K1000', name: markerPayload.name, created_at: new Date(entryDeletedAt + 2000).toISOString() },
    { id: 'K5000', name: 'Incomplete Marker', created_at: new Date(entryDeletedAt + 2000).toISOString() },
    { id: 'K003', name: 'सीता देवी' }
  ];
  sameNamePage.context.api = async (action, body) => {
    sameNamePage.apiCalls.push({ action, body });
    return action === 'farmers' ? { ok: true, farmers: sameNameFarmers } : { ok: true, entry: {} };
  };
  await sameNamePage.context.loadFarmers();
  check('entry same-name stale ID hidden aur fresh/unrelated IDs visible rehte hain',
    !sameNamePage.context.FARMERS.some((f) => f.id === 'K999' || f.id === 'K5000') &&
    ['K2000', 'K1000', 'K003'].every((id) => sameNamePage.context.FARMERS.some((f) => f.id === id)) &&
    sameNamePage.context.DELETED_FARMERS.K999 === true && sameNamePage.context.DELETED_FARMERS.K5000 === true &&
    sameNamePage.context.deletionTime(0) === 0 &&
    JSON.stringify(sameNamePage.context.visibleEntries([
      { id: 'e999', farmer_id: 'K999' }, { id: 'e2000', farmer_id: 'K2000' },
      { id: 'e1000', farmer_id: 'K1000' }, { id: 'e5000', farmer_id: 'K5000' }, { id: 'e3', farmer_id: 'K003' }
    ]).map((e) => e.id)) === JSON.stringify(['e2000', 'e1000', 'e3']));
  const sameNameRejected = sameNamePage.context.pickFarmer('K999', markerPayload.name);
  const sameNameAccepted = sameNamePage.context.pickFarmer('K1000', markerPayload.name);
  check('entry same-name stale pick reject aur fresh pick accept karta hai',
    sameNameRejected === false && sameNameAccepted === true && sameNamePage.context.$('farmer').value === 'K1000');
  sameNamePage.context.$('farmer').value = 'K999'; sameNamePage.context.$('farmerName').value = markerPayload.name;
  sameNamePage.context.$('eQty').value = '1';
  await sameNamePage.elements.saveBtn.listeners.click();
  check('entry same-name stale ID save/write bhi block karta hai',
    !sameNamePage.apiCalls.some((c) => c.action === 'write-entry'));

  // Farmer delete initial load ke baad ho, tab bhi save se pehle fresh check roke.
  okMarkerRows = markerRows.concat([{ id: 'deletions_farmer_K003', data: {
    id: 'farmer_K003', farmerId: 'K003', farmerIds: ['K003'], name: 'सीता देवी',
    deletedAt: now, updatedAt: now, rows: { diary: ['e3'] }
  } }]);
  okPage.context.$('farmer').value = 'K003'; okPage.context.$('farmerName').value = 'सीता देवी'; okPage.context.$('eQty').value = '1';
  await okPage.elements.saveBtn.listeners.click();
  check('save se pehle fresh marker check naye delete ko bhi block karta hai',
    !okPage.apiCalls.some((c) => c.action === 'write-entry') && okPage.context.DELETED_FARMERS.K003 === true &&
    okPage.context.$('farmer').value === '' && !okPage.elements.farmerList.innerHTML.includes('सीता देवी'));

  const deniedPage = makeEntryContext(async () => reply({ message: 'RLS denied' }, 403),
    { access_token: 'member-jwt', expires_at: Date.now() + 3600000 });
  deniedPage.context.api = async (action, body) => {
    deniedPage.apiCalls.push({ action, body });
    return { ok: true, farmers: [{ id: 'K001', name: 'रामजी यादव' }] };
  };
  deniedPage.context.FARMERS = [{ id: 'K001', name: 'रामजी यादव' }];
  deniedPage.context.ENTRY_READY = true; deniedPage.elements.saveBtn.disabled = false;
  const deniedLoaded = await deniedPage.context.loadFarmers();
  check('entry marker RLS failure fail-closed rehta hai',
    deniedLoaded === false && deniedPage.context.ENTRY_READY === false && deniedPage.context.FARMERS.length === 0 &&
    deniedPage.elements.saveBtn.disabled === true && deniedPage.elements.farmer.value === '' &&
    !deniedPage.elements.farmerList.innerHTML.includes('रामजी') && deniedPage.elements.todayList.innerHTML.includes('उपलब्ध नहीं'));
  deniedPage.context.$('farmer').value = 'K001'; deniedPage.context.$('eQty').value = '1';
  deniedPage.elements.saveBtn.listeners.click();
  check('marker failure ke baad bhi save handler write block karta hai',
    !deniedPage.apiCalls.some((c) => c.action === 'write-entry') && deniedPage.elements.saveMsg.innerHTML.includes('बंद'));

  const nfFailPage = makeEntryContext(async () => reply({ message: 'offline' }, 503),
    { access_token: 'member-jwt', expires_at: Date.now() + 3600000 });
  nfFailPage.context.FARMERS = [{ id: 'K004', name: 'नया रामजी' }];
  nfFailPage.context.entryReady(true); nfFailPage.context.$('nfName').value = 'नया रामजी';
  nfFailPage.context.api = async (action, body) => { nfFailPage.apiCalls.push({ action, body }); return { ok: true }; };
  await nfFailPage.elements.nfSave.listeners.click();
  check('new-farmer write se pehle marker failure bhi fail-closed rehta hai',
    !nfFailPage.apiCalls.some((c) => c.action === 'write-farmer') && nfFailPage.context.ENTRY_READY === false &&
    nfFailPage.elements.nfSave.disabled === true);

  const nfOkPage = makeEntryContext(async (url) => {
    if (String(url).includes('/rest/v1/tw_entries')) return reply([]);
    return markerReply(url, markerRows);
  }, { access_token: 'member-jwt', expires_at: Date.now() + 3600000 });
  nfOkPage.context.FARMERS = []; nfOkPage.context.entryReady(true); nfOkPage.context.$('nfName').value = 'रामजी यादव';
  nfOkPage.context.api = async (action, body) => {
    nfOkPage.apiCalls.push({ action, body });
    return { ok: true, farmer: { id: 'K004', name: 'रामजी यादव',
      created_at: new Date((Number(markerPayload.deletedAt) || now) + 2000).toISOString() } };
  };
  await nfOkPage.elements.nfSave.listeners.click();
  check('entry new-farmer fresh ID purane same-name marker se block nahi hota',
    nfOkPage.apiCalls.some((c) => c.action === 'write-farmer') && nfOkPage.context.$('farmer').value === 'K004' &&
    !nfOkPage.context.DELETED_FARMERS.K004);

  const pageOne = { id: 'deletions_farmer_K001_K002', data: markerPayload };
  const pageTwo = { id: 'deletions_farmer_K003', data: {
    id: 'farmer_K003', farmerId: 'K003', farmerIds: ['K003'], name: 'सीता देवी', rows: { diary: [] }
  } };
  const entryPageCalls = [];
  const pagedPage = makeEntryContext(async (url) => {
    entryPageCalls.push(String(url));
    const m = /[?&]id=gt\.([^&]+)/.exec(String(url));
    const after = m ? decodeURIComponent(m[1]) : '';
    if (after) return reply(after === pageOne.id ? [pageTwo] : []);
    return reply([pageOne]);
  }, { access_token: 'member-jwt', expires_at: Date.now() + 3600000 });
  pagedPage.context.api = async () => ({ ok: true, farmers: [
    { id: 'K001', name: 'रामजी यादव' }, { id: 'K003', name: 'सीता देवी' }, { id: 'K004', name: 'नया किसान' }
  ] });
  await pagedPage.context.loadFarmers();
  check('entry marker keyset page 2 bhi padhta hai aur rendered list filtered rehti hai',
    entryPageCalls.length === 3 && pagedPage.context.FARMERS.length === 1 && pagedPage.context.FARMERS[0].id === 'K004' &&
    !pagedPage.elements.farmerList.innerHTML.includes('रामजी') && !pagedPage.elements.farmerList.innerHTML.includes('सीता') &&
    pagedPage.elements.farmerList.innerHTML.includes('नया किसान'));

  const networkPage = makeEntryContext(async () => { throw new Error('offline'); }, null);
  let networkFailed = false;
  try { await networkPage.context.refreshDeletedMarkers(); } catch (e) { networkFailed = true; }
  check('entry marker network failure ko empty list nahi maanta', networkFailed);

  const refreshCalls = [];
  const refreshPage = makeEntryContext(async (url, opts = {}) => {
    const call = { url: String(url), opts, body: parsedBody(opts) };
    refreshCalls.push(call);
    if (call.url.includes('/auth/v1/token')) {
      return reply({ access_token: 'fresh-member-jwt', refresh_token: 'refresh-2', expires_in: 3600, user: { id: 'member-1' } });
    }
    return reply([]);
  }, { access_token: 'expired-jwt', refresh_token: 'refresh-1', expires_at: Date.now() - 1000, user: { id: 'member-1' } });
  await refreshPage.context.refreshDeletedMarkers();
  const refreshedMarker = refreshCalls.find((c) => c.url.includes('tbl=eq.deletions'));
  const savedSession = JSON.parse(refreshPage.local.getItem('tw_auth_v1'));
  check('expired family JWT refresh hokar marker request mein jata hai',
    refreshedMarker && refreshedMarker.opts.headers.Authorization === 'Bearer fresh-member-jwt' && savedSession.access_token === 'fresh-member-jwt');
}

Promise.resolve()
  .then(mockedBackendChecks)
  .then(crossBackendMarkerChecks)
  .then(lateMarkerCleanupChecks)
  .then(entryPageChecks)
  .then(() => console.log('\nFarmer delete regression: ALL CHECKS PASSED'))
  .catch((e) => { console.error('\nFarmer delete regression FAILED:', e && e.stack || e); process.exitCode = 1; });
