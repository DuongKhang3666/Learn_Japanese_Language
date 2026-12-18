# Prompt: viết mô tả chi tiết dự án Nihongo

## Nhiệm vụ

Bạn là kỹ sư phần mềm, đồng thời là người viết tài liệu kỹ thuật. Hãy đọc `docs/ke-hoach.md` và viết **một tài liệu mô tả chi tiết dự án** bằng tiếng Việt. Lưu tài liệu tại `docs/mo-ta-du-an.md`.

**Hãy mô tả dựa trên `ke-hoach.md`, không cần mô tả từ mã nữa.** Thư mục dự án hiện chưa có mã nguồn. Tài liệu đóng vai trò bản mô tả dự án (đặc tả) để dựa vào đó xây dựng app.

Dự án là app học tiếng Nhật cho người Việt:
- Trên Android: APK đóng gói bằng Capacitor.
- Trên iPhone: PWA đăng trên GitHub Pages.
- Không dùng VPS hay backend.

Tài liệu viết cho hai kiểu người đọc:

1. Chủ dự án, cần một bức tranh đầy đủ và thống nhất về app sẽ làm.
2. Lập trình viên mới, hoặc một phiên Claude mới, sẽ dựa vào tài liệu để bắt tay xây dựng.

Đọc xong tài liệu, họ phải trả lời được năm câu hỏi:
- App làm gì, cho ai?
- Gồm những chức năng và nội dung nào?
- Dùng công nghệ gì và tổ chức ra sao?
- Triển khai lên Android và iPhone thế nào?
- Làm theo thứ tự nào?

## Nguồn thông tin

1. **`docs/ke-hoach.md` là nguồn duy nhất.** Không đọc mã, không chạy lệnh build hay test.
2. **Giữ đúng nội dung kế hoạch:** công nghệ, số liệu, nguồn dữ liệu, giấy phép, lộ trình. Không đổi con số, không thêm thư viện mà kế hoạch không nhắc tới.
3. **Được phép triển khai chi tiết hơn kế hoạch.** Ví dụ: luồng người dùng, tiêu chí hoàn thành, mô hình dữ liệu gợi ý. Mọi phần do bạn tự triển khai thêm phải đánh dấu **(đề xuất)**, để người đọc phân biệt được với điều kế hoạch đã chốt.
4. Nếu kế hoạch có chỗ mâu thuẫn hoặc còn bỏ ngỏ, hãy ghi vào mục "Câu hỏi mở". Không tự quyết thay chủ dự án. Ví dụ: `base: '/ten-repo/'` có còn đúng khi cùng bản build phải chạy trong APK hay không.

## Cấu trúc bắt buộc của tài liệu

1. **Tổng quan**, 2–3 đoạn: mục tiêu, đối tượng người dùng, các nền tảng, lý do không cần VPS.
2. **Phạm vi**: những gì nằm trong dự án, và những gì cố ý không làm hoặc để sau.
3. **Kiến trúc và công nghệ**:
   - Sơ đồ khối dạng ASCII.
   - Bảng công nghệ: thành phần, lựa chọn, lý do.
   - Phương án thay thế đã cân nhắc (Flutter).
   - Các lưu ý về GitHub Pages và Safari/iOS.
4. **Nội dung học**:
   - Bảng chữ cái, có số lượng và các quy tắc đặc biệt.
   - Bảng kanji, từ vựng, ngữ pháp theo cấp JLPT.
   - Số câu ví dụ.
   - Lợi thế âm Hán Việt.
   - Ghi chú rằng danh sách JLPT là không chính thức.
5. **Chức năng chi tiết**: lần lượt từng mục trong checklist 13 chức năng, cộng các chức năng "làm thêm sau". Mỗi chức năng ghi:
   - Mô tả.
   - Luồng người dùng (đề xuất).
   - Tiêu chí hoàn thành (đề xuất).
   - Giai đoạn lộ trình mà chức năng thuộc về.
6. **Dữ liệu**:
   - Nguồn dữ liệu và giấy phép, kèm nghĩa vụ ghi nguồn.
   - Những nguồn không được sao chép.
   - Việc dịch nghĩa tiếng Việt.
   - Quy trình xử lý dữ liệu lúc build (script Node → JSON chia theo cấp).
   - Lý do không nhúng `kuromoji`.
   - Mô hình dữ liệu gợi ý cho kana, kanji, từ vựng, ngữ pháp, thẻ ôn tập (đề xuất).
7. **Lưu trữ và đồng bộ**: IndexedDB/Dexie, `navigator.storage.persist()`, sao lưu bằng file, các lựa chọn đồng bộ không cần VPS.
8. **Cấu trúc thư mục**: cây thư mục theo kế hoạch, mỗi thư mục có một dòng mô tả.
9. **Triển khai**:
   - GitHub Actions build bản web lên GitHub Pages.
   - Build APK, phát hành qua GitHub Releases hoặc Play Store (phí 25$ một lần).
   - Cách cài trên iPhone (Thêm vào MH chính).
10. **Lộ trình**: MVP → v1 → v2 → v3. Mỗi giai đoạn ghi:
    - Mục tiêu.
    - Danh sách chức năng.
    - Dữ liệu cần chuẩn bị.
    - Điều kiện để coi là xong (đề xuất).
11. **Rủi ro và cách giảm thiểu**: lấy từ kế hoạch, ví dụ Safari xoá dữ liệu, giới hạn 1 GB, khối lượng dịch tiếng Việt, iOS hỗ trợ nhận dạng giọng nói chưa ổn định.
12. **Câu hỏi mở**: các điểm kế hoạch chưa chốt hoặc có mâu thuẫn.
13. **Phụ lục thuật ngữ**: kana, dakuten, yōon, romaji, furigana, âm Hán Việt, JLPT, Jōyō, SRS, FSRS, PWA, Capacitor.

## Yêu cầu trình bày

- Viết bằng tiếng Việt. Tên thư viện, file và lệnh giữ nguyên và đặt trong `code`.
- Dùng bảng để so sánh hoặc liệt kê. Dùng khối code cho sơ đồ và cây thư mục.
- Tách bạch điều kế hoạch đã chốt với phần **(đề xuất)**.
- Độ dài khoảng 2.000–3.500 từ: đủ chi tiết, nhưng không lặp lại hay nhồi chữ.
- Chỉ tạo `docs/mo-ta-du-an.md`, không sửa file khác.

## Khi hoàn thành

Trả lời ngắn gọn, gồm:
- Đường dẫn file tài liệu.
- Những phần đã triển khai thêm ngoài kế hoạch.
- Danh sách câu hỏi mở.
