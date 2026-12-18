# Nihongo — app học tiếng Nhật cá nhân

App học tiếng Nhật cho người Việt, dùng một mình, không quảng cáo, chạy offline.

- **iPhone:** mở https://duongkhang3666.github.io/Learn_Japanese_Language/ bằng Safari → Chia sẻ → *Thêm vào MH chính*.
- **Android:** tải file APK ở mục [Releases](https://github.com/DuongKhang3666/Learn_Japanese_Language/releases).

Tiến độ lưu trên máy. Thỉnh thoảng hãy vào Cài đặt → *Xuất file sao lưu*.

## Có gì

### Học
- **Lộ trình** đi theo thứ tự: Bảng chữ (Hiragana → Katakana) → N5 → N1. Mỗi cấp gồm bài từ vựng 10 từ, xen giữa là bài kanji 5 chữ, bài ngữ pháp, và bài đọc (đặt sau bài từ vựng đã có đủ từ). Mỗi bài: xem trước → học từng thẻ → kiểm tra cuối bài (câu sai hỏi lại). Nút **Học tiếp** đưa thẳng tới mục kế.
- Thẻ từ có **nghĩa từng chữ Hán**, kèm âm Hán Việt (教室 = 教 GIÁO dạy + 室 THẤT phòng), câu ví dụ có furigana, phát âm.
- 233 Hiragana/Katakana có mẹo nhớ tiếng Việt; 2.383 kanji có âm Hán Việt và nét viết; 526 mẫu ngữ pháp; trọng âm cho ~93% số từ.

### Ôn tập
- Thẻ lật, đánh giá **Quên / Khó / Được / Dễ** theo FSRS. Nút có hiện khoảng ôn tiếp theo. Mức ghi nhớ chỉnh được.
- Chiều hỏi Chữ → Nghĩa, Nghĩa → Chữ, Nghe → Nghĩa, hoặc **Trộn**. Có tuỳ chọn **gõ cách đọc trước khi lật**, **Gợi ý** (số chữ, Hán Việt), **Hoàn tác**, **Nghe chậm**.
- Lịch ôn lệch ngẫu nhiên và xáo thứ tự. **Từ hay quên** (quên từ 3 lần): ôn riêng hoặc tạm ẩn.
- **Học theo bộ** (kiểu trắc nghiệm) vẫn giữ cho ai muốn tự chọn bộ kana/từ/kanji/ngữ pháp/trọng âm.

### Luyện tập
- **Trắc nghiệm** (bảng chữ, từ đã học, N5–N1), **Luyện câu** (sắp xếp câu, điền từ, nghe hiểu, đọc hiểu, nghe từ), **Viết câu** (dịch Việt → Nhật, đặt câu với từ).
- **Luyện viết** theo nét KanjiVG, có mục lục: Hiragana, Katakana, kanji theo cấp, kanji đã học, sắp theo số nét.
- **Luyện nói**: máy chấm từng chữ (xanh nghe ra, đỏ chưa nghe ra); iPhone dùng shadowing.
- **Thi thử JLPT** tự sinh, tính giờ theo đề thật, đạt từ 60%, lưu điểm cao nhất. **15 bài đọc** có furigana, chạm để tra, nghe cả bài.

### Công cụ
- Từ điển offline 22.682 mục. **Từ của tôi**: thêm từ gặp ngoài đời vào ôn tập (gợi ý cách đọc, nghĩa từ từ điển).
- **Tiến độ**: chuỗi ngày, **XP và cấp độ**, **tỉ lệ nhớ thực tế** kèm lời khuyên, biểu đồ, 30 huy hiệu.
- Cài đặt: số mục mới, mức ghi nhớ, chiều hỏi, **chọn giọng đọc**, **giao diện sáng/tối**, nhắc học (Android), sao lưu (trang chủ nhắc sau 7 ngày).

Nghĩa nào chưa có tiếng Việt sẽ hiện tiếng Anh, gắn nhãn **EN**. Bấm **Sửa** để tự ghi nghĩa của mình (được lưu trong bản sao lưu).

## Phát triển

```bash
npm install
npm run dev          # http://localhost:5173
npm test
npm run build
node scripts/build-data.mjs   # dựng lại public/data từ nguồn (tự tải về scripts/.cache)
```

Bản dịch tiếng Việt nằm trong `content/vi/*.tsv` (`id<TAB>nghĩa`). Sửa xong thì chạy lại `build-data.mjs`.

## Triển khai

### GitHub Pages (iPhone)

Settings → Pages → Source: **GitHub Actions**. Mỗi lần push lên `main`, workflow `deploy-pages.yml` sẽ test, build và deploy.

### APK (Android)

1. Tạo khoá ký **một lần** và cất giữ cẩn thận. Mất khoá thì không cập nhật đè lên app cũ được nữa.

   ```bash
   keytool -genkeypair -v -keystore nihongo.jks -alias nihongo -keyalg RSA -keysize 2048 -validity 10000
   ```

2. Chuyển file khoá sang base64:

   ```bash
   base64 -w0 nihongo.jks
   ```

   Trên PowerShell:

   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("nihongo.jks"))
   ```

3. Vào Settings → Secrets and variables → Actions và thêm 4 secret:
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS` (ở đây là `nihongo`)
   - `ANDROID_KEY_PASSWORD`

4. Tăng `version` trong `package.json`, sau đó tạo tag và đẩy lên:

   ```bash
   git tag v3.0.1
   git push --tags
   ```

   Workflow `build-apk.yml` sẽ build APK và gắn vào Release. Số phiên bản Android được tính bằng `major*10000 + minor*100 + patch`.

## Nguồn dữ liệu và giấy phép

- **OpenJLPT 0.3.0** (CC BY-SA 4.0): từ vựng, kanji, ngữ pháp. Dựa trên danh sách của Jonathan Waller / tanos.co.uk, cùng JMdict và KANJIDIC2 (EDRDG).
- **Tatoeba** (CC BY 2.0 FR): câu ví dụ.
- **KanjiVG** © Ulrich Apel (CC BY-SA 3.0): dữ liệu nét chữ.
- **Unicode Unihan** (Unicode License): âm Hán Việt, có bổ sung tay trong `content/vi/hanviet.tsv`.
- **JMdict** qua jmdict-simplified (CC BY-SA 4.0): từ điển.
- **Kanjium** (CC BY-SA 4.0): trọng âm.
- **Tadoku**: chỉ đặt link, vì giấy phép CC BY-NC-ND không cho chỉnh sửa.
- Nghĩa tiếng Việt, mẹo nhớ và bài đọc do AI soạn. Phần dữ liệu này phát hành theo CC BY-SA 4.0.
