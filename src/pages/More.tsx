import { Link } from 'react-router-dom';
import { Fold, Folds } from '../components/Folds';
import { Icon, type IconName } from '../components/Icon';
import { PageTitle, SkillIcon, type Skill } from '../components/ui';

const GROUPS: { title: string; skill: Skill; items: { to: string; icon: IconName; label: string; sub: string }[] }[] = [
  {
    title: 'Của tôi',
    skill: 'plain',
    items: [
      { to: '/stats', icon: 'chart', label: 'Tiến độ', sub: 'Chuỗi ngày học, tỉ lệ nhớ, huy hiệu' },
      { to: '/leeches', icon: 'repeat', label: 'Từ hay quên', sub: 'Ôn riêng hoặc tạm ẩn từ đã quên nhiều lần' },
      { to: '/mywords', icon: 'star', label: 'Từ của tôi', sub: 'Từ bạn tự thêm khi gặp ngoài đời' },
      { to: '/decks', icon: 'stack', label: 'Học theo bộ', sub: 'Tự chọn bộ kana, từ, kanji, trọng âm' },
    ],
  },
  {
    title: 'Chữ và từ',
    skill: 'word',
    items: [
      { to: '/chart', icon: 'grid', label: 'Bảng chữ cái', sub: 'Hiragana, Katakana, mẹo nhớ' },
      { to: '/write', icon: 'pen', label: 'Luyện viết', sub: 'Kana và kanji theo thứ tự nét' },
      { to: '/radicals', icon: 'brain', label: 'Bộ thủ', sub: '214 bộ, nghĩa và kanji của từng bộ' },
      { to: '/quiz', icon: 'quiz', label: 'Trắc nghiệm', sub: 'Theo chủ đề, loại từ hoặc chương' },
      { to: '/confuse', icon: 'target', label: 'Từ dễ nhầm', sub: 'Phân biệt các từ gần nghĩa' },
      { to: '/numbers', icon: 'grid', label: 'Số đếm', sub: 'Từ đếm, tiền, giờ, ngày tháng' },
    ],
  },
  {
    title: 'Câu và nói',
    skill: 'grammar',
    items: [
      { to: '/conjugate', icon: 'repeat', label: 'Chia từ', sub: 'Quy tắc và bài luyện từng thể' },
      { to: '/sentences', icon: 'puzzle', label: 'Luyện câu', sub: 'Sắp xếp câu, điền từ, nghe hiểu' },
      { to: '/sentence-writing', icon: 'note', label: 'Viết câu', sub: 'Dịch sang tiếng Nhật, đặt câu' },
      { to: '/grammar-drill', icon: 'check', label: 'Bài tập ngữ pháp', sub: 'Chọn mẫu, ghép câu theo mẫu đã học' },
      { to: '/mistakes', icon: 'search', label: 'Tìm chỗ sai', sub: 'Lỗi người Việt hay mắc và cách sửa' },
      { to: '/speak', icon: 'mic', label: 'Luyện nói', sub: 'Nghe mẫu, nói theo, chấm từng chữ' },
      { to: '/speak-test', icon: 'medal', label: 'Thi nói', sub: 'Nhắc lại, tả tranh, trả lời, kể lại' },
    ],
  },
  {
    title: 'Đọc và nghe',
    skill: 'text',
    items: [
      { to: '/readings', icon: 'book', label: 'Bài đọc', sub: 'Đọc theo cấp, chạm vào từ để tra' },
      { to: '/listen', icon: 'sound', label: 'Nghe đoạn văn', sub: 'Nghe không nhìn chữ, trả lời câu hỏi' },
      { to: '/dictation', icon: 'note', label: 'Nghe chép', sub: 'Nghe từ hoặc câu rồi gõ lại' },
      { to: '/dialogues', icon: 'chat', label: 'Hội thoại', sub: 'Nghe hai người nói chuyện, nhập vai' },
    ],
  },
  {
    title: 'Thi và cài đặt',
    skill: 'plain',
    items: [
      { to: '/exam', icon: 'trophy', label: 'Thi thử JLPT', sub: 'Đề N5 tới N1, luyện từng dạng câu' },
      { to: '/guide', icon: 'book', label: 'Hướng dẫn', sub: 'Học gì trước, dùng app thế nào' },
      { to: '/settings', icon: 'gear', label: 'Cài đặt', sub: 'Giao diện, giọng đọc, sao lưu' },
    ],
  },
];

/** Tab Thêm: mọi công cụ không có tab riêng. */
export default function More() {
  return (
    <div className="pb-28">
      <PageTitle>Thêm</PageTitle>
      <div className="-mt-3 px-5">
        <Folds id="more" first={GROUPS[0].title}>
          {GROUPS.map((g) => (
            <Fold key={g.title} id={g.title} title={g.title} sub={g.items.map((t) => t.label).join(', ')} flush>
              {g.items.map((t) => (
                <Link key={t.to} to={t.to} className="row-tap flex items-center gap-3 px-4 py-3">
                  <SkillIcon icon={t.icon} skill={g.skill} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{t.label}</span>
                    <span className="block text-sm text-muted">{t.sub}</span>
                  </span>
                  <Icon name="next" className="h-4 w-4 text-muted" />
                </Link>
              ))}
            </Fold>
          ))}
        </Folds>
      </div>
    </div>
  );
}
