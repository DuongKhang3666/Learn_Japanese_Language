# Mô tả dự án Nihongo – App học tiếng Nhật cho người Việt

> Tài liệu dựa trên [`ke-hoach.md`](ke-hoach.md) và các quyết định đã chốt với chủ dự án ngày 18/12/2026 (mục 12).
> Ký hiệu **(đề xuất)** đánh dấu phần chi tiết hoá thêm ngoài kế hoạch, cần duyệt trước khi làm.
> Hiện thư mục dự án chưa có mã nguồn. Repo: <https://github.com/DuongKhang3666/Learn_Japanese_Language> (đang trống).

## 1. Tổng quan

Nihongo là app học tiếng Nhật **dùng cho cá nhân**, dành cho người Việt, học từ bảng chữ Hiragana/Katakana lên tới trình độ JLPT N1. Mục tiêu là đạt khoảng 90% những gì một app học tiếng Nhật chuẩn có:
- bảng chữ cái có thứ tự nét,
- kanji, từ vựng và ngữ pháp theo cấp JLPT,
- ôn tập ngắt quãng,
- nghe, đọc, từ điển offline và thi thử.

Điểm khác biệt dành cho người Việt là **âm Hán Việt** của từng kanji (ví dụ 学 = HỌC).

App được viết bằng **một codebase duy nhất** và chạy ở hai nơi:
- **Android:** file APK đóng gói bằng Capacitor, **chỉ phát hành qua GitHub Releases**.
- **iPhone:** PWA tại `https://duongkhang3666.github.io/Learn_Japanese_Language/`. Mở bằng Safari, chọn "Thêm vào MH chính" để dùng như app.

Dự án **không cần VPS hay backend**:
- Nội dung học là file JSON tĩnh.
- Tiến độ học lưu ngay trên máy (IndexedDB).
- GitHub Pages lo phần lưu trữ, GitHub Actions lo phần build; cả hai đều miễn phí.
- Vì app chỉ một người dùng nên **không cần dịch vụ đồng bộ**. Muốn chuyển tiến độ sang máy khác thì dùng file sao lưu.

## 2. Phạm vi

| Trong phạm vi | Ngoài phạm vi |
|---|---|
| Hiragana, Katakana (104 chữ mỗi bảng), cộng 25 âm Katakana mở rộng | VPS, backend, tài khoản người dùng |
| Kanji, từ vựng, ngữ pháp từ N5 đến N1 | Đồng bộ qua Firebase / Supabase / Gist (app cá nhân) |
| Ôn tập ngắt quãng FSRS, luyện viết có chấm nét | Google Play Store |
| Nghe bằng TTS, đọc hiểu, từ điển offline, thi thử tự sinh | Web Push và máy chủ gửi thông báo |
| Thống kê, nhắc học, chế độ tối, chạy offline | Sao chép nội dung có bản quyền: Mazii, Minna no Nihongo, Duolingo, Tofugu, đề JLPT chính thức |
| Sao lưu và khôi phục bằng file | Hàng nghìn file âm thanh thu sẵn; nhúng `kuromoji` |
| Luyện phát âm, pitch accent, huy hiệu mốc (v3) | |

## 3. Kiến trúc và công nghệ

```
                ┌───────────────────────────────────────────┐
                │  Một codebase: React + Vite + TypeScript  │
                │  base './' + HashRouter → 1 bản build     │
                │  Nội dung: JSON tĩnh   Tiến độ: IndexedDB │
                └──────────────────┬────────────────────────┘
                                   │ GitHub Actions
                 ┌─────────────────┴──────────────────┐
                 ▼                                    ▼
      GitHub Pages (PWA, offline)            Capacitor → APK (ký bằng keystore riêng)
      iPhone: Thêm vào MH chính              GitHub Releases
      Phát âm: Web Speech API                Phát âm: plugin TTS gốc của Android
      Nhắc học: Phím tắt iOS                 Nhắc học: Local Notifications
```

| Thành phần | Lựa chọn | Lý do |
|---|---|---|
| Framework | React + Vite + TypeScript | Nhiều tài liệu, bản web chạy tốt trên Safari iOS |
| Đóng gói Android | Capacitor | Biến web thành APK thật |
| PWA / offline | `vite-plugin-pwa` (Workbox) | Mở app không cần mạng |
| Lưu tiến độ | IndexedDB qua Dexie | Lưu trên máy, không cần server |
| Giao diện, state | Tailwind CSS, Zustand | Gọn nhẹ |
| Ôn tập | `ts-fsrs` | FSRS chính xác hơn SM-2 |
| Gõ tiếng Nhật | `wanakana` | Chuyển romaji ↔ kana |
| Phát âm (web, iPhone) | Web Speech API `ja-JP` | Có sẵn, miễn phí |
| Phát âm (Android) | `@capacitor-community/text-to-speech` | Giấy phép MIT, phổ biến; dùng bộ đọc của hệ thống (Google TTS có giọng Nhật miễn phí). WebView của Android không có sẵn Web Speech API |
| Nhắc học (Android) | `@capacitor/local-notifications` | Plugin chính thức, miễn phí, không cần server |
| Nhắc học (iPhone) | Ứng dụng Phím tắt của iOS (Tự động hoá cá nhân) | Miễn phí, không cần server, không cần mã |
| Triển khai | GitHub Actions | Push là tự build web lên Pages; tạo tag là build APK lên Releases |

**Phương án đã cân nhắc nhưng không chọn: Flutter.** Bản web của Flutter nặng và hiển thị chữ Nhật trên Safari kém mượt hơn.

**Lưu ý về GitHub Pages và Safari/iOS:**
- Dùng `base: './'` (đường dẫn tương đối) cùng `HashRouter`, xem quyết định Q1.
- Cả site bị giới hạn khoảng 1 GB, nên âm thanh lấy từ TTS thay vì file thu sẵn.
- Safari có thể xoá dữ liệu web khi lâu không mở. Cách giảm thiểu:
  - Thêm app vào màn hình chính.
  - Gọi `navigator.storage.persist()`.
  - Sao lưu định kỳ bằng file.

## 4. Nội dung học

### 4.1. Bảng chữ cái

| Nhóm | Số lượng |
|---|---|
| Hiragana cơ bản | 46 |
| Âm đục, bán đục (が, ぱ…) | 25 |
| Âm ghép yōon (きゃ, しゅ…) | 33 |
| Katakana | Như Hiragana (104), cộng **25 âm mở rộng** (bảng dưới) |
| Quy tắc đặc biệt | っ/ッ (âm ngắt), trường âm, dấu ー, は/へ/を khi làm trợ từ |

**Katakana mở rộng (quyết định Q6).** Danh sách lấy theo bảng 外来語の表記 (cách ghi từ ngoại lai) do Nội các Nhật ban hành năm 1991:

| Nhóm | Âm | Số lượng |
|---|---|---|
| Bảng 1: thông dụng | シェ チェ ジェ ティ ディ デュ ファ フィ フェ フォ ツァ ツェ ツォ | 13 |
| Bảng 2: chọn các âm hay gặp | ウィ ウェ ウォ トゥ ドゥ テュ フュ ヴァ ヴィ ヴ ヴェ ヴォ | 12 |

Các âm hiếm của bảng 2 (イェ, クァ, クィ, クェ, クォ, グァ, ツィ, ヴュ) không đưa vào.

Mỗi chữ có:
- âm thanh,
- thứ tự nét (KanjiVG),
- mẹo nhớ (quyết định Q5),
- các dạng quiz: nhìn → đọc, nghe → chọn, gõ romaji.

### 4.2. Kanji, từ vựng, ngữ pháp theo JLPT

Số ước lượng trong kế hoạch (cộng dồn):

| Cấp | Kanji | Từ vựng | Ngữ pháp |
|---|---|---|---|
| N5 | ~100 | ~800 | ~80–100 mẫu |
| N4 | ~300 | ~1.500 | ~130 |
| N3 | ~650 | ~3.700 | ~180 |
| N2 | ~1.000 | ~6.000 | ~200 |
| N1 | ~2.000 (Jōyō là 2.136) | ~10.000 | ~200+ |

Bộ dữ liệu OpenJLPT (mục 6.1) cho số liệu cụ thể như sau. Mỗi từ và kanji chỉ được xếp vào đúng một cấp, nên đây là số riêng từng cấp, không cộng dồn:
- **Từ vựng:** N5 662, N4 632, N3 1.784, N2 1.793, N1 3.463 (tổng 8.334).
- **Kanji:** N5 79, N4 166, N3 367, N2 367, N1 1.232 (tổng 2.211).

Mục tiêu nội dung sẽ lấy theo số thật của bộ dữ liệu được chọn **(đề xuất)**.

- **Câu ví dụ:** mỗi từ 1 câu có dịch tiếng Việt (câu thứ hai, nếu có, giữ bản tiếng Anh gốc); mỗi mẫu ngữ pháp 3 câu. Tổng khoảng 8.300 câu cần dịch cho N5–N1.
- **Danh sách JLPT không chính thức:** ban tổ chức JLPT không công bố danh sách từ năm 2010. Các danh sách ở đây do cộng đồng tổng hợp (Jonathan Waller, tanos.co.uk).
- **Âm Hán Việt** cho mọi kanji, lấy từ Unihan (`kVietnamese`).

## 5. Chức năng chi tiết

Phần "luồng" và "tiêu chí" bên dưới là **(đề xuất)**.

| # | Chức năng | Giai đoạn |
|---|---|---|
| 1 | Ôn tập ngắt quãng (SRS) | MVP |
| 2 | Luyện viết | MVP (kana), v1 (kanji) |
| 3 | Kanji | v1 (N5–N4), v2 (N3 trở lên) |
| 4 | Từ vựng | v1 (N5–N4), v2 (N3 trở lên) |
| 5 | Ngữ pháp | v1 (N5), v2 (các cấp còn lại) (đề xuất) |
| 6 | Nghe (TTS) | v1 |
| 7 | Đọc | v2 |
| 8 | Từ điển offline | v2 (đề xuất) |
| 9 | Gõ tiếng Nhật | MVP (gõ romaji trong quiz) (đề xuất) |
| 10 | Thống kê | v1 |
| 11 | Thi thử JLPT | v2 |
| 12 | Nhắc học hằng ngày | v2 |
| 13 | Chế độ tối, offline | MVP (đề xuất) |

**1. Ôn tập ngắt quãng.** Mỗi chữ, kanji hay từ là một thẻ, lịch ôn do `ts-fsrs` tính.
- Luồng: trang chủ hiện số thẻ cần ôn và số thẻ mới → bấm "Bắt đầu" → thẻ mới được giới thiệu rồi mới hỏi, thẻ đến hạn thì hỏi ngay → trả lời sai thì thẻ được hỏi lại ở cuối phiên.
- Tiêu chí: chỉnh được số thẻ mới mỗi ngày; tiến độ còn nguyên sau khi đóng và mở lại app; mọi câu trả lời đều được ghi vào lịch sử ôn.

**2. Luyện viết.** Hoạt ảnh thứ tự nét; viết tay trên canvas, chấm theo số nét, hướng nét, điểm đầu và điểm cuối (dữ liệu KanjiVG).
- Luồng: xem hoạt ảnh → tô theo chữ mẫu → ẩn mẫu và tự viết → app chỉ ra nét sai.
- Tiêu chí: viết được bằng ngón tay và bút cảm ứng; có hoàn tác và xoá; chấm được mọi kana và kanji có trong app.

**3. Kanji.** Âm On, âm Kun, âm Hán Việt, bộ thủ, số nét, các từ chứa kanji đó.
- Tiêu chí: đủ kanji N5 của bộ dữ liệu đã chọn, 100% có âm Hán Việt.

**4. Từ vựng.** Furigana, nghĩa tiếng Việt, loại từ, câu ví dụ, âm thanh.
- Quiz: nghĩa → từ, từ → nghĩa, nghe → chọn từ.
- Tiêu chí: đủ từ N5, mỗi từ có 1 câu ví dụ dịch tiếng Việt.

**5. Ngữ pháp.** Giải thích bằng tiếng Việt, cấu trúc, ví dụ, bài tập điền từ và sắp xếp câu. Nguồn: quyết định Q4.
- Tiêu chí: đủ các mẫu N5, mỗi mẫu có 3 ví dụ và 2 bài tập.

**6. Nghe.** Phát âm chữ, từ, câu, có chỉnh tốc độ.
- Web và iPhone dùng Web Speech API; Android dùng plugin TTS (quyết định Q2).
- Tiêu chí: máy không có giọng tiếng Nhật thì app hiện hướng dẫn cài giọng, không im lặng.

**7. Đọc.** Bài đọc ngắn, bật/tắt furigana, chạm vào từ để tra nghĩa. Nguồn: quyết định Q4.
- Tiêu chí: mỗi cấp N5–N1 có khoảng 10 bài do AI viết trong app.

**8. Từ điển offline.** Dữ liệu JMdict.
- Tiêu chí: tra được bằng kana, kanji, romaji và tiếng Việt; có kết quả dưới 300 ms trên điện thoại tầm trung.

**9. Gõ tiếng Nhật.** `wanakana` chuyển romaji sang kana; chấp nhận nhiều cách gõ (shi/si, tsu/tu…).

**10. Thống kê.** Chuỗi ngày học liên tiếp, số thẻ cần ôn, số đã thuộc theo cấp, tỉ lệ đúng, biểu đồ lượt ôn theo ngày.

**11. Thi thử JLPT.** Đề **tự sinh** từ dữ liệu trong app, mô phỏng các dạng câu hỏi của JLPT:
- chữ và từ vựng,
- ngữ pháp,
- đọc hiểu,
- nghe (đọc bằng TTS).

Có tính giờ và chấm điểm. Không chép đề JLPT chính thức (quyết định Q4).

**12. Nhắc học hằng ngày.**
- Android: `@capacitor/local-notifications` lên lịch thông báo ngay trên máy.
- iPhone: tạo tự động hoá trong ứng dụng Phím tắt, theo giờ mỗi ngày, để mở app (quyết định Q3).

**13. Chế độ tối, offline.** Giao diện tự đổi sáng/tối theo máy. Mọi chức năng học dùng được khi không có mạng.

**Làm sau (v3):** luyện phát âm bằng nhận dạng giọng nói (iOS hỗ trợ chưa ổn định), pitch accent, huy hiệu mốc (không XP, không nhiệm vụ hằng ngày).

## 6. Dữ liệu

### 6.1. Nguồn và giấy phép

| Dữ liệu | Nguồn | Giấy phép | Cách dùng |
|---|---|---|---|
| Từ vựng, kanji theo cấp kèm ví dụ | **OpenJLPT** (github.com/evanclan/OpenJLPT) | CC BY-SA 4.0 | Nguồn chính cho từ vựng và kanji N5–N1 (đề xuất) |
| Từ điển | JMdict (EDRDG) | CC BY-SA 4.0 | Từ điển offline, bổ sung nghĩa |
| Kanji | KANJIDIC2 (EDRDG) | CC BY-SA 4.0 | Âm On/Kun, số nét, bộ thủ |
| Thứ tự nét (SVG) | KanjiVG | CC BY-SA 3.0 | Hoạt ảnh và chấm nét |
| Câu ví dụ | Tatoeba | CC BY 2.0 FR | Ví dụ cho từ và ngữ pháp |
| Âm Hán Việt | Unihan (`kVietnamese`) | Unicode License | Âm Hán Việt |
| Danh sách JLPT | tanos.co.uk (Jonathan Waller) | CC BY | Xếp cấp, danh sách ngữ pháp N1 |
| Danh sách ngữ pháp N5–N2 | Wikibooks "JLPT Guide" | CC BY-SA 4.0 | Khung các điểm ngữ pháp |
| Tham khảo cách giải thích ngữ pháp | Tae Kim's Grammar Guide | CC BY-NC-SA | Chỉ tham khảo; phần nào dịch hay trích thì theo CC BY-NC-SA (hợp với app cá nhân, phi thương mại) |
| Truyện đọc theo cấp (0–5) | Tadoku Supporters (tadoku.org) | CC BY-NC-ND 4.0 | **Chỉ đặt link**, không đưa vào app (xem Q4) |
| Trọng âm cao độ | Kanjium (`accents.txt`) | CC BY-SA 4.0 | Hiển thị và quiz trọng âm (v3) |
| Biểu tượng minh hoạ mẹo nhớ | Emoji của hệ thống; OpenMoji nếu cần bộ hình đồng nhất | OpenMoji: CC BY-SA 4.0 | Xem Q5 |

App có một màn hình "Nguồn dữ liệu" liệt kê nguồn và giấy phép **(đề xuất)**.

**Không dùng:**
- Mazii, Minna no Nihongo, Duolingo.
- Hình mẹo nhớ của Tofugu.
- Đề JLPT chính thức: bản quyền thuộc Japan Foundation và JEES, muốn dùng phải xin phép.

### 6.2. Nghĩa tiếng Việt và nội dung tự viết

Các nguồn trên hầu như không có tiếng Việt. Vì vậy những phần sau do **AI tạo theo lô**:
- nghĩa tiếng Việt,
- một câu ví dụ có dịch cho mỗi từ (câu thứ hai, nếu có, giữ bản tiếng Anh gốc),
- giải thích ngữ pháp,
- bài đọc N5–N1,
- mẹo nhớ kana.

Vì đây là app cá nhân, nội dung được **đưa thẳng vào app, không duyệt trước**. Mỗi mục có nút "Sửa"; bản sửa lưu trên máy và nằm trong file sao lưu.

### 6.3. Xử lý dữ liệu lúc build

Script Node trong `/scripts` làm ba việc:
1. Lọc OpenJLPT, JMdict, KANJIDIC2, KanjiVG, Tatoeba, chỉ giữ phần cần.
2. Tạo sẵn furigana.
3. Xuất JSON theo cấp.

Furigana tạo sẵn lúc build vì không nhúng `kuromoji` (khoảng 17 MB) vào app.

### 6.4. Mô hình dữ liệu gợi ý (đề xuất)

```ts
interface Kana     { id; char; romaji; altRomaji[]; script; group: 'basic'|'dakuten'|'yoon'|'extended'; mnemonicVi; emoji; strokes }
interface Kanji    { id; char; level; onyomi[]; kunyomi[]; hanViet; radical; strokeCount; strokes; wordIds[] }
interface Word     { id; level; kanji; kana; furigana; meaningsVi[]; partOfSpeech; exampleIds[] }
interface Grammar  { id; level; pattern; structure; explanationVi; exampleIds[]; exercises[] }
interface Reading  { id; level; title; body; furigana; wordIds[]; source; license }
interface Sentence { id; ja; furigana; vi; source: 'tatoeba'|'ai'; license }
interface CardState  { cardId; type: 'kana'|'kanji'|'word'|'grammar'; fsrs; due }   // IndexedDB
interface ReviewLog  { cardId; rating; at }                                          // IndexedDB
```

## 7. Lưu trữ và sao lưu

| Nhu cầu | Cách làm |
|---|---|
| Lưu tiến độ | IndexedDB qua Dexie |
| Tránh bị Safari xoá dữ liệu | `navigator.storage.persist()`, thêm vào màn hình chính |
| Chuyển máy, phòng mất dữ liệu | Xuất file JSON (cài đặt, thẻ, lịch sử ôn) rồi nhập lại ở máy kia. Có thể cất file trên Google Drive hoặc iCloud |
| Đồng bộ tự động | Không làm: app cá nhân (Q8) |

## 8. Cấu trúc thư mục

```
/content             nội dung do AI tạo (JSON/YAML): mẹo nhớ, ngữ pháp, bài đọc, nghĩa tiếng Việt
/scripts             script Node xử lý dữ liệu nguồn → JSON gọn theo cấp
/public/data         JSON theo cấp (n5.json…), tải khi cần, được cache để dùng offline (Q9)
/src
  /data              dữ liệu nhỏ đóng gói thẳng vào app (bảng kana)
  /features          kana, kanji, vocab, grammar, reading, review (SRS), quiz, writing, stats, exam
  /db                Dexie: tiến độ, thẻ SRS
/android             dự án Android do Capacitor sinh ra
/.github/workflows   deploy-pages.yml (web), build-apk.yml (Android)
/docs                kế hoạch, mô tả dự án
```

## 9. Triển khai

**Bản web (GitHub Pages):**
1. Trong repo, vào Settings → Pages → Source, chọn "GitHub Actions".
2. Mỗi lần push lên `main`, workflow `deploy-pages.yml` chạy test, build và đăng bản web.
3. Địa chỉ app: `https://duongkhang3666.github.io/Learn_Japanese_Language/`.

**Bản Android (chỉ GitHub Releases):**
1. Tạo tag dạng `v0.1.0`.
2. Workflow `build-apk.yml` build bản web, chạy `cap sync`, build APK release và đính kèm vào Releases.
3. APK được **ký bằng một keystore cố định**, lưu trong GitHub Secrets **(đề xuất)**. Nếu mỗi lần build tự sinh khoá debug mới thì APK mới không cài đè được lên bản cũ. Khi đó phải gỡ app và **mất tiến độ học**.

**Cài trên iPhone:**
1. Mở địa chỉ GitHub Pages bằng Safari.
2. Bấm Chia sẻ, chọn **Thêm vào MH chính**.

## 10. Lộ trình

| Giai đoạn | Mục tiêu | Chức năng | Dữ liệu cần chuẩn bị | Xong khi (đề xuất) |
|---|---|---|---|---|
| **MVP** (2 buổi) | Học trọn bảng chữ trên iPhone | Hiragana/Katakana (gồm 25 âm mở rộng), luyện viết, quiz, SRS, phát âm, sao lưu file, PWA trên GitHub Pages | Bảng kana, nét KanjiVG cho kana, mẹo nhớ tiếng Việt | Học hết hai bảng chữ ở chế độ offline; tiến độ còn sau khi tắt và mở lại |
| **v1** (4 buổi) | Bắt đầu học N5–N4, có bản Android | Từ vựng và kanji N5–N4, ngữ pháp N5, TTS, thống kê, APK Android | OpenJLPT N5–N4 do AI dịch tiếng Việt, Hán Việt, ví dụ Tatoeba, ngữ pháp N5 | APK cài đè được qua các phiên bản; đủ từ, kanji N5–N4 và mẫu ngữ pháp N5 |
| **v2** (5 buổi) | Lên trung cấp, dùng lâu dài | N3 trở lên, bài đọc, từ điển offline, thi thử tự sinh, nhắc học | Dữ liệu N3–N1, bài đọc do AI viết, ngữ pháp N4–N1, JMdict | Sao lưu và khôi phục được giữa iPhone và Android; mỗi cấp có đề thi thử |
| **v3** (2 buổi) | Phát âm và trọng âm | Luyện nói (shadowing trên iPhone), pitch accent, huy hiệu mốc | Kanjium | Chạy ổn trên cả hai nền tảng |

Chi tiết từng giai đoạn, cùng các quyết định bổ sung ngày 18/12/2026, nằm trong [`docs/giai-doan/`](giai-doan/README.md). Tổng khoảng 13 buổi làm việc với Claude và khoảng 24 giờ của chủ dự án.

## 11. Rủi ro và cách giảm thiểu

| Rủi ro | Cách giảm thiểu |
|---|---|
| Safari xoá dữ liệu | `persist()`, thêm vào màn hình chính, sao lưu file |
| APK mới không cài đè được, mất tiến độ | Keystore cố định trong GitHub Secrets; sao lưu trước khi cập nhật |
| Máy Android chưa có giọng đọc tiếng Nhật | Hướng dẫn cài dữ liệu giọng Nhật cho Google TTS |
| Phím tắt nhắc học trên iOS phải tự cài | Có màn hình hướng dẫn từng bước trong app |
| Giới hạn 1 GB của GitHub Pages | TTS thay file âm thanh; JSON chia theo cấp |
| Khối lượng dịch tiếng Việt lớn | AI dịch theo lô, không duyệt trước; sửa trong app khi gặp; mỗi từ chỉ dịch 1 câu ví dụ |
| Bản dịch AI có chỗ sai | Nút "Sửa" trên mọi nội dung; bản sửa được sao lưu |
| OpenJLPT còn ở bản alpha (0.1.0) | Cố định phiên bản dữ liệu khi build; giữ JMdict/KANJIDIC2 làm nguồn dự phòng |
| Giấy phép hạn chế (Tadoku ND, Tae Kim NC-SA) | Tadoku chỉ đặt link; Tae Kim chỉ tham khảo; app phi thương mại |
| Danh sách JLPT không chính thức | Ghi rõ là danh sách cộng đồng |

## 12. Quyết định đã chốt (18/12/2026)

| # | Câu hỏi | Quyết định |
|---|---|---|
| Q1 | `base` của Vite | Dùng **một bản build** với `base: './'` + `HashRouter`. Bản này chạy được cả trên Pages (`/Learn_Japanese_Language/`) lẫn trong APK, và không phụ thuộc chữ hoa/thường của tên repo |
| Q2 | Phát âm trong APK | `@capacitor-community/text-to-speech` (MIT) trên Android; Web Speech API trên web và iPhone |
| Q3 | Nhắc học trên iOS | Không dùng Web Push. Hướng dẫn tạo tự động hoá theo giờ trong ứng dụng Phím tắt để mở app. Android dùng `@capacitor/local-notifications` |
| Q4 | Nguồn ngữ pháp, bài đọc, đề thi | **Ngữ pháp:** khung N5–N2 lấy từ Wikibooks JLPT Guide (CC BY-SA 4.0), N1 từ danh sách tanos; giải thích tiếng Việt do AI viết; ví dụ từ Tatoeba; Tae Kim chỉ để tham khảo. **Bài đọc:** AI viết cho mọi cấp N5–N1 (bỏ Aozora Bunko); truyện Tadoku chỉ đặt link vì giấy phép ND cấm chỉnh sửa và thêm giải thích. **Đề thi:** tự sinh từ dữ liệu app; đề chính thức chỉ đặt link tới jlpt.jp |
| Q5 | Mẹo nhớ kana | Viết bằng tiếng Việt (AI soạn, sửa khi gặp), minh hoạ bằng emoji của hệ thống (không tốn dung lượng, không vướng giấy phép). Nếu cần hình đồng nhất giữa các máy thì dùng OpenMoji (CC BY-SA 4.0) |
| Q6 | Katakana mở rộng | 25 âm theo 外来語の表記: 13 âm bảng 1 cộng 12 âm hay gặp của bảng 2 (mục 4.1) |
| Q7 | Kênh phát hành Android | Chỉ GitHub Releases |
| Q8 | Đồng bộ | Không đồng bộ tự động; chỉ xuất/nhập file sao lưu |
| Q9 | Vị trí JSON | Bảng kana nhỏ đóng gói thẳng vào app. Dữ liệu theo cấp đặt ở `public/data/*.json`, tải khi cần và được Workbox cache để dùng offline. Trong APK, các file này có sẵn trên máy |

**Bổ sung:** dự án là app cá nhân, nên làm theo quy mô gọn (không duyệt nội dung trước, không XP/nhiệm vụ, một bản phát hành cho mỗi giai đoạn). Các quyết định chi tiết khác nằm ở mục 3 của [`docs/giai-doan/README.md`](giai-doan/README.md).

## 13. Phụ lục thuật ngữ

| Thuật ngữ | Giải thích |
|---|---|
| Kana | Hai bảng chữ ghi âm: Hiragana (từ thuần Nhật, đuôi ngữ pháp) và Katakana (từ ngoại lai) |
| Dakuten / handakuten | Dấu ゛ và ゜ biến âm thành âm đục hoặc bán đục: か → が, は → ぱ |
| Yōon | Âm ghép: chữ cột i cộng ゃ/ゅ/ょ nhỏ, ví dụ きゃ, しゅ |
| Katakana mở rộng | Tổ hợp dùng cho âm nước ngoài, ví dụ ファ, ティ, ヴ |
| Romaji | Tiếng Nhật viết bằng chữ Latin |
| Furigana | Kana nhỏ ghi cách đọc trên chữ kanji |
| Âm Hán Việt | Cách đọc chữ Hán theo tiếng Việt, ví dụ 学 = HỌC |
| JLPT | Kỳ thi năng lực tiếng Nhật, từ N5 (dễ nhất) đến N1 (khó nhất) |
| Jōyō kanji | 2.136 kanji thông dụng do chính phủ Nhật quy định |
| SRS / FSRS | Ôn tập ngắt quãng; FSRS là thuật toán SRS hiện đại |
| PWA | Web app cài được lên màn hình chính, chạy offline |
| Capacitor | Công cụ đóng gói web app thành app Android/iOS |
| Keystore | File khoá dùng để ký APK; giữ cố định thì mới cài đè được bản mới |
