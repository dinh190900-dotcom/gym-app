# Báo cáo Tester 2 — vòng 5: ĂN UỐNG + HỆ THỐNG

- Bản test: `/home/user/gym-app/review/round5/app.html` (không sửa). Giả lập iPhone bằng Chromium headless: 390×844 và 360×740, isMobile, hasTouch, có chạy cả chế độ tối.
- Bộ test: `/home/user/gym-app/review/round5/tester2/t2.js`, dùng lại `review/e2e/lib.js` (mock `claude.use`, đồng hồ giả, safeReload). Kết quả nằm ở `tester2/result.json`, ảnh chụp test FAIL ở `tester2/shots/<ID>.png`.
- Chạy: `node /home/user/gym-app/review/round5/tester2/t2.js [--only DS3,SN4]` (khoảng 60 giây).
- Chỉ viết test cho phần bộ 87 test cũ **chưa phủ**: bỏ ảnh khi đang chạy, ăn vặt, sửa/xoá khi lỗi bộ nhớ, giờ ăn bị cũ, qua nửa đêm, người ngủ sau 0h, AI trả lỗi hoặc dữ liệu lạ, vùng chạm ở màn kết quả, aria-live, bản sao dữ liệu.

## 1. Kết quả: **14/38 PASS, 24 FAIL** (chạy 2 lần, cùng kết quả)

| Hành trình | PASS/tổng | FAIL |
|---|---|---|
| Bỏ ảnh / huỷ giữa chừng (DS) | 3/8 | DS3, DS4, DS5, DS7, DS8 |
| Ăn vặt, Thêm nhanh (SN) | 3/8 | SN3, SN4, SN5, SN6, SN7 |
| Sửa/xoá bữa đã lưu (ED) | 0/5 | ED1–ED5 |
| Mục tiêu & gợi ý dinh dưỡng (NT) | 3/4 | NT3 |
| Lịch sử & cân nặng (HS) | 1/3 | HS1, HS3 |
| Khả dụng mảng ăn uống (AXF) | 0/3 | AXF1a, AXF1b, AXF2 |
| Đường lỗi AI (ERF) | 0/3 | ERF1, ERF2, ERF3 |
| Hệ thống / cài đặt / đồng bộ (SY) | 4/4 | — |

24 test FAIL quy về **21 lỗi** (một lỗi có thể làm nhiều test FAIL). Chia theo mức: **CAO 3 · TB 11 · THẤP 7**.

**Lỗi do môi trường test: không có.** Trong 2 lần chạy, safeReload phải tự tải lại 1 lần (lỗi đã biết của headless + file://), sau đó trạng thái khớp. Mọi test FAIL đều tái hiện ổn định và chỉ ra được dòng code gây lỗi. Riêng HS1 và AXF1 là đo kích thước trên Chromium, iOS thật có thể lệch vài px nhưng CSS vẫn đặt `min-height:40px` (xem T2-12).

### Phần đã PASS (đúng như mong đợi)
- Nút "Bỏ ảnh, không lưu" trước khi phân tích và nút "Bỏ, không lưu" trong kết quả: không ghi gì vào db. Bấm Hoàn tác thì trả lại đủ ảnh, câu trả lời đã chọn và khẩu phần ½ (DS1, DS2).
- Đổi tab khi AI đang chạy vẫn ổn (DS6). Ảnh 4000×3000 được thu về JPEG ≤1280 px trước khi gửi (DS7, phần 1).
- Ăn vặt: đủ 15 món trong nhóm riêng. kcal mỗi món khớp 4P+4C+9F và nằm trong khoảng tham chiếu (bánh quy 50, Oreo 53, Chocopie 120, croissant 250, bánh bao 280, kaya toast 300, trà sữa 450…) (SN1). 2 bánh quy lúc 10:30 vào "Bữa phụ sáng", gợi ý bữa trưa vẫn còn (SN2). Thêm vào ngày hôm qua lưu đúng ngày (SN8).
- Mục tiêu hợp lý: nam 65 kg giảm mỡ & lên cơ được 1.950 kcal (90% TDEE), đạm 2,0 g/kg. Nam 80 kg giảm mỡ được 80% TDEE, đạm 1,8 g/kg. Nam 60 kg tăng cơ được 110% TDEE (NT1). Tổng ngày, "Còn lại" và thẻ Hôm nay khớp nhau (NT2). Đổi 3→5 bữa và đổi cân nặng thì gợi ý cập nhật (NT4).
- Xoá hết bữa của một ngày: cột biểu đồ và KPI tính lại, reload vẫn đúng (HS2). Ô cân nặng chặn 0, 300 và ô trống (HS3, phần 1).
- Trong Claude thì card khoá API ẩn, ngoài Claude thì hiện kèm hướng dẫn (SY1). "Xoá lịch sử tập" không đụng nhật ký ăn (SY2). Lỗi mạng giữa lúc đồng bộ Calendar được báo rõ, nút mở lại và vẫn giữ id sự kiện đã tạo (SY3). Có db thì bữa ăn chỉ ghi vào db, không rơi vào localStorage (SY4).
- Chế độ tối: chữ trong kết quả AI, ô sửa, toast và danh sách bữa đều đạt tương phản ≥4,5. Ô nhập có chữ ≥16px (phần tương phản/chữ của AXF1 không lỗi).

## 2. Danh sách lỗi

> Dòng code tính theo `round5/app.html`.

### T2-01 · CAO · Bấm "Bỏ ảnh" khi AI đang phân tích, vài giây sau kết quả vẫn hiện lại kèm nút Lưu (DS3)
- **Tái hiện:** Ăn uống → chọn ảnh → Phân tích calo → trong lúc spinner đang quay, bấm "Bỏ ảnh, không lưu".
- **Mong đợi:** huỷ hẳn. Đây chính là tình huống người dùng đã phàn nàn: "test thử, không muốn lưu".
- **Thực tế:** ảnh mất, rồi khoảng 1 giây sau thẻ "Cơm tấm sườn trứng" hiện lại cùng nút "Lưu vào nhật ký". Bấm Lưu sẽ lưu một bữa không có ảnh.
- **Code:** `analyze()` dòng 1601–1636 không kiểm tra yêu cầu đã bị huỷ chưa: sau `await sample.json(...)` vẫn gán `result=…` và `showResult()`. `clearPhoto()` (dòng 1584) chỉ xoá `result` ở thời điểm bấm.
- **Gợi ý sửa:** thêm số thứ tự cho mỗi lần phân tích, `let aiSeq=0`. Trong `analyze`: `const my=++aiSeq, blob=imgBlob;` và sau `await`: `if(my!==aiSeq||imgBlob!==blob)return;`. Tăng `aiSeq` trong `clearPhoto`, `takeImg`, `saveMeal`. Sửa cách này giải quyết luôn T2-02 và T2-03.

### T2-02 · CAO · Chọn ảnh khác khi AI đang chạy, kết quả của ảnh cũ bị gắn vào ảnh mới (DS4)
- **Tái hiện:** chọn ảnh A → Phân tích → trong lúc chờ, bấm "Chụp lại" và chọn ảnh B.
- **Thực tế:** đang xem trước ảnh B nhưng số calo là của ảnh A. Bấm Lưu thì lưu ảnh B với số của A. Người dùng không có cách nào nhận ra.
- **Code:** `takeImg()` dòng 1590 đặt `result=null`, nhưng lần `analyze` trước vẫn ghi đè (cùng nguyên nhân với T2-01).
- **Gợi ý sửa:** như T2-01. Ngoài ra nên ẩn hoặc khoá "Chụp lại" khi đang phân tích, hoặc hiện "Đang phân tích ảnh trước, huỷ?".

### T2-03 · TB · Bấm Lưu trong lúc "Tính lại", rồi kết quả Tính lại hiện lại với nút Lưu, dễ lưu trùng (DS8)
- **Tái hiện:** phân tích → chọn câu trả lời → bấm "Tính lại với lựa chọn này" → bấm ngay "Lưu vào nhật ký".
- **Thực tế:** nút Lưu vẫn bấm được trong lúc đang tính lại. Bữa được lưu, rồi kết quả Tính lại hiện ra lần nữa kèm nút Lưu. Bấm thêm là có 2 bữa.
- **Code:** dòng 1602 chỉ khoá `#fGo` và `#fReq`, không khoá `#fSave`. Thiếu bước kiểm tra huỷ như T2-01.
- **Gợi ý sửa:** khoá `#fSave` và các nút trong kết quả khi đang tính lại, cộng với bước kiểm tra `aiSeq`.

### T2-04 · CAO · Giờ "Thêm nhanh" đứng yên ở giờ mở app, ăn vặt bị ghi sai giờ và sai bữa (SN4)
- **Tái hiện:** mở app lúc 08:00 và để đó (trên iPhone, Claude giữ artifact mở cả ngày). Đến 15:00 vào Thêm nhanh → Chocopie → Thêm.
- **Mong đợi:** ghi lúc 15:00, vào "Bữa phụ chiều".
- **Thực tế:** ghi lúc **08:00, "Bữa phụ sáng"**. Gợi ý các bữa còn lại và mẹo "Hai bữa sát nhau" bị tính sai theo đó. Người dùng hay ăn vặt nên gặp lỗi này nhiều lần mỗi ngày mà không biết.
- **Code:** `$('qTime').value=hm(nowMin())` chỉ chạy một lần ở `boot()` dòng 1822. Dòng 1697 dùng `$('qTime').value||now`.
- **Gợi ý sửa:** để `qTime` trống với nhãn "Bây giờ" và chỉ dùng giờ người dùng tự nhập. Hoặc cập nhật `qTime` mỗi khi mở thẻ Thêm nhanh, vào tab Ăn uống (`route`) và sau mỗi lần thêm.

### T2-05 · TB · Qua nửa đêm app vẫn ở ngày hôm qua (SN5)
- **Tái hiện:** mở app lúc 23:50 ngày 21 và để mở. Lúc 00:10 ngày 22, thêm 1 kem que.
- **Thực tế:** kem được lưu vào **ngày 21 lúc 23:50** (lỗi T2-04 cộng thêm lỗi này). Ô ngày vẫn là 21/12, mục "Còn lại"/gợi ý biến mất vì app coi ngày đang xem là "không phải hôm nay".
- **Code:** `dayKey` chỉ được đặt ở `boot()` (dòng 1822). `setInterval` dòng 1847 chỉ vẽ lại khi `dayKey===today()`, nên sau 0h không chạy nữa.
- **Gợi ý sửa:** trong interval, trên `visibilitychange` và trong `route()`: nếu đang xem ngày cũ đúng bằng "hôm nay" trước đó mà `today()` đã đổi, gọi `loadDay(today())`, cập nhật `fDay` và `qTime`. Nhật ký tập (WIP) cũng nên kiểm tra tương tự.

### T2-06 · TB · Người đi ngủ sau 0h (ví dụ 00:30) không nhận được gợi ý bữa nào cả ngày (NT3)
- **Tái hiện:** Hồ sơ → giờ thức 08:00, giờ ngủ 00:30 → Ăn uống lúc 12:30, chưa ăn gì.
- **Thực tế:** không có gợi ý bữa nào. App chỉ hiện "Còn thiếu calo lúc muộn là bình thường…" lúc 12:30 trưa, thẻ Hôm nay cũng vậy. Người dùng 25 tuổi ngủ sau nửa đêm là chuyện phổ biến.
- **Code:** `suggest()` dòng 1498 `if(s.time>sleep-45)` với sleep = 30 phút nên mọi bữa bị loại. Dòng 1503 `Math.min(sleep-60,t)` ra số âm. `rules()` dòng 1552 cũng sai. Ô `pSleep` không kiểm tra giá trị (dòng 1273).
- **Gợi ý sửa:** chuẩn hoá giờ: `if(sleep<=wake) sleep+=1440`, và tính mọi giờ trong ngày theo "phút kể từ lúc thức" (now sau 0h cũng cộng 1440).

### T2-07 · TB · Gợi ý ngày tập khi chưa ghi bữa trưa: "Bữa tối" 780 kcal sát giờ tập; ăn 2 Oreo thì mất hẳn 1 bữa (SN3)
- **Tái hiện:** hồ sơ 3 bữa, tập 18:00, lúc 16:05 chưa ghi bữa nào. Sau đó thêm 2 Oreo lúc 16:00.
- **Thực tế:**
  - Trước khi ăn Oreo, app gợi ý "Bữa tối · 16:35 · 780 kcal" (85 phút trước tập, trái với mẹo "trước tập ăn nhẹ") và thêm "Bữa tối (sau tập) · 19:15 · 690". Tức là 2 bữa tối.
  - Sau khi ăn 106 kcal Oreo, tổng gợi ý tụt từ 1.470 xuống 780 kcal (chỉ còn 1 bữa) trong khi "Còn lại" là 1.844 kcal.
- **Code:**
  - Dòng 1489 đẩy bữa chính bị lỡ sang `now+30` mà không xét khoảng 3 giờ trước tập (dòng 1491 chỉ chặn từ `trA.start-30`).
  - Dòng 1499 đổi nhãn thành "Bữa tối".
  - Dòng 1486/1490 `lastMeal+120`: một cái bánh cũng đẩy bữa kế lùi 2 giờ, rồi bị gộp (dòng 1495).
  - Dòng 1483–1485: món ăn vặt "lấp" một bữa trong vòng 90 phút.
- **Gợi ý sửa:** món ăn vặt (`type` phu*/`src:'bank'` an_vat, hoặc dưới 200 kcal) không tính vào `lastMeal` và không lấp bữa chính hay bữa trước tập. Bữa chính bị dời vào khoảng 3 giờ trước tập thì chuyển thành vai trò `pre` và giới hạn kcal.

### T2-08 · TB · Trong ô "Sửa", đổi giờ ăn thì lưu ngay, bấm "Huỷ" cũng không hoàn lại (ED1)
- **Tái hiện:** Sửa một bữa → đổi giờ 12:00 → 07:30 → Huỷ.
- **Thực tế:** giờ vẫn là 07:30 (Bữa sáng) và đã được ghi vào bộ nhớ, không có toast Hoàn tác.
- **Code:** listener `change` dòng 1745–1746 ghi `DAY` và `store.set` ngay, kể cả khi đang sửa.
- **Gợi ý sửa:** nếu `editMeal?.id===t.dataset.mt` thì chỉ cập nhật `editMeal.at/type` và để "Lưu thay đổi" ghi. Ô giờ đứng riêng ngoài ô sửa (nếu có) thì nên có toast Hoàn tác.

### T2-09 · TB · Lỗi lưu (bộ nhớ đầy hoặc db lỗi) khi đổi giờ hay xoá bữa bị nuốt, không báo gì (ED2, ED3)
- **Tái hiện:** localStorage đầy (hoặc db quota) → đổi giờ một bữa, hoặc bấm ✕ xoá bữa.
- **Thực tế:**
  - Đổi giờ: giao diện hiện giờ mới, không báo lỗi, reload là mất.
  - Xoá: bấm ✕ không có phản ứng gì, bữa vẫn còn, người dùng tưởng app treo.
- **Code:** dòng 1746 `try{await store.set(...)}catch{}`. Dòng 1742 `…}catch{}` (putDay đã hoàn lại giao diện nhưng không có thông báo).
- **Gợi ý sửa:** `catch(e){toast('Chưa lưu được: '+(e.code==='quota_exceeded'?'bộ nhớ đã đầy':e.message))}` và với đổi giờ thì hoàn lại `DAY`.

### T2-10 · TB · Sửa món ăn vặt đã ghi "× 2 cái": nút khẩu phần tính theo 1 cái và hỏi "so với ảnh" (ED5)
- **Tái hiện:** Thêm nhanh → Bánh quy bơ × 2 (100 kcal) → Sửa → bấm "1".
- **Thực tế:**
  - Lúc mở không nút nào sáng.
  - Bấm "1" (ý là "đúng như đã ghi") thì tổng về **50 kcal**. ½ thành 25 kcal chứ không phải 50.
  - Câu hỏi vẫn là "Bạn ăn bao nhiêu so với **ảnh**?" dù món không có ảnh.
- **Code:** dòng 1699 lưu `base` = 1 cái và `mul:m` (2 không có trong `PORT`). `setPort` dòng 1672 tính từ base. `portSeg` dòng 1673 viết cứng chữ "so với ảnh".
- **Gợi ý sửa:** với `src:'bank'`, cho ô sửa một ô chọn "Số cái" (½–5) thay vì thanh ½…1½. Hoặc lưu `base` = lượng đã ghi và `mul:1`. Đổi chữ thành "so với lúc ghi".

### T2-11 · TB · Bấm đúp "Thêm" (ăn vặt) tạo 2 bữa giống nhau (SN6)
- **Tái hiện:** Thêm nhanh → Kẹo → chạm 2 lần nhanh vào "Thêm".
- **Thực tế:** có 2 bữa "Kẹo". Toast chỉ hoàn tác được bữa thứ 2.
- **Code:** dòng 1697, nút không khoá trong lúc `await addMeal`.
- **Gợi ý sửa:** `qAdd.disabled=true` trong lúc lưu, cộng thêm chặn trong 700 ms. Hoặc gộp cùng món trong vòng 3 giây thành "× tổng" và báo "Đã thêm 2 cái".

### T2-12 · TB · Vùng chạm cao 40px (<44) ở câu hỏi xác nhận, thanh khẩu phần và nút Hoàn tác (AXF1a/b)
- **Đo được (360 và 390px, chế độ tối):** 39 nút cao 40px. Gồm 7 nút trả lời câu hỏi AI `[data-qa]` (gồm "Khác…"), 15 nút khẩu phần ½…1½ ở kết quả, 15 nút ở ô sửa, và nút "Hoàn tác" của toast.
- **Code:** dòng 196 `.seg.port button{min-height:40px}` ghi đè dòng 189 `.conf .seg button{min-height:44px}` vì cùng độ ưu tiên mà nằm sau (câu hỏi xác nhận dùng class `seg port`). Dòng 195 `.toast button{min-height:40px}`.
- **Gợi ý sửa:** đổi cả hai thành `min-height:44px`. Câu hỏi xác nhận nên dùng class riêng (`seg ans`).

### T2-13 · TB · Lỗi AI hiện thô tiếng Anh: "Không phân tích được: Failed to fetch / refused / Overloaded" (ERF1)
- **Thực tế:** chỉ `rate_limited` và `not_granted` có câu tiếng Việt. Mất mạng, AI từ chối, quá tải đều hiện nguyên chuỗi tiếng Anh.
- **Code:** dòng 1636.
- **Gợi ý sửa:** ánh xạ thêm các trường hợp:
  - `refusal`: "AI không phân tích ảnh này, thử chụp rõ món ăn hơn".
  - `TypeError` hoặc `!navigator.onLine`: "Không có mạng, kiểm tra kết nối rồi thử lại".
  - `overloaded` hoặc 5xx: "Claude đang quá tải, thử lại sau ít phút".
  - Còn lại: "Có lỗi, thử lại". Chỉ ghi chi tiết kỹ thuật vào console.

### T2-14 · TB · AI trả `null`, mảng, hoặc chữ thay JSON thì hiện thẻ trống "Bữa ăn · Độ tin cậy: ·", không giải thích (ERF3)
- **Thực tế:** không có món, không có nút Lưu, không có lời nhắn nào. Người dùng không biết phải làm gì.
- **Code:** dòng 1625–1635 coi mọi `v` đều hợp lệ.
- **Gợi ý sửa:** nếu `!v||typeof v!=='object'||Array.isArray(v)` thì báo lỗi `bad_json` "AI không trả dữ liệu đọc được, bấm Phân tích lại". Nếu `mon` rỗng mà không có `goi_y` thì hiện "Không nhận ra món ăn, chụp gần và rõ hơn".

### T2-15 · TB · Chọn tệp không phải ảnh (PDF…) vẫn được nhận, ảnh xem trước bị vỡ, AI nhận `application/pdf` (DS7)
- **Tái hiện:** "Chọn từ thư viện" → chọn một PDF (iOS cho phép qua Tệp) hoặc ảnh HEIC mà trình duyệt không giải mã được.
- **Thực tế:** hiện "Ảnh đã sẵn sàng", ảnh xem trước bị vỡ, nút Phân tích bật, gửi `application/pdf`. Khi dùng khoá API, dòng 1571 còn gán nhầm `media_type:'image/jpeg'` nên API báo lỗi khó hiểu.
- **Code:** `takeImg()` dòng 1590–1593: `shrink` lỗi thì `imgBlob=f` bất kể loại tệp.
- **Gợi ý sửa:** `if(!/^image\//.test(f.type))` thì báo "Chỉ nhận ảnh". `shrink` lỗi thì báo "Không đọc được ảnh này (HEIC?), thử chụp lại bằng nút Chụp ảnh".

### T2-16 · THẤP · Không chặn số vô lý: AI trả kcal âm hoặc 25.000; sửa tay được 99.999 kcal (ERF2, ED4)
- **Thực tế:** một món −120 kcal làm tổng bị trừ đi. Món 25.000 kcal được chấp nhận. Sửa tay 99.999 lưu luôn và phá thang biểu đồ 7/30 ngày (cột cao nhất quyết định thang).
- **Code:** dòng 1626 (không giới hạn), dòng 1652 và 1743 (chỉ `Math.max(0,…)`).
- **Gợi ý sửa:** giới hạn mỗi món 0–3.000 kcal, cảnh báo khi tổng bữa trên 2.500 kcal ("Bạn chắc chứ?").

### T2-17 · THẤP · Bỏ ảnh A → chụp ảnh B → bấm "Hoàn tác" (toast còn hiện) thì ảnh B bị thay bằng A (DS5)
- **Code:** toast của `clearPhoto` (dòng 1587) vẫn còn sau `takeImg`.
- **Gợi ý sửa:** `takeImg` ẩn toast, hoặc vô hiệu hoá callback hoàn tác.

### T2-18 · THẤP · Biểu đồ 30 ngày: mỗi cột rộng 9,5px ở màn 360px; cột có `role="listitem"` nên mất vai trò nút (HS1)
- **Code:** dòng 1767 `<button role="listitem">`.
- **Gợi ý sửa:** bọc nút trong `<div role="listitem">`. Ở chế độ 30 ngày, cho bấm theo tuần hoặc dùng ô chọn ngày. Nếu muốn bấm từng cột thì cho cuộn ngang với cột ≥24px.

### T2-19 · THẤP · "Tải bản sao dữ liệu" bỏ sót ngày chỉ ghi cân nặng (HS3)
- **Code:** dòng 1240 lọc `(v.meals||[]).length`. Chỉ lấy 120 ngày gần nhất và không có chức năng khôi phục từ file.
- **Gợi ý sửa:** đổi điều kiện thành `v&&((v.meals||[]).length||v.weight)`. Xuất kèm `sum:*`. Đưa "Nhập lại bản sao" vào backlog.

### T2-20 · THẤP · Đọc màn hình không được báo trạng thái: các ô `#fSt #qInfo #hWSt #sSt #rSt #aiSt` không có `aria-live` (AXF2)
- **Thực tế:** VoiceOver không đọc "Claude đang xem bữa ăn…", lỗi AI, "Đã thêm…", "Đã lưu cân nặng".
- **Gợi ý sửa:** thêm `role="status" aria-live="polite"` cho `.status` và `#qInfo`. Lỗi thì dùng `role="alert"`.

### T2-21 · THẤP · Khẩu phần trong danh sách và ô sửa hiện "× 0.5" (dấu chấm), trong khi qInfo hiện "× 0,5" (SN7)
- **Code:** dòng 1698 `' × '+m`.
- **Gợi ý sửa:** dùng `String(m).replace('.',',')` hoặc nhãn ½/¾, và hiện "2 cái" thay vì "× 2".

### Quan sát khác (chưa xếp thành lỗi, để BA cân nhắc)
- Ăn vặt được xếp bữa theo ngưỡng cố định 11:00/18:00 (dòng 1699), không theo giờ thức/ngủ và lịch tập. Ví dụ ăn vặt lúc 18:30 ngay sau tập vẫn vào "Bữa phụ tối".
- Danh mục ăn vặt thiếu món người dùng thật hay ăn: bánh tráng trộn, chè, xôi, bánh flan, bánh chuối, curry puff/kuih (SG), bánh mì que, sữa chua uống, cà phê sữa đá.
- `#fDate` trong kết quả không có `max`, nên có thể lưu bữa vào ngày tương lai.
- Hoàn tác xoá một bữa trùng giờ với bữa khác thì bữa đó chuyển xuống cuối nhóm cùng giờ. Không ảnh hưởng số liệu.
- `MAXK` (dòng 1500) giới hạn tổng gợi ý, nên "Còn lại 1.844" mà gợi ý chỉ 780 kcal. Câu "Không cần ép ăn quá no" có hiện, nhưng người dùng dễ hiểu nhầm là chỉ cần ăn 780.

## 3. Chưa test được
- **iOS/WebKit thật:** ảnh HEIC từ camera, `capture="environment"`, cách iOS hiển thị ô `type=time/date`, bàn phím số tiếng Việt dùng dấu phẩy ở ô cân nặng `type=number` (Playwright không gõ được "66,5" vào ô number), VoiceOver thật, safe-area.
- **`claude.use` thật:** mã lỗi thật của `sample` (refusal, timeout), giới hạn kích thước ảnh, độ trễ, quyền `db`/`mcp` khi người dùng từ chối giữa chừng, đồng bộ db giữa 2 thiết bị (ghi đè lẫn nhau `day:*`, `sum:*`).
- **Google Calendar thật:** múi giờ Singapore so với Asia/Ho_Chi_Minh của bộ test (giờ sự kiện), cách xoá sự kiện lặp.
- **Khoá API thật:** chỉ có `ai_key.js` mock SDK qua esm.sh. Chưa test khi esm.sh bị chặn hoặc chậm, và chưa test tiền thật.
- **Bộ nhớ thật:** localStorage khoảng 5 MB trên Safari khi lưu ảnh máy dạng data URL (MC3) cộng nhật ký nhiều tháng.

## 4. Rủi ro
1. **Việc chạy bất đồng bộ không có cơ chế huỷ** (T2-01/02/03) là rủi ro dữ liệu lớn nhất: lưu nhầm số calo của ảnh khác, hoặc lưu bữa người dùng đã bỏ. Trên mạng di động chậm (AI 5–15 giây) khả năng gặp rất cao.
2. **Giờ và ngày bị "đóng băng" theo lúc mở app** (T2-04/05). Artifact trên iPhone ít khi được tải lại, nên phần lớn món ăn vặt sẽ bị ghi sai giờ hoặc sai ngày, kéo theo gợi ý và biểu đồ sai.
3. **Gợi ý dinh dưỡng giả định ngủ trước 0h và coi ăn vặt như một bữa** (T2-06/07): với người dùng thật (25 tuổi, ăn vặt nhiều, tập buổi tối) gợi ý có thể rỗng hoặc sai cả ngày.
4. Lỗi lưu bị nuốt (T2-09), cộng với việc không có khôi phục từ bản sao (T2-19): khi bộ nhớ đầy, người dùng mất dữ liệu mà không biết.
5. Bộ test hiện chạy trên Chromium. Phần iOS (HEIC, ô giờ, VoiceOver) cần kiểm tra tay trên iPhone trước khi phát hành.
