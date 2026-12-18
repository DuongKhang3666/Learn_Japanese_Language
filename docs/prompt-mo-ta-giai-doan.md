# Prompt: viết mô tả chi tiết từng giai đoạn của dự án Nihongo

## Nhiệm vụ

Bạn là kỹ sư phần mềm kiêm người lập kế hoạch dự án. Hãy viết **tài liệu mô tả chi tiết cho từng giai đoạn** của dự án Nihongo (app học tiếng Nhật cho người Việt), bằng tiếng Việt. Dự án có bốn giai đoạn: **MVP, v1, v2, v3**.

Mỗi giai đoạn là một file riêng, kèm một file tổng hợp:

```
docs/giai-doan/README.md   tổng quan bốn giai đoạn, thứ tự, phụ thuộc giữa các giai đoạn
docs/giai-doan/mvp.md
docs/giai-doan/v1.md
docs/giai-doan/v2.md
docs/giai-doan/v3.md
```

Người đọc là chủ dự án và người (hoặc một phiên Claude) sẽ bắt tay làm. Mỗi file giai đoạn phải đủ chi tiết để người đó **làm được ngay**, không phải hỏi lại: làm gì, theo thứ tự nào, dùng dữ liệu nào, và thế nào thì coi là xong.

## Quy mô (bổ sung 18/12/2026)

Đây là **app cá nhân**, chỉ chủ dự án dùng. Claude viết mã; nội dung tiếng Việt do AI tạo và đưa thẳng vào app, không duyệt trước (có nút "Sửa" trong app). Vì vậy:
- Ước lượng tính theo **buổi làm việc với Claude** và **giờ của chủ dự án**, không tính giờ lập trình thủ công.
- Không đưa vào: quy trình duyệt nội dung, quy trình phát hành nhiều bước, XP hay nhiệm vụ hằng ngày.
- Thay danh sách công việc chi tiết bằng **các buổi làm**, mỗi buổi là một checklist ngắn.
- Mỗi file giai đoạn dài khoảng 500–1.000 từ.
- Các quyết định ở mục 3 của `docs/giai-doan/README.md` là ràng buộc, giống như Q1–Q9.
- Khi có chỗ mâu thuẫn, mục này được ưu tiên hơn phần "Cấu trúc bắt buộc" và "Yêu cầu trình bày" bên dưới.

## Nguồn thông tin

1. **`docs/mo-ta-du-an.md` là nguồn chính.** Đặc biệt, mục 12 "Quyết định đã chốt" (Q1–Q9) là ràng buộc bắt buộc. Không đề xuất điều gì trái với các quyết định đó.
   - Ví dụ: không thêm Web Push, không thêm dịch vụ đồng bộ, không phát hành lên Google Play, không đưa truyện Tadoku vào app.
2. `docs/ke-hoach.md` dùng để đối chiếu lộ trình gốc. Nếu hai tài liệu khác nhau, theo `mo-ta-du-an.md`.
3. Hiện **chưa có mã nguồn**. Không mô tả mã như thể đã tồn tại. Mọi file và thư mục nêu ra đều là **dự kiến**.
4. Giữ nguyên các con số, thư viện, nguồn dữ liệu và giấy phép đã có trong tài liệu. Muốn thêm thư viện hoặc nguồn dữ liệu mới thì:
   - ghi rõ lý do,
   - nêu giấy phép,
   - đánh dấu **(đề xuất)**.
5. Mọi phần chi tiết hoá thêm phải đánh dấu **(đề xuất)**. Ví dụ: ước lượng thời gian, thiết kế màn hình, schema dữ liệu, cách chia nhỏ công việc.
6. Nếu thiếu thông tin để quyết định, ghi vào mục "Câu hỏi mở" của giai đoạn đó. Không tự quyết thay chủ dự án.
7. **Mặc định giai đoạn nào thuộc giai đoạn đó.** Một chức năng chỉ xuất hiện ở đúng giai đoạn mà bảng "Chức năng chi tiết" (mục 5) và bảng "Lộ trình" (mục 10) của `mo-ta-du-an.md` xếp vào. Nếu thấy nên đổi giai đoạn, ghi thành đề xuất kèm lý do.

## Cấu trúc bắt buộc của mỗi file giai đoạn

1. **Tóm tắt**, 3–5 câu: giai đoạn này mang lại gì cho người học, xong thì app dùng được đến mức nào.
2. **Điều kiện bắt đầu**: cần xong gì từ giai đoạn trước, cần chuẩn bị gì (tài khoản, keystore, dữ liệu…).
3. **Phạm vi**: bảng "Làm trong giai đoạn này" và bảng "Chưa làm, để giai đoạn sau".
4. **Chức năng chi tiết**. Với mỗi chức năng:
   - Câu chuyện người dùng: "Là người học, tôi muốn… để…".
   - Luồng sử dụng từng bước.
   - Các màn hình liên quan, mỗi màn hình kèm danh sách thành phần chính.
   - Quy tắc nghiệp vụ: cách chấm điểm, cách chọn thẻ, giới hạn, các trường hợp đặc biệt.
   - Tiêu chí chấp nhận, viết dạng checklist kiểm tra được.
5. **Dữ liệu và nội dung**:
   - Dữ liệu cần có: nguồn, giấy phép, số lượng (lấy số từ tài liệu).
   - Phần phải tự viết hoặc dịch: khối lượng, quy trình AI soạn → người duyệt.
   - Script xử lý trong `/scripts` cần viết.
   - File JSON đầu ra và vị trí của nó (theo Q9).
6. **Thiết kế kỹ thuật**:
   - Thư viện mới cần thêm.
   - Thay đổi schema IndexedDB và cách nâng phiên bản Dexie mà không mất tiến độ cũ.
   - Các module hoặc file dự kiến trong `src/`.
   - Khác biệt giữa web/iPhone và APK Android.
7. **Danh sách công việc**: bảng đánh số, sắp theo thứ tự làm, gồm các cột:
   - công việc,
   - phụ thuộc vào việc số mấy,
   - ước lượng (giờ hoặc ngày, đề xuất),
   - cách kiểm tra là xong.
   Mỗi việc đủ nhỏ để làm trong tối đa 1 ngày.
8. **Kiểm thử**:
   - Unit test cho phần logic.
   - Kiểm tra thủ công trên **iPhone thật (Safari, đã thêm vào màn hình chính)** và **Android thật (APK)**.
   - Kiểm tra offline.
   - Kiểm tra sao lưu và khôi phục.
   - Kiểm tra cài APK mới đè lên bản cũ mà không mất dữ liệu.
9. **Phát hành**:
   - Tag phiên bản (ví dụ `v0.1.0`).
   - Workflow GitHub Actions nào chạy.
   - Ghi chú phát hành cần viết.
   - Việc cần làm trên máy người dùng sau khi cập nhật.
10. **Rủi ro** của riêng giai đoạn, kèm cách giảm thiểu.
11. **Định nghĩa hoàn thành (Definition of Done)**: checklist cuối cùng. Tick hết thì mới sang giai đoạn sau.
12. **Câu hỏi mở**.

## Yêu cầu riêng cho từng giai đoạn

- **MVP:**
  - Đầy đủ Hiragana, Katakana và 25 âm Katakana mở rộng.
  - Luyện viết dùng nét KanjiVG.
  - Quiz, SRS (`ts-fsrs`), PWA trên GitHub Pages với `base: './'` + `HashRouter`.
  - Sao lưu bằng file.
  - Mẹo nhớ tiếng Việt kèm emoji.
  - Có sẵn các workflow GitHub Actions.
  - Chỉ rõ mức tối thiểu cần làm để dùng được trên iPhone trong 2–4 tuần.
- **v1:**
  - Từ vựng và kanji N5–N4 lấy từ OpenJLPT, có âm Hán Việt; ngữ pháp N5.
  - Plugin TTS cho Android; thống kê.
  - APK ký bằng keystore cố định, phát hành qua GitHub Releases.
  - Nêu cách kiểm định chất lượng OpenJLPT (bản alpha) và phương án dự phòng (JMdict/KANJIDIC2).
- **v2:**
  - N3–N1, bài đọc (tự viết cho N5–N3, Aozora cho N2–N1, link Tadoku), từ điển offline.
  - Thi thử tự sinh theo dạng câu hỏi JLPT.
  - Nhắc học: Local Notifications trên Android, hướng dẫn tạo tự động hoá trong Phím tắt trên iOS.
  - Ước lượng khối lượng dịch và tự viết, đề xuất cách chia nhỏ theo cấp.
- **v3:**
  - Luyện phát âm, pitch accent, game hoá.
  - Ghi rõ giới hạn của nhận dạng giọng nói trên iOS.
  - Tìm và nêu nguồn dữ liệu pitch accent miễn phí kèm giấy phép. Nếu chưa chắc về giấy phép thì đưa vào "Câu hỏi mở".

## Nội dung file `docs/giai-doan/README.md`

- Bảng tổng quan, mỗi giai đoạn một dòng: mục tiêu, chức năng chính, dữ liệu chính, ước lượng thời gian (đề xuất), phiên bản phát hành.
- Sơ đồ phụ thuộc giữa các giai đoạn (ASCII).
- Danh sách các việc **chạy xuyên suốt** nhiều giai đoạn: dịch và duyệt tiếng Việt, ghi nguồn và giấy phép, sao lưu trước khi cập nhật.
- Link tới bốn file giai đoạn.

## Yêu cầu trình bày

- Viết bằng tiếng Việt. Tên thư viện, file, lệnh và trường dữ liệu giữ nguyên và đặt trong `code`.
- Dùng bảng cho danh sách và so sánh, checklist `- [ ]` cho tiêu chí và Definition of Done, khối code cho sơ đồ, schema và cây thư mục.
- Tách bạch điều đã chốt với phần **(đề xuất)**.
- Mỗi file giai đoạn dài khoảng 1.500–3.000 từ. MVP và v1 chi tiết nhất, vì sẽ làm trước. v3 có thể ngắn hơn.
- Chỉ tạo các file trong `docs/giai-doan/`, không sửa file khác.

## Khi hoàn thành

Trả lời ngắn gọn, gồm:
- Danh sách file đã tạo.
- Tổng ước lượng thời gian của từng giai đoạn.
- Các đề xuất lệch khỏi `mo-ta-du-an.md`, nếu có.
- Danh sách câu hỏi mở của tất cả giai đoạn.
