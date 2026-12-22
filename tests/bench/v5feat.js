#!/usr/bin/env node
/*
 * Kiểm thử tính năng mới của v5 (Hồ sơ, nơi tập theo ngày, dụng cụ, lộ trình, tích bài + lưu).
 * Chạy:  node /home/user/gym-app/review/bench/v5feat.js <file.html> [--name ten]
 * Ghi kết quả: bench/result-<ten>-feat.json. Đồng hồ trình duyệt cố định: Thứ hai 21/12/2026 08:00 (Asia/Ho_Chi_Minh)
 * để kết quả không phụ thuộc giờ chạy. Chạy không có window.claude (lưu bằng localStorage, như mở file://).
 * Mã thoát: 0 nếu chạy xong (kể cả FAIL), 2 nếu lỗi nội bộ.
 */
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const htmlArg = args.find(a => !a.startsWith('--'));
if (!htmlArg) { console.error('Cách dùng: node v5feat.js <file.html> [--name ten]'); process.exit(1); }
const HTML = path.resolve(htmlArg);
const ni = args.indexOf('--name');
const NAME = ni >= 0 ? args[ni + 1] : path.basename(HTML).replace(/\.html?$/i, '');
const URL0 = 'file://' + HTML;
const MON = '2026-12-21T08:00:00+07:00'; // Thứ hai
const TUE = '2026-12-22T08:00:00+07:00';
const VIEWS = ['today', 'plan', 'machines', 'food', 'remind', 'profile'];
const results = [];
function rec(id, name, pass, detail) {
  results.push({ id, name, pass: !!pass, detail: String(detail) });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${id.padEnd(4)} ${name}  — ${detail}`);
}
async function step(id, name, fn) {
  try { await fn(); } catch (e) { results.push({ id, name, pass: false, detail: 'LỖI BENCH: ' + e.message, benchErr: true }); console.log(`ERR   ${id} ${name} — ${e.message}`); }
}

/* Công cụ chạy trong trang */
function helpers() {
  const vis = el => { if (!el) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !el.closest('[hidden]'); };
  // Dụng cụ được phép khi tập ở nhà: tạ đơn, ghế, thảm, tạ cơ thể
  const HOME_OK = /^(Không cần dụng cụ|Cần (Tạ đơn|ghế chắc chắn|Ghế tập phẳng|Thảm tập)( \+ (Tạ đơn|ghế chắc chắn|Ghế tập phẳng|Thảm tập))*)$/;
  function rows(root) {
    return [...root.querySelectorAll('[data-test="exercise"]')].map(li => {
      const sub = (li.querySelector('.mute.small') || {}).textContent || '';
      const kgT = (li.querySelector('[data-test="weight"]') || {}).textContent || '';
      return { id: li.dataset.ex, name: (li.querySelector('.nm') || {}).textContent, tool: sub.split(' · ')[0].trim(), kg: parseFloat((kgT.match(/(\d+(?:[.,]\d+)?)\s*kg/) || [, 'NaN'])[1].replace(',', '.')), sets: (li.querySelector('.sets') || {}).textContent };
    });
  }
  function extras(root) { // khởi động / cardio
    return [...root.querySelectorAll('li.wu')].map(li => li.textContent.replace(/\s+/g, ' ').trim());
  }
  function road() { // lộ trình: mỗi ngày 1 mục
    return [...document.querySelectorAll('#plDays .rd')].map(el => {
      const dt = (el.querySelector('.dt') || el).textContent.replace(/\s+/g, ' ').trim();
      return { cls: el.className, dt, st: (el.querySelector('.st') || {}).textContent || '', text: el.textContent.replace(/\s+/g, ' ').trim().slice(0, 200), ex: rows(el), extras: extras(el) };
    });
  }
  function smallTargets() {
    const out = [];
    for (const el of document.querySelectorAll('button, [role=button], a.btn, label.btn, nav a, summary, input[type=checkbox], input[type=radio], select, input')) {
      if (!vis(el) || el.closest('dialog:not([open])')) continue;
      if (el.matches('input[type=file]')) continue;
      let r = el.getBoundingClientRect();
      if (el.matches('input[type=checkbox], input[type=radio]') && el.closest('label')) r = el.closest('label').getBoundingClientRect();
      if (r.width < 40 || r.height < 40) out.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 20)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return out;
  }
  function overflow() {
    const W = innerWidth, out = [];
    for (const el of document.body.querySelectorAll('*')) {
      if (!vis(el) || el.closest('dialog:not([open])')) continue;
      const r = el.getBoundingClientRect(); if (r.right <= W + 1 && r.left >= -1) continue;
      let p = el.parentElement, sc = false;
      while (p && p !== document.body) { const ox = getComputedStyle(p).overflowX; if (ox === 'auto' || ox === 'scroll' || ox === 'hidden') { sc = true; break; } p = p.parentElement; }
      if (!sc) out.push((el.id ? '#' + el.id : el.tagName.toLowerCase() + '.' + String(el.className).split(' ')[0]) + ` r=${Math.round(r.right)}`);
    }
    return { sw: document.documentElement.scrollWidth, bw: document.body.scrollWidth, W, out: out.slice(0, 6), n: out.length };
  }
  window.__F = { vis, rows, extras, road, smallTargets, overflow, HOME_OK };
}

async function newPage(browser, opts = {}) {
  const ctx = opts.ctx || await browser.newContext({ viewport: opts.viewport || { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' });
  if (!opts.ctx) { await ctx.clock.setFixedTime(new Date(opts.at || MON)); await ctx.addInitScript(helpers); }
  const page = await ctx.newPage();
  page.__errs = [];
  page.on('pageerror', e => page.__errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR_/.test(m.text())) page.__errs.push('console: ' + m.text()); });
  await page.route('**/*', r => /^(file|data|blob):/.test(r.request().url()) ? r.continue() : r.abort());
  page.__ctx = ctx;
  return page;
}
async function open(page) {
  await page.goto(URL0, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.gymDebug && !/Đang tải/.test(document.getElementById('tTitle').textContent), null, { timeout: 10000 });
  await page.waitForTimeout(300);
}
async function tab(page, t) {
  // v9: Hồ sơ & Cài đặt hệ thống (remind) nằm sau icon #hdMe ở đầu trang
  if (await page.$(`nav a[href="#${t}"]`)) await page.click(`nav a[href="#${t}"]`);
  else { await page.click('#hdMe'); await page.waitForTimeout(80); await page.click(t === 'remind' ? '[data-test=me-settings]' : '[data-test=me-info]'); }
  await page.waitForTimeout(120); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const t0 = Date.now();
  const browser = await chromium.launch();
  const allErrs = [];
  try {
    /* ---------- 1. Nơi tập theo ngày ---------- */
    await step('L1', 'Đổi nơi tập theo ngày → lộ trình + Hôm nay đổi bài phù hợp', async () => {
      const pg = await newPage(browser); await open(pg);
      await tab(pg, 'plan');
      const before = await pg.evaluate(() => __F.road().filter(d => /Thứ tư/.test(d.dt))[0]);
      await tab(pg, 'profile');
      // Thứ tư (3) và Thứ hai (1, hôm nay) → Ở nhà
      await pg.click('#pLoc [data-loc="3|home"]'); await pg.waitForTimeout(80);
      await pg.click('#pLoc [data-loc="1|home"]'); await pg.waitForTimeout(80);
      const pressed = await pg.evaluate(() => ({ wed: document.querySelector('#pLoc [data-loc="3|home"]').getAttribute('aria-pressed'), mon: document.querySelector('#pLoc [data-loc="1|home"]').getAttribute('aria-pressed') }));
      await tab(pg, 'plan');
      const rd = await pg.evaluate(() => __F.road());
      const wed = rd.filter(d => /Thứ tư/.test(d.dt));
      const fri = rd.find(d => /Thứ sáu/.test(d.dt));
      await tab(pg, 'today');
      const td = await pg.evaluate(() => ({ title: document.getElementById('tTitle').textContent, meta: document.getElementById('tMeta').textContent, ex: __F.rows(document.getElementById('tList')), extras: __F.extras(document.getElementById('tList')) }));
      const issues = [];
      if (pressed.wed !== 'true' || pressed.mon !== 'true') issues.push('nút Ở nhà không sáng');
      if (!wed.length || !wed.every(d => /Ở nhà/.test(d.dt))) issues.push('lộ trình Thứ tư chưa ghi Ở nhà: ' + wed.map(d => d.dt).join(' | '));
      if (fri && !/Phòng tập/.test(fri.dt)) issues.push('Thứ sáu bị đổi theo: ' + fri.dt);
      const badTool = [...wed.flatMap(d => d.ex), ...td.ex].filter(e => !__HOME_OK(e.tool));
      if (badTool.length) issues.push('bài ở nhà dùng dụng cụ không hợp lệ: ' + badTool.map(e => `${e.name} (${e.tool})`).slice(0, 4).join(', '));
      const machExtra = [...wed.flatMap(d => d.extras), ...td.extras].filter(x => /Máy|Xe đạp|chèo/i.test(x));
      if (machExtra.length) issues.push('khởi động/cardio ở nhà dùng máy: ' + machExtra[0]);
      const cardio = td.extras.find(x => /^Cardio/.test(x)); const cm = cardio && +cardio.match(/(\d+) phút/)[1];
      if (!(cm >= 15)) issues.push('cardio ở nhà < 15 phút: ' + cardio);
      if (td.ex.length > 4) issues.push(`ở nhà ${td.ex.length} bài tạ (>4)`);
      if (!/tại nhà/.test(td.title + td.meta)) issues.push('Hôm nay chưa ghi "tại nhà": ' + td.title);
      if (before && before.ex.length && wed[0] && JSON.stringify(before.ex.map(e => e.id)) === JSON.stringify(wed[0].ex.map(e => e.id))) issues.push('Thứ tư không đổi bài');
      rec('L1', 'Đổi nơi tập theo ngày → lộ trình + Hôm nay đổi bài phù hợp', !issues.length,
        issues.join('; ') || `Hôm nay ${td.ex.length} bài: ${td.ex.map(e => `${e.name} [${e.tool}] ${e.kg}kg`).join(', ')}; cardio ${cm} phút; Thứ tư ${wed[0].ex.map(e => e.name).join(', ')}`);
      allErrs.push(...pg.__errs);
      await pg.__ctx.close();
    });

    await step('L2', 'Tạ ở nhà nhẹ hơn ở phòng tập (≤ 70% + 1 nấc), mức phòng tập không đổi', async () => {
      const pg = await newPage(browser); await open(pg);
      const r = await pg.evaluate(() => {
        const D = gymDebug, P = D.P; const k = '2026-12-23';
        const gym = D.weekPlan(k).map[3]; P.homeDays = [3]; const home = D.weekPlan(k).map[3]; P.homeDays = [];
        return { gym: gym.items.map(i => [i.id, i.kg, i.reps.join('-')]), home: home.items.map(i => [i.id, i.kg, i.reps.join('-'), i.rest]), homeCardio: home.cardio, homeMin: P.min, est: home.est };
      });
      // so cùng bài nếu có; bài tạ đơn ở nhà so với startLoad
      const issues = [];
      for (const [id, kg, reps, rest] of r.home) { const g = r.gym.find(x => x[0] === id); if (g && kg > g[1]) issues.push(`${id} ở nhà ${kg} > phòng ${g[1]}`); if (rest > 60) issues.push(`${id} nghỉ ${rest}s`); }
      if (!r.homeCardio || r.homeCardio.min < 15 || r.homeCardio.m !== 'homecardio') issues.push('cardio ở nhà: ' + JSON.stringify(r.homeCardio));
      if (r.est > r.homeMin + 1) issues.push(`ước tính ${r.est} phút > ${r.homeMin}`);
      rec('L2', 'Tạ ở nhà nhẹ hơn ở phòng tập, nghỉ ≤60 s, cardio ≥15 phút không máy, không vượt giờ', !issues.length, issues.join('; ') || `ở nhà: ${r.home.map(x => `${x[0]} ${x[1]}kg ${x[2]}`).join(', ')}; cardio ${r.homeCardio.min} phút; ước tính ${r.est}/${r.homeMin} phút`);
      await pg.__ctx.close();
    });

    await step('L3', 'Ở nhà: lưới 3 cấp × 4 mục tiêu × 5 thời lượng × bộ dụng cụ nhà khác nhau → chỉ dụng cụ đã chọn, cardio ≥15, không vượt giờ', async () => {
      const pg = await newPage(browser); await open(pg);
      await tab(pg, 'plan');
      const r = await pg.evaluate(async () => {
        const P = gymDebug.P, bad = [], over = [], noCardio = [], few = []; let n = 0;
        const bak = JSON.parse(JSON.stringify(P));
        const set = (k, v) => { P[k] = v; };
        const eqs = [['db', 'mat'], ['mat'], [], ['db', 'mat', 'bench']];
        for (const lvl of ['moi', 'tb', 'kn']) for (const goal of ['giam', 'recomp', 'tang', 'duy']) for (const min of [30, 45, 60, 90, 120]) for (const eq of eqs) {
          set('lvl', lvl); set('goal', goal); set('min', min); set('homeEq', eq); set('homeEqSet', true); set('days', [1, 3, 5]); set('homeDays', [1, 3, 5]);
          if (lvl !== 'moi') set('phase', 'P2'); else set('phase', 'auto');
          for (const s of Object.values(gymDebug.weekPlan('2026-12-23').map)) {
            n++;
            for (const it of s.items) { const t = gymDebug.EX[it.id][1]; const ok = !t || t === 'none' || t === 'chair' || eq.includes(t); if (!ok) bad.push(`${lvl}/${goal}/${min}/[${eq}] ${it.id} cần ${t}`); }
            if (!s.cardio || s.cardio.min < 15) noCardio.push(`${lvl}/${goal}/${min}`);
            if (s.est > min + 1) over.push(`${lvl}/${goal}/${min}/[${eq}] ${s.key} ${s.est}p`);
            if (s.key !== 'CARDIO' && s.items.length < 2) few.push(`${min}p/[${eq}] ${s.key}: ${s.items.length} bài`);
          }
        }
        for (const k of Object.keys(P)) delete P[k]; Object.assign(P, bak);
        return { n, bad: [...new Set(bad)], over, noCardio, few: [...new Set(few)] };
      });
      const ok = !r.bad.length && !r.over.length && !r.noCardio.length;
      rec('L3', 'Ở nhà (lưới 240 cấu hình): chỉ dụng cụ đã chọn, cardio ≥15 phút, không vượt giờ', ok,
        `${r.n} buổi; sai dụng cụ ${r.bad.length} (${r.bad.slice(0, 3).join('; ')}); vượt giờ ${r.over.length} (${r.over.slice(0, 3).join('; ')}); thiếu cardio ${r.noCardio.length}; buổi tạ <2 bài: ${r.few.length} kiểu (${r.few.slice(0, 6).join('; ')})`);
      await pg.__ctx.close();
    });

    await step('L4', 'Nút "Hôm nay tập ở nhà" chỉ đổi hôm nay, không đổi Thứ hai tuần sau', async () => {
      const pg = await newPage(browser); await open(pg);
      const b0 = await pg.textContent('#wHome');
      await pg.click('#wHome'); await pg.waitForTimeout(900); // chờ lưu (debounce 700 ms); trường hợp tải lại ngay xem R2
      const td = await pg.evaluate(() => ({ title: document.getElementById('tTitle').textContent, ex: __F.rows(document.getElementById('tList')), btn: (document.getElementById('wHome') || {}).textContent }));
      await tab(pg, 'plan');
      const rd = await pg.evaluate(() => __F.road().filter(d => /Thứ hai/.test(d.dt)).map(d => d.dt));
      await pg.reload(); await pg.waitForTimeout(600);
      const afterReload = await pg.textContent('#tTitle');
      const ok = /tại nhà/.test(td.title) && td.ex.every(e => __HOME_OK(e.tool)) && /Hôm nay ·.*Ở nhà/.test(rd[0]) && rd[1] && /Phòng tập/.test(rd[1]) && /tại nhà/.test(afterReload);
      rec('L4', 'Nút "Hôm nay tập ở nhà" chỉ đổi hôm nay, còn sau tải lại', ok, `nút "${b0}" → tiêu đề "${td.title}", nút thành "${td.btn}"; lộ trình: ${rd.join(' | ')}; sau reload "${afterReload}"`);
      allErrs.push(...pg.__errs);
      await pg.__ctx.close();
    });

    /* ---------- 2. Công tắc dụng cụ ---------- */
    await step('Q1', 'Công tắc Phòng tập / Ở nhà ẩn/hiện đúng phần', async () => {
      const pg = await newPage(browser); await open(pg); await tab(pg, 'profile');
      const st = () => pg.evaluate(() => ({ gym: __F.vis(document.getElementById('locGym')), home: __F.vis(document.getElementById('locHome')), tiles: [...document.querySelectorAll('#gymM .tile')].filter(__F.vis).length, homeBtns: [...document.querySelectorAll('#homeE button')].filter(__F.vis).map(b => b.textContent), gymPressed: document.querySelector('#locTab [data-v=gym]').getAttribute('aria-pressed'), homePressed: document.querySelector('#locTab [data-v=home]').getAttribute('aria-pressed'), visMachText: [...document.querySelectorAll('section[data-view=profile] #gymCard *')].filter(e => __F.vis(e) && e.children.length === 0 && /^Máy /.test(e.textContent.trim())).length }));
      const s0 = await st();
      await pg.click('#locTab [data-v=home]'); await pg.waitForTimeout(80); const s1 = await st();
      await pg.click('#homeE button:has-text("Thảm tập")'); await pg.waitForTimeout(80);
      const s1b = await pg.evaluate(() => gymDebug.P.homeEq.slice());
      await pg.click('#locTab [data-v=gym]'); await pg.waitForTimeout(80); const s2 = await st();
      const ok = s0.gym && !s0.home && s0.tiles >= 10 && s1.home && !s1.gym && s1.tiles === 0 && s1.visMachText === 0 && s1.homePressed === 'true' && s2.gym && !s2.home && s2.gymPressed === 'true' && !s1b.includes('mat');
      rec('Q1', 'Công tắc Phòng tập / Ở nhà ẩn/hiện đúng phần, máy chỉ hiện ở Phòng tập', ok, `Phòng tập: ${s0.tiles} máy, phần nhà ẩn=${!s0.home}; Ở nhà: máy hiện ${s1.tiles}, chữ "Máy…" hiện ${s1.visMachText}, nút [${s1.homeBtns.join(', ')}]; bỏ Thảm → homeEq=[${s1b}]; quay lại Phòng tập: ${s2.tiles} máy`);
      await pg.__ctx.close();
    });

    await step('Q2', 'Nút "Bỏ hết" máy: có xác nhận hoặc hoàn tác', async () => {
      const pg = await newPage(browser); await open(pg); await tab(pg, 'profile');
      let dlg = false; pg.on('dialog', d => { dlg = true; d.dismiss(); });
      await pg.click('#gymNone'); await pg.waitForTimeout(150);
      const r = await pg.evaluate(() => ({ n: (gymDebug.P.gym || []).length, st: document.getElementById('gymSt').textContent + document.getElementById('saveSt').textContent, undo: !![...document.querySelectorAll('button')].find(b => /hoàn tác|khôi phục|undo/i.test(b.textContent) && __F.vis(b)) }));
      await tab(pg, 'today'); const t = await pg.evaluate(() => __F.rows(document.getElementById('tList')).map(e => e.tool).join(', '));
      rec('Q2', 'Nút "Bỏ hết" máy: có xác nhận hoặc hoàn tác', dlg || r.n > 0 || r.undo, `1 lần bấm → còn ${r.n} máy, hộp xác nhận=${dlg}, nút hoàn tác=${r.undo}; Hôm nay đổi sang: ${t}`);
      await pg.__ctx.close();
    });

    /* ---------- 3. Tích bài + lưu ---------- */
    let saveCtx;
    await step('W1', 'Tích bài + lưu → lộ trình cập nhật, giảm số bài khi hết giờ, bài bỏ được ưu tiên', async () => {
      const pg = await newPage(browser); await open(pg);
      const items = await pg.evaluate(() => __F.rows(document.getElementById('tList')));
      const pats = await pg.evaluate(() => gymDebug.weekPlan().map[1].items.map(i => i.pat));
      await tab(pg, 'plan');
      const nextBefore = await pg.evaluate(() => __F.road().filter(d => !/past|rest/.test(d.cls)).slice(1, 4).map(d => ({ dt: d.dt, n: d.ex.length, ids: d.ex.map(e => e.id) })));
      await tab(pg, 'today');
      // bài 1: tích + Nặng; bài 2: tích; bài 3: Không tập được → Máy bận; bài 4–5: để trống (= hết giờ)
      await pg.click(`[data-ck="${items[0].id}"]`); await pg.click(`[data-feel="${items[0].id}|nang"]`);
      await pg.click(`[data-ck="${items[1].id}"]`);
      await pg.click(`[data-skip="${items[2].id}"]`); await pg.click(`[data-why="${items[2].id}|busy"]`);
      const btn = await pg.textContent('#wDone');
      // tải lại giữa chừng: đánh dấu phải còn
      await pg.reload(); await pg.waitForTimeout(600);
      const kept = await pg.evaluate(() => ({ on: document.querySelectorAll('.ckb.on').length, sk: document.querySelectorAll('.ckb.sk').length, btn: (document.getElementById('wDone') || {}).textContent }));
      await pg.click('#wDone'); await pg.waitForTimeout(300);
      const fin = await pg.evaluate(() => (document.getElementById('tFinish').innerText || '').replace(/\s+/g, ' '));
      await tab(pg, 'plan');
      const news = await pg.evaluate(() => document.getElementById('plNews').innerText.replace(/\s+/g, ' '));
      const after = await pg.evaluate(() => __F.road().filter(d => !/past|rest/.test(d.cls)).slice(0, 4).map(d => ({ dt: d.dt, st: d.st, n: d.ex.length, ids: d.ex.map(e => e.id) })));
      const tr = await pg.evaluate(() => ({ capAdj: gymDebug.TR.capAdj, carry: gymDebug.TR.carry, sess: gymDebug.TR.sess }));
      const issues = [];
      if (!/2\/5/.test(btn)) issues.push('nút Lưu: ' + btn);
      if (kept.on !== 2 || kept.sk !== 1) issues.push(`sau reload còn ${kept.on} tích, ${kept.sk} bỏ`);
      if (!/Đã tập 2\/5/.test(fin)) issues.push('Hôm nay không báo kết quả: ' + fin.slice(0, 120));
      if (!/Cập nhật theo buổi hôm nay/.test(news)) issues.push('Lịch tập thiếu thông báo cập nhật');
      if (!/Đã tập/.test(after[0].st)) issues.push('ô Hôm nay trong lộ trình: ' + after[0].st);
      const nxt = after[1];
      if (!(nxt.n < nextBefore[0].n)) issues.push(`buổi sau không giảm số bài: ${nextBefore[0].n} → ${nxt.n}`);
      // bài bỏ (bài 3,4,5) phải lên đầu buổi kế có cùng mẫu (sau bài compound đầu)
      const skippedPats = pats.slice(2);
      const sameKey = after.slice(1).find(d => d.ids.some(id => skippedPats.includes(id)));
      if (sameKey) { const pos = sameKey.ids.map((id, i) => skippedPats.includes(id) ? i : -1).filter(i => i >= 0); if (Math.max(...pos) > skippedPats.length) issues.push(`bài bỏ không được ưu tiên ở ${sameKey.dt}: vị trí ${pos}`); }
      else issues.push('không thấy bài bỏ ở các buổi sau');
      rec('W1', 'Tích bài + lưu → lộ trình cập nhật, giảm số bài khi hết giờ, bài bỏ được ưu tiên', !issues.length,
        issues.join('; ') || `nút "${btn}"; reload giữ ${kept.on} tích/${kept.sk} bỏ; buổi sau ${nextBefore[0].n}→${nxt.n} bài; ${sameKey.dt}: ${sameKey.ids.join(', ')} (bỏ: ${skippedPats.join(', ')}); capAdj=${tr.capAdj}`);
      allErrs.push(...pg.__errs);
      saveCtx = pg.__ctx;
    });

    await step('W2', 'Hôm sau (tải lại với đồng hồ Thứ ba): lộ trình hiện buổi đã qua "2/5 bài" + bài bỏ', async () => {
      await saveCtx.clock.setFixedTime(new Date(TUE));
      const pg = await newPage(browser, { ctx: saveCtx }); await open(pg); await tab(pg, 'plan');
      const past = await pg.evaluate(() => __F.road().filter(d => /past/.test(d.cls)).map(d => d.text));
      const mon = past.find(t => /Thứ hai, 21\/12/.test(t)) || '';
      rec('W2', 'Hôm sau: lộ trình hiện buổi đã qua với số bài đã tập và bài bỏ', /2\/5 bài/.test(mon) && /Bỏ:/.test(mon), mon || 'không thấy Thứ hai 21/12 trong phần đã qua: ' + past.join(' | '));
      allErrs.push(...pg.__errs);
      await saveCtx.close();
    });

    await step('W3', 'Lưu buổi mà mọi bài đều "Không tập được" → vẫn báo kết quả, không lưu trùng', async () => {
      const pg = await newPage(browser); await open(pg);
      const items = await pg.evaluate(() => __F.rows(document.getElementById('tList')).map(e => e.id));
      for (const id of items) { await pg.click(`[data-skip="${id}"]`); }
      await pg.click('#wDone'); await pg.waitForTimeout(300);
      const r1 = await pg.evaluate(() => ({ fin: document.getElementById('tFinish').innerText.replace(/\s+/g, ' ').slice(0, 160), wDone: !!document.getElementById('wDone'), ck: document.querySelectorAll('.ckb').length, cap: gymDebug.TR.capAdj, sess: JSON.stringify(gymDebug.TR.sess) }));
      // bỏ hết lần nữa + lưu lần 2
      for (const id of await pg.evaluate(() => __F.rows(document.getElementById('tList')).map(e => e.id))) { const b = await pg.$(`[data-skip="${id}"]`); if (b) await b.click(); }
      const b2 = await pg.$('#wDone'); if (b2) { await b2.click(); await pg.waitForTimeout(300); }
      const r2 = await pg.evaluate(() => ({ cap: gymDebug.TR.capAdj, n: document.querySelectorAll('#tList [data-test=exercise]').length }));
      const ok = /Đã tập 0\//.test(r1.fin) && r1.cap === r2.cap;
      rec('W3', 'Lưu buổi mà mọi bài đều "Không tập được" → báo kết quả, không cho lưu lặp', ok,
        `sau lưu: Hôm nay hiện "${r1.fin.slice(0, 90)}…", vẫn còn ô tích=${r1.ck}, capAdj=${r1.cap}; lưu lại lần 2 → capAdj=${r2.cap}, buổi còn ${r2.n} bài`);
      allErrs.push(...pg.__errs);
      await pg.__ctx.close();
    });

    await step('W4', 'Đã tích bài ở phòng tập rồi đổi Thứ hai sang Ở nhà trong Hồ sơ → không mất đánh dấu âm thầm', async () => {
      const pg = await newPage(browser); await open(pg);
      const items = await pg.evaluate(() => __F.rows(document.getElementById('tList')).map(e => e.id));
      await pg.click(`[data-ck="${items[0]}"]`); await pg.click(`[data-ck="${items[1]}"]`);
      await tab(pg, 'profile'); await pg.click('#pLoc [data-loc="1|home"]'); await tab(pg, 'today');
      const r = await pg.evaluate(() => ({ title: document.getElementById('tTitle').textContent, on: document.querySelectorAll('.ckb.on').length, btn: (document.getElementById('wDone') || {}).textContent || '(không có nút Lưu)' }));
      await tab(pg, 'profile'); await pg.click('#pLoc [data-loc="1|gym"]'); await tab(pg, 'today');
      const back = await pg.evaluate(() => document.querySelectorAll('.ckb.on').length);
      rec('W4', 'Đã tích 2 bài rồi đổi hôm nay sang Ở nhà ở Hồ sơ → giữ hoặc cảnh báo đánh dấu', r.on >= 2 || /cảnh báo/.test(r.btn), `tiêu đề "${r.title}", còn ${r.on} tích, nút: ${r.btn}; đổi lại Phòng tập → ${back} tích hiện lại`);
      await pg.__ctx.close();
    });

    await step('W5', 'Đổi bài "Chỉ hôm nay" (2 lần bấm) → Hôm nay đổi, lộ trình tuần sau giữ bài cũ', async () => {
      const pg = await newPage(browser); await open(pg);
      const it = await pg.evaluate(() => __F.rows(document.getElementById('tList'))[1]);
      await pg.click(`#tList [data-ex="${it.id}"] [data-swap]`); await pg.waitForTimeout(100);
      const optTxt = await pg.evaluate(cur => [...document.querySelectorAll('#mDlg [data-pick*="|today|"]')].map(b => b.dataset.pick.split('|')[1]).filter(x => x !== cur), it.id);
      const curHasBtn = await pg.evaluate(cur => !!document.querySelector(`#mDlg [data-pick*="|${cur}|today|"]`), it.id);
      const opt = await pg.$(`#mDlg [data-pick*="|${optTxt[0]}|today|"]`);
      await opt.click(); await pg.waitForTimeout(100);
      const now = await pg.evaluate(() => __F.rows(document.getElementById('tList')).map(e => e.id));
      await tab(pg, 'plan');
      const nextMon = await pg.evaluate(() => __F.road().filter(d => !/past|rest/.test(d.cls) && !/Hôm nay/.test(d.dt)).map(d => d.ex.map(e => e.id)));
      const ok = now[1] === optTxt[0] && now[1] !== it.id && nextMon.some(x => x.includes(it.id)) && !nextMon.some(x => x.includes(now[1]));
      rec('W5', 'Đổi bài "Chỉ hôm nay" → Hôm nay đổi bài', ok, `${it.id} → ${now[1]} (chọn ${optTxt[0]}); bài đang dùng vẫn có nút "Chỉ hôm nay"=${curHasBtn}; các buổi sau vẫn dùng ${it.id}: ${nextMon.some(x => x.includes(it.id))}, có ${now[1]}: ${nextMon.some(x => x.includes(now[1]))}`);
      await pg.__ctx.close();
    });

    /* ---------- 4. Tải lại không mất dữ liệu ---------- */
    await step('R1', 'Tải lại: hồ sơ, nơi tập, dụng cụ nhà, đổi bài luôn dùng, tab dụng cụ', async () => {
      const pg = await newPage(browser); await open(pg); await tab(pg, 'profile');
      await pg.fill('#pW', '72.5'); await pg.click('#pLoc [data-loc="5|home"]');
      await pg.click('#pDays button[data-v="2"]');
      await pg.click('#locTab [data-v=home]'); await pg.click('#homeE button:has-text("Dây kháng lực")');
      await pg.click('#locTab [data-v=gym]'); await pg.click('#gymM .tile[data-v="treadmill"]');
      await pg.waitForTimeout(900); // chờ debounce lưu 700 ms
      const P0 = await pg.evaluate(() => JSON.stringify({ w: gymDebug.P.w, days: gymDebug.P.days.slice().sort(), homeDays: gymDebug.P.homeDays, homeEq: gymDebug.P.homeEq.slice().sort(), gym: (gymDebug.P.gym || []).length }));
      await pg.reload(); await pg.waitForTimeout(700);
      const P1 = await pg.evaluate(() => JSON.stringify({ w: gymDebug.P.w, days: gymDebug.P.days.slice().sort(), homeDays: gymDebug.P.homeDays, homeEq: gymDebug.P.homeEq.slice().sort(), gym: (gymDebug.P.gym || []).length }));
      const ui = await pg.evaluate(() => ({ w: document.getElementById('pW').value, fri: (document.querySelector('#pLoc [data-loc="5|home"]') || {}).getAttribute?.('aria-pressed') }));
      rec('R1', 'Tải lại không mất: cân nặng, ngày tập, nơi tập, dụng cụ nhà, máy phòng tập', P0 === P1 && ui.w === '72.5' && ui.fri === 'true', `trước ${P0}; sau ${P1}; ô cân nặng=${ui.w}, T6 Ở nhà=${ui.fri}`);
      // tải lại ngay (<700 ms) sau khi đổi → có mất không
      await tab(pg, 'profile'); await pg.click('#pLoc [data-loc="3|home"]'); await pg.reload(); await pg.waitForTimeout(700);
      const quick = await pg.evaluate(() => gymDebug.P.homeDays.includes(3));
      rec('R2', 'Đổi nơi tập rồi tải lại/đóng ngay (< 0,7 s) vẫn giữ thay đổi', quick, quick ? 'giữ' : 'MẤT: lưu hồ sơ trễ 700 ms (debounce) nên đóng app ngay sau khi bấm sẽ mất thay đổi');
      allErrs.push(...pg.__errs);
      await pg.__ctx.close();
    });

    /* ---------- 5–8. Di động ---------- */
    await step('M1', 'Vùng chạm ≥40 px ở 6 tab + trạng thái mở (tích, lý do, ghi hiệp, hộp đổi bài)', async () => {
      const pg = await newPage(browser); await open(pg);
      const out = {};
      for (const v of VIEWS) { await tab(pg, v); out[v] = await pg.evaluate(() => __F.smallTargets()); }
      await tab(pg, 'today');
      const ids = await pg.evaluate(() => __F.rows(document.getElementById('tList')).map(e => e.id));
      await pg.click(`[data-ck="${ids[0]}"]`); await pg.click(`[data-skip="${ids[1]}"]`); await pg.click('#wStart');
      out['today-live'] = await pg.evaluate(() => __F.smallTargets());
      await pg.click(`#tList [data-ex="${ids[2]}"] [data-swap]`); await pg.waitForTimeout(100);
      out['swap-dialog'] = await pg.evaluate(() => __F.smallTargets().filter(x => true));
      await pg.keyboard.press('Escape');
      await tab(pg, 'plan'); await pg.evaluate(() => document.querySelectorAll('#plDays details').forEach(d => d.open = true));
      out['plan-open'] = await pg.evaluate(() => __F.smallTargets());
      const bad = Object.entries(out).filter(([, v]) => v.length);
      rec('M1', 'Vùng chạm ≥40×40 px (6 tab + trạng thái đang ghi + hộp đổi bài)', !bad.length, bad.map(([k, v]) => `${k}: ${v.length} (${[...new Set(v)].slice(0, 3).join('; ')})`).join(' | ') || 'không có phần tử nhỏ');
      allErrs.push(...pg.__errs);
      await pg.__ctx.close();
    });

    await step('M2', 'Không tràn ngang ở 360 px (6 tab + trạng thái đang ghi + đổi bài)', async () => {
      const pg = await newPage(browser, { viewport: { width: 360, height: 740 } }); await open(pg);
      const out = {};
      for (const v of VIEWS) { await tab(pg, v); out[v] = await pg.evaluate(() => __F.overflow()); }
      await tab(pg, 'profile'); await pg.click('#locTab [data-v=home]'); out['profile-home'] = await pg.evaluate(() => __F.overflow());
      await tab(pg, 'today');
      const ids = await pg.evaluate(() => __F.rows(document.getElementById('tList')).map(e => e.id));
      await pg.click(`[data-ck="${ids[0]}"]`); await pg.click(`[data-skip="${ids[1]}"]`); await pg.click('#wStart');
      out['today-live'] = await pg.evaluate(() => __F.overflow());
      await tab(pg, 'plan'); await pg.evaluate(() => document.querySelectorAll('#plDays details, details').forEach(d => d.open = true));
      out['plan-open'] = await pg.evaluate(() => __F.overflow());
      const bad = Object.entries(out).filter(([, v]) => v.sw > v.W || v.n);
      rec('M2', 'Không tràn ngang ở 360 px (6 tab, tab Hồ sơ ở nhà, đang ghi hiệp, lộ trình mở hết)', !bad.length, bad.map(([k, v]) => `${k}: scrollWidth ${v.sw}/${v.W}, ${v.n} phần tử lố (${v.out.join(', ')})`).join(' | ') || Object.entries(out).map(([k, v]) => `${k} ${v.sw}`).join(', '));
      allErrs.push(...pg.__errs);
      await pg.__ctx.close();
    });

    await step('M3', 'Thanh tab 6 mục vừa màn hình 390 và 360 px, chữ không bị cắt, mục đang mở nổi bật', async () => {
      const det = [];let ok = true;
      for (const w of [390, 360, 320]) {
        const pg = await newPage(browser, { viewport: { width: w, height: 800 } }); await open(pg); await tab(pg, 'profile');
        const r = await pg.evaluate(() => { const as = [...document.querySelectorAll('nav a')]; return { n: as.length, inView: as.filter(a => { const b = a.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth + .5; }).length, clipped: as.filter(a => a.scrollWidth > a.clientWidth + 1).map(a => a.textContent), minW: Math.min(...as.map(a => a.getBoundingClientRect().width)), minH: Math.min(...as.map(a => a.getBoundingClientRect().height)), font: getComputedStyle(as[0]).fontSize, cur: (document.querySelector('nav a[aria-current=page]') || {}).textContent, navScroll: document.querySelector('nav').scrollWidth > document.querySelector('nav').clientWidth + 1 }; });
        r.me = await pg.evaluate(() => { const m = document.getElementById('hdMe'); if (!m) return null; const b = m.getBoundingClientRect(); return { cur: m.getAttribute('aria-current'), w: b.width, h: b.height, inView: b.right <= innerWidth + .5 && b.top >= 0 }; });
        // v9: 4 tab dưới + icon Hồ sơ trên đầu (#hdMe) theo yêu cầu người dùng
        const good = (r.n === 6 ? r.inView === 6 && r.cur === 'Hồ sơ' : r.n === 4 && r.inView === 4 && r.me && r.me.cur === 'page' && r.me.w >= 40 && r.me.h >= 40 && r.me.inView) && !r.clipped.length && r.minH >= 40 && r.minW >= 40 && !r.navScroll;
        if (w !== 320) ok = ok && good;
        det.push(`${w}px: ${r.inView}/${r.n} mục, rộng ≥${Math.round(r.minW)} cao ≥${Math.round(r.minH)}, chữ ${r.font}, bị cắt [${r.clipped.join(', ')}], đang mở "${r.cur || (r.me && r.me.cur ? 'icon Hồ sơ' : '')}"${w === 320 ? ' (tham khảo)' : ''}`);
        await pg.__ctx.close();
      }
      rec('M3', 'Thanh tab 6 mục vừa màn hình 390 và 360 px', ok, det.join(' | '));
    });

    rec('J1', 'Không lỗi JS (pageerror/console.error) trong mọi luồng trên', !allErrs.length, allErrs.length ? [...new Set(allErrs)].slice(0, 4).join(' | ') : '0 lỗi');
  } finally { await browser.close(); }
  const pass = results.filter(r => r.pass).length;
  console.log(`\n=========== ${NAME} (tính năng mới v5): ${pass}/${results.length} đạt · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  fs.writeFileSync(path.join(__dirname, `result-${NAME}-feat.json`), JSON.stringify({ file: HTML, at: new Date().toISOString(), clock: MON, pass, total: results.length, results }, null, 1));
  process.exit(results.some(r => r.benchErr) ? 2 : 0);
})().catch(e => { console.error(e); process.exit(2); });

// dùng ở phía Node (cùng biểu thức với HOME_OK trong trang)
function __HOME_OK(t) { return /^(Không cần dụng cụ|Cần (Tạ đơn|tạ đơn hoặc kettlebell|ghế chắc chắn|Ghế tập phẳng|Thảm tập)( \+ (Tạ đơn|tạ đơn hoặc kettlebell|ghế chắc chắn|Ghế tập phẳng|Thảm tập))*)$/.test(t); }
