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
