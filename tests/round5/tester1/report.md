# Báo cáo Tester 1: E2E mảng TẬP LUYỆN, vòng 5

- Bản đã test: `/home/user/gym-app/review/round5/app.html`, md5 `c36167672dd3493cdcbbe5f7642ef61d`. Tôi không sửa file app nào và không đụng vào `review/e2e/*`.
- Môi trường: Playwright Chromium headless, giả lập điện thoại (isMobile, hasTouch), viewport 390×844. Riêng DK1 chạy 360×740 ở chế độ tối. Locale vi-VN, giờ Asia/Ho_Chi_Minh, đồng hồ giả bắt đầu **T2 21/12/2026 17:30**. Test nhiều ngày thì dùng `setDay` (safeReload). Hồ sơ gieo sẵn `prof()` của lib.js: T2–T4–T6, 60 phút, người mới.
- Bộ test: `tester1/t1.js`. Lệnh chạy: `node /home/user/gym-app/review/round5/tester1/t1.js [--only WU,CD2]`. Kết quả nằm ở `tester1/result.json`, ảnh ở `tester1/shots/`.
- Tôi không lặp lại 87 test cũ (WK, PG, HM, SW1–2, MC1–4, EQ…). Bộ này chỉ phủ phần bộ cũ **chưa có**: ô tích Khởi động/Cardio/Giãn cơ, ngày cardio, lịch 4–7 buổi, chuyển giai đoạn và tuần giảm tải, tạ đơn của tôi/kettlebell, nơi tập theo ngày, đổi bài khi đã tích, chế độ tối 360px, và các thao tác lạ.

## 1. Tóm tắt

| | Số test |
|---|---|
| Tổng | **42** |
| PASS | **23** |
| FAIL (lỗi app) | **12** |
| WARN (quan sát hoặc góp ý, đặc tả chưa nói rõ) | **7** |
| Lỗi do test/môi trường | 0 còn lại. Đã gặp 3 lỗi do test và sửa xong (mục 5). safeReload phát hiện 2 lần đọc localStorage cũ và tự khắc phục được cả 2. |

Kết quả theo nhóm:

| Nhóm | Test | PASS / FAIL / WARN |
|---|---|---|
| WU: ô tích Khởi động/Cardio/Giãn cơ | WU1–WU8 | 2 / 2 / 4 |
| CD: ngày cardio | CD1–CD4 | 1 / 3 / 0 |
| DY: lịch 4–7 buổi | DY1–DY4 | 4 / 0 / 0 |
| PH: giai đoạn, giảm tải | PH1–PH4 | 1 / 3 / 0 |
| LD: tạ đơn, kettlebell, ở nhà | LD1–LD5 | 4 / 1 / 0 |
| HD: nơi tập theo ngày, qua nửa đêm | HD1–HD2 | 1 / 1 / 0 |
| SW: đổi bài | SW3–SW4 | 0 / 1 / 1 |
| MC: máy tập, preset AF | MC5–MC6 | 2 / 0 / 0 |
| DK: tối + 360px | DK1–DK2 | 1 / 1 / 0 |
| EX: khám phá | EX1–EX9 | 7 / 0 / 2 |

**Các phần chạy tốt:**
- Ô tích mới bấm được, đủ 48px, có aria-pressed, còn sau khi reload, tự trống khi sang ngày mới và có cả ở buổi tập tại nhà.
- Bấm đúp "Lưu buổi" hay "Xong buổi cardio" đều không bị ghi 2 lần.
- Lịch 4/5/6/7 buổi ở cả 3 giai đoạn đều hợp lý: không có 2 ngày liền nhau tập cùng nhóm cơ, không buổi nào quá 60 phút, có cảnh báo khi tập 7 ngày.
- Đặt nơi tập theo từng ngày và lựa chọn "chỉ hôm nay" hoạt động đúng.
- Kettlebell hoặc không có dụng cụ vẫn ra được buổi tập ≥3 bài.
- Preset Anytime Fitness và nút có/không có máy trong chi tiết máy hoạt động đúng. Không có ảnh vỡ.
- Không bị tràn ngang ở 360px chế độ tối. Ô nhập không nhỏ hơn 16px.
- Dữ liệu `train` hỏng (`done:null`) vẫn mở được app.

## 2. Danh sách lỗi

Mức độ: **CAO** = sai chức năng chính hoặc mất dữ liệu ở luồng hay dùng. **TB** = sai ở luồng phụ, hoặc mất dữ liệu ở tình huống ít gặp. **THẤP** = hiển thị hoặc trải nghiệm.

### T1-01 · CAO: Tích Khởi động/Cardio/Giãn cơ SAU khi lưu buổi không vào tóm tắt và lịch sử (test WU2, CD4)
- **Tái hiện:** Mở ngày T2. Tích "Khởi động" và "Giãn cơ". Tích hết bài rồi bấm "Lưu buổi tập". Tóm tắt ghi "✓ khởi động, ✗ cardio, ✓ giãn cơ". Sau đó tích "Cardio" (thực tế người dùng thường đạp xe hoặc giãn cơ xong mới mở lại app). Reload.
  - Ngày cardio cũng vậy: tích Cardio, bấm "Xong buổi cardio", rồi tích "Giãn cơ".
- **Mong đợi:** ô vẫn tích được (đạt), tóm tắt đổi thành "✓ cardio", và lịch sử `TR.sess[ngày].wu` cũng cập nhật.
- **Thực tế:** ô có tích và còn sau reload. Nhưng tóm tắt vẫn ghi "✗ cardio" (ngày cardio vẫn ghi "(cardio)", thiếu giãn cơ). `TR.sess[hôm nay].wu` vẫn là `{"warm":true,"cool":true}`, và phần này không được lưu lại vào db. Người dùng thấy app báo mình **chưa** làm việc vừa tích xong.
- **Code nghi ngờ:** dòng 1142, `const wk=t.closest('[data-wck]');if(wk){...wuSave();renderAll();return}`. Handler này chỉ ghi `gymapp.wu`. Còn dòng tóm tắt được tạo một lần trong `finishWorkout` (dòng ~1222–1236, `head`, `TR.sess[d0].wu`) và trong handler `wCardio` (dòng 1144), sau đó không ai sửa lại.
- **Gợi ý sửa:** trong handler `data-wck`, nếu `TR.sess[today()]` đã có thì gán `TR.sess[tk].wu={...c.d}`, tạo lại dòng đầu của `TR.lastMsg.lines` rồi `store.set('train',TR)`. Gọn hơn nữa: đừng lưu chuỗi "✓ khởi động…" trong `lastMsg`, mà dựng dòng đó lúc render từ `wuCur()`.
- Ảnh: `shots/WU2.png`, `shots/CD4.png`.

### T1-02 · CAO (chỉ trên iPhone): Không nhập được nhiều mức tạ đơn; "5,8" bị hiểu là 5,8 kg (test LD2)
- **Tái hiện:** Hồ sơ › Dụng cụ › "Tạ đơn / kettlebell của tôi". Ô này có `inputmode="decimal"`, nên bàn phím số của iPhone **không có phím cách**, chỉ có dấu thập phân (locale vi là dấu ","). Gõ "5,8" (ý là có quả 5 kg và quả 8 kg). Đặt hôm nay tập ở nhà.
- **Mong đợi:** các bài tạ tay dùng 5 hoặc 8 kg, hoặc app báo lại "đã hiểu: 5 kg và 8 kg".
- **Thực tế:** mọi bài dùng **5,8 kg**, một mức tạ không có thật. Gợi ý "Ví dụ: 5, 8" cần phím cách, thứ mà bàn phím iPhone không có. Trên máy tính, gõ "5, 8" thì chạy đúng (LD1 PASS).
- **Code nghi ngờ:** dòng 399 (`inputmode="decimal"`) và dòng 685 (`dbList`: tách theo `[^0-9.,]+` rồi `replace(',','.')`).
- **Gợi ý sửa:** đổi `inputmode="text"` (hoặc bỏ inputmode). Cho dùng dấu ";", "/", "và" hay khoảng trắng để tách. Hiện ngay dưới ô dòng "App hiểu: 5 kg, 8 kg". Hoặc tốt nhất là dùng các nút chip chọn mức kg (2, 3, 4, 5, 6, 8, 10, 12…).

### T1-03 · TB: Dữ liệu `gymapp.wu` hỏng thì tab Hôm nay trắng và lỗi trang (test WU5)
- **Tái hiện:** `localStorage['gymapp.wu']='{"date":"<hôm nay>","d":null}'`, rồi mở app.
- **Thực tế:** `TypeError: Cannot read properties of null (reading 'warm')`. Danh sách bài không hiện (0 bài), và mọi phần vẽ sau `exRows` trong `renderAll` (tóm tắt, KPI, Lịch tập, bữa ăn) cũng không chạy.
- **Code:** dòng 1031, `typeof WU.d!=='object'` vẫn cho `null` lọt qua.
- **Sửa:** `if(!WU||WU.date!==today()||!WU.d||typeof WU.d!=='object')`. Bộ ER10/ER11 cũ đã có test cho `wip` hỏng nhưng chưa có cho `wu`.
- Ít khi xảy ra, nhưng khi xảy ra thì app không dùng được, nên tôi xếp TB.

### T1-04 · TB: Lịch tập không đánh ✓ cho buổi cardio hôm nay đã xong (test CD1)
- **Tái hiện:** lịch 4 buổi (T2, T3, T4, T6). Thứ 3 là buổi cardio. Bấm "Xong buổi cardio", rồi mở Lịch tập.
- **Mong đợi:** dòng "Hôm nay" có "✓ Đã tập", giống buổi tạ.
- **Thực tế:** dòng đó ghi "Cardio nhẹ & giãn cơ · 40 phút", không có ✓ (tab Hôm nay và dải tuần thì đã có ✓).
- **Code:** `renderRoad`, dòng 1059: `const done=TR.done?.[k]`. `TR.done` chỉ có buổi tạ, `TR.cardio` không được tính.
- **Sửa:** `const done=TR.done?.[k]||(TR.cardio?.[k]&&'CARDIO')`. Ảnh: `shots/CD1.png`.

### T1-05 · TB: Buổi cardio đã qua hiện "0/0 bài" (test CD3)
- **Tái hiện:** xong buổi cardio thứ 3. Sang thứ 4, mở Lịch tập, xem dòng ngày đã qua.
- **Thực tế:** "Thứ ba, 22/12 · Cardio nhẹ & giãn cơ · **0/0 bài**", không có ✓. Trông như buổi bị bỏ.
- **Code:** dòng 1064, `stx` dùng `rec.done/rec.n`. Buổi cardio có `TR.sess[d]={key:'CARDIO',n:0,done:0}`.
- **Sửa:** khi `rec.key==='CARDIO'` thì hiện `✓ Đã tập cardio` và có thể thêm các ô wu đã tích. Ảnh: `shots/CD3.png`.

### T1-06 · TB: Đổi bài "Chỉ hôm nay"/"Luôn dùng" khi bài đó đã tích ✓ làm mất tích và cảm nhận mà không báo (test SW3)
- **Tái hiện:** tích ✓ "Ép ngực máy", chọn "Nặng". Bấm "⇄ Đổi bài", chọn "Đẩy ngực tạ đơn", bấm "Chỉ hôm nay".
- **Mong đợi:** chuyển tích sang bài mới, hoặc có hộp hỏi lại / toast Hoàn tác (giống khi đổi nơi tập, HM4).
- **Thực tế:** bài mới không có tích. Tích và "Nặng" của bài cũ nằm mồ côi trong `WIP.ex.chest_press`. Nút "Lưu buổi" biến mất (0 bài đã tích), không có thông báo nào.
- **Code:** `pickSwap` (dòng 1332) không đụng tới `WIP`. Trong `renderAll`, `mk` chỉ đếm `s.items`.
- **Sửa:** trong `pickSwap`, nếu `WIP.ex[oldId]?.st` có giá trị thì chuyển `st/feel/why` sang `WIP.ex[newId]` (kg đặt lại theo bài mới) và hiện toast "Đã chuyển dấu tích sang bài mới · Hoàn tác".

### T1-07 · TB: Người mới đạt 24 buổi muộn thì bỏ qua tuần giảm tải và vào GĐ3 ở giữa chu kỳ (test PH2)
- **Tái hiện:** người mới bắt đầu 14/9, tập 2 buổi/tuần, đủ 24 buổi khi đã sang tuần 13–15. Hôm nay là tuần 15.
- **Mong đợi:** sau GĐ2 có tuần giảm tải D1, rồi vào "GĐ3 · tuần 1/6".
- **Thực tế:** vào thẳng "**GĐ3 · tuần 3/6**", không có D1. Ngày 11/01/2027 (tức 3 tuần sau khi vào GĐ3) đã là "Tuần giảm tải · tuần 6/6".
- **Code:** dòng 868–869: `else if(ew===12){id='D1'…}` chỉ đúng khi tuần thứ 12 trùng với lúc đã đủ 24 buổi, còn `cyc=(ew-13)%6+1` thì đếm từ tuần 13 cố định.
- **Sửa:** lưu ngày đủ 24 buổi (hoặc ngày đầu tiên thoả điều kiện GĐ2→GĐ3), cho tuần kế tiếp là D1, rồi tính `cyc` từ ngày bắt đầu GĐ3. Cách tính dùng `d10` của GĐ2 (dòng 867) làm mẫu được.

### T1-08 · THẤP: Vào GĐ2 vì hết tuần 6 (chưa đủ 10 buổi) thì nhãn ghi "tuần 3/7" ngay tuần đầu (test PH1)
- **Tái hiện:** người mới, bắt đầu 9/11, 1 buổi/tuần (6 buổi). Hôm nay là tuần 7.
- **Thực tế:** nhãn "Giai đoạn 2: Xây nền · tuần 3/7". Mong đợi "tuần 1/7".
- **Code:** dòng 867: `pw=Math.min(d10?…:ew-4,7)`. Khi chưa có buổi thứ 10 thì dùng `ew-4`, nhưng GĐ1 của người mới kéo dài đến tuần 6.
- **Sửa:** khi không có `d10` thì dùng `ew-6` cho `lvl==='moi'`.

### T1-09 · THẤP: Thông báo cuối tuần giảm tải ghi như vừa tăng tạ (test PH3)
- **Thực tế:** "Squat máy Smith: 35 kg → 40 kg. Thấy vừa. Tuần giảm tải, giữ mức tạ. **(+5 kg, khoảng +14%)**". Mức tạ lưu thì đúng (giữ 40). Chỉ có câu chữ gây hiểu lầm.
- **Code:** dòng 1194, `if(LOAD[it.id]&&w.kg>0&&nx.kg>w.kg…)nx.msg+=…` không kiểm tra `ph.deload`.
- **Sửa:** thêm `&&!ph.deload`, và đổi câu thành "Tuần sau về lại 40 kg".

### T1-10 · TB: Tập qua nửa đêm thì buổi đang tích dở mất hết, không báo (test HD2)
- **Bối cảnh:** Anytime Fitness mở 24/7, nên tập lúc 22–24h là chuyện bình thường.
- **Tái hiện:** 23:50 thứ 2, tích 2 bài. Qua 00:05, bấm "Nhẹ" ở một bài.
- **Thực tế:** Hôm nay đổi thành "Hôm nay nghỉ". 2 bài đã tích mất, không còn cách lưu buổi thứ 2, không có thông báo. Lần mở app sau, `boot` cũng bỏ `wip` của hôm qua.
- **Code:** dòng 1090, `if(WIP&&WIP.date!==tk)WIP=null;`. Dòng 1821 trong `boot` làm tương tự.
- **Sửa:** nếu `WIP` của ngày trước có dấu tích thì giữ lại và hiện thẻ "Buổi tập dở ngày 21/12: Lưu buổi này / Bỏ". Khi lưu thì `finishWorkout` dùng `d0=WIP.date`. Có thể chỉ cho phép trong khoảng ~6 giờ sau nửa đêm.

### T1-11 · THẤP: Chế độ tối, dấu ✓ trắng trên nền xanh lá sáng có tương phản 1,89:1 (test DK1)
- **Code:** dòng 102, `.ckb.on{background:var(--ok);color:#fff}`. Ở chế độ tối `--ok` là `#4fd39b`.
- **Sửa:** ở chế độ tối dùng chữ tối, ví dụ `color:light-dark(#fff,#04202b)`, để đạt ≥3:1. Ảnh: `shots/DK1.png`.

### T1-12 · THẤP: Đổi bài từ Lịch tập cho T2 **tuần sau** nhưng hộp thoại lại có "Chỉ hôm nay" và đổi bài của hôm nay (test SW4)
- **Code:** `data-swap="${pat}|${s.day}"` chỉ mang thứ trong tuần. `openSwap(pat,day)` gọi `ctxFor(day)` nên coi mọi T2 là hôm nay. Dòng 1308 và dòng 1316 trở đi.
- **Sửa:** cho `data-swap` mang thêm ngày `yyyy-mm-dd` và gọi `ctxFor(day,date)`. Chỉ hiện "Chỉ hôm nay" khi `date===today()`. Ảnh: `shots/SW4.png`.

## 3. Quan sát và góp ý (WARN, BA cân nhắc đưa vào backlog)

| ID | Mức | Nội dung | Test |
|---|---|---|---|
| T1-13 | **TB** | **Ngày nghỉ không có ô tích nào.** Màn Hôm nay ghi "Ngủ đủ, ăn đủ đạm và **đi bộ nhẹ**" nhưng không tích được việc đó, trong khi người dùng đã nói rõ "check list không check được đi bộ hay giãn cơ". Gợi ý: ngày nghỉ hiện 2 ô "Đi bộ nhẹ 20–30 phút" và "Giãn cơ 10 phút" (dùng chung `wuLi` với key `walk` và `stretch`), có ✓ ở dải tuần, và ghi vào `TR.sess` hoặc `TR.rest`. | WU8, `shots/WU8.png` |
| T1-14 | THẤP | "Xoá đánh dấu" (bấm 2 lần) xoá tích bài nhưng **giữ** tích khởi động/cardio/giãn cơ. Nên xoá luôn, hoặc đổi tên nút thành "Xoá đánh dấu bài tập". | WU4 |
| T1-15 | THẤP | Tích wu **chỉ lưu ở localStorage** (`gymapp.wu`). Dữ liệu khác thì lưu vào db của Claude. Nếu mở app trên máy khác, hoặc Claude/iOS dọn bộ nhớ web trước khi bấm Lưu buổi, thì mất các tích này. Gợi ý: lưu trong `store` hoặc đưa vào `wip`. | WU7 |
| T1-16 | THẤP | Lịch tập (các ngày đã qua) chỉ ghi "✓ 5/5 bài", không cho biết hôm đó đã khởi động/giãn cơ hay chưa, dù dữ liệu đã có trong `TR.sess[d].wu`. | WU3 |
| T1-17 | THẤP–TB | Reload khi đang nghỉ giữa hiệp thì **mất đồng hồ nghỉ** (hiệp đã bấm và số lần vẫn còn). Trên iOS, khi chuyển sang app nhạc rồi quay lại, app Claude có thể nạp lại artifact. Gợi ý: lưu `tmEnd` vào `wip` và tiếp tục đếm. | EX3 |
| T1-18 | THẤP | Đổi thời lượng 60 → 30 phút giữa buổi làm bài **đã tích** (Gập bụng máy) biến khỏi danh sách mà không cảnh báo. Gợi ý: giữ bài đã tích trong buổi hôm nay, hoặc dùng toast Hoàn tác như khi đổi nơi tập. | EX6 |
| T1-19 | THẤP | Ở nhà chỉ có tạ 20 kg thì app vẫn giao bài đẩy ngực nằm sàn, kéo tạ, RDL với 20 kg mỗi tay × 10–12 lần cho người mới (mức gợi ý khoảng 8 kg). Nên có ngưỡng: tạ của tôi lớn hơn khoảng 1,5 lần mức gợi ý thì đổi sang bài tạ cơ thể hoặc ghi rõ "chỉ dùng cho squat/RDL". | LD5 (ghi chú) |

## 4. Kiểm thử khám phá (đã làm, không phát hiện lỗi)
- Bấm đúp "Lưu buổi tập": chỉ có 1 bản ghi lịch sử mỗi bài, `TR.ok` không bị đếm 2 lần (EX1).
- Bấm đúp ô tích bài và ô khởi động: trở về trạng thái ban đầu, nháp đúng, không lỗi (EX2).
- Bấm "Xong buổi cardio" 2 lần rồi Hoàn tác: sạch, reload vẫn đúng (CD2).
- Bỏ ngày hôm nay khỏi lịch rồi chọn lại khi đang tích: tích vẫn còn (EX5). Đổi 3 → 6 buổi khi đang tích: tích vẫn còn (DY4).
- Đổi nhà ↔ phòng gym 6 lần liên tục: không lỗi (EX7).
- `wip` có id bài lạ (từ bản cũ): lưu buổi vẫn đúng 1/5 (EX8). `train` hỏng (`done:null`, `sess:"x"`): app vẫn mở và tích được (EX4).
- Lịch tập ở dòng Hôm nay khớp với tab Hôm nay khi lịch 4 buổi (EX9).

## 5. Lỗi do test hoặc môi trường (đã sửa, không tính là lỗi app)
- HD1 lần đầu bị timeout ở `#wHome`. Nguyên nhân: sau `setDay`, hash vẫn là `#profile`, tức là test đang đứng ở màn Hồ sơ. Đã sửa bằng cách thêm `go(p,'today')`, sau đó PASS.
- PH4 lần đầu báo "tạ chưa về 100%". Nguyên nhân: ngày tập gieo sẵn kết thúc sớm hơn 30 ngày nên `breakFactor` giảm còn 70%. Đây là hành vi đúng của app. Đã gieo lại ngày tập gần hơn, sau đó PASS.
- PH1 lần đầu gieo nhầm tuần 8. Đã sửa thành tuần 7, lỗi vẫn tái hiện (tuần 3/7).
- safeReload của lib.js phát hiện 2 lần đọc localStorage cũ sau reload (lỗi đã biết của headless + file://) và đã tự khắc phục, không còn lần nào lệch (`staleUnresolved: 0`).

## 6. Chưa test được
- **WebKit/Safari thật trên iPhone**: máy này không có WebKit. Đặc biệt, toàn bộ màu dùng `light-dark()`, chỉ có từ iOS 17.5 trở lên. Trên iOS cũ hơn, các biến màu sẽ mất hiệu lực và giao diện có thể mất màu nền/chữ. Cần thử trên máy thật hoặc thêm màu dự phòng.
- Âm báo và rung của đồng hồ nghỉ trên iOS (AudioContext cần thao tác chạm, Safari không có `navigator.vibrate`). Hành vi khi màn hình khoá giữa lúc nghỉ.
- Chạy trong khung artifact thật của Claude: localStorage của artifact có được giữ qua các phiên không (liên quan T1-15), và `claude.use('db')` thật.
- Ảnh camera thật ở tab Máy tập (bộ cũ MC2–MC4 đã dùng mock).
- Tăng tạ dài hạn 12 tuần trở lên với lịch không đều kết hợp đổi bài "luôn dùng" (chỉ kiểm logic từng phần ở PH, PG).

## 7. Đánh giá rủi ro
- **Ô tích mới (khởi động, cardio, giãn cơ):** **rủi ro trung bình–cao.** Bấm được và lưu được, nhưng theo đúng thói quen người dùng (giãn cơ xong mới mở app tích) thì tóm tắt và lịch sử báo sai (T1-01). Ngày nghỉ không có checklist (T1-13). Lịch tập không ghi nhận buổi cardio (T1-04, T1-05). Đây đúng là vùng người dùng vừa phàn nàn, nên cần sửa trước khi giao.
- **Tạ đơn của tôi trên iPhone:** **rủi ro cao** nếu người dùng có từ 2 mức tạ trở lên (T1-02). Sửa dễ.
- **Giai đoạn:** chạy đúng nếu tập đều 3 buổi/tuần (PH4 và bộ cũ PG2 PASS). Người mới hay lỡ buổi sẽ gặp nhãn tuần sai và mất tuần giảm tải (T1-07, T1-08). Rủi ro trung bình, lộ ra sau khoảng 3 tháng.
- **Mất dữ liệu buổi đang tập:** xảy ra ở các tình huống ít gặp nhưng không có cảnh báo: đổi bài khi đã tích (T1-06), qua nửa đêm (T1-10), đổi thời lượng (T1-18). Nên áp dụng chung một nguyên tắc: thao tác nào làm mất tích thì phải có toast Hoàn tác, như đã làm cho đổi nơi tập.
- **Lịch 4–7 buổi, nơi tập theo ngày, máy tập, preset AF, 360px tối:** rủi ro thấp.
