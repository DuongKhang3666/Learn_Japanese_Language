# Kế hoạch ban đầu: app học tiếng Nhật (Android + iPhone qua GitHub Pages)

> Tài liệu định hướng của dự án. Bản mô tả chi tiết dựa trên kế hoạch này: `docs/mo-ta-du-an.md`.

## 1. Kiến trúc: viết một lần, chạy được cả Android lẫn iPhone

Không dùng VPS, nên cách hợp lý nhất là **làm một web app chạy được offline (PWA), không cần máy chủ backend**:

```
           Một codebase (React + Vite + TypeScript)
                 │
     ┌───────────┴────────────┐
     ▼                        ▼
GitHub Pages (PWA)       Capacitor → file APK Android
iPhone: Safari →         (tải từ GitHub Releases
"Thêm vào MH chính"       hoặc đưa lên Play Store, phí 25$ một lần)
```

| Thành phần | Đề xuất | Lý do |
|---|---|---|
| Framework | **React + Vite + TypeScript** | Nhiều tài liệu, bản web chạy tốt trên Safari iOS |
| Đóng gói Android | **Capacitor** | Biến web thành APK thật, có thông báo nhắc học và lưu trữ ổn định |
| PWA / offline | `vite-plugin-pwa` (Workbox) | Mở app không cần mạng |
| Lưu tiến độ học | **IndexedDB** (qua thư viện **Dexie**) | Lưu ngay trên máy, không cần server |
| Giao diện | Tailwind CSS, Zustand để quản lý state | Gọn nhẹ |
| Triển khai | **GitHub Actions** | Mỗi lần push sẽ tự build web lên Pages và build APK đưa vào Releases |

Phương án thay thế là **Flutter** (build ra Android và web). Tuy nhiên Flutter web khá nặng và hiển thị chữ Nhật trên Safari kém mượt hơn, nên chọn React.

**Lưu ý về GitHub Pages:**
- Cần đặt `base: '/ten-repo/'` trong Vite.
- Nên dùng HashRouter để tránh lỗi 404 khi người dùng tải lại trang.
- Giới hạn khoảng 1 GB cho cả site, vì vậy **không nên chứa hàng nghìn file âm thanh**.
- Safari có thể xóa dữ liệu của web nếu không mở lâu ngày. Cách khắc phục:
  - Hướng dẫn người dùng thêm app vào màn hình chính.
  - Gọi `navigator.storage.persist()`.
  - Làm chức năng **xuất/nhập file sao lưu**.
  - Nếu cần đồng bộ giữa nhiều máy: dùng Firebase hoặc Supabase gói miễn phí, hoặc GitHub Gist. Cả ba đều không phải VPS.

## 2. Nội dung cần có để đạt khoảng 90% chuẩn

### Bảng chữ cái

| Nhóm | Số lượng |
|---|---|
| Hiragana cơ bản | 46 |
| Âm đục/bán đục (が, ぱ…) | 25 |
| Âm ghép (きゃ, しゅ…) | 33 |
| Katakana | Như trên, cộng thêm khoảng 20–30 âm mở rộng (ファ, ティ, ヴ…) |
| Quy tắc đặc biệt | っ (âm ngắt), trường âm, dấu ー, は/へ/を khi làm trợ từ |

Mỗi chữ cần có: âm thanh, **thứ tự nét viết**, mẹo nhớ bằng hình, và các dạng quiz (nhìn → đọc, nghe → chọn, gõ romaji).

### Kanji, từ vựng, ngữ pháp theo cấp JLPT (số cộng dồn, ước lượng)

| Cấp | Kanji | Từ vựng | Ngữ pháp |
|---|---|---|---|
| N5 | ~100 | ~800 | ~80–100 mẫu |
| N4 | ~300 | ~1.500 | ~130 |
| N3 | ~650 | ~3.700 | ~180 |
| N2 | ~1.000 | ~6.000 | ~200 |
| N1 | ~2.000 (Jōyō là 2.136) | ~10.000 | ~200+ |

**Câu ví dụ:** mỗi từ nên có 2–3 câu, mỗi mẫu ngữ pháp 3–5 câu. Như vậy để phủ N5–N3 cần khoảng **10.000–15.000 câu**.

Ban JLPT đã không công bố danh sách chính thức từ năm 2010, nên các con số trên đều theo danh sách do cộng đồng tổng hợp.

**Lợi thế riêng cho người Việt:** hiển thị **âm Hán Việt** cho từng kanji (ví dụ 学 = HỌC).

### Chức năng cốt lõi (checklist khoảng 90%)

1. **Ôn tập ngắt quãng (SRS):** dùng thuật toán **FSRS** (thư viện `ts-fsrs`), tốt hơn SM-2 kiểu Anki cũ.
2. **Luyện viết:** hoạt ảnh thứ tự nét và viết tay trên canvas có chấm điểm (so số nét, hướng nét, điểm đầu và cuối).
3. **Kanji:** âm On, âm Kun, Hán Việt, bộ thủ, số nét, các từ chứa kanji đó.
4. **Từ vựng:** furigana, nghĩa tiếng Việt, loại từ, ví dụ, âm thanh.
5. **Ngữ pháp:** bài giải thích, cấu trúc, ví dụ, bài tập điền từ và sắp xếp câu.
6. **Nghe:** dùng Web Speech API đọc tiếng Nhật (`ja-JP`, có sẵn trên Android và iOS, miễn phí, không tốn dung lượng).
7. **Đọc:** bài đọc ngắn, có nút bật/tắt furigana, chạm vào từ để tra nghĩa.
8. **Từ điển** tra cứu offline.
9. **Gõ tiếng Nhật:** thư viện `wanakana` tự chuyển romaji sang kana.
10. **Thống kê:** chuỗi ngày học (streak), số thẻ cần ôn, biểu đồ tiến độ.
11. **Thi thử JLPT** theo từng cấp.
12. **Nhắc học hằng ngày:** trên Android dùng Local Notifications của Capacitor; trên iOS cần thêm PWA vào màn hình chính (iOS 16.4 trở lên).
13. Chế độ tối, chạy offline hoàn toàn.

Có thể làm thêm sau: luyện phát âm bằng nhận dạng giọng nói (iOS hỗ trợ chưa ổn định) và trọng âm cao độ (pitch accent).

## 3. Nguồn dữ liệu miễn phí, hợp pháp

| Dữ liệu | Nguồn | Giấy phép |
|---|---|---|
| Từ điển | **JMdict** (EDRDG) | CC BY-SA 4.0 |
| Kanji | **KANJIDIC2** | CC BY-SA 4.0 |
| Thứ tự nét (SVG) | **KanjiVG** | CC BY-SA 3.0 |
| Câu ví dụ | **Tatoeba** | CC BY 2.0 FR |
| Âm Hán Việt | **Unihan** (trường `kVietnamese`) | Unicode License |
| Danh sách JLPT | tanos.co.uk (Jonathan Waller) | CC BY |

⚠️ **Không sao chép** dữ liệu từ Mazii, Minna no Nihongo, Duolingo hay các app khác vì có bản quyền. JMdict có rất ít nghĩa tiếng Việt, nên phải **tự dịch** (có thể nhờ AI dịch rồi tự kiểm tra lại). Đây là phần tốn công nhất.

**Mẹo xử lý dữ liệu:** viết script Node chạy lúc build để:
- lọc JMdict và KanjiVG chỉ lấy phần cần dùng,
- tạo sẵn furigana,
- xuất ra các file JSON nhỏ chia theo cấp độ (n5.json, n4.json…).

Không nên nhúng bộ tách từ `kuromoji` vào app vì nặng khoảng 17 MB.

## 4. Cấu trúc thư mục gợi ý

```
/content      ← dữ liệu gốc (JSON/YAML): kana, kanji, từ vựng, ngữ pháp, bài đọc
/scripts      ← script xử lý JMdict, KanjiVG, Tatoeba → JSON gọn
/src
  /features   ← kana, kanji, vocab, grammar, review(SRS), quiz, writing, stats
  /db         ← Dexie (tiến độ, thẻ SRS)
/android      ← do Capacitor sinh ra
/.github/workflows ← deploy-pages.yml, build-apk.yml
```

## 5. Lộ trình

| Giai đoạn | Nội dung |
|---|---|
| **MVP** (2–4 tuần) | Hiragana/Katakana đầy đủ, luyện viết, quiz, SRS, PWA trên GitHub Pages |
| **v1** | Từ vựng và kanji N5–N4, ngữ pháp N5, âm thanh TTS, thống kê, APK Android |
| **v2** | N3 trở lên, bài đọc, thi thử JLPT, sao lưu và đồng bộ, thông báo nhắc học |
| **v3** | Luyện phát âm, pitch accent, chơi game hóa (huy hiệu, nhiệm vụ hằng ngày) |
