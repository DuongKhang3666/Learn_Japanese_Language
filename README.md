# Nihongo — app học tiếng Nhật cá nhân

App học tiếng Nhật cho người Việt, dùng một mình, không quảng cáo, chạy offline.

- **iPhone:** mở https://duongkhang3666.github.io/Learn_Japanese_Language/ bằng Safari → Chia sẻ → *Thêm vào MH chính*.
- **Android:** tải file APK ở mục [Releases](https://github.com/DuongKhang3666/Learn_Japanese_Language/releases).

Tiến độ lưu trên máy. Thỉnh thoảng hãy vào Cài đặt → *Xuất file sao lưu*.

## Có gì

| Phần | Nội dung |
|---|---|
| Bảng chữ | 233 Hiragana/Katakana, mẹo nhớ tiếng Việt, luyện viết từng nét |
| Ôn tập | FSRS (ts-fsrs), trắc nghiệm hoặc gõ romaji, phát âm |
| Từ vựng | 7.811 từ N5–N1 kèm ví dụ (nghĩa tiếng Việt đầy đủ cho N5, N4) |
| Kanji | 2.383 chữ, âm Hán Việt, luyện viết theo KanjiVG |
| Ngữ pháp | 526 mẫu N5–N1, bài sắp xếp câu |
| Trọng âm | Đồ thị cao độ cho ~93% số từ |
| Luyện | 15 bài đọc có furigana (chạm để tra), thi thử tự sinh theo thời gian JLPT, luyện nói |
| Tra cứu | Từ điển offline 22.682 mục (JMdict common) |
| Tiến độ | Chuỗi ngày, độ chính xác, biểu đồ, huy hiệu mốc |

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
