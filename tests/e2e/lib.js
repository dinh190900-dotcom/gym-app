'use strict';
/*
 * Thư viện dùng chung cho bộ kiểm thử end-to-end (e2e.js).
 * - installMock: giả lập window.claude (db, user, assets, sample, mcp, downloads) — chạy trong trang qua addInitScript.
 * - pageHelpers: các hàm đo đạc trong trang (window.__E).
 * - mk(): tạo context điện thoại với đồng hồ cố định, mock, dữ liệu gieo sẵn, chặn mạng ngoài.
 */
const path = require('path');
const zlib = require('zlib');

const HTML = path.resolve(process.env.E2E_HTML || path.join(__dirname, '..', '..', 'index.html'));
const URL0 = 'file://' + HTML;
const T0 = '2026-12-21T17:30:00+07:00'; // Thứ hai, ngày tập (T2–T4–T6 mặc định)

/* ---------------- ảnh PNG giả ---------------- */
function crc32(buf) { let c, crc = 0xffffffff; for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }
function makePng(w = 320, h = 240, seed = 0) {
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; const dx = x - w / 2, dy = y - h / 2, inP = dx * dx + dy * dy < (h * 0.42) ** 2; raw[o] = inP ? 240 : 120 + seed; raw[o + 1] = inP ? 200 : 90; raw[o + 2] = inP ? 120 : 60; }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const PNG = makePng();

/* ---------------- mock window.claude (chạy trong trang) ---------------- */
function installMock(cfg) {
  const LOG = window.__mock = { use: [], sample: [], mcp: [], assets: [], dl: [] };
  if (cfg.mode === 'none') return;
  const KEY = '__mockdb';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
  const save = o => localStorage.setItem(KEY, JSON.stringify(o));
  if (cfg.dbSeed && !localStorage.getItem('__mockseeded')) { save(cfg.dbSeed); localStorage.setItem('__mockseeded', '1'); }
  const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  let seq = 0; const rid = p => p + (++seq).toString(36) + Math.random().toString(36).slice(2, 8);
  const snap = (p, o) => { const has = Object.prototype.hasOwnProperty.call(o, p); return { id: p.split('/').pop(), exists: has, data: () => has ? clone(o[p]) : undefined }; };
  function mkDoc(p) {
    p = String(p).replace(/^\/+|\/+$/g, '');
    return {
      id: p.split('/').pop(), path: p,
      get: async () => snap(p, load()),
      set: async (v) => {
        if (cfg.dbQuota && /\/days\//.test(p)) throw Object.assign(new Error('quota exceeded'), { code: 'quota_exceeded' });
        const o = load(); o[p] = clone(v); save(o);
      },
      delete: async () => { const o = load(); delete o[p]; save(o); },
      collection: c => mkCol(p + '/' + c)
    };
  }
  function mkCol(p) { return { doc: id => mkDoc(p + '/' + (id || rid('d'))) }; }
  const db = { doc: mkDoc, collection: mkCol };
  const MEAL = () => ({
    ten_bua: 'Cơm tấm sườn trứng',
    mon: [
      { ten: 'Cơm tấm', khau_phan: '1 đĩa ~200 g', kcal: 260, kcal_min: 230, kcal_max: 300, protein_g: 5, carb_g: 57, fat_g: 1 },
      { ten: 'Sườn nướng', khau_phan: '1 miếng ~120 g', kcal: 290, protein_g: 24, carb_g: 6, fat_g: 19 },
      { ten: 'Trứng ốp la', khau_phan: '1 quả', kcal: 100, protein_g: 7, carb_g: 1, fat_g: 8 }
    ],
    do_tin_cay: 'trung bình',
    cau_hoi: [
      { hoi: 'Bạn ăn bao nhiêu cơm?', lua_chon: ['Nửa đĩa', 'Cả đĩa', 'Đĩa đầy'] },
      { hoi: 'Sườn có mỡ không?', lua_chon: ['Nạc', 'Có mỡ'] }
    ],
    goi_y: 'Bữa ăn khá đủ đạm, nên thêm rau xanh.'
  });
  const MEAL2 = () => { const m = MEAL(); m.mon[0].kcal = 130; m.mon[0].carb_g = 28; m.mon[0].protein_g = 3; m.mon[0].fat_g = 0; m.cau_hoi = cfg.repeatQ ? MEAL().cau_hoi : []; m.goi_y = 'Đã tính theo xác nhận.'; return m; };
  const MACH = { id: 'legpress', ten: 'Máy đạp đùi (Leg Press)', nhom_co: 'Đùi', chinh_may: ['Chỉnh ghế'], cach_tap: ['Đạp'], loi_hay_gap: ['Khoá gối'], muc_ta: 'Lắp đĩa, tổng 2 bên', chac_chan: 'cao' };
  const SCAN = { thiet_bi: [{ id: 'legpress', chac_chan: 'cao' }, { id: 'rower', chac_chan: 'trung bình' }, { id: 'db', chac_chan: 'cao' }, { id: 'xyz', chac_chan: 'cao' }], khac: ['Máy lạ'], ghi_chu: 'Chụp thêm góc cáp.' };
  let mealCalls = 0;
  const sampleFn = async () => JSON.stringify(MEAL());
  sampleFn.json = async (prompt, opts) => {
    const imgs = (opts && opts.images) || [];
    const kind = /Nhận diện nó/.test(prompt) ? 'machine' : /ảnh chụp một phòng gym/.test(prompt) ? 'scan' : 'meal';
    LOG.sample.push({ kind, prompt: String(prompt), images: imgs.length, types: imgs.map(b => b && b.type) });
    if (cfg.sampleFail) throw Object.assign(new Error('rate limited'), { code: cfg.sampleFail });
    await new Promise(r => setTimeout(r, 20));
    if (kind === 'machine') return clone(MACH);
    if (kind === 'scan') return clone(SCAN);
    if (cfg.mealResp) return clone(cfg.mealResp);
    mealCalls++;
    return mealCalls === 1 ? MEAL() : MEAL2();
  };
  sampleFn.limits = async () => ({ images: cfg.noImages ? false : true });
  const assets = { upload: async blob => { const id = rid('a'); LOG.assets.push({ id, size: blob && blob.size, type: blob && blob.type }); return { id, url: '/_blob/' + id }; } };
  const mcp = {
    callTool: async (server, tool, input) => {
      const e = { server, tool, input: clone(input) }; LOG.mcp.push(e);
      if (/create/i.test(tool)) { const id = 'evt' + rid('x') + 'abcdef'; e.retId = id; return { payload: { id, status: 'confirmed' } }; }
      return { payload: { ok: true } };
    }
  };
  const downloads = {
    save: async ({ filename, data }) => { const text = data && data.text ? await data.text() : String(data); LOG.dl.push({ filename, text, type: data && data.type }); return { ok: true }; }
  };
  const user = { id: async () => 'u_e2e_1' };
  const caps = { db, user, assets, sample: sampleFn, mcp, downloads };
  if (cfg.drop) for (const k of cfg.drop) delete caps[k];
  window.claude = {
    use: async (name) => {
      LOG.use.push(name);
      if (cfg.mode === 'null') return null;
      if (cfg.mode === 'reject') throw Object.assign(new Error('capability unavailable'), { code: 'not_available' });
      return caps[name] || null;
    }
  };
}

/* ---------------- công cụ đo trong trang ---------------- */
function pageHelpers(seed) {
  if (seed && seed.ls && !localStorage.getItem('__lsseeded')) {
    for (const [k, v] of Object.entries(seed.ls)) localStorage.setItem('gymapp.' + k, JSON.stringify(v));
    localStorage.setItem('__lsseeded', '1');
  }
  if (seed && seed.quota) {
    const re = new RegExp(seed.quota);
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (this === window.localStorage && re.test(k)) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError'); return orig.call(this, k, v); };
  }
  const vis = el => { if (!el) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !el.closest('[hidden]'); };
  const nm = el => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : ''}${el.dataset && Object.keys(el.dataset).length ? '[data-' + Object.keys(el.dataset)[0] + ']' : ''} "${(el.getAttribute('aria-label') || el.textContent || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 22)}"`;
  function smallTargets(min = 44) {
    const out = [];
    const sel = 'button, a[href], summary, select, input:not([type=hidden]):not([type=file]), label.btn, [role=button]';
    for (const el of document.querySelectorAll(sel)) {
      if (!vis(el) || el.closest('dialog:not([open])')) continue;
      let r = el.getBoundingClientRect();
      if (el.matches('input[type=checkbox], input[type=radio]') && el.closest('label')) r = el.closest('label').getBoundingClientRect();
      // liên kết nằm giữa đoạn văn (inline trong <p>) không tính
      if (el.matches('a') && !el.matches('.btn, .mopt, .back, nav a, #hdMe') && getComputedStyle(el).display === 'inline') continue;
      if (r.width < min - 0.5 || r.height < min - 0.5) out.push(`${nm(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return out;
  }
  function overflow() {
    const W = innerWidth, out = [];
    for (const el of document.body.querySelectorAll('*')) {
      if (!vis(el) || el.closest('dialog:not([open])')) continue;
      const r = el.getBoundingClientRect(); if (r.right <= W + 1 && r.left >= -1) continue;
      let p = el.parentElement, sc = false;
      while (p && p !== document.body) { const ox = getComputedStyle(p).overflowX; if (ox !== 'visible') { sc = true; break; } p = p.parentElement; }
      if (!sc) out.push(nm(el) + ` r=${Math.round(r.right)}`);
    }
    return { sw: document.documentElement.scrollWidth, W, out: out.slice(0, 6), n: out.length };
  }
  function unlabeled() {
    const out = [];
    for (const el of document.querySelectorAll('input:not([type=hidden]):not([type=file]), select, textarea, button')) {
      if (!vis(el)) continue;
      const name = (el.getAttribute('aria-label') || '').trim() || (el.labels && [...el.labels].map(l => l.textContent).join(' ').trim()) || (el.tagName === 'BUTTON' ? el.textContent.trim() : '') || (el.getAttribute('title') || '').trim();
      if (!name) out.push(nm(el));
    }
    return out;
  }
  function smallFonts() { const out = []; for (const el of document.querySelectorAll('input:not([type=hidden]):not([type=file]):not([type=range]):not([type=checkbox]):not([type=radio]), select, textarea')) { if (!vis(el)) continue; const fs = parseFloat(getComputedStyle(el).fontSize); if (fs < 16) out.push(`${nm(el)} ${fs}px`); } return out; }
  function rows(sel = '#tList') { const root = document.querySelector(sel); return [...root.querySelectorAll('[data-test="exercise"]')].map(li => ({ id: li.dataset.ex, name: (li.querySelector('.nm') || {}).textContent, kgT: ((li.querySelector('[data-test="weight"]') || {}).textContent || ''), sets: (li.querySelector('.sets') || {}).textContent, cls: li.className })); }
  function wu(sel = '#tList') { return [...document.querySelector(sel).querySelectorAll('li.wu')].map(li => li.textContent.replace(/\s+/g, ' ').trim()); }
  function onView() { const s = document.querySelector('section.on'); return s ? s.dataset.view : null; }
  window.__E = { vis, smallTargets, overflow, unlabeled, smallFonts, rows, wu, onView };
}

/* ---------------- tạo trang ---------------- */
async function mk(browser, o = {}) {
  const vp = o.vp || { width: 390, height: 844 };
  const ctx = await browser.newContext({ viewport: vp, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', acceptDownloads: !!o.acceptDownloads, colorScheme: o.scheme || 'light' });
  await ctx.clock.install({ time: new Date(o.at || T0) });
  if (o.mock) await ctx.addInitScript(installMock, o.mock);
  await ctx.addInitScript(pageHelpers, { ls: o.ls || null, quota: o.quota || null });
  const page = await ctx.newPage();
  page.__errs = [];
  page.on('pageerror', e => page.__errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR_/.test(m.text())) page.__errs.push('console: ' + m.text()); });
  page.on('dialog', d => { page.__errs.push('native dialog: ' + d.message()); d.dismiss().catch(() => {}); });
  await page.route('**/*', r => /^(file|data|blob):/.test(r.request().url()) ? r.continue() : r.abort());
  page.__ctx = ctx;
  return page;
}
async function open(page, hash = '') {
  await page.goto(URL0 + hash, { waitUntil: 'domcontentloaded' });
  await ready(page);
}
async function ready(page) {
  await page.waitForFunction(() => window.gymDebug && !/Đang tải/.test(document.getElementById('tTitle').textContent), null, { timeout: 10000 });
  // chờ boot xin xong capability (mcp là cái cuối)
  await page.waitForFunction(() => !window.claude || window.__mock.use.includes('mcp') || window.__mock.use.length >= 5 || (window.__mockCfgMode === 'reject'), null, { timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(150);
}
// Tải lại an toàn. Trong Chromium headless + file://, đôi khi trang mới đọc phải bản localStorage CŨ
// (mất lần ghi cuối) dù trang trước đã ghi xong; không tái hiện được khi mở trang mới (newPage) và không
// liên quan tới app (xem report.md, mục "Độ ổn định"). Để kết quả ổn định: chờ 800 ms (hết debounce lưu
// hồ sơ 700 ms), chụp dấu vân tay localStorage, tải lại và so sánh; lệch thì tải lại (tối đa 4 lần).
const STALE = { n: 0 };
const fp = page => page.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));
async function safeReload(page, before) {
  await page.waitForTimeout(800);
  const want = await fp(page);
  if (before) await before();
  for (let i = 0; i < 5; i++) {
    await page.reload({ waitUntil: 'domcontentloaded' }); await ready(page);
    const got = await fp(page);
    if (got === want) return;
    STALE.n++;
    if (process.env.E2E_DEBUG_STALE) { const A = new Map(JSON.parse(want)), B = new Map(JSON.parse(got)); const d = [...new Set([...A.keys(), ...B.keys()])].filter(k => A.get(k) !== B.get(k)).map(k => k + ': ' + String(A.get(k)).slice(0, 80) + ' ≠ ' + String(B.get(k)).slice(0, 80)); console.log('  [stale]', d.join(' | ')); }
    // từ lần lệch thứ 2: ghi lại đúng bản mà trang trước đã lưu rồi tải lại
    if (i >= 1) await page.evaluate(w => { const o = JSON.parse(w); for (const k of Object.keys(localStorage)) if (!o.some(x => x[0] === k)) localStorage.removeItem(k); for (const [k, v] of o) localStorage.setItem(k, v); }, want);
  }
  await page.reload({ waitUntil: 'domcontentloaded' }); await ready(page);
  if (await fp(page) !== want) STALE.fail = (STALE.fail || 0) + 1;
}
async function reload(page) { await safeReload(page); }
async function setDay(page, iso, hm = '17:30') { await safeReload(page, () => page.__ctx.clock.setSystemTime(new Date(`${iso}T${hm}:00+07:00`))); }

/* Hồ sơ gieo sẵn: mặc định của app nhưng có start cố định để kết quả ổn định */
const PROFILE = { h: 170, w: 65, a: 25, s: 'm', goal: 'recomp', lvl: 'moi', job: 'vp', days: [1, 3, 5], min: 60, time: '18:00', before: 30, start: '2026-12-21', phase: 'auto', meals: 4, wake: '06:30', sleep: '23:00', homeEqSet: true, homeEq: ['db', 'mat'] };
const prof = patch => ({ profile: { ...PROFILE, ...(patch || {}) } });
/* dữ liệu mock-db (ánh xạ store key → đường dẫn doc) */
function dbSeed(lsLike) {
  const base = 'data/users/u_e2e_1';
  const o = {};
  for (const [k, v] of Object.entries(lsLike)) {
    const p = k.startsWith('day:') ? base + '/meals/days/' + k.slice(4) : k.startsWith('sum:') ? base + '/meals/sums/' + k.slice(4) : base + '/' + k;
    o[p] = { v };
  }
  return o;
}

module.exports = { STALE, HTML, URL0, T0, PNG, makePng, mk, open, ready, reload, setDay, PROFILE, prof, dbSeed };
