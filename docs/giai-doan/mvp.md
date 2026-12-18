# MVP – Học trọn bảng chữ cái trên iPhone

**Ước lượng:** 2 buổi · khoảng 3 giờ của bạn · phiên bản `v0.1.0`

## Kết quả

Một web app trên `https://duongkhang3666.github.io/Learn_Japanese_Language/`. Trên iPhone, bạn thêm vào màn hình chính và dùng offline để học **233 chữ**:
- Hiragana: 104 chữ.
- Katakana: 104 chữ, cộng 25 âm mở rộng.

## Chức năng

**Học và ôn tập (FSRS, thư viện `ts-fsrs`)**
- Trang chủ hiện số thẻ cần ôn và số chữ mới; có lựa chọn Hiragana / Katakana / Cả hai.
- Mỗi ngày 10 chữ mới (chỉnh được). Thẻ đến hạn hỏi trước, chữ mới hỏi sau.
- Chữ mới được giới thiệu trước khi hỏi: chữ lớn, romaji, phát âm, mẹo nhớ.
- Chấm điểm: đúng → `Good`; sai → `Again`, và thẻ được hỏi lại ở cuối phiên.
- "Đã thuộc" nghĩa là thẻ ở trạng thái Review và có độ ổn định ≥ 3 ngày.

**Quiz 3 kiểu:** kana → chọn romaji, romaji → chọn kana, gõ romaji.
- Chấp nhận mọi cách gõ: shi/si, tsu/tu, ji/zi, n/nn, を = wo/o…
- Phương án sai không được trùng cách đọc với đáp án, kể cả các cặp じ/ぢ, ず/づ, ヲ/ウォ, ツ/トゥ.

**Bảng chữ**
- Lưới gojūon có giữ ô trống. Màu ô theo mức thuộc.
- Chạm vào ô: nghe phát âm, xem chi tiết, chuyển sang luyện viết.

**Luyện viết**
- Hoạt ảnh thứ tự nét từ KanjiVG; tô theo mẫu mờ; ẩn mẫu để tự viết.
- Chấm đơn giản: số nét, điểm đầu/cuối, hướng nét. Không tính vào ôn tập.

**Mẹo nhớ:** AI viết 92 mẹo tiếng Việt kèm emoji cho các chữ cơ bản, cộng vài thẻ quy tắc (ví dụ ゛ → âm đục). Có nút "Sửa".

**Phát âm:** Web Speech API, giọng `ja-JP`.

**Sao lưu:** xuất và nhập file JSON; nút xoá toàn bộ tiến độ.

**Cài đặt:** số chữ mới mỗi ngày, kiểu quiz, tự phát âm, tốc độ đọc. Có chế độ tối. Có trang Nguồn dữ liệu (KanjiVG, CC BY-SA 3.0).

## Dữ liệu

| Dữ liệu | Nguồn | Vị trí |
|---|---|---|
| Bảng 233 kana | Khai báo trong code. Katakana sinh từ Hiragana; 25 âm mở rộng khai báo riêng | `src/data/kana.ts` |
| Nét chữ | KanjiVG, script `scripts/build-kana-strokes.mjs` (báo lỗi nếu thiếu chữ) | `public/data/kana-strokes.json` |
| Mẹo nhớ | AI tạo | `src/data/mnemonics.vi.json` |

## Kỹ thuật

- **Thư viện:** React + Vite + TypeScript, Tailwind, Zustand, Dexie, `ts-fsrs`, `wanakana`, `vite-plugin-pwa`, `vitest`.
- **Cấu hình:** `base: './'` + `HashRouter`. Workbox cache cả `public/data/*.json`. Khi khởi động gọi `navigator.storage.persist()`.
- **Cơ sở dữ liệu (Dexie v1):**
  - `cards` (`id`, `due`, `type`, `introducedAt`)
  - `reviews` (`++id`, `cardId`, `at`)
  - `edits` (`id`): lưu các bản sửa của bạn.
  - ID thẻ có tiền tố loại (`kana:h-ka`) để v1 thêm từ vựng, kanji mà không phải đổi khoá.
- **Unit test:**
  - đủ 233 chữ, không trùng;
  - các cách gõ;
  - phương án sai không trùng cách đọc;
  - lịch FSRS;
  - xuất rồi nhập sao lưu cho kết quả giống hệt.
- **Workflow:** `deploy-pages.yml`. Push lên `main` thì chạy test, build và đăng lên Pages.

## Các buổi làm

**Buổi 1**
- [ ] Dựng dự án, router, thanh tab, PWA, workflow Pages.
- [ ] Dữ liệu 233 kana, ôn tập FSRS, quiz 3 kiểu, trang chủ, bảng chữ, phát âm, sao lưu, cài đặt.
- [ ] Test, đẩy lên GitHub.

**Buổi 2**
- [ ] Script nét KanjiVG, hoạt ảnh, canvas, chấm nét.
- [ ] Mẹo nhớ và nút "Sửa".
- [ ] Sửa các lỗi bạn gặp ở buổi 1.
- [ ] Gắn tag `v0.1.0`.

**Việc bạn làm trước buổi 1 (một lần):** vào repo GitHub → **Settings → Pages → Source: GitHub Actions**.

## Bạn kiểm tra trên iPhone

1. Mở link bằng Safari → Chia sẻ → **Thêm vào MH chính**.
2. Học một phiên 10 chữ. Tắt hẳn app rồi mở lại: tiến độ vẫn còn.
3. Bật chế độ máy bay: học và luyện viết vẫn được.
4. Xuất file sao lưu, cất vào iCloud Drive.

## Xong khi

- [ ] Học, quiz, ôn tập chạy trên iPhone ở chế độ offline.
- [ ] Đủ 233 chữ có nét viết, phát âm và mẹo nhớ.
- [ ] Sao lưu rồi khôi phục được.
