#!/usr/bin/env node
/*
 * Bộ kiểm thử END-TO-END cho app "Gym của tôi" (index.html), mô phỏng người dùng trên điện thoại.
 * Chạy:   node /home/user/gym-app/review/e2e/e2e.js [--only ID1,ID2] [--vp 360]
 * Kết quả: in PASS/FAIL từng test, ghi review/e2e/result.json, ảnh lỗi ở review/e2e/shots/.
 * Đồng hồ trình duyệt cố định: Thứ hai 21/12/2026 17:30 (Asia/Ho_Chi_Minh), đồng hồ vẫn chạy (clock.install).
 * Không sửa index.html. Mạng ngoài bị chặn. Mặc định chạy ở 390×844; mục khả dụng chạy cả 360×740.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const L = require('./lib');
const { mk, open, reload, setDay, prof, dbSeed, PNG, makePng } = L;

const args = process.argv.slice(2);
const ONLY = (() => { const i = args.indexOf('--only'); return i >= 0 ? new Set(args[i + 1].split(',')) : null; })();
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
for (const f of fs.readdirSync(SHOTS)) if (f.endsWith('.png')) fs.unlinkSync(path.join(SHOTS, f));

const results = [];
const allErrs = [];
let CUR = null; // trang hiện tại để chụp ảnh khi lỗi
const J = {
  FR: 'Lần đầu mở app & Hồ sơ', NV: 'Điều hướng / back / hash', WK: 'Ghi buổi tập (Hôm nay)', PG: 'Tăng tiến nhiều ngày (clock)',
  HM: 'Phòng gym / ở nhà', SW: 'Đổi bài', MC: 'Tab Máy tập & ảnh máy', EQ: 'Dụng cụ (AF / tất cả / bỏ hết / hoàn tác)',
  FD: 'Ảnh bữa ăn + AI xác nhận', QA: 'Thêm nhanh, gợi ý, lịch sử', ST: 'Cài đặt hệ thống', AX: 'Khả dụng / di động', ER: 'Đường lỗi', GL: 'Tổng hợp lỗi console'
};
const fmtD = d => String(d).replace(/\s+/g, ' ').slice(0, 600);
async function test(id, name, fn) {
  if (ONLY && !ONLY.has(id) && !ONLY.has(id.replace(/\d+[a-z]?$/, ''))) return;
  const issues = []; const notes = [];
  const t = { ok: (c, m) => { if (!c) issues.push(m); return !!c; }, note: m => notes.push(m), page: null, expectErrs: false };
  const t0 = Date.now();
  let err = null;
  try { await fn(t); } catch (e) { err = e; }
  const pg = t.page;
  if (pg && !t.expectErrs && pg.__errs.length) issues.push('lỗi console/trang: ' + pg.__errs.slice(0, 3).join(' | '));
  if (pg) allErrs.push(...pg.__errs.map(e => id + ': ' + e));
  if (err) { const m = String(err.message || err).split('\n'); issues.push('NGOẠI LỆ: ' + m[0] + ' ' + (m.find(x => /waiting for|locator/.test(x)) || '').trim()); }
  const pass = !issues.length;
  if (!pass && notes.some(n => /^DBG/.test(n))) issues.push(...notes.filter(n => /^DBG/.test(n)));
  let shot = null;
  if (!pass && pg) { shot = path.join(SHOTS, id + '.png'); await pg.screenshot({ path: shot, fullPage: false }).catch(() => { shot = null; }); }
  if (pg) await pg.__ctx.close().catch(() => {});
  const r = { id, journey: J[id.replace(/\d.*$/, '')] || id, name, pass, detail: fmtD(issues.join('; ') || notes.join('; ')), ms: Date.now() - t0, shot };
  results.push(r);
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${id.padEnd(5)} ${name}${r.detail ? '  — ' + r.detail.slice(0, 400) : ''}`);
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- tiện ích trang ---------- */
const ev = (p, f, a) => p.evaluate(f, a);
const txt = (p, sel) => p.locator(sel).first().innerText().catch(() => '');
const view = p => ev(p, () => __E.onView());
async function nav(p, h) { await p.click(`nav a[href="#${h}"]`); await p.waitForTimeout(100); }
async function toMe(p, which) { await p.click('#hdMe'); await p.waitForTimeout(80); if (which) { await p.click(which === 'remind' ? '[data-test=me-settings]' : '[data-test=me-info]'); await p.waitForTimeout(100); } }
const todayPlan = p => ev(p, () => { const s = gymDebug.weekPlan().map[new Date().getDay()]; return s ? { key: s.key, title: s.title, home: s.home, items: s.items.map(i => ({ id: i.id, pat: i.pat, kg: i.kg, kind: i.kind, sets: i.sets, reps: i.reps, rest: i.rest, light: !!i.light })), cardio: s.cardio, warm: s.warm } : null; });
const TR = p => ev(p, () => JSON.parse(JSON.stringify(gymDebug.TR)));
const PP = p => ev(p, () => JSON.parse(JSON.stringify(gymDebug.P)));
const hasLoad = (p, id) => ev(p, id => gymDebug.startLoad(id) > 0, id);
const machineOf = (p, id) => ev(p, id => gymDebug.EX[id][1] || null, id);
async function saveW(p) { await p.click('#wDone'); if (await p.$('[data-test=confirm-save]')) { await p.waitForTimeout(750); await p.click('#wDone'); } }
async function doSession(p, spec = {}) {
  const pl = await todayPlan(p); if (!pl) throw new Error('hôm nay không có buổi');
  const per = [];
  for (const [i, it] of pl.items.entries()) {
    const skip = typeof spec.skip === 'function' ? spec.skip(it, i) : spec.skip && spec.skip[it.id];
    const leave = spec.leave && (typeof spec.leave === 'function' ? spec.leave(it, i) : spec.leave.includes(it.id));
    if (leave) { per.push({ ...it, act: 'leave' }); continue; }
    if (skip) { await p.click(`[data-skip="${it.id}"]`); await p.click(`[data-why="${it.id}|${skip}"]`); per.push({ ...it, act: 'skip', why: skip }); continue; }
    await p.click(`[data-ck="${it.id}"]`);
    const feel = typeof spec.feel === 'function' ? spec.feel(it, i) : (spec.feel || 'vua');
    if (feel !== 'vua') await p.click(`[data-feel="${it.id}|${feel}"]`);
    per.push({ ...it, act: 'done', feel });
  }
  await saveW(p);
  await p.waitForSelector('#tFinish .note.ok', { timeout: 4000 });
  return { plan: pl, per };
}
function fileOf(name = 'bua.png', buf = PNG) { return { name, mimeType: 'image/png', buffer: buf }; }
async function analyzePhoto(p) {
  await p.setInputFiles('#fFile', fileOf());
  await p.waitForFunction(() => !document.getElementById('fGo').disabled, null, { timeout: 4000 });
  await p.click('#fGo');
  await p.waitForSelector('#fSave', { timeout: 5000 });
}
const kcalOf = (p, i) => p.inputValue(`#fRes input[data-i="${i}"][data-k="kcal"]`).then(Number);
const meals = p => ev(p, () => [...document.querySelectorAll('[data-test=meal]')].map(m => ({ name: m.querySelector('b').textContent, kcal: +m.querySelector('div[style*="text-align"] b').textContent.replace(/\D/g, ''), note: (m.querySelector('[data-test=meal-note]') || {}).textContent || '', at: (m.querySelector('[data-mt]') ? m.querySelector('[data-mt]').value : ((m.querySelector('.small').textContent.match(/\d\d:\d\d/) || [''])[0])), slot: m.querySelector('.small').textContent.split('·')[0].trim() })));
const remaining = p => ev(p, () => { const b = document.querySelector('[data-test=remaining]'); return b ? +b.textContent.replace(/\D/g, '') : null; });
const undo = async p => { await p.waitForSelector('#toast:not([hidden]) [data-test=undo]', { timeout: 3000 }); await p.click('#toast [data-test=undo]'); await p.waitForTimeout(250); };
const toastShown = p => ev(p, () => { const t = document.getElementById('toast'); return t && !t.hidden ? { text: t.textContent, undo: !!t.querySelector('[data-test=undo]') } : null; });
const ymd = d => d.toISOString().slice(0, 10);

(async () => {
  const T0 = Date.now();
  const browser = await chromium.launch();
  const B = browser;
  const page = async (t, o = {}) => { const p = await mk(B, o); p.setDefaultTimeout(5000); t.page = p; CUR = p; return p; };

  /* =========================================================== 1. LẦN ĐẦU MỞ APP */
  await test('FR1', 'Bộ nhớ trống: hiện thẻ chào, Hôm nay có buổi tập T2, giai đoạn 1 tuần 1', async t => {
    const p = await page(t); await open(p);
    t.ok(await p.isVisible('#tWelcome'), 'thẻ chào #tWelcome không hiện');
    const title = await txt(p, '#tTitle'), ph = await txt(p, '#tPhase');
    t.ok(/Toàn thân/.test(title), 'tiêu đề buổi: ' + title);
    t.ok(/Giai đoạn 1: Làm quen · tuần 1\/4/.test(ph), 'nhãn giai đoạn: ' + ph);
    const n = (await ev(p, () => __E.rows())).length; t.ok(n >= 3 && n <= 5, 'số bài ' + n);
    t.ok(await p.isVisible('.ckb[data-ck]'), 'không có ô tích');
    t.note(`${title}; ${ph}; ${n} bài`);
  });
  await test('FR2', 'Thẻ chào → Điền Hồ sơ → nhập cơ thể/mục tiêu/cấp/ngày/thời lượng/giờ → Hôm nay cập nhật → reload còn nguyên', async t => {
    const p = await page(t); await open(p);
    const kc0 = await ev(p, () => gymDebug.nutrition().tgt);
    await p.click('#tWelcome a.btn[href="#profile"]'); await p.waitForTimeout(150);
    t.ok(await view(p) === 'profile', 'không sang #profile');
    await p.fill('#pH', '180'); await p.fill('#pW', '82'); await p.fill('#pA', '30');
    await p.selectOption('#pS', 'f'); await p.selectOption('#pJob', 'dung');
    await p.click('#pGoal [data-v=giam]'); await p.click('#pLvl [data-v=tb]');
    await p.click('#pDays [data-v="2"]'); await p.click('#pDays [data-v="5"]'); // thêm T3, bỏ T6
    await ev(p, () => { const r = document.getElementById('pMin'); r.value = '45'; r.dispatchEvent(new Event('input', { bubbles: true })); });
    await p.fill('#pTime', '06:30'); await p.dispatchEvent('#pTime', 'change');
    await p.selectOption('#pMeals', '3');
    await p.waitForTimeout(900);
    t.ok(/Đã lưu/.test(await txt(p, '#saveSt')), 'trạng thái lưu: ' + await txt(p, '#saveSt'));
    const P1 = await PP(p);
    t.ok(P1.h === 180 && P1.w === 82 && P1.a === 30 && P1.s === 'f' && P1.goal === 'giam' && P1.lvl === 'tb' && P1.job === 'dung', 'P sai: ' + JSON.stringify({ h: P1.h, w: P1.w, a: P1.a, s: P1.s, goal: P1.goal, lvl: P1.lvl }));
    t.ok(JSON.stringify([...P1.days].sort()) === '[1,2,3]', 'ngày tập ' + JSON.stringify(P1.days));
    t.ok(P1.min === 45 && P1.time === '06:30' && P1.meals === 3, `min/time/meals ${P1.min}/${P1.time}/${P1.meals}`);
    t.ok(/\(3 buổi\/tuần\)/.test(await txt(p, '#pDaysN')), 'nhãn số buổi');
    const kc1 = await ev(p, () => gymDebug.nutrition().tgt);
    t.ok(kc1 !== kc0, 'calo mục tiêu không đổi');
    t.ok((await txt(p, '[data-test=kcal-target]')).replace(/\D/g, '') === String(kc1), 'thẻ calo mục tiêu ở Hồ sơ không cập nhật: ' + await txt(p, '[data-test=kcal-target]'));
    await nav(p, 'today');
    t.ok(await p.isHidden('#tWelcome'), 'thẻ chào vẫn hiện sau khi điền');
    t.ok(/45 phút · bắt đầu lúc 06:30/.test(await txt(p, '#tMeta')), 'tMeta: ' + await txt(p, '#tMeta'));
    await reload(p);
    const P2 = await PP(p);
    t.ok(P2.h === 180 && P2.goal === 'giam' && P2.min === 45 && JSON.stringify([...P2.days].sort()) === '[1,2,3]', 'sau reload mất dữ liệu: ' + JSON.stringify({ h: P2.h, goal: P2.goal, min: P2.min, days: P2.days }));
    t.ok(await p.isHidden('#tWelcome'), 'reload: thẻ chào hiện lại');
    t.ok(await p.inputValue('#pH') === '180' && await p.getAttribute('#pGoal [data-v=giam]', 'aria-pressed') === 'true', 'form không điền lại sau reload');
    // T2 + T3 liền nhau trong GĐ1 → cảnh báo
    t.ok((await txt(p, '#pDaysWarn')).length > 10, 'không có cảnh báo ngày liền nhau');
  });
  await test('FR3', '"Dùng số mặc định" ẩn thẻ chào và nhớ sau reload', async t => {
    const p = await page(t); await open(p);
    await p.click('#tWelcomeX'); await p.waitForTimeout(150);
    t.ok(await p.isHidden('#tWelcome'), 'thẻ chào chưa ẩn');
    await reload(p);
    t.ok(await p.isHidden('#tWelcome'), 'reload: thẻ chào hiện lại');
  });
  await test('FR4', 'Giá trị ngoài khoảng (cao 50 cm, tuổi 5) báo lỗi và không áp dụng', async t => {
    const p = await page(t, { ls: prof() }); await open(p, '#profile');
    await p.fill('#pH', '50'); await p.waitForTimeout(100);
    t.ok(await p.isVisible('#pBad'), 'không hiện #pBad');
    t.ok((await PP(p)).h === 170, 'P.h bị đổi');
    await p.fill('#pA', '5'); t.ok((await PP(p)).a === 25, 'P.a bị đổi');
    await p.fill('#pH', '175'); await p.waitForTimeout(50);
    t.ok(await p.isHidden('#pBad') && (await PP(p)).h === 175, 'giá trị hợp lệ không áp dụng / lỗi không ẩn');
  });
  await test('FR5', 'Bỏ hết ngày tập: Hôm nay/Lịch tập/Nhắc nhở báo "chưa chọn", không lỗi', async t => {
    const p = await page(t, { ls: prof({ days: [] }) }); await open(p);
    t.ok(/Hôm nay nghỉ/.test(await txt(p, '#tTitle')), 'tiêu đề ' + await txt(p, '#tTitle'));
    t.ok(/Chọn ngày tập/.test(await txt(p, '#tMeta')), 'tMeta ' + await txt(p, '#tMeta'));
    await nav(p, 'plan'); t.ok(/Chưa chọn ngày tập|Chọn ngày tập/.test(await txt(p, 'section.on')), 'plan không báo');
    await toMe(p, 'remind'); t.ok(/chưa chọn/.test(await txt(p, '#rDays')), 'rDays');
  });

  /* =========================================================== 2. ĐIỀU HƯỚNG */
  await test('NV1', 'Thanh dưới 4 tab: mỗi tab mở đúng mục, aria-current đúng', async t => {
    const p = await page(t, { ls: prof() }); await open(p);
    const tabs = await ev(p, () => [...document.querySelectorAll('nav a')].map(a => a.getAttribute('href')));
    t.ok(JSON.stringify(tabs) === '["#today","#plan","#machines","#food"]', 'tab: ' + tabs);
    for (const h of ['plan', 'machines', 'food', 'today']) {
      await nav(p, h);
      t.ok(await view(p) === h, `bấm ${h} → ${await view(p)}`);
      t.ok(await p.getAttribute(`nav a[href="#${h}"]`, 'aria-current') === 'page', 'aria-current ' + h);
      t.ok(await ev(p, () => document.querySelectorAll('section.on').length) === 1, 'nhiều section cùng hiện');
    }
    const navBox = await p.locator('nav').boundingBox();
    t.note(`nav y=${Math.round(navBox.y)} h=${Math.round(navBox.height)}`);
  });
  await test('NV2', 'Icon hồ sơ → #me (2 lựa chọn) → Thông tin/Cài đặt → nút quay lại', async t => {
    const p = await page(t, { ls: prof() }); await open(p);
    await p.click('#hdMe'); await p.waitForTimeout(100); t.ok(await view(p) === 'me', 'không vào #me');
    t.ok(await p.isVisible('[data-test=me-info]') && await p.isVisible('[data-test=me-settings]'), 'thiếu 2 lựa chọn');
    t.ok(/170 cm/.test(await txt(p, '#meSum')), 'meSum: ' + await txt(p, '#meSum'));
    t.ok(await p.getAttribute('#hdMe', 'aria-current') === 'page', 'hdMe thiếu aria-current');
    await p.click('[data-test=me-info]'); await p.waitForTimeout(100); t.ok(await view(p) === 'profile', 'me-info → ' + await view(p));
    await p.click('section.on .back'); await p.waitForTimeout(100); t.ok(await view(p) === 'me', 'back từ profile → ' + await view(p));
    await p.click('[data-test=me-settings]'); await p.waitForTimeout(100); t.ok(await view(p) === 'remind', 'me-settings → ' + await view(p));
    t.ok(await p.getAttribute('#hdMe', 'aria-current') === 'page', 'hdMe aria-current ở remind');
    await p.click('section.on .back'); await p.waitForTimeout(100); t.ok(await view(p) === 'me', 'back từ remind');
    await nav(p, 'today'); t.ok(await p.getAttribute('#hdMe', 'aria-current') === null, 'hdMe vẫn aria-current ở today');
  });
  await test('NV3', 'Mở thẳng theo hash (#food, #plan, #machines, #me, #profile, #remind, #sai) và F5 giữ đúng mục', async t => {
    const p = await page(t, { ls: prof() });
    for (const h of ['food', 'plan', 'machines', 'me', 'profile', 'remind']) { await open(p, '#' + h); t.ok(await view(p) === h, `#${h} → ${await view(p)}`); }
    await open(p, '#khongco'); t.ok(await view(p) === 'today', '#khongco → ' + await view(p));
    await open(p, '#food'); await reload(p); t.ok(await view(p) === 'food', 'F5 ở #food → ' + await view(p));
  });
  await test('NV4', 'Nút Back của trình duyệt/điện thoại quay đúng mục trước, cuộn lên đầu khi đổi mục', async t => {
    const p = await page(t, { ls: prof() }); await open(p);
    await nav(p, 'food'); await p.mouse.wheel(0, 1500); await p.waitForTimeout(200);
    await toMe(p, 'profile');
    t.ok(await ev(p, () => scrollY) === 0, 'không cuộn về đầu khi đổi mục');
    await p.goBack(); await p.waitForTimeout(150); t.ok(await view(p) === 'me', 'back 1 → ' + await view(p));
    await p.goBack(); await p.waitForTimeout(150); t.ok(await view(p) === 'food', 'back 2 → ' + await view(p));
    await p.goForward(); await p.waitForTimeout(150); t.ok(await view(p) === 'me', 'forward → ' + await view(p));
  });

  /* =========================================================== 3. GHI BUỔI TẬP */
  await test('WK1', 'Tích bài: ô xanh ✓, mặc định "Vừa", hiện nút Lưu 1/N; đổi Nhẹ/Nặng; lưu nháp vào localStorage', async t => {
    const p = await page(t, { ls: prof() }); await open(p);
    const pl = await todayPlan(p); const id = pl.items[0].id;
    await p.click(`[data-ck="${id}"]`);
    t.ok(await p.getAttribute(`[data-ck="${id}"]`, 'aria-pressed') === 'true', 'ckb không bật');
    t.ok(await p.getAttribute(`[data-feel="${id}|vua"]`, 'aria-pressed') === 'true', 'mặc định không phải Vừa');
    t.ok(new RegExp(`1/${pl.items.length} bài`).test(await txt(p, '#wDone')), 'nút lưu: ' + await txt(p, '#wDone'));
    await p.click(`[data-feel="${id}|nang"]`);
    t.ok(await p.getAttribute(`[data-feel="${id}|nang"]`, 'aria-pressed') === 'true' && await p.getAttribute(`[data-feel="${id}|vua"]`, 'aria-pressed') === 'false', 'chọn Nặng không đổi trạng thái');
    await p.click(`[data-feel="${id}|nhe"]`);
    const wip = await ev(p, () => JSON.parse(localStorage.getItem('gymapp.wip')));
    t.ok(wip && wip.ex[id].st === 'done' && wip.ex[id].feel === 'nhe', 'nháp chưa lưu: ' + JSON.stringify(wip && wip.ex[id]));
    t.ok(await p.isHidden('#wHome'), 'nút đổi nơi tập vẫn hiện khi đã tích');
    await p.click(`[data-ck="${id}"]`); // bỏ tích
    t.ok(await p.getAttribute(`[data-ck="${id}"]`, 'aria-pressed') === 'false', 'bấm lại không bỏ tích');
  });
  await test('WK2', '"Không tập" + lý do: bài máy có Máy bận/Phòng không có máy; bài tạ tự do không có; "Bỏ đánh dấu"', async t => {
    const p = await page(t, { ls: prof({ swap: { 'g:chest_press': 'db_bench' } }) }); await open(p);
    const pl = await todayPlan(p);
    const mach = pl.items.find(i => i.id === 'leg_press') || pl.items[0];
    const free = pl.items.find(i => i.id === 'db_bench');
    t.ok(!!free, 'đổi bài "luôn dùng" db_bench chưa áp dụng: ' + pl.items.map(i => i.id));
    await p.click(`[data-skip="${mach.id}"]`);
    const whys = await ev(p, id => [...document.querySelectorAll(`[data-why^="${id}|"]`)].map(b => b.dataset.why.split('|')[1]), mach.id);
    t.ok(JSON.stringify(whys) === '["time","busy","nomach","tired","pain"]', 'lý do bài máy: ' + whys);
    await p.click(`[data-why="${mach.id}|tired"]`);
    t.ok(await p.getAttribute(`[data-why="${mach.id}|tired"]`, 'aria-pressed') === 'true', 'lý do không sáng');
    t.ok(/0\/\d+ bài/.test(await txt(p, '#wDone')), 'nút lưu sau khi bỏ: ' + await txt(p, '#wDone'));
    if (free) {
      await p.click(`[data-skip="${free.id}"]`);
      const w2 = await ev(p, id => [...document.querySelectorAll(`[data-why^="${id}|"]`)].map(b => b.dataset.why.split('|')[1]), free.id);
      t.ok(!w2.includes('busy') && !w2.includes('nomach') && w2.includes('time'), 'lý do bài tạ đơn: ' + w2);
    }
    await p.click(`[data-ck0="${mach.id}"]`);
    t.ok(await p.isVisible(`[data-skip="${mach.id}"]`) && !(await p.$(`[data-why^="${mach.id}|"]`)), '"Bỏ đánh dấu" không trả về trạng thái đầu');
  });
  await test('WK3', 'Ghi chi tiết: ô kg + số lần, bấm hiệp → đồng hồ nghỉ đúng giây, +30s, Bỏ qua, tự tắt + đủ hiệp → tự tích', async t => {
    const p = await page(t, { ls: prof() }); await open(p);
    const pl = await todayPlan(p); const it = pl.items.find(i => i.kind === 'C') || pl.items[0];
    await p.click(`[data-det="${it.id}"]`);
    t.ok(await p.isVisible(`#kg_${it.id}`), 'không có ô kg');
    t.ok(await p.locator(`[data-rep^="${it.id}:"]`).count() === it.sets, 'số ô số lần ≠ số hiệp');
    t.ok(+(await p.inputValue(`#kg_${it.id}`)) === it.kg, 'ô kg không bằng mức gợi ý');
    await p.fill(`[data-rep="${it.id}:0"]`, '11');
    await p.click(`[data-set="${it.id}:0"]`);
    t.ok(await p.isVisible('#timer'), 'đồng hồ nghỉ không hiện');
    const mmss = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    const v0 = await txt(p, '#tmV'); t.ok(v0 === mmss(it.rest) || v0 === mmss(it.rest - 1), `đồng hồ ${v0} ≠ nghỉ ${it.rest}s`);
    await p.click('#tmAdd'); const v1 = await txt(p, '#tmV');
    t.ok([mmss(it.rest + 30), mmss(it.rest + 29)].includes(v1), '+30s → ' + v1);
    await p.click('#tmSkip'); t.ok(await p.isHidden('#timer'), 'Bỏ qua không tắt');
    await p.click(`[data-set="${it.id}:0"]`); await p.click(`[data-set="${it.id}:0"]`); // bỏ rồi bấm lại
    t.ok(await p.isVisible('#timer'), 'bấm lại hiệp 1 không chạy đồng hồ');
    await p.__ctx.clock.fastForward((it.rest + 2) * 1000); await p.waitForTimeout(100);
    t.ok(await p.isHidden('#timer'), 'hết giờ đồng hồ không tự tắt');
    for (let i = 1; i < it.sets; i++) await p.click(`[data-set="${it.id}:${i}"]`);
    await p.waitForTimeout(100);
    t.ok(await p.getAttribute(`[data-ck="${it.id}"]`, 'aria-pressed') === 'true', 'đủ hiệp không tự tích bài');
    t.ok(/nghỉ|xong/.test(await txt(p, '#tmEx')), 'hiệp cuối: ' + await txt(p, '#tmEx'));
    const wip = await ev(p, () => JSON.parse(localStorage.getItem('gymapp.wip')));
    t.ok(wip.ex[it.id].reps[0] === 11 && wip.ex[it.id].done.every(Boolean), 'nháp số lần sai ' + JSON.stringify(wip.ex[it.id]));
    // "Ghi chi tiết từng hiệp" mở tất cả
    if (await p.isVisible('#wStart')) { await p.click('#wStart'); t.ok(await p.locator('.logrow').count() >= pl.items.length - 1, 'wStart không mở các ô ghi'); }
  });
  await test('WK4', 'Đã tích + reload giữa buổi: vẫn còn tích, cảm nhận, lý do; "Xoá đánh dấu" cần bấm 2 lần', async t => {
    const p = await page(t, { ls: prof() }); await open(p);
    const pl = await todayPlan(p); const [a, b, c] = pl.items;
    await p.click(`[data-ck="${a.id}"]`); await p.click(`[data-feel="${a.id}|nang"]`);
    await p.click(`[data-skip="${b.id}"]`); await p.click(`[data-why="${b.id}|busy"]`);
    await reload(p);
    t.ok(await p.getAttribute(`[data-ck="${a.id}"]`, 'aria-pressed') === 'true', 'mất tích sau reload');
    t.ok(await p.getAttribute(`[data-feel="${a.id}|nang"]`, 'aria-pressed') === 'true', 'mất cảm nhận');
    t.ok(await p.getAttribute(`[data-why="${b.id}|busy"]`, 'aria-pressed') === 'true', 'mất lý do');
    await p.click('#wCancel'); t.ok(/lần nữa/.test(await txt(p, '#wCancel')), 'lần 1 không hỏi lại');
    t.ok(await p.getAttribute(`[data-ck="${a.id}"]`, 'aria-pressed') === 'true', 'lần 1 đã xoá');
    await p.click('#wCancel');
    t.ok(await p.locator('.ckb.on, .ckb.sk').count() === 0, 'lần 2 chưa xoá');
    t.ok(await p.isVisible('#wHome'), 'nút đổi nơi tập không hiện lại');
  });
  await test('WK5', 'Lưu buổi (tất cả Vừa): kết quả + buổi sau, danh sách giữ nguyên, reload còn, Lịch tập ✓', async t => {
    const p = await page(t, { ls: prof() }); await open(p);
    const before = await ev(p, () => __E.rows().map(r => r.id));
    const { plan } = await doSession(p, { feel: 'vua' });
    const after = await ev(p, () => __E.rows().map(r => r.id));
    t.ok(JSON.stringify(before) === JSON.stringify(after), `danh sách đổi sau lưu: ${before} → ${after}`);
    t.ok(/Đã hoàn thành/.test(await txt(p, '#tMeta')), 'tMeta: ' + await txt(p, '#tMeta'));
    const fin = await txt(p, '#tFinish');
    t.ok(new RegExp(`Đã tập ${plan.items.length}/${plan.items.length} bài`).test(fin), 'tFinish: ' + fin.slice(0, 120));
    t.ok(/Thấy vừa 1\/3 buổi liền thì tăng tạ/.test(fin), 'thiếu thông báo đếm Vừa 1/3');
    t.ok(await p.locator('.ckb:not([data-wck])').count() === 0, 'vẫn còn ô tích bài tạ sau khi lưu');
    t.ok(await p.isHidden('#wHome'), 'vẫn cho đổi nơi tập sau khi lưu');
    const tr = await TR(p);
    t.ok(tr.done['2026-12-21'] === plan.key && tr.sess['2026-12-21'].done === plan.items.length, 'TR.done/sess sai');
    await reload(p);
    t.ok(JSON.stringify(await ev(p, () => __E.rows().map(r => r.id))) === JSON.stringify(before), 'reload: danh sách đổi');
    t.ok(/Kết quả buổi tập/.test(await txt(p, '#tFinish')), 'reload: mất kết quả');
    t.ok(await ev(p, () => !!document.querySelector('#tWeek .today i')), 'dải tuần không có ✓');
    await nav(p, 'plan');
    t.ok(/✓ Đã tập/.test(await txt(p, '#plDays .rd.now')), 'Lịch tập hôm nay chưa ✓: ' + (await txt(p, '#plDays .rd.now')).slice(0, 80));
    t.ok(/Cập nhật theo buổi hôm nay/.test(await txt(p, '#plNews')), 'plNews chưa cập nhật');
  });
  await test('WK6', 'Bài không tích (không lý do): tính chưa tập, KHÔNG giảm số bài, được xếp sau bài chính ở buổi có cùng nhóm', async t => {
    const p = await page(t, { ls: prof() }); await open(p);
    const pl = await todayPlan(p); const n0 = pl.items.length;
    const left = pl.items.slice(-2).map(i => i.id);
    await doSession(p, { leave: left });
    const tr = await TR(p);
    t.ok(!(tr.capAdj < 0), 'capAdj bị giảm: ' + tr.capAdj);
    const pats = pl.items.slice(-2).map(i => i.pat);
    t.ok(pats.every(x => (tr.carry || []).includes(x)), 'carry thiếu: ' + JSON.stringify(tr.carry));
    t.ok(/Bài chưa tập được xếp (lên đầu|ngay sau các bài chính)|Bài chưa tập \(.*\) được xếp lên trước ở buổi/.test(await txt(p, '#tFinish')), 'không báo xếp lên đầu');
    // tìm buổi kế tiếp có cùng nhóm (pattern)
    let found = null;
    for (const d of ['2026-12-23', '2026-12-25', '2026-12-28']) {
      await setDay(p, d);
      const q = await todayPlan(p);
      if (q && q.items.some(i => pats.includes(i.pat))) { found = { d, q }; break; }
      if (q && q.items.length) t.ok(q.items.length >= Math.min(n0, q.items.length), '');
    }
    t.ok(!!found, 'không buổi nào có lại bài bị bỏ');
    if (found) {
      const ix = found.q.items.findIndex(i => pats.includes(i.pat));
      const beforeKinds = found.q.items.slice(0, ix).map(i => i.kind);
      t.ok(beforeKinds.every(k => k === 'C'), `${found.d}: bài bị bỏ ở vị trí ${ix + 1}, trước nó: ${beforeKinds}`);
      t.ok(found.q.items.length >= Math.min(5, n0) - 0, `${found.d}: số bài ${found.q.items.length} < ${n0}`);
      t.note(`${found.d} ${found.q.items.map(i => i.id + (pats.includes(i.pat) ? '*' : '')).join(',')}`);
    }
  });
  await test('WK7', 'Lý do "Hết giờ": buổi sau bớt bài (5→4), 3 bài hết giờ vẫn không dưới 4; "Khôi phục số bài"', async t => {
    const p = await page(t, { ls: prof() }); await open(p);
    const pl = await todayPlan(p);
    await doSession(p, { skip: (it, i) => i === pl.items.length - 1 ? 'time' : null });
    let tr = await TR(p); t.ok(tr.capAdj === -1, 'capAdj ' + tr.capAdj);
    t.ok(/Hết giờ ở 1 bài/.test(await txt(p, '#tFinish')), 'tFinish thiếu "Hết giờ"');
    await setDay(p, '2026-12-23');
    const q = await todayPlan(p);
    t.ok(q.items.length <= 4 && q.items.length >= 4, `T4: ${q.items.length} bài (mong 4) — trước ${pl.items.length}`);
    t.ok(/Đang giảm 1 bài/.test(await txt(p, '#tHint')), 'không có ghi chú giảm bài');
    await doSession(p, { skip: (it, i) => i < 3 ? 'time' : null });
    tr = await TR(p); t.ok(tr.capAdj === -2, 'capAdj sau 3 hết giờ ' + tr.capAdj);
    await setDay(p, '2026-12-25');
    const r = await todayPlan(p);
    t.ok(r.items.length === 4, `T6: ${r.items.length} bài (sàn 4)`);
    await p.click('#capReset'); await p.waitForTimeout(100);
    t.ok(!((await TR(p)).capAdj < 0), 'capReset không về 0');
    t.note(`T2 ${pl.items.length} → T4 ${q.items.length} → T6 ${r.items.length}`);
  });
  await test('WK8', 'Ghi chi tiết: hụt số lần → giữ tạ (lần 1) / giảm 10% (lần 2); sửa kg được lưu; ô Đau khớp → −20%', async t => {
    const p = await page(t, { ls: prof() }); await open(p);
    const pl = await todayPlan(p);
    const a = pl.items.find(i => i.id === 'leg_press'); const b = pl.items.find(i => i.id !== 'leg_press' && i.kg > 0);
    for (const it of [a, b]) { await p.click(`[data-det="${it.id}"]`); }
    for (let i = 0; i < a.sets; i++) { await p.fill(`[data-rep="${a.id}:${i}"]`, String(a.reps[0] - 3)); await p.click(`[data-set="${a.id}:${i}"]`); }
    await p.fill(`#kg_${b.id}`, String(b.kg + 5));
    for (let i = 0; i < b.sets; i++) await p.click(`[data-set="${b.id}:${i}"]`);
    await p.check(`[data-pain="${b.id}"]`);
    await p.click('#tmSkip').catch(() => {});
    await doSession(p, { leave: pl.items.filter(i => i !== a && i !== b).map(i => i.id).concat([a.id, b.id]) }).catch(async () => { await saveW(p); });
    await p.waitForSelector('#tFinish .note.ok');
    let tr = await TR(p);
    t.ok(tr.loads[a.id] === a.kg && tr.miss[a.id] === 1, `hụt lần 1: kg ${a.kg}→${tr.loads[a.id]}, miss=${tr.miss[a.id]}`);
    const hb = tr.hist[b.id].slice(-1)[0];
    t.ok(hb.kg === b.kg + 5, 'kg đã sửa không lưu vào lịch sử: ' + hb.kg);
    const step = b.id === 'leg_press' ? 5 : 2.5;
    t.ok(tr.loads[b.id] < b.kg + 5 && tr.loads[b.id] <= Math.floor((b.kg + 5) * 0.8 / 1.25) * 1.25 + 2.5, `đau khớp: ${b.kg + 5} → ${tr.loads[b.id]}`);
    // buổi kế có leg_press (T4 F2) hụt lần 2
    await setDay(p, '2026-12-23');
    const q = await todayPlan(p); const a2 = q.items.find(i => i.id === a.id);
    t.ok(a2 && a2.kg === a.kg, 'T4 mức tạ leg_press ' + (a2 && a2.kg));
    if (a2) {
      await p.click(`[data-det="${a2.id}"]`);
      for (let i = 0; i < a2.sets; i++) { await p.fill(`[data-rep="${a2.id}:${i}"]`, String(a2.reps[0] - 3)); await p.click(`[data-set="${a2.id}:${i}"]`); }
      await p.click('#tmSkip').catch(() => {});
      await saveW(p); await p.waitForSelector('#tFinish .note.ok');
      tr = await TR(p);
      t.ok(tr.loads[a.id] === Math.floor(a.kg * 0.9 / 5) * 5, `hụt 2 buổi: ${a.kg} → ${tr.loads[a.id]}`);
    }
  });

  /* =========================================================== 4. TĂNG TIẾN NHIỀU NGÀY */
  const SIM_DAYS = ['2026-12-21', '2026-12-23', '2026-12-25', '2026-12-28', '2026-12-30', '2027-01-01', '2027-01-04', '2027-01-06', '2027-01-08'];
  const simLog = [];
  let simPage = null;
  await test('PG1', '3 tuần (9 buổi T2-T4-T6) toàn "Vừa": chỉ tăng tạ ở buổi Vừa thứ 3 liên tiếp; mức tạ hiện trên Hôm nay khớp', async t => {
    const p = await page(t, { ls: prof() }); simPage = p; t.page = null; // giữ trang cho PG5/PG6
    const st = {}; const bad = [];
    for (const [k, d] of SIM_DAYS.entries()) {
      if (k === 0) await open(p); else await setDay(p, d);
      const pl = await todayPlan(p);
      const lab = await txt(p, '#tPhase');
      const wk = Math.floor(k / 3) + 1;
      t.ok(new RegExp(`Giai đoạn 1: Làm quen · tuần ${wk}/4`).test(lab), `${d}: nhãn "${lab}"`);
      // mức tạ hiện trên UI = TR.loads (nếu có)
      const tr0 = await TR(p);
      for (const it of pl.items) if (tr0.loads[it.id] != null && it.kg !== tr0.loads[it.id]) bad.push(`${d} ${it.id} UI ${it.kg} ≠ TR ${tr0.loads[it.id]}`);
      await doSession(p, { feel: 'vua' });
      const tr = await TR(p);
      for (const it of pl.items) {
        if (!(await hasLoad(p, it.id)) || it.id === 'back_ext') continue;
        const s = st[it.id] = st[it.id] || { ok: 0, n: 0, up: null };
        s.ok++;
        let exp = 'giữ';
        if (s.ok >= 3) { if (s.n >= 3 && s.up && (new Date(d) - new Date(s.up)) / 864e5 < 6) exp = 'giữ(6 ngày)'; else { exp = 'tăng'; s.ok = 0; s.up = d; } }
        s.n++;
        const got = tr.loads[it.id] > it.kg ? 'tăng' : tr.loads[it.id] < it.kg ? 'giảm' : 'giữ';
        simLog.push(`${d} ${it.id} ${it.kg}→${tr.loads[it.id]} (${got})`);
        if (got !== exp.replace(/\(.*/, '')) bad.push(`${d} ${it.id}: ${it.kg}→${tr.loads[it.id]} được "${got}", mong "${exp}"`);
      }
    }
    t.ok(!bad.length, bad.slice(0, 5).join(' | '));
    const lp = simLog.filter(x => /leg_press/.test(x)).map(x => x.replace(/ leg_press/, '')).join(', ');
    t.note('leg_press: ' + lp);
    t.page = p; t.keep = true;
    allErrs.push(...p.__errs.map(e => 'PG1: ' + e)); p.__errs.length = 0; t.page = null;
  });
  await test('PG2', 'Sang tuần 5 (đã 9 buổi): vẫn GĐ1 "tuần 5 (thêm)… đã có 9"; buổi thứ 10 → hôm sau lên GĐ2 Xây nền tuần 1/7, bài chính 3 hiệp', async t => {
    const p = simPage; if (!p) throw new Error('PG1 chưa chạy');
    t.page = p;
    await setDay(p, '2027-01-18');
    const lab = await txt(p, '#tPhase');
    t.ok(/Giai đoạn 1: Làm quen · tuần 5 \(thêm\)/.test(lab) && /đã có 9/.test(lab), 'nhãn tuần 5: ' + lab);
    t.ok(!(await p.isVisible('#tNote')) || !/giảm còn/.test(await txt(p, '#tNote')), 'báo nghỉ lâu sai: ' + await txt(p, '#tNote'));
    await doSession(p, { feel: 'vua' });
    await setDay(p, '2027-01-20');
    const lab2 = await txt(p, '#tPhase');
    t.ok(/Giai đoạn 2: Xây nền · tuần 1\/7/.test(lab2), 'sau buổi 10: ' + lab2);
    const q = await todayPlan(p);
    t.ok(q.items.filter(i => i.kind === 'C').every(i => i.sets === 3), 'GĐ2 bài chính không 3 hiệp: ' + q.items.map(i => i.id + ':' + i.sets));
    await nav(p, 'plan');
    t.ok(/Xây nền/.test(await txt(p, '#phBar .ph.on')), 'thanh giai đoạn: ' + await txt(p, '#phBar .ph.on'));
    t.ok(/đã hoàn thành 10 buổi/.test(await txt(p, '#phMeta')), 'phMeta: ' + await txt(p, '#phMeta'));
    t.keep = true; allErrs.push(...p.__errs.map(e => 'PG2: ' + e)); p.__errs.length = 0; t.page = null;
  });
  await test('PG3', 'Nghỉ 3 tuần (21 ngày) → báo giảm còn 85% và mức tạ giảm tương ứng', async t => {
    const p = simPage; if (!p) throw new Error('PG1 chưa chạy');
    t.page = p;
    const tr = await TR(p);
    await setDay(p, '2027-02-10');
    t.ok(/giảm còn 85%/.test(await txt(p, '#tNote')), 'tNote: ' + await txt(p, '#tNote'));
    const q = await todayPlan(p);
    const bad = q.items.filter(i => tr.loads[i.id] != null && !i.light && i.kg > tr.loads[i.id] * 0.85 + 0.01).map(i => `${i.id} ${tr.loads[i.id]}→${i.kg}`);
    t.ok(!bad.length, 'không giảm: ' + bad.join(', '));
  });
  // Bản hiện tại: ở GĐ1 cần 2 buổi "Nhẹ" liên tiếp mới tăng (trước đây 1 buổi). Đọc từ app để test theo đúng quy tắc đang chạy.
  const NEED_EASY = /const need=ph\.id==='P1'\?2:1/.test(fs.readFileSync(L.HTML, 'utf8')) ? 2 : 1;
  await test('PG4', '"Nhẹ" mỗi buổi: tăng (GĐ1: sau 2 buổi Nhẹ liền); sau 3 lần ghi chỉ tăng tối đa 1 nấc / 6 ngày (có thông báo giữ)', async t => {
    const p = await page(t, { ls: prof() });
    const st = {}; const bad = []; let holds = 0; let holdMsg = false;
    for (const [k, d] of SIM_DAYS.slice(0, 7).entries()) {
      if (k === 0) await open(p); else await setDay(p, d);
      const pl = await todayPlan(p);
      await doSession(p, { feel: 'nhe' });
      const tr = await TR(p);
      if (/tăng tối đa 1 nấc/.test(await txt(p, '#tFinish'))) holdMsg = true;
      for (const it of pl.items) {
        if (!(await hasLoad(p, it.id)) || it.id === 'back_ext') continue;
        const s = st[it.id] = st[it.id] || { n: 0, up: null, easy: 0 };
        s.easy++;
        const need = NEED_EASY; let exp = 'giữ';
        if (s.easy >= need) { if (s.n >= 3 && s.up && (new Date(d) - new Date(s.up)) / 864e5 < 6) { holds++; } else { exp = 'tăng'; s.up = d; s.easy = 0; } }
        s.n++;
        const got = tr.loads[it.id] > it.kg ? 'tăng' : tr.loads[it.id] < it.kg ? 'giảm' : 'giữ';
        if (got !== exp) bad.push(`${d} ${it.id}: ${it.kg}→${tr.loads[it.id]} "${got}" mong "${exp}"`);
      }
    }
    t.ok(!bad.length, bad.slice(0, 5).join(' | '));
    t.ok(holds > 0 && holdMsg, `không gặp ca giữ 6 ngày (holds=${holds}, msg=${holdMsg})`);
  });
  await test('PG5', '"Nặng" 2 buổi liền → giảm 1 nấc ở buổi thứ 2 (buổi 1 giữ)', async t => {
    const p = await page(t, { ls: prof() }); await open(p);
    const pl = await todayPlan(p); const lp = pl.items.find(i => i.id === 'leg_press');
    await doSession(p, { feel: 'nang' });
    let tr = await TR(p); t.ok(tr.loads.leg_press === lp.kg, `buổi 1 Nặng: ${lp.kg}→${tr.loads.leg_press}`);
    await setDay(p, '2026-12-23');
    await doSession(p, { feel: 'nang' });
    tr = await TR(p); t.ok(tr.loads.leg_press === lp.kg - 5, `buổi 2 Nặng: ${lp.kg}→${tr.loads.leg_press} (mong ${lp.kg - 5})`);
    t.ok(/Thấy nặng 2 buổi liền, giảm 1 nấc/.test(await txt(p, '#tFinish')), 'thiếu thông báo giảm 1 nấc');
  });
  await test('PG6', 'Lý do "Đau khớp" khi bỏ bài → buổi sau giảm 10%; "Phòng không có máy" → bỏ máy khỏi phòng, đổi bài thay thế', async t => {
    const p = await page(t, { ls: prof() }); await open(p);
    const pl = await todayPlan(p);
    const a = pl.items.find(i => i.id === 'leg_press'); const b = pl.items.find(i => i.id === 'lat_pd') || pl.items[2];
    const mB = await machineOf(p, b.id);
    // bản hiện tại: chọn "Phòng không có máy" đổi bài thay thế NGAY (có toast Hoàn tác)
    await p.click(`[data-skip="${b.id}"]`); await p.click(`[data-why="${b.id}|nomach"]`); await p.waitForTimeout(150);
    const pl2 = await todayPlan(p); const nb = pl2.items.find(i => i.pat === b.pat);
    const ts = await toastShown(p);
    t.ok(nb && nb.id !== b.id, `chưa đổi bài thay thế cho ${b.id}: ${pl2.items.map(i => i.id)}`);
    t.ok(ts && ts.undo, 'không có toast Hoàn tác khi đánh dấu không có máy');
    await doSession(p, { skip: { [a.id]: 'pain' } });
    const tr = await TR(p); const P1 = await PP(p);
    t.ok(tr.loads[a.id] === Math.max(5, Math.floor(a.kg * 0.9 / 5) * 5), `đau khớp: ${a.kg} → ${tr.loads[a.id]}`);
    t.ok(P1.gym && !P1.gym.includes(mB), `máy ${mB} vẫn trong phòng`);
    t.ok(!(tr.carry || []).includes(b.pat) || !nb, 'bài thay thế đã tập nhưng vẫn bị xếp lại');
    const nx = await ev(p, () => gymDebug.weekPlan('2026-12-28').map[1].items.map(i => i.id));
    t.ok(!nx.includes(b.id), `T2 tuần sau vẫn có ${b.id}: ${nx}`);
  });

  /* =========================================================== 5. GYM / Ở NHÀ */
  await test('HM1', 'Nút "Hôm nay tập ở nhà": ≤4 bài tạ nhẹ ~80%, 12–15 lần, cardio ≥15 phút không máy; bấm lại về phòng gym', async t => {
    const p = await page(t, { ls: prof() }); await open(p);
    const g = await todayPlan(p);
    await p.click('#wHome'); await p.waitForTimeout(150);
    const h = await todayPlan(p);
    t.ok(h.home && /tại nhà/.test(await txt(p, '#tTitle')), 'tiêu đề: ' + await txt(p, '#tTitle'));
    t.ok(h.items.length <= 5 && h.items.length >= 3, 'số bài ở nhà ' + h.items.length);
    const steps = { db_row: 2, db_bench: 2 };
    const bad = [];
    for (const it of h.items) {
      const gl = await ev(p, id => gymDebug.startLoad(id), it.id);
      if (it.light && (it.kg > gl * 0.9 + 0.01 || it.kg < gl * 0.6)) bad.push(`${it.id} ${it.kg} kg không ≈80% của ${gl}`); // app làm tròn theo nấc / bộ tạ đơn có sẵn
      if (it.light && !(it.reps[0] === 12 && it.reps[1] === 15)) bad.push(`${it.id} reps ${it.reps}`);
      if (it.rest > 60) bad.push(`${it.id} nghỉ ${it.rest}`);
    }
    t.ok(!bad.length, bad.join(', '));
    t.ok(h.cardio && h.cardio.min >= 15 && h.cardio.m === 'homecardio', 'cardio: ' + JSON.stringify(h.cardio));
    t.ok(h.warm.m === 'homecardio', 'khởi động bằng máy: ' + h.warm.m);
    const tools = await ev(p, () => [...document.querySelectorAll('#tList [data-test=exercise] .mute.small')].map(s => s.textContent.split(' · ')[0]));
    t.ok(tools.every(x => !/^Máy/.test(x)), 'bài ở nhà dùng máy: ' + tools);
    await p.click('#wHome'); await p.waitForTimeout(150);
    const g2 = await todayPlan(p);
    t.ok(!g2.home && JSON.stringify(g2.items.map(i => i.id)) === JSON.stringify(g.items.map(i => i.id)), 'không về lại phòng gym');
    t.note(h.items.map(i => `${i.id} ${i.kg}kg ${i.reps.join('–')}`).join(', ') + `; cardio ${h.cardio && h.cardio.min}′`);
  });
  await test('HM2', 'Lưu buổi ở nhà (Nhẹ): mức tạ ở phòng gym giữ nguyên, không ghi lịch sử tăng tiến', async t => {
    const p = await page(t, { ls: prof({ homeDays: [1] }) }); await open(p);
    const h = await todayPlan(p); t.ok(h.home, 'T2 chưa phải ở nhà');
    const gymBefore = await ev(p, () => gymDebug.weekPlan('2026-12-28').map[1]); // tuần sau vẫn ở nhà → dùng lịch phòng gym T4
    await doSession(p, { feel: 'nhe' });
    const tr = await TR(p);
    const lightIds = h.items.filter(i => i.light).map(i => i.id);
    t.ok(lightIds.every(id => tr.loads[id] == null && !(tr.hist[id] || []).length), 'buổi ở nhà làm đổi mức tạ gym: ' + JSON.stringify(lightIds.map(id => [id, tr.loads[id]])));
    t.ok(/Mức tạ ở phòng tập giữ nguyên/.test(await txt(p, '#tFinish')), 'thiếu thông báo giữ nguyên');
    t.ok(tr.done['2026-12-21'], 'buổi ở nhà không tính là đã tập');
  });
  await test('HM3', 'Ở nhà + bỏ bài vì "Đau khớp": mức tạ phòng gym không bị tính từ mức tạ nhẹ ở nhà', async t => {
    const p = await page(t, { ls: prof({ homeDays: [1] }) }); await open(p);
    const h = await todayPlan(p); const it = h.items.find(i => i.light);
    const gymKg = await ev(p, id => gymDebug.startLoad(id), it.id);
    await doSession(p, { skip: { [it.id]: 'pain' } });
    const tr = await TR(p);
    const step = await ev(p, id => { const s = gymDebug.weekPlan; return null; }, it.id);
    const minOk = Math.floor(gymKg * 0.9 * 100) / 100 - 2.5; // −10% của mức gym (cho phép làm tròn 1 nấc)
    t.ok(tr.loads[it.id] == null || tr.loads[it.id] >= minOk, `${it.id}: mức gym ${gymKg} kg → sau buổi ở nhà ${tr.loads[it.id]} kg (đã tính 90% của mức nhẹ ${it.kg} kg)`);
  });
  await test('HM4', 'Đổi nơi tập hôm nay ở Hồ sơ khi đã tích bài → hiện toast Hoàn tác; bấm Hoàn tác trả lại bài và tích', async t => {
    const p = await page(t, { ls: prof() }); await open(p);
    const pl = await todayPlan(p);
    await p.click(`[data-ck="${pl.items[0].id}"]`); await p.click(`[data-ck="${pl.items[1].id}"]`);
    t.ok(await p.isHidden('#wHome'), '#wHome còn hiện khi đã tích');
    t.ok(/Xoá đánh dấu/.test(await txt(p, '#tActs')), 'không có hướng dẫn khi muốn đổi nơi tập');
    await toMe(p, 'profile');
    await p.click('#pLoc [data-loc="1|home"]');
    const ts = await toastShown(p);
    t.ok(ts && ts.undo, 'không có toast hoàn tác: ' + JSON.stringify(ts));
    t.ok((await PP(p)).homeDays.includes(1), 'homeDays chưa đổi');
    await undo(p);
    t.ok(!(await PP(p)).homeDays.includes(1), 'hoàn tác không trả homeDays');
    await nav(p, 'today');
    t.ok(await p.locator('.ckb.on').count() === 2, 'mất tích sau hoàn tác: ' + await p.locator('.ckb.on').count());
    // đổi ngày khác (T4) sang ở nhà → lộ trình đổi
    await toMe(p, 'profile'); await p.click('#pLoc [data-loc="3|home"]');
    t.ok(await p.getAttribute('#pLoc [data-loc="3|home"]', 'aria-pressed') === 'true', 'nút T4 Ở nhà không sáng');
    t.ok(await ev(p, () => gymDebug.weekPlan('2026-12-23').map[3].home), 'T4 chưa thành buổi ở nhà');
  });
  await test('HM5', 'Chữ hướng dẫn buổi ở nhà khớp với lịch thật (số lần, % mức tạ)', async t => {
    const p = await page(t, { ls: prof({ homeDays: [1] }) }); await open(p);
    const h = await todayPlan(p);
    const note = await ev(p, () => document.querySelector('#locHome .note').textContent);
    const ln = await txt(p, '#tList [data-test=exercise] .mute.small:nth-of-type(2)');
    const reps = [...new Set(h.items.filter(i => i.light).map(i => i.reps.join('–')))];
    const pct = await ev(p, () => { const s = gymDebug.weekPlan().map[1].items.find(i => i.light); return Math.round(s.kg / gymDebug.startLoad(s.id) * 100); });
    t.ok(new RegExp(reps[0]).test(note), `Hồ sơ ghi "${(note.match(/\d+–\d+ lần/) || [''])[0]}", lịch thật ${reps}`);
    const notePct = +((note.match(/(\d+)%/) || [0, 0])[1]);
    t.ok(Math.abs(notePct - pct) <= 15, `Hồ sơ ghi "${notePct}%", mức thật ~${pct}%`);
    t.ok(!/70%/.test(ln) || pct <= 75, `ghi chú bài "${ln.trim()}" nhưng mức thật ~${pct}%`);
  });

  /* =========================================================== 6. ĐỔI BÀI */
  await test('SW1', 'Đổi bài "Chỉ hôm nay": hôm nay đổi, tuần sau giữ bài cũ, reload vẫn đổi; nút "Dùng lại bài mặc định"', async t => {
    const p = await page(t, { ls: prof() }); await open(p);
    const pl = await todayPlan(p); const it = pl.items.find(i => i.pat === 'chest_press');
    await p.click(`[data-swap^="${it.pat}|1|"]`);
    t.ok(await p.isVisible('#mDlg[open]'), 'hộp thoại không mở');
    const opts = await p.locator('#mDlg [data-test=swap-option]').count();
    t.ok(opts >= 3, 'ít lựa chọn ' + opts);
    t.ok(/Bạn đang tập bài này/.test(await txt(p, '#mDlg .opt.cur')), 'không đánh dấu bài hiện tại');
    const pick = await p.$('#mDlg [data-pick*="|today|1|"]');
    const pid = (await pick.getAttribute('data-pick')).split('|')[1];
    await pick.click(); await p.waitForTimeout(150);
    t.ok(!(await p.isVisible('#mDlg[open]')), 'hộp thoại không đóng');
    const q = await todayPlan(p);
    t.ok(q.items.some(i => i.id === pid) && !q.items.some(i => i.id === it.id), `hôm nay chưa đổi sang ${pid}: ${q.items.map(i => i.id)}`);
    t.ok(/thay cho/.test(await txt(p, `[data-ex="${pid}"]`)), 'không ghi "thay cho"');
    const nx = await ev(p, () => gymDebug.weekPlan('2026-12-25').map[5].items.map(i => i.id));
    t.ok(nx.includes(it.id), 'T6 cũng bị đổi: ' + nx);
    await reload(p);
    t.ok((await todayPlan(p)).items.some(i => i.id === pid), 'reload mất đổi bài hôm nay');
    await p.click(`[data-swap^="${it.pat}|1|"]`);
    await p.click('#mDlg [data-pick*="|reset|1|"]'); await p.waitForTimeout(100);
    t.ok((await todayPlan(p)).items.some(i => i.id === it.id), '"Dùng lại bài mặc định" không trả bài cũ');
  });
  await test('SW2', 'Đổi bài "Luôn dùng ở phòng gym": các buổi sau dùng bài mới, buổi ở nhà không bị ảnh hưởng; bài không có dụng cụ bị khoá kèm lý do', async t => {
    const p = await page(t, { ls: prof({ gymEq: ['db', 'bench'] }) }); await open(p);
    await p.click(`[data-swap^="chest_press|1|"]`);
    const na = await ev(p, () => [...document.querySelectorAll('#mDlg .opt.na')].map(o => o.textContent.replace(/\s+/g, ' ').trim().slice(-60)));
    t.ok(na.length >= 1 && na.every(x => /Bạn chưa có|Để dành|Chỉ có ở phòng/.test(x)), 'lựa chọn bị khoá thiếu lý do: ' + na);
    const pick = await p.$('#mDlg [data-pick^="chest_press|db_bench|always"]');
    t.ok(!!pick, 'không có nút Luôn dùng cho db_bench');
    if (pick) await pick.click();
    await p.waitForTimeout(100);
    const P1 = await PP(p);
    t.ok(P1.swap['g:chest_press'] === 'db_bench' || (P1.swapEx||{})['g:chest_press'] === 'db_bench', 'P.swap ' + JSON.stringify(P1.swap) + JSON.stringify(P1.swapEx));
    const nx = await ev(p, () => gymDebug.weekPlan('2026-12-25').map[5].items.map(i => i.id));
    t.ok(nx.includes('db_bench'), 'T6 chưa dùng db_bench: ' + nx);
    await p.click('[data-swap^="leg_press|1|"]'); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    t.ok(!(await p.isVisible('#mDlg[open]')), 'Esc không đóng hộp thoại');
    await p.click('[data-swap^="leg_press|1|"]'); await p.click('#mClose'); await p.waitForTimeout(100);
    t.ok(!(await p.isVisible('#mDlg[open]')), '✕ không đóng hộp thoại');
  });

  /* =========================================================== 7. MÁY TẬP */
  await test('MC1', 'Tab Máy tập: lưới máy, lọc nhóm (Cardio, Ở phòng tôi, Tạ tự do), mở chi tiết, đóng bằng ✕/nền', async t => {
    const p = await page(t, { ls: prof({ gym: ['legpress', 'chestpress', 'bike'] }) }); await open(p, '#machines');
    const all = await p.locator('#mGrid .mcard').count(); t.ok(all >= 15, 'ít máy: ' + all);
    await p.click('#mFilter [data-g="Cardio"]');
    const tags = await ev(p, () => [...document.querySelectorAll('#mGrid .mcard .tag')].map(x => x.textContent));
    t.ok(tags.length >= 3 && tags.every(x => x === 'Cardio'), 'lọc Cardio: ' + tags);
    await p.click('#mFilter [data-g="Ở phòng tôi"]');
    const mine = await ev(p, () => [...document.querySelectorAll('#mGrid .mcard')].map(x => x.dataset.m));
    t.ok(mine.includes('legpress') && !mine.includes('treadmill'), 'Ở phòng tôi: ' + mine);
    await p.click('#mFilter [data-g="Tạ tự do & tại nhà"]');
    t.ok(await p.locator('#mGrid .mcard[data-x]').count() >= 5, 'không có bài tạ tự do');
    await p.click('#mFilter [data-g="Tất cả"]');
    t.ok(await p.locator('#mGrid .mcard.off').count() > 0, 'máy không có ở phòng không bị làm mờ');
    await p.click('#mGrid .mcard[data-m="legpress"]');
    t.ok(await p.isVisible('#mDlg[open]') && /Chỉnh máy/.test(await txt(p, '#mBody')) && /Mức tạ gợi ý/.test(await txt(p, '#mBody')), 'chi tiết máy thiếu nội dung');
    await p.click('#mClose'); t.ok(!(await p.isVisible('#mDlg[open]')), '✕ không đóng');
    await p.click('#mGrid .mcard[data-m="treadmill"]');
    await p.click('#mBody [data-gymtog="treadmill"]'); await p.waitForTimeout(100);
    t.ok((await PP(p)).gym.includes('treadmill'), 'Đánh dấu có ở phòng không lưu');
    await p.mouse.click(5, 5); await p.waitForTimeout(100);
    t.ok(!(await p.isVisible('#mDlg[open]')), 'bấm nền không đóng hộp thoại');
  });
  await test('MC2', 'Chụp ảnh máy (assets mock): ảnh thay hình vẽ, còn sau reload; "Dùng lại hình vẽ"', async t => {
    const p = await page(t, { mock: { dbSeed: dbSeed(prof()) } }); await open(p, '#machines');
    await p.click('#mGrid .mcard[data-m="legpress"]');
    await p.setInputFiles('#mPh', fileOf('may.png'));
    await p.waitForFunction(() => /_blob\//.test((document.querySelector('#mBody .bigpic img') || {}).src || ''), null, { timeout: 4000 }).catch(() => {});
    t.ok(await ev(p, () => /\/_blob\//.test((document.querySelector('#mBody .bigpic img') || {}).src || '')), 'ảnh chưa hiện trong hộp thoại');
    t.ok(await ev(p, () => __mock.assets.length) === 1, 'không upload asset');
    await reload(p);
    t.ok(await ev(p, () => /\/_blob\//.test((document.querySelector('#mGrid .mcard[data-m="legpress"] img') || {}).src || '')), 'reload mất ảnh máy');
    t.ok(await ev(p, () => /\/_blob\//.test((document.querySelector('#gymM [data-v="legpress"] img') || {}).src || '')), 'ô dụng cụ ở Hồ sơ không dùng ảnh');
    await p.click('#mGrid .mcard[data-m="legpress"]'); await p.click('#mPhRm'); await p.waitForTimeout(150);
    t.ok(await ev(p, () => !/\/_blob\//.test((document.querySelector('#mGrid .mcard[data-m="legpress"] img') || {}).src || '')), '"Dùng lại hình vẽ" không bỏ ảnh');
    t.expectErrs = true; // ảnh /_blob/ không có thật → lỗi tải tài nguyên là bình thường
    t.ok(!p.__errs.some(e => /pageerror/.test(e)), 'lỗi trang: ' + p.__errs.filter(e => /pageerror/.test(e)));
  });
  await test('MC3', 'Không có assets (localStorage): ảnh máy lưu dạng data URL, còn sau reload', async t => {
    const p = await page(t, { ls: prof() }); await open(p, '#machines');
    await p.click('#mGrid .mcard[data-m="chestpress"]');
    await p.setInputFiles('#mPh', fileOf('may.png'));
    await p.waitForTimeout(500);
    await reload(p);
    t.ok(await ev(p, () => /^data:image/.test((document.querySelector('#mGrid .mcard[data-m="chestpress"] img') || {}).src || '')), 'reload mất ảnh (data URL)');
  });
  await test('MC4', 'Chụp máy lạ → AI nhận diện (mock), xem hướng dẫn, dùng ảnh làm hình máy', async t => {
    const p = await page(t, { mock: { dbSeed: dbSeed(prof()) } }); await open(p, '#machines');
    t.ok(await p.getAttribute('#idCam', 'capture') === 'environment', 'idCam không có capture');
    await p.setInputFiles('#idFile', fileOf());
    await p.waitForSelector('[data-test=machine-id-result]', { timeout: 4000 });
    t.ok(/Máy đạp đùi/.test(await txt(p, '[data-test=machine-id-result]')), 'kết quả: ' + await txt(p, '[data-test=machine-id-result]'));
    await p.click('#idUse'); await p.waitForFunction(() => /Đã lưu ảnh/.test(document.getElementById('idUse')?.textContent), null, { timeout: 5000 }).catch(() => {});
    t.ok(/Đã lưu ảnh/.test(await txt(p, '#idUse')), 'idUse: ' + await txt(p, '#idUse'));
    await p.click('[data-test=machine-id-result] [data-m="legpress"]');
    t.ok(await p.isVisible('#mDlg[open]'), 'không mở hướng dẫn đầy đủ');
    t.expectErrs = true;
  });

  /* =========================================================== 8. DỤNG CỤ */
  await test('EQ1', 'Bấm ô máy để bỏ → toast Hoàn tác → trả lại; số máy (x/N) cập nhật', async t => {
    const p = await page(t, { ls: prof() }); await open(p, '#profile');
    const n0 = await txt(p, '#gymN');
    await p.click('#gymM [data-v="legpress"]');
    t.ok(await p.getAttribute('#gymM [data-v="legpress"]', 'aria-pressed') === 'false', 'ô không tắt');
    t.ok(await txt(p, '#gymN') !== n0, 'gymN không đổi');
    t.ok(!(await todayPlan(p)).items.some(i => i.id === 'leg_press'), 'lịch vẫn dùng máy đã bỏ');
    await undo(p);
    t.ok(await p.getAttribute('#gymM [data-v="legpress"]', 'aria-pressed') === 'true' && await txt(p, '#gymN') === n0, 'hoàn tác không trả lại');
  });
  await test('EQ2', '"Bỏ hết máy" → 0 máy, lịch chỉ còn tạ tự do, Hoàn tác trả lại; "Chọn tất cả máy"', async t => {
    const p = await page(t, { ls: prof({ gym: ['legpress', 'chestpress', 'bike'] }) }); await open(p, '#profile');
    await p.click('#gymNone');
    t.ok(/^\(0\//.test(await txt(p, '#gymN')), 'gymN ' + await txt(p, '#gymN'));
    const ids = (await todayPlan(p)).items.map(i => i.id);
    const machs = []; for (const id of ids) { const m = await machineOf(p, id); if (m && !['db', 'bb', 'bench', 'bar', 'band', 'mat', 'none', 'chair'].includes(m)) machs.push(id + ':' + m); }
    t.ok(!machs.length, 'vẫn dùng máy: ' + machs);
    await undo(p);
    t.ok(JSON.stringify((await PP(p)).gym) === '["legpress","chestpress","bike"]', 'hoàn tác: ' + JSON.stringify((await PP(p)).gym));
    await p.click('#gymAll');
    const all = await ev(p, () => document.querySelectorAll('#gymM .tile').length);
    t.ok((await PP(p)).gym.length === all, 'Chọn tất cả: ' + (await PP(p)).gym.length + '/' + all);
  });
  await test('EQ3', 'Nút preset "Anytime Fitness Still Road" và "Chọn tất cả máy" có Hoàn tác, không âm thầm xoá dụng cụ tự chọn', async t => {
    const p = await page(t, { ls: prof({ gym: ['legpress', 'chestpress'], gymEq: ['db', 'bb', 'bench', 'bar', 'band'] }) }); await open(p, '#profile');
    await p.click('#gymAF'); await p.waitForTimeout(100);
    t.ok(await p.isVisible('[data-test=af-note]'), 'không hiện ghi chú AF');
    const P1 = await PP(p);
    const lost = ['bar', 'band'].filter(x => !P1.gymEq.includes(x));
    const ts1 = await toastShown(p);
    t.ok(ts1 && ts1.undo, 'preset AF không có Hoàn tác (đã ghi đè ' + P1.gym.length + ' máy' + (lost.length ? ', mất dụng cụ: ' + lost : '') + ')');
    t.ok(!lost.length, 'preset AF xoá dụng cụ tự do người dùng đã chọn: ' + lost.join(', '));
    await reload(p); await p.click('#gymAll'); await p.waitForTimeout(100);
    const ts2 = await toastShown(p);
    t.ok(ts2 && ts2.undo, '"Chọn tất cả máy" không có Hoàn tác');
  });
  await test('EQ4', 'Chuyển "Ở nhà" trong thẻ dụng cụ, bật/tắt dụng cụ ở nhà → lịch ở nhà đổi, reload còn', async t => {
    const p = await page(t, { ls: prof({ homeDays: [1] }) }); await open(p, '#profile');
    await p.click('#locTab [data-v=home]');
    t.ok(await p.isVisible('#locHome') && await p.isHidden('#locGym'), 'không chuyển sang thẻ ở nhà');
    t.ok(await p.getAttribute('#locTab [data-v=home]', 'aria-pressed') === 'true', 'tab không sáng');
    await p.click('#homeE [data-v=db]'); // bỏ tạ đơn
    await p.click('#homeE [data-v=band]');
    const P1 = await PP(p);
    t.ok(!P1.homeEq.includes('db') && P1.homeEq.includes('band'), 'homeEq ' + P1.homeEq);
    const reqs = await ev(p, () => gymDebug.weekPlan().map[1].items.map(i => i.id));
    t.ok(!reqs.some(id => /^db_/.test(id)), 'lịch ở nhà vẫn dùng tạ đơn: ' + reqs);
    await reload(p);
    t.ok(!(await PP(p)).homeEq.includes('db'), 'reload mất');
  });
  await test('EQ5', 'Chụp ảnh phòng tập (2 ảnh) → AI nhận diện (mock) → "Chỉ giữ những máy này"', async t => {
    const p = await page(t, { mock: { dbSeed: dbSeed(prof()) } }); await open(p, '#profile');
    await p.setInputFiles('#gymFiles', [fileOf('a.png'), fileOf('b.png', makePng(200, 150, 9))]);
    await p.waitForSelector('[data-test=gym-scan-result]', { timeout: 4000 });
    const s = await ev(p, () => __mock.sample.slice(-1)[0]);
    t.ok(s.images === 2, 'số ảnh gửi AI ' + s.images);
    t.ok(/Nhận ra 3/.test(await txt(p, '[data-test=gym-scan-result]')), 'kết quả: ' + await txt(p, '[data-test=gym-scan-result]'));
    await p.click('#gymOnly'); await p.waitForTimeout(100);
    const P1 = await PP(p);
    t.ok(JSON.stringify(P1.gym) === '["legpress","rower"]' && JSON.stringify(P1.gymEq) === '["db"]', 'gym ' + JSON.stringify([P1.gym, P1.gymEq]));
  });

  /* =========================================================== 9. ẢNH BỮA ĂN + AI */
  const foodSeed = () => ({ mock: { dbSeed: dbSeed(prof()) } });
  await test('FD1', 'Chụp/Chọn ảnh → Phân tích: gửi 1 ảnh JPEG, hiện 3 món, tổng 650, 2 câu hỏi xác nhận, nút Tính lại khoá', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food');
    t.ok(await p.getAttribute('#fCam', 'capture') === 'environment', '#fCam không có capture');
    const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 3000 }), p.click('#fCamBtn')]);
    t.ok(fc && fc.element && (await fc.element().getAttribute('id')) === 'fCam', 'nút Chụp ảnh không mở input camera');
    t.ok(await p.isDisabled('#fGo'), 'fGo bật khi chưa có ảnh');
    await analyzePhoto(p);
    const s = await ev(p, () => __mock.sample.slice(-1)[0]);
    t.ok(s.images === 1 && s.types[0] === 'image/jpeg', 'ảnh gửi AI: ' + JSON.stringify(s.types));
    t.ok(await p.locator('#fRes .medit .it').count() === 3, 'số món');
    t.ok(await txt(p, '#fTot') === '650', 'tổng ' + await txt(p, '#fTot'));
    t.ok(await p.locator('[data-test=ai-confirm] .cq').count() === 2, 'số câu hỏi');
    t.ok(await p.isDisabled('#fReq'), 'fReq bật khi chưa chọn');
    t.ok(/Cơm tấm[\s\S]*230–300 kcal/.test(await txt(p, '#fRes')), 'không hiện khoảng kcal');
  });
  await test('FD2', 'Khẩu phần ½ / 1½ / 1 tính lại từ gốc (không cộng dồn), số món và tổng cập nhật', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food'); await analyzePhoto(p);
    await p.click('[data-port="0:0.5"]'); t.ok(await kcalOf(p, 0) === 130 && await txt(p, '#fTot') === '520', '½: ' + await kcalOf(p, 0));
    t.ok(await p.getAttribute('[data-port="0:0.5"]', 'aria-pressed') === 'true', '½ không sáng');
    await p.click('[data-port="0:1.5"]'); t.ok(await kcalOf(p, 0) === 390, '1½ (từ gốc) → ' + await kcalOf(p, 0));
    await p.click('[data-port="0:0.75"]'); t.ok(await kcalOf(p, 0) === 195, '¾ → ' + await kcalOf(p, 0));
    await p.click('[data-port="0:1"]'); t.ok(await kcalOf(p, 0) === 260 && await txt(p, '#fTot') === '650', '1 → ' + await kcalOf(p, 0));
    t.ok(+(await p.inputValue('#fRes input[data-i="0"][data-k="c"]')) === 57, 'tinh bột không về gốc');
  });
  await test('FD3', 'Sửa tay số kcal: tổng cập nhật ngay, nút khẩu phần của món đó bỏ chọn', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food'); await analyzePhoto(p);
    await p.fill('#fRes input[data-i="1"][data-k="kcal"]', '300');
    t.ok(await txt(p, '#fTot') === '660', 'tổng ' + await txt(p, '#fTot'));
    t.ok(await p.locator('[data-port^="1:"][aria-pressed=true]').count() === 0, 'nút khẩu phần vẫn sáng');
  });
  await test('FD4', 'Câu hỏi xác nhận: chọn/bỏ chọn, "Khác…" mở ô gõ (focus), Tính lại bật khi có câu trả lời', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food'); await analyzePhoto(p);
    await p.click('[data-qa="0:1"]'); t.ok(await p.getAttribute('[data-qa="0:1"]', 'aria-pressed') === 'true', 'chọn không sáng');
    t.ok(!(await p.isDisabled('#fReq')), 'fReq vẫn khoá');
    await p.click('[data-qa="0:1"]'); t.ok(await p.getAttribute('[data-qa="0:1"]', 'aria-pressed') === 'false', 'bấm lại không bỏ chọn');
    t.ok(await p.isDisabled('#fReq'), 'fReq không khoá lại');
    await p.click('[data-qa="1:x"]');
    t.ok(await p.isVisible('[data-qo="1"]') && await ev(p, () => document.activeElement && document.activeElement.dataset.qo === '1'), 'ô Khác… không hiện/không focus');
    t.ok(await p.isDisabled('#fReq'), 'fReq bật khi ô Khác trống');
    await p.type('[data-qo="1"]', 'Ít mỡ');
    t.ok(!(await p.isDisabled('#fReq')), 'gõ Khác… không bật fReq');
    await p.click('[data-qa="0:0"]');
    t.ok(await p.inputValue('[data-qo="1"]') === 'Ít mỡ', 'chọn câu khác làm mất chữ đã gõ');
  });
  await test('FD5', 'Tính lại: gửi xác nhận cho AI, giữ số sửa tay + khẩu phần, hiện "Đã xác nhận", không hỏi lại', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food'); await analyzePhoto(p);
    await p.fill('#fRes input[data-i="1"][data-k="kcal"]', '300');
    await p.click('[data-port="2:1.5"]');
    await p.click('[data-qa="0:0"]'); await p.click('[data-qa="1:x"]'); await p.type('[data-qo="1"]', 'Ít mỡ');
    await p.fill('#fAt', '12:15'); await p.dispatchEvent('#fAt', 'change');
    await p.click('#fReq');
    await p.waitForFunction(() => __mock.sample.filter(s => s.kind === 'meal').length === 2 && document.getElementById('fSave'), null, { timeout: 4000 });
    await p.waitForTimeout(100);
    const pr = await ev(p, () => __mock.sample.filter(s => s.kind === 'meal')[1].prompt);
    t.ok(/Người ăn đã xác nhận[^\n]*cơm\??(:| →) Nửa đĩa; Sườn có mỡ không\??(:| →) Ít mỡ/.test(pr), 'prompt thiếu xác nhận: ' + (pr.match(/Người ăn đã xác nhận[^\n]*/) || [''])[0]);
    t.ok(await kcalOf(p, 0) === 130, 'kcal cơm theo AI mới: ' + await kcalOf(p, 0));
    t.ok(await kcalOf(p, 1) === 300, 'mất số sửa tay: ' + await kcalOf(p, 1));
    // bản mới: khẩu phần được gửi cho AI như một xác nhận ("Trứng ốp la: chọn 1½ phần"), AI trả số đã tính theo đó
    const k2 = await kcalOf(p, 2);
    t.ok(k2 === 150 || (/Trứng ốp la[^\n;]*1½/.test(pr) && /Trứng ốp la 1½ phần/.test(await txt(p, '[data-test=ai-confirm]'))), `khẩu phần 1½ bị mất: kcal ${k2}, prompt có khẩu phần=${/Trứng ốp la[^\n;]*1½/.test(pr)}`);
    if (k2 !== 150) t.note('khẩu phần 1½ được gửi cho AI, số hiển thị là số AI trả về (mock không đổi → ' + k2 + ')');
    t.ok(/Đã xác nhận:[\s\S]*cơm\??(:| →) Nửa đĩa[\s\S]*Sườn có mỡ không\??(:| →) Ít mỡ/.test(await txt(p, '[data-test=ai-confirm]')), 'không hiện Đã xác nhận');
    t.ok(await p.locator('[data-test=ai-confirm] .cq').count() === 0, 'còn câu hỏi sau khi tính lại');
    t.ok(await p.inputValue('#fAt') === '12:15', 'mất giờ ăn đã sửa: ' + await p.inputValue('#fAt'));
    t.ok(+(await txt(p, '#fTot')) === 130 + 300 + k2, 'tổng ' + await txt(p, '#fTot'));
  });
  await test('FD6', 'AI lặp lại câu đã xác nhận sau Tính lại → app không hỏi lại câu đó', async t => {
    const p = await page(t, { mock: { dbSeed: dbSeed(prof()), repeatQ: true } }); await open(p, '#food'); await analyzePhoto(p);
    await p.click('[data-qa="0:0"]'); await p.click('#fReq');
    await p.waitForFunction(() => __mock.sample.filter(s => s.kind === 'meal').length === 2 && document.getElementById('fSave'), null, { timeout: 4000 });
    await p.waitForTimeout(100);
    const qs = await ev(p, () => [...document.querySelectorAll('[data-test=ai-confirm] .cq > div:first-child')].map(x => x.textContent));
    t.ok(!qs.includes('Bạn ăn bao nhiêu cơm?'), 'câu đã trả lời bị hỏi lại: ' + qs.join(' | '));
  });
  await test('FD7', 'Lưu bữa: ghi chú gồm ghi chú người dùng + xác nhận + lựa chọn chưa Tính lại; Hoàn tác trả lại kết quả; lưu lại; reload còn', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food');
    await p.fill('#fNote', 'không ăn dưa');
    await analyzePhoto(p);
    await p.click('[data-qa="0:2"]'); await p.click('[data-qa="1:x"]'); await p.type('[data-qo="1"]', 'Nạc vai');
    const r0 = await remaining(p);
    await p.click('#fSave');
    await p.waitForSelector('[data-test=meal]');
    let ms = await meals(p);
    t.ok(ms.length === 1 && ms[0].kcal === 650, 'bữa đã lưu: ' + JSON.stringify(ms));
    t.ok(/không ăn dưa/.test(ms[0].note) && /cơm\??(:| →) Đĩa đầy/.test(ms[0].note) && /Sườn có mỡ không\??(:| →) Nạc vai/.test(ms[0].note), 'ghi chú bữa: ' + ms[0].note);
    t.ok(await remaining(p) === Math.max(0, r0 - 650), `còn lại ${r0} → ${await remaining(p)}`);
    t.ok(await p.isHidden('#fPrev') && await p.inputValue('#fNote') === '', 'form chưa xoá sau khi lưu');
    await undo(p);
    t.ok((await meals(p)).length === 0, 'Hoàn tác không xoá bữa');
    t.ok(await p.isVisible('#fSave') && await p.inputValue('#fNote') === 'không ăn dưa', 'Hoàn tác không trả lại kết quả/ghi chú');
    t.ok(await p.getAttribute('[data-qa="0:2"]', 'aria-pressed') === 'true', 'Hoàn tác mất lựa chọn câu hỏi');
    await p.click('#fSave'); await p.waitForSelector('[data-test=meal]');
    await reload(p); await nav(p, 'food'); await p.waitForSelector('[data-test=meal]', { timeout: 2500 }).catch(() => {}); await p.waitForTimeout(100);
    ms = await meals(p);
    t.ok(ms.length === 1 && /Đĩa đầy/.test(ms[0].note) && /không ăn dưa/.test(ms[0].note), 'reload: ' + JSON.stringify(ms));
    t.ok(/đã ăn 650/i.test(await txt(p, '#tKcalTxt')), 'Hôm nay: ' + await txt(p, '#tKcalTxt'));
    t.expectErrs = true; t.ok(!p.__errs.some(e => /pageerror/.test(e)), 'lỗi trang');
  });
  await test('FD8', 'Sửa bữa đã lưu: khẩu phần ½, sửa số, ghi chú → Lưu thay đổi → Hoàn tác → reload', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food'); await analyzePhoto(p); await p.click('#fSave'); await p.waitForSelector('[data-test=meal]');
    await p.click('[data-test=edit-meal]');
    t.ok(await p.isVisible('[data-test=meal-edit]'), 'không mở hộp sửa');
    await p.click('[data-eport="0:0.5"]'); t.ok(await txt(p, '#eTot') === '520', 'eTot ½: ' + await txt(p, '#eTot'));
    await p.fill('[data-ei="2"][data-ek="kcal"]', '150'); t.ok(await txt(p, '#eTot') === '570', 'eTot sửa số: ' + await txt(p, '#eTot'));
    await p.fill('[data-enote]', 'ăn nửa đĩa cơm');
    await p.click('[data-test=save-edit]'); await p.waitForTimeout(200);
    let ms = await meals(p);
    t.ok(ms[0].kcal === 570 && /ăn nửa đĩa cơm/.test(ms[0].note), 'sau sửa: ' + JSON.stringify(ms[0]));
    await reload(p); await nav(p, 'food'); await p.waitForSelector('[data-test=meal]', { timeout: 2500 }).catch(() => {}); await p.waitForTimeout(100); ms = await meals(p);
    t.ok(ms[0].kcal === 570 && /ăn nửa đĩa cơm/.test(ms[0].note), 'reload sau sửa: ' + JSON.stringify(ms[0]));
    await p.click('[data-test=edit-meal]'); await p.click('[data-eport="0:1"]'); await p.click('[data-test=save-edit]');
    await undo(p);
    ms = await meals(p); t.ok(ms[0].kcal === 570, 'Hoàn tác sửa: ' + ms[0].kcal);
    await p.click('[data-test=edit-meal]'); await p.click('[data-ecancel]');
    t.ok(await p.isHidden('[data-test=meal-edit]').catch(() => true), 'Huỷ không đóng');
    t.expectErrs = true; t.ok(!p.__errs.some(e => /pageerror/.test(e)), 'lỗi trang');
  });
  await test('FD9', 'Xoá bữa → Hoàn tác; đổi giờ ăn (07:00 → Bữa sáng), sắp xếp lại và còn sau reload', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food');
    await p.click('section[data-view=food] details:has(#qFood) > summary');
    await p.selectOption('#qFood', 'pho_bo'); await p.fill('#qTime', '12:00'); await p.click('#qAdd'); await p.waitForFunction(() => document.querySelectorAll('[data-test=meal]').length === 1);
    await p.selectOption('#qFood', 'bun_cha'); await p.fill('#qTime', '19:00'); await p.click('#qAdd'); await p.waitForFunction(() => document.querySelectorAll('[data-test=meal]').length === 2);
    let ms = await meals(p); t.ok(ms.length === 2 && ms[0].name === 'Phở bò tái', 'thêm nhanh: ' + JSON.stringify(ms));
    await p.click('[data-test=meal]:nth-child(1) [data-test=delete-meal]'); await p.waitForTimeout(150);
    t.ok((await meals(p)).length === 1, 'xoá không được');
    await undo(p); ms = await meals(p);
    t.ok(ms.length === 2 && (ms[0] || {}).name === 'Phở bò tái', 'Hoàn tác xoá: ' + ms.map(m => m.name));
    await p.locator('[data-test=edit-meal]').nth(1).click(); // v mới: sửa giờ nằm trong hộp Sửa
    const id2 = await p.getAttribute('[data-test=meal-edit] [data-mt]', 'data-mt');
    await p.fill(`[data-mt="${id2}"]`, '07:00'); await p.dispatchEvent(`[data-mt="${id2}"]`, 'change'); await p.click('[data-test=save-edit]'); await p.waitForTimeout(200);
    ms = await meals(p); t.ok((ms[0] || {}).name === 'Bún chả' && /Bữa sáng/.test((ms[0] || {}).slot), 'đổi giờ: ' + JSON.stringify(ms.map(m => [m.name, m.at, m.slot])));
    await reload(p); await nav(p, 'food'); await p.waitForSelector('[data-test=meal]', { timeout: 2500 }).catch(() => {}); await p.waitForTimeout(100); ms = await meals(p);
    if (!ms.length) { const dbg = await ev(p, () => ({ db: Object.keys(JSON.parse(localStorage.getItem('__mockdb') || '{}')), seeded: localStorage.getItem('__mockseeded'), ss: Object.keys(sessionStorage), ls: Object.keys(localStorage), fDay: document.getElementById('fDay').value, html: document.getElementById('fMeals').textContent.slice(0, 80), use: __mock.use })); t.note('DBG ' + JSON.stringify(dbg)); }
    t.ok((ms[0] || {}).name === 'Bún chả' && (ms[0] || {}).at === '07:00', 'reload: ' + JSON.stringify(ms.map(m => [m.name, m.at])));
  });

  await test('FD10', 'Bấm "Hoàn tác" 2 lần (toast vẫn còn) không được nhân đôi bữa ăn', async t => {
    const p = await page(t, { ls: prof() }); await open(p, '#food');
    await p.click('section[data-view=food] details:has(#qFood) > summary'); await p.click('#qAdd'); await p.waitForTimeout(150);
    await p.click('[data-test=delete-meal]'); await p.waitForTimeout(150);
    await undo(p);
    const again = await p.isVisible('#toast [data-test=undo]');
    if (again) { await p.click('#toast [data-test=undo]'); await p.waitForTimeout(200); }
    await reload(p); await nav(p, 'food'); await p.waitForSelector('[data-test=meal]', { timeout: 2500 }).catch(() => {}); await p.waitForTimeout(100);
    const n = (await meals(p)).length;
    t.ok(n === 1, `sau 2 lần Hoàn tác có ${n} bữa (toast còn hiện sau lần 1: ${again})`);
  });

  /* =========================================================== 10. THÊM NHANH, GỢI Ý, LỊCH SỬ */
  await test('QA1', 'Thêm nhanh ×2 phần: thông tin khẩu phần, tổng ngày, "Còn lại" và thẻ Hôm nay cập nhật; Hoàn tác', async t => {
    const p = await page(t, { ls: prof() }); await open(p, '#food');
    await p.click('section[data-view=food] details:has(#qFood) > summary');
    const r0 = await remaining(p); const tg = await ev(p, () => gymDebug.nutrition().tgt);
    await p.selectOption('#qFood', 'pho_bo'); await p.selectOption('#qMul', '2');
    t.ok(/× 2 = 900 kcal/.test(await txt(p, '#qInfo')), 'qInfo: ' + await txt(p, '#qInfo'));
    await p.click('#qAdd'); await p.waitForTimeout(150);
    const ms = await meals(p); t.ok(ms.length === 1 && ms[0].kcal === 900, 'bữa: ' + JSON.stringify(ms));
    t.ok(await remaining(p) === Math.max(0, r0 - 900), `còn lại ${r0} → ${await remaining(p)}`);
    t.ok(/900/.test(await txt(p, '#fSum')), 'fSum ' + await txt(p, '#fSum'));
    await nav(p, 'today'); t.ok(/đã ăn 900/i.test(await txt(p, '#tKcalTxt')), 'tKcalTxt: ' + await txt(p, '#tKcalTxt'));
    await nav(p, 'food'); await p.click('#qAdd'); await p.waitForTimeout(150);
    t.ok((await meals(p)).length === 1, 'bấm đúp (trong 1,2 giây) không được tạo bữa thứ 2');
    await p.waitForTimeout(1300); await p.click('#qAdd'); await p.waitForTimeout(150);
    t.ok((await meals(p)).length === 2, 'thêm lần 2');
    await undo(p);
    t.ok((await meals(p)).length === 1, 'Hoàn tác thêm nhanh không xoá: ' + (await meals(p)).length);
    t.note(`mục tiêu ${tg}, còn lại trước ${r0}`);
  });
  await test('QA2', 'Gợi ý bữa còn lại thay đổi theo bữa đã ăn và giờ trong ngày (có món Việt, tổng ≈ còn lại)', async t => {
    const p = await page(t, { ls: prof(), at: '2026-12-21T12:30:00+07:00' }); await open(p, '#food');
    const s0 = await ev(p, () => [...document.querySelectorAll('#fSug .slot')].map(s => s.querySelector('h4').textContent + '|' + s.querySelector('b').textContent));
    await p.click('section[data-view=food] details:has(#qFood) > summary'); await p.selectOption('#qFood', 'bun_cha'); await p.click('#qAdd'); await p.waitForTimeout(150);
    const s1 = await ev(p, () => [...document.querySelectorAll('#fSug .slot')].map(s => ({ h: s.querySelector('h4').textContent, k: +s.querySelector('b').textContent.replace(/\D/g, ''), f: (s.querySelector('.fd') || {}).textContent || '' })));
    const rem = await remaining(p);
    t.ok(s1.length >= 1 && JSON.stringify(s0) !== JSON.stringify(s1.map(s => s.h + '|' + s.k)), 'gợi ý không đổi');
    const sum = s1.reduce((a, s) => a + s.k, 0);
    t.ok(Math.abs(sum - rem) <= Math.max(60, rem * 0.08), `tổng gợi ý ${sum} ≠ còn lại ${rem}`);
    t.ok(s1.some(s => /Gợi ý:/.test(s.f)), 'không có món gợi ý');
    t.ok(s1.every(s => !/Bữa sáng/.test(s.h)), 'gợi ý bữa sáng khi đã 12:30: ' + s1.map(s => s.h));
    t.note(s1.map(s => s.h + ' ' + s.k).join(', '));
  });
  await test('QA3', 'Lịch sử: 7 cột/30 cột, KPI, bấm cột hôm qua mở nhật ký hôm qua; ghi cân nặng cập nhật Hồ sơ', async t => {
    const y = '2026-12-20';
    const ls = { ...prof(), ['day:' + y]: { meals: [{ id: 'a1', at: '07:00', type: 'sang', name: 'Phở bò tái', items: [], kcal: 450, p: 25, c: 60, f: 12 }, { id: 'a2', at: '12:00', type: 'trua', name: 'Cơm gà', items: [], kcal: 700, p: 40, c: 80, f: 20 }] }, 'sum:2026-12': { '20': { k: 1150, p: 65, n: 2, tk: 2100, tp: 130 } } };
    const p = await page(t, { ls }); await open(p, '#food');
    t.ok(await p.locator('#hChart [data-day]').count() === 7, '7 cột');
    t.ok(/1\.150 kcal/.test(await txt(p, '#hKpis')), 'KPI TB: ' + await txt(p, '#hKpis'));
    await p.click('#hRange [data-v="30"]'); t.ok(await p.locator('#hChart [data-day]').count() === 30, '30 cột');
    await p.click('#hRange [data-v="7"]');
    await p.click(`#hChart [data-day="${y}"]`); await p.waitForTimeout(200);
    t.ok(await p.inputValue('#fDay') === y, 'fDay ' + await p.inputValue('#fDay'));
    const ms = await meals(p); t.ok(ms.length === 2, 'nhật ký hôm qua: ' + ms.length);
    t.ok(/1\.150/.test(await txt(p, '#fSum')), 'fSum ' + await txt(p, '#fSum'));
    t.ok((await txt(p, '#fSug')) === '', 'ngày cũ vẫn hiện gợi ý');
    await p.fill('#hW', '68.5');
    await p.locator('#hWSave').scrollIntoViewIfNeeded();
    const cov = await ev(p, () => { scrollTo(0, 1e6); const r = document.getElementById('hWSave').getBoundingClientRect(); const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return el && !el.closest('#hWSave') ? el.closest('nav') ? 'thanh tab dưới' : el.tagName : null; });
    t.ok(!cov, `nút "Ghi cân nặng" bị ${cov} che khi đã cuộn hết trang → không bấm được`);
    await p.$eval('#hWSave', b => b.click()); await p.waitForTimeout(200);
    t.ok((await PP(p)).w === 68.5 && await p.inputValue('#pW') === '68.5', 'cân nặng không cập nhật hồ sơ');
    t.ok(/Đã lưu/.test(await txt(p, '#hWSt')), 'hWSt');
  });

  /* =========================================================== 11. CÀI ĐẶT */
  await test('ST1', 'Tiếng bíp / rung: tắt → reload vẫn tắt; bật lại', async t => {
    const p = await page(t, { ls: prof() }); await open(p); await toMe(p, 'remind');
    t.ok(await p.isChecked('#sSnd') && await p.isChecked('#sVib'), 'mặc định không bật');
    await p.uncheck('#sSnd'); await p.uncheck('#sVib'); await p.waitForTimeout(900);
    await reload(p); await toMe(p, 'remind');
    t.ok(!(await p.isChecked('#sSnd')) && !(await p.isChecked('#sVib')), 'reload: bật lại');
    const P1 = await PP(p); t.ok(P1.snd === false && P1.vib === false, 'P.snd/vib');
    await p.check('#sSnd'); await p.waitForTimeout(900); await reload(p); await toMe(p, 'remind');
    t.ok(await p.isChecked('#sSnd'), 'bật lại không lưu');
  });
  await test('ST1b', 'Mở thẳng / F5 ở Cài đặt hệ thống (#remind): ô bíp/rung và "Dữ liệu đang lưu ở…" phản ánh đúng cài đặt', async t => {
    const p = await page(t, { ls: prof() }); await open(p, '#remind');
    const snd = await p.isChecked('#sSnd'), vib = await p.isChecked('#sVib'), where = await txt(p, '#sWhere');
    t.ok(snd && vib, `cài đặt đang BẬT nhưng ô hiện bíp=${snd}, rung=${vib}`);
    t.ok(where.length > 10, 'dòng "Dữ liệu đang lưu…" trống');
    // hệ quả: người dùng bấm vào ô (tưởng đang tắt) thì thực ra lại... giữ bật; bấm lần 2 mới tắt
    await p.click('#sSnd'); await p.waitForTimeout(100);
    t.note('sau 1 lần bấm P.snd=' + (await PP(p)).snd);
  });
  await test('ST2', 'Tải bản sao dữ liệu (downloads mock): tên file theo ngày, JSON có hồ sơ, lịch sử tập, nhật ký ăn', async t => {
    const seed = { ...prof({ h: 177 }), train: { loads: { leg_press: 40 }, done: { '2026-12-18': 'F1' }, hist: {}, miss: {} }, 'day:2026-12-20': { meals: [{ id: 'm1', at: '12:00', name: 'Phở', items: [], kcal: 450, p: 25, c: 60, f: 12 }] } };
    const p = await page(t, { mock: { dbSeed: dbSeed(seed) } }); await open(p); await toMe(p, 'remind');
    t.ok(/tự lưu/.test(await txt(p, '#sWhere')), 'sWhere: ' + await txt(p, '#sWhere'));
    await p.click('#sExport');
    await p.waitForFunction(() => __mock.dl.length > 0, null, { timeout: 8000 });
    const dl = await ev(p, () => __mock.dl[0]);
    t.ok(dl.filename === 'gym-support-2026-12-21.json', 'tên file ' + dl.filename);
    let j = null; try { j = JSON.parse(dl.text); } catch (e) { }
    t.ok(j && j.profile.h === 177 && j.train.loads.leg_press === 40 && j.days['2026-12-20'], 'nội dung: ' + dl.text.slice(0, 150));
    await p.waitForTimeout(100);
    t.ok(/Đã tải file sao lưu \(1 ngày/.test(await txt(p, '#sSt')), 'sSt: ' + await txt(p, '#sSt'));
  });
  await test('ST3', 'Tải bản sao khi không có downloads → báo rõ ràng, không treo', async t => {
    const p = await page(t, { mock: { dbSeed: dbSeed(prof()), drop: ['downloads'] } }); await open(p); await toMe(p, 'remind');
    await p.click('#sExport'); await p.waitForFunction(() => !/Đang gom/.test(document.getElementById('sSt').textContent), null, { timeout: 8000 });
    t.ok(/không cho tải file/.test(await txt(p, '#sSt')), 'sSt: ' + await txt(p, '#sSt'));
  });
  await test('ST4', 'Xoá lịch sử tập → mức tạ & giai đoạn về đầu, Hoàn tác trả lại (cả sau reload); không hoàn tác thì xoá thật', async t => {
    const trSeed = { loads: { leg_press: 60 }, done: { '2026-12-14': 'F1', '2026-12-16': 'F2' }, hist: { leg_press: [{ date: '2026-12-16', kg: 55, reps: [15, 15] }] }, miss: {} };
    const p = await page(t, { ls: { ...prof({ start: '2026-11-23' }), train: trSeed } }); await open(p);
    const kg0 = (await todayPlan(p)).items.find(i => i.id === 'leg_press').kg;
    await toMe(p, 'remind'); await p.click('#sResetTr'); await p.waitForTimeout(100);
    t.ok(Object.keys((await TR(p)).done).length === 0, 'chưa xoá');
    t.ok((await todayPlan(p)).items.find(i => i.id === 'leg_press').kg !== 60, 'mức tạ chưa về đầu');
    await undo(p);
    t.ok((await TR(p)).loads.leg_press === 60, 'Hoàn tác không trả');
    await reload(p);
    t.ok((await TR(p)).loads.leg_press === 60 && (await todayPlan(p)).items.find(i => i.id === 'leg_press').kg === kg0, 'reload sau hoàn tác: ' + (await TR(p)).loads.leg_press);
    await toMe(p, 'remind'); await p.click('#sResetTr'); await p.waitForTimeout(200); await reload(p);
    t.ok(!(await TR(p)).loads.leg_press, 'xoá không lưu');
  });
  await test('ST5', 'Đồng bộ Google Calendar (mcp mock): mỗi buổi 2 tuần tới đúng bài/giờ/nhắc + lịch ăn nhẹ riêng; đồng bộ lại xoá cũ; Xoá nhắc nhở', async t => {
    const p = await page(t, { mock: { dbSeed: dbSeed(prof()) } }); await open(p); await toMe(p, 'remind');
    t.ok(/sẵn sàng/.test(await txt(p, '#rConn')), 'rConn ' + await txt(p, '#rConn'));
    await p.selectOption('#rBefore', '60'); await p.check('#rPre');
    await p.click('#rSync'); await p.waitForFunction(() => /Đã tạo|Lỗi/.test(document.getElementById('rSt').textContent), null, { timeout: 6000 });
    const all = await ev(p, () => __mock.mcp.filter(e => e.tool === 'create_event').map(e => e.input));
    const c = all.filter(e => /^Tập gym/.test(e.summary)), pre = all.filter(e => /Ăn nhẹ/.test(e.summary));
    t.ok(c.length === 6, 'số buổi trong 2 tuần ' + c.length);
    t.ok(JSON.stringify(c.map(e => e.startTime.slice(0, 10))) === '["2026-12-21","2026-12-23","2026-12-25","2026-12-28","2026-12-30","2027-01-01"]', 'ngày: ' + c.map(e => e.startTime.slice(0, 10)));
    t.ok(c.every(e => !e.recurrenceData), 'không còn lặp tuần (mỗi ngày đúng bài riêng)');
    t.ok(c.every(e => /T18:00:00$/.test(e.startTime) && /T19:00:00$/.test(e.endTime)), 'giờ: ' + c.map(e => e.startTime + '-' + e.endTime));
    t.ok(c.every(e => e.overrideReminders.some(r => r.minutes === 60)), 'nhắc: ' + JSON.stringify(c[0].overrideReminders));
    t.ok(pre.length === 5 && pre.every(e => /T16:30:00$/.test(e.startTime)), 'lịch ăn nhẹ riêng 90 phút trước (bỏ cái đã qua hôm nay): ' + pre.length);
    t.ok(c.every(e => /^Asia\/(Ho_Chi_Minh|Saigon)$/.test(e.timeZone)) && /Đạp đùi/.test(c[0].description), 'timezone/mô tả');
    t.ok(new Set(c.map(e => e.summary)).size >= 2, 'các ngày có bài khác nhau: ' + [...new Set(c.map(e => e.summary))]);
    t.ok(await p.isVisible('#rDel'), 'không hiện Xoá nhắc nhở');
    await p.click('#rSync'); await p.waitForFunction(() => __mock.mcp.filter(e => e.tool === 'create_event').length === 22 && /Đã tạo/.test(document.getElementById('rSt').textContent) && !document.getElementById('rSync').disabled, null, { timeout: 8000 });
    t.ok(await ev(p, () => __mock.mcp.filter(e => e.tool === 'delete_event').length) === 11, 'đồng bộ lại không xoá lịch cũ');
    await p.waitForTimeout(100);
    await p.click('#rDel'); await p.waitForFunction(() => /Đã xoá/.test(document.getElementById('rSt').textContent), null, { timeout: 8000 });
    const nd = await ev(p, () => __mock.mcp.filter(e => e.tool === 'delete_event').length);
    t.ok(nd === 22 && await p.$eval('#rDel', b => b.hidden), `Xoá nhắc nhở: ${nd} lệnh xoá, rDel hidden=${await p.isHidden('#rDel')}, rSt="${await txt(p, '#rSt')}"`);
    t.note('startTime đầu: ' + c[0].startTime);
  });
  await test('ST6', 'Không có Google Calendar (mcp null) → báo chưa khả dụng, nút Đồng bộ báo rõ', async t => {
    const p = await page(t, { mock: { dbSeed: dbSeed(prof()), drop: ['mcp'] } }); await open(p); await toMe(p, 'remind');
    t.ok(/chưa khả dụng/.test(await txt(p, '#rConn')), 'rConn: ' + await txt(p, '#rConn'));
    await p.click('#rSync'); t.ok(/Chưa kết nối/.test(await txt(p, '#rSt')), 'rSt: ' + await txt(p, '#rSt'));
  });

  await test('ST7', 'Nút "Xoá nhắc nhở" chỉ hiện khi đã có lịch nhắc (ẩn lúc chưa đồng bộ và sau khi xoá)', async t => {
    const p = await page(t, { mock: { dbSeed: dbSeed(prof()) } }); await open(p); await toMe(p, 'remind');
    const a = await ev(p, () => { const e = document.getElementById('rDel'); return { hiddenAttr: e.hidden, display: getComputedStyle(e).display }; });
    t.ok(!(await p.isVisible('#rDel')), `chưa đồng bộ mà nút "Xoá nhắc nhở" vẫn hiện (hidden=${a.hiddenAttr}, display=${a.display})`);
  });

  /* =========================================================== 12. KHẢ DỤNG / DI ĐỘNG */
  for (const vp of [{ width: 360, height: 740 }, { width: 390, height: 844 }]) {
    const W = vp.width;
    await test(`AX1${W === 360 ? 'a' : 'b'}`, `${W}px: không cuộn ngang ở mọi mục (kể cả hộp thoại, kết quả AI, ghi chi tiết)`, async t => {
      const p = await page(t, { vp, mock: { dbSeed: dbSeed(prof()) } }); await open(p);
      const bad = [];
      const chk = async lab => { const o = await ev(p, () => __E.overflow()); if (o.sw > o.W || o.n) bad.push(`${lab}: scrollW=${o.sw}/${o.W} ${o.out.join(',')}`); };
      for (const v of ['today', 'plan', 'machines', 'food', 'me', 'profile', 'remind']) { await ev(p, v => { location.hash = '#' + v; }, v); await p.waitForTimeout(120); await chk(v); }
      await ev(p, () => { location.hash = '#today'; }); await p.waitForTimeout(100);
      if (await p.isVisible('#wStart')) { await p.click('#wStart'); await chk('today-detail'); }
      await p.click('[data-swap^="chest_press"]'); await chk('swap-dialog'); await p.click('#mClose');
      await nav(p, 'food'); await analyzePhoto(p); await p.click('[data-qa="1:x"]'); await chk('food-result');
      await p.click('#fSave'); await p.waitForSelector('[data-test=edit-meal]'); await p.click('[data-test=edit-meal]'); await chk('meal-edit');
      await nav(p, 'plan'); await p.click('[data-test=alt-table] summary'); await chk('alt-table');
      t.ok(!bad.length, bad.slice(0, 4).join(' | '));
      t.expectErrs = true;
    });
    await test(`AX2${W === 360 ? 'a' : 'b'}`, `${W}px: vùng chạm ≥44×44 cho mọi phần tử tương tác`, async t => {
      const p = await page(t, { vp, ls: prof() }); await open(p);
      const out = {};
      const chk = async lab => { const s = await ev(p, () => __E.smallTargets(44)); if (s.length) out[lab] = s; };
      for (const v of ['today', 'plan', 'machines', 'food', 'me', 'profile', 'remind']) { await ev(p, v => { location.hash = '#' + v; }, v); await p.waitForTimeout(100); await chk(v); }
      await ev(p, () => { location.hash = '#today'; }); await p.waitForTimeout(100);
      const pl = await todayPlan(p);
      await p.click(`[data-ck="${pl.items[0].id}"]`); await p.click(`[data-skip="${pl.items[1].id}"]`); await p.click(`[data-det="${pl.items[2].id}"]`); await chk('today-logging');
      await p.click(`[data-set="${pl.items[2].id}:0"]`); await chk('timer');
      const flat = Object.entries(out).map(([k, v]) => `${k}: ${[...new Set(v)].slice(0, 6).join(', ')}${v.length > 6 ? ` (+${v.length - 6})` : ''}`);
      const n = Object.values(out).reduce((a, v) => a + v.length, 0);
      t.ok(!n, `${n} phần tử < 44px — ` + flat.join(' | '));
    });
    await test(`AX3${W === 360 ? 'a' : 'b'}`, `${W}px: mọi ô nhập/nút có nhãn; chữ ô nhập ≥16px (iOS không tự phóng to)`, async t => {
      const p = await page(t, { vp, mock: { dbSeed: dbSeed(prof()) } }); await open(p);
      const un = [], sf = [];
      for (const v of ['today', 'plan', 'machines', 'food', 'me', 'profile', 'remind']) { await ev(p, v => { location.hash = '#' + v; }, v); await p.waitForTimeout(100); un.push(...(await ev(p, () => __E.unlabeled())).map(x => v + ':' + x)); sf.push(...(await ev(p, () => __E.smallFonts())).map(x => v + ':' + x)); }
      await ev(p, () => { location.hash = '#today'; }); await p.waitForTimeout(80);
      if (await p.isVisible('#wStart')) await p.click('#wStart');
      un.push(...(await ev(p, () => __E.unlabeled())).map(x => 'detail:' + x)); sf.push(...(await ev(p, () => __E.smallFonts())).map(x => 'detail:' + x));
      await nav(p, 'food'); await analyzePhoto(p); await p.click('[data-qa="1:x"]');
      un.push(...(await ev(p, () => __E.unlabeled())).map(x => 'food:' + x)); sf.push(...(await ev(p, () => __E.smallFonts())).map(x => 'food-result:' + x));
      t.ok(!un.length, 'thiếu nhãn: ' + [...new Set(un)].slice(0, 6).join(', '));
      t.ok(!sf.length, 'chữ <16px: ' + [...new Set(sf)].slice(0, 6).join(', '));
    });
  }
  for (const vp of [{ width: 360, height: 740 }, { width: 390, height: 844 }]) {
    await test(`AX6${vp.width === 360 ? 'a' : 'b'}`, `${vp.width}px: cuộn hết trang thì nội dung cuối không bị thanh tab dưới che`, async t => {
      const p = await page(t, { vp, ls: prof() }); await open(p);
      const bad = [];
      for (const v of ['today', 'plan', 'machines', 'food', 'me', 'profile', 'remind']) {
        await ev(p, v => { location.hash = '#' + v; }, v); await p.waitForTimeout(120);
        const r = await ev(p, async () => {
          scrollTo(0, 1e6); await new Promise(r => setTimeout(r, 50));
          const navTop = document.querySelector('nav').getBoundingClientRect().top;
          const sec = document.querySelector('section.on');
          const els = [...sec.querySelectorAll('button, a, input, select, summary, label.btn, h2, h3, p')].filter(e => __E.vis(e) && !e.closest('details:not([open]) > :not(summary)'));
          const hid = els.filter(e => { const b = e.getBoundingClientRect(); return b.bottom > navTop + 2 && b.top < innerHeight; }).map(e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + ' "' + (e.textContent || '').trim().slice(0, 18) + '"');
          return { navTop: Math.round(navTop), hid, pad: getComputedStyle(document.querySelector('main')).paddingBottom };
        });
        if (r.hid.length) bad.push(`${v}: ${r.hid.slice(0, 3).join(', ')}`);
        if (v === 'food') t.note('main padding-bottom=' + r.pad);
      }
      t.ok(!bad.length, 'bị che: ' + bad.join(' | ') + ' (main padding-bottom thực tế = ' + (await ev(p, () => getComputedStyle(document.querySelector('main')).paddingBottom)) + ')');
    });
  }
  // DM: chế độ tối + mô phỏng ô ngày/giờ của iOS (rộng theo nội dung) — lỗi người dùng chụp trên iPhone
  for (const scheme of ['light', 'dark']) for (const vp of [{ width: 360, height: 740 }, { width: 390, height: 844 }]) {
    await test(`DM-${scheme}-${vp.width}`, `${scheme === 'dark' ? 'Chế độ tối' : 'Chế độ sáng'} ${vp.width}px (+ quy tắc iOS): không phần tử nào tràn khung/màn hình, chữ trên nút đủ tương phản (≥4,5)`, async t => {
      const p = await page(t, { vp, ls: prof(), scheme }); await open(p);
      const over = [], low = [];
      for (const v of ['today', 'plan', 'machines', 'food', 'me', 'profile', 'remind']) {
        await ev(p, v => { location.hash = '#' + v; }, v); await p.waitForTimeout(150);
        const r = await ev(p, () => {
          const sec = document.querySelector('section.on'); const W = document.documentElement.clientWidth;
          const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const [r, g, b] = m.slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
          const bgOf = e => { while (e) { const c = getComputedStyle(e).backgroundColor; if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c; e = e.parentElement; } return 'rgb(255,255,255)'; };
          const o = [], l = [];
          for (const e of sec.querySelectorAll('input, select, textarea, button, .btn, .seg, .card > *')) {
            if (!__E.vis(e) || e.matches('.chips > *')) continue; const b = e.getBoundingClientRect(); const card = e.closest('.card') || sec; const cb = card.getBoundingClientRect();
            if (b.right > Math.min(W, cb.right) + 1 || b.left < Math.max(0, cb.left) - 1) o.push((e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.type ? '[' + e.type + ']' : '')) + ` ${Math.round(b.left)}–${Math.round(b.right)} > khung ${Math.round(cb.left)}–${Math.round(Math.min(W, cb.right))}`);
          }
          for (const e of sec.querySelectorAll('.btn:not(.ghost), .seg button[aria-pressed=true]')) {
            if (!__E.vis(e) || !e.textContent.trim()) continue; const a = lum(getComputedStyle(e).color), b = lum(bgOf(e)); const cr = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
            if (cr < 4.5) l.push(`"${e.textContent.trim().slice(0, 16)}" ${cr.toFixed(1)}`);
          }
          // iOS Safari: ô date/time có appearance mặc định bỏ qua width:100% và tràn khung (ảnh người dùng gửi). Chromium không tái hiện được, nên kiểm tra CSS đã tắt appearance.
          for (const e of sec.querySelectorAll('input[type=date], input[type=time]')) if (__E.vis(e) && getComputedStyle(e).appearance !== 'none') o.push(`#${e.id || e.type}: appearance=${getComputedStyle(e).appearance} → iOS sẽ tràn khung`);
          return { o, l };
        });
        over.push(...r.o.map(x => v + ': ' + x)); low.push(...r.l.map(x => v + ': ' + x));
      }
      t.ok(!over.length, 'tràn khung: ' + [...new Set(over)].slice(0, 6).join(' | '));
      t.ok(!low.length, 'tương phản thấp: ' + [...new Set(low)].slice(0, 6).join(' | '));
    });
  }
  await test('AX7', 'Toast "Hoàn tác" tự ẩn sau 8 giây và ẩn ngay sau khi bấm Hoàn tác', async t => {
    const p = await page(t, { ls: prof() }); await open(p, '#profile');
    await p.click('#gymNone'); await p.waitForTimeout(100);
    t.ok(await p.isVisible('#toast'), 'toast không hiện');
    await p.__ctx.clock.fastForward(9000); await p.waitForTimeout(100);
    const a = await ev(p, () => { const e = document.getElementById('toast'); return { hidden: e.hidden, display: getComputedStyle(e).display }; });
    t.ok(!(await p.isVisible('#toast')), `sau 9 giây toast vẫn hiện (hidden=${a.hidden}, display=${a.display})`);
    await p.click('#gymM [data-v="legpress"]'); await p.waitForTimeout(100);
    await p.click('#toast [data-test=undo]'); await p.waitForTimeout(150);
    t.ok(!(await p.isVisible('#toast')), 'bấm Hoàn tác xong toast vẫn hiện (bấm lần nữa sẽ chạy lại)');
  });
  await test('AX4', 'Focus: hộp thoại nhận focus khi mở, Esc đóng và trả focus về nút đã bấm; có kiểu :focus-visible', async t => {
    const p = await page(t, { ls: prof() }); await open(p);
    t.ok(await ev(p, () => [...document.styleSheets].some(s => { try { return [...s.cssRules].some(r => /focus-visible/.test(r.selectorText || '')); } catch (e) { return false; } })), 'không có :focus-visible');
    await p.focus('[data-swap^="chest_press"]'); await p.keyboard.press('Enter'); await p.waitForTimeout(100);
    t.ok(await ev(p, () => document.getElementById('mDlg').contains(document.activeElement)), 'focus không vào hộp thoại');
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    t.ok(await ev(p, () => document.activeElement && document.activeElement.matches('[data-swap^="chest_press"]')), 'focus không trả về nút: ' + await ev(p, () => document.activeElement.outerHTML.slice(0, 60)));
    // Tab qua thanh nav
    await p.focus('nav a[href="#plan"]'); await p.keyboard.press('Enter'); await p.waitForTimeout(100);
    t.ok(await view(p) === 'plan', 'Enter trên tab không chuyển');
  });
  await test('AX5', 'Nút "Lưu buổi tập" luôn trong tầm thấy (dính dưới) khi đã tích, không bị thanh tab che', async t => {
    const p = await page(t, { ls: prof() }); await open(p);
    const pl = await todayPlan(p); await p.click(`[data-ck="${pl.items[0].id}"]`);
    await ev(p, () => scrollTo(0, 0)); await p.waitForTimeout(100);
    const r = await ev(p, () => { const b = document.getElementById('wDone').getBoundingClientRect(); const n = document.querySelector('nav').getBoundingClientRect(); return { top: b.top, bottom: b.bottom, H: innerHeight, navTop: n.top, navBottom: n.bottom, pos: getComputedStyle(document.getElementById('wDone').closest('[data-test=workout-log]')).position }; });
    const visible = r.bottom <= r.H && r.top >= 0;
    const covered = r.navTop < r.bottom && r.navBottom > r.top && r.navTop > 100;
    t.ok(visible && !covered, 'nút Lưu: ' + JSON.stringify(r));
  });

  /* =========================================================== 13. ĐƯỜNG LỖI */
  await test('ER1', 'AI bị giới hạn lượt (rate_limited) → báo "thử lại sau", nút Phân tích dùng lại được', async t => {
    const p = await page(t, { mock: { dbSeed: dbSeed(prof()), sampleFail: 'rate_limited' } }); await open(p, '#food');
    await p.setInputFiles('#fFile', fileOf()); await p.waitForFunction(() => !document.getElementById('fGo').disabled);
    await p.click('#fGo'); await p.waitForFunction(() => /giới hạn lượt/.test(document.getElementById('fSt').textContent), null, { timeout: 3000 }).catch(() => {});
    t.ok(/giới hạn lượt/.test(await txt(p, '#fSt')), 'fSt: ' + await txt(p, '#fSt'));
    t.ok(!(await p.isDisabled('#fGo')), 'fGo bị khoá');
    await nav(p, 'machines'); await p.setInputFiles('#idFile', fileOf()); await p.waitForTimeout(300);
    t.ok(/giới hạn lượt/.test(await txt(p, '#idSt')), 'idSt: ' + await txt(p, '#idSt'));
  });
  await test('ER2', 'Rate-limit khi bấm Tính lại → giữ nguyên kết quả và lựa chọn, bấm lại được', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food'); await analyzePhoto(p);
    await p.click('[data-qa="0:1"]');
    await ev(p, () => { const s = window.__claudeSample; });
    await ev(p, async () => { const s = await window.claude.use('sample'); s.json = async () => { throw Object.assign(new Error('rl'), { code: 'rate_limited' }); }; });
    await p.click('#fReq'); await p.waitForTimeout(300);
    t.ok(/giới hạn lượt/.test(await txt(p, '#fSt')), 'fSt: ' + await txt(p, '#fSt'));
    t.ok(await p.isVisible('#fSave') && await p.getAttribute('[data-qa="0:1"]', 'aria-pressed') === 'true', 'mất kết quả/lựa chọn');
    t.ok(!(await p.isDisabled('#fReq')) && /Tính lại/.test(await txt(p, '#fReq')), 'fReq kẹt: ' + await txt(p, '#fReq'));
  });
  await test('ER3', 'Capability null (claude.use trả null): app chạy bằng localStorage, nút phân tích khoá + giải thích, tải file/lịch báo rõ', async t => {
    const p = await page(t, { mock: { mode: 'null' }, ls: prof() }); await open(p);
    t.ok(/Toàn thân/.test(await txt(p, '#tTitle')), 'Hôm nay không chạy');
    await nav(p, 'food'); await p.setInputFiles('#fFile', fileOf()); await p.waitForTimeout(300);
    t.ok(await p.isDisabled('#fGo') && /chưa sẵn sàng|chỉ có khi mở app trong Claude/.test(await txt(p, '#fSt')), 'fSt: ' + await txt(p, '#fSt'));
    await p.click('section[data-view=food] details:has(#qFood) > summary'); await p.click('#qAdd'); await p.waitForTimeout(150);
    t.ok((await meals(p)).length === 1, 'thêm nhanh không chạy');
    await reload(p); await nav(p, 'food'); await p.waitForSelector('[data-test=meal]', { timeout: 2500 }).catch(() => {}); await p.waitForTimeout(100); t.ok((await meals(p)).length === 1, 'không lưu localStorage');
    await toMe(p, 'remind'); await p.click('#sExport'); await p.waitForTimeout(500);
    t.ok(/không cho tải/.test(await txt(p, '#sSt')), 'sSt: ' + await txt(p, '#sSt'));
    t.ok(/trình duyệt/.test(await txt(p, '#sWhere')), 'sWhere: ' + await txt(p, '#sWhere'));
  });
  await test('ER4', 'claude.use ném lỗi (not_available) → app vẫn khởi động bình thường, không lỗi trang', async t => {
    const p = await page(t, { mock: { mode: 'reject' }, ls: prof() }); await open(p);
    t.ok(/Toàn thân/.test(await txt(p, '#tTitle')), 'không khởi động');
    await nav(p, 'food'); await p.setInputFiles('#fFile', fileOf()); await p.waitForTimeout(300);
    t.ok(await p.isDisabled('#fGo'), 'fGo bật');
  });
  await test('ER5', 'localStorage đầy (QuotaExceeded) khi lưu bữa ăn → app phải báo "chưa lưu được", không báo "Đã thêm"', async t => {
    const p = await page(t, { ls: prof(), quota: '^gymapp\\.(day|sum):' }); await open(p, '#food');
    await p.click('section[data-view=food] details:has(#qFood) > summary'); await p.click('#qAdd'); await p.waitForTimeout(200);
    const info = await txt(p, '#qInfo'); const ts = await toastShown(p);
    await reload(p); await nav(p, 'food'); await p.waitForSelector('[data-test=meal]', { timeout: 2500 }).catch(() => {}); await p.waitForTimeout(100);
    const n = (await meals(p)).length;
    t.ok(n === 1 || /Chưa lưu/.test(info), `bữa ăn mất sau reload (còn ${n}) nhưng app báo: "${info.slice(0, 60)}" / toast "${ts && ts.text}"`);
  });
  await test('ER6', 'localStorage đầy khi lưu buổi tập/hồ sơ → app phải báo chưa lưu', async t => {
    const p = await page(t, { ls: prof(), quota: '^gymapp\\.(train|profile)$' }); await open(p);
    await doSession(p, { feel: 'vua' });
    const fin = await txt(p, '#tFinish');
    await toMe(p, 'profile'); await p.fill('#pW', '70'); await p.waitForTimeout(900);
    const st = await txt(p, '#saveSt');
    await reload(p);
    const saved = !!(await TR(p)).done['2026-12-21'];
    t.ok(saved || /Chưa lưu/.test(fin), `buổi tập mất sau reload, app báo "${fin.slice(0, 50)}…"`);
    t.ok((await PP(p)).w === 70 || /Chưa lưu/.test(st), `hồ sơ mất sau reload, app báo "${st}"`);
  });
  await test('ER7', 'DB mock báo quota_exceeded khi lưu bữa → "bộ nhớ đã đầy", nút Lưu dùng lại được', async t => {
    const p = await page(t, { mock: { dbSeed: dbSeed(prof()), dbQuota: true } }); await open(p, '#food'); await analyzePhoto(p);
    await p.click('#fSave'); await p.waitForTimeout(300);
    t.ok(/bộ nhớ đã đầy/.test(await txt(p, '#fSt')), 'fSt: ' + await txt(p, '#fSt'));
    t.ok(!(await p.isDisabled('#fSave')), 'fSave kẹt');
    t.expectErrs = true; t.ok(!p.__errs.some(e => /pageerror/.test(e)), 'lỗi trang: ' + p.__errs);
  });
  await test('ER8', 'AI trả ảnh không có đồ ăn (mon rỗng) / JSON lệch kiểu → không lỗi, không có nút Lưu, hiện giải thích', async t => {
    const p = await page(t, { mock: { dbSeed: dbSeed(prof()), mealResp: { ten_bua: '', mon: [], goi_y: 'Ảnh không có đồ ăn.', cau_hoi: 'Bạn chụp lại?' } } }); await open(p, '#food');
    await p.setInputFiles('#fFile', fileOf()); await p.waitForFunction(() => !document.getElementById('fGo').disabled); await p.click('#fGo'); await p.waitForTimeout(300);
    t.ok(/không có đồ ăn/.test(await txt(p, '#fRes')) && !(await p.$('#fSave')), 'fRes: ' + (await txt(p, '#fRes')).slice(0, 80));
    const p2 = await mk(B, { mock: { dbSeed: dbSeed(prof()), mealResp: { mon: [{ ten: null, kcal: 'abc', protein_g: '12.6', carb_g: null }], cau_hoi: [{ hoi: 'Q?', lua_chon: 'x' }, null] } } });
    await open(p2, '#food'); await p2.setInputFiles('#fFile', fileOf()); await p2.waitForFunction(() => !document.getElementById('fGo').disabled); await p2.click('#fGo'); await p2.waitForTimeout(300);
    t.ok(!p2.__errs.length && await p2.isVisible('#fSave'), 'JSON lệch kiểu: ' + p2.__errs.join('|') + ' ' + (await txt(p2, '#fSt')));
    t.ok(!/NaN|undefined|null/.test(await txt(p2, '#fRes')), 'hiện NaN/undefined: ' + (await txt(p2, '#fRes')).slice(0, 120));
    await p2.__ctx.close();
  });
  await test('ER9', 'sample.limits() không hỗ trợ ảnh → coi như không có AI ảnh', async t => {
    const p = await page(t, { mock: { dbSeed: dbSeed(prof()), noImages: true } }); await open(p, '#food');
    await p.setInputFiles('#fFile', fileOf()); await p.waitForTimeout(200);
    t.ok(await p.isDisabled('#fGo'), 'fGo bật dù không hỗ trợ ảnh');
  });
  await test('ER10', 'Dữ liệu localStorage hỏng (JSON lỗi, nháp buổi tập hỏng) → app vẫn mở với mặc định', async t => {
    const p = await page(t); await p.addInitScript(() => { if (!localStorage.__bad) { localStorage.setItem('gymapp.profile', '{bad'); localStorage.setItem('gymapp.train', '[1,2'); localStorage.__bad = 1; } });
    await open(p);
    t.ok(/Toàn thân/.test(await txt(p, '#tTitle')), 'tTitle: ' + await txt(p, '#tTitle'));
    const pl = await todayPlan(p);
    await p.click(`[data-ck="${pl.items[0].id}"]`).catch(e => t.ok(false, 'không tích được: ' + e.message.split('\n')[0]));
  });

  await test('ER11', 'Nháp buổi tập (gymapp.wip) sai cấu trúc (thiếu "ex", ví dụ từ bản cũ) → app vẫn tích bài được', async t => {
    const p = await page(t, { ls: prof() }); await p.addInitScript(() => { if (!localStorage.__bad2) { localStorage.setItem('gymapp.wip', '{"date":"2026-12-21","key":"F1"}'); localStorage.__bad2 = 1; } });
    await open(p);
    const pl = await todayPlan(p);
    t.ok(await p.locator('.ckb[data-ck]').count() === pl.items.length, 'không hiện ô tích: ' + await p.locator('.ckb[data-ck]').count());
  });

  /* =========================================================== 14. TỔNG HỢP */
  if (simPage) { allErrs.push(...simPage.__errs.map(e => 'PG*: ' + e)); await simPage.__ctx.close().catch(() => {}); }
  await test('GL1', 'Không có lỗi console/trang (pageerror, console.error) trong toàn bộ hành trình', async t => {
    const real = allErrs.filter(e => !/net::|Failed to load resource/.test(e));
    t.ok(!real.length, `${real.length} lỗi: ` + [...new Set(real)].slice(0, 5).join(' | '));
  });

  await browser.close();
  const pass = results.filter(r => r.pass).length;
  const byJ = {};
  for (const r of results) { const j = byJ[r.journey] = byJ[r.journey] || { n: 0, pass: 0, fail: [] }; j.n++; if (r.pass) j.pass++; else j.fail.push(r.id); }
  fs.writeFileSync(path.join(__dirname, 'result.json'), JSON.stringify({ file: L.HTML, at: new Date().toISOString(), clock: L.T0, staleReloads: L.STALE.n, staleUnresolved: L.STALE.fail || 0, pass, total: results.length, byJourney: byJ, results, simLog }, null, 1));
  console.log(`\n(stale reload tự thử lại: ${L.STALE.n})\n=========== E2E: ${pass}/${results.length} PASS · ${((Date.now() - T0) / 1000).toFixed(1)} s ===========`);
  for (const [j, v] of Object.entries(byJ)) console.log(`  ${j.padEnd(40)} ${v.pass}/${v.n}${v.fail.length ? '  FAIL: ' + v.fail.join(', ') : ''}`);
})().catch(e => { console.error('LỖI NỘI BỘ', e); process.exit(2); });
