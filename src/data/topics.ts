/** Chủ đề từ vựng. Thứ tự ở đây là thứ tự học trong mỗi cấp. */
export const TOPICS = [
  ['a', 'Chào hỏi, cảm thán'],
  ['b', 'Đại từ, chỉ định, từ hỏi'],
  ['c', 'Con số, số lượng'],
  ['d', 'Thời gian'],
  ['e', 'Gia đình, con người'],
  ['f', 'Ăn uống'],
  ['g', 'Nhà cửa, đồ dùng'],
  ['h', 'Địa điểm, vị trí'],
  ['i', 'Hoạt động hằng ngày'],
  ['j', 'Đi lại, giao thông'],
  ['k', 'Trường lớp, học tập'],
  ['l', 'Tính chất, hình dáng, màu sắc'],
  ['m', 'Quần áo, ngoại hình'],
  ['n', 'Cơ thể, sức khoẻ'],
  ['o', 'Thiên nhiên, thời tiết'],
  ['p', 'Cảm xúc, tính cách'],
  ['q', 'Suy nghĩ, giao tiếp'],
  ['r', 'Chuyển động, thay đổi'],
  ['s', 'Công việc, kinh tế'],
  ['t', 'Văn hoá, giải trí, thể thao'],
  ['u', 'Xã hội, chính trị, luật pháp'],
  ['v', 'Khoa học, kĩ thuật'],
  ['w', 'Trạng từ, liên từ'],
  ['x', 'Khái niệm trừu tượng'],
] as const;

export const TOPIC_LABEL = new Map<string, string>([...TOPICS.map(([k, v]) => [k, v] as const), ['z', 'Từ khác']]);
export const TOPIC_ORDER = new Map<string, number>([...TOPIC_LABEL.keys()].map((k, i) => [k, i]));

/** Chữ đại diện cho từng chủ đề trên trang Tra cứu. */
export const TOPIC_CHAR: Record<string, string> = {
  a: '挨', b: '私', c: '数', d: '時', e: '家', f: '食', g: '物', h: '所', i: '日', j: '車', k: '学', l: '色', m: '服',
  n: '体', o: '天', p: '心', q: '話', r: '動', s: '働', t: '楽', u: '国', v: '科', w: '又', x: '想', z: '他',
};

/**
 * Màu của từng chủ đề (góc màu đặt ở index.css, [data-hue]). Hai chủ đề học liền nhau luôn khác màu.
 * Chỉ dùng cho ô biểu tượng và nhãn chủ đề, không dùng cho nút bấm hay đúng/sai.
 */
export type Hue = 'rose' | 'orange' | 'olive' | 'leaf' | 'teal' | 'sky' | 'indigo' | 'orchid';
export const TOPIC_HUE: Record<string, Hue> = {
  a: 'orchid', b: 'teal', c: 'indigo', d: 'sky', e: 'rose', f: 'orange', g: 'olive', h: 'teal', i: 'orchid', j: 'sky', k: 'indigo', l: 'olive', m: 'orchid',
  n: 'rose', o: 'leaf', p: 'orchid', q: 'teal', r: 'sky', s: 'olive', t: 'orange', u: 'indigo', v: 'teal', w: 'rose', x: 'orange', z: 'olive',
};

/** Nhóm công dụng của mẫu ngữ pháp: [mã, tên, chữ đại diện]. Mẫu nào thuộc nhóm nào: content/grammar-groups.tsv. */
export const GRAMMAR_GROUPS = [
  ['a', 'Câu cơ bản, cách chia', '文'],
  ['b', 'Trợ từ', 'は'],
  ['c', 'Từ hỏi, chỉ định, vị trí', '何'],
  ['d', 'Số đếm, phạm vi', '数'],
  ['e', 'Thời gian, trình tự', '時'],
  ['f', 'Nguyên nhân, lý do', '因'],
  ['g', 'Điều kiện, giả định', '若'],
  ['h', 'Đối lập, nhượng bộ', '逆'],
  ['i', 'Mong muốn, dự định, mục đích', '志'],
  ['j', 'Nhờ vả, rủ, khuyên', '願'],
  ['k', 'Bắt buộc, cho phép, cấm', '禁'],
  ['l', 'Khả năng, khó dễ', '能'],
  ['m', 'Phỏng đoán, nghe nói', '推'],
  ['n', 'So sánh, mức độ', '比'],
  ['o', 'Liệt kê, thêm vào, thay thế', '並'],
  ['p', 'Cho nhận, bị động, kính ngữ', '敬'],
  ['q', 'Trạng thái, thay đổi', '変'],
  ['r', 'Nhấn mạnh, cảm xúc, đánh giá', '強'],
  ['s', 'Phủ định, giới hạn', '否'],
  ['t', 'Chủ đề, góc nhìn, căn cứ', '観'],
  ['u', 'Từ nối câu', '接'],
  ['v', 'Tiền tố, hậu tố', '字'],
] as const;

/** Mục lớn trên trang Tra cứu: [tên, mã các nhóm bên trong]. */
export const SHELVES: Record<'vocab' | 'grammar', [name: string, ids: string][]> = {
  vocab: [
    ['Chào hỏi, số, thời gian', 'abcdw'],
    ['Con người', 'empnq'],
    ['Đời sống', 'fgijh'],
    ['Học tập, công việc, xã hội', 'ksuvt'],
    ['Thiên nhiên, tính chất, khái niệm', 'olrxz'],
  ],
  grammar: [
    ['Nền tảng', 'abcdv'],
    ['Nối ý: thời gian, lý do, điều kiện', 'efghu'],
    ['Mong muốn, nhờ vả, cho phép', 'ijkl'],
    ['So sánh, trạng thái, kính ngữ', 'nopq'],
    ['Phỏng đoán, cảm xúc, quan điểm', 'mrst'],
  ],
};
