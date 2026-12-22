# Báo cáo kiểm thử End-to-End — "Gym của tôi" (index.html)

- Ngày chạy: 21–22/12/2026. Trình duyệt: Chromium headless của Playwright, giả lập điện thoại (`isMobile`, `hasTouch`, DPR 2), `vi-VN`, `Asia/Ho_Chi_Minh`.
- Màn hình: 390×844 (mặc định), 360×740 (các test khả dụng AX*a).
- Đồng hồ cố định: **Thứ hai 21/12/2026 17:30** (`context.clock.install`, đồng hồ vẫn chạy). Các test nhiều ngày dùng `clock.setSystemTime` rồi tải lại.
- Mạng ngoài bị chặn. `window.claude` được giả lập (db, user, assets, sample, mcp, downloads) qua `addInitScript`. Không có mock thì app dùng localStorage `gymapp.*`.
- **Bản app đã kiểm (lần chạy cuối): `index.html` md5 `16c1e9df0765a51e8b70efb5808d7b40`, 216 098 byte (20:25 UTC).** Trong lúc tôi chạy test, phiên chính vẫn đang sửa index.html (giao diện trắng-xanh, ảnh bài tập thật trong `img/`, đổi bố cục kết quả món ăn, sửa luồng ghi buổi tập). Vì vậy lần chạy cuối dùng **một bản chụp cố định** của file (`E2E_HTML=...`) để không bị lẫn kết quả giữa các phiên bản. Tôi không sửa index.html.

## 1. Tổng kết

| Bộ test | Kết quả trên bản hiện tại | Ghi chú |
|---|---|---|
| **E2E mới** (`review/e2e/e2e.js`) | **83/83 PASS** (134,6 s) | Ở các bản trước của app: 53/76 → 65/83 → 62/83 → 78/83 → 80/83. Các lỗi tìm ra đều đã được phiên chính sửa (mục 3). |
| `bench.js --name e2e` | lõi 97/100 · A–F 94,9 · sâu (G) 96,4 · chấp nhận 14/15 · lỗi bench 0 | Khớp mốc cũ: lõi 97, sâu 96,4, 14/15. Các lỗi đã chấp nhận vẫn còn: E4 (file 211 KB > 150 KB), G12-T5, H05. **F3 mới FAIL là do lỗi môi trường test**: bench.js dùng đồng hồ thật, lúc chạy ở Việt Nam đã là thứ Ba 22/12 (ngày nghỉ) nên không có buổi tập để ghi. Đây không phải lỗi của app. |
| `v5feat.js --name e2e` | 15/17 | W1, W4 là thay đổi đặc tả đã biết (giống mốc cũ). |

Kết quả theo hành trình (lần chạy cuối):

| # | Hành trình | Số test | Pass/Fail | Test |
|---|---|---|---|---|
| 1 | Lần đầu mở app (bộ nhớ trống) → thẻ chào → điền Hồ sơ → Hôm nay | 5 | 5/0 | FR1–FR5 |
| 2 | Điều hướng: 4 tab, icon hồ sơ → #me → Thông tin / Cài đặt → nút quay lại, hash, Back/Forward | 4 | 4/0 | NV1–NV4 |
| 3 | Ghi buổi tập: tích, Nhẹ/Vừa/Nặng, Không tập + lý do, ghi từng hiệp, đồng hồ nghỉ, nháp sau reload, Xoá đánh dấu, Lưu, kết quả, carry, Hết giờ / sàn 4 bài, hụt số lần, đau khớp | 8 | 8/0 | WK1–WK8 |
| 4 | Mô phỏng nhiều ngày (clock): 3 tuần Vừa, lên GĐ2, nghỉ 21 ngày còn 85%, Nhẹ + giới hạn 6 ngày, Nặng 2 lần, Đau khớp −10% / không có máy | 6 | 6/0 | PG1–PG6 |
| 5 | Phòng gym / ở nhà: nút tập ở nhà, lưu buổi ở nhà, đau khớp ở nhà, đổi nơi tập + Hoàn tác, chữ hướng dẫn | 5 | 5/0 | HM1–HM5 |
| 6 | Đổi bài: Chỉ hôm nay / Luôn dùng / Dùng lại mặc định / bài bị khoá có lý do / Esc, ✕ | 2 | 2/0 | SW1–SW2 |
| 7 | Tab Máy tập: lọc, chi tiết, ảnh máy (assets và data URL), AI nhận diện máy | 4 | 4/0 | MC1–MC4 |
| 8 | Dụng cụ: ô máy + Hoàn tác, Bỏ hết, Chọn tất cả, preset AF, dụng cụ ở nhà, quét ảnh phòng tập | 5 | 5/0 | EQ1–EQ5 |
| 9 | Ảnh bữa ăn + AI: gửi ảnh, khẩu phần từ gốc, sửa tay, câu hỏi xác nhận / Khác…, Tính lại, không hỏi lại, lưu + ghi chú + Hoàn tác, sửa / xoá / đổi giờ, Hoàn tác 2 lần | 10 | 10/0 | FD1–FD10 |
| 10 | Thêm nhanh, gợi ý bữa còn lại, lịch sử 7/30 ngày, ghi cân nặng | 3 | 3/0 | QA1–QA3 |
| 11 | Cài đặt hệ thống: bíp/rung, mở thẳng #remind, xuất dữ liệu (có / không downloads), xoá lịch sử + Hoàn tác, Google Calendar (mcp), không có mcp, nút Xoá nhắc nhở | 8 | 8/0 | ST1, ST1b, ST2–ST7 |
| 12 | Khả dụng ở 360 và 390 px: không cuộn ngang, vùng chạm ≥44 px, nhãn, cỡ chữ ô nhập ≥16 px, nội dung không bị thanh tab che, toast tự ẩn, focus, nút Lưu dính dưới | 11 | 11/0 | AX1a/b, AX2a/b, AX3a/b, AX4, AX5, AX6a/b, AX7 |
| 13 | Đường lỗi: AI rate_limited (phân tích / tính lại / nhận diện máy), capability null, use() ném lỗi, localStorage đầy, DB quota, AI trả rỗng / sai kiểu, không hỗ trợ ảnh, dữ liệu hỏng, nháp sai cấu trúc | 11 | 11/0 | ER1–ER11 |
| 14 | Không có lỗi console/trang trong toàn bộ hành trình | 1 | 1/0 | GL1 |
| | **Tổng** | **83** | **83/0** | |

## 2. Cách chạy lại

```bash
cd /home/user/gym-app/review/e2e
node e2e.js                       # toàn bộ, chạy trên /home/user/gym-app/index.html
node e2e.js --only FD,AX7,PG1     # chỉ chạy một số nhóm/test (tiền tố hoặc ID)
E2E_HTML=/đường/dẫn/index.html node e2e.js   # chạy trên bản chụp cố định (nên dùng khi file đang được sửa)
E2E_DEBUG_STALE=1 node e2e.js     # in chênh lệch localStorage khi gặp lỗi "reload đọc bản cũ" (mục 5)
# bộ cũ
cd ../bench && node bench.js /home/user/gym-app/index.html --name e2e && node v5feat.js /home/user/gym-app/index.html --name e2e
```

- Kết quả: `review/e2e/result.json` (từng test, nhóm theo hành trình, `simLog` mức tạ qua 9 buổi, `staleReloads`).
- Ảnh chụp khi test FAIL: `review/e2e/shots/<ID>.png`. Lần chạy cuối không có test FAIL nên thư mục trống; mỗi lần chạy, ảnh cũ bị xoá.
- Bản chụp ảnh `img/` phải nằm cạnh file html. Nếu dùng `E2E_HTML` thì tạo symlink `img` → `/home/user/gym-app/img`.
- Tệp: `review/e2e/e2e.js` (các test), `review/e2e/lib.js` (mock `window.claude`, công cụ đo trong trang, tạo context điện thoại, tải lại an toàn).

## 3. Lỗi tìm được (xếp theo mức độ)

Trạng thái "ĐÃ SỬA" nghĩa là test tương ứng FAIL ở bản trước và PASS ở bản hiện tại (md5 16c1e9…). Số dòng là số dòng ở **bản lúc phát hiện** (208 030 byte, 17:02), có thể đã lệch ở bản hiện tại.

### B1 — CAO — Toast "Hoàn tác" không bao giờ ẩn; bấm Hoàn tác lần 2 làm nhân đôi bữa ăn — ĐÃ SỬA (AX7, FD10)
- **Tái hiện:** Ăn uống → Thêm nhanh → "Thêm vào nhật ký" → bấm ✕ xoá bữa → bấm "Hoàn tác" → toast vẫn còn → bấm "Hoàn tác" lần nữa.
- **Mong đợi:** toast tự ẩn sau 8 giây và ẩn ngay khi bấm; nhật ký còn 1 bữa.
- **Thực tế:** toast có `hidden=true` nhưng vẫn hiện, vì `display:flex` đè lên. Bấm lần 2 làm nhật ký có **2 bữa trùng `id`** (`['mxx4vj2f','mxx4vj2f']`), vẫn còn sau reload. Toast cũng che nội dung phía trên thanh tab mãi mãi.
- **Vị trí:** CSS `.toast{…display:flex…}` dòng 182. Hàm `toast()` dòng ~1599 dùng `t.hidden=…`. Chỉ có `.timer[hidden]{display:none}` (dòng 116).
- **Cách sửa:** thêm `.toast[hidden]{display:none}`, hoặc tổng quát `[hidden]{display:none!important}`. Trong `toast()`, gỡ `onclick` sau lần bấm đầu. Chống trùng khi Hoàn tác xoá: `if(!cur.meals.some(m=>m.id===old.id))`.

### B2 — CAO — Thanh tab cố định che phần cuối mọi trang; nút "Ghi cân nặng" không bấm được trên điện thoại — ĐÃ SỬA (AX6a/b, QA3)
- **Tái hiện:** màn 390×844 → tab Ăn uống → cuộn hết xuống.
- **Thực tế:** ô "Cân nặng hôm nay" và nút "Ghi cân nặng" nằm dưới thanh tab, không chạm được. Playwright báo `<a href="#machines">` nhận cú bấm. Cùng lỗi ở: Hôm nay (thẻ "Chỉ số của bạn"), Máy tập (thẻ cuối), Hồ sơ ("Cách app tính…"), Cài đặt (dòng cuối).
- **Nguyên nhân:** `main{padding:14px 0 calc(110px + env(safe-area-inset-bottom))}` trong media ≤700px (dòng 234) có độ ưu tiên thấp hơn `.wrap{padding:0 16px}` (dòng 28). Thẻ `<main class="wrap">` vì thế có padding-bottom = 0.
- **Cách sửa:** dùng `main.wrap{padding-bottom:calc(110px + env(safe-area-inset-bottom))}`, hoặc đặt padding-bottom cho `body`.

### B3 — TRUNG BÌNH — Buổi tập ở nhà + bỏ bài vì "Đau khớp" làm giảm mạnh mức tạ ở phòng gym — ĐÃ SỬA (HM3)
- **Tái hiện:** Hồ sơ → T2 "Ở nhà" (chưa có lịch sử) → Hôm nay → "Không tập" ở Goblet squat → "Đau khớp" → Lưu.
- **Mong đợi:** mức tạ ở phòng gym giữ nguyên, hoặc chỉ −10% so với mức gym (12 kg → ~10 kg).
- **Thực tế:** `TR.loads.goblet_squat` = 6 kg, tức 90% của mức tạ nhẹ ở nhà (8 kg), bằng ~50% mức gym. Buổi gym sau bị tụt mạnh.
- **Vị trí:** `finishWorkout`, dòng 1132: `const k=TR.loads[it.id]??it.kg` (it.kg là mức nhẹ 80%).
- **Cách sửa:** khi `it.light`, lấy `k=TR.loads[it.id]??curLoad(it.id,ph)` (mức gym), hoặc bỏ qua giảm tải cho buổi ở nhà.

### B4 — TRUNG BÌNH — Lưu thất bại (localStorage đầy) nhưng app vẫn báo "Đã thêm" / "Đã lưu" → mất dữ liệu âm thầm — ĐÃ SỬA (ER5, ER6)
- **Tái hiện:** chạy không có Claude (file://), localStorage đầy (QuotaExceededError) → Thêm nhanh → toast "Đã thêm Phở bò tái". Lưu buổi tập → "Kết quả buổi tập…". Sửa cân nặng → "Đã lưu.". Reload → mất hết.
- **Vị trí:** `LS.set` dòng 799: `try{localStorage.setItem(...)}catch{}` nuốt lỗi, nên mọi `try{await store.set…}catch(e){'Chưa lưu được'}` (dòng 1181, 1218, 1621) không bao giờ chạy.
- **Cách sửa:** `LS.set` ném lại lỗi với `code:'quota_exceeded'`. Các chỗ gọi đã có sẵn thông báo "Chưa lưu được / bộ nhớ đã đầy".

### B5 — TRUNG BÌNH — Preset "Anytime Fitness Still Road" và "Chọn tất cả máy" không có Hoàn tác; preset âm thầm xoá dụng cụ tự chọn — ĐÃ SỬA (EQ3)
- **Tái hiện:** Hồ sơ → Dụng cụ: phòng có 2 máy, dụng cụ tự do có Xà đơn + Dây kháng lực → bấm "Anytime Fitness Still Road".
- **Thực tế:** danh sách máy bị ghi đè thành 19 máy, `gymEq` thành `db,bb,bench` (mất `bar`, `band`), không có toast Hoàn tác. "Chọn tất cả máy" cũng không có Hoàn tác (chỉ "Bỏ hết máy" có).
- **Vị trí:** `$('gymAF').onclick` dòng 1315, `$('gymAll').onclick` dòng 1323.
- **Cách sửa:** lưu `old={gym,gymEq}` rồi gọi `toast(...,'Hoàn tác',()=>{P.gym=old.gym;P.gymEq=old.gymEq;changed();renderMachines()})`. Preset nên gộp dụng cụ (union) thay vì ghi đè.

### B6 — TRUNG BÌNH — AI hỏi lại câu đã xác nhận → app hiện lại câu hỏi đó — ĐÃ SỬA (FD6)
- **Tái hiện (mock):** Phân tích ảnh → trả lời "Bạn ăn bao nhiêu cơm?" → "Tính lại", mà AI vẫn trả `cau_hoi` cũ.
- **Thực tế:** cả 2 câu (kể cả câu đã trả lời) hiện lại. Người dùng phải chọn lại, trái với yêu cầu "không hỏi lại".
- **Vị trí:** `analyze()`, dòng 1555 (`const qs=raw.map…`) không lọc theo `conf`.
- **Cách sửa:** lọc `qs` bỏ những câu có `q.q` (hoặc nhãn) trùng với câu trong `conf`. Việc này không nên chỉ dựa vào prompt.

### B7 — TRUNG BÌNH — Mở thẳng hoặc F5 ở "Cài đặt hệ thống" (#remind): ô Bíp/Rung hiện TẮT dù đang BẬT, dòng "Dữ liệu đang lưu…" trống — ĐÃ SỬA (ST1b)
- **Tái hiện:** vào Cài đặt hệ thống → F5 (hoặc mở `index.html#remind`).
- **Thực tế:** `#sSnd` và `#sVib` không được tích, `#sWhere` rỗng. Bấm vào ô lúc này gây đảo trạng thái ngược với điều người dùng thấy.
- **Vị trí:** `route()` dòng 1739 chỉ gọi `renderMe()` khi `v==='me'`. Hàm `renderMe` là nơi điền `sSnd/sVib/sWhere`.
- **Cách sửa:** `if(v==='me'||v==='remind')renderMe()`, hoặc tách `renderSettings()`.

### B8 — THẤP-TRUNG BÌNH — Nút "Xoá nhắc nhở" luôn hiện (kể cả khi chưa có lịch / sau khi xoá) — ĐÃ SỬA (ST7)
- **Vị trí:** `<button class="btn ghost" id="rDel" hidden>` dòng 479. `.btn{display:inline-grid}` (dòng 55) đè thuộc tính `hidden`. Cùng gốc với B1.
- **Cách sửa:** `[hidden]{display:none!important}`.

### B9 — THẤP — Nháp buổi tập (`gymapp.wip`) sai cấu trúc làm hỏng tab Hôm nay — ĐÃ SỬA (ER11)
- **Tái hiện:** `localStorage['gymapp.wip']='{"date":"<hôm nay>","key":"F1"}'` (thiếu `ex`, ví dụ do bản cũ để lại) → mở app.
- **Thực tế:** `pageerror: Cannot read properties of undefined (reading 'leg_press')`, không có ô tích.
- **Vị trí:** `boot()` dòng 1745, và `renderAll` dòng 1056 dùng `WIP.ex[...]`.
- **Cách sửa:** khi nạp nháp, kiểm tra `WIP && typeof WIP.ex==='object'`. Nếu sai thì bỏ nháp.

### B10 — THẤP — Chữ hướng dẫn buổi ở nhà không khớp lịch thật — ĐÃ SỬA (HM5)
- Ở Hồ sơ (dòng 386) ghi "15–20 lần … khoảng 70%", `loadNote` (dòng 929) ghi "khoảng 70%". Lịch thật dùng 12–15 lần (dòng 952) và 80% (dòng 958). Bản hiện tại đã đổi chữ thành 80%.

### B11 — THẤP — Vùng chạm < 44 px trên điện thoại — ĐÃ SỬA (AX2a/b)
- Ở bản trước: link "Khởi động: Xe đạp tập" / "Cardio: …" cao 40 px (`.link{min-height:40px}`, dòng 99). Ô số lần 46×42 và nút hiệp 44×42 (`.setb button`, dòng 104). Nút khẩu phần cao 40 px (`.port button`, dòng 184). Cột biểu đồ lịch sử rộng 41 px ở màn 360 px. Bản hiện tại đạt ≥44 px.

### Quan sát / thay đổi thiết kế (không tính là lỗi)
- **Khẩu phần khi "Tính lại":** bản hiện tại gửi khẩu phần (ví dụ "Trứng ốp la: chọn 1½ phần") cho AI như một xác nhận. Số hiển thị sau đó là số AI trả về, app không tự nhân khẩu phần nữa. Nếu AI bỏ qua xác nhận thì khẩu phần người dùng chọn bị mất (mock giữ nguyên 100 kcal thay vì 150). Nên kiểm tra phía client: nếu AI trả về đúng số gốc của món mà người dùng đã chọn khẩu phần ≠1, thì vẫn áp `setPort`.
- **"Nhẹ"** ở GĐ1 nay cần 2 buổi liền mới tăng tạ (trước đây 1 buổi). PG4 đọc quy tắc này từ app.
- **"Phòng không có máy"** nay đổi bài thay thế ngay lúc chọn (có toast Hoàn tác), không đợi đến lúc Lưu buổi (PG6 đã cập nhật).
- Mức tạ ở nhà làm tròn theo nấc và bộ tạ đơn có sẵn (ví dụ 12 kg → 10 kg, ~83%). HM1 chấp nhận trong khoảng 60–90%.

## 4. Lỗi do test (đã sửa trong bộ test, không phải lỗi app)
- Bấm tab xong kiểm tra ngay (hashchange là bất đồng bộ) → thêm thời gian chờ.
- Hồ sơ mẫu FR2 vô tình cho ra cùng mức calo với mặc định (1 950) → đổi cân nặng.
- SW1/SW2 so với "T2 tuần sau", nhưng tuần chẵn T2 là F2 (không có ép ngực) → so với T6 cùng tuần.
- Sai id máy (`chest` → `chestpress`). Selector `#food` không tồn tại → dùng `section[data-view=food]`.
- Tên múi giờ Chromium trả `Asia/Saigon`. `cssRules` của stylesheet font bị chặn ném SecurityError.
- Bố cục mới: giờ ăn sửa trong hộp "Sửa", định dạng xác nhận "nhãn: trả lời", ảnh bài tập thật thay hình vẽ → cập nhật helper `meals()`, regex FD5/FD7, MC2.
- Bench cũ: F3/G10/G11/H01/H02/H12 FAIL khi đồng hồ thật ở VN đã sang thứ Ba (ngày nghỉ). G14 lỗi "Illegal invocation" vì ô giờ ăn đã chuyển vào hộp Sửa. Lần chạy lại bench gần nhất đã khớp mốc cũ, trừ F3 (vẫn do đồng hồ).

## 5. Độ ổn định của bộ test (vấn đề môi trường)
Trong Chromium headless + `file://`, **sau `page.reload()` trang mới đôi khi đọc phải bản localStorage cũ**: thiếu lần ghi cuối, có lúc thiếu cả khoá. Dùng `E2E_DEBUG_STALE=1` sẽ thấy ví dụ `gymapp.wip: {…} ≠ undefined`. Lỗi xảy ra cả khi không đổi đồng hồ (khoảng 10–30% số lần tải lại), cả với khoá do mock ghi. Không tái hiện được khi ghi/đọc đơn lẻ hoặc khi mở trang mới (newPage). Lỗi không phụ thuộc thời gian chờ (đã thử 400 ms và 1 500 ms). Tôi không xác định được đây là lỗi của app; không thấy đoạn code nào của app ghi đè dữ liệu khi khởi động.

Cách giảm thiểu trong `lib.js` (`safeReload`): chờ 800 ms (hết debounce lưu hồ sơ), chụp "dấu vân tay" localStorage, tải lại và so sánh. Nếu lệch thì tải lại; từ lần lệch thứ 2 thì ghi lại đúng bản trang trước đã lưu rồi tải lại. Số lần tự xử lý được ghi trong `result.json` (`staleReloads`; lần chạy cuối: 10 lần, `staleUnresolved` 0). Nếu muốn chắc chắn, nên thử lại trên thiết bị thật xem dữ liệu có mất khi tắt/mở app ngay sau khi lưu hay không.

## 6. Khoảng trống phạm vi kiểm thử
- Chỉ chạy Chromium. **Chưa chạy WebKit/Safari iOS**, trong khi người dùng chủ yếu dùng iPhone: camera, `capture`, `navigator.vibrate`, AudioContext, `<input type=time>`, safe-area. Nên chạy thêm `webkit` của Playwright nếu có, và thử tay trên iPhone.
- Camera thật / quyền camera, kéo-thả ảnh, ảnh HEIC lớn (`shrink` + `createImageBitmap`) chưa kiểm. Ảnh test là PNG 320×240.
- Chất lượng ước tính của AI thật và độ đúng của câu hỏi xác nhận chưa kiểm (chỉ dùng mock). Google Calendar thật (quyền, trùng lịch, múi giờ) và tải file thật cũng chưa.
- Chỉ mô phỏng đến GĐ2. **GĐ3, tuần giảm tải D1/deload, chu kỳ 6 tuần, giai đoạn chọn tay** chưa có test UI. Chưa test 4–7 buổi/tuần (UP/LOW, PUSH/PULL/LEGS), lịch ở nhà nhiều ngày, đổi bài khi ở nhà (khoá `h:`).
- Đồng bộ nhiều thiết bị (DB thật, ghi đồng thời), dữ liệu 400 ngày / 120 buổi (cắt lịch sử), hiệu năng khi dữ liệu lớn, dùng offline.
- Trình đọc màn hình (VoiceOver/TalkBack) và độ tương phản màu của giao diện mới chưa đo. AX chỉ kiểm nhãn, vùng chạm, focus cơ bản.
- Âm bíp và rung chỉ kiểm cài đặt có được lưu, chưa kiểm âm thanh thật. `pagehide` lưu hồ sơ khi đóng app chưa kiểm riêng.
