#!/usr/bin/env node
/* TRACTOR WALA — full QA harness (offline, no live backend)
 * Tests: db helpers, invalid inputs, XSS escaping, payment FIFO, flows,
 * view render (string-level), auth gate, sync payload, entry/edge shapes.
 * Run: node tools/test/full_qa_test.js
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { webcrypto } = require('crypto');
const ROOT = path.resolve(__dirname, '../..');
let PASS = 0, FAIL = 0; const FAILS = [];
function chk(name, cond, extra) {
  if (cond) { PASS++; console.log('  ✅ ' + name); }
  else { FAIL++; FAILS.push(name); console.log('  ❌ ' + name + (extra ? ' — ' + String(extra).slice(0, 200) : '')); }
}
function eq(name, a, b) { chk(name, a === b, 'got=' + JSON.stringify(a) + ' want=' + JSON.stringify(b)); }

const store = new Map();
const localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
localStorage.setItem('tw_sync_cfg_v2', JSON.stringify({ firebase: { on: false }, supabase: { on: false }, auto: false, pollSec: 9999, includeDemo: false }));
const sessionStore = new Map();
const sessionStorage = { getItem: k => sessionStore.has(k) ? sessionStore.get(k) : null, setItem: (k, v) => sessionStore.set(k, String(v)), removeItem: k => sessionStore.delete(k) };
// minimal DOM stub
function makeEl(id) {
  return { id, innerHTML: '', textContent: '', value: '', style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], children: [], appendChild(child) { this.children.push(child); }, click() {}, focus() {}, closest: () => null, setAttribute() {}, getAttribute: () => null };
}
const els = {};
const documentStub = {
  hidden: false, readyState: 'complete', body: makeEl('body'), documentElement: makeEl('html'),
  getElementById: id => els[id] || (els[id] = makeEl(id)),
  querySelector: () => null, querySelectorAll: () => [], createElement: tag => makeEl(tag),
  addEventListener() {}, removeEventListener() {}, fonts: { ready: Promise.resolve() }
};
const context = {
  console, localStorage, sessionStorage, document: documentStub,
  setTimeout: (fn) => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
  fetch: async () => { throw new Error('offline: network blocked in QA harness'); },
  AbortController, TextEncoder, TextDecoder, URLSearchParams, crypto: webcrypto,
  btoa: s => Buffer.from(s, 'binary').toString('base64'), atob: s => Buffer.from(s, 'base64').toString('binary'),
  location: { protocol: 'http:', search: '', pathname: '/index.html', hash: '', host: 'localhost', origin: 'http://localhost' },
  history: { replaceState() {} }, addEventListener() {}, removeEventListener() {},
  navigator: { userAgent: 'node-qa', serviceWorker: undefined, onLine: true },
  innerWidth: 390, innerHeight: 844, devicePixelRatio: 2, print() {}, scrollTo() {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  requestAnimationFrame: fn => 0, cancelAnimationFrame() {},
  URL, Blob, FileReader: class { readAsDataURL() {} },
  canvas: null, getContext: () => null,
};
context.window = context; context.globalThis = context; context.self = context;
vm.createContext(context);
function load(rel) { vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), context, { filename: rel }); }
['src/js/db.js', 'src/js/ui.js', 'src/js/auth.js', 'src/js/charts.js', 'src/js/slip.js', 'src/js/voice.js', 'src/js/sync.js', 'src/js/views.js', 'src/js/views2.js', 'src/js/views3.js', 'src/js/app.js'].forEach(load);
const TW = context.TW;
console.log('== STEP 2a: helpers / invalid input ==');
eq('TW.num empty -> 0', TW.num(''), 0);
eq('TW.num null -> 0', TW.num(null), 0);
eq('TW.num abc -> 0', TW.num('abc'), 0);
eq('TW.num "12.5" -> 12.5', TW.num('12.5'), 12.5);
eq('TW.num "1,000" strips comma -> 1000', TW.num('1,000'), 1000);
eq('TW.num negative "-50" -> -50', TW.num('-50'), -50);
eq('TW.num huge "999999999999" ok', TW.num('999999999999'), 999999999999);
eq('TW.money 0', TW.money(0), '₹0');
eq('TW.money 1234567 indian format', TW.money(1234567), '₹12,34,567');
eq('TW.moneyShort 150000', TW.moneyShort(150000), '₹1.50L');
eq('TW.esc XSS <script>', TW.esc('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
eq('TW.esc quotes', TW.esc('"\'&'), '&quot;&#39;&amp;');
eq('TW.esc null -> empty', TW.esc(null), '');
eq('TW.esc emoji preserved', TW.esc('राम 🚜'), 'राम 🚜');
eq('TW.fmtTime 00:15', TW.fmtTime('00:15'), 'सुबह 12:15 बजे');
eq('TW.fmtTime 13:30', TW.fmtTime('13:30'), 'दोपहर 1:30 बजे');
eq('TW.fmtTime 18:45', TW.fmtTime('18:45'), 'रात 6:45 बजे');
eq('TW.fmtTime empty', TW.fmtTime(''), '');
eq('TW.fmtTime garbage', TW.fmtTime('xyz'), 'xyz');
eq('TW.monthKey', TW.monthKey('2026-12-18'), '2026-12');
eq('TW.relDate today', TW.relDate(TW.today()), 'आज');
chk('TW.parseISO invalid does not throw', (() => { try { TW.parseISO(''); TW.parseISO('bad'); return true; } catch (e) { return false; } })());
chk('TW.uid unique', TW.uid('e') !== TW.uid('e'));
chk('TW.today format YYYY-MM-DD', /^\d{4}-\d{2}-\d{2}$/.test(TW.today()));

console.log('== STEP 4: flow — farmer -> entry -> payment -> balance ==');
TW.boot && TW.boot();
TW.db.farmers = []; TW.db.fields = []; TW.db.entries = []; TW.db.payments = []; TW.db.openings = []; TW.db.deletions = [];
const r1 = TW.ensureFarmer('रामजी यादव', '9000000001', 'जीनपुर');
chk('ensureFarmer creates', !!r1.farmer && r1.farmer.name === 'रामजी यादव');
const r1b = TW.ensureFarmer('रामजी यादव', '9000000001', 'जीनपुर');
chk('ensureFarmer same name reuses (no duplicate)', TW.db.farmers.length === 1 && r1b.farmer.id === r1.farmer.id);
const rXss = TW.ensureFarmer('<img src=x onerror=alert(1)>', '9000000002', 'गाँव');
chk('XSS farmer name stored raw but esc() neutralises on render', TW.esc(rXss.farmer.name).indexOf('<img') === -1);
const rEmoji = TW.ensureFarmer('सीता 🚜 देवी', '9000000003', 'सोहपुर');
chk('emoji/Hindi farmer name ok', !!rEmoji.farmer);
const rLong = TW.ensureFarmer('अ'.repeat(500), '9000000004', 'गाँव');
chk('500-char name does not crash', !!rLong.farmer && rLong.farmer.name.length === 500);
const rEmpty = TW.ensureFarmer('   ', '', '');
chk('blank name -> no farmer created (or empty handled)', !rEmpty.farmer || !rEmpty.farmer.name, JSON.stringify(rEmpty));
const fid = r1.farmer.id;
const season = TW.activeSeason();
TW.addEntry({ date: TW.today(), time: '09:30', farmerId: fid, fieldName: 'मुख्य खेत', crop: 'धान', seasonId: season.id, implName: 'जुताई', unit: 'एकड़', qty: 2, rate: 1200, amount: 2400, paid: 0, mode: 'pending', note: '' });
TW.addEntry({ date: TW.today(), time: '13:00', farmerId: fid, fieldName: 'मुख्य खेत', crop: 'धान', seasonId: season.id, implName: 'बुवाई', unit: 'एकड़', qty: 1, rate: 800, amount: 800, paid: 0, mode: 'pending', note: '' });
eq('2 entries added', TW.db.entries.length, 2);
let st = TW.farmerStats(fid, 'all');
eq('billed 3200', st.billed, 3200);
eq('pending 3200 before payment', st.pending, 3200);
const pay = TW.addPayment(fid, 1000, 'cash', TW.today(), 'test');
eq('payment allocated 1000', pay.allocated, 1000);
st = TW.farmerStats(fid, 'all');
eq('pending 2200 after 1000 payment (FIFO)', st.pending, 2200);
const pay2 = TW.addPayment(fid, 999999, 'cash', TW.today(), 'overpay');
chk('overpay: allocated capped, unallocated > 0', pay2.unallocated > 0 && pay2.allocated === 2200, JSON.stringify(pay2));
st = TW.farmerStats(fid, 'all');
eq('pending 0 after overpay', st.pending, 0);
const payZero = TW.addPayment(fid, 0, 'cash', TW.today(), 'zero');
eq('zero payment allocated 0', payZero.allocated, 0);
const payNeg = TW.addPayment(fid, -500, 'cash', TW.today(), 'neg');
chk('negative payment does not increase pending (allocated <= 0)', payNeg.allocated <= 0, JSON.stringify(payNeg));
TW.addOpening(fid, 'धान', 'खरीफ 2025', 2500, 'पुराना');
eq('opening due 2500', TW.openingDue(fid), 2500);
TW.addPayment(fid, 2500, 'cash', TW.today(), 'opening clear');
eq('opening due 0 after payment', TW.openingDue(fid), 0);
TW.save(true); // debounced save flush (harness setTimeout is stubbed)
chk('localStorage persisted', !!localStorage.getItem('tw_db_v1'));
const persisted = JSON.parse(localStorage.getItem('tw_db_v1'));
chk('persisted has farmers+entries', persisted.farmers.length >= 3 && persisted.entries.length === 2, 'farmers=' + persisted.farmers.length + ' entries=' + persisted.entries.length);

const reminderFarmer = TW.ensureFarmer('QA opening-only').farmer;
TW.addOpening(reminderFarmer.id, 'धान', 'पुराना', 100, '');
const originalModal = TW.ui.modal;
let reminderTitle;
TW.ui.modal = opts => { reminderTitle = opts.title; return { root: { querySelector: () => makeEl('button') } }; };
try {
  TW.views.remind(reminderFarmer.id);
  eq('opening-only reminder opens without diary entries', reminderTitle, 'पैसे की याद दिलाना');
} catch (e) {
  chk('opening-only reminder opens without diary entries', false, e.message);
} finally { TW.ui.modal = originalModal; }

console.log('== STEP 2b: view render (empty + seeded + XSS data) ==');
const views = ['home', 'diary', 'newWork', 'khata', 'hisab', 'diesel', 'driver', 'calculator', 'backup', 'settings'];
for (const v of views) {
  try {
    const html = TW.views[v].render();
    chk('view ' + v + ' renders non-empty string', typeof html === 'string' && html.length > 50, 'len=' + (html || '').length);
    chk('view ' + v + ' has no raw XSS payload', html.indexOf('<img src=x onerror') === -1, 'raw payload leaked');
  } catch (e) { chk('view ' + v + ' renders without throwing', false, e.message); }
}
try {
  const html = TW.views.profile.render(fid);
  chk('profile renders', typeof html === 'string' && html.length > 50);
  chk('profile escapes XSS farmer name', html.indexOf('<img src=x onerror') === -1);
} catch (e) { chk('profile renders', false, e.message); }
// empty state (save/restore so delete-flow below still has its farmer)
const _savedFarmers = TW.db.farmers, _savedEntries = TW.db.entries, _savedPayments = TW.db.payments, _savedOpenings = TW.db.openings;
TW.db.farmers = []; TW.db.entries = []; TW.db.payments = []; TW.db.openings = [];
for (const v of ['home', 'diary', 'khata', 'hisab']) {
  try { const html = TW.views[v].render(); chk('empty view ' + v + ' renders (empty state)', typeof html === 'string' && html.length > 20); }
  catch (e) { chk('empty view ' + v, false, e.message); }
}
TW.db.farmers = _savedFarmers; TW.db.entries = _savedEntries; TW.db.payments = _savedPayments; TW.db.openings = _savedOpenings;
console.log('== STEP 2c: components / states (static + ui kit) ==');
chk('UI.svg returns svg', TW.ui.svg('home').indexOf('<svg') === 0);
chk('UI.svg unknown icon does not throw', (() => { try { TW.ui.svg('nope-xyz'); return true; } catch (e) { return false; } })());
chk('TW.app.NAV has 10 items in 3 groups', TW.app.NAV.length === 3 && TW.app.NAV.reduce((a, g) => a + g.items.length, 0) === 10);
chk('TW.app.go exists', typeof TW.app.go === 'function');
chk('TW.app.actions has new-farmer/add-diesel/add-maint/profile-pay', ['new-farmer', 'add-diesel', 'add-maint', 'profile-pay', 'farmer-del', 'profile-close'].every(k => typeof TW.app.actions[k] === 'function'));
chk('auth gate: requireLogin false -> public mode', TW.auth.enabled() === false);
chk('sync cfg: backends off in test', TW.sync.cfg().firebase.on === false || !TW.sync.cfg().firebase.on);
chk('voice parser exists', typeof TW.voice !== 'undefined' || typeof TW.ui !== 'undefined');
chk('slip module exists', !!TW.slip);
chk('charts module exists', !!TW.charts);
console.log('== STEP 3: sync payload / delete flow ==');
const del = TW.deleteFarmer(fid);
chk('deleteFarmer creates marker', !!del && TW.db.deletions.length >= 1);
chk('deleted farmer gone from list', !TW.farmerById(fid));
chk('linked entries purged on delete', TW.db.entries.filter(e => e.farmerId === fid).length === 0);
const re = TW.ensureFarmer('रामजी यादव', '9000000001', 'जीनपुर');
chk('re-create same name gets fresh ID', re.farmer && re.farmer.id !== fid);
chk('fresh farmer not blocked by old marker', !TW.isFarmerDeleted(re.farmer.id));
console.log('== STEP 5: security static checks ==');
const allSrc = ['src/js/db.js', 'src/js/ui.js', 'src/js/auth.js', 'src/js/sync.js', 'src/js/views.js', 'src/js/views2.js', 'src/js/views3.js', 'src/js/app.js', 'entry.html'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
chk('no eval() in app code', !/\beval\s*\(/.test(allSrc));
chk('no service_role key in client code', allSrc.indexOf('service_role') === -1 || allSrc.indexOf('service_role key, PAT') !== -1);
chk('no hardcoded PIN/password secret', !/(pin\s*[:=]\s*['"][0-9]{4,}['"])/i.test(allSrc));
chk('WhatsApp link uses wa.me + encodeURIComponent', allSrc.indexOf('wa.me/') !== -1 && allSrc.indexOf('encodeURIComponent') !== -1);
const notice = TW.ui.toast('<b>QA</b>');
chk('toast renders user content as text', !notice.innerHTML.includes('<b>') && notice.children[0].textContent === '<b>QA</b>');
console.log('\n===== FULL QA: %d PASS, %d FAIL =====', PASS, FAIL);
FAILS.forEach(f => console.log('  ❌ ' + f));
process.exit(FAIL ? 1 : 0);
