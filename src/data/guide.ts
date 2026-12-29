/** Nội dung trang Hướng dẫn. only: chỉ hiện trên bản web hoặc bản Android. */
type Only = { only?: 'web' | 'android' };
export type GuideBlock = Only &
  ({ p: string } | { steps: string[] } | { list: [head: string, text: string][] } | { go: [label: string, sub: string, to: string][] });

export const GUIDE: { id: string; title: string; sub: string; blocks: GuideBlock[] }[] = [
  {
    id: 'start',
    title: 'Bắt đầu từ đâu',
    sub: 'Mỗi ngày làm gì, theo thứ tự nào',
    blocks: [
      {
        steps: [
          'Chưa biết chữ thì học Hiragana rồi Katakana trước, khoảng một đến hai tuần.',
          'Mỗi ngày mở Ôn tập và ôn hết số thẻ đang chờ.',
          'Sau đó về Trang chủ, bấm nút lớn trên bảng đen. App xếp sẵn từ vựng, kanji, ngữ pháp và bài đọc theo thứ tự.',
          'Còn thời gian thì luyện thêm nghe, nói, viết.',
        ],
      },
      { p: 'Bận quá thì chỉ cần ôn tập. Bỏ bài mới vài hôm không sao, bỏ ôn thì thẻ cũ dồn lại và dễ quên.' },
      { p: 'Đã biết một phần tiếng Nhật? Vào Lộ trình, mở đúng cấp của bạn rồi học từ đó, các bài không bị khoá.' },
      { go: [['Bảng chữ cái', 'Nghe, xem mẹo nhớ', '/chart'], ['Lộ trình', 'Chọn cấp và bài để học', '/course'], ['Đổi số từ mới mỗi ngày', 'Cài đặt', '/settings']] },
    ],
  },
  {
    id: 'review',
    title: 'Ôn tập',
    sub: 'Khi nào chọn Quên, Khó, Được, Dễ',
    blocks: [
      { p: 'Tự nhớ lại trước, rồi mới lật thẻ và chọn mức nhớ. Dòng nhỏ dưới mỗi nút cho biết bao lâu nữa thẻ đó quay lại.' },
      {
        list: [
          ['Quên', 'Không nhớ ra hoặc nhớ sai. App hỏi lại sau vài phút.'],
          ['Khó', 'Nhớ đúng nhưng phải nghĩ lâu.'],
          ['Được', 'Nhớ đúng, nghĩ một chút là ra. Phần lớn thẻ nên chọn nút này.'],
          ['Dễ', 'Nhìn là biết ngay. Lần ôn sau cách khá xa.'],
        ],
      },
      { p: 'Nhớ sai mà chọn Khó thì thẻ quay lại quá muộn. Sai thì cứ chọn Quên, không bị trừ điểm gì.' },
      { p: 'Hôm nào thấy nhiều thẻ quá thì giảm số từ mới mỗi ngày trong Cài đặt, vài hôm sau số thẻ cần ôn sẽ giảm theo.' },
      { go: [['Mở Ôn tập', '', '/review'], ['Từ hay quên', 'Ôn riêng những từ đã quên nhiều lần', '/leeches']] },
    ],
  },
  {
    id: 'kanji',
    title: 'Học kanji đỡ nản',
    sub: 'Hán Việt, bộ thủ, âm On và Kun',
    blocks: [
      { p: 'Người Việt có lợi thế lớn: phần nhiều từ ghép đọc theo âm On có từ Hán Việt tương ứng. 注意 là chú ý, 準備 là chuẩn bị, 結婚 là kết hôn.' },
      {
        list: [
          ['Âm On', 'Âm mượn từ tiếng Trung, hay dùng trong từ ghép: 学生 đọc がくせい.'],
          ['Âm Kun', 'Âm gốc Nhật, hay dùng khi kanji đứng một mình hoặc có đuôi hiragana: 学ぶ đọc まなぶ.'],
          ['Bộ thủ', 'Phần gợi nghĩa. Chữ có 氵 thường liên quan tới nước.'],
          ['Phần gợi âm', 'Nhiều chữ cùng một phần thì đọc giống nhau: 青, 清, 晴, 静 đều có âm せい.'],
        ],
      },
      { p: 'Đừng học thuộc mọi âm của một chữ. Học theo từ, gặp nhiều từ thì âm tự vào đầu.' },
      { go: [['Bộ thủ', '214 bộ, bài nhận mặt', '/radicals'], ['Luyện viết', 'Theo thứ tự nét', '/write'], ['Tra kanji', 'Chia theo số nét', '/lookup?tab=kanji']] },
    ],
  },
  {
    id: 'pitch',
    title: 'Trọng âm: chữ hồng và chữ xanh',
    sub: 'Lên giọng, xuống giọng cho đúng',
    blocks: [
      { p: 'Tiếng Nhật không có thanh điệu như tiếng Việt, nhưng mỗi từ có chỗ lên giọng và chỗ xuống giọng. App tô ngay trên cách đọc theo giọng Tokyo.' },
      {
        list: [
          ['Hồng, có gạch trên', 'Đọc cao.'],
          ['Xanh ngọc', 'Đọc thấp.'],
          ['Gạch gập xuống', 'Hạ giọng ngay sau chữ đó. Không có chỗ gập thì giữ giọng cao tới hết từ, cả trợ từ theo sau.'],
        ],
      },
      { p: 'Có từ chỉ khác nhau ở trọng âm: 雨 đọc あめ hạ giọng sau あ, còn 飴 (kẹo) đọc あめ lên giọng ở め. Từ không có màu là từ chưa có dữ liệu trọng âm.' },
      { go: [['Tắt hoặc bật màu trọng âm', 'Cài đặt', '/settings?mo=sound']] },
    ],
  },
  {
    id: 'practice',
    title: 'Nên luyện mục nào',
    sub: 'Chọn theo điều bạn muốn giỏi hơn',
    blocks: [
      { p: 'Bấm vào một dòng để mở mục đó. Mục nào cũng chọn được cấp JLPT.' },
      {
        go: [
          ['Nghe rõ từng chữ', 'Nghe chép', '/dictation'],
          ['Nghe hiểu cả đoạn', 'Nghe đoạn văn', '/listen'],
          ['Phát âm cho đúng', 'Luyện nói', '/speak'],
          ['Nói chuyện ngoài đời', 'Hội thoại và nhập vai', '/dialogues'],
          ['Nói thành câu dài', 'Thi nói', '/speak-test'],
          ['Đọc nhanh hơn', 'Bài đọc', '/readings'],
          ['Tự viết được câu', 'Viết câu', '/sentence-writing'],
          ['Chia động từ không cần nghĩ', 'Chia từ', '/conjugate'],
          ['Đọc đúng giá tiền, giờ, ngày', 'Số đếm', '/numbers'],
          ['Nắm chắc ngữ pháp', 'Bài tập ngữ pháp', '/grammar-drill'],
          ['Bỏ lỗi người Việt hay mắc', 'Tìm chỗ sai', '/mistakes'],
          ['Hết lẫn các từ gần nghĩa', 'Từ dễ nhầm', '/confuse'],
          ['Chuẩn bị đi thi', 'Thi thử JLPT', '/exam'],
        ],
      },
    ],
  },
  {
    id: 'tips',
    title: 'Mẹo dùng nhanh',
    sub: 'Các thao tác khó tự đoán ra',
    blocks: [
      {
        list: [
          ['Ghép câu', 'Chạm một ô để đưa vào câu, chạm lại để bỏ. Kéo ô để đặt vào giữa câu hoặc đổi chỗ.'],
          ['Tra từ khi đang đọc', 'Trong Bài đọc, chạm vào một từ để xem nghĩa.'],
          ['Gõ tiếng Nhật không cần bàn phím Nhật', 'Gõ romaji, app tự đổi: taberu thành たべる.'],
          ['Tra dạng chia', 'Trong Tra cứu, gõ 食べました vẫn ra 食べる. Dán cả câu thì app tách từng từ.'],
          ['Từ gặp ngoài đời', 'Thêm vào Từ của tôi, app tự đưa vào lịch ôn.'],
          ['Nghe không kịp', 'Bấm Chậm, hoặc giảm tốc độ đọc trong Cài đặt.'],
        ],
      },
    ],
  },
  {
    id: 'backup',
    title: 'Giữ tiến độ',
    sub: 'Sao lưu, đổi máy, dùng khi không có mạng',
    blocks: [
      { only: 'android', p: 'Tiến độ chỉ nằm trong máy này, gỡ app là mất. Cập nhật thì cài đè lên bản cũ, đừng gỡ ra.' },
      { only: 'web', p: 'Tiến độ nằm trong trình duyệt của máy này. Xoá dữ liệu trình duyệt hoặc xoá app khỏi màn hình chính là mất.' },
      { p: 'Muốn chuyển sang máy khác:' },
      { steps: ['Ở máy cũ, vào Cài đặt, bấm Xuất file sao lưu.', 'Gửi file đó sang máy mới.', 'Ở máy mới, vào Cài đặt, bấm Khôi phục từ file.'] },
      { p: 'File dùng chung cho Android, iPhone và máy tính. Khôi phục sẽ thay toàn bộ tiến độ đang có trên máy đó.' },
      { only: 'web', p: 'Mở app lần đầu khi có mạng để tải dữ liệu, sau đó học được khi mất mạng. Phần máy chấm giọng nói vẫn cần mạng, lúc đó app chuyển sang ghi âm và tự chấm.' },
      { go: [['Sao lưu và khôi phục', 'Cài đặt', '/settings?mo=backup']] },
    ],
  },
  {
    id: 'sound',
    title: 'Không nghe được tiếng',
    sub: 'Giọng người thật và giọng của máy',
    blocks: [
      { p: 'Khoảng 2.900 từ có giọng người thật. Các từ còn lại, câu và bài đọc dùng giọng của máy, nên máy cần có giọng tiếng Nhật.' },
      {
        only: 'web',
        steps: [
          'Tăng âm lượng, tắt chế độ im lặng, rồi vào Cài đặt của app và bấm Nghe thử.',
          'iPhone: mở Cài đặt của máy, vào Trợ năng, Nội dung được đọc, Giọng nói, rồi tải Tiếng Nhật.',
          'Android: cài dữ liệu giọng Nhật cho Dịch vụ lời nói của Google.',
          'Tải xong thì đóng hẳn app rồi mở lại.',
        ],
      },
      {
        only: 'android',
        steps: [
          'Tăng âm lượng, rồi vào Cài đặt của app và bấm Nghe thử.',
          'Không có tiếng thì mở Cài đặt của máy, tìm Chuyển văn bản thành giọng nói, chọn Dịch vụ lời nói của Google và tải tiếng Nhật.',
          'Đóng hẳn app rồi mở lại.',
        ],
      },
      { go: [['Mở Cài đặt', 'Phần âm thanh', '/settings?mo=sound']] },
    ],
  },
];
