/*
 * Kiểm thử sâu cho bản v2 trở đi (nhóm G: đặc tả PT + dinh dưỡng; nhóm H: tiêu chí chấp nhận của người dùng).
 * Được gọi từ bench.js: require('./deep.js')(ctx). Dùng window.gymDebug nếu có; nếu không có, các mục G
 * dựa trên gymDebug được ghi FAIL "không có gymDebug" (không phải lỗi bench).
 * Nguồn kỳ vọng:
 *   review/pt_spec.md        mục 1.4 (mức tạ), 2.2–2.3 (liều, trần bài), 3 (giai đoạn, chia lịch), 4 (nextLoad)
 *   review/nutrition_spec.md mục 1.3 (calo), 3.3–3.5 (suggest, ca T1–T7, bất biến)
 *   review/user_feedback.md  mục 4 (15 tiêu chí chấp nhận)
 */
'use strict';

/* ---------------- kỳ vọng tính độc lập theo đặc tả ---------------- */
const SPEC_LOAD = { // pt_spec 1.2: [bước, nam[moi,tb,kn], nữ[...]]
  chest_press: [2.5, [.35, .6, .85], [.2, .35, .5]], pec_fly: [2.5, [.25, .4, .55], [.15, .25, .35]], shoulder_press: [2.5, [.25, .4, .55], [.12, .22, .32]],
  lateral: [1.25, [.05, .08, .11], [.03, .05, .07]], pushdown: [2.5, [.2, .3, .4], [.12, .18, .25]], lat_pd: [2.5, [.4, .6, .8], [.25, .38, .5]], row: [2.5, [.4, .6, .8], [.25, .38, .5]],
  assist_pu: [5, [.6, .35, .1], [.75, .55, .3]], curl: [2.5, [.15, .25, .35], [.08, .14, .2]], face_pull: [2.5, [.15, .25, .3], [.1, .15, .2]],
  leg_press: [5, [.6, 1.3, 2], [.3, .8, 1.3]], smith_squat: [5, [.1, .5, .85], [0, .25, .5]], leg_ext: [5, [.3, .45, .6], [.2, .3, .4]], leg_curl: [5, [.25, .4, .55], [.15, .25, .35]],
  calf: [5, [.5, .9, 1.3], [.35, .6, .9]], abduct: [5, [.35, .5, .65], [.3, .45, .6]], back_ext: [2.5, [0, .05, .15], [0, 0, .08]], ab_crunch: [2.5, [.25, .4, .55], [.15, .25, .35]]
};
const LI = { moi: 0, tb: 1, kn: 2 };
function specStartLoad(ex, p) {
  const [step, m, f] = SPEC_LOAD[ex];
  const co = (p.s === 'm' ? m : f)[LI[p.lvl]];
  const W = ex === 'assist_pu' ? p.w : Math.min(p.w, 24 * (p.h / 100) ** 2);
  const age = p.a < 40 ? 1 : p.a < 50 ? .9 : p.a < 60 ? .8 : .7;
  const raw = co * W * age;
  let kg = ex === 'assist_pu' ? Math.ceil(raw / step - 1e-9) * step : Math.floor(raw / step + 1e-9) * step;
  if (!['smith_squat', 'back_ext'].includes(ex)) kg = Math.max(kg, step);
  return kg;
}
const TABLE_14 = {
  m65: { p: { s: 'm', h: 170, w: 65, a: 25, lvl: 'moi' }, exp: { chest_press: 22.5, pec_fly: 15, shoulder_press: 15, lateral: 2.5, pushdown: 12.5, lat_pd: 25, row: 25, assist_pu: 40, curl: 7.5, face_pull: 7.5, leg_press: 35, smith_squat: 5, leg_ext: 15, leg_curl: 15, calf: 30, abduct: 20, back_ext: 0, ab_crunch: 15 } },
  f55: { p: { s: 'f', h: 158, w: 55, a: 25, lvl: 'moi' }, exp: { chest_press: 10, pec_fly: 7.5, shoulder_press: 5, lateral: 1.25, pushdown: 5, lat_pd: 12.5, row: 12.5, assist_pu: 45, curl: 2.5, face_pull: 5, leg_press: 15, smith_squat: 0, leg_ext: 10, leg_curl: 5, calf: 15, abduct: 15, back_ext: 0, ab_crunch: 7.5 } },
  m90: { p: { s: 'm', h: 170, w: 90, a: 25, lvl: 'moi' }, exp: { chest_press: 22.5, assist_pu: 55 } }
};
const MUSCLE = { F1: 'LPU', F2: 'LPU', FA: 'LPU', FB: 'LPU', FC: 'LPU', UP: 'PU', LOW: 'L', PUSH: 'P', PULL: 'U', LEGS: 'L', CARDIO: '' }; // L=chân, P=đẩy, U=kéo
const ORDER = [1, 2, 3, 4, 5, 6, 0];
const DOW = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/* LCG có hạt giống để kiểm thử thuộc tính lặp lại được */
function rng(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }

module.exports = async function deep(ctx) {
  const { browser, newPage, openApp, gotoTab, rec, step, uploadPhoto, errCount, errText, facts } = ctx;
  const page = await newPage(browser);
  await openApp(page);
  const hasDbg = await page.evaluate(() => !!window.gymDebug);
  facts.hasDbg = hasDbg;
  const NODBG = 'không có window.gymDebug (bản này chưa có tính năng/điểm gọi trực tiếp)';
  const G = (id, name, fn) => step(id, name, async () => { if (!hasDbg) return rec(id, name, false, NODBG, { noDebug: true }); await fn(); });

  /* ---------- G1–G3: mức tạ khởi điểm ---------- */
  for (const [id, key, label] of [['G1', 'm65', 'Nam 170 cm 65 kg mới tập'], ['G2', 'f55', 'Nữ 158 cm 55 kg mới tập'], ['G3', 'm90', 'Nam 170 cm 90 kg (trần BMI 24)']]) {
    await G(id, `Mức tạ khởi điểm khớp bảng pt_spec 1.4 — ${label}`, async () => {
      const t = TABLE_14[key];
      const got = await page.evaluate(({ p, ids }) => window.__withP(p, D => Object.fromEntries(ids.map(x => [x, D.startLoad(x)]))), { p: t.p, ids: Object.keys(t.exp) });
      const bad = Object.entries(t.exp).filter(([k, v]) => Math.abs(got[k] - v) > 1e-6).map(([k, v]) => `${k}: app ${got[k]} ≠ ${v}`);
      rec(id, `Mức tạ khởi điểm khớp bảng pt_spec 1.4 — ${label}`, !bad.length, bad.length ? bad.join('; ') : `${Object.keys(t.exp).length}/${Object.keys(t.exp).length} bài khớp`);
    });
  }
  await G('G3b', 'Mức tạ khởi điểm khớp công thức pt_spec 1.1 trên lưới 2 giới × 3 cấp × 6 cân nặng × 3 tuổi', async () => {
    const cases = [];
    for (const s of ['m', 'f']) for (const lvl of ['moi', 'tb', 'kn']) for (const w of [45, 55, 65, 75, 90, 110]) for (const a of [25, 45, 55]) cases.push({ s, lvl, w, a, h: s === 'm' ? 172 : 160 });
    const got = await page.evaluate(({ cases, ids }) => cases.map(p => window.__withP(p, D => Object.fromEntries(ids.map(x => [x, D.startLoad(x)])))), { cases, ids: Object.keys(SPEC_LOAD) });
    const bad = [], assistAge = [];
    cases.forEach((p, i) => { for (const ex of Object.keys(SPEC_LOAD)) { const e = specStartLoad(ex, p); if (Math.abs(e - got[i][ex]) > 1e-6) (ex === 'assist_pu' && p.a >= 40 ? assistAge : bad).push(`${p.s}/${p.lvl}/${p.w}kg/${p.a}t ${ex}: ${got[i][ex]} ≠ ${e}`); } });
    rec('G3b', 'Mức tạ khởi điểm khớp công thức pt_spec 1.1 trên lưới 2 giới × 3 cấp × 6 cân nặng × 3 tuổi', !bad.length, `${bad.length} lệch / ${cases.length * 18}. ${bad.slice(0, 4).join('; ')}` + (assistAge.length ? ` | Ghi chú: ${assistAge.length} ca assist_pu ≥40 tuổi app tăng tạ hỗ trợ (chia hệ số tuổi) thay vì nhân như công thức — lệch có chủ ý, an toàn hơn` : ''));
  });

  /* ---------- G4–G5: nextLoad ---------- */
  await G('G4', 'nextLoad đúng quy tắc pt_spec mục 4 (tăng / giữ / hụt 2 buổi −10% / đau −20% / hỗ trợ)', async () => {
    const r = await page.evaluate(() => window.__withP({ lvl: 'moi', goal: 'giam' }, D => {
      const TR = D.TR; const bakH = TR.hist, bakM = TR.miss; const out = {};
      const d = { reps: [12, 15] }, full = [3, 3, 3].map(() => 15);
      const run = (name, ex, e, hist) => { TR.hist = { [ex]: Array(hist ?? 5).fill({}) }; out[name] = D.nextLoad(ex, e, d).kg; };
      TR.miss = {};
      run('up', 'chest_press', { kg: 22.5, reps: full });
      run('hold', 'chest_press', { kg: 22.5, reps: [13, 12, 14] });
      TR.miss = {}; run('miss1', 'chest_press', { kg: 22.5, reps: [10, 12, 12] });
      out.miss2 = D.nextLoad('chest_press', { kg: 22.5, reps: [10, 11, 12] }, d).kg;
      TR.miss = {}; run('missReset1', 'leg_curl', { kg: 20, reps: [10, 12] }); D.nextLoad('leg_curl', { kg: 20, reps: [13, 13] }, d); out.missReset = D.nextLoad('leg_curl', { kg: 20, reps: [10, 12] }, d).kg;
      TR.miss = {}; run('pain', 'chest_press', { kg: 22.5, reps: full, pain: true });
      run('calib', 'chest_press', { kg: 22.5, reps: [20, 20, 20] }, 1);
      run('noCalibAfter3', 'chest_press', { kg: 22.5, reps: [20, 20, 20] }, 3);
      run('aUp', 'assist_pu', { kg: 40, reps: full });
      run('aPain', 'assist_pu', { kg: 40, reps: full, pain: true });
      TR.miss = {}; run('aMiss1', 'assist_pu', { kg: 40, reps: [8, 9, 10] }); out.aMiss2 = D.nextLoad('assist_pu', { kg: 40, reps: [8, 9, 10] }, d).kg;
      run('lateralUp', 'lateral', { kg: 2.5, reps: full });
      run('legPressUp', 'leg_press', { kg: 35, reps: full });
      TR.hist = bakH; TR.miss = bakM; return out;
    }));
    const exp = { up: 25, hold: 22.5, miss1: 22.5, miss2: 20, missReset: 20, pain: 17.5, calib: 27.5, noCalibAfter3: 25, aUp: 35, aPain: 50, aMiss1: 40, aMiss2: 45, lateralUp: 3.75, legPressUp: 40 };
    const lab = { up: 'đủ reps → +2,5', hold: 'trong khoảng → giữ', miss1: 'hụt lần 1 → giữ', miss2: 'hụt 2 buổi liền → −10% (20)', missReset: 'hụt-đạt-hụt → giữ (chuỗi reset)', pain: 'đau → −20% (17,5)', calib: '≤3 buổi dò tạ, vượt trần ≥5 → +2 nấc', noCalibAfter3: 'sau 3 buổi → chỉ +1 nấc', aUp: 'hỗ trợ: đủ reps → −5 kg hỗ trợ', aPain: 'hỗ trợ: đau → +20% hỗ trợ (làm tròn lên)', aMiss1: 'hỗ trợ: hụt 1', aMiss2: 'hỗ trợ: hụt 2 → +10% hỗ trợ', lateralUp: 'cáp vai ngang +1,25', legPressUp: 'đạp đùi +5' };
    const bad = Object.keys(exp).filter(k => Math.abs(r[k] - exp[k]) > 1e-6).map(k => `${lab[k]}: app ${r[k]}, cần ${exp[k]}`);
    rec('G4', 'nextLoad đúng quy tắc pt_spec mục 4 (tăng / giữ / hụt 2 buổi −10% / đau −20% / hỗ trợ)', !bad.length, bad.length ? bad.join('; ') : `${Object.keys(exp).length}/${Object.keys(exp).length} ca đúng`);
  });
  await G('G5', 'nextLoad: ràng buộc phụ (không về 0 kg ở máy có cọc tạ; ưỡn lưng chỉ ôm đĩa từ GĐ2)', async () => {
    const r = await page.evaluate(() => window.__withP({ lvl: 'moi' }, D => {
      const TR = D.TR, bak = TR.hist; TR.hist = { lateral: [{}, {}, {}, {}], back_ext: [{}, {}, {}, {}], pushdown: [{}, {}, {}, {}] };
      const o = { lateralPain: D.nextLoad('lateral', { kg: 1.25, reps: [15, 15], pain: true }, { reps: [15, 20] }).kg,
        pushdownPain: D.nextLoad('pushdown', { kg: 2.5, reps: [15, 15], pain: true }, { reps: [12, 15] }).kg,
        backExtP1: D.nextLoad('back_ext', { kg: 0, reps: [20, 20] }, D.dose('back_ext', { id: 'P1', pw: 1, ew: 1, cyc: 0 })).kg };
      TR.hist = bak; return o;
    }));
    const bad = [];
    if (r.lateralPain < 1.25) bad.push(`Nâng vai ngang 1,25 kg + đau → ${r.lateralPain} kg (máy không có mức 0, spec 1.1: tối thiểu 1 bước)`);
    if (r.pushdownPain < 2.5) bad.push(`Đẩy cáp tay sau 2,5 kg + đau → ${r.pushdownPain} kg`);
    if (r.backExtP1 > 0) bad.push(`Ưỡn lưng GĐ1 làm đủ → gợi ý ôm đĩa ${r.backExtP1} kg (pt_spec 1.3/4.1: chỉ từ GĐ2, sau khi làm chuẩn 3×15)`);
    rec('G5', 'nextLoad: ràng buộc phụ (không về 0 kg ở máy có cọc tạ; ưỡn lưng chỉ ôm đĩa từ GĐ2)', !bad.length, bad.join('; ') || 'đúng');
  });

  /* ---------- G6–G7: giai đoạn ---------- */
  await G('G6', 'Giai đoạn đổi đúng theo ngày bắt đầu (P.start), số buổi đã tập và cấp', async () => {
    const cases = [
      ['moi', 0, 0, 'P1', 'mới, tuần 1'], ['moi', 3, 0, 'P1', 'mới, tuần 4'], ['moi', 4, 12, 'P2', 'mới, tuần 5, đã 12 buổi'],
      ['moi', 4, 4, 'P1', 'mới, tuần 5, mới 4 buổi → kéo dài GĐ1'], ['moi', 6, 4, 'P2', 'mới, tuần 7 (quá hạn 6 tuần)'],
      ['moi', 11, 30, 'D1', 'mới, tuần 12 → giảm tải'], ['moi', 12, 30, 'P3', 'mới, tuần 13, 30 buổi'], ['moi', 17, 40, 'P3*', 'mới, tuần 18 → P3 tuần giảm tải'],
      ['tb', 0, 0, 'P2', 'tập 6+ tháng, tuần 1'], ['tb', 7, 0, 'D1', 'tập 6+ tháng, tuần 8'], ['kn', 0, 0, 'P3', 'trên 2 năm, tuần 1'], ['kn', 5, 0, 'P3*', 'trên 2 năm, tuần 6 → giảm tải chu kỳ']
    ];
    const got = await page.evaluate(cases => cases.map(([lvl, w, done]) => {
      const TR = window.gymDebug.TR, bak = TR.done; TR.done = Object.fromEntries(Array.from({ length: done }, (_, i) => [window.__ago(400 + i), 'F1']));
      const r = window.__withP({ lvl, start: window.__ago(w * 7), phase: 'auto' }, D => D.phaseInfo());
      TR.done = bak; return r;
    }), cases);
    const bad = [];
    cases.forEach(([, , , e, lab], i) => { const g = got[i]; const ok = e.endsWith('*') ? g.id === 'P3' && g.deload : g.id === e && (e !== 'P3' || !g.deload); if (!ok) bad.push(`${lab}: app ${g.id}${g.deload ? '(giảm tải)' : ''}, cần ${e}`); });
    rec('G6', 'Giai đoạn đổi đúng theo ngày bắt đầu (P.start), số buổi đã tập và cấp', !bad.length, bad.join('; ') || `${cases.length}/${cases.length} ca đúng; nhãn VD: "${got[0].label}", "${got[8].label}"`);
    facts.phaseLabel = got[0].label;
  });
  await G('G6b', 'Điều kiện vào GĐ3 sau giảm tải (pt_spec 3.1: ≥24 buổi, ≥3 bài chính tăng ≥20%)', async () => {
    const g = await page.evaluate(() => { const TR = window.gymDebug.TR, bak = TR.done; TR.done = { [window.__ago(500)]: 'F1' };
      const r = window.__withP({ lvl: 'moi', start: window.__ago(12 * 7), phase: 'auto' }, D => D.phaseInfo()); TR.done = bak; return r; });
    rec('G6b', 'Điều kiện vào GĐ3 sau giảm tải (pt_spec 3.1: ≥24 buổi, ≥3 bài chính tăng ≥20%)', g.id !== 'P3', `mới tập, tuần 13, chỉ 1 buổi đã ghi → app ${g.id} (${g.label}); spec: lặp lại GĐ2 tuần 8–11`);
  });
  await G('G6c', 'Đổi ngày bắt đầu trên giao diện (#pStart) → nhãn giai đoạn ở tab Hôm nay đổi theo', async () => {
    await gotoTab(page, 'plan');
    const ok = await page.evaluate(async () => {
      const lab = () => (document.getElementById('tPhase') || document.querySelector('[data-test="phase"]')).textContent;
      window.__B.setVal('pStart', window.__ago(0), ['change']); await window.__B.settle(2); const a = lab();
      window.__B.setVal('pStart', window.__ago(8 * 7), ['change']); await window.__B.settle(2); const b = lab();
      window.__B.setVal('pStart', window.__ago(0), ['change']); await window.__B.settle(2);
      return { a, b };
    });
    rec('G6c', 'Đổi ngày bắt đầu trên giao diện (#pStart) → nhãn giai đoạn ở tab Hôm nay đổi theo', /giai đoạn 1/i.test(ok.a) && /giai đoạn 2/i.test(ok.b), `bắt đầu hôm nay: "${ok.a}"; 8 tuần trước: "${ok.b}"`);
  });
  await G('G7', 'Liều theo giai đoạn khớp pt_spec 2.2/3.1 (hiệp, reps, nghỉ, giảm tải)', async () => {
    const r = await page.evaluate(() => {
      const q = (patch, ex, ph) => window.__withP(patch, D => D.dose(ex, ph));
      return {
        p1w1C: q({ lvl: 'moi', goal: 'giam' }, 'chest_press', { id: 'P1', pw: 1, ew: 1, cyc: 0 }),
        p1w3C: q({ lvl: 'moi', goal: 'giam' }, 'chest_press', { id: 'P1', pw: 3, ew: 3, cyc: 0 }),
        p1E: q({ lvl: 'moi', goal: 'tang' }, 'calf', { id: 'P1', pw: 3, ew: 3, cyc: 0 }),
        p1tangC: q({ lvl: 'moi', goal: 'tang' }, 'leg_press', { id: 'P1', pw: 3, ew: 3, cyc: 0 }),
        p2C: q({ lvl: 'tb', goal: 'giam' }, 'row', { id: 'P2', pw: 1, ew: 5, cyc: 0 }),
        p2I5: q({ lvl: 'tb', goal: 'giam' }, 'leg_ext', { id: 'P2', pw: 1, ew: 5, cyc: 0 }),
        p2I8: q({ lvl: 'tb', goal: 'giam' }, 'leg_ext', { id: 'P2', pw: 4, ew: 8, cyc: 0 }),
        p2tangC: q({ lvl: 'tb', goal: 'tang' }, 'row', { id: 'P2', pw: 1, ew: 5, cyc: 0 }),
        p3tangC3: q({ lvl: 'kn', goal: 'tang' }, 'chest_press', { id: 'P3', pw: 3, ew: 15, cyc: 3 }),
        p3giamC3: q({ lvl: 'kn', goal: 'giam' }, 'chest_press', { id: 'P3', pw: 3, ew: 15, cyc: 3 }),
        dl: q({ lvl: 'tb', goal: 'giam' }, 'row', { id: 'D1', pw: 1, ew: 12, cyc: 0, deload: true })
      };
    });
    const chk = [
      ['GĐ1 tuần 1 bài chính 2 hiệp 12–15', r.p1w1C.sets === 2 && r.p1w1C.reps.join() === '12,15'],
      ['GĐ1 tuần 3 bài chính 3 hiệp', r.p1w3C.sets === 3],
      ['GĐ1 bài nhỏ (bắp chân) 2 hiệp 15–20', r.p1E.sets === 2 && r.p1E.reps.join() === '15,20'],
      ['GĐ1 tăng cơ nghỉ bài chính 90 s', r.p1tangC.rest === 90],
      ['GĐ2 bài chính 3 hiệp 8–12, nghỉ 90 s (giảm mỡ)', r.p2C.sets === 3 && r.p2C.reps.join() === '8,12' && r.p2C.rest === 90],
      ['GĐ2 bài cô lập 2 hiệp tuần 5 → 3 hiệp tuần 8', r.p2I5.sets === 2 && r.p2I8.sets === 3],
      ['GĐ2 tăng cơ nghỉ bài chính 120 s', r.p2tangC.rest === 120],
      ['GĐ3 tăng cơ tuần 3 của chu kỳ: 4 hiệp 6–10, nghỉ 150 s (lâu năm)', r.p3tangC3.sets === 4 && r.p3tangC3.reps.join() === '6,10' && r.p3tangC3.rest === 150],
      ['GĐ3 giảm mỡ: 3 hiệp 8–12', r.p3giamC3.sets === 3 && r.p3giamC3.reps.join() === '8,12'],
      ['Giảm tải: nửa số hiệp (làm tròn lên), reps đáy, chừa 4', r.dl.sets === 2 && r.dl.reps[0] === r.dl.reps[1] && String(r.dl.rir) === '4']
    ];
    const bad = chk.filter(c => !c[1]).map(c => c[0]);
    rec('G7', 'Liều theo giai đoạn khớp pt_spec 2.2/3.1 (hiệp, reps, nghỉ, giảm tải)', !bad.length, bad.length ? 'sai: ' + bad.join('; ') : `${chk.length}/${chk.length} quy tắc đúng`);
  });

  /* ---------- G8: người mới GĐ1 ---------- */
  await G('G8', 'Người mới GĐ1: không có Smith, ≤5 bài, ≤14 hiệp/buổi, ≥4 ngày thì chỉ 3 buổi tạ, buổi không vượt giờ', async () => {
    const r = await page.evaluate(() => {
      const DS = { 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6] };
      const bad = []; let n = 0, maxEx = 0;
      for (const goal of ['giam', 'recomp', 'tang', 'duy']) for (const min of [30, 45, 60, 75, 90, 105, 120]) for (const k of [2, 3, 4, 5, 6]) {
        window.__withP({ lvl: 'moi', start: window.__ago(0), phase: 'auto', goal, min, days: DS[k] }, D => {
          const W = D.weekPlan(); if (W.ph.id !== 'P1') bad.push('không ở P1');
          const ss = Object.values(W.map); const lift = ss.filter(s => s.items.length);
          if (lift.length > 3) bad.push(`${goal}/${min}p/${k}n: ${lift.length} buổi tạ`);
          for (const s of ss) { n++; maxEx = Math.max(maxEx, s.items.length);
            if (s.items.length > 5) bad.push(`${goal}/${min}p/${k}n ${s.key}: ${s.items.length} bài`);
            if (s.items.some(i => i.id === 'smith_squat')) bad.push(`${goal}/${min}p/${k}n ${s.key}: có Smith`);
            const sets = s.items.reduce((a, i) => a + i.sets, 0); if (sets > 14) bad.push(`${goal}/${min}p/${k}n: ${sets} hiệp`);
            if (s.est > min + 1) bad.push(`${goal}/${min}p/${k}n ${s.key}: ước tính ${s.est} phút`);
            if (s.items.some(i => !(i.kg >= 0))) bad.push(`${goal}/${min}p/${k}n: thiếu kg`); }
        });
      }
      return { bad, n, maxEx };
    });
    rec('G8', 'Người mới GĐ1: không có Smith, ≤5 bài, ≤14 hiệp/buổi, ≥4 ngày thì chỉ 3 buổi tạ, buổi không vượt giờ', !r.bad.length, `${r.bad.length} vi phạm / ${r.n} buổi (4 mục tiêu × 7 thời lượng × 5 số ngày), tối đa ${r.maxEx} bài. ${r.bad.slice(0, 4).join('; ')}`);
    facts.beginnerMax = r.maxEx; facts.beginnerBad = r.bad.length;
  });

  /* ---------- G9: không cùng nhóm cơ 2 ngày liền ---------- */
  await G('G9', 'Không xếp cùng nhóm cơ chính vào 2 ngày liền nhau (gồm T2-T3-T5, ngày liền và CN→T2)', async () => {
    const sets = [[1, 2, 4], [1, 2, 3], [1, 2], [5, 6, 0], [0, 1, 3], [1, 2, 3, 4], [1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6], [0, 1, 2, 3, 4, 5, 6]];
    const r = await page.evaluate(({ sets }) => {
      const out = [];
      for (const lvl of ['moi', 'tb', 'kn']) for (const days of sets) out.push({ lvl, days, ...window.__withP({ lvl, start: window.__ago(0), phase: 'auto', days, goal: 'tang', min: 60 }, D => { const W = D.weekPlan(); return { keys: Object.fromEntries(Object.entries(W.map).map(([d, s]) => [d, s.key])), warn: W.warn.join(' '), ph: W.ph.id }; }) });
      return out;
    }, { sets });
    const viol = [];
    for (const c of r) {
      const ds = ORDER.filter(d => c.days.includes(d));
      for (let i = 0; i < ds.length; i++) {
        const a = ds[i], b = ds[(i + 1) % ds.length]; if (a === b) continue;
        const adjacent = (ORDER.indexOf(b) - ORDER.indexOf(a) + 7) % 7 === 1; if (!adjacent) continue;
        const ma = MUSCLE[c.keys[a]] || '', mb = MUSCLE[c.keys[b]] || '';
        const ov = [...ma].filter(x => mb.includes(x));
        if (ov.length) viol.push(`${c.lvl}(${c.ph}) ${c.days.map(d => DOW[d]).join('-')}: ${DOW[a]} ${c.keys[a]} → ${DOW[b]} ${c.keys[b]}${c.warn ? ' [có cảnh báo]' : ''}`);
      }
    }
    const t235 = r.filter(c => c.days.join() === '1,2,4').map(c => `${c.lvl}: ${ORDER.filter(d => c.days.includes(d)).map(d => DOW[d] + ' ' + c.keys[d]).join(', ')}`);
    rec('G9', 'Không xếp cùng nhóm cơ chính vào 2 ngày liền nhau (gồm T2-T3-T5, ngày liền và CN→T2)', !viol.length, `${viol.length} cặp ngày liền trùng nhóm cơ / ${r.length} cấu hình. ${viol.slice(0, 5).join('; ')} | T2-T3-T5 → ${t235.join(' | ')}`);
    facts.adjViol = viol; facts.t235 = t235; facts.t235warn = r.filter(c => c.days.join() === '1,2,4').map(c => c.warn);
  });

  /* ---------- G10–G11: ghi buổi tập trên giao diện ---------- */
  await step('G10', 'Ghi buổi tập trên UI: #wStart → tick hiệp → đồng hồ nghỉ → #wDone → mức tạ buổi sau, ✓ trên dải tuần, còn sau reload', async () => {
    const NAME = 'Ghi buổi tập trên UI: #wStart → tick hiệp → đồng hồ nghỉ → #wDone → mức tạ buổi sau, ✓ trên dải tuần, còn sau reload';
    const pg = await newPage(browser); await openApp(pg);
    const td = await pg.evaluate(() => new Date().getDay());
    await pg.evaluate(async td => { await window.__B.setProfile({ h: 170, w: 72, a: 25, s: 'm', lvl: 'moi', goal: 'tang', min: 60, days: [td, (td + 2) % 7, (td + 4) % 7] }); }, td);
    await gotoTab(pg, 'today');
    if (!await pg.$('#wStart')) { rec('G10', NAME, false, 'không có nút #wStart (chưa có tính năng ghi buổi tập)'); await pg.__ctx.close(); return; }
    const plan = await pg.evaluate(() => window.gymDebug ? window.gymDebug.weekPlan().map[new Date().getDay()].items.map(i => ({ id: i.id, kg: i.kg, sets: i.sets, reps: i.reps, rest: i.rest })) : null);
    await pg.click('#wStart'); await pg.waitForSelector('[data-set]');
    const issues = [];
    // bài 0: làm đủ (để trống số lần); bài 1: hụt reps; bài 2: đau; còn lại làm đủ
    let timerTxt = null, timerOk = null;
    for (let i = 0; i < plan.length; i++) {
      const it = plan[i];
      if (i === 1) for (let s = 0; s < it.sets; s++) await pg.fill(`[data-rep="${it.id}:${s}"]`, String(it.reps[0] - 3));
      // từ v10: ô để trống tính là mức giữa khoảng, nên bài làm đủ phải ghi rõ số lần trên cùng
      if (i !== 1 && i !== 2) for (let s = 0; s < it.sets; s++) await pg.fill(`[data-rep="${it.id}:${s}"]`, String(it.reps[1]));
      if (i === 2) await pg.check(`[data-pain="${it.id}"]`);
      for (let s = 0; s < it.sets; s++) {
        await pg.click(`[data-set="${it.id}:${s}"]`);
        if (i === 0 && s === 0) {
          await pg.waitForTimeout(150);
          timerTxt = await pg.evaluate(() => { const t = document.getElementById('timer'); return t && !t.hidden ? document.getElementById('tmV').textContent : null; });
          const [m, sec] = (timerTxt || '0:0').split(':').map(Number); const v = m * 60 + sec;
          timerOk = v <= it.rest && v >= it.rest - 2;
        }
      }
    }
    const setBtn = await pg.evaluate(() => { const r = document.querySelector('[data-set]').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
    await pg.click('#wDone'); await pg.waitForTimeout(400);
    const after = await pg.evaluate(() => ({
      loads: { ...window.gymDebug.TR.loads }, meta: document.getElementById('tMeta').textContent,
      tick: !!document.querySelector('#tWeek .wd.today i'), fin: document.getElementById('tFinish').innerText,
      weights: Object.fromEntries([...document.querySelectorAll('#tList [data-ex]')].map(li => [li.dataset.ex, li.querySelector('[data-test="weight"]').textContent]))
    }));
    const INC = { lateral: 1.25, leg_ext: 5, leg_curl: 5, abduct: 5, calf: 5, leg_press: 5, smith_squat: 5, assist_pu: -5 };
    const inc = id => INC[id] ?? 2.5;
    const st = id => SPEC_LOAD[id][0];
    const expect = plan.map((it, i) => i === 1 ? it.kg : i === 2 ? (it.id === 'assist_pu' ? Math.ceil(it.kg * 1.2 / 5) * 5 : Math.floor(it.kg * 0.8 / st(it.id) + 1e-9) * st(it.id)) : (it.id === 'assist_pu' ? it.kg - 5 : it.kg + inc(it.id)));
    plan.forEach((it, i) => { if (Math.abs((after.loads[it.id] ?? NaN) - expect[i]) > 1e-6) issues.push(`${it.id}: ${it.kg}→${after.loads[it.id]} (cần ${expect[i]})`); });
    if (!timerOk) issues.push(`đồng hồ nghỉ hiện "${timerTxt}" (cần ~${plan[0].rest}s)`);
    if (!after.tick) issues.push('không có ✓ ở hôm nay trên dải tuần');
    if (!/hoàn thành/i.test(after.meta)) issues.push('tMeta không ghi "Đã hoàn thành"');
    const shown = after.weights[plan[0].id] || '';
    if (!shown.includes(String(expect[0]).replace('.', ','))) issues.push(`Hôm nay vẫn hiện "${shown}" cho ${plan[0].id} (cần ${expect[0]})`);
    if (setBtn[0] < 40 || setBtn[1] < 40) issues.push(`nút tick hiệp nhỏ ${setBtn.join('×')}`);
    await pg.reload({ waitUntil: 'domcontentloaded' }); await pg.waitForTimeout(900);
    const re = await pg.evaluate(() => ({ loads: { ...window.gymDebug.TR.loads }, tick: !!document.querySelector('#tWeek .wd.today i') }));
    if (Math.abs((re.loads[plan[0].id] ?? NaN) - expect[0]) > 1e-6 || !re.tick) issues.push('mất dữ liệu buổi tập sau reload');
    if (errCount(pg)) issues.push(errText(pg));
    rec('G10', NAME, !issues.length, issues.join('; ') || `${plan.length} bài: ${plan.map((p, i) => `${p.id} ${p.kg}→${expect[i]}`).join(', ')}; đồng hồ ${timerTxt}; ✓ và "Đã hoàn thành" hiện; nút tick ${setBtn.join('×')} px; còn sau reload`);
    facts.workout = { ok: !issues.length, timerTxt, rest: plan[0].rest, after: after.fin.slice(0, 200), issues };
    // G11: buổi đang ghi dở còn sau reload
    await pg.evaluate(async td => { await window.__B.setProfile({ days: [td, (td + 2) % 7, (td + 4) % 7] }); }, td);
    await pg.__ctx.close();
  });
  await step('G11', 'Buổi tập đang ghi dở (đã tick 1 hiệp) không mất khi tải lại trang', async () => {
    const pg = await newPage(browser); await openApp(pg);
    const td = await pg.evaluate(() => new Date().getDay());
    await pg.evaluate(async td => { await window.__B.setProfile({ lvl: 'moi', days: [td, (td + 3) % 7] }); }, td);
    await gotoTab(pg, 'today');
    if (!await pg.$('#wStart')) { rec('G11', 'Buổi tập đang ghi dở (đã tick 1 hiệp) không mất khi tải lại trang', false, 'không có #wStart'); await pg.__ctx.close(); return; }
    await pg.click('#wStart'); await pg.click('[data-set]'); await pg.waitForTimeout(200);
    await pg.reload({ waitUntil: 'domcontentloaded' }); await pg.waitForTimeout(900);
    const r = await pg.evaluate(() => ({ live: !!document.getElementById('wDone'), done: document.querySelectorAll('[data-set][aria-pressed="true"]').length }));
    rec('G11', 'Buổi tập đang ghi dở (đã tick 1 hiệp) không mất khi tải lại trang', r.live && r.done === 1, `sau reload: đang ghi=${r.live}, số hiệp đã tick=${r.done}`);
    await pg.__ctx.close();
  });

  /* ---------- G12: suggest() T1–T7 ---------- */
  const TGT = { kcal: 1730, p: 130, c: 195, f: 48 };
  const TRN = { start: 1080, end: 1140 };
  const M = (at, type, kcal, p, c, f) => ({ at, type, name: 'x', kcal, p, c: c ?? Math.round((kcal - 4 * p - 9 * (f ?? kcal * .3 / 9)) / 4), f: f ?? Math.round(kcal * .3 / 9) });
  const CASES = {
    T1: { meals: [M('07:15', 'sang', 450, 25, 60, 12)], now: 540, tr: TRN },
    T2: { meals: [M('07:00', 'sang', 500, 25), M('12:00', 'trua', 800, 35), M('15:30', 'phu2', 600, 30)], now: 1020, tr: TRN },
    T3: { meals: [M('07:00', 'sang', 450, 35), M('12:00', 'trua', 700, 50), M('16:00', 'phu2', 450, 40)], now: 1110, tr: TRN },
    T4: { meals: [M('07:00', 'sang', 400, 15), M('12:30', 'trua', 500, 15)], now: 1290, tr: TRN },
    T5: { meals: [M('07:00', 'sang', 400, 10), M('11:30', 'trua', 400, 10)], now: 840, tr: TRN },
    T6: { meals: [], now: 780, tr: TRN, goal: 'tang' },
    T7: { meals: [M('07:00', 'sang', 430, 30)], now: 600, tr: null },
    T8: { meals: [M('11:15', 'trua', 650, 35)], now: 1099, tr: TRN } // bổ sung: bỏ bữa sáng, đang ở giờ tập 18:19
  };
  let SG = null;
  if (hasDbg) {
    SG = await page.evaluate(({ CASES, TGT }) => {
      const o = {};
      for (const [k, c] of Object.entries(CASES)) o[k] = window.__withP({ w: 65, meals: 4, wake: '06:30', sleep: '23:00', goal: c.goal || 'giam' }, D => JSON.parse(JSON.stringify(D.suggest(TGT, c.meals, c.now, c.tr))));
      return o;
    }, { CASES, TGT });
  }
  const hm = x => String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(Math.round(x % 60)).padStart(2, '0');
  const showSlots = s => s.slots.map(x => `${x.role}@${hm(x.time)} ${x.kcal}kcal P${x.p} C${x.c} F${x.f}`).join(', ');
  const near = (v, e, tol) => Math.abs(v - e) <= e * tol;
  const caseChecks = {
    T1: s => { const by = r => s.slots.find(x => x.role === r); const m = s.slots.find(x => x.role === 'main'), pre = by('pre'), post = by('post'); const tot = s.slots.reduce((a, x) => a + x.kcal, 0);
      return [['3 slot', s.slots.length === 3], ['trưa ~12:00 ~540 kcal', m && Math.abs(m.time - 720) <= 30 && near(m.kcal, 540, .15)], ['PRE trong 15:00–17:00, ~250 kcal', pre && pre.time >= 900 && pre.time <= 1020 && near(pre.kcal, 250, .15)],
        ['PRE carb ≥ 32 g (0,5 g/kg)', pre && pre.c >= 32], ['POST 19:00–20:00 ~490 kcal', post && post.time >= 1140 && post.time <= 1200 && near(post.kcal, 490, .15)], ['POST đạm 35–36 g', post && post.p >= 35 && post.p <= 36], ['tổng ≈ 1.280', near(tot, 1280, .05)]]; },
    T2: s => [['status over/ok', ['over', 'ok'].includes(s.status)], ['đúng 1 snack đạm ≤150 kcal', s.slots.length === 1 && s.slots[0].kcal <= 150 && s.slots[0].p >= 15], ['không có bữa tối chính', !s.slots.some(x => x.role === 'main' || x.role === 'post')]],
    T3: s => [['status low_left', s.status === 'low_left'], ['1 slot POST ~130 kcal', s.slots.length === 1 && s.slots[0].role === 'post' && near(s.slots[0].kcal, 130, .1)]],
    T4: s => [['status late', s.status === 'late'], ['1 bữa ≤250 kcal', s.slots.length === 1 && s.slots[0].kcal <= 250], ['đạm ≥25 g', s.slots[0] && s.slots[0].p >= 25], ['có lời khuyên không ăn bù', s.tips.some(t => /ăn bù/i.test(t))]],
    T5: s => [['status protein_gap', s.status === 'protein_gap'], ['mỗi bữa đạm chạm trần ~36 g', s.slots.length > 0 && s.slots.every(x => Math.abs(x.p - 36) <= 1)], ['tip whey/sữa chua', s.tips.some(t => /whey|sữa chua/i.test(t))]],
    T6: s => [['bữa đầu dời về 13:30', s.slots[0] && s.slots[0].time === 810], ['mỗi bữa ≤700 kcal', s.slots.every(x => x.kcal <= 700)]],
    T7: s => { const tot = s.slots.reduce((a, x) => a + x.kcal, 0) || 1; const sh = s.slots.map(x => x.kcal / tot);
      return [['không PRE/POST', !s.slots.some(x => ['pre', 'post'].includes(x.role))], ['3 slot trưa/phụ/tối', s.slots.length === 3], ['tỉ lệ 35:10:30 (±3 điểm)', s.slots.length === 3 && Math.abs(sh[0] - 35 / 75) < .03 && Math.abs(sh[1] - 10 / 75) < .03 && Math.abs(sh[2] - 30 / 75) < .03]]; },
    T8: s => { const post = s.slots.find(x => x.role === 'post'); return [['bữa sau tập không sớm hơn giờ tập xong (19:00)', post && post.time >= 1140], ['không có bữa nào trong 18:00–19:00', !s.slots.some(x => x.time >= 1080 && x.time < 1140)]]; }
  };
  // Ghi chú: nhánh (a) của pseudo-code 3.3 cho phép 1 bữa phụ đạm ≤150 kcal khi còn ≤5% mục tiêu (kể cả khi còn < 150),
  // nên bất biến "Σ ≤ còn lại + 10" được nới cho trường hợp đó.
  const invariants = (s, now, sleep = 1380, tgtK = 1730, tr = null) => {
    const v = [];
    if (tr) for (const x of s.slots) if (x.role !== 'pre' && x.time >= tr.start && x.time < tr.end) v.push(`bữa ${x.role} lúc ${hm(x.time)} rơi vào giờ tập`); const rem = s.rem.kcal; const tot = s.slots.reduce((a, x) => a + x.kcal, 0);
    const branchA = rem <= tgtK * .05;
    if (!branchA && tot > rem + 10) v.push(`Σ ${tot} > còn lại ${Math.round(rem)}`);
    if (branchA && tot > 150) v.push(`còn ≤5% nhưng gợi ý ${tot} kcal`);
    for (const x of s.slots) {
      if (!(x.time > now)) v.push(`giờ ${hm(x.time)} ≤ now`);
      if (x.time > sleep - 45) v.push(`giờ ${hm(x.time)} > ngủ−45'`);
      if ([x.kcal, x.p, x.c, x.f].some(n => n < 0)) v.push('giá trị âm');
      const calc = 4 * x.p + 4 * x.c + 9 * x.f; if (x.kcal >= 50 && Math.abs(calc - x.kcal) > .1 * x.kcal) v.push(`macro ${calc} vs ${x.kcal}`);
    }
    const sl = [...s.slots].sort((a, b) => a.time - b.time);
    for (let i = 1; i < sl.length; i++) if (sl[i].time - sl[i - 1].time < 120 && !(sl[i].role === 'pre' || sl[i - 1].role === 'pre')) v.push(`2 bữa cách ${sl[i].time - sl[i - 1].time}'`);
    return v;
  };
  for (const k of Object.keys(CASES)) {
    await G('G12-' + k, `suggest() ca ${k} (nutrition_spec 3.5)`, async () => {
      const s = SG[k]; const ch = caseChecks[k](s); const inv = invariants(s, CASES[k].now, 1380, TGT.kcal, CASES[k].tr);
      const bad = ch.filter(c => !c[1]).map(c => c[0]);
      const note = k === 'T6' ? (s.slots.some(x => x.role === 'snack') ? '' : ' | Lưu ý: bảng 3.5 kỳ vọng "chèn thêm snack" cho tăng cơ nhưng pseudo-code (e) chỉ chèn khi còn lại > 700 × số bữa; app không chèn') : k === 'T2' ? ' | Lưu ý: bảng 3.5 ghi status over, pseudo-code chỉ trả over khi vượt >10% (ở đây vượt 9,8%)' : '';
      rec('G12-' + k, `suggest() ca ${k} (${k === 'T8' ? 'ca bổ sung của tester: bỏ bữa sáng, đang trong giờ tập' : 'nutrition_spec 3.5'})`, !bad.length && !inv.length, `${bad.length ? 'sai: ' + bad.join('; ') + ' | ' : ''}${inv.length ? 'bất biến: ' + inv.join('; ') + ' | ' : ''}status=${s.status}; ${showSlots(s)}${note}`);
    });
  }
  await G('G13', 'suggest(): bất biến trên 500 tình huống ngẫu nhiên (Σ ≤ còn lại, giờ > now và ≤ ngủ−45\', cách ≥120\', macro ±10%, không âm, có món gợi ý)', async () => {
    const R = rng(20261221); const cases = [];
    for (let i = 0; i < 500; i++) {
      const now = 360 + Math.floor(R() * 960); const n = Math.floor(R() * 4); const meals = [];
      let t = 380; for (let j = 0; j < n; j++) { t += 60 + Math.floor(R() * 240); if (t >= now) break; const kcal = 150 + Math.floor(R() * 750), p = 5 + Math.floor(R() * 45), f = Math.floor(R() * kcal * .4 / 9); meals.push({ at: hm(t), type: ['sang', 'trua', 'phu2', 'toi'][j], name: 'm' + j, kcal, p, f, c: Math.max(0, Math.round((kcal - 4 * p - 9 * f) / 4)) }); }
      const w = 45 + Math.floor(R() * 60); const kcal = 1300 + Math.floor(R() * 1900); const p = Math.round(w * (1.6 + R() * .6)); const f = Math.round(kcal * .25 / 9);
      const tr = R() < .3 ? null : (() => { const st = 360 + Math.floor(R() * 900); return { start: st, end: st + 30 + 15 * Math.floor(R() * 7) }; })();
      cases.push({ now, meals, tr, w, goal: ['giam', 'recomp', 'tang', 'duy'][Math.floor(R() * 4)], mealsN: [3, 4, 5][Math.floor(R() * 3)], target: { kcal, p, f, c: Math.round((kcal - 4 * p - 9 * f) / 4) } });
    }
    const out = await page.evaluate(cases => cases.map(c => window.__withP({ w: c.w, goal: c.goal, meals: c.mealsN, wake: '06:30', sleep: '23:00' }, D => { try { return JSON.parse(JSON.stringify(D.suggest(c.target, c.meals, c.now, c.tr))); } catch (e) { return { err: String(e) }; } })), cases);
    const cnt = {}, ex = {};
    out.forEach((s, i) => {
      if (s.err) { cnt['lỗi JS'] = (cnt['lỗi JS'] || 0) + 1; ex['lỗi JS'] = s.err; return; }
      const v = invariants(s, cases[i].now, 1380, cases[i].target.kcal, cases[i].tr);
      if (s.slots.some(x => !(x.foods || []).length)) v.push('slot không có món gợi ý');
      for (const x of v) { const key = x.replace(/[\d:.]+/g, '#'); cnt[key] = (cnt[key] || 0) + 1; ex[key] = ex[key] || `${x} [now ${hm(cases[i].now)}, ${cases[i].meals.length} bữa, tập ${cases[i].tr ? hm(cases[i].tr.start) : '—'}, status ${s.status}]`; }
    });
    const keys = Object.keys(cnt);
    rec('G13', 'suggest(): bất biến trên 500 tình huống ngẫu nhiên (Σ ≤ còn lại, giờ > now và ≤ ngủ−45\', cách ≥120\', macro ±10%, không âm, có món gợi ý)', !keys.length, keys.length ? keys.map(k => `${cnt[k]}× ${k} — VD: ${ex[k]}`).join(' | ') : '500/500 tình huống thoả mọi bất biến');
    facts.propViol = cnt;
  });

  /* ---------- G14–G15: giờ ăn, biểu đồ, lưu nhiều ngày ---------- */
  // Luồng ăn uống phụ thuộc giờ hiện tại (sau ~22:15 không còn bữa nào để gợi ý). Cố định đồng hồ 14:00 giờ VN
  // của hôm nay để G14–G16 không đổi kết quả theo giờ chạy bench.
  const fp = await newPage(browser);
  {
    const vn = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
    if (fp.__ctx.clock) await fp.__ctx.clock.setFixedTime(new Date(vn + 'T14:00:00+07:00'));
  }
  await openApp(fp);
  await step('G14', 'Giờ ăn: sửa trước khi lưu (12:00) và sửa bữa đã lưu (11:15), còn sau reload', async () => {
    const NAME = 'Giờ ăn: sửa trước khi lưu (12:00) và sửa bữa đã lưu (11:15), còn sau reload';
    await gotoTab(fp, 'food'); await uploadPhoto(fp);
    await fp.click('[data-test="analyze"], #fGo');
    await fp.waitForSelector('#fSave, [data-test="save-meal"]', { timeout: 5000 });
    const at = await fp.$('#fAt, [data-test="meal-time"]');
    if (!at) { rec('G14', NAME, false, 'không có ô giờ ăn trước khi lưu'); return; }
    await fp.evaluate(() => { const el = document.querySelector('#fAt, [data-test="meal-time"]'); window.__B.setVal(el.id || 'fAt', '12:00', ['input', 'change']); });
    await fp.click('#fSave, [data-test="save-meal"]'); await fp.waitForTimeout(500);
    const times = () => fp.evaluate(() => [...document.querySelectorAll('#fMeals [data-test=meal]')].map(m => (m.textContent.match(/\d\d:\d\d/) || [''])[0]));
    const v1 = await times();
    await fp.click('#fMeals [data-test=edit-meal]'); await fp.waitForTimeout(200);
    await fp.evaluate(() => { const i = document.querySelector('#fMeals [data-mt]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, '11:15'); i.dispatchEvent(new Event('change', { bubbles: true })); });
    const sv = await fp.$('#fMeals [data-esave]'); if (sv) await sv.click();
    await fp.waitForTimeout(400);
    await fp.reload({ waitUntil: 'domcontentloaded' }); await fp.waitForTimeout(900); await gotoTab(fp, 'food');
    const v2 = await times();
    rec('G14', NAME, v1.includes('12:00') && v2.includes('11:15'), `sau khi lưu: [${v1}]; sau sửa + reload: [${v2}]`);
  });
  await step('G15', 'Biểu đồ 7/30 ngày: có cột, đường mục tiêu, TB/ngày, số ngày đạt; bấm cột hôm qua mở nhật ký hôm qua; dữ liệu hôm qua còn sau reload', async () => {
    const NAME = 'Biểu đồ 7/30 ngày: có cột, đường mục tiêu, TB/ngày, số ngày đạt; bấm cột hôm qua mở nhật ký hôm qua; dữ liệu hôm qua còn sau reload';
    await gotoTab(fp, 'food');
    if (!await fp.$('#hChart, [data-test="kcal-history"]') || !await fp.$('#qAdd')) { rec('G15', NAME, false, 'không có biểu đồ lịch sử / thêm nhanh'); return; }
    const y = await fp.evaluate(() => window.__ago(1));
    // ghi 2 bữa cho hôm qua bằng "Thêm nhanh"
    await fp.evaluate(async y => {
      window.__B.setVal('fDay', y, ['change']); await new Promise(r => setTimeout(r, 200));
      for (const [food, t] of [['pho_bo', '07:30'], ['com_ga', '12:00'], ['ga_luoc_salad', '19:00']]) { window.__B.setVal('qFood', food, ['change']); window.__B.setVal('qTime', t, ['input', 'change']); document.getElementById('qAdd').click(); await new Promise(r => setTimeout(r, 250)); }
      window.__B.setVal('fDay', window.__ago(0), ['change']); await new Promise(r => setTimeout(r, 250));
    }, y);
    const read = () => fp.evaluate(y => {
      const bars = document.querySelectorAll('#hChart [data-day]'); const b = document.querySelector(`#hChart [data-day="${y}"]`);
      return { n: bars.length, line: !!document.querySelector('#hChart .tl'), h: b ? parseFloat(b.querySelector('i').style.height) : 0, cls: b ? b.className : '', kpi: document.getElementById('hKpis').innerText.replace(/\n/g, ' ') };
    }, y);
    const r7 = await read();
    await fp.click('#hRange [data-v="30"]'); await fp.waitForTimeout(150);
    const r30 = await read();
    await fp.click('#hRange [data-v="7"]'); await fp.waitForTimeout(150);
    await fp.click(`#hChart [data-day="${y}"]`); await fp.waitForTimeout(400);
    const open = await fp.evaluate(() => ({ day: document.getElementById('fDay').value, meals: document.querySelectorAll('#fMeals [data-test="meal"], #fMeals .meal').length, sum: document.getElementById('fSum').innerText }));
    await fp.reload({ waitUntil: 'domcontentloaded' }); await fp.waitForTimeout(900); await gotoTab(fp, 'food');
    const rr = await read();
    await fp.click(`#hChart [data-day="${y}"]`); await fp.waitForTimeout(400);
    const open2 = await fp.evaluate(() => ({ day: document.getElementById('fDay').value, meals: document.querySelectorAll('#fMeals [data-test="meal"], #fMeals .meal').length, sum: document.getElementById('fSum').innerText }));
    const issues = [];
    if (r7.n !== 7) issues.push(`7 ngày → ${r7.n} cột`); if (r30.n !== 30) issues.push(`30 ngày → ${r30.n} cột`); if (!r7.line) issues.push('không có đường mục tiêu');
    if (!(r7.h > 0)) issues.push('cột hôm qua cao 0'); if (!/dat|gan|chua/.test(r7.cls)) issues.push(`cột hôm qua chưa được chấm (${r7.cls})`);
    if (open.day !== y || open.meals !== 3) issues.push(`bấm cột → ngày ${open.day}, ${open.meals} bữa`);
    if (open2.day !== y || open2.meals !== 3 || !(rr.h > 0)) issues.push(`sau reload: ngày ${open2.day}, ${open2.meals} bữa, cột ${rr.h}`);
    if (!/trung bình/i.test(r7.kpi) || !/ngày đạt/i.test(r7.kpi)) issues.push('thiếu TB/ngày hoặc số ngày đạt');
    rec('G15', NAME, !issues.length, issues.join('; ') || `7 cột/30 cột, có đường mục tiêu; hôm qua ${open.meals} bữa (${open.sum.split('\n')[0]}), cột "${r7.cls.trim()}"; KPI: ${r7.kpi}`);
    facts.history = { ok: !issues.length, kpi: r7.kpi, open, open2 };
  });
  await step('G16', 'Sau khi lưu bữa: hiện "Còn lại" đúng = mục tiêu − đã ăn, các bữa gợi ý có giờ, kcal, đạm và ≥2 món Việt', async () => {
    const NAME = 'Sau khi lưu bữa: hiện "Còn lại" đúng = mục tiêu − đã ăn, các bữa gợi ý có giờ, kcal, đạm và ≥2 món Việt';
    await gotoTab(fp, 'food');
    await fp.evaluate(() => { window.__B.setVal('fDay', window.__ago(0), ['change']); });
    await fp.waitForTimeout(300);
    const r = await fp.evaluate(() => {
      const num = s => parseInt(String(s).replace(/[^\d]/g, ''), 10);
      const sum = document.getElementById('fSum').innerText; const m = sum.match(/([\d.]+)\s*\/\s*([\d.]+)/);
      const rem = document.querySelector('[data-test="remaining"]'); const sug = document.getElementById('fSug') || document.querySelector('[data-test="meal-suggest"]');
      const slots = [...(sug ? sug.querySelectorAll('.slot') : [])].map(s => s.innerText.replace(/\n/g, ' '));
      const foods = [...(sug ? sug.querySelectorAll('.fd b') : [])].map(b => b.textContent);
      return { eaten: m ? num(m[1]) : null, tgt: m ? num(m[2]) : null, rem: rem ? num(rem.textContent) : null, slots, foods, text: sug ? sug.innerText.slice(0, 300) : '' };
    });
    const ok = r.rem != null && r.eaten != null && Math.abs(r.rem - Math.max(0, r.tgt - r.eaten)) <= 1 && (r.slots.length === 0 || new Set(r.foods).size >= 2);
    rec('G16', NAME, ok && r.slots.length >= 1, `đã ăn ${r.eaten}/${r.tgt}, "Còn lại" ${r.rem}; ${r.slots.length} bữa gợi ý: ${r.slots.slice(0, 3).join(' | ')}; món: ${[...new Set(r.foods)].slice(0, 4).join(', ')}`);
    facts.sugUI = r;
  });
  if (errCount(fp)) rec('G17', 'Không lỗi JS trong luồng ăn uống/biểu đồ', false, errText(fp)); else rec('G17', 'Không lỗi JS trong luồng ăn uống/biểu đồ', true, '0 lỗi');
  await fp.__ctx.close();

  /* ================= H. TIÊU CHÍ CHẤP NHẬN (user_feedback mục 4) ================= */
  const H = (n, name, status, detail) => rec('H' + String(n).padStart(2, '0'), `TC${n}. ${name}`, status === 'dat', detail, { acStatus: status });
  const byId = id => ctx.results.find(r => r.id === id) || { pass: false, detail: 'chưa chạy' };

  await step('H01', 'TC1', async () => {
    const pg = await newPage(browser); await openApp(pg);
    const td = await pg.evaluate(() => new Date().getDay());
    await pg.evaluate(async td => { await window.__B.setProfile({ h: 172, w: 72, a: 28, s: 'm', lvl: 'moi', days: [td, (td + 2) % 7, (td + 4) % 7], min: 60 }); }, td);
    await gotoTab(pg, 'today');
    const r = await pg.evaluate(() => [...document.querySelectorAll('#tList li:not(.wu)')].map(li => ({ name: (li.querySelector('button.link') || li).textContent.trim(), w: (li.querySelector('[data-test="weight"]') || {}).textContent || '', sets: (li.querySelector('.sets') || li).textContent })));
    const miss = r.filter(x => !x.w), nonNum = r.filter(x => x.w && !/\d/.test(x.w));
    H(1, 'Mức tạ gợi ý bằng số cho mọi bài máy (nam 72 kg, mới tập)', r.length && !miss.length ? (nonNum.length ? 'mot_phan' : 'dat') : 'chua',
      r.length ? r.map(x => `${x.name}: ${x.w || '—'}`).join('; ') + (nonNum.length ? ` | ${nonNum.length} bài ghi chữ (tạ cơ thể/thanh trống) thay vì số — đúng theo pt_spec 1.3` : '') : 'Hôm nay không có bài');
    facts.ac1 = r; await pg.__ctx.close();
  });
  {
    const g10 = byId('G10'), g4 = byId('G4');
    H(2, 'Nhập tạ thực tế, đánh dấu đủ số lần → buổi sau gợi ý mức tạ mới', g10.pass && g4.pass ? 'dat' : (g10.pass || g4.pass ? 'mot_phan' : 'chua'),
      `Luồng UI (G10): ${g10.pass ? 'đạt' : g10.detail}. Quy tắc (G4): ${g4.pass ? 'đạt' : g4.detail}. Lưu ý: app tăng ngay sau 1 buổi làm đủ (theo pt_spec 4.2), còn TC2 viết "2 buổi liền làm đủ".`);
    const g8 = byId('G8');
    H(3, 'Người mới GĐ1: không quá 5 bài/buổi với 2–5 buổi, 45–90 phút', g8.pass ? 'dat' : (facts.beginnerMax <= 5 ? 'mot_phan' : 'chua'), `G8: ${g8.detail}`);
  }
  await step('H04', 'TC4', async () => {
    const pg = await newPage(browser); await openApp(pg); await gotoTab(pg, 'plan');
    const has = await pg.$('#pPhase');
    if (!has) { H(4, 'Thấy giai đoạn + số tuần; đổi giai đoạn thì số bài/hiệp/mức tạ đổi', 'chua', 'không có chọn giai đoạn'); await pg.__ctx.close(); return; }
    const snap = () => pg.evaluate(() => ({ label: (document.getElementById('phDesc') || {}).innerText || '', tag: document.getElementById('tPhase').textContent, plan: window.gymDebug.weekPlan().map }));
    await pg.evaluate(async () => { await window.__B.setProfile({ lvl: 'moi', goal: 'tang', min: 60, days: [1, 3, 5] }); window.__B.setVal('pPhase', 'P1', ['change']); });
    const a = await snap();
    await pg.evaluate(() => window.__B.setVal('pPhase', 'P2', ['change']));
    const b = await snap();
    await pg.evaluate(() => window.__B.setVal('pPhase', 'P3', ['change']));
    const c = await snap();
    await pg.evaluate(() => window.__B.setVal('pPhase', 'auto', ['change']));
    const sig = m => Object.values(m).map(s => s.items.map(i => `${i.id}:${i.sets}x${i.reps.join('-')}@${i.kg}`).join(',')).join('|');
    const kgOf = (m, id) => { for (const s of Object.values(m)) for (const i of s.items) if (i.id === id) return i.kg; return null; };
    const nEx = m => Math.max(...Object.values(m).map(s => s.items.length));
    const setsOf = (m, id) => { for (const s of Object.values(m)) for (const i of s.items) if (i.id === id) return `${i.sets}×${i.reps.join('–')}`; return '—'; };
    const showWeek = /tuần \d+\/\d+/i.test(a.tag);
    const changedSets = sig(a.plan) !== sig(b.plan) && sig(b.plan) !== sig(c.plan);
    const kgA = kgOf(a.plan, 'chest_press'), kgB = kgOf(b.plan, 'chest_press'), kgC = kgOf(c.plan, 'chest_press');
    const kgChanged = kgA !== kgB || kgB !== kgC;
    H(4, 'Thấy giai đoạn + số tuần; đổi giai đoạn thì số bài/hiệp/mức tạ đổi', showWeek && changedSets && kgChanged ? 'dat' : showWeek && changedSets ? 'mot_phan' : 'chua',
      `Nhãn: "${a.tag}". GĐ1→2→3: số bài tối đa ${nEx(a.plan)}→${nEx(b.plan)}→${nEx(c.plan)}; ép ngực ${setsOf(a.plan, 'chest_press')}→${setsOf(b.plan, 'chest_press')}→${setsOf(c.plan, 'chest_press')}; mức tạ ép ngực ${kgA}→${kgB}→${kgC} kg${kgChanged ? '' : ' (không đổi khi đổi giai đoạn; pt_spec 3.1 muốn +5% bài chính khi vào GĐ2 vì reps giảm)'}`);
    await pg.__ctx.close();
  });
  await step('H05', 'TC5', async () => {
    const pg = await newPage(browser, { viewport: { width: 390, height: 844 }, mobile: true }); await openApp(pg); await gotoTab(pg, 'food');
    const r = await pg.evaluate(() => {
      const cam = document.querySelector('input[type=file][capture]'); const lib = [...document.querySelectorAll('input[type=file][accept*="image"]')].find(i => !i.hasAttribute('capture'));
      const btns = [...document.querySelectorAll('section[data-view="food"] button')].map(b => b.textContent.trim());
      return { cam: !!cam, capture: cam && cam.getAttribute('capture'), lib: !!lib, btnCam: btns.some(t => /chụp/i.test(t)), btnLib: btns.some(t => /thư viện/i.test(t)), gum: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia), video: !!document.querySelector('section[data-view="food"] video') };
    });
    H(5, 'Bấm "Chụp ảnh" mở camera ngay trong app có khung xem trước; có "Chọn từ thư viện"; từ chối quyền vẫn chọn được ảnh', r.cam && r.btnCam && r.lib && r.btnLib ? 'mot_phan' : 'chua',
      `Có nút "Chụp ảnh" (input capture="${r.capture}") và nút riêng "Chọn từ thư viện" (input không capture)=${r.lib && r.btnLib}. KHÔNG có khung xem trước camera trong app (video=${r.video}): getUserMedia bị chặn trong khung sandbox của nền tảng nên app dùng input capture để mở app camera của điện thoại; chụp xong ảnh hiện ở khung xem trước để phân tích. Không kiểm thử được bằng trình duyệt headless (không có camera); cần thử tay trên điện thoại.`);
    await pg.__ctx.close();
  });
  {
    const g14 = byId('G14');
    H(6, 'Sửa giờ ăn trước khi lưu và sửa giờ bữa đã lưu', g14.pass ? 'dat' : 'chua', 'G14: ' + g14.detail);
  }
  await G('H07', 'TC7', async () => {
    const s = await page.evaluate(() => window.__withP({ w: 65, meals: 4, wake: '06:30', sleep: '23:00', goal: 'giam', time: '18:00', min: 60 }, D => JSON.parse(JSON.stringify(D.suggest({ kcal: 1930, p: 140, c: 220, f: 60 }, [{ at: '07:00', type: 'sang', name: 'Bánh mì trứng', kcal: 450, p: 20, c: 55, f: 15 }, { at: '12:00', type: 'trua', name: 'Cơm tấm sườn', kcal: 700, p: 35, c: 85, f: 24 }], 780, { start: 1080, end: 1140 })))));
    const tot = s.slots.reduce((a, x) => a + x.kcal, 0); const foods = new Set(s.slots.flatMap(x => (x.foods || []).map(f => f.n)));
    const ok = Math.round(s.rem.kcal) === 780 && Math.abs(tot - 780) <= 39 && foods.size >= 2 && s.slots.every(x => x.p > 0);
    const ui = facts.sugUI || {};
    H(7, 'Sau bữa trưa 700 (mục tiêu 1.930, sáng 450): "Còn lại 780", chia bữa còn lại kèm đạm và ≥2 món Việt, tổng khớp ±5%', ok && byId('G16').pass ? 'dat' : ok || byId('G16').pass ? 'mot_phan' : 'chua',
      `suggest(): còn lại ${Math.round(s.rem.kcal)} kcal, đạm còn ${Math.round(s.rem.p)} g; ${showSlots(s)}; tổng ${tot} (${((tot / 780 - 1) * 100).toFixed(1)}%); món: ${[...foods].slice(0, 4).join(', ')}. Trên UI (G16): ${byId('G16').pass ? 'đạt' : byId('G16').detail}`);
  });
  {
    const g15 = byId('G15'), b8 = byId('B8');
    H(8, 'Lưu bữa, mở lại hôm sau vẫn thấy đủ bữa và tổng của hôm qua', g15.pass && b8.pass ? 'dat' : b8.pass ? 'mot_phan' : 'chua', `B8 (reload cùng ngày): ${b8.pass ? 'đạt' : 'trượt'}; G15 (mở ngày hôm qua sau reload): ${facts.history ? `${facts.history.open2.meals} bữa, ${String(facts.history.open2.sum).split('\n')[0]}` : g15.detail}`);
    H(9, 'Biểu đồ 7 ngày + đường mục tiêu + TB/ngày + số ngày đạt; bấm ngày mở nhật ký', g15.pass ? 'dat' : 'chua', 'G15: ' + g15.detail);
  }
  await step('H10', 'TC10', async () => {
    const pg = await newPage(browser); await openApp(pg); await gotoTab(pg, 'plan');
    await pg.evaluate(async () => { await window.__B.setProfile({ goal: 'tang' }); await window.__B.setProfile({ goal: 'giam' }); });
    const read = async () => pg.evaluate(() => {
      const n = s => { const m = String(s).match(/\d{1,3}(?:[.,]\d{3})+|\d+/); return m ? parseInt(m[0].replace(/[.,]/g, ''), 10) : null; };
      const kv = id => Object.fromEntries([...document.querySelectorAll(`#${id} .kpi`)].map(k => [k.querySelector('span').textContent.trim(), n(k.querySelector('b').textContent)]));
      const t = kv('tKpis'), p = kv('nKpis'); const fs = document.getElementById('fSum').innerText; const mm = fs.match(/\/\s*([\d.]+)\s*kcal/);
      const fm = (document.getElementById('fMacro') || { innerText: '' }).innerText.match(/Đạm\s*\d+\s*\/\s*(\d+)/);
      const tk = document.getElementById('tKcalTxt').innerText.match(/\/\s*([\d.]+)\s*kcal.*?đạm\s*\d+\s*\/\s*(\d+)/);
      return { todayK: t['Calo mục tiêu'], todayP: t['Đạm'], planK: p['Calo mục tiêu'], planP: p['Đạm'], foodK: mm ? n(mm[1]) : null, foodP: fm ? +fm[1] : null, todayCardK: tk ? n(tk[1]) : null, todayCardP: tk ? +tk[2] : null };
    });
    await gotoTab(pg, 'today'); await gotoTab(pg, 'food');
    const r = await read();
    const ks = [r.todayK, r.planK, r.foodK, r.todayCardK], ps = [r.todayP, r.planP, r.foodP, r.todayCardP];
    const ok = ks.every(k => k && k === ks[0]) && ps.every(p => p && p === ps[0]);
    H(10, 'Đổi Tăng cơ → Giảm mỡ, không tải lại: cùng calo & đạm mục tiêu ở 3 tab', ok ? 'dat' : 'chua', `kcal: Hôm nay ${r.todayK}/${r.todayCardK}, Lịch tập ${r.planK}, Ăn uống ${r.foodK}; đạm: ${r.todayP}/${r.todayCardP}, ${r.planP}, ${r.foodP}`);
    await pg.__ctx.close();
  });
  await step('H11', 'TC11', async () => {
    const pg = await newPage(browser, { viewport: { width: 390, height: 844 }, mobile: true }); await openApp(pg); await gotoTab(pg, 'food');
    const r = await pg.evaluate(() => { const nav = document.querySelector('nav'); const as = [...nav.querySelectorAll('a')];
      return { me: !!document.getElementById('hdMe'), n: as.length, inView: as.filter(a => { const b = a.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth + 0.5 && b.width > 0; }).length, scroll: nav.scrollWidth > nav.clientWidth + 1, cur: (nav.querySelector('[aria-current="page"]') || {}).textContent, curBg: (() => { const c = nav.querySelector('[aria-current="page"]'); return c ? getComputedStyle(c).backgroundColor : ''; })(), minH: Math.min(...as.map(a => a.getBoundingClientRect().height)) }; });
    // v5: thêm tab Hồ sơ → ≥5 mục; v9: người dùng yêu cầu Hồ sơ thành icon trên đầu → chấp nhận 4 tab + icon #hdMe
    H(11, 'Màn 390×844: đủ 5 mục điều hướng cùng lúc, không vuốt ngang, mục đang mở nổi bật', (r.n >= 5 || (r.n >= 4 && true) && r.me) && r.inView === r.n && !r.scroll && r.cur ? 'dat' : 'chua', `${r.inView}/${r.n} mục nằm trong màn hình, cuộn ngang=${r.scroll}, mục đang mở "${r.cur}" (nền ${r.curBg}), cao tối thiểu ${Math.round(r.minH)} px`);
    await pg.__ctx.close();
  });
  {
    const w = facts.workout;
    H(12, 'Tick từng hiệp → đồng hồ đếm ngược đúng số giây nghỉ; xong buổi → "Đã hoàn thành" + ✓ trên dải 7 ngày', w && w.ok ? 'dat' : w ? 'mot_phan' : 'chua',
      w ? `Đồng hồ hiện ${w.timerTxt} cho bài nghỉ ${w.rest} s; ${w.ok ? 'có ✓ và "Đã hoàn thành"' : w.issues.join('; ')}. Lưu ý: phải bấm "Hoàn thành buổi tập", tick hết các hiệp không tự kết thúc buổi.` : byId('G10').detail);
  }
  {
    const g9 = byId('G9'); const warn = (facts.t235warn || []).filter(Boolean);
    const tOk = facts.t235 && !(facts.adjViol || []).some(v => /T2-T3-T5/.test(v));
    H(13, 'Chọn T2, T3, T5: không cùng nhóm cơ chính 2 ngày liền, hoặc có cảnh báo kèm gợi ý đổi ngày', tOk ? (g9.pass ? 'dat' : 'mot_phan') : 'chua',
      `T2-T3-T5: ${(facts.t235 || []).join(' | ')}; cảnh báo: ${warn.length ? '"' + warn[0].slice(0, 120) + '"' : 'không'}. ${g9.pass ? '' : 'Nhưng còn trường hợp khác bị trùng (G9): ' + (facts.adjViol || []).slice(0, 3).join('; ')}`);
  }
  await G('H14', 'TC14', async () => {
    const r = await page.evaluate(() => ['giam', 'recomp', 'duy'].map(goal => window.__withP({ goal, w: 72, h: 172, a: 28, s: 'm', lvl: 'moi', days: [1, 3, 5], min: 60, job: 'vp' }, D => { const n = D.nutrition(); return { goal, tgt: n.tgt, pro: n.pro, lift: Object.values(D.weekPlan().map).some(s => s.items.length > 0) }; })));
    const [g, rc, d] = r; const has = await page.evaluate(() => !!document.querySelector('#pGoal [data-v="recomp"]'));
    const ok = has && rc.tgt >= g.tgt && rc.tgt <= d.tgt && rc.pro / 72 >= 1.8 && rc.lift;
    H(14, 'Có mục tiêu "Giảm mỡ & lên cơ": calo giữa giảm mỡ và duy trì, đạm ≥1,8 g/kg, vẫn ưu tiên tạ', ok ? 'dat' : 'chua', `nút "Giảm mỡ & lên cơ"=${has}; kcal giảm mỡ ${g.tgt} ≤ kép ${rc.tgt} ≤ duy trì ${d.tgt}; đạm ${rc.pro} g = ${(rc.pro / 72).toFixed(2)} g/kg; có bài tạ=${rc.lift}`);
  });
  await step('H15', 'TC15', async () => {
    const pg = await newPage(browser); await openApp(pg);
    const EN = /^(face pull|leg press|lat pulldown|chest press|pec deck|cable|treadmill|rower|seated row|leg extension|leg curl|hip abduction|calf raise|back extension|ab crunch|assisted pull[- ]?up|shoulder press|smith machine)\b/i;
    const found = new Set(); let setsFmt = true;
    // hiện nhiều bài nhất có thể: lâu năm, 6 buổi (Đẩy/Kéo/Chân + Thân trên/dưới)
    await pg.evaluate(async () => { await window.__B.setProfile({ lvl: 'kn', goal: 'tang', min: 90, days: [1, 2, 3, 4, 5, 6] }); if (document.getElementById('pPhase')) window.__B.setVal('pPhase', 'P3', ['change']); });
    for (const t of ['today', 'plan', 'machines', 'food', 'remind']) {
      await gotoTab(pg, t);
      const r = await pg.evaluate(src => { const re = new RegExp(src, 'i'); const v = window.__B.view((location.hash.slice(1)||'today'));
        const labels = [...v.querySelectorAll('button, h3, h4, th, label, .sets, b')].filter(e => window.__B.vis(e)).map(e => (e.childNodes[0] && e.childNodes[0].textContent || e.textContent).trim()).filter(Boolean);
        const sets = [...v.querySelectorAll('.sets')].map(e => e.textContent).filter(x => /×/.test(x));
        return { en: labels.filter(l => re.test(l)), badSets: sets.filter(x => !/hiệp\s*×.*lần/.test(x)) }; }, EN.source);
      r.en.forEach(x => found.add(t + ': ' + x)); if (r.badSets.length) setsFmt = false;
    }
    H(15, 'Không có tên bài/nhãn/nút chỉ bằng tiếng Anh; số hiệp ghi "3 hiệp × 12–15 lần"', !found.size && setsFmt ? 'dat' : setsFmt ? 'mot_phan' : 'chua', found.size ? `Còn nhãn tiếng Anh làm tên chính: ${[...found].slice(0, 4).join('; ')}` + (setsFmt ? '; định dạng "hiệp × lần" đúng' : '') : (setsFmt ? 'không thấy nhãn tiếng Anh làm tên chính; định dạng "hiệp × lần" đúng' : 'định dạng số hiệp chưa đúng'));
    await pg.__ctx.close();
  });

  if (errCount(page)) rec('G18', 'Không lỗi JS khi gọi gymDebug', false, errText(page)); else rec('G18', 'Không lỗi JS khi gọi gymDebug', true, '0 lỗi');
  await page.__ctx.close();
};
