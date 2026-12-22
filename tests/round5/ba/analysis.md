# Phân tích nghiệp vụ (BA) — "Gym của tôi", vòng 5

- Người viết: BA mảng mobile app (fitness/health).
- Bản được phân tích: `review/round5/app.html` (227 274 byte, bản cố định). Không sửa file này.
- Cách làm:
  - Đọc toàn bộ tài liệu cũ: `pt_spec.md`, `nutrition_spec.md`, `user_feedback.md`, `ux2_*.md`, `ux3_designer.md`, `ux4_user.md`, `e2e/report.md`.
  - Tự dùng thử bằng Playwright (Chromium, giả lập điện thoại 390×844 và 360×740, mock `window.claude`, đồng hồ cố định T2 21/12/2026).
  - Script và ảnh chụp nằm ở `/tmp/claude-0/s/692570820430/scratchpad/ba/` (`explore.js`, `ex2.js`…`ex5.js`).
- Các con số "đã đo" trong tài liệu này là kết quả tôi tự chạy. Những gì lấy từ báo cáo cũ đều ghi rõ nguồn.

---

## 1. Tóm tắt cho chủ sản phẩm (đọc 1 phút)

1. **App đã đủ tính năng cho một người mới tập.** Lịch có giai đoạn, mức tạ rõ ("Tổng đĩa 35 kg · mỗi bên 17,5 kg"), tự tăng/giảm tạ, ghi bữa bằng ảnh có câu hỏi xác nhận, thêm nhanh món, có cả ăn vặt (bánh quy, Oreo, Chocopie, trà sữa…). Vấn đề lớn nhất không còn là *thiếu tính năng* mà là **giữ chân người dùng**:
   - Không có thông báo đẩy thật. Chỉ có Google Calendar, và phải đồng bộ tay.
   - Không có màn "tiến bộ của tôi". Dữ liệu nằm rải ở 3 tab.
   - Ghi bữa vẫn mất 5–8 lần bấm.
2. **Ba khoảng trống ảnh hưởng trực tiếp đến 2 người dùng thử vòng này:**
   - **Lan (tập ở nhà, ít thời gian):** buổi tạ ở nhà 30 phút chỉ có **1 bài**, toàn thân mà chỉ có squat. Đã đo: 30 phút → 1 bài; 45 phút → 3 bài; 60 phút → 4 bài.
   - **Minh (iPhone giao diện tối):** app *có* chế độ tối (`color-scheme: light dark` + `light-dark()`), nhưng còn lỗi hoàn thiện: nút bị khoá rất mờ, chip ngày loá, chữ "ô trắng" sai (U1-09). *Đính chính sau khi đọc báo cáo user1 và tester2: bản nháp đầu viết nhầm là "không có chế độ tối", vì tôi chỉ tìm `prefers-color-scheme`.*
   - **Cả hai:** lưu buổi tập xong thì **không hoàn tác được**. Đây cũng chính là nỗi đau "không reset được" mà người dùng thật đã nêu với phần calo. Bữa ăn thì đã có "Bỏ, không lưu" và ✕ xoá + Hoàn tác.
3. **Ràng buộc chi phối mọi quyết định:**
   - Miễn phí.
   - Một file HTML, không có server.
   - AI chỉ dùng được khi mở trong Claude.

   Vì vậy các mẫu "chuẩn" (push notification, đồng bộ đám mây riêng, cơ sở dữ liệu món ăn lớn, đeo đồng hồ) phải được thay bằng phương án nhẹ: Calendar/.ics, `window.claude` db, danh sách món tự có, nhập tay.

---

## 2. Chân dung người dùng & Job-to-be-done

### 2.1 Người dùng thật (chủ sản phẩm)
- Người Việt, dân văn phòng, mới tập khoảng 1 tháng, đi 3–4 buổi/tuần sau giờ làm.
- Mục tiêu: giảm mỡ bụng + lên cơ.
- Dùng điện thoại là chính, không rành thuật ngữ gym tiếng Anh, không muốn trả phí.
- Nguồn: `user_feedback.md`, và phần bối cảnh do điều phối viên chuyển sang.
- Hành vi đáng chú ý:
  - Hay thử tính năng rồi muốn **xoá dữ liệu thử**: "tôi không muốn lưu thông tin đó nhưng không reset được".
  - Ăn vặt 1–2 cái bánh và muốn ghi luôn những lần đó.
  - Kỳ vọng checklist bao trọn **mọi hoạt động** của buổi tập: đi bộ, giãn cơ, không chỉ bài tạ.

### 2.2 Persona vòng 5

| | **Minh** | **Lan** |
|---|---|---|
| Hồ sơ | Nam, mới tập, Anytime Fitness Singapore, iPhone để **giao diện tối** | Nữ, **tập ở nhà**, **ít thời gian** (20–30 phút), Android màn **360 px** |
| Bối cảnh dùng | Ở phòng tập: 1 tay, giữa các hiệp, mạng phòng gym chập chờn | Ở nhà: tranh thủ tối hoặc sáng sớm, có thể bị gián đoạn (con nhỏ, việc nhà) |
| Nỗi lo | "Máy này là máy gì, chỉnh thế nào, nặng bao nhiêu là đúng?" | "30 phút thì tập gì cho đủ? Có cần mua thêm dụng cụ không?" |
| Thành công là | Biết chính xác làm gì ở từng máy, tạ tăng đều mà không chấn thương | Tập đều 3 buổi/tuần ở nhà, ăn uống vừa đủ mà không phải tính toán |

### 2.3 Job-to-be-done (JTBD)

| # | Khi… | tôi muốn… | để… | Mức đáp ứng hiện tại |
|---|---|---|---|---|
| J1 | đứng trong phòng tập, không có PT | biết ngay bài tiếp theo, máy nào, mức tạ bao nhiêu | tập đúng mà không phải hỏi ai | **Tốt.** Mức tạ hiện ngay, có ảnh máy và hướng dẫn chỉnh máy. |
| J2 | tập xong (hoặc đang tập) | đánh dấu nhanh **mọi việc đã làm**, gồm khởi động, cardio, giãn cơ | thấy mình đã hoàn thành và app chỉnh buổi sau cho đúng | **Khá.** Đã có ô tích riêng cho khởi động/cardio/giãn cơ (`data-wck`) và nút "Xong buổi cardio". Nhưng: lưu xong không hoàn tác được; tóm tắt ghi "✗ khởi động, ✗ cardio, ✗ giãn cơ" nghe như bị chấm trượt; chưa có hoạt động tự do như "đi bộ 30 phút" ngoài lịch. |
| J3 | vừa ăn xong | ghi bữa trong < 30 giây, kể cả bữa phụ | biết hôm nay còn ăn được bao nhiêu | **Khá.** Ảnh + AI chỉ có trong Claude; thêm nhanh từ danh sách 43 món. Chưa có "ăn lại món gần đây" hay "món yêu thích". |
| J4 | lỡ nhập thử hoặc nhập sai | xoá hoặc hoàn tác ngay | dữ liệu không bị bẩn | **Ăn uống: tốt** (Bỏ, không lưu; ✕ + Hoàn tác). **Tập: thiếu** (lưu buổi xong chỉ còn cách "Xoá lịch sử tập", tức xoá toàn bộ). |
| J5 | cuối tuần | xem tuần này mình đã làm được gì, đang tiến hay lùi | có động lực tiếp tục | **Yếu.** Dữ liệu nằm rải rác: dải ✓ trong tuần (Hôm nay), "đã hoàn thành N buổi" (Lịch tập), biểu đồ calo 7/30 ngày (Ăn uống). Không có biểu đồ mức tạ hay cân nặng theo thời gian, không có tổng kết tuần. |
| J6 | đến giờ tập | được nhắc | không quên buổi | **Trung bình.** Phải đồng bộ Google Calendar thủ công và cần tài khoản Google đã kết nối với Claude. Không có nhắc ghi bữa. |
| J7 | ít thời gian (Lan) | có buổi tập ngắn mà vẫn đủ toàn thân | không bỏ tập vì bận | **Yếu.** 30 phút chỉ ra 1 bài tạ (đã đo). |

---

## 3. Bản đồ hành trình (User Journey Map)

Thang cảm xúc: 😀 tốt · 🙂 ổn · 😐 trung tính · 😕 khó chịu · 😣 bỏ cuộc.

### 3.1 Hành trình A — Đi tập một buổi (Minh ở gym; Lan ở nhà)

| Bước | Hành động | Điểm chạm | Cảm xúc | Nỗi đau / rủi ro | Cơ hội |
|---|---|---|---|---|---|
| A1. Được nhắc | Nhận thông báo 30 phút trước giờ tập | Google Calendar (nếu đã đồng bộ) | 😐 | Chưa đồng bộ thì không có nhắc gì. Đổi lịch mà quên bấm Đồng bộ lại thì nhắc sai. | Nhắc trong app: thẻ "Hôm nay tập lúc 18:00" + nút "Thêm vào lịch" dạng **.ics** (không cần Google, không tốn phí). Tự nhắc đồng bộ lại khi lịch thay đổi. |
| A2. Mở app | Tab Hôm nay | Thẻ buổi tập + dải tuần | 🙂 | Người mới vẫn thấy thẻ chào nếu chưa điền hồ sơ (kể cả sau khi đã lưu buổi). Chế độ tối có, nhưng còn chỗ mờ hoặc loá. | Rà soát tương phản ở chế độ tối. |
| A3. Khởi động | Tích "Khởi động" | Ô `wu-check` | 🙂 | — | Bấm vào mục thì tự bật đồng hồ đếm ngược 5–8 phút. |
| A4. Tập từng bài | Xem mức tạ → tập → tích ✓ → Nhẹ/Vừa/Nặng; hoặc ghi từng hiệp + đồng hồ nghỉ | Thẻ bài, đồng hồ nghỉ | 😀 / 😕 | Màn hình tự tắt giữa hiệp: không có Wake Lock. Mỗi thẻ có 3 nút + hình, nhiều thao tác cho 1 tay. Máy không có thì phải "Không tập" → lý do (đã tự đổi bài thay + Hoàn tác). **Lan 30 phút: chỉ 1 bài.** | Chế độ "đang tập" (1 bài/màn hình, nút to ở vùng ngón cái). Wake Lock. Buổi ngắn kiểu vòng (circuit) cho 20–30 phút. |
| A5. Cardio + giãn cơ | Tích cardio, giãn cơ | Ô `wu-check` | 🙂 | Không ghi được *thời lượng thật* ("chỉ đi bộ 10 phút"). Đi bộ ngoài trời hoặc đi bộ tới chỗ làm không có chỗ ghi. | Cho sửa số phút. Thêm "Hoạt động khác" (đi bộ, chạy, bơi…) ghi theo phút. |
| A6. Lưu buổi | "Lưu buổi tập · 5/5 bài" (thanh dính đáy) | Thanh Lưu | 🙂 | Không hoàn tác được. Tóm tắt ghi "✗ khởi động…" khi chưa tích. Tăng tạ có thể quá nhanh nếu chỉ tích ✓ mà để trống số lần (ux4 #3: GĐ1 đã chậm lại, cần kiểm lại). | Toast "Đã lưu · Hoàn tác" (10 giây) + nút "Sửa buổi hôm nay". Viết tóm tắt theo hướng tích cực. |
| A7. Sau buổi | Xem kết quả và mức tạ lần sau; gợi ý bữa sau tập | Thẻ kết quả, thẻ Ăn uống | 🙂 | Không có cảm giác "thành tựu": không có streak buổi tập, không có mốc (ví dụ "buổi thứ 10"). | Thẻ ăn mừng nhỏ + chuỗi tuần đạt mục tiêu. |

### 3.2 Hành trình B — Ghi bữa ăn (bữa chính và bữa phụ)

| Bước | Hành động | Điểm chạm | Cảm xúc | Nỗi đau / rủi ro | Cơ hội |
|---|---|---|---|---|---|
| B1. Quyết định ghi | Vừa ăn xong / đang ăn | Tab Ăn uống, hoặc "Ghi bữa ăn" ở Hôm nay | 😐 | Không có nhắc ghi bữa. Quên ghi là chuyện phổ biến nhất ở các app dinh dưỡng. | Nhắc nhẹ trong app ("Bạn chưa ghi bữa trưa") khi mở app; có thể kèm sự kiện lịch. |
| B2a. Có ảnh (trong Claude) | Chụp/chọn ảnh → Phân tích calo | `fCamBtn`/`fPick` → `fGo` | 🙂 | Chỉ chạy trong Claude. Ngoài Claude thì đòi khoá API (**trả phí**, trái ý chủ sản phẩm). | Ngoài Claude: ẩn ô khoá API sau một lựa chọn "nâng cao", đưa thêm nhanh lên đầu. |
| B2b. Không ảnh / bữa phụ | Thêm nhanh: chọn món (danh sách 43 món, gồm ăn vặt) × số cái (½–5) → Thêm | `qFood`, `qMul`, `qAdd` | 🙂 | Danh sách thả xuống 43 dòng, không tìm kiếm được, không có "gần đây". Món không có trong danh sách thì không có cách nhập tay kcal. | Ô tìm kiếm + "Món gần đây/hay ăn" (1 chạm "Ăn lại") + "Món tự nhập (tên, kcal, đạm)". |
| B3. Xác nhận AI | Trả lời 1–3 câu hỏi → Tính lại | Khối xác nhận (đã lên ngay dưới Tổng) | 🙂 | Đã tự cuộn tới kết quả (đo được scrollY 687 ở 360 px). Danh sách món phía dưới vẫn dày: mỗi món 5 nút + 4 ô số. | Mỗi món thu gọn còn 1 dòng. |
| B4. Lưu | Chọn bữa (8 loại, có bữa phụ) → Lưu; hoặc "Bỏ, không lưu" | `fSave` | 😀 | — | — |
| B5. Sai, muốn bỏ | ✕ xoá + Hoàn tác; Sửa | Nhật ký | 🙂 | Muốn xoá cả ngày thử nghiệm thì phải xoá từng bữa. | "Xoá các bữa của ngày này" có Hoàn tác (đúng nhu cầu "reset" của chủ sản phẩm). |
| B6. Xem còn lại | Tổng, macro, gợi ý bữa còn lại | `fSum`, `fSug` | 🙂 | Gợi ý đã có món cụ thể. | — |

### 3.3 Hành trình C — Theo dõi tiến bộ tuần

| Bước | Hành động | Điểm chạm | Cảm xúc | Nỗi đau / rủi ro | Cơ hội |
|---|---|---|---|---|---|
| C1. "Tuần này mình thế nào?" | Mở app CN tối | Không có màn riêng | 😕 | Phải ghép từ 3 nơi: dải ✓ ở Hôm nay, "đã hoàn thành N buổi" ở Lịch tập, biểu đồ calo ở Ăn uống. | **Thẻ "Tuần này"** ở đầu Hôm nay (hoặc tự hiện T2): buổi tập x/y, ngày ghi bữa x/7, đạm TB, cân nặng ±. |
| C2. Sức mạnh có tăng không? | — | Chỉ thấy "mức tạ lần sau" | 😕 | Không có lịch sử mức tạ theo bài, không có "kỷ lục cá nhân". | Danh sách "Mức tạ: tuần 1 → nay" cho từng bài (dạng bảng nhỏ hoặc sparkline). |
| C3. Cân nặng có giảm không? | Ghi cân nặng | `hW`/`hWSave` | 😐 | Ghi được nhưng không có đồ thị xu hướng (trung bình 7 ngày). | Đường xu hướng + cảnh báo nhẹ nếu giảm quá 1%/tuần. |
| C4. Calo tuần | 7/30 ngày, Đạt/Gần đạt | `hChart`, `hKpis` | 🙂 | ux4: không ghi rõ vì sao "Gần đạt"; cột không có số. | Chú thích lý do ("thiếu 20 g đạm"). |
| C5. Lên giai đoạn | Tab Lịch tập | Thẻ giai đoạn | 🙂 | Điều kiện rõ ("qua tuần 4 và đủ 10 buổi") nhưng không có thanh tiến độ "7/10 buổi". | Thanh tiến độ tới giai đoạn sau. |

---

## 4. So sánh với các mẫu chuẩn của app fitness/nutrition trên mobile

Thang: ✅ đạt · 🟡 một phần · ❌ chưa có. Cột "Phương án hợp ràng buộc" là cách làm được mà không tốn phí, vẫn 1 file, vẫn chạy trong Claude.

| Mẫu chuẩn | Ở app hiện tại | Đánh giá | Phương án hợp ràng buộc |
|---|---|---|---|
| **Onboarding** ngắn, hỏi mục tiêu trước rồi cho "thắng nhỏ" ngay | Thẻ chào 3 bước, có "Dùng số mặc định"; hồ sơ tự lưu, nhưng trang Hồ sơ rất dài | 🟡 | Onboarding 3 màn (Mục tiêu → Nơi tập + thời gian/buổi → Cơ thể), phần còn lại để sau. Cuối onboarding cho xem ngay buổi đầu tiên. |
| **Thói quen / streak** | Có "Chuỗi ngày đạt" (calo). Không có streak buổi tập hay tuần đạt | 🟡 | Streak theo **tuần** ("3 tuần liền đủ buổi"), hợp người tập 3 buổi/tuần hơn streak theo ngày. Có "ngày nghỉ hợp lệ" để không gây áp lực. |
| **Nhắc nhở** | Google Calendar qua MCP (chỉ trong Claude, phải đồng bộ tay) | 🟡 | Thêm tải **.ics** (miễn phí, dùng được với mọi app lịch). Nhắc trong app khi mở. Nhắc đồng bộ lại khi lịch thay đổi. |
| **Thông báo đẩy** | Không có (web 1 file chạy trong Claude không có service worker hay push server) | ❌ (do ràng buộc) | Chấp nhận giới hạn. Dùng sự kiện lịch làm "thông báo". **Không** dựng server push. |
| **Tiến độ** (biểu đồ sức mạnh, cân nặng, tổng kết tuần) | Chỉ có biểu đồ calo 7/30 ngày | 🟡 / ❌ | Thẻ "Tuần này" + lịch sử mức tạ + đường cân nặng, vẽ bằng SVG thuần trong file. |
| **Ghi nhanh** (gần đây, yêu thích, tìm kiếm, nhập tay, quét mã vạch) | Danh sách thả xuống 43 món + ảnh AI | 🟡 | Tìm kiếm + gần đây + "Ăn lại" + món tự tạo. **Bỏ quét mã vạch** (cần cơ sở dữ liệu ngoài). |
| **Offline** | Bản GitHub chạy offline được (localStorage), trừ AI. Trong Claude cần mạng | 🟡 | Giữ nháp buổi tập offline (đã có `gymapp.wip`). Báo rõ "AI cần mạng" khi lỗi. |
| **Dùng một tay** | Tab dưới, thanh Lưu dính đáy, bottom sheet, vùng chạm ≥ 44 px (đã kiểm ở AX2) | ✅ / 🟡 | Chế độ "đang tập" 1 bài/màn hình là bước tiếp theo. |
| **Giữ màn hình sáng khi tập** | Chưa có (không có `wakeLock`) | ❌ | `navigator.wakeLock` khi đang có đồng hồ nghỉ hoặc đã tích bài, kèm fallback im lặng. |
| **Accessibility** | Có `aria-live`, `role=tablist`, nhãn, vùng chạm, cỡ chữ ô nhập ≥ 16 px. Có chế độ tối theo hệ thống (`light-dark()`), nhưng nút bị khoá ở chế độ tối còn mờ. Nhiều ô trạng thái thiếu `aria-live` (T2-20). Chưa thử VoiceOver/TalkBack | 🟡 | Kiểm tương phản AA, kể cả trạng thái khoá. Tôn trọng `prefers-reduced-motion`. Phóng chữ 200% không vỡ bố cục. |
| **Quyền riêng tư dữ liệu sức khoẻ** | Có câu "dữ liệu lưu trong tài khoản Claude / trình duyệt", có tải bản sao. Không có "xoá **toàn bộ** dữ liệu", không có màn quyền riêng tư; ảnh bữa ăn gửi cho AI. Bản GitHub lưu khoá API ở localStorage | 🟡 | Màn "Dữ liệu của tôi": nói rõ cái gì lưu ở đâu, cái gì gửi cho AI. Nút **Xoá toàn bộ dữ liệu** (xác nhận 2 bước). Xuất **và nhập** bản sao. Không lưu ảnh gốc nếu không cần. |
| **Hoàn tác / chống mất dữ liệu** | Tốt ở Ăn uống và dụng cụ. Thiếu ở Lưu buổi tập | 🟡 | Hoàn tác + sửa buổi hôm nay. |
| **Cá nhân hoá theo thời gian rảnh** | Số bài cắt theo phút, nhưng 30 phút chỉ còn 1 bài | ❌ cho người bận | Mẫu "buổi ngắn": vòng 3–4 bài, ít nghỉ, cardio thay bằng chính vòng tập. |
| **Đồng bộ nhiều thiết bị** | Trong Claude: db tài khoản. Bản GitHub: chỉ trình duyệt đó. Hai bản **không chung dữ liệu** | 🟡 | Xuất/nhập file để chuyển dữ liệu. Ghi rõ trên giao diện đang dùng bản nào. |
| **Thiết bị đeo / Health Connect / Apple Health** | Không có | ❌ (do ràng buộc) | Không làm. Thay bằng ghi tay "Hoạt động khác". |

---

## 5. Khoảng trống (gap) và rủi ro sản phẩm

### 5.1 Khoảng trống (xếp theo ảnh hưởng tới giữ chân người dùng)

| ID | Khoảng trống | Bằng chứng | Ảnh hưởng |
|---|---|---|---|
| G1 | **Không hoàn tác hay sửa được buổi tập đã lưu** | `finishWorkout` chỉ `toast('✓ Đã lưu')`, không có nút Hoàn tác. Cách duy nhất là "Xoá lịch sử tập" (xoá tất cả) | Người dùng thật đã phàn nàn "không reset được" (với calo). Phần tập sẽ gặp đúng vấn đề này. Dữ liệu thử làm lệch mức tạ. |
| G2 | **Buổi ngắn quá mỏng** | Ở nhà, 30 phút: 1 bài (goblet squat). 45 phút: 3 bài. 60 phút: 4 bài (đo bằng `ex5.js`) | Lan (persona chính "ít thời gian") gần như không có buổi tạ toàn thân. |
| G3 | **Không có màn tiến bộ / tổng kết tuần** | Không có chuỗi "Tuần này", không có lịch sử mức tạ hay đồ thị cân nặng | Mất động lực sau tuần 2–3. Đây là lý do bỏ app phổ biến nhất. |
| G4 | **Chế độ tối chưa hoàn thiện** (đã đính chính: app *có* chế độ tối) | Nút bị khoá mờ, chip loá, chữ "ô trắng" (U1-09) | Minh tưởng app bị đơ. |
| G5 | **Ghi bữa phụ vẫn chậm, không có "gần đây/ăn lại"** | Danh sách thả xuống 43 món, không tìm kiếm được, không nhập tay kcal | Bữa phụ (1–2 cái bánh) là thứ hay bị bỏ quên. |
| G6 | **Hoạt động ngoài lịch** (đi bộ, chạy, đạp xe đi làm) không ghi được | Chỉ có ô tích cho khởi động/cardio/giãn cơ trong buổi | Người dùng thật hỏi "đi bộ có check được không". Calo tiêu hao không phản ánh hoạt động thật. |
| G7 | **Nhắc nhở phụ thuộc Google + Claude** | MCP chỉ có trong Claude, đồng bộ bằng tay | Người không dùng Google Calendar thì không có nhắc nào. |
| G8 | **Xoá toàn bộ dữ liệu / dọn dữ liệu thử** | Chỉ có "Xoá lịch sử tập" (giữ nhật ký ăn) và xoá từng bữa | Không đáp ứng nhu cầu "reset" trọn gói. Kỳ vọng về quyền riêng tư dữ liệu sức khoẻ. |
| G9 | **Màn hình tắt khi nghỉ giữa hiệp** | Không có Wake Lock | Đồng hồ nghỉ mất tác dụng khi khoá màn hình (nhất là iPhone). |
| G10 | **Tóm tắt buổi tập mang giọng chấm điểm** | "✗ khởi động, ✗ cardio, ✗ giãn cơ" khi chưa tích | Người mới dễ thấy bị phán xét. |
| G11 | **Bản GitHub mời nhập khoá API trả phí** | Thẻ `ai-key-card`: "trả phí theo lượt dùng" | Trái ràng buộc "không trả phí". Rủi ro lộ khoá vì khoá lưu ở localStorage. |
| G12 | **Người tập chỉ ở nhà vẫn thấy nút "Hôm nay tập ở phòng gym"** | Lan, `homeDays` = mọi ngày | Gây nhiễu nhẹ. |

### 5.2 Rủi ro sản phẩm

| ID | Rủi ro | Khả năng | Mức độ | Giảm thiểu |
|---|---|---|---|---|
| R1 | **An toàn tập luyện:** tự tăng tạ quá nhanh khi người dùng chỉ tích ✓ (ux4 #3) | Trung bình | Cao (chấn thương) | Giữ quy tắc GĐ1 chậm. Hỏi cảm nhận trước khi tăng. Trần % tăng mỗi tuần. Tester cần kiểm lại ở vòng 5. |
| R2 | **Sai số calo từ AI** khiến người dùng ăn quá ít hoặc quá nhiều | Trung bình | Trung bình | Hiển thị khoảng (230–300 kcal), độ tin cậy. Sàn calo tối thiểu. Không cho đặt mục tiêu dưới mức an toàn. |
| R3 | **Mất dữ liệu:** localStorage bị xoá trên bản GitHub; 2 bản không chung dữ liệu | Trung bình | Cao | Nhắc tải bản sao định kỳ. Thêm chức năng **nhập** bản sao. |
| R4 | **Phụ thuộc nền tảng Claude:** API `window.claude` thay đổi, hoặc người dùng hết lượt dùng Claude (đã từng: "chạy có 20%") | Trung bình | Cao | Mọi tính năng lõi (ghi tập, thêm nhanh, lịch) phải chạy được khi không có AI. Thông báo lỗi AI rõ ràng. |
| R5 | **File phình to:** 227 KB, đã vượt mốc 150 KB của bench (E4) | Cao | Trung bình (tải chậm, khó bảo trì) | Ngân sách dung lượng cho mỗi tính năng mới. Không nhúng ảnh base64. Dùng thư mục `img/` tương đối. |
| R6 | **Dữ liệu sức khoẻ** (cân nặng, ảnh bữa ăn) gửi cho AI và lưu trong tài khoản | Thấp | Trung bình | Giải thích minh bạch. Không lưu ảnh nếu người dùng không muốn. Có nút xoá toàn bộ. |
| R7 | **Quá tải tính năng với người mới:** app nhiều chữ (ux4: "Dễ hiểu 7/10") | Cao | Trung bình | Ẩn bớt nâng cao. Mỗi màn trả lời 1 câu hỏi. Ưu tiên làm gọn trước khi thêm mới. |
| R8 | **Kiểm thử thiếu WebKit/iOS thật** (e2e §6) trong khi Minh dùng iPhone | Cao | Trung bình | Chạy WebKit của Playwright nếu có. Thử tay trên iPhone: camera, `type=time`, safe-area, âm bíp. |

---

## 6. Chỉ số thành công đề xuất

Đo được ngay trong app mà không cần server: tính từ dữ liệu `TR`/nhật ký ăn, hiển thị trong thẻ "Tuần này". Đây cũng chính là dữ liệu cho chủ sản phẩm tự theo dõi.

### 6.1 North Star
**Số tuần "đủ nhịp" liên tiếp** = tuần có ≥ số buổi đã lên lịch được lưu **và** ≥ 4 ngày có ghi bữa ăn.
Phản ánh đúng mục tiêu của chủ sản phẩm: tập đều + ăn có kiểm soát.

### 6.2 Chỉ số theo hành trình

| Hành trình | Chỉ số | Cách tính | Mục tiêu ban đầu |
|---|---|---|---|
| A. Đi tập | **Tỉ lệ buổi được ghi** | buổi đã Lưu / buổi theo lịch trong tuần | ≥ 80% |
| A | **Tỉ lệ buổi ghi đủ** | buổi có ≥ 80% mục được đánh dấu (bài + khởi động + cardio + giãn cơ) / buổi đã lưu | ≥ 70% |
| A | Thời gian ghi 1 buổi (cách nhanh) | số lần chạm từ mở app đến Lưu | ≤ 8 lần chạm |
| A | **Tỉ lệ hoàn tác / sửa buổi** | số lần hoàn tác / số buổi lưu | Theo dõi. Cao bất thường nghĩa là luồng lưu gây hiểu nhầm |
| A | An toàn: tăng tạ mỗi tuần mỗi bài | % thay đổi mức tạ | ≤ 10%/tuần ở GĐ1 |
| B. Ghi bữa | **Số ngày có ghi bữa / tuần** | ngày có ≥ 2 bữa | ≥ 4/7 (tháng 1), ≥ 5/7 (tháng 2) |
| B | Số bữa phụ được ghi / tuần | bữa loại "phụ" | > 0 (chứng tỏ người dùng tin là ghi được) |
| B | Thời gian ghi 1 bữa | lần chạm: thêm nhanh ≤ 4; ảnh ≤ 6 | — |
| B | Tỉ lệ dùng "Ăn lại / gần đây" | bữa từ gần đây / tổng bữa | ≥ 30% sau 2 tuần |
| C. Tiến bộ | Tỉ lệ ngày đạt (calo trong vùng + đạm ≥ 90%) | đã có trong `hKpis` | ≥ 3/7 |
| C | Số lần ghi cân nặng / tuần | — | ≥ 1 |
| C | Mở thẻ "Tuần này" | có/không mỗi tuần | ≥ 1 lần/tuần |
| Giữ chân | Hoạt động D7 / D30 | có ≥ 1 lần ghi (tập hoặc ăn) vào ngày 7 / ngày 30 | D7 ≥ 70%, D30 ≥ 50% (nhóm nhỏ, tự dùng) |
| Chất lượng | Lỗi chặn (P0) mỗi bản | từ e2e | 0 |

Ghi chú: app không có analytics server, nên các chỉ số trên được **tính tại máy từ dữ liệu của chính người dùng**. Đây vừa là chỉ số sản phẩm, vừa là nội dung hiển thị cho người dùng. Không gửi số liệu đi đâu cả, giữ đúng quyền riêng tư.

---

## 7. Giả thuyết cần kiểm qua báo cáo của nhóm (cho giai đoạn 2)
1. Tester 1 sẽ xác nhận: ô tích khởi động/cardio/giãn cơ đã chạy; buổi ngắn quá mỏng; không hoàn tác được buổi đã lưu; tốc độ tăng tạ.
2. Tester 2 sẽ xác nhận: thêm nhanh có ăn vặt; luồng "Bỏ, không lưu"; độ đúng của Tính lại khi có khẩu phần ≠ 1; xử lý lỗi AI; dữ liệu và quyền riêng tư.
3. Minh (iPhone tối) sẽ nêu: chế độ tối, màn hình tắt, chữ nhiều, máy ở Anytime Fitness.
4. Lan (360 px, ở nhà) sẽ nêu: buổi 30 phút, tạ ở nhà không khớp tạ thật (ux4 #6), bố cục 360 px.

Giai đoạn 2 sẽ dùng 4 báo cáo để xác nhận hoặc bác bỏ các giả thuyết này trong `backlog.md`.
