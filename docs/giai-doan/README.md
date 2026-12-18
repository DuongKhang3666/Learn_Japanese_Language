# Các giai đoạn của dự án Nihongo (quy mô app cá nhân)

> Bản kế hoạch gọn, viết lại ngày 18/12/2026. App **chỉ một người dùng là chủ dự án**, nên mọi quy trình dành cho sản phẩm phát hành rộng đều đã bỏ.

## 1. Vì sao từ 920 giờ xuống còn khoảng 24 giờ của bạn

Bản trước tính như một sản phẩm làm cho nhiều người, và có hai giả định khiến con số phình to:

1. **Người tự viết toàn bộ mã.** Ở đây Claude viết mã; bạn chỉ chạy thử và quyết định.
2. **Mọi nghĩa tiếng Việt, câu ví dụ, giải thích đều được duyệt tay trước khi đưa vào app.** Riêng việc này đã chiếm hơn 500 giờ.

Bản mới làm theo 4 nguyên tắc:

| Nguyên tắc | Cách làm |
|---|---|
| **AI dịch, bạn sửa khi gặp** | Nghĩa, ví dụ, giải thích, bài đọc do AI tạo theo lô và đưa thẳng vào app. Mỗi mục có nút **"Sửa"**. Bản sửa lưu trên máy và nằm trong file sao lưu. Không có bước duyệt trước |
| **Không làm thứ chỉ cần khi có nhiều người dùng** | Không quy trình phát hành nhiều bước, không tách bản nhỏ, không hướng dẫn dài, không màn hình giới thiệu |
| **Ít câu ví dụ hơn** | Mỗi từ 1 câu có dịch tiếng Việt. Câu thứ hai (nếu có) giữ bản tiếng Anh gốc của Tatoeba |
| **Bỏ phần trang trí** | Không XP, không nhiệm vụ hằng ngày. Chỉ giữ chuỗi ngày học và vài huy hiệu mốc |

Vẫn giữ những thứ bảo vệ **dữ liệu học của bạn**:
- sao lưu bằng file;
- test khi nâng cấp cơ sở dữ liệu;
- APK ký bằng keystore cố định (để cài đè không mất tiến độ);
- trang ghi nguồn dữ liệu (giấy phép CC BY-SA yêu cầu, và chỉ tốn vài phút).

## 2. Tổng quan

Đơn vị ước lượng: **buổi** = một lần làm việc với Claude, khoảng 1–2 giờ. **Giờ của bạn** = thời gian bạn chạy thử, dùng thử và quyết định.

| Giai đoạn | Kết quả | Buổi | Giờ của bạn |
|---|---|---|---|
| [MVP](mvp.md) | Học trọn Hiragana, Katakana (233 chữ) trên iPhone: quiz, ôn tập FSRS, xem và tập viết nét, phát âm, sao lưu | 2 | ~3h |
| [v1](v1.md) | Từ vựng, kanji N5–N4 kèm Hán Việt, ngữ pháp N5, thống kê; có APK Android | 4 | ~8h |
| [v2](v2.md) | N3–N1, ngữ pháp N4–N1, bài đọc, từ điển offline, thi thử tự sinh, nhắc học | 5 | ~10h |
| [v3](v3.md) | Trọng âm (pitch accent), luyện nói kiểu shadowing, huy hiệu mốc | 2 | ~3h |
| **Tổng** | | **~13 buổi** | **~24h** |

Nếu làm 2–3 buổi mỗi tuần, toàn bộ mất khoảng **5–7 tuần**.

Phần tốn thời gian nhất là AI dịch khoảng 8.300 từ và 8.300 câu. Việc dịch chia thành nhiều lô, có thể kéo dài qua vài buổi do giới hạn sử dụng. Bạn không cần ngồi canh.

```
MVP ──► v1 ──► v2 ──► v3
        (APK)  (N3–N1)
```

Mỗi giai đoạn dùng lại phần của giai đoạn trước, nên phải làm đúng thứ tự.

## 3. Các quyết định đã chốt

Bổ sung cho Q1–Q9 trong `mo-ta-du-an.md`.

| Câu hỏi | Quyết định |
|---|---|
| Phát âm kana và sao lưu file có làm ngay ở MVP không | **Có**. Tách MVP thành `v0.1.0` / `v0.1.1`: **không**, chỉ một bản |
| Kết quả luyện viết có tính vào ôn tập không | **Không** |
| Chấm nét | Chấm đơn giản: đếm số nét, kiểm tra điểm đầu, điểm cuối và hướng (ngưỡng 18%, 45°). Thấy khó chịu thì chỉnh số trong code |
| Tên app | **Nihongo** |
| Ai duyệt mẹo nhớ, nghĩa, ví dụ | **Không duyệt trước.** AI tạo; bạn bấm "Sửa" khi thấy sai |
| Phát hành N5 trước rồi N4 sau | **Không**, làm N5–N4 cùng lúc |
| Số mẫu ngữ pháp | Lấy **hợp nhất danh sách Wikibooks và tanos** cho từng cấp; không đặt chỉ tiêu số lượng |
| Đưa thư mục `android/` vào repo | **Có** |
| Khoá thứ tự học (kanji chỉ mở sau khi học từ chứa nó) | **Không**, học tự do |
| Plugin `@capacitor/filesystem` và `@capacitor/share` để sao lưu trên Android | **Có** |
| Kiểm định OpenJLPT | Kiểm tra tự động trong script và xem thử khoảng 20 từ. Chỉ dùng JMdict/KANJIDIC2 thay thế khi thấy lỗi rõ ràng |
| Chia v2 thành ba đợt | **Không**, một bản `v2.0.0` |
| Bài đọc | **AI tạo bài cho mọi cấp N5–N1** (dùng từ vựng đúng cấp) và đặt link Tadoku. **Bỏ Aozora Bunko** (văn cổ, phải xử lý thêm) |
| APK chứa sẵn dữ liệu mọi cấp | **Có**. Dữ liệu chỉ vài chục MB, không cần tải dần |
| Dạng câu hỏi từ đồng nghĩa trong đề thi | **Bỏ** |
| Phím tắt iOS dùng hành động nào | **Hiển thị thông báo** |
| Lưu file ghi âm khi luyện nói | **Không** |
| Ngưỡng so khớp câu khi luyện nói | 80%, chỉnh khi dùng thực tế |
| Luyện nói có ảnh hưởng lịch ôn tập không | **Không** |
| Ngày nghỉ không làm đứt chuỗi ngày học | **Không có** |
| Trọng âm | Theo chuẩn Tokyo của Kanjium; từ có nhiều kiểu thì hiện tất cả |
| XP, nhiệm vụ hằng ngày | **Bỏ.** Chỉ giữ chuỗi ngày học và huy hiệu mốc |

## 4. Việc chạy xuyên suốt

- **Trước mỗi lần cập nhật:** xuất sao lưu.
- **Mỗi lần thêm nguồn dữ liệu mới:** thêm một dòng vào trang Nguồn dữ liệu.
- **Thử trên máy thật:** iPhone mọi giai đoạn; Android từ v1.
- **Phát hành:** push lên `main` là bản web tự cập nhật. Gắn tag `vX.Y.Z` để có APK mới trên GitHub Releases.
