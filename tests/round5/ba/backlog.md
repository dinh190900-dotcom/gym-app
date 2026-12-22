# Backlog vòng 5 — "Gym của tôi" (BA tổng hợp)

- **Nguồn:** đủ 4/4 báo cáo, không thiếu nguồn nào.
  - `tester1/report.md`: T1-01…T1-19, 42 test (23 PASS · 12 FAIL · 7 WARN).
  - `tester2/report.md`: T2-01…T2-21 và các quan sát, 38 test (14 PASS · 24 FAIL).
  - `user1/report.md`: Minh, U1-01…U1-10 và góp ý nhỏ.
  - `user2/report.md`: Lan, U2-01…U2-10 và ghi nhận nhỏ.
  - Phân tích của BA: `ba/analysis.md`, mã G1–G12, R1–R8.
- **Cách đặt mã nguồn:**
  - Mục có số dùng đúng mã trong báo cáo.
  - Mục không có số ghi kiểu `U1-nhỏ`, `U2-nhỏ`, `T2-QS` (quan sát của Tester 2), `BA-Gx`.
- **Thang đo:**
  - **Công sức:** S ≤ ½ ngày dev · M 1–2 ngày · L ≥ 3 ngày (gồm cả cập nhật test).
  - **Giá trị người dùng:** Cao (chặn việc chính, mất hoặc sai dữ liệu, an toàn, mất lòng tin) · TB · Thấp.
- **Ràng buộc luôn áp dụng:**
  - Miễn phí.
  - 1 file HTML, không có server.
  - AI chỉ dùng được trong Claude. Mọi luồng chính phải chạy được khi không có AI.
  - File hiện đã 227 KB. Mỗi mục nên tăng < 5 KB, trừ khi ghi rõ.

---

## 1. Gộp trùng giữa 4 nguồn

| Mã backlog | Vấn đề gốc | Các nguồn trùng |
|---|---|---|
| M-01 | Huỷ / đổi ảnh / Lưu khi AI đang chạy làm hiện lại kết quả cũ hoặc lưu trùng | T2-01, T2-02, T2-03, T2-17 |
| M-02 | Giờ và ngày "đóng băng" theo lúc mở app (Thêm nhanh, qua nửa đêm, buổi tập dở qua 0h) | T2-04, T2-05, U1-05 (phần giờ 12:30 thay vì 16:05), T1-10 |
| M-03 | Checklist không phản ánh đủ hoạt động (tích sau khi lưu, ngày nghỉ, số phút cardio, Lịch tập không có ✓ cardio) | T1-01, T1-04, T1-05, T1-13, T1-15, T1-16, U1-08, BA-G6; yêu cầu của chủ sản phẩm "check list không check được đi bộ, giãn cơ" |
| M-04 | Không hoàn tác được buổi đã lưu; thao tác làm mất dấu tích mà không báo | BA-G1, T1-06, T1-18, T1-14; yêu cầu "reset" của chủ sản phẩm |
| M-05 | Ăn vặt / Thêm nhanh: sai loại bữa, sửa "số cái" sai, bấm đúp ra 2 bữa, ăn vặt "nuốt" bữa chính trong gợi ý, câu "so với ảnh" | U1-05, T2-10, T2-11, T2-07, U2-07 (phần "so với ảnh"), T2-21, T2-QS (ngưỡng 11:00/18:00) |
| M-06 | Không ghi bữa bằng chữ (không có ảnh) | U1-01, U2-09 (phần nhập chữ) |
| M-07 | Tạ ở nhà không khớp dụng cụ thật; số kg trong hộp hướng dẫn mâu thuẫn với danh sách | T1-02, U2-03, U1-10 (8 kg / 14 kg), U2-04 (8 kg / 12 kg), U2-nhỏ ("8 kgtừng tay"), T1-19, ux4 #6 |
| M-08 | Tăng tạ quá nhanh; lời hứa "dồn bài sang buổi sau" không đúng; bỏ vì "Mệt" vẫn bị dồn bài | U2-05 (+50%), U1-04, ux4 #3, BA-R1 |
| M-09 | Sự kiện Google Calendar ghi sai bài (A/B luân phiên); nhắc ăn nhẹ lẫn với nhắc tập | U1-02 |
| S-01 | Buổi ngắn / ở nhà quá mỏng (1–2 bài) | U2-01, BA-G2 (đo được: 30′ → 1 bài) |
| S-02 | Ở nhà không có tăng tiến | U2-02, T1-19 |
| S-03 | Đau khớp không nhớ vùng đau, Đổi bài toàn squat | U2-04 |
| S-04 | Đồng hồ nghỉ: không có khi tích nhanh, mất sau reload, không có lối "Tiếp tục buổi dở", thẻ đồng hồ bị bóp ở 360 px | U1-03, U2-06, T1-17, BA-G9 (Wake Lock) |
| S-05 | Không có tiến bộ tuần / biểu đồ cân nặng | U2-10, BA-G3, ux4 (ý tưởng tổng kết tuần) |
| S-06 | Lịch sử calo gây nản / khó đọc | U1-07, T2-18, U2-10 (cột 30 ngày ~10 px), U2-nhỏ (cột hôm nay màu xám) |
| S-07 | Tìm món, món hay ăn, món của tôi, sửa tên món, macro lệch khi sửa kcal | U2-09, U2-07, U1-01 (danh sách dài), T2-QS (thiếu món), BA-G5 |
| S-08 | Lỗi AI hiện tiếng Anh, kết quả rỗng, tệp không phải ảnh, số vô lý | T2-13, T2-14, T2-15, T2-16, T2-QS (`#fDate` không có `max`) |
| S-09 | Lỗi lưu bị nuốt; Sửa → đổi giờ → Huỷ không hoàn lại | T2-08, T2-09 |
| S-10 | Gợi ý dinh dưỡng: ngủ sau 0h, gợi ý ăn thêm lúc 21h hoặc khi đã vượt, món không hợp vùng | T2-06, U2-08 (phần gợi ý), U1 (gợi ý ức gà lúc 22h, thiếu món hawker), U2 ("hawker", whey) |
| S-11 | Quay lại sau thời gian nghỉ; giai đoạn tính sai | U2-05, T1-07, T1-08, T1-09, U2 (nhãn "tuần 5–11" và "tuần 1/7") |
| S-12 | "Máy bận" chỉ gạch bài; "Không có máy" đổi vĩnh viễn dù báo "hôm nay" | U1-10, ux4 #5 |
| S-13 | Chế độ tối / khả dụng: nút khoá mờ, ✓ tương phản 1,89:1, vùng chạm 40 px, thiếu `aria-live`, toast cắt chữ ở 360 px, `light-dark()` cần iOS ≥ 17.5 | U1-09, T1-11, T2-12, T2-20, U2-nhỏ (toast), T1-§6 |
| S-14 | Quá nhiều chữ; 2 nút "Bỏ…"; câu chữ mâu thuẫn | U1-06, U1-nhỏ, U2-nhỏ (2 nút Bỏ, Lưu nằm trên danh sách món), U1 ("2–3" và "3–4 lần"), U1-09 ("Ô trắng") |
| S-15 | Bộ nhớ: `gymapp.wu` hỏng làm trắng tab | T1-03 |
| S-16 | Bản sao dữ liệu bỏ sót ngày chỉ có cân nặng; không có Nhập lại | T2-19, BA-R3 |
| S-17 | Đổi bài từ Lịch tập cho tuần sau lại tác động vào hôm nay | T1-12 |
| C-01…C-09 | Các mục "có thì tốt" | Xem mục 3.3 |

## 2. Mục không hợp lệ hoặc không đưa vào backlog như báo cáo

| Nguồn | Nội dung | Kết luận | Lý do |
|---|---|---|---|
| U1 (nhật ký), U2 (lưu ý đầu bài) | Ảnh bữa ăn trong nhật ký bị vỡ | **Không hợp lệ** | Do mock (`/_blob/…`), chính người thử đã ghi chú. Ảnh thật trong Claude dùng `assets`. |
| U1, U2 | Độ chính xác calo của AI | **Ngoài phạm vi vòng này** | AI là giả lập do người thử tự soạn. Cần một vòng thử với `claude.use('sample')` thật. |
| U2-05 (phần "vào thẳng GĐ2 ngày đầu") | Chọn "Đã tập 6+ tháng" thì vào GĐ2 | **Đúng đặc tả, không phải lỗi** | `pt_spec` §3 cho người có kinh nghiệm bỏ GĐ1. Lỗi thật là thiếu lựa chọn "đã nghỉ một thời gian", được đưa vào S-11. |
| U2-08 (phần "1.310 kcal quá chặt") | Mục tiêu calo của Lan | **Hợp lệ một phần, cần chủ sản phẩm quyết** | Công thức đúng spec (~85% TDEE ngồi nhiều). Người dùng thấy quá chặt vì không cộng calo của buổi tập. Đây là quyết định chính sách, xem câu hỏi Q1. Phần gợi ý sai giờ thì đưa vào S-10. |
| U2 ("mức tạ cập nhật theo cân nặng 0,2 kg nghe lạ") | Ghi cân nặng thì mức tạ cũng đổi | **Không phải lỗi logic** | Mức tạ khởi điểm tính theo cân nặng (spec §1). Chỉ đổi câu chữ: bỏ "và mức tạ" khi không có bài nào đổi (gộp vào S-14). |
| U2-nhỏ | Icon 👤 ở góc trên khó với tới | **Không làm** | Hồ sơ ít dùng, thanh tab dưới đã giữ các việc hằng ngày. Thêm tab thứ 5 làm chật màn 360 px. |
| U1 (2 lần "Hụt số lần, giữ tạ" làm buồn) | Câu chữ | Gộp vào S-14 | Không phải lỗi logic. |
| T2-QS ("Hoàn tác xoá bữa trùng giờ bị xuống cuối nhóm") | Thứ tự hiển thị | **Không làm** | Tester tự nêu là không ảnh hưởng số liệu. |
| BA analysis.md (bản nháp đầu, G4) | "Không có chế độ tối" | **BA tự rút lại** | App có `color-scheme: light dark` và `light-dark()`. Vấn đề thật là hoàn thiện giao diện tối (S-13). |
| U1-04 (phần "buổi sau không có Gập bụng") | Lời hứa dồn bài | **Hợp lệ, cần dev xác minh nguyên nhân** | Có thể bài chỉ được dồn sang buổi cùng mẫu (Toàn thân 1), không phải buổi kế tiếp. Dù là lý do nào thì câu thông báo vẫn sai với điều người dùng thấy. Đưa vào M-08. |

---

## 3. Backlog ưu tiên (MoSCoW)

### 3.1 MUST — bắt buộc (sai hoặc mất dữ liệu, an toàn, đúng yêu cầu chủ sản phẩm vừa nêu)

#### M-01 · Huỷ an toàn khi AI đang phân tích · **S** · Giá trị **Cao**
Nguồn: T2-01, T2-02, T2-03, T2-17.
> Là người ghi bữa ăn, tôi muốn khi bấm "Bỏ ảnh" hoặc chọn ảnh khác lúc AI đang chạy thì kết quả cũ không bao giờ quay lại, để không lưu nhầm số calo của ảnh khác hay bữa mình đã bỏ.

Tiêu chí chấp nhận:
- **Given** AI đang phân tích ảnh A (có spinner). **When** tôi bấm "Bỏ ảnh, không lưu". **Then** sau khi AI trả về, không có thẻ kết quả nào hiện ra, không có nút Lưu, db không có bản ghi mới, và trạng thái ghi "Đã huỷ".
- **Given** AI đang phân tích ảnh A. **When** tôi chọn ảnh B. **Then** kết quả của A bị bỏ qua. Màn hình hoặc là chờ tôi bấm Phân tích cho B, hoặc tự phân tích B. Không bao giờ hiện số của A cạnh ảnh B.
- **Given** đang "Tính lại". **When** tôi nhìn nút "Lưu vào nhật ký". **Then** nút bị khoá cho đến khi có kết quả mới. Mọi kiểu bấm (bấm thường, bấm đúp) chỉ tạo đúng 1 bữa.
- **Given** tôi đã bỏ ảnh A rồi chọn ảnh B. **When** toast "Hoàn tác" của lần bỏ A vẫn còn. **Then** toast đó đã bị ẩn hoặc vô hiệu, bấm vào không thay ảnh B bằng A.
- Kiểm bằng: DS3, DS4, DS5, DS8 của Tester 2 chuyển sang PASS.

#### M-02 · Giờ và ngày luôn là "bây giờ" · **S–M** · Giá trị **Cao**
Nguồn: T2-04, T2-05, U1-05 (giờ), T1-10.
> Là người để app mở cả ngày trong Claude, tôi muốn món thêm nhanh được ghi đúng giờ, đúng ngày lúc tôi bấm, và buổi tập dở qua 0h vẫn lưu được, để nhật ký và gợi ý không sai.

Tiêu chí chấp nhận:
- **Given** app mở lúc 08:00 và không tải lại. **When** 15:00 tôi Thêm nhanh "Chocopie" mà không chạm vào ô giờ. **Then** bữa được ghi 15:00, loại "Bữa phụ chiều".
- **Given** tôi đã tự sửa ô giờ thành 10:30. **When** bấm Thêm. **Then** bữa được ghi 10:30. Sau khi thêm, ô giờ quay về "Bây giờ".
- **Given** app mở lúc 23:50 ngày 21 và tôi đang xem "hôm nay". **When** 00:10 ngày 22 tôi thêm một món. **Then** món vào ngày 22. Ô ngày, "Còn lại" và gợi ý chuyển sang ngày 22, kể cả khi tab đang ẩn rồi hiện lại (`visibilitychange`).
- **Given** 23:50 tôi đã tích 2 bài. **When** qua 00:05 tôi mở lại tab Hôm nay. **Then** hiện thẻ "Buổi tập dở ngày 21/12: [Lưu buổi này] [Bỏ]". Bấm Lưu thì buổi được ghi vào ngày 21. Thẻ này chỉ hiện trong 6 giờ sau nửa đêm.
- Kiểm bằng: SN4, SN5 (T2), HD2 (T1).

#### M-03 · Checklist ghi đủ mọi hoạt động: khởi động, cardio (có số phút), giãn cơ, đi bộ ngày nghỉ · **M** · Giá trị **Cao**
Nguồn: T1-01, T1-04, T1-05, T1-13, T1-15, T1-16, U1-08, BA-G6. Đây là yêu cầu trực tiếp của chủ sản phẩm.
> Là người tập, tôi muốn tích được mọi việc mình đã làm trong ngày, kể cả khi tích sau lúc đã lưu buổi, và kể cả đi bộ hay giãn cơ vào ngày nghỉ, để app ghi nhận đúng và mình thấy được công sức của mình.

Tiêu chí chấp nhận:
- **Given** tôi đã "Lưu buổi tập" khi chưa tích Cardio. **When** tôi tích Cardio sau đó. **Then** tóm tắt đổi thành "✓ cardio". `TR.sess[hôm nay].wu.cardio=true` được lưu vào `store` (db trong Claude), và sau reload vẫn đúng.
- **Given** hôm nay là ngày nghỉ. **When** mở Hôm nay. **Then** có 2 ô tích "Đi bộ nhẹ 20–30 phút" và "Giãn cơ 10 phút". Tích ít nhất 1 ô thì dải tuần hiện dấu ✓ nhỏ, khác với ✓ buổi tập, cho ngày đó.
- **Given** mục Cardio (hoặc Đi bộ). **When** tôi bấm vào số phút. **Then** chọn được nhanh 5 / 10 / 15 / 20 / 30 phút hoặc tự nhập. Tóm tắt ghi đúng số phút thật, ví dụ "cardio 12/15 phút".
- **Given** buổi cardio hôm nay đã xong. **When** mở Lịch tập. **Then** dòng hôm nay có "✓ Đã tập". Ngày cardio đã qua hiện "✓ Cardio" thay vì "0/0 bài".
- **Given** chưa tích khởi động hoặc giãn cơ lúc lưu. **Then** tóm tắt viết trung tính ("Chưa ghi: giãn cơ · tích bổ sung khi xong"), không dùng ✗.
- **Given** dữ liệu tích của ngày (`wu`). **Then** nó được lưu cùng nơi với dữ liệu tập (`store`), không chỉ ở localStorage.
- Kiểm bằng: WU2, CD1, CD3, CD4, WU7, WU8 (T1). Thêm test mới cho ngày nghỉ và số phút.
- Ghi chú: "Hoạt động tự do ngoài lịch" (chạy bộ, bơi…) thuộc C-03, không bắt buộc ở bản này.

#### M-04 · Hoàn tác, sửa buổi đã lưu và "dọn dữ liệu thử" · **M** · Giá trị **Cao**
Nguồn: BA-G1, BA-G8, T1-06, T1-18, T1-14. Đây là yêu cầu "reset" của chủ sản phẩm.
> Là người hay thử tính năng, tôi muốn hoàn tác hoặc sửa buổi tập vừa lưu, và xoá các bữa của một ngày trong một lần, để dữ liệu thử không làm sai mức tạ và biểu đồ.

Tiêu chí chấp nhận:
- **Given** vừa bấm "Lưu buổi tập". **Then** có toast "Đã lưu buổi · Hoàn tác" trong 10 giây. **When** bấm Hoàn tác. **Then** mức tạ, `TR.done`, `TR.sess`, bộ đếm buổi và giai đoạn trở về đúng như trước khi lưu, và các dấu tích quay lại trạng thái nháp.
- **Given** buổi hôm nay đã lưu (đã quá 10 giây). **When** tôi bấm "Sửa buổi hôm nay". **Then** quay về chế độ tích với dữ liệu cũ. Lưu lại thì chỉ tính một lần, không tăng tạ 2 lần.
- **Given** ngày đang xem có từ 1 bữa trở lên. **When** tôi bấm "Xoá các bữa ngày này" và xác nhận. **Then** nhật ký ngày đó trống, biểu đồ tính lại, có toast Hoàn tác.
- **Given** Cài đặt hệ thống. **When** tôi bấm "Xoá toàn bộ dữ liệu" và gõ xác nhận (hoặc bấm 2 bước). **Then** hồ sơ, tập, ăn, cân nặng đều bị xoá ở cả db lẫn localStorage, và app về trạng thái mở lần đầu.
- **Given** đã tích ✓ "Ép ngực máy" + "Nặng". **When** đổi bài "Chỉ hôm nay" sang "Đẩy ngực tạ đơn". **Then** dấu tích và cảm nhận chuyển sang bài mới, kèm toast "Đã chuyển dấu tích · Hoàn tác". Đổi thời lượng làm mất bài đã tích cũng phải có toast Hoàn tác.
- **Given** bấm "Xoá đánh dấu". **Then** xoá cả ô khởi động, cardio, giãn cơ, hoặc nhãn nút nói rõ "Xoá đánh dấu bài tạ".
- Kiểm bằng: SW3, EX6, WU4 (T1). Thêm test mới cho Hoàn tác lưu buổi.

#### M-05 · Ăn vặt và Thêm nhanh đúng bữa, đúng số cái, không trùng, không phá gợi ý · **M** · Giá trị **Cao**
Nguồn: U1-05, T2-10, T2-11, T2-07, U2-07 (phần "so với ảnh"), T2-21, T2-QS.
> Là người ăn vặt 1–2 cái bánh mỗi ngày, tôi muốn ghi món ăn vặt nhanh, đúng loại bữa và số cái, để tổng calo và gợi ý bữa chính vẫn đúng.

Tiêu chí chấp nhận:
- **Given** khối Thêm nhanh. **Then** có ô "Bữa" (tự chọn theo giờ, sửa được). **When** tôi đặt "Kaya toast" lúc 08:00 là "Bữa sáng". **Then** bữa được lưu là Bữa sáng và gợi ý không còn báo thiếu bữa sáng.
- **Given** một bữa đã lưu. **When** mở Sửa. **Then** đổi được "Bữa", không chỉ giờ.
- **Given** đã thêm "Bánh quy bơ × 2" (100 kcal). **When** mở Sửa. **Then** điều khiển là "Số cái: [2]" (½–5). Chọn 1 thì ra 50 kcal, chọn 2 thì giữ 100 kcal. Không có chữ "so với ảnh" cho món không có ảnh.
- **Given** chạm 2 lần nhanh vào "Thêm". **Then** chỉ có 1 bữa (nút khoá trong lúc lưu).
- **Given** hôm nay tập 18:00, chưa ăn trưa, lúc 16:00 thêm 2 Oreo (106 kcal). **Then** món ăn vặt (≤ 200 kcal hoặc thuộc nhóm ăn vặt) không đẩy lùi hay "lấp" bữa chính. Tổng gợi ý của các bữa còn lại chỉ giảm đúng 106 kcal (sai số ±10%). Không có 2 "Bữa tối".
- **Given** ăn vặt lúc 18:30 sau giờ tập 18:00. **Then** loại bữa dựa trên giờ thức/ngủ và lịch tập (ví dụ "Bữa sau tập"), không dựa trên ngưỡng cố định 11:00/18:00.
- **Then** khẩu phần hiển thị dùng dấu phẩy hoặc ½, ¾ ("2 cái", "½ phần"), không hiện "× 0.5".
- Kiểm bằng: SN3, SN6, SN7, ED5 (T2).

#### M-06 · Ghi bữa bằng chữ (không cần ảnh) · **S** · Giá trị **Cao**
Nguồn: U1-01, U2-09 (phần nhập chữ).
> Là người đã ăn xong mới nhớ ra, tôi muốn gõ "2 cái bánh quy bơ Danisa" hoặc "1 hộp sữa chua Vinamilk có đường" để AI tính calo, để không phải chụp ảnh hay lục danh sách.

Tiêu chí chấp nhận:
- **Given** đang mở trong Claude và chưa có ảnh. **When** tôi gõ mô tả vào "Ghi chú" (≥ 3 ký tự). **Then** nút đổi tên thành "Phân tích từ mô tả" và bấm được. Kết quả có cùng định dạng như khi có ảnh (món, kcal, câu hỏi xác nhận, Lưu / Bỏ).
- **Given** đang mở ngoài Claude (không có AI). **When** tôi gõ mô tả. **Then** nút Phân tích vẫn khoá, kèm câu "Phân tích bằng AI chỉ có khi mở trong Claude, hãy dùng Thêm nhanh", có link nhảy tới Thêm nhanh. Không gợi ý nhập khoá API (xem Q3).
- **Given** AI trả lời. **Then** câu hỏi xác nhận vẫn hiện như luồng có ảnh. Bữa được lưu với `src:'text'` và không có ảnh.
- Không tăng chi phí cho người dùng: dùng cùng `claude.use('sample')`.

#### M-07 · Tạ ở nhà khớp với dụng cụ thật · **M** · Giá trị **Cao** (an toàn và lòng tin)
Nguồn: T1-02, U2-03, U1-10 (phần kg), U2-04 (phần 12 kg), U2-nhỏ, T1-19, ux4 #6.
> Là người tập ở nhà có 1 đôi tạ 3 kg và 1 quả kettlebell 8 kg, tôi muốn khai đúng từng món và số lượng, để app chỉ gợi ý mức tạ tôi thật sự cầm được.

Tiêu chí chấp nhận:
- **Given** mục Dụng cụ ở nhà. **Then** khai tạ bằng chip mức kg (2, 3, 4, 5, 6, 8, 10, 12, 15, 20) kèm số lượng (1 quả / 1 đôi), tách riêng tạ đơn và kettlebell. Không còn ô gõ "5, 8".
- **Given** (nếu vẫn giữ ô nhập chữ) tôi gõ "5,8" trên bàn phím iPhone. **Then** dưới ô hiện "App hiểu: 5 kg và 8 kg", không bao giờ ra 5,8 kg.
- **Given** tôi chỉ có 1 quả 8 kg. **When** bài cần 2 tay (RDL, đẩy vai). **Then** app ghi "1 quả 8 kg (cầm 2 tay)" hoặc chọn biến thể 1 tay / goblet. Không ghi "8 kg mỗi tay".
- **Given** tôi có một đôi 3 kg. **Then** ghi "3 kg mỗi tay", không ghi "1 quả 3 kg từng tay".
- **Given** cùng một bài. **When** mở hộp hướng dẫn. **Then** "Mức gợi ý cho bạn" trùng với số trên thẻ ở tab Hôm nay, theo nơi tập hôm nay (ví dụ "Ở nhà: 8 kg").
- **Given** ghế. **Then** có ô tích ghế (không mặc định "luôn có"). Không có ghế thì không xếp bài cần ghế.
- **Given** tạ của tôi lớn hơn 1,5 lần mức gợi ý (chỉ có 20 kg, mức gợi ý 8 kg). **Then** app đổi sang bài tạ cơ thể hoặc ghi rõ "Tạ nặng hơn mức khuyên, chỉ dùng cho squat/RDL".
- Chữ không dính: "1 quả 8 kg · từng tay".
- Kiểm bằng: LD2 (T1). Thêm test cho 1 quả / 1 đôi.

#### M-08 · Tăng tạ an toàn và đúng lời hứa · **S–M** · Giá trị **Cao** (an toàn)
Nguồn: U2-05 (+50%), U1-04, ux4 #3, BA-R1.
> Là người mới hoặc mới quay lại tập, tôi muốn mức tạ tăng từ từ, và app làm đúng những gì nó nói về bài bị bỏ, để không chấn thương và tin vào app.

Tiêu chí chấp nhận:
- **Given** một bài bất kỳ ở GĐ1 hoặc giai đoạn "khởi động lại". **When** lưu buổi có cảm nhận Nhẹ hoặc Vừa. **Then** mức tăng mỗi lần ≤ 10% (làm tròn theo nấc máy, tối thiểu 1 nấc), và ≤ 1 lần tăng mỗi tuần cho mỗi bài. Ví dụ móc đùi 10 kg không được nhảy lên 15 kg.
- **Given** tôi chỉ tích ✓ mà không ghi số lần và không chọn cảm nhận. **When** bài đó sắp tăng tạ. **Then** app hỏi 1 chạm "Hôm nay bài này: Dễ / Vừa / Nặng?" trước khi tăng.
- **Given** tôi bỏ bài vì "Mệt". **Then** buổi sau **không** bị dồn thêm bài đó. Kết quả ghi "Nghỉ ngơi tốt, buổi sau giữ mức tạ".
- **Given** tóm tắt nói "Bài chưa tập được xếp vào buổi sau: X". **When** mở buổi kế tiếp trên Lịch tập. **Then** X có trong buổi đó. Nếu không làm được thì bỏ câu đó.
- **Given** tóm tắt sau lưu. **Then** mỗi lần tăng có dòng "+2,5 kg (≈ +8%)" (dòng này đã có, giữ lại).
- Kiểm bằng: mở rộng PG1–PG6 với trường hợp "1 lần Nhẹ" và "Mệt".

#### M-09 · Nhắc lịch không bao giờ sai bài · **S** · Giá trị **TB–Cao** (lòng tin)
Nguồn: U1-02.
> Là người dựa vào thông báo trên điện thoại, tôi muốn sự kiện lịch không nói khác với app, để không bị rối.

Tiêu chí chấp nhận:
- **Given** lịch xoay vòng Toàn thân 1/2. **When** đồng bộ Google Calendar. **Then** tiêu đề sự kiện chỉ ghi "Tập gym 19:30 · mở app xem bài hôm nay". Không ghi tên buổi hay danh sách bài cố định.
- **Given** bật "Nhắc ăn nhẹ trước tập". **Then** đó là một sự kiện riêng tên "🍌 Ăn nhẹ trước tập" (lặp lại hằng tuần), không phải thông báo thứ hai của sự kiện tập.
- **Given** đã đổi ngày tập, giờ tập hoặc giai đoạn sau lần đồng bộ cuối. **When** mở Hôm nay. **Then** có dòng nhắc "Lịch trên điện thoại đã cũ · Đồng bộ lại".

---

### 3.2 SHOULD — nên có (giá trị cao, nhưng không làm sai hay mất dữ liệu)

| Mã | User story (rút gọn) | Tiêu chí chấp nhận chính (Given/When/Then) | Công sức | Giá trị | Nguồn |
|---|---|---|---|---|---|
| **S-01** Buổi ngắn / ở nhà đủ bài | Là người chỉ có 30–45 phút ở nhà, tôi muốn một buổi toàn thân 4–5 bài dạng vòng (circuit), để buổi tập đáng công | **Given** ở nhà, 30 phút, có tạ đơn + thảm + dây. **Then** buổi có ≥ 4 bài tạ (chân, đẩy, kéo, hông/bụng) làm 2–3 vòng, nghỉ ngắn; khởi động ≤ 5′; cardio lồng vào vòng thay vì 15′ riêng. Mọi dụng cụ đã khai (dây, kettlebell) được dùng ít nhất 1 lần/tuần. **Given** 45 phút ở nhà. **Then** ≥ 4 bài. | L | Cao | U2-01, BA-G2 |
| **S-02** Tăng tiến ở nhà | Là người tập ở nhà là chính, tôi muốn buổi sau khó hơn một chút khi tôi thấy nhẹ, để không giậm chân tại chỗ | **Given** buổi ở nhà, bài 3 kg chọn "Nhẹ" 2 lần liền. **Then** buổi sau tăng theo thứ tự: +lần (tới trần) → +hiệp → tempo chậm 3 giây → biến thể khó hơn → tạ nặng hơn *nếu có*. Kết quả ghi rõ "Buổi sau: 3 kg × 20 lần, hạ chậm 3 giây". Báo "Đau khớp" thì không chuyển sang biến thể 1 chân. | M | Cao | U2-02, U2-04 (squat 1 chân), T1-19 |
| **S-03** Nhớ vùng đau | Là người đau gối, tôi muốn app nhớ chỗ đau và tránh bài dùng chỗ đó, để không đau thêm | **When** chọn "Đau khớp". **Then** hỏi vùng (gối / vai / lưng / cổ tay). Ghi cờ "đang đau gối" cho tới khi tôi tắt (Hồ sơ hoặc thẻ nhắc sau 7 ngày). Đổi bài và lịch ưu tiên bài ít dùng gối (cầu mông, hip thrust, bước ngang dây, nâng chân nằm nghiêng). Cardio đổi sang loại ít va chạm. Có câu khuyên đi khám nếu đau quá 2 tuần. | M–L | Cao | U2-04 |
| **S-04** Đồng hồ nghỉ & buổi dở | Là người tập một tay, hay bị ngắt, tôi muốn có đồng hồ nghỉ ngay cả khi chỉ tích nhanh, và vào lại đúng chỗ đang tập, để không phải tự bấm đồng hồ hay cuộn tìm | **Given** chế độ tích nhanh. **Then** mỗi bài có nút "⏱ Nghỉ 75 s". **Given** đồng hồ đang chạy. **When** reload hoặc quay lại app. **Then** đồng hồ tiếp tục theo giờ kết thúc đã lưu (`tmEnd` trong `wip`). **Given** đang có bài đã tích. **When** mở lại app. **Then** banner "Đang tập dở: Đẩy ngực, hiệp 2/3 · [Tiếp tục]" cuộn tới đúng bài đó. Đồng hồ chạy thì giữ màn hình sáng (`wakeLock`, bỏ qua im lặng nếu trình duyệt không hỗ trợ). Ở 360 px, tên bài 1 dòng (cắt bằng …). | M | Cao | U1-03, U2-06, T1-17, BA-G9 |
| **S-05** Thẻ "Tuần này" + biểu đồ cân nặng | Là người giảm mỡ, tôi muốn thấy tuần này mình làm được gì và cân nặng đi về đâu, để có động lực | **Given** có dữ liệu ≥ 1 tuần. **Then** đầu tab Hôm nay (T2 hoặc CN) có thẻ: buổi x/y ✓, ngày ghi bữa x/7, đạm TB, cân nặng ± so với tuần trước (trung bình 7 ngày). **Given** ≥ 2 lần ghi cân nặng. **Then** tab Ăn uống có đường cân nặng (SVG), lưu lịch sử chứ không ghi đè. Có bảng nhỏ "Mức tạ tuần 1 → nay" cho từng bài. | L | Cao | U2-10, BA-G3, ux4 |
| **S-06** Lịch sử calo dễ hiểu | Là người xem lại tuần, tôi muốn biết vì sao một ngày "chưa đạt", để biết phải sửa gì | **Then** mỗi cột có số kcal (hoặc hiện khi chạm). Có 2 dấu riêng: calo ✓/✗, đạm ✓/✗. Có dòng lý do ("thiếu 40 g đạm"). Màu "chưa đạt" khác màu "đạt" và không chỉ dựa vào màu (có ký hiệu). Thanh macro vượt mục tiêu chuyển màu cam. Chế độ 30 ngày cho chọn ngày bằng danh sách hoặc theo tuần, vùng chạm ≥ 24 px. Nút cột nằm trong `div role=listitem`. Cột hôm nay có chú thích rõ "đang ghi". | M | TB–Cao | U1-07, T2-18, U2-10, U2-nhỏ |
| **S-07** Tìm món, món hay ăn, món của tôi | Là người ăn đi ăn lại vài món, tôi muốn tìm nhanh hoặc "ăn lại" trong 1–2 chạm, để ghi bữa < 10 giây | **Then** Thêm nhanh có ô tìm kiếm (không dấu cũng tìm được: "banh quy" ra "Bánh quy"), hàng "Gần đây" (5 món) và nút "Ăn lại hôm qua". Có "Món của tôi" (tên + kcal + đạm tuỳ chọn). Trong Sửa, đổi được tên món. Sửa kcal thì macro co giãn theo tỉ lệ (có ô bỏ chọn). Thêm món phổ biến (sữa chua có đường, cam, ổi, dưa hấu, chè, bánh flan, cà phê sữa đá, kuih/curry puff). Mỗi món thêm ≤ 80 byte. | M | Cao | U2-09, U2-07, U1-01, T2-QS, BA-G5 |
| **S-08** Lỗi AI thân thiện, chặn dữ liệu lạ | Là người dùng không rành kỹ thuật, tôi muốn lỗi được giải thích bằng tiếng Việt kèm việc cần làm, để không bối rối | **Given** lỗi mạng / từ chối / quá tải / khác. **Then** hiện đúng câu tiếng Việt như T2-13, không có chữ tiếng Anh. **Given** AI trả null, mảng hoặc chữ. **Then** "AI không trả dữ liệu đọc được · Phân tích lại". **Given** không nhận ra món. **Then** "Không nhận ra món, chụp gần hơn" + nút Chụp lại ngay đó. **Given** tệp không phải ảnh hoặc HEIC không đọc được. **Then** báo "Chỉ nhận ảnh", không bật nút Phân tích. **Given** kcal một món < 0 hoặc > 3.000, hoặc tổng bữa > 2.500. **Then** kẹp giá trị hoặc hỏi "Bạn chắc chứ?". Ô ngày không cho chọn ngày tương lai. | S–M | TB | T2-13, T2-14, T2-15, T2-16, T2-QS, U1 (ảnh bàn phím) |
| **S-09** Không nuốt lỗi lưu | Là người dùng, tôi muốn biết khi app không lưu được, để không mất dữ liệu mà không biết | **Given** bộ nhớ đầy hoặc db lỗi. **When** đổi giờ hoặc xoá bữa. **Then** toast "Chưa lưu được: bộ nhớ đã đầy" và giao diện trở về như trước. **Given** đang Sửa một bữa. **When** đổi giờ rồi Huỷ. **Then** giờ cũ được giữ, không có gì được ghi. | S | TB–Cao | T2-08, T2-09 |
| **S-10** Gợi ý ăn hợp giờ và hợp vùng | Là người ngủ muộn và ăn món Việt / hawker, tôi muốn gợi ý hợp giờ và hợp món tôi ăn được, để làm theo được | **Given** giờ ngủ 00:30. **Then** gợi ý bữa vẫn có cả ngày (giờ tính theo "phút kể từ lúc thức"). **Given** sau 21:00, hoặc calo đã ≥ 100% mục tiêu. **Then** không gợi ý ăn thêm; chỉ nhắc nước và "mai bù đạm bằng…". **Given** vùng = Việt Nam / Singapore (xem Q4). **Then** món gợi ý và từ ngữ theo vùng ("hawker", "7-Eleven" chỉ có ở SG). Whey chỉ gợi ý khi người dùng đã từng ghi whey. | M | TB | T2-06, U2-08, U1 |
| **S-11** Quay lại sau thời gian nghỉ; giai đoạn đúng | Là người tập lại sau 6 tháng nghỉ, tôi muốn app bắt đầu nhẹ và tính giai đoạn theo số buổi đã tập thật, để không chấn thương | **Given** onboarding. **Then** có thêm lựa chọn "Đã từng tập, nghỉ ≥ 3 tháng". Chọn mục này thì có 2–3 tuần "khởi động lại" với mức tạ ~70%. **Given** 4 tuần không tập. **Then** tuần trong giai đoạn không tăng (nhãn không nhảy tới 6/7). **Given** đủ 24 buổi muộn. **Then** tuần kế là D1, rồi "GĐ3 · tuần 1/6". **Given** vào GĐ2 vì hết tuần 6. **Then** nhãn là "tuần 1/7". Nhãn thanh giai đoạn và dòng chữ dùng cùng một cách đếm. Tuần giảm tải không in "+5 kg". | M | Cao | U2-05, T1-07, T1-08, T1-09, U2 |
| **S-12** Máy bận / Không có máy | Là người tập ở phòng đông, tôi muốn "máy bận" thì tập bài khác trước rồi quay lại, và "không có máy" thì được hỏi "hôm nay hay luôn luôn", để không mất bài | **When** chọn "Máy bận". **Then** bài chuyển xuống cuối danh sách, kèm toast "Tập bài kế trước, quay lại sau". **When** chọn "Phòng không có máy". **Then** hỏi "Chỉ hôm nay / Luôn luôn" (mặc định "Chỉ hôm nay"). Thông báo trong buổi và tóm tắt cuối buổi nói cùng một điều. | S | TB | U1-10, ux4 #5 |
| **S-13** Hoàn thiện chế độ tối và khả dụng | Là người dùng iPhone chế độ tối hoặc dùng trình đọc màn hình, tôi muốn mọi nút đọc rõ và được thông báo trạng thái, để dùng được trong phòng tối | Nút bị khoá: tương phản chữ ≥ 4,5:1, viền xám, không phải chữ đen trên nền xanh đậm. ✓ trên ô tích ≥ 3:1 ở chế độ tối. Mọi nút ≥ 44 px (câu hỏi xác nhận, khẩu phần, nút Hoàn tác trên toast). `#fSt #qInfo #hWSt #sSt #rSt #aiSt` có `role=status aria-live=polite`, lỗi dùng `role=alert`. Toast ở 360 px không cắt nút Hoàn tác. Có màu dự phòng cho trình duyệt không hỗ trợ `light-dark()` (iOS < 17.5). Chip ngày tập ở chế độ tối không loá. | S–M | TB | U1-09, T1-11, T2-12, T2-20, U2-nhỏ, T1-§6 |
| **S-14** Bớt chữ, câu chữ thống nhất | Là người ghét đọc, tôi muốn màn hình chỉ nói điều cần thiết, để thao tác nhanh giữa các hiệp | Kết quả buổi chỉ liệt kê bài **có thay đổi**, còn lại gộp thành "4 bài giữ nguyên". Khối giải thích preset Anytime Fitness gập lại thành "Xem chi tiết". Chú thích dưới nút Lưu tối đa 1 câu. Màn kết quả AI chỉ còn 1 nút bỏ ("Bỏ, chụp lại"). Nút Lưu có cả ở cuối danh sách món. Thống nhất "còn sức thêm 3–4 lần" ở mọi nơi. "Ô trắng" đổi thành "ô số lần". Câu ghi cân nặng chỉ nhắc "mức tạ" khi có bài thực sự đổi. Hồ sơ lần đầu để trống (placeholder "ví dụ 170"), không điền sẵn số. Có hướng dẫn camera cho Android. | S | TB | U1-06, U1-nhỏ, U2-nhỏ, U1-09, U2 |
| **S-15** Dữ liệu tích hỏng không làm trắng app | Là người dùng, tôi muốn app vẫn mở được khi dữ liệu cũ bị hỏng | **Given** `gymapp.wu={"d":null}`. **Then** app bỏ qua giá trị đó, tab Hôm nay hiện đủ bài, không có lỗi trang. | S | TB | T1-03 |
| **S-16** Sao lưu đủ + khôi phục | Là người lo mất dữ liệu (bản GitHub lưu trong trình duyệt), tôi muốn bản sao chứa đủ dữ liệu và nhập lại được, để chuyển máy hoặc chuyển giữa bản GitHub và bản Claude | Bản sao gồm cả ngày chỉ có cân nặng và `sum:*`. Có nút "Nhập bản sao" (chọn file .json → xem trước "x ngày, y buổi" → xác nhận → gộp dữ liệu, không ghi đè ngày mới hơn). Sai định dạng thì báo lỗi, không đổi gì. | M | TB–Cao | T2-19, BA-R3 |
| **S-17** Đổi bài từ Lịch tập đúng ngày | Là người lên kế hoạch tuần sau, tôi muốn đổi bài cho ngày tuần sau mà không động tới hôm nay | **Given** mở Đổi bài ở dòng T2 tuần sau. **Then** không có "Chỉ hôm nay". Có "Chỉ ngày 28/12" và "Luôn dùng". Buổi hôm nay không đổi. | S | Thấp–TB | T1-12 |

### 3.3 COULD — có thì tốt

| Mã | Nội dung | Tiêu chí chấp nhận chính | Công sức | Giá trị | Nguồn |
|---|---|---|---|---|---|
| C-01 | Giờ tập riêng cho từng ngày (T7 tập sáng) | **Given** Hồ sơ. **Then** mỗi ngày tập có ô giờ riêng (mặc định theo giờ chung). Gợi ý bữa, nhắc lịch và Hôm nay dùng giờ của ngày đó. | M | TB | U2-10 |
| C-02 | Bỏ buổi thì gợi ý dời | **Given** qua giờ tập mà chưa lưu buổi. **When** mở app hôm sau (hôm sau là ngày nghỉ). **Then** hiện "Tập bù hôm nay? [Có] [Bỏ qua]". Không bao giờ xếp 2 buổi toàn thân liền nhau. | M | TB | U2 (T6) |
| C-03 | "Hoạt động khác" ngoài lịch (đi bộ, chạy, bơi, đạp xe đi làm) theo phút | **When** thêm "Đi bộ 30 phút". **Then** ghi vào ngày đó, hiện trên dải tuần, ước tính kcal (MET). Có cộng vào ngân sách ăn hay không tuỳ Q1. | M | TB | BA-G6, chủ sản phẩm (đi bộ) |
| C-04 | Streak theo tuần + ăn mừng nhỏ | **Given** đủ buổi trong tuần. **Then** "🔥 3 tuần liền đủ buổi". Mốc buổi thứ 10 / 25 / 50 có thẻ chúc mừng. Không phạt ngày nghỉ theo lịch. | S–M | TB | BA §4 |
| C-05 | Nhắc lịch dạng .ics (không cần Google) | **When** bấm "Tải lịch (.ics)". **Then** nhận file lặp hằng tuần, có nhắc trước theo cài đặt, mở được bằng mọi app lịch. Ngoài Claude dùng `<a download>`. | M | TB | BA-G7, U2 (nhắc trên Android) |
| C-06 | Nhắc ghi bữa khi mở app | **Given** đã qua giờ bữa trưa + 1 giờ mà chưa ghi bữa nào từ 11:00. **When** mở app. **Then** thẻ "Chưa ghi bữa trưa · [Thêm nhanh]". | S | TB | U1 (quên ghi T6) |
| C-07 | Thanh trượt thời lượng bước 5 phút (40′) | **Then** chọn được 20–90 phút, bước 5 phút. | S | Thấp | U2 |
| C-08 | Lịch tập hiện đã khởi động / giãn cơ chưa ở ngày đã qua | **Then** dòng ngày đã qua có các dấu nhỏ (khởi động ✓, cardio 12′, giãn cơ ✓). | S | Thấp | T1-16 |
| C-09 | Thanh tiến độ tới giai đoạn sau | **Then** "Xây nền: 7/10 buổi · còn 1 tuần". | S | Thấp | BA §3.3 C5 |

### 3.4 WON'T (lần này) — không nên làm, và vì sao

| Đề xuất | Nguồn | Vì sao không làm |
|---|---|---|
| **Thông báo đẩy thật** (push, nhắc uống nước, thông báo app trên Android) | U2 §4 | Cần service worker + server push. Artifact chạy trong Claude không đăng ký được. 1 file + không server thì không làm được. Thay bằng Calendar (M-09), .ics (C-05), nhắc khi mở app (C-06). |
| **Quét mã vạch** món đóng gói | U2 §4 | Cần cơ sở dữ liệu sản phẩm bên ngoài (API, có thể trả phí hoặc giới hạn) và thư viện quét nặng (> 100 KB). Thay bằng "Món của tôi" (S-07) và ghi bằng chữ (M-06). |
| **Đồng bộ Apple Health / Health Connect / đồng hồ đeo** | BA §4 | Trang web không truy cập được các API này. |
| **Nhập bằng giọng nói** | U2 §4 | Web Speech trong webview của app Claude không ổn định, nhất là iOS. Bàn phím điện thoại đã có micro đọc chính tả, dùng được với M-06. |
| **Video tập theo / bài tập có video nhúng** | U2 §4 | Làm phình file, vỡ ràng buộc 1 file. Đã có ảnh bắt đầu/kết thúc và link YouTube. |
| **Ảnh trước–sau cơ thể** | U2 §4 | Dữ liệu cực kỳ nhạy cảm. Lưu ảnh lớn làm đầy localStorage (~5 MB Safari). Có thể xem lại sau khi đã có màn quyền riêng tư và "Xoá toàn bộ" (M-04). |
| **Đưa khoá API Claude thành đường chính ngoài Claude** | BA-G11, SY1 | Trả phí theo lượt, trái ràng buộc "không trả phí". Khoá lưu ở localStorage dễ bị lộ. Đề xuất ẩn thẻ này vào "Nâng cao" hoặc gỡ hẳn (Q3). |
| **Analytics gửi về server** để đo chỉ số | BA §6 | Không có server, và trái kỳ vọng riêng tư. Chỉ số được tính tại máy (S-05). |
| **Tab thứ 5 cho Hồ sơ** | U2-nhỏ | Chật màn 360 px. Hồ sơ ít dùng. |

---

## 4. Gói phát hành đề xuất

### 4.1 Bản tiếp theo (v13): "Ghi đúng, ghi đủ, bỏ được"
Mục tiêu: không còn lỗi làm **sai hoặc mất dữ liệu**, và đáp ứng đúng 2 yêu cầu chủ sản phẩm vừa nêu ("reset được" và "check được đi bộ, giãn cơ"). Tổng công sức khoảng 8–10 ngày dev, tăng file ước tính khoảng +12–18 KB.

| Thứ tự | Mục | Công sức | Vì sao làm trước |
|---|---|---|---|
| 1 | **M-01** Huỷ an toàn khi AI đang chạy | S | Rủi ro lưu nhầm dữ liệu lớn nhất (T2), đúng luồng "test thử không muốn lưu" |
| 2 | **M-02** Giờ và ngày luôn là "bây giờ" | S–M | Gần như mọi món ăn vặt đều bị ghi sai giờ (T2-04, U1-05) |
| 3 | **M-03** Checklist đủ mọi hoạt động | M | Yêu cầu trực tiếp của chủ sản phẩm; T1 xếp rủi ro TB–Cao |
| 4 | **M-04** Hoàn tác / sửa buổi + dọn dữ liệu thử | M | Yêu cầu "reset" của chủ sản phẩm; chống làm sai mức tạ |
| 5 | **M-05** Ăn vặt đúng bữa, đúng số cái | M | Ăn vặt là thói quen thật của chủ sản phẩm và 2 persona |
| 6 | **M-06** Ghi bữa bằng chữ | S | Giá trị cao, công thấp, miễn phí trong Claude (U1-01 là vấn đề số 1 của Minh) |
| 7 | **M-07** Tạ ở nhà khớp dụng cụ thật | M | An toàn và lòng tin. Lỗi iPhone "5,8 kg" |
| 8 | **M-08** Tăng tạ an toàn, đúng lời hứa | S–M | An toàn (+50% sau 1 buổi) |
| Kèm theo (vì rất nhỏ) | S-09, S-15 (không nuốt lỗi; `wu` hỏng) | S + S | Cùng chủ đề "không mất dữ liệu" |

**Định nghĩa hoàn thành cho v13:**
- Toàn bộ test FAIL liên quan của T1 (WU2, CD1, CD3, CD4, SW3, LD2, HD2, WU5) và T2 (DS3, DS4, DS5, DS8, SN3–SN7, ED1–ED3, ED5) chuyển sang PASS.
- Bộ 83 test e2e cũ vẫn PASS.
- Không lỗi console.
- Thử tay trên 1 iPhone thật (camera, bàn phím số, chế độ tối) và 1 Android 360 px.

### 4.2 Bản sau (v14): "Hợp với người bận, thấy được tiến bộ"
- M-09 (nhắc lịch đúng bài).
- S-01, S-02, S-03: trọn gói "tập ở nhà" cho persona Lan.
- S-04: đồng hồ nghỉ, buổi dở, Wake Lock.
- S-05 + S-06: tiến bộ tuần, cân nặng, lịch sử calo dễ hiểu.
- S-11: quay lại sau thời gian nghỉ.

### 4.3 Để sau (v15+)
- S-07 (tìm món / món của tôi). Có thể kéo lên v14 nếu chủ sản phẩm chọn ưu tiên ăn uống.
- S-08, S-10, S-12, S-13, S-14, S-16, S-17.
- Toàn bộ C-01…C-09.

### 4.4 Rủi ro của kế hoạch
- **Dung lượng file:** 227 KB, cộng v13 và v14 có thể lên khoảng 260 KB. Đề xuất ngân sách ≤ 270 KB. Mỗi PR ghi số KB tăng thêm.
- **iOS chưa được test tự động** (cả T1 và T2 đều nêu). Cần một buổi thử tay trên iPhone trước mỗi bản phát hành.
- **S-01 (circuit ở nhà)** đụng tới logic lịch theo `pt_spec`. Nên có PT xem lại mẫu buổi 30/45 phút trước khi dev làm.

---

## 5. Câu hỏi mở cho chủ sản phẩm (người dùng thật)

| # | Câu hỏi | Ảnh hưởng tới | Gợi ý của BA |
|---|---|---|---|
| Q1 | **Có cộng calo đốt khi tập / đi bộ vào ngân sách ăn hôm đó không?** Lan thấy 1.310 kcal quá chặt. Cộng vào thì dễ chịu hơn nhưng giảm cân chậm hơn. | S-10, C-03, U2-08 | Cộng 50% ước tính của buổi tập, chỉ vào ngày tập. Thêm lựa chọn tốc độ giảm "chậm / vừa". |
| Q2 | **"Reset" mà bạn cần là ở mức nào?** (a) bỏ bữa vừa lưu (đã có ✕ + Hoàn tác), (b) xoá cả một ngày, (c) hoàn tác buổi tập vừa lưu, (d) xoá toàn bộ dữ liệu để dùng lại từ đầu. | M-04 | Làm cả b, c, d. a đã có. |
| Q3 | **Ở bản GitHub, có giữ ô nhập khoá API Claude (trả phí theo lượt) không?** | M-06, Won't | Gỡ hẳn, hoặc giấu vào "Nâng cao" kèm cảnh báo "trả phí". Ngoài Claude thì hướng dẫn dùng Thêm nhanh và Món của tôi. |
| Q4 | **Món ăn và gợi ý theo Việt Nam hay Singapore?** Minh muốn món hawker, Lan thấy "hawker" lạ. | S-10, S-07 | Thêm ô "Nơi sống: Việt Nam / Singapore" trong Hồ sơ, mặc định theo múi giờ. |
| Q5 | **Bỏ bài vì "Mệt" thì buổi sau có tập bù bài đó không?** | M-08 | Không dồn bài, giữ mức tạ. Chỉ "Hết giờ" và "Máy bận" mới dồn. |
| Q6 | **"Phòng không có máy" mặc định là chỉ hôm nay hay luôn luôn?** | S-12 | Hỏi lại mỗi lần, mặc định "Chỉ hôm nay". |
| Q7 | **Bạn chủ yếu dùng bản trong Claude hay bản GitHub?** Hai bản không chung dữ liệu. | S-16, M-06, M-09 | Dùng bản Claude làm chính (AI miễn phí, dữ liệu theo tài khoản). Bản GitHub để dự phòng, có Xuất/Nhập để chuyển dữ liệu. |
| Q8 | **Chấp nhận tăng tạ chậm hơn để an toàn không?** Ví dụ tối đa +10% mỗi lần, mỗi bài tối đa 1 lần/tuần ở giai đoạn đầu. | M-08 | Có. Mới tập 1 tháng thì chậm mà chắc. |
| Q9 | **Lịch trên điện thoại: chấp nhận tiêu đề chung "Tập gym · mở app xem bài", hay muốn từng buổi ghi rõ bài?** Ghi rõ bài thì phải đồng bộ lại mỗi tuần. | M-09 | Tiêu đề chung. |
| Q10 | **Điện thoại của bạn chạy iOS bản mấy?** Màu giao diện dùng `light-dark()`, cần iOS ≥ 17.5. | S-13 | Nếu dưới 17.5 thì đẩy phần "màu dự phòng" của S-13 lên v13. |
| Q11 | **Ưu tiên tiếp theo là tập ở nhà (S-01…S-03) hay ghi ăn nhanh hơn (S-07)?** | Thứ tự v14 | Tuỳ bạn tập ở nhà nhiều hay ít. Lan cần S-01, Minh cần S-07. |
| Q12 | **Có đồng ý cho file lớn tới khoảng 270 KB không?** Tải chậm hơn một chút lần đầu mở. | Toàn bộ | Đồng ý, kèm ngân sách mỗi tính năng. |
