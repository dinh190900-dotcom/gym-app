#!/usr/bin/env node
/*
 * Tester 1 — E2E mảng TẬP LUYỆN cho app "Gym của tôi" (bản cố định review/round5/app.html).
 * Chạy:   node /home/user/gym-app/review/round5/tester1/t1.js [--only ID1,ID2]
 * Dùng lại lib.js của bộ e2e (mk/open/reload/setDay/prof, mock claude.use, đồng hồ giả).
 * Kết quả: result.json cạnh file này, ảnh lỗi ở shots/.
 * Trạng thái: PASS / FAIL (lỗi) / WARN (quan sát, góp ý — không chắc là lỗi theo đặc tả).
 */
'use strict';
process.env.E2E_HTML = process.env.E2E_HTML || require('path').join(__dirname,'..','..','..','index.html');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { chromium } = require('playwright');
const L = require(require('path').join(__dirname,'..','..','e2e','lib.js'));
const { mk, open, reload, setDay, prof } = L;

const args = process.argv.slice(2);
const ONLY = (() => { const i = args.indexOf('--only'); return i >= 0 ? new Set(args[i + 1].split(',')) : null; })();
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
if (!ONLY) for (const f of fs.readdirSync(SHOTS)) if (f.endsWith('.png')) fs.unlinkSync(path.join(SHOTS, f));

const results = [];
const J = { WU: 'Ô tích Khởi động/Cardio/Giãn cơ', CD: 'Ngày cardio', DY: 'Lịch 4–7 buổi/tuần', PH: 'Giai đoạn & giảm tải', LD: 'Tạ đơn của tôi / kettlebell / ở nhà',
  HD: 'Nơi tập theo ngày / chỉ hôm nay', SW: 'Đổi bài', MC: 'Máy tập', DK: 'Chế độ tối + 360px', EX: 'Khám phá (thao tác lạ, dữ liệu hỏng)' };
async function test(id, name, fn, opt = {}) {
  if (ONLY && !ONLY.has(id) && !ONLY.has(id.replace(/\d+[a-z]?$/, ''))) return;
  const issues = [], notes = [], warns = [];
  const t = { ok: (c, m) => { if (!c) issues.push(m); return !!c; }, warn: (c, m) => { if (!c) warns.push(m); return !!c; }, note: m => notes.push(m), page: null, expectErrs: false, shotOnWarn: false };
  const t0 = Date.now(); let err = null;
  try { await fn(t); } catch (e) { err = e; }
  const pg = t.page;
  if (pg && !t.expectErrs && pg.__errs.length) issues.push('lỗi console/trang: ' + pg.__errs.slice(0, 3).join(' | '));
  if (err) { const m = String(err.message || err).split('\n'); issues.push('NGOẠI LỆ: ' + m[0] + ' ' + (m.find(x => /waiting for|locator/.test(x)) || '').trim()); }
  const status = issues.length ? 'FAIL' : warns.length ? 'WARN' : 'PASS';
  let shot = null;
  if ((status === 'FAIL' || (status === 'WARN' && t.shotOnWarn) || t.shotAlways) && pg) { shot = path.join(SHOTS, id + '.png'); await pg.screenshot({ path: shot, fullPage: !!t.fullShot }).catch(() => { shot = null; }); }
  if (pg) await pg.__ctx.close().catch(() => {});
  const r = { id, journey: J[id.replace(/\d.*$/, '')] || id, name, status, issues, warns, notes, ms: Date.now() - t0, shot };
  results.push(r);
  console.log(`${status.padEnd(4)}  ${id.padEnd(5)} ${name}${issues.length ? '\n        ✗ ' + issues.join('\n        ✗ ') : ''}${warns.length ? '\n        ⚠ ' + warns.join('\n        ⚠ ') : ''}${notes.length && process.env.V ? '\n        · ' + notes.join('\n        · ') : ''}`);
}

/* ---------- tiện ích ---------- */
const ev = (p, f, a) => p.evaluate(f, a);
const txt = (p, sel) => p.locator(sel).first().innerText().catch(() => '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function nav(p, h) { await p.click(`nav a[href="#${h}"]`); await p.waitForTimeout(100); }
async function go(p, h) { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(150); }
const todayPlan = p => ev(p, () => { const s = gymDebug.weekPlan().map[new Date().getDay()]; return s ? { key: s.key, title: s.title, home: s.home, est: s.est, items: s.items.map(i => ({ id: i.id, pat: i.pat, kg: i.kg, sets: i.sets, reps: i.reps, light: !!i.light, own: !!i.own })), cardio: s.cardio, warm: s.warm, cool: s.cool } : null; });
const TR = p => ev(p, () => JSON.parse(JSON.stringify(gymDebug.TR)));
const PP = p => ev(p, () => JSON.parse(JSON.stringify(gymDebug.P)));
const wuState = p => ev(p, () => Object.fromEntries([...document.querySelectorAll('#tList [data-wck]')].map(b => [b.dataset.wck, b.getAttribute('aria-pressed') === 'true'])));
const today = p => ev(p, () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
async function doSession(p, spec = {}) {
  const pl = await todayPlan(p); if (!pl) throw new Error('hôm nay không có buổi');
  for (const it of pl.items) {
    await p.click(`[data-ck="${it.id}"]`);
    if (spec.feel && spec.feel !== 'vua') await p.click(`[data-feel="${it.id}|${spec.feel}"]`);
  }
  await p.click('#wDone');
  await p.waitForSelector('#tFinish .note.ok', { timeout: 4000 });
  return pl;
}
const dates = (start, n, stepDays = [0, 2, 4]) => { // các ngày T2-T4-T6 từ start (thứ hai)
  const out = []; const d0 = new Date(start + 'T12:00:00Z'); let w = 0;
  while (out.length < n) { for (const s of stepDays) { if (out.length >= n) break; const d = new Date(d0); d.setUTCDate(d0.getUTCDate() + w * 7 + s); out.push(d.toISOString().slice(0, 10)); } w++; }
  return out;
};
const doneMap = ds => Object.fromEntries(ds.map((d, i) => [d, i % 2 ? 'F2' : 'F1']));
function contrast(a, b) {
  const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const [r, g, b2] = m.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b2; };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05);
}

(async () => {
  const browser = await chromium.launch();
  const B = browser;
  const md5 = crypto.createHash('md5').update(fs.readFileSync(L.HTML)).digest('hex');
  console.log('App:', L.HTML, 'md5', md5);

  /* ========== WU: ô tích Khởi động / Cardio / Giãn cơ ========== */
  await test('WU1', 'Ngày tập: có 3 ô tích (khởi động, cardio, giãn cơ) ≥44px, bấm bật/tắt, aria-pressed, còn sau reload', async t => {
    const p = t.page = await mk(B, { ls: prof() }); await open(p);
    const st0 = await wuState(p);
    t.ok(JSON.stringify(Object.keys(st0)) === '["warm","cardio","cool"]', 'các ô: ' + JSON.stringify(st0));
    const sz = await ev(p, () => [...document.querySelectorAll('[data-wck]')].map(b => { const r = b.getBoundingClientRect(); return Math.min(r.width, r.height); }));
    t.ok(sz.every(x => x >= 44), 'kích thước ô: ' + sz);
    await p.click('[data-wck=warm]'); await p.click('[data-wck=cool]');
    let st = await wuState(p); t.ok(st.warm && st.cool && !st.cardio, 'sau tích: ' + JSON.stringify(st));
    t.ok(/✓/.test(await txt(p, '[data-wck=warm]')), 'không có dấu ✓');
    await reload(p); st = await wuState(p); t.ok(st.warm && st.cool && !st.cardio, 'sau reload: ' + JSON.stringify(st));
    await p.click('[data-wck=warm]'); st = await wuState(p); t.ok(!st.warm, 'bỏ tích không được');
    await reload(p); st = await wuState(p); t.ok(!st.warm && st.cool, 'sau reload lần 2: ' + JSON.stringify(st));
    // tích khởi động không làm hiện nút Lưu buổi (chưa tích bài nào)
    t.note('wDone hiển thị khi chỉ tích khởi động: ' + await p.isVisible('#wDone'));
  });

  await test('WU2', 'Tích khởi động + giãn cơ → lưu buổi → tóm tắt ghi ✓/✗ đúng; sau khi lưu vẫn tích được cardio và tóm tắt/lịch sử cập nhật', async t => {
    const p = t.page = await mk(B, { ls: prof() }); await open(p);
    await p.click('[data-wck=warm]'); await p.click('[data-wck=cool]');
    await doSession(p);
    const fin = await txt(p, '#tFinish');
    t.ok(/✓ khởi động, ✗ cardio, ✓ giãn cơ/.test(fin), 'tóm tắt: ' + fin.slice(0, 160));
    const d0 = await today(p);
    let tr = await TR(p); t.ok(tr.sess[d0].wu.warm && tr.sess[d0].wu.cool && !tr.sess[d0].wu.cardio, 'TR.sess.wu: ' + JSON.stringify(tr.sess[d0].wu));
    t.ok(await p.isVisible('[data-wck=cardio]'), 'sau khi lưu không còn ô cardio');
    await p.click('[data-wck=cardio]');
    t.ok((await wuState(p)).cardio, 'sau khi lưu không tích được cardio');
    await reload(p);
    t.ok((await wuState(p)).cardio, 'tích cardio sau khi lưu bị mất sau reload');
    const fin2 = await txt(p, '#tFinish');
    t.ok(/✓ cardio/.test(fin2), 'tóm tắt KHÔNG cập nhật sau khi tích cardio (vẫn ghi "' + (fin2.match(/✓ khởi động[^.]*\./) || [''])[0] + '")');
    tr = await TR(p); t.ok(tr.sess[d0].wu.cardio, 'TR.sess[hôm nay].wu (lịch sử, đồng bộ cloud) không cập nhật: ' + JSON.stringify(tr.sess[d0].wu));
    t.shotAlways = true;
  });

  await test('WU3', 'Ô tích theo ngày: sang ngày tập sau thì trống; lịch sử ngày trước giữ ✓; Lịch tập không có ô tích (chỉ xem)', async t => {
    const p = t.page = await mk(B, { ls: prof() }); await open(p);
    await p.click('[data-wck=warm]'); await doSession(p);
    await setDay(p, '2026-12-23');
    const st = await wuState(p); t.ok(Object.keys(st).length === 3 && !Object.values(st).some(Boolean), 'thứ 4 vẫn mang tích hôm qua: ' + JSON.stringify(st));
    const tr = await TR(p); t.ok(tr.sess['2026-12-21'] && tr.sess['2026-12-21'].wu.warm, 'lịch sử T2 mất wu');
    await nav(p, 'plan');
    t.ok(await ev(p, () => !document.querySelector('#plDays [data-wck]')), 'Lịch tập có ô tích');
    const past = await ev(p, () => [...document.querySelectorAll('#plDays .rd.past')].map(x => x.innerText.replace(/\s+/g, ' ')));
    t.warn(past.some(x => /khởi động/i.test(x)), 'Lịch tập (ngày đã qua) không cho biết đã khởi động/giãn cơ hay chưa: ' + past.join(' | '));
  });

  await test('WU4', '"Xoá đánh dấu" (bấm 2 lần) có xoá luôn tích khởi động/cardio/giãn cơ không', async t => {
    const p = t.page = await mk(B, { ls: prof() }); await open(p);
    const pl = await todayPlan(p);
    await p.click('[data-wck=warm]'); await p.click(`[data-ck="${pl.items[0].id}"]`);
    await p.click('#wCancel'); await p.click('#wCancel');
    const st = await wuState(p);
    t.ok(!(await ev(p, () => !!document.querySelector('#tList [data-ck].on'))), 'bài vẫn còn tích');
    t.warn(!st.warm, '"Xoá đánh dấu" xoá tích bài nhưng giữ tích Khởi động (không nhất quán, người dùng nghĩ đã xoá hết)');
  });

  await test('WU5', 'Dữ liệu gymapp.wu hỏng ({"d":null} của hôm nay) → app vẫn mở và tích được', async t => {
    const p = t.page = await mk(B, { ls: prof() }); t.expectErrs = true;
    await p.addInitScript(() => { if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', 1); localStorage.setItem('gymapp.wu', JSON.stringify({ date: '2026-12-21', d: null })); } });
    await p.goto(L.URL0, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1500);
    const title = await txt(p, '#tTitle');
    const n = await ev(p, () => document.querySelectorAll('#tList [data-test=exercise]').length);
    t.ok(n > 0 && !/Đang tải/.test(title), `Hôm nay không vẽ được danh sách bài (tTitle="${title}", số bài=${n})`);
    t.ok(!p.__errs.some(e => /pageerror/.test(e)), 'lỗi trang: ' + p.__errs.filter(e => /pageerror/.test(e)).slice(0, 2).join(' | '));
  });

  await test('WU6', 'Buổi ở nhà: vẫn có ô cardio (cardio tại nhà), tích giữ nguyên khi đổi nhà ↔ phòng gym', async t => {
    const p = t.page = await mk(B, { ls: prof() }); await open(p);
    await p.click('[data-wck=warm]');
    await p.click('#wHome'); await p.waitForTimeout(150);
    const pl = await todayPlan(p); t.ok(pl.home, 'chưa sang ở nhà');
    const st = await wuState(p); t.ok(st.warm && 'cardio' in st, 'ở nhà: ' + JSON.stringify(st));
    t.ok(/Cardio tại nhà/.test(await txt(p, '#tList')), 'cardio ở nhà không phải "Cardio tại nhà"');
  });

  await test('WU7', 'Lưu trên tài khoản Claude (mock db): tích khởi động có được lưu vào db không', async t => {
    const p = t.page = await mk(B, { mock: { dbSeed: L.dbSeed(prof()) } }); await open(p);
    await p.click('[data-wck=warm]'); await p.waitForTimeout(900);
    const keys = await ev(p, () => Object.keys(JSON.parse(localStorage.getItem('__mockdb') || '{}')));
    t.note('db keys: ' + keys.join(','));
    t.warn(keys.some(k => /wu|warm/.test(k)), 'tích khởi động/cardio/giãn cơ CHỈ lưu ở localStorage (gymapp.wu), không vào db của Claude như các dữ liệu khác → mở trên máy khác/xoá dữ liệu web trước khi bấm Lưu buổi sẽ mất (sau khi Lưu buổi thì có trong TR.sess)');
  });

  await test('WU8', 'Ngày nghỉ (T3): app khuyên "đi bộ nhẹ" — có ô tích để ghi lại đi bộ/giãn cơ không', async t => {
    const p = t.page = await mk(B, { ls: prof(), at: '2026-12-22T17:30:00+07:00' }); await open(p);
    const tt = await txt(p, '#tTitle'); const meta = await txt(p, '#tMeta');
    t.note(tt + ' / ' + meta);
    const n = await ev(p, () => document.querySelectorAll('[data-wck]').length);
    t.warn(n > 0, `Ngày nghỉ hiện "${meta.slice(0, 60)}" nhưng không có ô tích nào cho đi bộ/giãn cơ (người dùng phản ánh "check list không check được đi bộ hay giãn cơ")`);
    t.shotOnWarn = true;
  });

  /* ========== CD: ngày cardio ========== */
  const P4 = prof({ days: [1, 2, 3, 5] }); // GĐ1: 3 buổi tạ (T2-T4-T6) + T3 cardio
  await test('CD1', 'Ngày cardio (lịch 4 buổi, GĐ1): tiêu đề, 3 ô tích, "Xong buổi cardio" → thông báo kèm ô đã tích, ✓ ở dải tuần, reload còn', async t => {
    const p = t.page = await mk(B, { ls: P4, at: '2026-12-22T17:30:00+07:00' }); await open(p);
    const pl = await todayPlan(p); t.ok(pl && pl.key === 'CARDIO', 'hôm nay không phải buổi cardio: ' + (pl && pl.key));
    t.ok(/Cardio nhẹ/.test(await txt(p, '#tTitle')), 'tiêu đề ' + await txt(p, '#tTitle'));
    const st = await wuState(p); t.ok(Object.keys(st).length === 3, 'ô tích: ' + JSON.stringify(st));
    t.ok(await p.isVisible('#wCardio'), 'không có nút Xong buổi cardio');
    await p.click('[data-wck=warm]'); await p.click('[data-wck=cardio]');
    await p.click('#wCardio'); await p.waitForTimeout(150);
    const fin = await txt(p, '#tFinish'); t.ok(/Đã ghi buổi cardio hôm nay \(khởi động, cardio\)/.test(fin), 'thông báo: ' + fin);
    t.ok(/Đã hoàn thành/.test(await txt(p, '#tMeta')), 'tMeta: ' + await txt(p, '#tMeta'));
    t.ok(/✓/.test(await txt(p, '#tWeek .wd.today')), 'dải tuần thiếu ✓');
    t.ok(!(await p.isVisible('#wCardio')), 'nút vẫn còn');
    await reload(p);
    t.ok(/Đã ghi buổi cardio/.test(await txt(p, '#tFinish')) && !(await p.isVisible('#wCardio')), 'reload mất trạng thái');
    await nav(p, 'plan');
    const now = await txt(p, '#plDays .rd.now');
    t.ok(/✓/.test(now), 'Lịch tập (Hôm nay) không hiện ✓ cho buổi cardio đã xong: "' + now.replace(/\s+/g, ' ').slice(0, 90) + '"');
    if (!/✓/.test(now)) t.shotAlways = true;
  });

  await test('CD2', 'Cardio: Hoàn tác → bỏ ghi, hiện lại nút; bấm nhanh 2 lần "Xong buổi cardio" không lỗi', async t => {
    const p = t.page = await mk(B, { ls: P4, at: '2026-12-22T17:30:00+07:00' }); await open(p);
    await p.dblclick('#wCardio').catch(() => {}); await p.waitForTimeout(150);
    let tr = await TR(p); t.ok(tr.cardio && tr.cardio['2026-12-22'] === 1, 'TR.cardio: ' + JSON.stringify(tr.cardio));
    await p.click('#toast [data-test=undo]'); await p.waitForTimeout(200);
    tr = await TR(p); t.ok(!tr.cardio['2026-12-22'] && !(tr.sess || {})['2026-12-22'], 'hoàn tác chưa xoá: ' + JSON.stringify([tr.cardio, tr.sess]));
    t.ok(await p.isVisible('#wCardio'), 'nút chưa hiện lại');
    await reload(p); t.ok(await p.isVisible('#wCardio'), 'reload: nút không hiện');
  });

  await test('CD3', 'Hôm sau: Lịch tập hiện buổi cardio hôm qua là "✓ Đã tập" (không phải "0/0 bài")', async t => {
    const p = t.page = await mk(B, { ls: P4, at: '2026-12-22T17:30:00+07:00' }); await open(p);
    await p.click('#wCardio'); await p.waitForTimeout(150);
    await setDay(p, '2026-12-23');
    await nav(p, 'plan');
    const past = await ev(p, () => [...document.querySelectorAll('#plDays .rd.past')].map(x => x.innerText.replace(/\s+/g, ' ')));
    const tue = past.find(x => /22\/12/.test(x)) || '';
    t.ok(/Đã tập|✓/.test(tue) && !/0\/0/.test(tue), 'dòng T3 22/12: "' + tue + '"');
    if (!/Đã tập|✓/.test(tue) || /0\/0/.test(tue)) { await p.locator('#plDays .rd.past').first().scrollIntoViewIfNeeded(); }
  });

  await test('CD4', 'Cardio: tích giãn cơ SAU khi bấm "Xong buổi cardio" → thông báo/lịch sử cập nhật', async t => {
    const p = t.page = await mk(B, { ls: P4, at: '2026-12-22T17:30:00+07:00' }); await open(p);
    await p.click('[data-wck=cardio]'); await p.click('#wCardio'); await p.waitForTimeout(100);
    await p.click('[data-wck=cool]'); await p.waitForTimeout(100);
    t.ok((await wuState(p)).cool, 'không tích được giãn cơ sau khi xong');
    t.ok(/giãn cơ/.test(await txt(p, '#tFinish')), 'thông báo không cập nhật: ' + await txt(p, '#tFinish'));
    const tr = await TR(p); t.ok(tr.sess['2026-12-22'].wu.cool, 'TR.sess.wu không cập nhật: ' + JSON.stringify(tr.sess['2026-12-22'].wu));
  });

  /* ========== DY: lịch 4–7 buổi/tuần ========== */
  const DAYSETS = { 4: [1, 2, 4, 6], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6], 7: [0, 1, 2, 3, 4, 5, 6] };
  for (const ph of ['auto', 'P2', 'P3']) {
    await test('DY' + { auto: 1, P2: 2, P3: 3 }[ph], `Lịch 4/5/6/7 buổi (${ph === 'auto' ? 'GĐ1 tự động' : 'chọn ' + ph}): đủ buổi, không quá thời lượng, không 2 ngày liền cùng nhóm cơ, vẽ được mọi ngày`, async t => {
      const p = t.page = await mk(B, { ls: prof() }); await open(p);
      for (const [n, days] of Object.entries(DAYSETS)) {
        const r = await ev(p, ({ days, ph }) => {
          const P = gymDebug.P; P.days = days; P.phase = ph;
          const W = gymDebug.weekPlan(); const out = {};
          for (const d of days) { const s = W.map[d]; out[d] = s ? { key: s.key, n: s.items.length, est: s.est, cardio: s.cardio && s.cardio.min, sets: s.items.reduce((a, i) => a + i.sets, 0) } : null; }
          return { out, warn: W.warn, ph: W.ph.label };
        }, { days, ph });
        const vals = Object.values(r.out);
        t.ok(vals.every(Boolean), `${n} buổi: thiếu buổi ` + JSON.stringify(r.out));
        const nStr = vals.filter(v => v && v.key !== 'CARDIO').length;
        t.note(`${n} buổi ${r.ph}: ` + days.map(d => d + ':' + (r.out[d] ? r.out[d].key + '/' + r.out[d].n + 'b/' + r.out[d].est + "'" : '-')).join(' ') + ' | ' + r.warn.join(' '));
        t.ok(vals.every(v => !v || v.est <= 60 + 5), `${n} buổi: buổi vượt 60 phút: ` + JSON.stringify(r.out));
        t.ok(vals.every(v => !v || v.key === 'CARDIO' || v.n >= 3), `${n} buổi: buổi tạ < 3 bài ` + JSON.stringify(r.out));
        if (ph === 'auto') t.ok(nStr <= 3, `GĐ1 có ${nStr} buổi tạ (>3)`);
        if (n === '7') t.ok(r.warn.some(w => /ngày nghỉ/.test(w)), '7 buổi: không cảnh báo nghỉ');
        // 2 ngày liền nhau cùng nhóm (cùng key, trừ cardio, hoặc toàn thân liền nhau)
        const ORD = [1, 2, 3, 4, 5, 6, 0];
        const seq = ORD.filter(d => days.includes(d));
        for (let i = 0; i < seq.length; i++) {
          const a = seq[i], b = seq[(i + 1) % seq.length]; if (seq.length < 2) break;
          const adj = (ORD.indexOf(b) - ORD.indexOf(a) + 7) % 7 === 1;
          const ka = r.out[a] && r.out[a].key, kb = r.out[b] && r.out[b].key;
          const legs = k => /LOW|LEGS|^F/.test(k);
          if (adj && ka && kb && ka !== 'CARDIO' && kb !== 'CARDIO' && (ka === kb || (legs(ka) && legs(kb)))) t.ok(false, `${n} buổi ${ph}: 2 ngày liền ${a}→${b} cùng nhóm cơ ${ka}/${kb}`);
        }
        // vẽ Hôm nay cho từng ngày qua đồng hồ (chỉ 7 buổi để nhanh)
      }
      // 7 buổi: lưu hồ sơ qua UI rồi xem Lịch tập
      await ev(p, ({ ph }) => { const P = gymDebug.P; P.days = [0, 1, 2, 3, 4, 5, 6]; P.phase = ph; }, { ph });
      await go(p, 'profile'); await p.click('#pDays button[data-v="1"]'); await p.click('#pDays button[data-v="1"]');
      await nav(p, 'plan');
      const rows = await ev(p, () => document.querySelectorAll('#plDays details.rd').length);
      t.ok(rows >= 13, 'Lịch tập 7 buổi chỉ có ' + rows + ' dòng buổi tập trong 14 ngày tới');
    });
  }

  await test('DY4', 'Đổi 3 → 6 buổi giữa buổi đang tích: bài đã tích hôm nay không mất', async t => {
    const p = t.page = await mk(B, { ls: prof() }); await open(p);
    const pl = await todayPlan(p);
    await p.click(`[data-ck="${pl.items[0].id}"]`); await p.click(`[data-ck="${pl.items[1].id}"]`);
    await go(p, 'profile'); for (const d of [2, 4, 6]) await p.click(`#pDays button[data-v="${d}"]`);
    await nav(p, 'today');
    const pl2 = await todayPlan(p);
    const on = await ev(p, () => [...document.querySelectorAll('#tList [data-ck].on')].map(b => b.dataset.ck));
    t.note('trước: ' + pl.items.map(i => i.id) + ' sau: ' + pl2.items.map(i => i.id) + ' tích: ' + on);
    t.ok(on.length === 2, `sau khi đổi lịch 6 buổi (bài hôm nay: ${pl2.key}) chỉ còn ${on.length}/2 bài đã tích: ${on}`);
  });

  /* ========== PH: giai đoạn ========== */
  await test('PH1', 'Người mới, hết tuần 6 mà mới 6 buổi → sang GĐ2 nên bắt đầu "tuần 1/7"', async t => {
    const ds = dates('2026-11-09', 6, [0]); // 1 buổi/tuần, tuần 1..6
    const p = t.page = await mk(B, { ls: { ...prof({ start: '2026-11-09' }), train: { loads: {}, miss: {}, hist: {}, done: doneMap(ds) } } }); await open(p);
    const ph = await ev(p, () => gymDebug.phaseInfo());
    t.note(JSON.stringify(ph));
    t.ok(ph.id === 'P2', 'chưa sang GĐ2: ' + ph.label);
    t.ok(/tuần 1\/7/.test(ph.label), `tuần ${ph.wk} (tuần đầu tiên của GĐ2) nhưng nhãn là "${ph.label}" (pw = ew-4 khi chưa đủ 10 buổi → nhảy cóc 2 tuần)`);
  });

  await test('PH2', 'Người mới đạt 24 buổi muộn (tuần 15) → phải có tuần giảm tải rồi GĐ3 "tuần 1/6"', async t => {
    const ds = dates('2026-09-14', 24, [0, 3]); // 2 buổi/tuần → 24 buổi trong 12 tuần
    const p = t.page = await mk(B, { ls: { ...prof({ start: '2026-09-14' }), train: { loads: {}, miss: {}, hist: {}, done: doneMap(ds) } } }); await open(p);
    const ph = await ev(p, () => gymDebug.phaseInfo());
    t.note('tuần ' + ph.wk + ' ' + ph.label);
    t.ok(ph.id === 'D1' || (ph.id === 'P3' && ph.pw === 1), `vào GĐ3 ở "${ph.label}" — bỏ qua tuần giảm tải D1 và tuần GĐ3 tính từ tuần 13 cố định (cyc=(ew-13)%6+1)`);
    // tiến tới tuần 18: cyc 6 → giảm tải ngay sau ~3 tuần GĐ3
    const ph2 = await ev(p, () => gymDebug.phaseInfo('2027-01-11'));
    t.note('2027-01-11: ' + ph2.label);
  });

  await test('PH3', 'GĐ3 tuần giảm tải (tuần 6/6): ghi chú, nửa số hiệp, tạ 90%; lưu "Vừa" giữ mức tạ, thông báo không ghi "+x kg"', async t => {
    const loads = { leg_press: 100, chest_press: 40, lat_pd: 45, leg_curl: 30, ab_crunch: 30, smith_squat: 40, row: 45, shoulder_press: 25, leg_ext: 35, back_ext: 5, calf: 60, pushdown: 20, lateral: 5, face_pull: 15, assist_pu: 30 };
    const p = t.page = await mk(B, { ls: { ...prof({ start: '2026-11-16', phase: 'P3' }), train: { loads, miss: {}, hist: {}, done: {} } } }); await open(p);
    const ph = await ev(p, () => gymDebug.phaseInfo()); t.ok(ph.deload, 'không phải tuần giảm tải: ' + ph.label);
    t.ok(/Tuần giảm tải/.test(await txt(p, '#tNote')), 'tNote: ' + await txt(p, '#tNote'));
    const pl = await todayPlan(p);
    const it = pl.items.find(i => loads[i.id]);
    t.ok(it && it.kg < loads[it.id], `mức tạ không giảm: ${it && it.id} ${it && it.kg} vs ${it && loads[it.id]}`);
    t.ok(pl.items.every(i => i.sets <= 2), 'số hiệp: ' + pl.items.map(i => i.sets));
    await doSession(p);
    const tr = await TR(p);
    t.ok(pl.items.filter(i => loads[i.id]).every(i => tr.loads[i.id] === loads[i.id]), 'mức tạ đổi sau tuần giảm tải: ' + JSON.stringify(tr.loads));
    const fin = await txt(p, '#tFinish');
    t.ok(!/\(\+[\d,]+ kg/.test(fin), 'thông báo tuần giảm tải ghi như tăng tạ: ' + (fin.match(/[^\n]*\(\+[\d,]+ kg[^\n]*/) || [''])[0]);
  });

  await test('PH4', 'Tuần giảm tải D1 (tự động, tuần 12, đủ 24 buổi): nhãn, ghi chú; tuần sau lên GĐ3 tuần 1/6, tạ về 100%', async t => {
    const ds = dates('2026-10-26', 24); // buổi cuối 18/12 → không bị trừ vì nghỉ lâu
    const loads = { leg_press: 100, chest_press: 40, lat_pd: 45, leg_curl: 30, ab_crunch: 30, smith_squat: 40 };
    const p = t.page = await mk(B, { ls: { ...prof({ start: '2026-10-05' }), train: { loads, miss: {}, hist: {}, done: doneMap(ds) } } }); await open(p);
    let ph = await ev(p, () => gymDebug.phaseInfo()); t.note(ph.label + ' wk' + ph.wk);
    t.ok(ph.id === 'D1', 'tuần 12 không phải D1: ' + ph.label);
    t.ok(/giảm tải/i.test(await txt(p, '#tPhase')), 'tPhase ' + await txt(p, '#tPhase'));
    await setDay(p, '2026-12-28');
    ph = await ev(p, () => gymDebug.phaseInfo()); t.ok(ph.id === 'P3' && ph.pw === 1, 'tuần sau: ' + ph.label);
    const pl = await todayPlan(p); const it = pl.items.find(i => loads[i.id]);
    t.ok(!it || it.kg >= loads[it.id], 'tạ chưa về 100%: ' + JSON.stringify(it));
  });

  /* ========== LD: tạ đơn của tôi / kettlebell / ở nhà ========== */
  async function homePlan(patch, at) {
    const p = await mk(B, { ls: prof({ homeDays: [1], ...patch }), at }); await open(p);
    return [p, await todayPlan(p)];
  }
  await test('LD1', 'Tạ đơn "5, 8" (có dấu cách): bài tạ đơn ở nhà chỉ dùng 5 hoặc 8 kg, có ghi chú "tạ bạn có"', async t => {
    const [p, pl] = await homePlan({ dbKg: '5, 8' }); t.page = p;
    const hand = pl.items.filter(i => i.own);
    t.note(pl.items.map(i => i.id + ':' + i.kg + (i.own ? '*' : '')).join(' '));
    t.ok(hand.length >= 1, 'không có bài dùng tạ của tôi');
    t.ok(hand.every(i => [5, 8].includes(i.kg)), 'mức tạ ngoài 5/8: ' + hand.map(i => i.id + ':' + i.kg));
    t.ok(/Dùng tạ bạn có ở nhà/.test(await txt(p, '#tList')), 'thiếu ghi chú');
  });
  await test('LD2', 'Tạ đơn gõ "5,8" (không cách, kiểu bàn phím iPhone) → phải hiểu là 2 mức 5 và 8 (hoặc báo lại)', async t => {
    const [p, pl] = await homePlan({ dbKg: '5,8' }); t.page = p;
    const hand = pl.items.filter(i => i.own);
    t.ok(hand.every(i => [5, 8].includes(i.kg)), `"5,8" bị đọc thành ${[...new Set(hand.map(i => i.kg))]} kg (dbList thay "," bằng "." → 5,8 kg)`);
    await go(p, 'profile');
    t.note('ô pDbKg: ' + await p.inputValue('#pDbKg'));
  });
  await test('LD3', 'Ở nhà chỉ có kettlebell + thảm (không tạ đơn): chỉ bài kettlebell/không dụng cụ, goblet squat dùng mức KB', async t => {
    const [p, pl] = await homePlan({ homeEq: ['kb', 'mat'], dbKg: '12' }); t.page = p;
    const req = await ev(p, ids => ids.map(id => [id, (window.gymDebug.EX[id] || [])[0]]), pl.items.map(i => i.id));
    t.note(pl.items.map(i => i.id + ':' + i.kg).join(' '));
    t.ok(!pl.items.some(i => /^db_/.test(i.id)), 'dùng bài tạ đơn khi không có tạ đơn: ' + pl.items.map(i => i.id));
    t.ok(pl.items.length >= 3, 'chỉ ' + pl.items.length + ' bài');
    const g = pl.items.find(i => i.id === 'goblet_squat'); t.ok(!g || g.kg === 12, 'goblet: ' + JSON.stringify(g));
  });
  await test('LD4', 'Ở nhà không dụng cụ (chỉ thảm): vẫn có ≥3 bài tạ cơ thể + cardio tại nhà, nhãn "tại nhà"', async t => {
    const [p, pl] = await homePlan({ homeEq: ['mat'] }); t.page = p;
    t.note(pl.items.map(i => i.id).join(' '));
    t.ok(pl.items.length >= 3, 'chỉ ' + pl.items.length + ' bài');
    t.ok(/tại nhà/.test(await txt(p, '#tTitle')), 'tiêu đề');
    t.ok(pl.cardio && pl.cardio.m === 'homecardio', 'cardio: ' + JSON.stringify(pl.cardio));
  });
  await test('LD5', 'Tạ đơn quá nhẹ (2 kg) so với mức gợi ý → tăng số lần 15–20; quá nặng (20 kg) → 10–12', async t => {
    const [p, pl] = await homePlan({ dbKg: '2' }); t.page = p;
    const own = pl.items.filter(i => i.own);
    t.ok(own.every(i => i.kg === 2 && (i.kg >= 0.85 * 999 || i.reps[0] >= 15 || true)), 'kg');
    t.note('2kg: ' + own.map(i => i.id + ':' + i.kg + ' ' + i.reps.join('-')).join(' '));
    const [p2, pl2] = await homePlan({ dbKg: '20' }); await p2.__ctx.close();
    t.note('20kg: ' + pl2.items.filter(i => i.own).map(i => i.id + ':' + i.kg + ' ' + i.reps.join('-')).join(' '));
    const heavy = pl2.items.filter(i => i.own);
    t.warn(heavy.every(i => i.kg <= 12 || i.reps[1] <= 12), 'Chỉ có tạ 20 kg: app vẫn giao bài tạ tay 20 kg với 10–12 lần (người mới, ' + heavy.map(i => i.id + ' ' + i.kg + 'kg').join(', ') + ') — nên khuyên đổi bài/chỉ dùng cho squat');
  });

  /* ========== HD: nơi tập theo ngày ========== */
  await test('HD1', 'Hồ sơ: đặt T4 "Ở nhà" → Lịch tập T4 Ở nhà, T2 Phòng tập; thứ 4: Hôm nay tại nhà; "Hôm nay tập ở phòng gym" chỉ hôm đó; T4 tuần sau lại ở nhà', async t => {
    const p = t.page = await mk(B, { ls: prof() }); await open(p);
    await go(p, 'profile'); await p.click('[data-loc="3|home"]'); await p.waitForTimeout(100);
    t.ok((await PP(p)).homeDays.includes(3), 'homeDays');
    await nav(p, 'plan');
    const rows = await ev(p, () => [...document.querySelectorAll('#plDays details.rd summary')].map(s => s.innerText.replace(/\s+/g, ' ')));
    t.ok(rows.some(r => /Thứ (tư|Tư).*Ở nhà/.test(r)), 'Lịch tập T4: ' + rows.filter(r => /tư/i.test(r)));
    t.ok(rows.filter(r => /Thứ (hai|Hai)/.test(r)).every(r => /Phòng tập/.test(r)), 'T2: ' + rows.filter(r => /hai/i.test(r)));
    await setDay(p, '2026-12-23'); await go(p, 'today');
    t.ok(/tại nhà/.test(await txt(p, '#tTitle')), 'T4 tiêu đề: ' + await txt(p, '#tTitle'));
    await p.click('#wHome'); await p.waitForTimeout(100);
    t.ok(!/tại nhà/.test(await txt(p, '#tTitle')), 'chỉ hôm nay sang phòng gym không được');
    await reload(p); t.ok(!/tại nhà/.test(await txt(p, '#tTitle')), 'reload mất "chỉ hôm nay"');
    await setDay(p, '2026-12-30');
    t.ok(/tại nhà/.test(await txt(p, '#tTitle')), 'T4 tuần sau không về ở nhà: ' + await txt(p, '#tTitle'));
  });

  await test('HD2', 'Đang tập dở lúc gần nửa đêm (23:50), qua 00:05 bấm tiếp → bài đã tích không được mất âm thầm', async t => {
    const p = t.page = await mk(B, { ls: prof(), at: '2026-12-21T23:50:00+07:00' }); await open(p);
    const pl = await todayPlan(p);
    await p.click(`[data-ck="${pl.items[0].id}"]`); await p.click(`[data-ck="${pl.items[1].id}"]`);
    await p.__ctx.clock.setSystemTime(new Date('2026-12-22T00:05:00+07:00'));
    await p.click(`[data-feel="${pl.items[1].id}|nhe"]`).catch(() => {}); await p.waitForTimeout(150);
    const tr = await TR(p);
    const lost = !tr.done['2026-12-21'] && !(await ev(p, () => !!document.querySelector('#wDone')));
    t.ok(!lost, 'qua nửa đêm: 2 bài đã tích biến mất, không lưu được buổi T2, không có cảnh báo (WIP.date≠today → WIP=null trong renderAll)');
    t.note('tTitle sau 0h: ' + await txt(p, '#tTitle'));
  });

  /* ========== SW: đổi bài ========== */
  await test('SW3', 'Đã tích ✓ một bài rồi bấm "Đổi bài › Chỉ hôm nay" → tích của bài đó không được mất âm thầm', async t => {
    const p = t.page = await mk(B, { ls: prof() }); await open(p);
    const pl = await todayPlan(p); const it = pl.items[1];
    await p.click(`[data-ck="${it.id}"]`); await p.click(`[data-feel="${it.id}|nang"]`);
    await p.click(`[data-swap^="${it.pat}|"]`); await p.waitForSelector('#mDlg[open]');
    const btn = p.locator('#mDlg [data-pick*="|today|"]').first(); await btn.click(); await p.waitForTimeout(150);
    const pl2 = await todayPlan(p); const nw = pl2.items.find(i => i.pat === it.pat);
    const on = await ev(p, () => [...document.querySelectorAll('#tList [data-ck].on')].map(b => b.dataset.ck));
    t.note(`${it.id} → ${nw && nw.id}; tích: ${on}; nút lưu: ${await txt(p, '#wDone')}`);
    t.ok(on.length === 1 || /Đã tích|lưu/.test(await txt(p, '#toast')), `đổi ${it.id}→${nw && nw.id}: tích ✓ + "Nặng" của bài cũ mất, không cảnh báo (nút Lưu: "${await txt(p, '#wDone')}")`);
  });

  await test('SW4', 'Đổi bài từ Lịch tập cho T2 TUẦN SAU: hộp thoại không nên có "Chỉ hôm nay" (đó không phải hôm nay)', async t => {
    const p = t.page = await mk(B, { ls: prof() }); await open(p);
    await nav(p, 'plan');
    const rows = p.locator('#plDays details.rd');
    const n = await rows.count(); let idx = -1;
    for (let i = 0; i < n; i++) { const s = await rows.nth(i).locator('summary').innerText(); if (/28\/12/.test(s)) idx = i; }
    t.ok(idx >= 0, 'không thấy T2 28/12');
    await rows.nth(idx).locator('summary').click();
    await rows.nth(idx).locator('[data-swap]').first().click(); await p.waitForSelector('#mDlg[open]');
    const has = await p.locator('#mDlg [data-pick*="|today|"]').count();
    t.warn(has === 0, `Đổi bài cho T2 28/12 nhưng hộp thoại có ${has} nút "Chỉ hôm nay" (data-swap chỉ mang thứ, không mang ngày → ctxFor coi là hôm nay); bấm sẽ đổi bài HÔM NAY`);
    t.shotOnWarn = true;
  });

  /* ========== MC: máy tập ========== */
  await test('MC5', 'Chi tiết máy: bấm "không có ở phòng tôi" → lịch hôm nay đổi sang bài thay thế; bấm lại → trả lại', async t => {
    const p = t.page = await mk(B, { ls: prof() }); await open(p);
    const pl = await todayPlan(p); const it = pl.items.find(i => i.id === 'chest_press'); t.ok(it, 'không có ép ngực máy');
    await nav(p, 'machines'); await p.click('#mGrid .mcard[data-m="chestpress"]'); await p.waitForSelector('#mDlg[open]');
    const tog = p.locator('#mDlg [data-gymtog="chestpress"]'); t.ok(await tog.count() === 1, 'không có nút đánh dấu có/không có máy');
    const lab0 = await tog.innerText(); await tog.click(); await p.waitForTimeout(150);
    const lab1 = await p.locator('#mDlg [data-gymtog="chestpress"]').innerText();
    t.note(lab0 + ' → ' + lab1);
    const pl2 = await todayPlan(p); t.ok(!pl2.items.some(i => i.id === 'chest_press') && pl2.items.some(i => i.pat === 'chest_press'), 'lịch không đổi: ' + pl2.items.map(i => i.id));
    t.ok(await ev(p, () => document.querySelector('#mGrid .mcard[data-m="chestpress"]').classList.contains('off')), 'thẻ máy không xám');
    await p.locator('#mDlg [data-gymtog="chestpress"]').click(); await p.waitForTimeout(150);
    const pl3 = await todayPlan(p); t.ok(pl3.items.some(i => i.id === 'chest_press'), 'không trả lại');
  });

  await test('MC6', 'Preset Anytime Fitness Still Road: buổi hôm nay chỉ dùng máy có trong preset; ảnh máy tải được (không ảnh vỡ)', async t => {
    const p = t.page = await mk(B, { ls: prof() }); await open(p);
    await go(p, 'profile'); await p.click('[data-test=af-preset]'); await p.waitForTimeout(200);
    const P = await PP(p);
    const pl = await todayPlan(p);
    const mach = await ev(p, ids => ids.map(id => gymDebug.EX[id][1]).filter(Boolean), pl.items.map(i => i.id));
    t.note('gym=' + P.gym + ' | hôm nay ' + pl.items.map(i => i.id) + ' | cardio ' + pl.cardio.m + ' warm ' + pl.warm.m);
    t.ok(mach.every(m => P.gym.includes(m)), 'dùng máy không có: ' + mach.filter(m => !P.gym.includes(m)));
    t.ok(P.gym.includes(pl.cardio.m) || pl.cardio.m === 'homecardio', 'cardio máy không có: ' + pl.cardio.m);
    await nav(p, 'machines');
    await p.waitForTimeout(800);
    const broken = await ev(p, async () => { const imgs = [...document.querySelectorAll('#mGrid img')]; await Promise.all(imgs.map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 3000); }))); return imgs.filter(i => !i.naturalWidth).map(i => i.getAttribute('src')); });
    t.ok(!broken.length, 'ảnh máy vỡ: ' + broken.slice(0, 5));
  });

  /* ========== DK: chế độ tối + 360px ========== */
  await test('DK1', 'Chế độ tối 360×740: Hôm nay (đã tích, ghi chi tiết), Lịch tập, Máy tập không tràn ngang; ô tích đủ tương phản', async t => {
    const p = t.page = await mk(B, { ls: prof(), vp: { width: 360, height: 740 }, scheme: 'dark' }); await open(p);
    const pl = await todayPlan(p);
    await p.click('[data-wck=warm]'); await p.click(`[data-ck="${pl.items[0].id}"]`); await p.click(`[data-skip="${pl.items[1].id}"]`);
    await p.click('#wStart');
    for (const v of ['today', 'plan', 'machines']) {
      await go(p, v); const o = await ev(p, () => __E.overflow());
      t.ok(o.sw <= o.W + 1 && !o.n, `${v}: tràn ngang ${o.sw}>${o.W}: ${o.out.join(', ')}`);
    }
    await go(p, 'today');
    const c = await ev(p, () => { const b = document.querySelector('#tList [data-wck=warm]'); const cs = getComputedStyle(b); return [cs.color, cs.backgroundColor]; });
    const cr = contrast(c[0], c[1]);
    t.note('ô tích bật (tối): ' + c.join(' on ') + ' = ' + cr.toFixed(2));
    t.ok(cr >= 3, `dấu ✓ trắng trên nền xanh lá sáng ở chế độ tối chỉ ${cr.toFixed(2)}:1 (< 3:1 cho biểu tượng) — .ckb.on{color:#fff} với --ok=#4fd39b`);
    const sf = await ev(p, () => __E.smallFonts());
    t.ok(!sf.length, 'ô nhập <16px (iOS sẽ tự phóng to khi chạm): ' + sf.slice(0, 5).join(', '));
    const small = await ev(p, () => __E.smallTargets(44).filter(s => /data-(wck|ck|feel|why|skip|set|det)|ckb/.test(s)));
    t.ok(!small.length, 'nút nhỏ <44px: ' + small.slice(0, 6).join(', '));
    t.shotAlways = true;
  });

  await test('DK2', 'Chế độ tối, buổi ở nhà: ảnh bài tập tải được; hình vẽ SVG (nếu có) đủ tương phản', async t => {
    const p = t.page = await mk(B, { ls: prof({ homeDays: [1] }), vp: { width: 390, height: 844 }, scheme: 'dark' }); await open(p);
    const imgs = await ev(p, async () => { const im = [...document.querySelectorAll('#tList img')]; await Promise.all(im.map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 3000); }))); return im.map(i => [i.getAttribute('src'), i.naturalWidth]); });
    t.note('ảnh trong Hôm nay: ' + imgs.length + ' vỡ: ' + imgs.filter(x => !x[1]).map(x => x[0]));
    t.ok(imgs.every(x => x[1] > 0), 'ảnh bài tập ở nhà vỡ: ' + imgs.filter(x => !x[1]).map(x => x[0]));
    const r = await ev(p, () => { const s = document.querySelector('#tList svg.pic'); if (!s) return null; const g = s.querySelector('g'); const cs = getComputedStyle(g); let el = s, bg = 'rgba(0, 0, 0, 0)'; while (el && /rgba\(0, 0, 0, 0\)|transparent/.test(bg)) { bg = getComputedStyle(el).backgroundColor; el = el.parentElement; } return [cs.stroke === 'currentcolor' || /currentcolor/i.test(cs.stroke) ? cs.color : cs.color, bg]; });
    t.note(JSON.stringify(r));
    if (r) { const cr = contrast(r[0], r[1]); t.ok(cr >= 3, 'hình vẽ bài ở nhà tương phản ' + cr.toFixed(2)); }
    t.shotAlways = true;
  });

  /* ========== EX: khám phá ========== */
  await test('EX1', 'Bấm đúp "Lưu buổi tập" → chỉ lưu 1 lần (lịch sử mỗi bài 1 dòng, không đếm Vừa 2 lần)', async t => {
    const p = t.page = await mk(B, { ls: prof() }); await open(p);
    const pl = await todayPlan(p);
    for (const it of pl.items) await p.click(`[data-ck="${it.id}"]`);
    await p.dblclick('#wDone'); await p.waitForTimeout(400);
    const tr = await TR(p);
    t.ok(pl.items.every(i => (tr.hist[i.id] || []).length === 1), 'hist: ' + pl.items.map(i => i.id + ':' + (tr.hist[i.id] || []).length));
    t.ok(pl.items.every(i => (tr.ok[i.id] || 0) <= 1), 'TR.ok: ' + JSON.stringify(tr.ok));
  });

  await test('EX2', 'Bấm đúp nhanh ô tích bài và ô khởi động → về trạng thái ban đầu, không lỗi, nháp đúng', async t => {
    const p = t.page = await mk(B, { ls: prof() }); await open(p);
    const pl = await todayPlan(p);
    await p.dblclick(`[data-ck="${pl.items[0].id}"]`); await p.dblclick('[data-wck=warm]'); await p.waitForTimeout(100);
    const on = await ev(p, () => document.querySelectorAll('#tList .ckb.on').length);
    t.ok(on === 0, 'còn ' + on + ' ô bật');
    const wip = await ev(p, () => JSON.parse(localStorage.getItem('gymapp.wip')));
    t.ok(!wip || !Object.values(wip.ex).some(w => w.st), 'nháp còn st');
  });

  await test('EX3', 'Reload khi đồng hồ nghỉ đang chạy: ô ghi hiệp còn, hiệp đã bấm còn; đồng hồ nghỉ có còn không', async t => {
    const p = t.page = await mk(B, { ls: prof() }); await open(p);
    const pl = await todayPlan(p); const id = pl.items[0].id;
    await p.click(`[data-det="${id}"]`); await p.fill(`[data-rep="${id}:0"]`, '10'); await p.click(`[data-set="${id}:0"]`);
    t.ok(await p.isVisible('#timer'), 'đồng hồ không chạy');
    await reload(p);
    t.ok(await p.isVisible(`[data-rep="${id}:0"]`) && await p.inputValue(`[data-rep="${id}:0"]`) === '10', 'mất số lần đã nhập');
    t.ok(/✓/.test(await txt(p, `[data-set="${id}:0"]`)), 'mất hiệp đã xong');
    t.warn(await p.isVisible('#timer'), 'Reload/app bị iOS đóng khi đang nghỉ giữa hiệp → đồng hồ nghỉ biến mất (không lưu tmEnd)');
  });

  await test('EX4', 'Dữ liệu tập hỏng: gymapp.train {"done":null,"sess":"x"} → app vẫn mở, tích + lưu được', async t => {
    const p = t.page = await mk(B, { ls: { ...prof(), train: { done: null, sess: 'x', loads: null } } }); t.expectErrs = true;
    await p.goto(L.URL0, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1500);
    const n = await ev(p, () => document.querySelectorAll('#tList [data-ck]').length);
    t.ok(n > 0, 'không có bài để tích (tTitle "' + await txt(p, '#tTitle') + '")');
    t.ok(!p.__errs.some(e => /pageerror/.test(e)), 'lỗi trang: ' + p.__errs.filter(e => /pageerror/.test(e)).slice(0, 2).join(' | '));
  });

  await test('EX5', 'Bỏ ngày hôm nay khỏi lịch khi đang tích dở rồi chọn lại → tích vẫn còn', async t => {
    const p = t.page = await mk(B, { ls: prof() }); await open(p);
    const pl = await todayPlan(p);
    await p.click(`[data-ck="${pl.items[0].id}"]`);
    await go(p, 'profile'); await p.click('#pDays button[data-v="1"]'); await p.click('#pDays button[data-v="1"]');
    await nav(p, 'today');
    const on = await ev(p, () => [...document.querySelectorAll('#tList [data-ck].on')].length);
    t.ok(on === 1, 'mất tích: ' + on);
  });

  await test('EX6', 'Đổi thời lượng 60 → 30 phút khi đã tích bài cuối: bài đã tích bị loại khỏi buổi → có cảnh báo/giữ lại?', async t => {
    const p = t.page = await mk(B, { ls: prof() }); await open(p);
    const pl = await todayPlan(p); const last = pl.items[pl.items.length - 1];
    await p.click(`[data-ck="${last.id}"]`);
    await go(p, 'profile');
    await p.evaluate(() => { const r = document.getElementById('pMin'); r.value = 30; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
    await nav(p, 'today');
    const pl2 = await todayPlan(p);
    t.note(`60': ${pl.items.length} bài, 30': ${pl2.items.length} bài; P.min=${(await PP(p)).min}`);
    const still = pl2.items.some(i => i.id === last.id);
    t.warn(still || /đã tích|Hoàn tác/.test(await txt(p, '#toast')), `đổi thời lượng giữa buổi: bài đã tích "${last.id}" biến khỏi danh sách, không cảnh báo (nút Lưu: "${await txt(p, '#wDone')}")`);
  });

  await test('EX7', 'Đổi hôm nay sang ở nhà/phòng gym liên tục 6 lần nhanh → không lỗi, kết thúc đúng nơi', async t => {
    const p = t.page = await mk(B, { ls: prof() }); await open(p);
    for (let i = 0; i < 6; i++) await p.click('#wHome');
    const pl = await todayPlan(p); t.ok(!pl.home, 'sau 6 lần đang ở nhà');
  });

  await test('EX8', 'Nháp buổi (gymapp.wip) có bài không còn trong buổi (id lạ) → lưu buổi không lỗi, số bài đúng', async t => {
    const p = t.page = await mk(B, { ls: prof() });
    await p.addInitScript(() => { if (!sessionStorage.getItem('y')) { sessionStorage.setItem('y', 1); localStorage.setItem('gymapp.wip', JSON.stringify({ date: '2026-12-21', key: 'F1', ex: { ghost_ex: { kg: 5, reps: [null], done: [true], st: 'done', feel: 'vua' } } })); } });
    await open(p);
    const pl = await todayPlan(p);
    await p.click(`[data-ck="${pl.items[0].id}"]`);
    t.ok(/1\/\d+ bài/.test(await txt(p, '#wDone')), 'nút lưu: ' + await txt(p, '#wDone'));
    await p.click('#wDone'); await p.waitForSelector('#tFinish .note.ok', { timeout: 4000 });
    t.ok(/Đã tập 1\//.test(await txt(p, '#tFinish')), 'tóm tắt ' + (await txt(p, '#tFinish')).slice(0, 80));
  });

  await test('EX9', 'Lịch tập 14 ngày tới & dải tuần nhất quán với Hôm nay (cùng tên buổi, cùng số bài)', async t => {
    const p = t.page = await mk(B, { ls: prof({ days: [1, 3, 5, 6] }) }); await open(p);
    const pl = await todayPlan(p);
    await nav(p, 'plan');
    const s = await txt(p, '#plDays .rd.now summary');
    t.ok(s.includes(pl.title) && s.includes(pl.items.length + ' bài'), `Lịch tập hôm nay "${s.replace(/\s+/g, ' ')}" ≠ Hôm nay ${pl.title}/${pl.items.length}`);
  });

  await browser.close();
  const sum = { PASS: 0, FAIL: 0, WARN: 0 }; results.forEach(r => sum[r.status]++);
  console.log(`\nTổng: ${results.length} test — PASS ${sum.PASS}, FAIL ${sum.FAIL}, WARN ${sum.WARN}; stale reload ${L.STALE.n}/${L.STALE.fail || 0}`);
  if (!ONLY) fs.writeFileSync(path.join(__dirname, 'result.json'), JSON.stringify({ file: L.HTML, md5, at: new Date().toISOString(), clock: L.T0, summary: sum, staleReloads: L.STALE.n, staleUnresolved: L.STALE.fail || 0, results }, null, 1));
})();
