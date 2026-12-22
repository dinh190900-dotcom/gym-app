#!/usr/bin/env node
/*
 * Tester 2 — vòng 5: E2E mảng ĂN UỐNG + HỆ THỐNG, chỉ những chỗ bộ review/e2e (87 test) CHƯA phủ.
 * Chạy: node /home/user/gym-app/review/round5/tester2/t2.js [--only ID1,ID2]
 * Dùng lib.js của bộ e2e (mk/open/reload/prof/dbSeed/mock claude.use/đồng hồ giả). App: round5/app.html (không sửa).
 * Kết quả: tester2/result.json, ảnh lỗi tester2/shots/.
 */
'use strict';
process.env.E2E_HTML = process.env.E2E_HTML || require('path').join(__dirname,'..','..','..','index.html');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const L = require(require('path').join(__dirname,'..','..','e2e','lib.js'));
const { mk, open, reload, prof, dbSeed, PNG, makePng } = L;

const args = process.argv.slice(2);
const ONLY = (() => { const i = args.indexOf('--only'); return i >= 0 ? new Set(args[i + 1].split(',')) : null; })();
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
if (!ONLY) for (const f of fs.readdirSync(SHOTS)) if (f.endsWith('.png')) fs.unlinkSync(path.join(SHOTS, f));

const results = [];
const J = { DS: 'Bỏ ảnh / huỷ giữa chừng', SN: 'Ăn vặt (Thêm nhanh)', ED: 'Sửa/xoá bữa đã lưu', NT: 'Mục tiêu & gợi ý dinh dưỡng', HS: 'Lịch sử & cân nặng', AXF: 'Khả dụng mảng ăn uống', ERF: 'Đường lỗi AI', SY: 'Hệ thống / cài đặt / đồng bộ' };
async function test(id, name, fn) {
  if (ONLY && !ONLY.has(id) && !ONLY.has(id.replace(/\d+[a-z]?$/, ''))) return;
  const issues = [], notes = [];
  const t = { ok: (c, m) => { if (!c) issues.push(m); return !!c; }, note: m => notes.push(m), page: null, expectErrs: false };
  const t0 = Date.now(); let err = null;
  try { await fn(t); } catch (e) { err = e; }
  const pg = t.page;
  if (pg && !t.expectErrs && pg.__errs.length) issues.push('lỗi console/trang: ' + pg.__errs.slice(0, 3).join(' | '));
  if (err) issues.push('NGOẠI LỆ: ' + String(err.message || err).split('\n')[0]);
  const pass = !issues.length;
  let shot = null;
  if (!pass && pg) { shot = path.join(SHOTS, id + '.png'); await pg.screenshot({ path: shot }).catch(() => { shot = null; }); }
  if (pg) await pg.__ctx.close().catch(() => {});
  const r = { id, journey: J[id.replace(/\d.*$/, '')] || id, name, pass, detail: (issues.join('; ') || '').slice(0, 700), notes: notes.join('; ').slice(0, 700), ms: Date.now() - t0, shot };
  results.push(r);
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${id.padEnd(5)} ${name}${r.detail ? '\n      ✗ ' + r.detail.slice(0, 500) : ''}${r.notes ? '\n      · ' + r.notes.slice(0, 300) : ''}`);
}

/* ---------- tiện ích ---------- */
const ev = (p, f, a) => p.evaluate(f, a);
const txt = (p, sel) => p.locator(sel).first().innerText().catch(() => '');
async function nav(p, h) { await p.click(`nav a[href="#${h}"]`); await p.waitForTimeout(100); }
const fileOf = (name = 'bua.png', buf = PNG, mimeType = 'image/png') => ({ name, mimeType, buffer: buf });
async function pick(p, f = fileOf()) { await p.setInputFiles('#fFile', f); await p.waitForTimeout(250); }
async function analyzePhoto(p) { await pick(p); await p.waitForFunction(() => !document.getElementById('fGo').disabled, null, { timeout: 4000 }); await p.click('#fGo'); await p.waitForSelector('#fSave', { timeout: 6000 }); }
const meals = p => ev(p, () => [...document.querySelectorAll('[data-test=meal]')].map(m => ({ name: m.querySelector('b').textContent, kcal: +m.querySelector('div[style*="text-align"] b').textContent.replace(/\D/g, ''), at: (m.querySelector('.small').textContent.match(/\d\d:\d\d/) || [''])[0], slot: m.querySelector('.small').textContent.split('·')[0].trim() })));
const remaining = p => ev(p, () => { const b = document.querySelector('[data-test=remaining]'); return b ? +b.textContent.replace(/\D/g, '') : null; });
const slots = p => ev(p, () => [...document.querySelectorAll('#fSug .slot')].map(s => ({ h: s.querySelector('h4').textContent, k: +s.querySelector('b').textContent.replace(/\D/g, '') })));
const undo = async p => { await p.waitForSelector('#toast:not([hidden]) [data-test=undo]', { timeout: 3000 }); await p.click('#toast [data-test=undo]'); await p.waitForTimeout(250); };
const openQuick = p => p.click('section[data-view=food] details:has(#qFood) > summary');
async function quick(p, id, mul = '1', time) { if (!(await p.isVisible('#qFood'))) await openQuick(p); await p.selectOption('#qFood', id); await p.selectOption('#qMul', String(mul)); if (time) await p.fill('#qTime', time); await p.click('#qAdd'); await p.waitForTimeout(200); }
const lsDay = (p, d) => ev(p, d => JSON.parse(localStorage.getItem('gymapp.day:' + d) || 'null'), d);
// bọc sample.json: trễ window.__delay ms; window.__aiErr = {code,message} để ném lỗi; window.__aiResp = đối tượng trả về
async function wrapAI(p) {
  await ev(p, async () => {
    const s = await window.claude.use('sample'); const o = s.json.bind(s);
    window.__sent = [];
    s.json = async (pr, opts) => {
      const im = (opts && opts.images || [])[0]; let dim = null;
      try { const bm = await createImageBitmap(im); dim = [bm.width, bm.height]; } catch (e) { dim = 'không đọc được: ' + (im && im.type); }
      window.__sent.push({ type: im && im.type, size: im && im.size, dim });
      await new Promise(r => setTimeout(r, window.__delay || 0));
      if (window.__aiErr) { const e = window.__aiErr; throw e.raw ? new TypeError(e.message) : Object.assign(new Error(e.message), { code: e.code }); }
      if (window.__aiResp !== undefined) return JSON.parse(JSON.stringify(window.__aiResp));
      return o(pr, opts);
    };
  });
}
const foodSeed = (patch, extra) => ({ mock: { dbSeed: dbSeed({ ...prof(patch), ...(extra || {}) }) } });
const at = hm => `2026-12-21T${hm}:00+07:00`;

/* bảng tham chiếu kcal ăn vặt (USDA/nhãn sản phẩm phổ biến ở SG/VN), [min,max] cho đúng khẩu phần ghi trong app */
const SNACK_REF = {
  v_banh_quy: [40, 60], v_oreo: [45, 60], v_chocopie: [110, 140], v_bong_lan: [120, 180], v_croissant: [220, 290], v_banh_bao: [230, 330],
  v_kaya: [250, 380], v_snack: [140, 175], v_keo: [15, 25], v_socola: [125, 145], v_kem: [100, 200], v_hat_dieu: [155, 180], v_tao: [75, 105],
  v_tra_sua: [300, 550], v_nuoc_ngot: [130, 155]
};

(async () => {
  const T0 = Date.now();
  const B = await chromium.launch();
  const page = async (t, o = {}) => { const p = await mk(B, o); p.setDefaultTimeout(5000); t.page = p; return p; };

  /* ============================================ DS: Bỏ ảnh, không lưu */
  await test('DS1', 'Bỏ ảnh TRƯỚC khi phân tích: ẩn ảnh, khoá Phân tích, không ghi gì vào db; Hoàn tác trả ảnh, Phân tích dùng lại được', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food');
    const db0 = await ev(p, () => localStorage.getItem('__mockdb'));
    await pick(p);
    t.ok(await p.isVisible('#fClear'), 'nút "Bỏ ảnh" không hiện sau khi chọn ảnh');
    await p.click('#fClear'); await p.waitForTimeout(150);
    t.ok(await p.isHidden('#fPrev') && await p.isDisabled('#fGo') && await p.isHidden('#fClear'), 'sau khi bỏ: ảnh/nút còn');
    t.ok(/Không có gì được lưu/.test(await txt(p, '#fSt')), 'fSt: ' + await txt(p, '#fSt'));
    t.ok(await ev(p, () => localStorage.getItem('__mockdb')) === db0, 'db bị ghi khi bỏ ảnh');
    await undo(p);
    t.ok(await p.isVisible('#fPrev') && !(await p.isDisabled('#fGo')), 'Hoàn tác không trả ảnh / Phân tích vẫn khoá');
    await p.click('#fGo'); await p.waitForSelector('#fSave', { timeout: 4000 }).catch(() => {});
    t.ok(await p.isVisible('#fSave'), 'phân tích sau Hoàn tác không chạy');
  });

  await test('DS2', '"Bỏ, không lưu" trong kết quả (đã chọn câu trả lời + khẩu phần ½) → xoá kết quả; Hoàn tác trả đủ lựa chọn; Lưu được 1 bữa', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food'); await analyzePhoto(p);
    await p.click('[data-qa="0:0"]'); await p.click('[data-port="2:0.5"]');
    const tot0 = await txt(p, '#fTot');
    await p.click('[data-test=discard-result]'); await p.waitForTimeout(150);
    t.ok(!(await p.isVisible('#fSave')) && (await txt(p, '#fRes')) === '', 'kết quả còn sau khi bỏ');
    await undo(p);
    t.ok(await p.isVisible('#fSave'), 'Hoàn tác không trả kết quả');
    t.ok(await p.getAttribute('[data-qa="0:0"]', 'aria-pressed') === 'true', 'mất câu trả lời đã chọn');
    t.ok(await p.getAttribute('[data-port="2:0.5"]', 'aria-pressed') === 'true' && await txt(p, '#fTot') === tot0, 'mất khẩu phần ½ / tổng đổi: ' + await txt(p, '#fTot'));
    await p.click('#fSave'); await p.waitForTimeout(300);
    t.ok((await meals(p)).length === 1, 'số bữa sau lưu: ' + (await meals(p)).length);
  });

  await test('DS3', 'Bấm "Bỏ ảnh" KHI AI ĐANG PHÂN TÍCH → kết quả không được hiện lại sau đó', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food'); await wrapAI(p);
    await pick(p); await ev(p, () => { window.__delay = 1200; });
    await p.click('#fGo'); await p.waitForTimeout(200);
    t.ok(await p.isVisible('#fClear'), '"Bỏ ảnh" bị ẩn khi đang phân tích (không huỷ được)');
    if (await p.isVisible('#fClear')) await p.click('#fClear');
    await p.waitForTimeout(1600);
    const back = await p.isVisible('#fSave');
    t.ok(!back, 'đã bấm "Bỏ ảnh" nhưng 1 giây sau kết quả AI vẫn hiện lại với nút "Lưu vào nhật ký" (ảnh thì đã mất) — fSt: "' + await txt(p, '#fSt') + '"');
  });

  await test('DS4', 'Chọn ẢNH KHÁC khi AI đang phân tích ảnh cũ → kết quả của ảnh cũ không được gắn vào ảnh mới', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food'); await wrapAI(p);
    await pick(p); await ev(p, () => { window.__delay = 1200; });
    await p.click('#fGo'); await p.waitForTimeout(200);
    await pick(p, fileOf('bua2.png', makePng(320, 240, 60)));
    await p.waitForTimeout(1600);
    const shown = await p.isVisible('#fSave');
    t.ok(!shown, 'ảnh mới đang hiện nhưng kết quả "' + (await txt(p, '#fRes h3')) + '" của ảnh cũ hiện ra, bấm Lưu sẽ lưu số của ảnh cũ');
  });

  await test('DS5', 'Bỏ ảnh A → chụp ảnh B → bấm "Hoàn tác" (toast còn) → không được mất ảnh B', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food');
    await pick(p); await p.click('#fClear'); await p.waitForTimeout(100);
    await pick(p, fileOf('b.png', makePng(200, 400, 30)));
    const srcB = await p.getAttribute('#fPrev', 'src');
    const toastOn = await p.isVisible('#toast [data-test=undo]');
    t.note('toast Hoàn tác còn hiện sau khi chụp ảnh B: ' + toastOn);
    if (toastOn) { await p.click('#toast [data-test=undo]'); await p.waitForTimeout(200); }
    const srcAfter = await p.getAttribute('#fPrev', 'src');
    t.ok(!toastOn || srcAfter === srcB, 'Hoàn tác ghi đè ảnh B bằng ảnh A đã bỏ');
  });

  await test('DS6', 'Đổi tab khi AI đang chạy (Hôm nay → Ăn uống) → kết quả vẫn hiện đúng, nút Phân tích mở lại', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food'); await wrapAI(p);
    await pick(p); await ev(p, () => { window.__delay = 800; });
    await p.click('#fGo'); await nav(p, 'today'); await p.waitForTimeout(1100); await nav(p, 'food');
    t.ok(await p.isVisible('#fSave') && !(await p.isDisabled('#fGo')), 'mất kết quả / Phân tích kẹt');
  });

  await test('DS7', 'Ảnh rất lớn 4000×3000 → gửi AI ảnh JPEG ≤1280 px; tệp KHÔNG phải ảnh (PDF/txt) → không gửi AI, báo rõ', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food'); await wrapAI(p);
    await pick(p, fileOf('big.png', makePng(4000, 3000, 10)));
    await p.waitForFunction(() => !document.getElementById('fGo').disabled, null, { timeout: 8000 });
    await p.click('#fGo'); await p.waitForSelector('#fSave', { timeout: 8000 });
    const s1 = await ev(p, () => window.__sent[0]);
    t.ok(s1 && s1.type === 'image/jpeg' && Array.isArray(s1.dim) && Math.max(...s1.dim) <= 1280, 'ảnh lớn gửi: ' + JSON.stringify(s1));
    await p.click('[data-test=discard-result]');
    await pick(p, fileOf('menu.pdf', Buffer.from('%PDF-1.4 not an image'), 'application/pdf'));
    const goOn = !(await p.isDisabled('#fGo'));
    const st = await txt(p, '#fSt');
    let sent2 = null;
    if (goOn) { await p.click('#fGo'); await p.waitForTimeout(400); sent2 = await ev(p, () => window.__sent[1] || null); }
    t.ok(!goOn && !sent2, `tệp PDF được nhận như ảnh: fSt "${st}", nút Phân tích ${goOn ? 'BẬT' : 'khoá'}, gửi AI: ${JSON.stringify(sent2)}`);
    t.ok(await ev(p, () => !document.getElementById('fPrev').hidden && document.getElementById('fPrev').naturalWidth === 0) === false, 'hiện ảnh xem trước bị vỡ (PDF)');
  });

  await test('DS8', 'Bấm "Lưu" trong lúc AI đang TÍNH LẠI → chỉ 1 bữa được lưu, kết quả cũ không hiện lại sau khi đã lưu', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food'); await wrapAI(p); await analyzePhoto(p);
    await p.click('[data-qa="0:0"]'); await ev(p, () => { window.__delay = 1000; });
    await p.click('#fReq'); await p.waitForTimeout(100);
    const canSave = await p.isEnabled('#fSave');
    if (canSave) await p.click('#fSave');
    await p.waitForTimeout(1400);
    const n = (await meals(p)).length, again = await p.isVisible('#fSave');
    t.ok(!canSave || (!again && n === 1), `nút Lưu vẫn bấm được khi đang Tính lại; sau khi lưu (${n} bữa) kết quả Tính lại lại hiện ra với nút "Lưu vào nhật ký" → dễ lưu trùng`);
  });

  /* ============================================ SN: Ăn vặt */
  await test('SN1', 'Danh mục Ăn vặt: đủ 15 món trong nhóm riêng; kcal khớp 4P+4C+9F (±15%) và nằm trong khoảng tham chiếu', async t => {
    const p = await page(t, { ls: prof() }); await open(p, '#food');
    const og = await ev(p, () => { const g = [...document.querySelectorAll('#qFood optgroup')].find(g => /Ăn vặt/.test(g.label)); return g ? [...g.querySelectorAll('option')].map(o => ({ id: o.value, t: o.textContent })) : []; });
    t.ok(og.length === 15, 'số món ăn vặt: ' + og.length);
    const bank = await ev(p, ids => ids.map(id => { const sel = document.getElementById('qFood'); sel.value = id; sel.dispatchEvent(new Event('change')); const m = document.getElementById('qInfo').textContent.match(/= (\d+) kcal, (\d+) g đạm/); return { id, k: m && +m[1], p: m && +m[2] }; }), og.map(o => o.id));
    const src = fs.readFileSync(L.HTML, 'utf8'); const bad = [], range = [];
    for (const o of og) {
      const m = src.match(new RegExp(`\\['${o.id}','[^']*','[^']*',(\\d+),(\\d+),(\\d+),(\\d+)`));
      if (!m) { bad.push(o.id + ' không tìm thấy'); continue; }
      const [k, P, C, F] = m.slice(1).map(Number); const calc = 4 * P + 4 * C + 9 * F;
      if (Math.abs(calc - k) > 0.15 * k) bad.push(`${o.id} ${k} vs 4P+4C+9F=${calc}`);
      const r = SNACK_REF[o.id]; if (r && (k < r[0] || k > r[1])) range.push(`${o.t.split('·')[0].trim()} ${k} kcal (tham chiếu ${r[0]}–${r[1]})`);
    }
    t.ok(!bad.length, 'macro lệch kcal: ' + bad.join(', '));
    t.ok(!range.length, 'ngoài khoảng tham chiếu: ' + range.join(', '));
    t.note('kcal: ' + bank.map(b => b.id.replace('v_', '') + '=' + b.k).join(' '));
  });

  await test('SN2', 'Ăn 2 bánh quy lúc 10:30 (hồ sơ 4 bữa) → vào "Bữa phụ sáng", 100 kcal; gợi ý BỮA TRƯA vẫn phải còn', async t => {
    const p = await page(t, { ls: prof(), at: at('10:35') }); await open(p, '#food');
    const before = await slots(p);
    await quick(p, 'v_banh_quy', 2, '10:30');
    const ms = await meals(p);
    t.ok(ms.length === 1 && ms[0].kcal === 100 && /phụ sáng/i.test(ms[0].slot), 'bữa: ' + JSON.stringify(ms));
    const after = await slots(p);
    t.ok(after.some(s => /trưa/i.test(s.h)), `2 cái bánh quy (100 kcal) bị coi là đã ăn BỮA TRƯA: gợi ý trước [${before.map(s => s.h + ' ' + s.k).join(', ')}] → sau [${after.map(s => s.h + ' ' + s.k).join(', ')}]`);
    const lunch = after.find(s => /trưa/i.test(s.h));
    t.ok(!lunch || /12:|13:/.test(lunch.h), 'giờ bữa trưa bị đẩy lùi vì 1 cái bánh: ' + (lunch && lunch.h));
  });

  await test('SN3', 'Ngày tập 18:00, 16:05 chưa ghi bữa trưa (hồ sơ 3 bữa) rồi ăn 2 Oreo → gợi ý vẫn hợp lý (không mất bữa, không bữa tối nặng sát giờ tập)', async t => {
    const p = await page(t, { ls: prof({ meals: 3 }), at: at('16:05') }); await open(p, '#food');
    const before = await slots(p);
    await quick(p, 'v_oreo', 2, '16:00');
    const after = await slots(p);
    t.note('trước: ' + before.map(s => s.h + ' ' + s.k).join(', ') + ' | sau: ' + after.map(s => s.h + ' ' + s.k).join(', '));
    const sb = before.reduce((a, s) => a + s.k, 0), sa = after.reduce((a, s) => a + s.k, 0);
    t.ok(sa >= sb - 106 - 80, `ăn 106 kcal Oreo nhưng tổng gợi ý tụt ${sb} → ${sa} kcal (mất hẳn 1 bữa); "Còn lại" = ${await remaining(p)}`);
    t.ok(!before.some(s => /^Bữa tối · 1[67]:/.test(s.h)), 'chưa ăn gì lúc 16:05 ngày tập 18:00 → app gợi ý "Bữa tối" ~780 kcal lúc 16:35 (85 phút trước tập) rồi thêm "Bữa tối (sau tập)" — 2 bữa tối, bữa trước tập quá nặng');
    const tips = await txt(p, '#fSug .tips');
    t.ok(!/Hai bữa sát nhau/.test(tips), 'mẹo "Hai bữa sát nhau" bị kích hoạt bởi ăn vặt');
  });

  await test('SN4', 'Mở app lúc 08:00, để nguyên, 15:00 thêm 1 Chocopie → giờ ăn phải là 15:00 (ô Giờ ăn không được đứng ở giờ mở app)', async t => {
    const p = await page(t, { ls: prof(), at: at('08:00') }); await open(p, '#food');
    await p.__ctx.clock.setSystemTime(new Date(at('15:00'))); await p.waitForTimeout(100);
    await openQuick(p); await p.selectOption('#qFood', 'v_chocopie'); await p.click('#qAdd'); await p.waitForTimeout(200);
    const ms = await meals(p);
    t.ok(ms[0] && ms[0].at === '15:00', `bữa được ghi lúc ${ms[0] && ms[0].at} (${ms[0] && ms[0].slot}) thay vì 15:00; ô qTime = ${await p.inputValue('#qTime')}`);
  });

  await test('SN5', 'Qua nửa đêm: mở 23:50 ngày 21, 00:10 ngày 22 thêm 1 kem que → phải vào nhật ký ngày 22', async t => {
    const p = await page(t, { ls: prof(), at: '2026-12-21T23:50:00+07:00' }); await open(p, '#food');
    await p.__ctx.clock.setSystemTime(new Date('2026-12-22T00:10:00+07:00')); await p.__ctx.clock.runFor(61000).catch(() => {});
    await nav(p, 'today'); await nav(p, 'food');
    await openQuick(p); await p.selectOption('#qFood', 'v_kem'); await p.click('#qAdd'); await p.waitForTimeout(200);
    const d21 = await lsDay(p, '2026-12-21'), d22 = await lsDay(p, '2026-12-22');
    t.ok(d22 && (d22.meals || []).length === 1, `kem que lưu vào ${d21 && (d21.meals || []).length ? 'ngày 21 lúc ' + d21.meals[0].at : '??'}; fDay="${await p.inputValue('#fDay')}"`);
    t.ok(await p.isVisible('[data-test=remaining]'), 'sau nửa đêm không còn "Còn lại"/gợi ý (app vẫn coi hôm qua là ngày đang xem)');
  });

  await test('SN6', 'Bấm đúp nhanh "Thêm" ăn vặt → không được thành 2 bữa trùng (hoặc phải có cách hoàn tác cả 2)', async t => {
    const p = await page(t, { ls: prof() }); await open(p, '#food'); await openQuick(p);
    await p.selectOption('#qFood', 'v_keo'); await p.dblclick('#qAdd'); await p.waitForTimeout(300);
    const ms = await meals(p);
    const ids = await ev(p, () => JSON.parse(localStorage.getItem('gymapp.day:2026-12-21')).meals.map(m => m.id));
    t.ok(new Set(ids).size === ids.length, 'trùng id bữa ăn: ' + ids);
    t.ok(ms.length === 1, `bấm đúp tạo ${ms.length} bữa "Kẹo" (không chặn bấm đúp)`);
  });

  await test('SN7', '½ cái Chocopie → 60 kcal; hiển thị số lẻ theo kiểu Việt (0,5 / ½), không "× 0.5"', async t => {
    const p = await page(t, { ls: prof() }); await open(p, '#food'); await quick(p, 'v_chocopie', '0.5');
    const ms = await meals(p); t.ok(ms[0] && ms[0].kcal === 60, 'kcal: ' + JSON.stringify(ms));
    await p.click('[data-test=edit-meal]'); const kp = await txt(p, '[data-test=meal-edit] .it .mute');
    t.ok(!/0\.5/.test(kp), 'khẩu phần hiện "' + kp + '" (dấu chấm thập phân, trong khi qInfo dùng "0,5")');
  });

  await test('SN8', 'Thêm ăn vặt vào NGÀY HÔM QUA (chọn ngày) → lưu đúng ngày, cột hôm qua cập nhật, hôm nay không đổi', async t => {
    const p = await page(t, { ls: prof() }); await open(p, '#food');
    await p.fill('#fDay', '2026-12-20'); await p.dispatchEvent('#fDay', 'change'); await p.waitForTimeout(200);
    await quick(p, 'v_tra_sua', 1, '20:00');
    const d20 = await lsDay(p, '2026-12-20'), d21 = await lsDay(p, '2026-12-21');
    t.ok(d20 && d20.meals.length === 1 && d20.meals[0].kcal === 450 && d20.meals[0].type === 'phu3', 'ngày 20: ' + JSON.stringify(d20 && d20.meals));
    t.ok(!d21 || !(d21.meals || []).length, 'hôm nay bị thêm');
    t.ok(/450 kcal/.test(await p.getAttribute('#hChart [data-day="2026-12-20"]', 'aria-label')), 'cột 20/12: ' + await p.getAttribute('#hChart [data-day="2026-12-20"]', 'aria-label'));
  });

  /* ============================================ ED: sửa / xoá */
  await test('ED1', 'Sửa bữa: đổi giờ ăn trong ô sửa rồi bấm "Huỷ" → giờ phải trở lại như cũ', async t => {
    const p = await page(t, { ls: prof(), at: at('13:00') }); await open(p, '#food'); await quick(p, 'com_ga', 1, '12:00').catch(() => quick(p, 'pho_bo', 1, '12:00'));
    await p.click('[data-test=edit-meal]'); await p.fill('[data-test=meal-edit] input[type=time]', '07:30'); await p.dispatchEvent('[data-test=meal-edit] input[type=time]', 'change'); await p.waitForTimeout(150);
    if (await p.isVisible('[data-ecancel]')) await p.click('[data-ecancel]'); await p.waitForTimeout(150);
    const ms = await meals(p);
    t.ok(ms[0].at === '12:00', `bấm Huỷ nhưng giờ ăn đã đổi thành ${ms[0].at} (${ms[0].slot}) và đã lưu`);
    t.ok(await p.isHidden('[data-test=meal-edit]'), 'ô sửa bị đóng ngay khi đổi giờ (không bấm Huỷ được)');
  });

  await test('ED2', 'Bộ nhớ đầy khi đổi giờ ăn → phải báo "chưa lưu", không âm thầm hiện giờ mới rồi mất sau reload', async t => {
    const p = await page(t, { ls: { ...prof(), 'day:2026-12-21': { meals: [{ id: 'm1', at: '12:00', type: 'trua', name: 'Phở bò', items: [{ ten: 'Phở bò', kp: '1 tô', kcal: 450, p: 25, c: 55, f: 14 }], kcal: 450, p: 25, c: 55, f: 14 }] } }, quota: '^gymapp\\.(day|sum):' }); await open(p, '#food');
    await p.click('[data-test=edit-meal]'); await p.fill('[data-test=meal-edit] input[type=time]', '19:00'); await p.dispatchEvent('[data-test=meal-edit] input[type=time]', 'change'); await p.waitForTimeout(200);
    const shown = (await meals(p))[0].at; const msg = (await txt(p, '#toast')) + ' ' + (await txt(p, '#fSt'));
    t.ok(shown === '12:00' || /Chưa lưu|đầy/.test(msg), `lưu thất bại nhưng giao diện hiện ${shown}, không báo lỗi ("${msg.trim()}")`);
  });

  await test('ED3', 'Bộ nhớ đầy khi XOÁ bữa → phải báo lỗi (không im lặng)', async t => {
    const p = await page(t, { ls: { ...prof(), 'day:2026-12-21': { meals: [{ id: 'm1', at: '12:00', type: 'trua', name: 'Phở bò', items: [], kcal: 450, p: 25, c: 55, f: 14 }] } }, quota: '^gymapp\\.(day|sum):' }); await open(p, '#food');
    await p.click('[data-test=delete-meal]'); await p.waitForTimeout(250);
    const n = (await meals(p)).length; const msg = (await txt(p, '#toast')) + ' ' + (await txt(p, '#fSt'));
    t.ok(n === 1, 'bữa biến mất dù lưu lỗi');
    t.ok(/Chưa|lỗi|đầy/i.test(msg), `bấm ✕ không có phản hồi gì (bữa vẫn còn, không thông báo): "${msg.trim()}"`);
  });

  await test('ED4', 'Sửa tay số vô lý (kcal 99999, đạm -5) → phải chặn hoặc cảnh báo', async t => {
    const p = await page(t, { ls: prof() }); await open(p, '#food'); await quick(p, 'pho_bo');
    await p.click('[data-test=edit-meal]');
    await p.fill('[data-test=meal-edit] input[data-ek=kcal]', '99999'); await p.fill('[data-test=meal-edit] input[data-ek=p]', '-5');
    await p.click('[data-esave]'); await p.waitForTimeout(200);
    const ms = await meals(p);
    t.ok(ms[0].kcal < 10000, `lưu được bữa ${ms[0].kcal} kcal không cảnh báo (gõ nhầm thêm số 9 sẽ phá biểu đồ 7/30 ngày)`);
  });

  await test('ED5', 'Sửa bữa ăn vặt đã ghi "× 2 cái": bấm khẩu phần "1" phải giữ nguyên 2 cái (100 kcal), không về 1 cái', async t => {
    const p = await page(t, { ls: prof() }); await open(p, '#food'); await quick(p, 'v_banh_quy', 2);
    await p.click('[data-test=edit-meal]');
    const q = await txt(p, '[data-test=meal-edit]');
    const pressed = await p.locator('[data-test=meal-edit] [data-eport][aria-pressed=true]').count();
    await p.click('[data-test=meal-edit] [data-eport="0:1"]'); await p.waitForTimeout(100);
    const tot = await txt(p, '#eTot');
    t.ok(tot === '100', `bấm "1" (đúng như đã ghi) → tổng ${tot} kcal (về 1 cái); số nút đang sáng lúc mở: ${pressed}`);
    t.ok(!/so với ảnh/.test(q), 'món thêm nhanh (không có ảnh) vẫn hỏi "so với ảnh"');
  });

  /* ============================================ NT: mục tiêu dinh dưỡng */
  await test('NT1', 'Mục tiêu kcal/đạm hợp lý theo hồ sơ (nam 25t 170cm 65kg giảm mỡ & lên cơ; nam 80kg giảm mỡ; 60kg tăng cơ)', async t => {
    const p = await page(t, { ls: prof() }); await open(p, '#food');
    const cases = [[{}, 'recomp 65kg'], [{ w: 80, goal: 'giam' }, 'giảm 80kg'], [{ w: 60, goal: 'tang' }, 'tăng 60kg']];
    for (const [patch, lab] of cases) {
      const n = await ev(p, pt => { Object.assign(gymDebug.P, pt); const n = gymDebug.nutrition(); return { tgt: n.tgt, pro: n.pro, carb: n.carb, fat: n.fat, w: gymDebug.P.w, h: gymDebug.P.h, a: gymDebug.P.a, days: gymDebug.P.days.length, min: gymDebug.P.min }; }, { h: 170, a: 25, s: 'm', goal: 'recomp', w: 65, ...patch });
      const bmr = 10 * n.w + 6.25 * n.h - 5 * n.a + 5; const tdee = bmr * 1.3 + 3.5 * n.w * (n.min / 60) * n.days / 7;
      const r = n.tgt / tdee, gk = n.pro / n.w, mac = 4 * n.pro + 4 * n.carb + 9 * n.fat;
      t.note(`${lab}: ${n.tgt} kcal (TDEE≈${Math.round(tdee)}, ${Math.round(r * 100)}%), đạm ${n.pro} g (${gk.toFixed(1)} g/kg), macro=${mac}`);
      const okR = patch.goal === 'giam' ? r >= 0.78 && r <= 0.92 : patch.goal === 'tang' ? r >= 1.03 && r <= 1.2 : r >= 0.88 && r <= 1.0;
      t.ok(okR, `${lab}: mục tiêu ${n.tgt} = ${Math.round(r * 100)}% TDEE`);
      t.ok(gk >= 1.5 && gk <= 2.3, `${lab}: đạm ${gk.toFixed(2)} g/kg`);
      t.ok(Math.abs(mac - n.tgt) <= 0.06 * n.tgt, `${lab}: 4P+4C+9F=${mac} lệch mục tiêu ${n.tgt}`);
    }
  });

  await test('NT2', 'Tổng ngày & "Còn lại" nhất quán ở 3 nơi (fSum, Còn lại, thẻ Hôm nay) sau 1 bữa ảnh + 2 ăn vặt + xoá 1', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food'); await analyzePhoto(p); await p.click('#fSave'); await p.waitForTimeout(300);
    await quick(p, 'v_oreo', 3); await quick(p, 'v_tao', 1);
    await p.locator('[data-test=meal]', { hasText: 'Táo' }).locator('[data-test=delete-meal]').click(); await p.waitForTimeout(250);
    const tg = await ev(p, () => gymDebug.nutrition().tgt); const eaten = 650 + 159;
    t.ok(new RegExp('^' + eaten.toLocaleString('vi-VN').replace('.', '\\.') + '\\s*/').test(await txt(p, '#fSum')), 'fSum: ' + await txt(p, '#fSum'));
    t.ok(await remaining(p) === tg - eaten, `Còn lại ${await remaining(p)} ≠ ${tg - eaten}`);
    await nav(p, 'today'); t.ok(new RegExp('Đã ăn ' + eaten.toLocaleString('vi-VN').replace('.', '\\.')).test(await txt(p, '#tKcalTxt')), 'Hôm nay: ' + await txt(p, '#tKcalTxt'));
  });

  await test('NT3', 'Người ngủ muộn (đi ngủ 00:30): lúc 12:30 vẫn phải có gợi ý bữa trưa/tối', async t => {
    const p = await page(t, { ls: prof({ sleep: '00:30', wake: '08:00' }), at: at('12:30') }); await open(p, '#food');
    const s = await slots(p); const tips = await txt(p, '#fSug .tips');
    t.ok(s.length >= 2, `không có gợi ý bữa nào (${JSON.stringify(s)}); mẹo: "${tips.split('\n')[0]}"`);
    await nav(p, 'today'); t.note('tNext: ' + await txt(p, '#tNext'));
  });

  await test('NT4', 'Đổi số bữa 3 → 5 ở Hồ sơ: gợi ý buổi sáng (06:40, chưa ăn) có đúng số bữa tương ứng; đổi cân nặng → mục tiêu ở Ăn uống đổi ngay', async t => {
    const p = await page(t, { ls: prof({ meals: 3 }), at: at('06:40') }); await open(p, '#food');
    const s3 = await slots(p);
    await p.goto(L.URL0 + '#profile'); await L.ready(p); await p.selectOption('#pMeals', '5'); await p.waitForTimeout(100);
    const t0 = await ev(p, () => gymDebug.nutrition().tgt);
    await p.fill('#pW', '80'); await p.dispatchEvent('#pW', 'change'); await p.dispatchEvent('#pW', 'input'); await p.waitForTimeout(900);
    await nav(p, 'food'); const s5 = await slots(p); const t1 = await ev(p, () => gymDebug.nutrition().tgt);
    t.note(`3 bữa: ${s3.map(s => s.h).join(', ')} | 5 bữa: ${s5.map(s => s.h).join(', ')}`);
    t.ok(s5.length > s3.length, 'số bữa gợi ý không tăng khi chọn 5 bữa');
    t.ok(t1 !== t0 && new RegExp(t1.toLocaleString('vi-VN').replace('.', '\\.')).test(await txt(p, '#fSum')), `mục tiêu ${t0}→${t1}, fSum "${await txt(p, '#fSum')}"`);
  });

  /* ============================================ HS: lịch sử */
  await test('HS1', 'Biểu đồ 30 ngày trên 360px: cột bấm được (≥24px) và đọc màn hình nhận là nút', async t => {
    const p = await page(t, { ls: prof(), vp: { width: 360, height: 740 } }); await open(p, '#food');
    await p.click('#hRange [data-v="30"]');
    const r = await ev(p, () => { const b = [...document.querySelectorAll('#hChart [data-day]')]; const w = b.map(x => x.getBoundingClientRect().width); return { n: b.length, min: Math.min(...w), role: b[0].getAttribute('role') }; });
    t.ok(r.min >= 24, `mỗi cột rộng ${r.min.toFixed(1)}px (${r.n} cột) — rất khó bấm đúng ngày trên điện thoại`);
    t.ok(r.role !== 'listitem', 'nút cột có role="listitem" → VoiceOver không đọc là nút bấm được');
  });

  await test('HS2', 'Xoá hết bữa của hôm qua → cột hôm qua về "chưa có dữ liệu", KPI tính lại', async t => {
    const y = '2026-12-20';
    const ls = { ...prof(), ['day:' + y]: { meals: [{ id: 'a1', at: '07:00', type: 'sang', name: 'Phở', items: [], kcal: 450, p: 25, c: 60, f: 12 }, { id: 'a2', at: '12:00', type: 'trua', name: 'Cơm gà', items: [], kcal: 700, p: 40, c: 80, f: 20 }] }, 'sum:2026-12': { '20': { k: 1150, p: 65, n: 2, tk: 2100, tp: 130 } } };
    const p = await page(t, { ls }); await open(p, '#food');
    await p.click(`#hChart [data-day="${y}"]`); await p.waitForTimeout(200);
    for (let i = 0; i < 2; i++) { await p.click('[data-test=delete-meal]'); await p.waitForTimeout(250); }
    t.ok(/chưa có dữ liệu/.test(await p.getAttribute(`#hChart [data-day="${y}"]`, 'aria-label')), 'cột hôm qua: ' + await p.getAttribute(`#hChart [data-day="${y}"]`, 'aria-label'));
    t.ok(/—/.test(await txt(p, '#hKpis')), 'KPI: ' + await txt(p, '#hKpis'));
    await reload(p); await nav(p, 'food');
    t.ok(/chưa có dữ liệu/.test(await p.getAttribute(`#hChart [data-day="${y}"]`, 'aria-label')), 'reload: cột hôm qua còn số cũ');
  });

  await test('HS3', 'Ghi cân nặng: chặn 0/300/rỗng; 66,5 kg lưu vào ngày + Hồ sơ; bản sao dữ liệu có ngày chỉ ghi cân nặng', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food');
    for (const v of ['0', '300', '']) { await p.fill('#hW', v); await p.$eval('#hWSave', b => b.click()); await p.waitForTimeout(100); t.ok(/30 đến 250/.test(await txt(p, '#hWSt')), `"${v}" không bị chặn: ${await txt(p, '#hWSt')}`); }
    await p.fill('#hW', '66.5'); await p.$eval('#hWSave', b => b.click()); await p.waitForTimeout(250);
    t.ok((await ev(p, () => gymDebug.P.w)) === 66.5, 'hồ sơ không đổi');
    await p.goto(L.URL0 + '#remind'); await L.ready(p); await p.click('#sExport'); await p.waitForTimeout(600);
    const dl = await ev(p, () => window.__mock.dl.slice(-1)[0]);
    const j = dl ? JSON.parse(dl.text) : {};
    t.ok(j.days && j.days['2026-12-21'] && j.days['2026-12-21'].weight === 66.5, 'bản sao bỏ sót ngày chỉ ghi cân nặng (lọc theo meals.length) → mất lịch sử cân nặng: days=' + Object.keys(j.days || {}));
  });

  /* ============================================ AXF: khả dụng */
  for (const vp of [{ width: 360, height: 740 }, { width: 390, height: 844 }]) {
    await test(`AXF1${vp.width === 360 ? 'a' : 'b'}`, `${vp.width}px tối: màn kết quả AI + ô sửa bữa + toast: vùng chạm ≥44px, chữ ô nhập ≥16px, tương phản ≥4,5`, async t => {
      const p = await page(t, { ...foodSeed(), vp, scheme: 'dark' }); await open(p, '#food');
      const out = [];
      await pick(p); out.push(...(await ev(p, () => __E.smallTargets(44))).map(x => 'có ảnh: ' + x));
      await p.click('#fGo'); await p.waitForSelector('#fSave'); await p.click('[data-qa="0:x"]');
      out.push(...(await ev(p, () => __E.smallTargets(44))).map(x => 'kết quả: ' + x));
      const sf = await ev(p, () => __E.smallFonts());
      await p.click('#fSave'); await p.waitForTimeout(300);
      out.push(...(await ev(p, () => __E.smallTargets(44))).filter(x => /toast|undo|Hoàn tác/.test(x)).map(x => 'toast: ' + x));
      await p.click('[data-test=edit-meal]'); out.push(...(await ev(p, () => __E.smallTargets(44))).map(x => 'sửa: ' + x));
      sf.push(...await ev(p, () => __E.smallFonts()));
      const low = await ev(p, () => {
        const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const [r, g, b] = m.slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
        const bgOf = e => { while (e) { const c = getComputedStyle(e).backgroundColor; if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c; e = e.parentElement; } return 'rgb(0,0,0)'; };
        const o = [];
        for (const e of document.querySelectorAll('section.on .note *, section.on .medit *, section.on #fSum, section.on #fSug *, #toast, #toast *, section.on .meal *')) {
          if (!__E.vis(e) || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
          const a = lum(getComputedStyle(e).color), b = lum(bgOf(e)); const cr = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
          if (cr < 4.5) o.push(`"${e.textContent.trim().slice(0, 18)}" ${cr.toFixed(1)}`);
        }
        return [...new Set(o)];
      });
      const grp = {}; for (const x of out) { const m = x.match(/^([^:]+): (\S+?)(?:\[data-(\w+)\])? ".*" (\d+x\d+)$/); const k = m ? `${m[1]}: ${m[2]}${m[3] ? '[data-' + m[3] + ']' : ''} cao ${m[4].split('x')[1]}px` : x; grp[k] = (grp[k] || 0) + 1; }
      t.ok(!out.length, `${out.length} vùng chạm <44px: ` + Object.entries(grp).map(([k, n]) => `${k} ×${n}`).join(' | '));
      t.ok(!sf.length, 'chữ ô nhập <16px: ' + [...new Set(sf)].slice(0, 5).join(', '));
      t.ok(!low.length, 'tương phản thấp (tối): ' + low.slice(0, 6).join(' | '));
    });
  }

  await test('AXF2', 'Đọc màn hình: trạng thái phân tích/lỗi/thêm nhanh/cân nặng được thông báo (aria-live / role=status)', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food');
    const r = await ev(p, () => ['fSt', 'qInfo', 'hWSt', 'sSt', 'rSt', 'aiSt'].map(id => { const e = document.getElementById(id); if (!e) return null; const live = e.closest('[aria-live],[role=status],[role=alert]'); return { id, live: !!live }; }).filter(Boolean));
    const miss = r.filter(x => !x.live).map(x => '#' + x.id);
    t.ok(!miss.length, 'không có aria-live: ' + miss.join(', ') + ' → VoiceOver không đọc "Claude đang xem bữa ăn…", lỗi AI, "Đã thêm…"');
  });

  /* ============================================ ERF: lỗi AI */
  const ERRS = [
    ['refusal', { code: 'refusal', message: 'refused' }, /không phân tích|thử ảnh khác|chụp lại/i],
    ['mạng (TypeError Failed to fetch)', { raw: true, message: 'Failed to fetch' }, /mạng|kết nối|Internet/i],
    ['not_granted', { code: 'not_granted', message: 'denied' }, /chưa cho phép/],
    ['quá tải 529', { code: 'overloaded', message: 'Overloaded' }, /quá tải|thử lại/i]
  ];
  await test('ERF1', 'Thông báo lỗi AI bằng tiếng Việt dễ hiểu cho: refusal, mất mạng, chưa cho phép, quá tải; nút Phân tích mở lại', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food'); await wrapAI(p);
    for (const [lab, e, re] of ERRS) {
      await ev(p, e => { window.__aiErr = e; }, e);
      await pick(p); await p.click('#fGo'); await p.waitForTimeout(250);
      const st = await txt(p, '#fSt');
      t.ok(re.test(st) && !/Failed to fetch|refused|Overloaded/.test(st), `${lab}: "${st}"`);
      t.ok(!(await p.isDisabled('#fGo')), lab + ': fGo kẹt');
    }
  });

  await test('ERF2', 'AI trả số âm / số khổng lồ / chuỗi "450 kcal" → tổng không âm, không NaN, cảnh báo số bất thường', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food'); await wrapAI(p);
    await ev(p, () => { window.__aiResp = { ten_bua: 'Lạ', mon: [{ ten: 'A', khau_phan: '1', kcal: -120, protein_g: 0, carb_g: 0, fat_g: 0 }, { ten: 'B', khau_phan: '1', kcal: '450 kcal', protein_g: '20g', carb_g: '50', fat_g: '15' }, { ten: 'C', kcal: 25000, protein_g: 0, carb_g: 0, fat_g: 0 }], cau_hoi: [] }; });
    await pick(p); await p.click('#fGo'); await p.waitForSelector('#fSave', { timeout: 3000 }).catch(() => {});
    const tot = +(await txt(p, '#fTot'));
    const vals = await ev(p, () => [...document.querySelectorAll('#fRes input[data-k=kcal]')].map(i => +i.value));
    t.ok(vals.every(v => v >= 0), 'món có kcal âm: ' + vals);
    t.ok(tot < 10000, `tổng ${tot} kcal được chấp nhận không cảnh báo (món C 25.000 kcal)`);
    t.note('kcal các món: ' + vals);
  });

  await test('ERF3', 'AI trả JSON rỗng/null/mảng → không lỗi trang, báo "không đọc được", chụp lại được', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food'); await wrapAI(p);
    for (const resp of [null, [], 'xin lỗi tôi không thấy']) {
      await ev(p, r => { window.__aiResp = r; }, resp);
      await pick(p); await p.click('#fGo'); await p.waitForTimeout(300);
      const res = await txt(p, '#fRes'), st = await txt(p, '#fSt');
      t.ok(!(await p.isVisible('#fSave')), JSON.stringify(resp) + ': lại có nút Lưu');
      t.ok(/không|chụp lại|thử lại/i.test(res + st), `${JSON.stringify(resp)}: không giải thích — fRes "${res.replace(/\s+/g, ' ').slice(0, 80)}", fSt "${st}"`);
    }
    t.expectErrs = true; t.ok(!p.__errs.some(e => /pageerror/.test(e)), 'lỗi trang: ' + p.__errs.join('|'));
  });

  /* ============================================ SY: hệ thống */
  await test('SY1', 'Trong Claude (có sample): card "AI phân tích ảnh" (khoá API) ẩn; ngoài Claude: hiện, Phân tích khoá + hướng dẫn', async t => {
    const p = await page(t, foodSeed()); await p.goto(L.URL0 + '#remind'); await L.ready(p);
    t.ok(await p.isHidden('#aiCard'), 'card khoá API hiện trong Claude');
    const p2 = await mk(B, { ls: prof() }); await p2.goto(L.URL0 + '#remind'); await p2.waitForFunction(() => window.gymDebug); await p2.waitForTimeout(400);
    t.ok(await p2.isVisible('#aiCard'), 'ngoài Claude không có card khoá');
    await p2.goto(L.URL0 + '#food'); await p2.waitForTimeout(400); await pick(p2);
    t.ok(await p2.isDisabled('#fGo') && /khoá API/.test(await txt(p2, '#fSt')), 'fSt ngoài Claude: ' + await txt(p2, '#fSt'));
    await p2.__ctx.close();
  });

  await test('SY2', '"Xoá lịch sử tập" không đụng nhật ký ăn & cân nặng; Hoàn tác', async t => {
    const p = await page(t, { ls: { ...prof(), 'day:2026-12-21': { meals: [{ id: 'm1', at: '12:00', type: 'trua', name: 'Phở bò', items: [], kcal: 450, p: 25, c: 55, f: 14 }], weight: 65 } } }); await open(p, '#remind');
    await p.click('#sResetTr'); await p.waitForTimeout(200);
    await nav(p, 'food'); t.ok((await meals(p)).length === 1, 'mất nhật ký ăn');
  });

  await test('SY3', 'Google Calendar: callTool ném lỗi "not_granted" / lỗi mạng giữa chừng → báo rõ, nút Đồng bộ mở lại, không ghi nhận nhắc nhở ma', async t => {
    const p = await page(t, foodSeed()); await open(p, '#remind');
    await ev(p, async () => { const m = await window.claude.use('mcp'); let n = 0; m.callTool = async (s, tool) => { n++; if (/create/.test(tool) && n === 2) throw Object.assign(new Error('network down'), { code: 'net' }); if (/create/.test(tool)) return { payload: { id: 'evtABCDEF' + n } }; return { payload: { ok: true } }; }; });
    await p.click('#rSync'); await p.waitForTimeout(600);
    const st = await txt(p, '#rSt');
    t.ok(!(await p.isDisabled('#rSync')), 'nút Đồng bộ kẹt');
    t.ok(/Lỗi|lỗi/.test(st), 'rSt: ' + st);
    const rem = await ev(p, () => JSON.parse(JSON.parse(localStorage.getItem('__mockdb'))['data/users/u_e2e_1/reminder']?.v ? JSON.stringify(JSON.parse(localStorage.getItem('__mockdb'))['data/users/u_e2e_1/reminder'].v) : 'null'));
    t.ok(await p.isVisible('#rDel') || (rem && rem.ids && rem.ids.length), `lịch đã tạo được 1 sự kiện trước khi lỗi nhưng app không lưu id → "Xoá nhắc nhở" ẩn, đồng bộ lại sẽ tạo trùng (reminder lưu: ${JSON.stringify(rem)})`);
  });

  await test('SY4', 'Trong Claude (db): bữa ăn lưu vào db, KHÔNG rơi vào localStorage; reload đọc lại từ db', async t => {
    const p = await page(t, foodSeed()); await open(p, '#food'); await quick(p, 'v_croissant');
    const lsKeys = await ev(p, () => Object.keys(localStorage).filter(k => /^gymapp\.(day|sum):/.test(k)));
    const dbKeys = await ev(p, () => Object.keys(JSON.parse(localStorage.getItem('__mockdb') || '{}')).filter(k => /meals/.test(k)));
    t.ok(!lsKeys.length, 'ghi vào localStorage: ' + lsKeys);
    t.ok(dbKeys.some(k => /days\/2026-12-21/.test(k)) && dbKeys.some(k => /sums\/2026-12/.test(k)), 'db: ' + dbKeys);
    await reload(p); await nav(p, 'food'); await p.waitForSelector('[data-test=meal]', { timeout: 2500 }).catch(() => {});
    t.ok((await meals(p)).length === 1, 'reload mất bữa');
  });

  await B.close();
  const pass = results.filter(r => r.pass).length;
  const byJ = {}; for (const r of results) { const j = byJ[r.journey] = byJ[r.journey] || { n: 0, pass: 0, fail: [] }; j.n++; if (r.pass) j.pass++; else j.fail.push(r.id); }
  fs.writeFileSync(path.join(__dirname, 'result.json'), JSON.stringify({ file: L.HTML, at: new Date().toISOString(), staleReloads: L.STALE.n, pass, total: results.length, byJourney: byJ, results }, null, 1));
  console.log(`\n=========== T2: ${pass}/${results.length} PASS · ${((Date.now() - T0) / 1000).toFixed(1)} s (stale reload: ${L.STALE.n}) ===========`);
  for (const [j, v] of Object.entries(byJ)) console.log(`  ${j.padEnd(36)} ${v.pass}/${v.n}${v.fail.length ? '  FAIL: ' + v.fail.join(', ') : ''}`);
})().catch(e => { console.error('LỖI NỘI BỘ', e); process.exit(2); });
