# Gym support

App hướng dẫn tập gym và theo dõi ăn uống, tối ưu cho điện thoại. Toàn bộ app nằm trong một file `index.html`.

**Mở app:** https://dinh190900-dotcom.github.io/gym-app/

## Tính năng
- Lịch tập theo giai đoạn (Làm quen → Xây nền → Tăng tiến), mức tạ gợi ý cho từng bài, ghi buổi tập và tự tăng/giảm tạ.
- Tập ở phòng gym hoặc ở nhà (tạ đơn, kettlebell, ghế, thảm), đổi bài thay thế khi thiếu máy.
- Ảnh minh hoạ bài tập: tư thế bắt đầu và kết thúc.
- Ghi bữa ăn, khẩu phần, lịch sử calo 7/30 ngày, gợi ý các bữa còn lại.

## Lưu ý khi mở ngoài Claude
Trên GitHub Pages, dữ liệu lưu trong trình duyệt của máy (localStorage). Nhắc lịch qua Google Calendar chỉ chạy khi mở app trong Claude.

**AI phân tích ảnh (bữa ăn, máy tập)** chỉ có khi mở app trong Claude (dùng gói Claude của bạn, không trả thêm phí). Bản GitHub không có AI; vẫn dùng được Thêm nhanh món và mọi phần tập luyện.

## Kiểm thử
```
cd tests/e2e && node e2e.js            # 87 test hành trình người dùng (Playwright)
E2E_HTML=$PWD/index.html node tests/round5/tester1/t1.js   # vòng 5: tập luyện
E2E_HTML=$PWD/index.html node tests/round5/tester2/t2.js   # vòng 5: ăn uống + hệ thống
cd tests/bench && node bench.js ../../index.html --name local
```

## Nguồn ảnh
Ảnh bài tập lấy từ [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (Unlicense, phạm vi công cộng), đã thu nhỏ.
