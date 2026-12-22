#!/usr/bin/env node
/*
 * Benchmark + kiểm thử tự động cho app "Gym của tôi" (một file HTML).
 * Chạy:  node /home/user/gym-app/review/bench/bench.js <đường_dẫn_html> [--name ten] [--net] [--quick]
 *   --name  tên dùng cho file kết quả result-<ten>.json (mặc định: tên file html)
 *   --net   cho phép tải tài nguyên ngoài (Google Fonts). Mặc định chặn để kết quả ổn định.
 *   --quick lưới chất lượng chuyên môn rút gọn (nhanh hơn)
 * Mã thoát: 0 nếu chạy xong (kể cả có mục FAIL), 2 nếu bench gặp lỗi nội bộ.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const htmlArg = args.find(a => !a.startsWith('--'));
if (!htmlArg) { console.error('Cách dùng: node bench.js <file.html> [--name ten] [--net] [--quick]'); process.exit(1); }
const HTML = path.resolve(htmlArg);
const nameIdx = args.indexOf('--name');
const NAME = nameIdx >= 0 ? args[nameIdx + 1] : path.basename(HTML).replace(/\.html?$/i, '');
const ALLOW_NET = args.includes('--net');
const QUICK = args.includes('--quick');
const URL0 = 'file://' + HTML;
const OUT = path.join(__dirname, `result-${NAME}.json`);

/* ------------------------------------------------------------------ kết quả */
const results = [];
const SECTIONS = {
  A: 'Ổn định', B: 'Chức năng', C: 'Chất lượng chuyên môn',
  D: 'Khả dụng / di động', E: 'Hiệu năng', F: 'Tính năng mới (dò trước cho bản sau)',
  G: 'Kiểm thử sâu theo đặc tả PT + dinh dưỡng', H: 'Tiêu chí chấp nhận (user_feedback mục 4)'
};
function rec(id, name, pass, detail, extra) {
  const r = { id, sec: id[0], name, pass: !!pass, detail: detail == null ? '' : (typeof detail === 'string' ? detail : JSON.stringify(detail)), ...(extra || {}) };
  results.push(r);
  console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${id.padEnd(4)} ${name}${r.detail ? '  — ' + r.detail.slice(0, 300) : ''}`);
  return r;
}
function benchErr(id, name, e) {
  return rec(id, name, false, 'LỖI BENCH/APP khi chạy kiểm thử: ' + (e && e.message ? e.message.split('\n')[0] : e), { benchError: true });
}
async function step(id, name, fn) {
  try { await fn(); } catch (e) { benchErr(id, name, e); }
}

/* ------------------------------------------------------------- ảnh PNG giả */
function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function makePng(w = 320, h = 240) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const o = y * (w * 3 + 1) + 1 + x * 3;
      const dx = x - w / 2, dy = y - h / 2, inPlate = dx * dx + dy * dy < (h * 0.42) ** 2;
      raw[o] = inPlate ? 240 : 120; raw[o + 1] = inPlate ? (x < w / 2 ? 230 : 150) : 90; raw[o + 2] = inPlate ? (x < w / 2 ? 220 : 60) : 60;
    }
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const PNG = makePng();

/* --------------------------------------------- mock window.claude (initScript) */
function installMock(cfg) {
  const LOG = window.__mock = { use: [], sample: [], mcp: [], assets: [], dbOps: 0 };
  window.__mockCfg = cfg;
  if (cfg.mode === 'none') return;
  const KEY = '__mockdb';
  const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
  const save = o => sessionStorage.setItem(KEY, JSON.stringify(o));
  const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  let seq = 0;
  const rid = p => p + Date.now().toString(36) + (++seq).toString(36) + Math.random().toString(36).slice(2, 8);
  const snap = (p, o) => {
    const has = Object.prototype.hasOwnProperty.call(o, p);
    return { id: p.split('/').pop(), ref: mkDoc(p), exists: has, data: () => has ? clone(o[p]) : undefined, get: f => has ? clone(o[p])[f] : undefined };
  };
  function mkDoc(p) {
    p = String(p).replace(/^\/+|\/+$/g, '');
    return {
      id: p.split('/').pop(), path: p,
      get: async () => { LOG.dbOps++; return snap(p, load()); },
      set: async (v, opt) => { LOG.dbOps++; const o = load(); o[p] = opt && opt.merge ? { ...(o[p] || {}), ...clone(v) } : clone(v); save(o); },
      update: async v => { LOG.dbOps++; const o = load(); if (!o[p]) throw Object.assign(new Error('not found'), { code: 'not_found' }); o[p] = { ...o[p], ...clone(v) }; save(o); },
      delete: async () => { LOG.dbOps++; const o = load(); delete o[p]; save(o); },
      collection: c => mkCol(p + '/' + c),
      onSnapshot: (cb) => { mkDoc(p).get().then(cb); return () => {}; }
    };
  }
  function mkCol(p, q) {
    p = String(p).replace(/^\/+|\/+$/g, '');
    q = q || { lim: null, order: null, where: [] };
    const run = async () => {
      LOG.dbOps++;
      const o = load(); const pre = p + '/';
      let ks = Object.keys(o).filter(k => k.startsWith(pre) && !k.slice(pre.length).includes('/'));
      let docs = ks.map(k => snap(k, o));
      for (const [f, op, v] of q.where) docs = docs.filter(d => { const x = (d.data() || {})[f]; return op === '==' ? x === v : op === '>=' ? x >= v : op === '<=' ? x <= v : op === '>' ? x > v : op === '<' ? x < v : op === 'in' ? (v || []).includes(x) : true; });
      docs.sort((a, b) => a.id < b.id ? -1 : 1);
      if (q.order) { const [f, dir] = q.order; docs.sort((a, b) => { const x = f === '__name__' ? a.id : (a.data() || {})[f], y = f === '__name__' ? b.id : (b.data() || {})[f]; return (x < y ? -1 : x > y ? 1 : 0) * (dir === 'desc' ? -1 : 1); }); }
      if (q.lim) docs = docs.slice(0, q.lim);
      return { docs, size: docs.length, empty: !docs.length, forEach: f => docs.forEach(f) };
    };
    return {
      path: p, id: p.split('/').pop(),
      doc: id => mkDoc(p + '/' + (id || rid('d'))),
      add: async v => { const d = mkDoc(p + '/' + rid('d')); await d.set(v); return d; },
      get: run,
      where: (f, op, v) => mkCol(p, { ...q, where: [...q.where, [f, op, v]] }),
      orderBy: (f, dir) => mkCol(p, { ...q, order: [f, dir] }),
      limit: n => mkCol(p, { ...q, lim: n }),
      onSnapshot: cb => { run().then(cb); return () => {}; }
    };
  }
  const db = { doc: mkDoc, collection: mkCol };
  const MEAL = {
    ten_bua: 'Cơm tấm sườn trứng', name: 'Cơm tấm sườn trứng',
    mon: [
      { ten: 'Cơm tấm', khau_phan: '1 đĩa ~200 g', kcal: 260, protein_g: 5, carb_g: 57, fat_g: 1 },
      { ten: 'Sườn nướng', khau_phan: '1 miếng ~120 g', kcal: 290, protein_g: 24, carb_g: 6, fat_g: 19 },
      { ten: 'Trứng ốp la', khau_phan: '1 quả', kcal: 100, protein_g: 7, carb_g: 1, fat_g: 8 }
    ],
    items: [
      { name: 'Cơm tấm', portion: '1 đĩa ~200 g', kcal: 260, protein_g: 5, carb_g: 57, fat_g: 1 },
      { name: 'Sườn nướng', portion: '1 miếng ~120 g', kcal: 290, protein_g: 24, carb_g: 6, fat_g: 19 },
      { name: 'Trứng ốp la', portion: '1 quả', kcal: 100, protein_g: 7, carb_g: 1, fat_g: 8 }
    ],
    total_kcal: 650, tong_kcal: 650, do_tin_cay: 'trung bình', confidence: 'medium',
    goi_y: 'Bữa ăn khá đủ đạm, nên thêm rau xanh.'
  };
  window.__MEAL_KCAL = 650;
  const sampleFn = async (prompt, opts) => {
    LOG.sample.push({ kind: 'text', prompt: String(prompt).slice(0, 4000), images: (opts && opts.images || []).length });
    if (cfg.sampleFail) throw Object.assign(new Error('rate limited'), { code: 'rate_limited' });
    return JSON.stringify(MEAL);
  };
  sampleFn.json = async (prompt, opts) => {
    const imgs = (opts && opts.images) || [];
    LOG.sample.push({ kind: 'json', prompt: String(prompt).slice(0, 4000), images: imgs.length, imageTypes: imgs.map(b => b && b.type), imageSizes: imgs.map(b => b && b.size) });
    if (cfg.sampleFail) throw Object.assign(new Error('rate limited'), { code: 'rate_limited' });
    await new Promise(r => setTimeout(r, 30));
    return JSON.parse(JSON.stringify(MEAL));
  };
  sampleFn.limits = async () => ({ images: true });
  const assets = {
    upload: async blob => { const id = rid('a'); LOG.assets.push({ id, size: blob && blob.size, type: blob && blob.type }); return { id, url: '/_blob/' + id }; },
    url: id => '/_blob/' + id
  };
  const mcp = {
    callTool: async (server, tool, input) => {
      const e = { server, tool, input: clone(input), t: Date.now() };
      LOG.mcp.push(e);
      if (/create/i.test(tool)) { const id = rid('evt'); e.retId = id; return { payload: { id, status: 'confirmed' } }; }
      if (/delete/i.test(tool)) return { payload: { ok: true } };
      return { payload: { items: [] } };
    },
    listTools: async () => [], servers: async () => ['Google Calendar']
  };
  const user = { id: async () => 'u_bench_1', name: async () => 'Bench' };
  const caps = { db, user, assets, sample: sampleFn, mcp };
  window.claude = {
    use: async (name) => {
      LOG.use.push(name);
      if (cfg.mode === 'null') return null;
      if (cfg.mode === 'reject') throw Object.assign(new Error('capability unavailable'), { code: 'not_available' });
      return caps[name] || null;
    }
  };
}

/* --------------------------------------------- helper trong trang (initScript) */
function installHelpers() {
  const settle = async (n = 2) => { for (let i = 0; i < n; i++) await new Promise(r => setTimeout(r, 0)); };
  const $ = id => document.getElementById(id);
  const vis = el => { if (!el) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const isOn = b => b && (b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-checked') === 'true' || b.getAttribute('aria-selected') === 'true' || b.checked === true || b.classList.contains('on') || b.classList.contains('active'));
  const DAYRE = [/^\s*CN\s*$/i, /^\s*T2\s*$/i, /^\s*T3\s*$/i, /^\s*T4\s*$/i, /^\s*T5\s*$/i, /^\s*T6\s*$/i, /^\s*T7\s*$/i];
  const GOALRE = { giam: /giảm/i, tang: /tăng/i, duy: /duy trì|khoẻ|khỏe/i };
  const LVLRE = { moi: /mới/i, tb: /6\+|trung bình|6 tháng/i, kn: /2 năm|lâu|kinh nghiệm/i };
  function segBtn(id, v, re) {
    const c = $(id); if (!c) return null;
    const bs = [...c.querySelectorAll('button,[role=button],[role=radio],input[type=radio],input[type=checkbox]')];
    return bs.find(b => b.dataset && b.dataset.v === String(v)) || bs.find(b => b.value === String(v) && b.tagName === 'INPUT') || (re ? bs.find(b => re.test((b.textContent || b.getAttribute('aria-label') || '').trim())) : null);
  }
  function setVal(id, v, evs = ['input', 'change']) {
    const el = $(id); if (!el) throw new Error('không thấy #' + id);
    const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, String(v));
    for (const e of evs) el.dispatchEvent(new Event(e, { bubbles: true }));
  }
  async function setDays(arr) {
    for (const add of [true, false]) for (let d = 0; d < 7; d++) {
      const want = arr.includes(d); if (want !== add) continue;
      const b = segBtn('pDays', d, DAYRE[d]); if (!b) throw new Error('không thấy nút ngày ' + d);
      if (isOn(b) !== want) { b.click(); await settle(1); }
    }
  }
  async function setProfile(p) {
    if (p.h != null) setVal('pH', p.h);
    if (p.w != null) setVal('pW', p.w);
    if (p.a != null) setVal('pA', p.a);
    if (p.s != null) setVal('pS', p.s, ['change', 'input']);
    if (p.job != null && $('pJob')) setVal('pJob', p.job, ['change']);
    if (p.goal) { const b = segBtn('pGoal', p.goal, GOALRE[p.goal]); if (!b) throw new Error('không thấy nút mục tiêu ' + p.goal); if (!isOn(b)) b.click(); }
    if (p.lvl) { const b = segBtn('pLvl', p.lvl, LVLRE[p.lvl]); if (!b) throw new Error('không thấy nút cấp ' + p.lvl); if (!isOn(b)) b.click(); }
    if (p.days) await setDays(p.days);
    if (p.min != null) setVal('pMin', p.min);
    if (p.time != null) setVal('pTime', p.time, ['input', 'change']);
    await settle(3);
  }
  function show(tab) { location.hash = '#' + tab; }
  function view(tab) { return document.querySelector(`section[data-view="${tab}"]`) || $(tab) || document.querySelector(`[data-tab="${tab}"]`); }
  function numVi(s) { // "2.450" "2,450" "2 450" -> 2450
    const m = String(s).match(/\d{1,3}(?:[.,\s\u00a0]\d{3})+(?!\d)|\d+/); if (!m) return null;
    return parseInt(m[0].replace(/[.,\s\u00a0]/g, ''), 10);
  }
  function kcalTarget() {
    const dt = document.querySelector('[data-test="kcal-target"]'); if (dt) return numVi(dt.textContent);
    const all = [...document.querySelectorAll('section[data-view="plan"] *, section[data-view="today"] *, #plan *, #today *')];
    for (const el of all) {
      if (el.children.length === 0 && /calo mục tiêu|mục tiêu calo|kcal mục tiêu/i.test(el.textContent)) {
        let p = el.parentElement;
        for (let i = 0; i < 3 && p; i++, p = p.parentElement) {
          const t = p.textContent.replace(/calo mục tiêu|mục tiêu calo|kcal mục tiêu/i, ' ');
          const n = numVi(t); if (n && n > 300) return n;
        }
      }
    }
    return null;
  }
  function kcalTDEE() {
    for (const el of document.querySelectorAll('section[data-view="plan"] *, #plan *')) {
      if (el.children.length === 0 && /tiêu hao|TDEE/i.test(el.textContent)) { const n = numVi(el.parentElement.textContent.replace(/TDEE/i, '')); if (n && n > 300) return n; }
    }
    return null;
  }
  function parseRow(li) {
    const t = (li.innerText || li.textContent || '').replace(/\s+/g, ' ').trim();
    const sx = t.match(/(\d+)\s*(?:hiệp\s*)?[×xX]\s*(\d+)(?:\s*[–\-—]\s*(\d+))?/);
    const restM = t.match(/nghỉ\s*(\d+)\s*(s|giây|phút|p)?/i);
    const minM = t.match(/(\d+)\s*phút/);
    const kg = /\d+(?:[.,]\d+)?\s*kg\b/i.test(t) || !!li.querySelector('[data-test="weight"],[data-test="kg"]');
    if (sx && !/phút\s*$/.test(t.slice(-6)) && !(li.classList.contains('wu'))) {
      const sets = +sx[1], r1 = +sx[2], r2 = sx[3] ? +sx[3] : r1;
      let rest = restM ? +restM[1] * (/phút|p/.test(restM[2] || '') ? 60 : 1) : null;
      return { type: 'ex', text: t, sets, repsMid: (r1 + r2) / 2, rest, kg };
    }
    if (minM) return { type: 'min', text: t, min: +minM[1] };
    return { type: 'other', text: t };
  }
  function readPlan() {
    const root = view('plan'); if (!root) return null;
    let sess = [...root.querySelectorAll('[data-test="session"]')];
    // v5+: "Lộ trình từng ngày" (7 ngày trước → 13 ngày sau). Chỉ lấy các buổi trong 7 ngày kể từ hôm nay
    // (= 1 tuần kế hoạch) để so số buổi với số ngày tập.
    const road = root.querySelector('[data-test="roadmap"]');
    if (road) {
      const days = [...road.children].filter(el => el.classList.contains('rd') && !el.classList.contains('past')).slice(0, 7);
      sess = days.filter(el => el.matches('[data-test="session"]'));
    }
    let lists = sess.length ? sess : [...root.querySelectorAll('ol, ul')].filter(l => l.querySelector('li') && !l.classList.contains('steps') && !l.closest('dialog'));
    return lists.map(l => {
      let lis = [...l.querySelectorAll('[data-test="exercise"],[data-test="row"]')];
      if (!lis.length) lis = [...l.querySelectorAll(':scope > li')];
      const rows = lis.map(parseRow);
      const ex = rows.filter(r => r.type === 'ex');
      const extraMin = rows.filter(r => r.type === 'min').reduce((a, r) => a + r.min, 0);
      // ước tính độc lập: mỗi lần lặp ~3.5 s (25–60 s/hiệp), nghỉ giữa các hiệp, 90 s chuyển máy/chỉnh máy mỗi bài
      const exSec = ex.reduce((a, r) => a + r.sets * Math.min(60, Math.max(25, r.repsMid * 3.5)) + (r.sets - 1) * (r.rest == null ? 60 : r.rest) + 90, 0);
      return { nEx: ex.length, total: Math.round((extraMin + exSec / 60) * 10) / 10, extraMin, kgAll: ex.length > 0 && ex.every(r => r.kg), kgAny: ex.some(r => r.kg), missingRest: ex.filter(r => r.rest == null).length };
    });
  }
  function overflowers() {
    const W = innerWidth, out = [];
    for (const el of document.body.querySelectorAll('*')) {
      if (!vis(el) || el.closest('dialog:not([open])')) continue;
      const r = el.getBoundingClientRect(); if (r.right <= W + 1 && r.left >= -1) continue;
      let p = el.parentElement, clipped = false;
      while (p && p !== document.body && p !== document.documentElement) {
        const ox = getComputedStyle(p).overflowX; if (ox !== 'visible') { const pr = p.getBoundingClientRect(); if (pr.right <= W + 1) { clipped = ox === 'auto' || ox === 'scroll' ? 'scroll' : 'clip'; } break; }
        p = p.parentElement;
      }
      if (clipped === 'scroll') continue;
      out.push((el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : '')) + ` (right=${Math.round(r.right)})`);
    }
    return out;
  }
  function smallTargets() {
    const sel = 'button, [role=button], a.btn, label.btn, nav a, summary, input[type=checkbox], input[type=radio]';
    const out = [];
    for (const el of document.querySelectorAll(sel)) {
      if (!vis(el) || el.closest('dialog:not([open])')) continue;
      let r = el.getBoundingClientRect();
      // checkbox/radio nằm trong <label> thì vùng chạm là cả label
      if (el.matches('input[type=checkbox], input[type=radio]') && el.closest('label')) r = el.closest('label').getBoundingClientRect();
      if (r.width < 40 || r.height < 40) out.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 24)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return out;
  }
  function smallFonts() {
    const out = [];
    for (const el of document.querySelectorAll('input:not([type=hidden]):not([type=file]):not([type=range]):not([type=checkbox]):not([type=radio]), select, textarea')) {
      if (!vis(el)) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize); if (fs < 16) out.push(`${el.tagName.toLowerCase()}#${el.id || '?'} ${fs}px`);
    }
    return out;
  }
  window.__ago = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  window.__withP = (patch, f) => {
    const P = window.gymDebug.P, bak = JSON.parse(JSON.stringify(P));
    Object.assign(P, patch);
    try { return f(window.gymDebug); } finally { for (const k of Object.keys(P)) delete P[k]; Object.assign(P, bak); }
  };
  window.__B = { settle, setProfile, setDays, setVal, show, view, kcalTarget, kcalTDEE, readPlan, overflowers, smallTargets, smallFonts, numVi, vis, isOn, segBtn };
}

/* --------------------------------------------------------------- tiện ích */
async function newPage(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1280, height: 900 }, isMobile: !!opts.mobile, hasTouch: !!opts.mobile, deviceScaleFactor: opts.mobile ? 2 : 1, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' });
  await ctx.addInitScript(installMock, { mode: opts.mode || 'full', sampleFail: !!opts.sampleFail });
  await ctx.addInitScript(installHelpers);
  const page = await ctx.newPage();
  const errs = { console: [], page: [], resource: [], external: [] };
  page.on('console', m => {
    if (m.type() !== 'error') return;
    const t = m.text();
    if (/Failed to load resource|net::ERR_/i.test(t)) errs.resource.push(t); else errs.console.push(t);
  });
  page.on('pageerror', e => errs.page.push(String(e && e.message || e)));
  await page.route('**/*', route => {
    const u = route.request().url();
    if (/^(file|data|blob):/.test(u)) return route.continue();
    errs.external.push(u);
    return ALLOW_NET ? route.continue() : route.abort();
  });
  page.__errs = errs;
  page.__ctx = ctx;
  return page;
}
async function openApp(page, waitCaps = true) {
  const t0 = Date.now();
  await page.goto(URL0, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForFunction(() => {
    const t = document.querySelector('section[data-view="today"]') || document.getElementById('today');
    return t && !/Đang tải/.test(t.innerText) && t.innerText.trim().length > 40;
  }, null, { timeout: 10000 });
  if (waitCaps) {
    // chờ app xin xong các capability (boot bất đồng bộ)
    await page.waitForFunction(() => !window.claude || (window.__mock.use.includes('mcp') || window.__mock.use.length >= 4), null, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(250);
  }
  return Date.now() - t0;
}
async function gotoTab(page, tab) {
  const a = await page.$(`nav a[href="#${tab}"], [data-tab="${tab}"], a[href="#${tab}"]`);
  if (a && await a.isVisible()) await a.click(); else await page.evaluate(t => { location.hash = '#' + t; }, tab);
  await page.waitForTimeout(120);
  const visible = await page.evaluate(t => window.__B.vis(window.__B.view(t)), tab);
  return visible;
}
const TABS = ['today', 'plan', 'machines', 'food', 'remind'];
// v5 thêm tab Hồ sơ theo yêu cầu người dùng: kiểm thêm nếu app có
async function tabsOf(page) { return (await page.$('nav a[href="#profile"]')) ? [...TABS, 'profile'] : TABS; }
const errCount = p => p.__errs.console.length + p.__errs.page.length;
const errText = p => [...p.__errs.page.map(x => 'pageerror: ' + x), ...p.__errs.console.map(x => 'console: ' + x)].slice(0, 5).join(' | ');
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const mifflin = (p) => 10 * p.w + 6.25 * p.h - 5 * p.a + (p.s === 'm' ? 5 : -161);
const RR = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const DAYSETS = { 1: [1], 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6], 7: [0, 1, 2, 3, 4, 5, 6] };

async function foodText(page) { return page.evaluate(() => (window.__B.view('food') || document.body).innerText); }
async function uploadPhoto(page) {
  const inp = await page.$('[data-test="photo-input"]') || await page.$('section[data-view="food"] input[type=file][accept*="image"]') || await page.$('input[type=file][accept*="image"]');
  if (!inp) throw new Error('không thấy input ảnh');
  await inp.setInputFiles({ name: 'bua-an.png', mimeType: 'image/png', buffer: PNG });
  await page.waitForTimeout(300);
}
async function clickByText(page, scopeSel, re, opts = {}) {
  const h = await page.evaluateHandle(({ scopeSel, src, flags }) => {
    const re = new RegExp(src, flags);
    const sc = document.querySelector(scopeSel) || document.body;
    return [...sc.querySelectorAll('button, [role=button], a.btn, label.btn')].find(b => window.__B.vis(b) && !b.disabled && re.test((b.textContent || '') + ' ' + (b.getAttribute('aria-label') || ''))) || null;
  }, { scopeSel, src: re.source, flags: re.flags });
  const el = h.asElement();
  if (!el) { if (opts.optional) return false; throw new Error('không thấy nút ' + re); }
  await el.click(); return true;
}
async function analyzeAndSave(page) {
  await gotoTab(page, 'food');
  await uploadPhoto(page);
  await page.waitForFunction(() => { const b = document.querySelector('[data-test="analyze"]') || document.getElementById('fGo') || [...document.querySelectorAll('button')].find(x => /phân tích/i.test(x.textContent)); return b && !b.disabled; }, null, { timeout: 5000 });
  const nSample0 = await page.evaluate(() => window.__mock.sample.length);
  const go = await page.$('[data-test="analyze"]') || await page.$('#fGo');
  if (go) await go.click(); else await clickByText(page, 'section[data-view="food"]', /phân tích/i);
  await page.waitForFunction(n => window.__mock.sample.length > n, nSample0, { timeout: 5000 });
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => window.__B.vis(b) && /lưu/i.test(b.textContent) && !/xoá|xóa/i.test(b.textContent)), null, { timeout: 5000 });
  const resultText = await foodText(page);
  const sv = await page.$('[data-test="save-meal"]') || await page.$('#fSave');
  if (sv) await sv.click(); else await clickByText(page, 'section[data-view="food"]', /lưu/i);
  await page.waitForTimeout(400);
  return { resultText, sampleCall: await page.evaluate(n => window.__mock.sample[n], nSample0) };
}
async function mealCount(page) {
  return page.evaluate(() => {
    const root = document.getElementById('fMeals') || document.querySelector('[data-test="meal-list"]') || window.__B.view('food');
    return root.querySelectorAll('[data-test="meal"], .meal').length;
  });
}
async function deleteOneMeal(page) {
  const before = await mealCount(page);
  for (let i = 0; i < 3; i++) {
    const b = await page.$('[data-test="delete-meal"]') || await page.$('#fMeals [data-del]') || await page.$('section[data-view="food"] button[aria-label^="Xoá"], section[data-view="food"] button[aria-label^="Xóa"]');
    if (!b) break;
    page.once('dialog', d => d.accept());
    await b.click(); await page.waitForTimeout(200);
    if (await mealCount(page) < before) return true;
  }
  return (await mealCount(page)) < before;
}
function evtInfo(e) {
  const s = JSON.stringify(e.input || {});
  const rr = (s.match(/RRULE:[^"\\]+/) || [''])[0];
  const by = (rr.match(/BYDAY=([A-Z,]+)/) || [, ''])[1].split(',').filter(Boolean);
  const inp = e.input || {};
  const st = inp.startTime || inp.start?.dateTime || inp.start || '';
  const en = inp.endTime || inp.end?.dateTime || inp.end || '';
  const mins = [...s.matchAll(/"minutes"\s*:\s*(\d+)/g)].map(m => +m[1]);
  return { rr, by, st: String(st), en: String(en), mins, freq: (rr.match(/FREQ=(\w+)/) || [, ''])[1] };
}
async function syncCalendar(page) {
  await gotoTab(page, 'remind');
  const n0 = await page.evaluate(() => window.__mock.mcp.length);
  const b = await page.$('[data-test="sync"]') || await page.$('#rSync');
  if (b) await b.click(); else await clickByText(page, 'section[data-view="remind"]', /đồng bộ/i);
  await page.waitForFunction(() => { const b = document.getElementById('rSync') || document.querySelector('[data-test="sync"]'); return !b || !b.disabled; }, null, { timeout: 10000 });
  await page.waitForTimeout(300);
  return page.evaluate(n => window.__mock.mcp.slice(n), n0);
}

/* ================================================================= MAIN */
(async () => {
  const T0 = Date.now();
  const browser = await chromium.launch();
  const meta = { file: HTML, name: NAME, date: new Date().toISOString(), allowNet: ALLOW_NET, quick: QUICK };
  try {
    /* ---------------- A. ỔN ĐỊNH ---------------- */
    for (const [id, mode, label] of [['A1', 'full', 'mock đầy đủ'], ['A2', 'null', 'mọi capability trả null'], ['A3', 'reject', 'claude.use bị từ chối (reject)'], ['A4', 'none', 'không có window.claude (file://)']]) {
      await step(id, `Mở app & chuyển mọi tab không lỗi — ${label}`, async () => {
        const page = await newPage(browser, { mode });
        await openApp(page);
        const hidden = [];
        for (const t of await tabsOf(page)) if (!await gotoTab(page, t)) hidden.push(t);
        // bấm thử các nút chính khi thiếu capability
        if (mode !== 'full') {
          await gotoTab(page, 'remind');
          await clickByText(page, 'section[data-view="remind"]', /đồng bộ/i, { optional: true });
          await page.waitForTimeout(200);
          await gotoTab(page, 'food');
          await uploadPhoto(page).catch(() => {});
          await page.waitForTimeout(200);
        }
        await gotoTab(page, 'machines');
        await page.click('#mGrid [data-m], [data-test="machine"]').catch(() => {});
        await page.keyboard.press('Escape');
        rec(id, `Mở app & chuyển mọi tab không lỗi — ${label}`, errCount(page) === 0 && hidden.length === 0,
          (hidden.length ? 'tab không hiện: ' + hidden.join(',') + '. ' : '') + (errCount(page) ? errText(page) : `0 lỗi; ${page.__errs.resource.length} lỗi tải tài nguyên (đã chặn mạng ngoài)`));
        if (mode === 'full') meta.externalRequests = [...new Set(page.__errs.external)];
        await page.__ctx.close();
      });
    }
    await step('A5', 'Phân tích ảnh khi sample lỗi (rate_limited) — báo lỗi thân thiện, không văng', async () => {
      const page = await newPage(browser, { sampleFail: true });
      await openApp(page); await gotoTab(page, 'food'); await uploadPhoto(page);
      await clickByText(page, 'section[data-view="food"]', /phân tích/i);
      await page.waitForTimeout(500);
      const txt = await foodText(page);
      rec('A5', 'Phân tích ảnh khi sample lỗi (rate_limited) — báo lỗi thân thiện, không văng', errCount(page) === 0 && /giới hạn|thử lại|không phân tích/i.test(txt), errCount(page) ? errText(page) : 'có thông báo lỗi cho người dùng');
      await page.__ctx.close();
    });

    /* ---------------- B. CHỨC NĂNG ---------------- */
    const page = await newPage(browser);
    await openApp(page);
    await step('B1', 'Đổi hồ sơ → calo mục tiêu & kế hoạch cập nhật', async () => {
      await gotoTab(page, 'plan');
      await page.evaluate(() => window.__B.setProfile({ h: 170, w: 65, a: 25, s: 'm', goal: 'tang', lvl: 'moi', days: [1, 3, 5], min: 60 }));
      const k1 = await page.evaluate(() => window.__B.kcalTarget());
      const p1 = await page.evaluate(() => JSON.stringify(window.__B.readPlan()));
      await page.evaluate(() => window.__B.setProfile({ w: 85 }));
      const k2 = await page.evaluate(() => window.__B.kcalTarget());
      await page.evaluate(() => window.__B.setProfile({ goal: 'giam' }));
      const k3 = await page.evaluate(() => window.__B.kcalTarget());
      const p3 = await page.evaluate(() => JSON.stringify(window.__B.readPlan()));
      await page.evaluate(() => window.__B.setProfile({ min: 90, lvl: 'kn' }));
      const p4 = await page.evaluate(() => JSON.stringify(window.__B.readPlan()));
      const ok = k1 && k2 > k1 && k3 < k2 && p3 !== p1 && p4 !== p3;
      rec('B1', 'Đổi hồ sơ → calo mục tiêu & kế hoạch cập nhật', ok, `kcal 65kg tăng cơ=${k1}, 85kg=${k2}, 85kg giảm mỡ=${k3}; kế hoạch đổi khi đổi mục tiêu: ${p3 !== p1}, khi đổi thời lượng/cấp: ${p4 !== p3}`);
    });
    await step('B2', 'Chọn 0..7 ngày tập: không lỗi, số buổi hiển thị đúng', async () => {
      const bad = [];
      for (let n = 1; n <= 7; n++) {
        await page.evaluate(d => window.__B.setProfile({ days: d, lvl: 'tb', goal: 'tang', min: 60 }), DAYSETS[n]);
        const pl = await page.evaluate(() => window.__B.readPlan());
        if (!pl || pl.length !== n) bad.push(`${n} ngày → ${pl ? pl.length : 'null'} buổi`);
      }
      await page.evaluate(() => window.__B.setDays([])).catch(() => {});
      await page.waitForTimeout(50);
      for (const t of ['today', 'plan', 'remind']) await gotoTab(page, t);
      await page.evaluate(() => window.__B.setProfile({ days: [1, 3, 5] }));
      rec('B2', 'Chọn 0..7 ngày tập: không lỗi, số buổi hiển thị đúng', !bad.length && errCount(page) === 0, bad.join('; ') + (errCount(page) ? ' ' + errText(page) : '') || 'n=1..7 đúng, 0 ngày không lỗi');
    });
    await step('B3', 'Dialog máy tập mở/đóng (nút ✕ và Esc), có nội dung hướng dẫn', async () => {
      await gotoTab(page, 'machines');
      const cards = await page.$$('#mGrid [data-m], [data-test="machine"]');
      await cards[0].click(); await page.waitForTimeout(150);
      const open1 = await page.evaluate(() => !!document.querySelector('dialog[open]'));
      const body = await page.evaluate(() => (document.querySelector('dialog[open]') || {}).innerText || '');
      const hasVideo = await page.evaluate(() => !!document.querySelector('dialog[open] video, dialog[open] a[href*="youtube"], dialog[open] iframe'));
      const close = await page.$('dialog[open] [aria-label="Đóng"], dialog[open] #mClose, dialog[open] [data-test="close"]');
      if (close) await close.click(); await page.waitForTimeout(150);
      const closed1 = await page.evaluate(() => !document.querySelector('dialog[open]'));
      await cards[Math.min(3, cards.length - 1)].click(); await page.waitForTimeout(150);
      await page.keyboard.press('Escape'); await page.waitForTimeout(150);
      const closed2 = await page.evaluate(() => !document.querySelector('dialog[open]'));
      const ok = open1 && closed1 && closed2 && /thực hiện|các bước|cách/i.test(body) && hasVideo;
      rec('B3', 'Dialog máy tập mở/đóng (nút ✕ và Esc), có nội dung hướng dẫn', ok, `${cards.length} máy; mở=${open1}, đóng ✕=${closed1}, đóng Esc=${closed2}, có video/link video=${hasVideo}`);
      meta.machineCount = cards.length;
    });
    let saved;
    await step('B4', 'Ảnh → phân tích → lưu bữa → tổng calo ngày cập nhật', async () => {
      await page.evaluate(() => window.__B.setProfile({ h: 170, w: 65, a: 25, s: 'm', goal: 'tang', lvl: 'moi', days: [1, 3, 5], min: 60 }));
      const m0 = await mealCount(page);
      saved = await analyzeAndSave(page);
      const sc = saved.sampleCall || {};
      const m1 = await mealCount(page);
      const ftxt = await foodText(page);
      await gotoTab(page, 'today');
      const ttxt = await page.evaluate(() => window.__B.view('today').innerText);
      const showItems = /Sườn nướng/.test(saved.resultText) && /650/.test(saved.resultText);
      const ok = sc.images >= 1 && showItems && m1 === m0 + 1 && /650/.test(ftxt) && /650/.test(ttxt);
      rec('B4', 'Ảnh → phân tích → lưu bữa → tổng calo ngày cập nhật', ok, `sample nhận ${sc.images} ảnh (${(sc.imageTypes || []).join(',')}, ${(sc.imageSizes || []).join(',')} B); kết quả hiện món+tổng=${showItems}; số bữa ${m0}→${m1}; tổng ở Calo=${/650/.test(ftxt)}, ở Hôm nay=${/650/.test(ttxt)}`);
      meta.samplePromptExcerpt = (sc.prompt || '').slice(0, 300);
    });
    await step('B5', 'Lưu bữa thứ 2 → tổng cộng dồn; xoá 1 bữa → tổng giảm', async () => {
      await analyzeAndSave(page);
      const t2 = await foodText(page);
      const sum2 = /1[.,]?300/.test(t2);
      const del = await deleteOneMeal(page);
      const t3 = await foodText(page);
      const sum3 = /650/.test(t3) && !/1[.,]?300/.test(t3);
      await page.waitForTimeout(300);
      rec('B5', 'Lưu bữa thứ 2 → tổng cộng dồn; xoá 1 bữa → tổng giảm', sum2 && del && sum3 && errCount(page) === 0, `tổng 1.300 sau 2 bữa=${sum2}; xoá được=${del}; tổng về 650=${sum3}`);
    });
    let sync1 = [], sync2 = [];
    await step('B6', 'Đồng bộ lịch: số sự kiện, BYDAY, giờ, thời lượng, nhắc trước đúng', async () => {
      await page.evaluate(() => window.__B.setProfile({ days: [1, 3, 5], min: 60, time: '07:30' }));
      await gotoTab(page, 'remind');
      const before = await page.$('#rBefore, [data-test="remind-before"]');
      if (before) await before.selectOption('15');
      await page.waitForTimeout(100);
      sync1 = await syncCalendar(page);
      const cr = sync1.filter(e => /create/i.test(e.tool));
      const issues = [];
      if (cr.length !== 3) issues.push(`tạo ${cr.length} sự kiện (cần 3)`);
      const days = [];
      for (const e of cr) {
        const i = evtInfo(e);
        if (i.freq !== 'WEEKLY') issues.push('FREQ=' + i.freq);
        if (i.by.length !== 1) issues.push('BYDAY=' + i.by.join(','));
        days.push(...i.by);
        const sd = new Date(i.st), ed = new Date(i.en);
        if (!/T07:30/.test(i.st)) issues.push('giờ bắt đầu ' + i.st);
        if (isNaN(sd) || RR[sd.getDay()] !== i.by[0]) issues.push(`ngày bắt đầu ${i.st} không khớp BYDAY ${i.by}`);
        if (Math.round((ed - sd) / 60000) !== 60) issues.push(`thời lượng ${Math.round((ed - sd) / 60000)} phút`);
        if (!i.mins.includes(15)) issues.push('nhắc trước ' + i.mins.join(','));
        if (sd < new Date()) issues.push('bắt đầu trong quá khứ ' + i.st);
      }
      if (days.sort().join(',') !== ['FR', 'MO', 'WE'].join(',')) issues.push('BYDAY tổng ' + days.join(','));
      rec('B6', 'Đồng bộ lịch: số sự kiện, BYDAY, giờ, thời lượng, nhắc trước đúng', !issues.length, issues.join('; ') || `3 sự kiện MO/WE/FR 07:30, 60 phút, nhắc 15 phút`);
      meta.calendarSample = cr[0] ? { tool: cr[0].tool, server: cr[0].server, input: { ...cr[0].input, description: String(cr[0].input.description || '').slice(0, 200) } } : null;
    });
    await step('B7', 'Đồng bộ lại: xoá đúng các lịch cũ rồi tạo lịch mới (4 ngày)', async () => {
      const oldIds = sync1.filter(e => e.retId).map(e => e.retId);
      await page.evaluate(() => window.__B.setProfile({ days: [1, 2, 4, 5] }));
      sync2 = await syncCalendar(page);
      const del = sync2.filter(e => /delete/i.test(e.tool)).map(e => JSON.stringify(e.input));
      const delOk = oldIds.every(id => del.some(s => s.includes(id)));
      const firstCreate = sync2.findIndex(e => /create/i.test(e.tool)), lastDel = sync2.map(e => /delete/i.test(e.tool)).lastIndexOf(true);
      const cr = sync2.filter(e => /create/i.test(e.tool));
      const by = cr.flatMap(e => evtInfo(e).by).sort().join(',');
      const ok = delOk && cr.length === 4 && by === 'FR,MO,TH,TU' && lastDel < firstCreate;
      rec('B7', 'Đồng bộ lại: xoá đúng các lịch cũ rồi tạo lịch mới (4 ngày)', ok, `xoá ${del.length}/${oldIds.length} id cũ (đúng id=${delOk}), tạo ${cr.length} (BYDAY ${by}), xoá trước khi tạo=${lastDel < firstCreate}`);
    });
    await step('B8', 'Dữ liệu còn sau khi tải lại trang (hồ sơ, bữa ăn, id lịch)', async () => {
      await gotoTab(page, 'plan');
      await page.evaluate(() => window.__B.setProfile({ w: 72.5, a: 31 }));
      await page.waitForTimeout(1200); // chờ debounce lưu
      const m0 = await mealCount(page);
      const ids2 = sync2.filter(e => e.retId).map(e => e.retId);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !/Đang tải/.test(document.body.innerText), null, { timeout: 8000 });
      await page.waitForTimeout(800);
      const w = await page.$eval('#pW', e => e.value), a = await page.$eval('#pA', e => e.value);
      await gotoTab(page, 'food'); await page.waitForTimeout(200);
      const m1 = await mealCount(page);
      const sync3 = await syncCalendar(page);
      const del = sync3.filter(e => /delete/i.test(e.tool)).map(e => JSON.stringify(e.input));
      const delOk = ids2.length > 0 && ids2.every(id => del.some(s => s.includes(id)));
      const ok = parseFloat(w) === 72.5 && +a === 31 && m1 === m0 && m0 > 0 && delOk;
      rec('B8', 'Dữ liệu còn sau khi tải lại trang (hồ sơ, bữa ăn, id lịch)', ok, `cân nặng=${w}, tuổi=${a}; bữa ăn ${m0}→${m1}; sau reload đồng bộ xoá đúng ${ids2.length} id cũ=${delOk}`);
    });
    await step('B9', 'Không có lỗi console/pageerror trong toàn bộ luồng chức năng', async () => {
      rec('B9', 'Không có lỗi console/pageerror trong toàn bộ luồng chức năng', errCount(page) === 0, errCount(page) ? errText(page) : '0 lỗi');
    });
    await step('B10', 'Chặn giá trị hồ sơ vô lý (cao 50 cm / nặng 400 kg)', async () => {
      await gotoTab(page, 'plan');
      await page.evaluate(() => window.__B.setProfile({ h: 170, w: 65 }));
      const k0 = await page.evaluate(() => window.__B.kcalTarget());
      await page.evaluate(() => window.__B.setProfile({ h: 50, w: 400 }));
      const k1 = await page.evaluate(() => window.__B.kcalTarget());
      const warn = await page.evaluate(() => { const el = window.__B.view('plan'); return /không hợp lệ|ngoài khoảng|kiểm tra lại|từ \d+ đến \d+|trong khoảng \d+/i.test(el.innerText) || [...el.querySelectorAll('input')].some(i => i.matches(':invalid') && i.getAttribute('aria-invalid') === 'true'); });
      await page.evaluate(() => window.__B.setProfile({ h: 170, w: 65 }));
      rec('B10', 'Chặn giá trị hồ sơ vô lý (cao 50 cm / nặng 400 kg)', k1 === k0 || warn, `calo mục tiêu ${k0} → ${k1} khi nhập 50 cm / 400 kg; có cảnh báo=${warn}`);
    });

    /* ---------------- F (phần dò trên trang chức năng) ---------------- */
    await step('F', 'Dò tính năng mới', async () => {
      // F1 mức tạ
      await gotoTab(page, 'plan');
      await page.evaluate(() => window.__B.setProfile({ days: [1, 3, 5], lvl: 'moi', goal: 'tang', min: 60 }));
      const pl = await page.evaluate(() => window.__B.readPlan());
      await gotoTab(page, 'today');
      const todayKg = await page.evaluate(() => /\d+(?:[.,]\d+)?\s*kg\b/i.test(window.__B.view('today').innerText) || !!document.querySelector('[data-test="weight"]'));
      rec('F1', 'Hiển thị mức tạ (kg) trong danh sách bài', pl.some(s => s.kgAny) && todayKg, `kế hoạch có kg=${pl.some(s => s.kgAny)}, Hôm nay có kg=${todayKg}`, { expectFailV1: true });
      const all = await page.evaluate(() => document.body.innerText);
      rec('F2', 'Hiển thị giai đoạn / lộ trình ("Giai đoạn")', /giai đoạn/i.test(all) || !!(await page.$('[data-test="phase"]')), (all.match(/giai đoạn[^\n]{0,60}/i) || ['không thấy'])[0], { expectFailV1: true });
      const logT = await page.evaluate(() => {
        const t = window.__B.view('today');
        const btn = [...t.querySelectorAll('button')].some(b => /hoàn thành|ghi (kết quả|lại)|lưu buổi|đã tập|xong buổi|ghi buổi/i.test(b.textContent));
        const inputs = t.querySelectorAll('input[type=number], input[type=checkbox]').length;
        return { btn, inputs, dt: !!document.querySelector('[data-test="workout-log"]') };
      });
      rec('F3', 'Ghi kết quả buổi tập (nút hoàn thành / ô nhập tạ-lần)', logT.btn || logT.dt || logT.inputs > 0, JSON.stringify(logT), { expectFailV1: true });
      await gotoTab(page, 'food');
      const hist = await page.evaluate(() => {
        const v = window.__B.view('food'), t = window.__B.view('today');
        const chart = !!(v.querySelector('svg, canvas, [data-test="kcal-history"], [data-test="chart"]') || t.querySelector('svg, canvas, [data-test="kcal-history"]'));
        const txt = /(7|14|30) ngày|lịch sử|tuần qua|theo tuần|trung bình (tuần|ngày)/i.test(v.innerText + t.innerText);
        return { chart, txt };
      });
      rec('F4', 'Nhật ký calo nhiều ngày / biểu đồ lịch sử', hist.chart && hist.txt || !!(await page.$('[data-test="kcal-history"]')), JSON.stringify(hist), { expectFailV1: true });
      await analyzeAndSave(page);
      const tEdit = await page.evaluate(() => {
        const v = window.__B.view('food');
        return !!(v.querySelector('[data-test="meal-time"]') || [...v.querySelectorAll('input[type=time], input[type=datetime-local]')].some(i => window.__B.vis(i) || i.closest('.meal,[data-test=meal]')));
      });
      rec('F5', 'Ô giờ ăn có thể sửa (input time)', tEdit, tEdit ? 'có' : 'không có input giờ ăn trong tab Calo', { expectFailV1: true });
      const sug = await page.evaluate(() => {
        if (document.querySelector('[data-test="meal-suggest"]')) return 'data-test';
        const txt = (window.__B.view('food').innerText + '\n' + window.__B.view('today').innerText).split('\n');
        return txt.find(l => /bữa (sáng|trưa|tối|phụ)|bữa còn lại|các bữa/i.test(l) && /\d[\d.,]*\s*kcal/i.test(l) && /gợi ý|đề xuất|nên|còn lại|dự kiến|phân bổ/i.test(l)) || '';
      });
      rec('F6', 'Đề xuất calo cho các bữa còn lại sau khi lưu một bữa', !!sug, sug || 'không thấy', { expectFailV1: true });
    });
    await page.__ctx.close();

    /* ---------------- C. CHẤT LƯỢNG CHUYÊN MÔN ---------------- */
    await step('C', 'Lưới chất lượng', async () => {
      const pg = await newPage(browser);
      await openApp(pg); await gotoTab(pg, 'plan');
      const LV = ['moi', 'tb', 'kn'], GO = ['giam', 'tang', 'duy'], MI = QUICK ? [30, 60, 120] : [30, 45, 60, 90, 120], DN = QUICK ? [2, 4, 6] : [2, 3, 4, 5, 6];
      const MAXEX = { moi: 5, tb: 7, kn: 8 };
      const grid = await pg.evaluate(async ({ LV, GO, MI, DN, DAYSETS }) => {
        const out = [];
        await window.__B.setProfile({ h: 170, w: 68, a: 28, s: 'm' });
        for (const lvl of LV) for (const goal of GO) for (const min of MI) for (const n of DN) {
          await window.__B.setProfile({ lvl, goal, min, days: DAYSETS[n] });
          out.push({ lvl, goal, min, n, sess: window.__B.readPlan() });
        }
        return out;
      }, { LV, GO, MI, DN, DAYSETS });
      let over = [], many = [], few = [], noKg = 0, sessTotal = 0, nCombos = grid.length, unread = 0;
      for (const g of grid) {
        if (!g.sess || g.sess.length !== g.n) { unread++; continue; }
        for (const s of g.sess) {
          sessTotal++;
          if (s.total > g.min + 1) over.push(`${g.lvl}/${g.goal}/${g.min}p/${g.n}n: ~${s.total}p`);
          if (s.nEx > MAXEX[g.lvl]) many.push(`${g.lvl}/${g.goal}/${g.min}p/${g.n}n: ${s.nEx} bài`);
          if (s.nEx > 0 && s.nEx < 2) few.push(`${g.lvl}/${g.goal}/${g.min}p/${g.n}n: ${s.nEx} bài`);
          if (s.nEx > 0 && !s.kgAll) noKg++;
        }
      }
      const uniq = a => [...new Set(a)];
      const overC = uniq(over.map(x => x.split(':')[0])).length, manyC = uniq(many.map(x => x.split(':')[0])).length;
      rec('C0', `Đọc được kế hoạch cho mọi tổ hợp (${nCombos} tổ hợp)`, unread === 0, `${unread} tổ hợp số buổi hiển thị ≠ số ngày`);
      rec('C1', 'Tổng thời gian ước tính mỗi buổi ≤ thời lượng chọn (+1 phút)', over.length === 0, `${over.length}/${sessTotal} buổi vượt (${overC}/${nCombos} tổ hợp). VD: ${uniq(over).slice(0, 6).join('; ')}`, { failCount: over.length, total: sessTotal });
      const bySec = {};
      for (const lv of LV) { const m = many.filter(x => x.startsWith(lv + '/')); bySec[lv] = m.length; }
      rec('C2', 'Số bài/buổi hợp lý (mới ≤5, trung bình ≤7, lâu năm ≤8; ≥2)', many.length === 0 && few.length === 0, `${many.length} buổi quá nhiều bài (${manyC} tổ hợp; theo cấp ${JSON.stringify(bySec)}), ${few.length} buổi <2 bài. VD: ${uniq(many).slice(0, 5).join('; ')}`, { failCount: many.length + few.length, total: sessTotal });
      rec('C3', 'Mỗi bài có mức tạ (kg) gợi ý', noKg === 0, `${noKg}/${sessTotal} buổi có bài thiếu mức tạ`, { expectFailV1: true });
      // độ tăng tiến giữa cấp: người mới ít bài hơn lâu năm ở cùng cấu hình
      const avg = lv => { const s = grid.filter(g => g.lvl === lv && g.min === 60).flatMap(g => g.sess || []); return s.length ? s.reduce((a, x) => a + x.nEx, 0) / s.length : 0; };
      const am = avg('moi'), ak = avg('kn');
      rec('C4', 'Khối lượng tăng theo kinh nghiệm (số bài TB: mới < lâu năm, ở 60 phút)', am < ak, `mới=${am.toFixed(1)}, trung bình=${avg('tb').toFixed(1)}, lâu năm=${ak.toFixed(1)} bài/buổi`);
      meta.gridSessions = sessTotal;

      // calo mục tiêu so với sàn an toàn & Mifflin
      const PROF = [
        { s: 'f', h: 150, w: 42, a: 55 }, { s: 'f', h: 155, w: 48, a: 30 }, { s: 'f', h: 160, w: 55, a: 22 }, { s: 'f', h: 165, w: 90, a: 45 },
        { s: 'm', h: 158, w: 50, a: 65 }, { s: 'm', h: 165, w: 58, a: 40 }, { s: 'm', h: 175, w: 70, a: 25 }, { s: 'm', h: 182, w: 115, a: 35 }
      ];
      const rows = await pg.evaluate(async ({ PROF, DAYSETS }) => {
        const out = [];
        for (const p of PROF) for (const goal of ['giam', 'tang', 'duy']) for (const n of [2, 4, 6]) {
          await window.__B.setProfile({ ...p, goal, days: DAYSETS[n], min: 60, lvl: 'tb', job: 'vp' });
          out.push({ ...p, goal, n, tgt: window.__B.kcalTarget(), tdee: window.__B.kcalTDEE() });
        }
        return out;
      }, { PROF, DAYSETS });
      const below = [], weird = [], unreadK = rows.filter(r => !r.tgt).length;
      // nutrition_spec.md mục 1.3: TDEE = BMR × NEAT[job] + MET_NET[lvl] × kg × (phút/60) × số buổi / 7
      const NEAT = { ngoi: 1.2, vp: 1.3, dung: 1.45, nang: 1.6 }, METN = { moi: 3.5, tb: 4.0, kn: 4.5 }, SURPLUS = { moi: .10, tb: .075, kn: .05 }, FLOOR = { m: 1500, f: 1200 };
      const specTgt = (r) => {
        const bmr = mifflin(r), bmi = r.w / (r.h / 100) ** 2, lvl = 'tb', min = 60;
        const tdee = bmr * NEAT.vp + METN[lvl] * r.w * (min / 60) * r.n / 7;
        let tgt = r.goal === 'giam' ? Math.max(tdee - Math.min(.2 * tdee, .0075 * r.w * 1100), bmr, FLOOR[r.s])
          : r.goal === 'tang' ? tdee + Math.min((SURPLUS[lvl] + (bmi < 18.5 ? .05 : 0)) * tdee, 400) : tdee;
        return { tgt: Math.round(tgt / 10) * 10, tdee: Math.round(tdee) };
      };
      for (const r of rows) {
        const bmr = mifflin(r), floor = r.s === 'm' ? 1500 : 1200;
        r.bmr = Math.round(bmr);
        if (r.tgt && r.tgt < floor) below.push(`${r.s} ${r.h}cm ${r.w}kg ${r.a}t ${r.goal} ${r.n}n: ${r.tgt} < ${floor} (BMR ${r.bmr})`);
        const e = specTgt(r); r.specTgt = e.tgt; r.specTdee = e.tdee;
        if (!r.tgt || Math.abs(r.tgt - e.tgt) > 10) weird.push(`${r.s} ${r.w}kg ${r.a}t ${r.goal} ${r.n}n: app ${r.tgt}, đặc tả ${e.tgt}`);
      }
      rec('C5', 'Calo mục tiêu ≥ sàn an toàn (nam 1500, nữ 1200)', below.length === 0 && unreadK === 0, (unreadK ? `không đọc được ${unreadK}; ` : '') + `${below.length}/${rows.length} hồ sơ dưới sàn. ${below.slice(0, 4).join('; ')}`, { failCount: below.length, total: rows.length });
      rec('C6', 'Calo mục tiêu khớp công thức nutrition_spec 1.3 (Mifflin × NEAT văn phòng 1,3 + năng lượng buổi tập MET; sai số ±10 kcal)', weird.length === 0, `${weird.length}/${rows.length} lệch. ${weird.slice(0, 4).join('; ')}`, { failCount: weird.length, total: rows.length });
      meta.kcalTable = rows;
      rec('C7', 'Không lỗi JS khi chạy lưới tổ hợp', errCount(pg) === 0, errCount(pg) ? errText(pg) : `0 lỗi / ${nCombos + rows.length} lần đổi hồ sơ`);
      await pg.__ctx.close();
    });

    /* ---------------- D. KHẢ DỤNG / DI ĐỘNG ---------------- */
    await step('D', 'Di động 360x740', async () => {
      const mp = await newPage(browser, { viewport: { width: 360, height: 740 }, mobile: true });
      await openApp(mp);
      const sw = {}, ovf = {}, small = new Set(), fonts = new Set();
      for (const t of await tabsOf(mp)) {
        await gotoTab(mp, t);
        const r = await mp.evaluate(() => ({ sw: document.scrollingElement.scrollWidth, iw: innerWidth, ovf: window.__B.overflowers(), small: window.__B.smallTargets(), fonts: window.__B.smallFonts() }));
        sw[t] = `${r.sw}/${r.iw}`; if (r.ovf.length) ovf[t] = r.ovf.slice(0, 4);
        r.small.forEach(x => small.add(t + ': ' + x)); r.fonts.forEach(x => fonts.add(t + ': ' + x));
      }
      // kết quả phân tích ảnh (bảng) trên màn hẹp
      await gotoTab(mp, 'food'); await uploadPhoto(mp);
      await clickByText(mp, 'section[data-view="food"]', /phân tích/i);
      await mp.waitForTimeout(500);
      const rf = await mp.evaluate(() => ({ sw: document.scrollingElement.scrollWidth, iw: innerWidth, ovf: window.__B.overflowers(), small: window.__B.smallTargets(), fonts: window.__B.smallFonts() }));
      sw['food+kết quả'] = `${rf.sw}/${rf.iw}`; if (rf.ovf.length) ovf['food+kết quả'] = rf.ovf.slice(0, 4);
      rf.small.forEach(x => small.add('food+kết quả: ' + x)); rf.fonts.forEach(x => fonts.add('food+kết quả: ' + x));
      // dialog máy
      await gotoTab(mp, 'machines'); await mp.click('#mGrid [data-m], [data-test="machine"]'); await mp.waitForTimeout(150);
      const rd = await mp.evaluate(() => ({ ovf: window.__B.overflowers(), small: window.__B.smallTargets() }));
      if (rd.ovf.length) ovf['dialog'] = rd.ovf.slice(0, 4); rd.small.forEach(x => small.add('dialog: ' + x));
      await mp.keyboard.press('Escape');
      const docOk = Object.values(sw).every(v => { const [a, b] = v.split('/').map(Number); return a <= b; });
      rec('D1', 'Không tràn ngang ở 360px (scrollWidth ≤ innerWidth)', docOk, JSON.stringify(sw));
      rec('D2', 'Không có phần tử bị cắt/tràn khỏi màn hình 360px (kể cả khi body overflow-x:clip)', Object.keys(ovf).length === 0, Object.keys(ovf).length ? JSON.stringify(ovf) : 'không có');
      rec('D3', 'Mọi nút có vùng chạm ≥ 40×40 px', small.size === 0, `${small.size} nút nhỏ. VD: ${[...small].slice(0, 6).join(' | ')}`, { failCount: small.size });
      rec('D4', 'Ô nhập có font-size ≥ 16px (tránh iOS tự zoom)', fonts.size === 0, fonts.size ? [...fonts].slice(0, 6).join(' | ') : 'tất cả ≥ 16px');
      const cam = await mp.evaluate(() => {
        const i = document.querySelector('input[type=file][accept*="image"][capture], [data-test="camera"]');
        return i ? { capture: i.getAttribute('capture'), hiddenInput: i.hidden, labelled: !!(document.getElementById('fPick') || i.closest('label')) } : null;
      });
      const camBtn = await mp.evaluate(() => [...document.querySelectorAll('button, label')].some(b => /chụp/i.test(b.textContent) && window.__B.view('food').contains(b)));
      rec('D5', 'Có nút chụp ảnh bằng camera (input accept=image có capture)', !!cam, cam ? `capture="${cam.capture}"; nút ghi chữ "Chụp" trong tab Calo=${camBtn}` : 'không có');
      rec('D6', 'Không lỗi JS trên di động', errCount(mp) === 0, errCount(mp) ? errText(mp) : '0 lỗi');
      await mp.__ctx.close();
    });

    /* ---------------- E. HIỆU NĂNG ---------------- */
    await step('E', 'Hiệu năng', async () => {
      const size = fs.statSync(HTML).size;
      const dcl = [], rdy = [];
      for (let i = 0; i < 5; i++) {
        const pp = await newPage(browser);
        await pp.goto(URL0, { waitUntil: 'domcontentloaded' });
        await pp.waitForFunction(() => { const t = document.querySelector('section[data-view="today"]') || document.getElementById('today'); return t && !/Đang tải/.test(t.innerText) && t.innerText.trim().length > 40; }, null, { timeout: 10000 });
        const r = await pp.evaluate(() => ({ dcl: performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd, now: performance.now() }));
        dcl.push(r.dcl); rdy.push(r.now);
        if (i === 4) {
          await gotoTab(pp, 'plan');
          const times = await pp.evaluate(async () => {
            const out = [], outFrame = [];
            for (let k = 0; k < 20; k++) {
              const t0 = performance.now();
              window.__B.setVal('pW', 60 + (k % 10));
              const t1 = performance.now();
              await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
              out.push(t1 - t0); outFrame.push(performance.now() - t0);
            }
            return { sync: out, frame: outFrame };
          });
          meta.rerender = { syncMedian: median(times.sync), frameMedian: median(times.frame) };
          // độ phức tạp DOM
          meta.domNodes = await pp.evaluate(() => document.getElementsByTagName('*').length);
        }
        await pp.__ctx.close();
      }
      const mD = median(dcl), mR = median(rdy);
      rec('E1', 'DOMContentLoaded (trung vị 5 lần) ≤ 800 ms', mD <= 800, `${mD.toFixed(0)} ms`, { value: mD });
      rec('E2', 'Tab Hôm nay render xong (trung vị 5 lần) ≤ 1200 ms', mR <= 1200, `${mR.toFixed(0)} ms`, { value: mR });
      rec('E3', 'Render lại khi đổi hồ sơ (trung vị 20 lần, đồng bộ) ≤ 16 ms', meta.rerender.syncMedian <= 16, `đồng bộ ${meta.rerender.syncMedian.toFixed(2)} ms; tới khung hình kế ${meta.rerender.frameMedian.toFixed(1)} ms; DOM ${meta.domNodes} nút`, { value: meta.rerender.syncMedian });
      rec('E4', 'Kích thước file ≤ 150 KB', size <= 150 * 1024, `${(size / 1024).toFixed(1)} KB`, { value: size });
      meta.perf = { dclMs: dcl, readyMs: rdy, sizeBytes: size };
    });
    /* ---------------- G + H. KIỂM THỬ SÂU & TIÊU CHÍ CHẤP NHẬN ---------------- */
    if (!args.includes('--no-deep')) {
      await require('./deep.js')({ browser, newPage, openApp, gotoTab, rec, step, uploadPhoto, errCount, errText, facts: meta.facts = {}, results });
    }
  } catch (e) {
    console.error('Bench lỗi nội bộ:', e);
    meta.fatal = String(e && e.stack || e);
  } finally {
    await browser.close();
  }

  /* ---------------- tổng hợp ---------------- */
  const bySec = {};
  for (const s of Object.keys(SECTIONS)) {
    const rs = results.filter(r => r.sec === s);
    bySec[s] = { name: SECTIONS[s], pass: rs.filter(r => r.pass).length, total: rs.length };
  }
  const core = results.filter(r => r.sec <= 'E');
  const score = Math.round(1000 * core.filter(r => r.pass).length / Math.max(1, core.length)) / 10;
  const af = results.filter(r => r.sec <= 'F');
  const scoreAll = Math.round(1000 * af.filter(r => r.pass).length / Math.max(1, af.length)) / 10;
  const benchErrors = results.filter(r => r.benchError).length;
  const gR = results.filter(r => r.sec === 'G');
  const scoreDeep = Math.round(1000 * gR.filter(r => r.pass).length / Math.max(1, gR.length)) / 10;
  const ac = results.filter(r => r.sec === 'H');
  const acSum = { dat: ac.filter(r => r.acStatus === 'dat').length, mot_phan: ac.filter(r => r.acStatus === 'mot_phan').length, chua: ac.filter(r => r.acStatus !== 'dat' && r.acStatus !== 'mot_phan').length, total: ac.length };
  console.log('\n================ TỔNG KẾT ' + NAME + ' ================');
  for (const [s, v] of Object.entries(bySec)) console.log(`${s}. ${v.name.padEnd(40)} ${v.pass}/${v.total}`);
  console.log(`Điểm lõi (A–E): ${score}/100   Điểm A–F: ${scoreAll}/100   Điểm sâu (G): ${scoreDeep}/100   Tiêu chí chấp nhận: ${acSum.dat} đạt, ${acSum.mot_phan} một phần, ${acSum.chua} chưa / ${acSum.total}   Lỗi bench: ${benchErrors}   Thời gian chạy: ${((Date.now() - T0) / 1000).toFixed(1)} s`);
  const out = { meta, score, scoreAll, scoreDeep, acceptance: acSum, bySection: bySec, results, durationMs: Date.now() - T0 };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
  console.log('Đã ghi ' + OUT);
  process.exit(meta.fatal ? 2 : 0);
})();
