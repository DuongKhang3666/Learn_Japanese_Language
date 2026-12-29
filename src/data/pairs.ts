/** Cặp tự động từ (が) và tha động từ (を). [danh từ đi kèm, tự, cách đọc, tha, cách đọc, nghĩa câu tự, nghĩa câu tha] */
export type Pair = [noun: string, vi: string, viKana: string, vt: string, vtKana: string, viMean: string, vtMean: string];
export const PAIRS: Pair[] = [
  ['ドア', '開く', 'あく', '開ける', 'あける', 'cửa mở', 'mở cửa'],
  ['窓', '閉まる', 'しまる', '閉める', 'しめる', 'cửa sổ đóng lại', 'đóng cửa sổ'],
  ['電気', 'つく', 'つく', 'つける', 'つける', 'đèn sáng', 'bật đèn'],
  ['火', '消える', 'きえる', '消す', 'けす', 'lửa tắt', 'dập lửa'],
  ['授業', '始まる', 'はじまる', '始める', 'はじめる', 'giờ học bắt đầu', 'bắt đầu giờ học'],
  ['仕事', '終わる', 'おわる', '終える', 'おえる', 'công việc kết thúc', 'làm xong công việc'],
  ['車', '止まる', 'とまる', '止める', 'とめる', 'xe dừng lại', 'dừng xe'],
  ['荷物', '届く', 'とどく', '届ける', 'とどける', 'hành lý được giao tới', 'giao hành lý'],
  ['水', '出る', 'でる', '出す', 'だす', 'nước chảy ra', 'cho nước chảy ra'],
  ['お金', '入る', 'はいる', '入れる', 'いれる', 'tiền vào', 'bỏ tiền vào'],
  ['木', '倒れる', 'たおれる', '倒す', 'たおす', 'cây đổ', 'đốn đổ cây'],
  ['財布', '落ちる', 'おちる', '落とす', 'おとす', 'ví rơi', 'đánh rơi ví'],
  ['コップ', '割れる', 'われる', '割る', 'わる', 'cốc vỡ', 'làm vỡ cốc'],
  ['時計', '壊れる', 'こわれる', '壊す', 'こわす', 'đồng hồ hỏng', 'làm hỏng đồng hồ'],
  ['時計', '直る', 'なおる', '直す', 'なおす', 'đồng hồ hết hỏng', 'sửa đồng hồ'],
  ['病気', '治る', 'なおる', '治す', 'なおす', 'bệnh khỏi', 'chữa bệnh'],
  ['お湯', '沸く', 'わく', '沸かす', 'わかす', 'nước sôi', 'đun nước'],
  ['肉', '焼ける', 'やける', '焼く', 'やく', 'thịt chín (nướng)', 'nướng thịt'],
  ['紙', '破れる', 'やぶれる', '破る', 'やぶる', 'giấy rách', 'xé giấy'],
  ['ひも', '切れる', 'きれる', '切る', 'きる', 'dây đứt', 'cắt dây'],
  ['枝', '折れる', 'おれる', '折る', 'おる', 'cành gãy', 'bẻ cành'],
  ['予定', '変わる', 'かわる', '変える', 'かえる', 'lịch thay đổi', 'đổi lịch'],
  ['時間', '決まる', 'きまる', '決める', 'きめる', 'giờ được ấn định', 'quyết định giờ'],
  ['人', '集まる', 'あつまる', '集める', 'あつめる', 'người tụ lại', 'tập hợp người'],
  ['財布', '見つかる', 'みつかる', '見つける', 'みつける', 'ví được tìm thấy', 'tìm thấy ví'],
  ['かぎ', 'かかる', 'かかる', 'かける', 'かける', 'cửa đang khoá', 'khoá cửa lại'],
  ['子ども', '起きる', 'おきる', '起こす', 'おこす', 'con thức dậy', 'đánh thức con'],
  ['子ども', '育つ', 'そだつ', '育てる', 'そだてる', 'con lớn lên', 'nuôi con'],
  ['人数', '増える', 'ふえる', '増やす', 'ふやす', 'số người tăng', 'tăng số người'],
  ['人数', '減る', 'へる', '減らす', 'へらす', 'số người giảm', 'giảm số người'],
  ['値段', '上がる', 'あがる', '上げる', 'あげる', 'giá tăng', 'tăng giá'],
  ['音', '下がる', 'さがる', '下げる', 'さげる', 'âm thanh nhỏ xuống', 'vặn nhỏ âm thanh'],
  ['服', '乾く', 'かわく', '乾かす', 'かわかす', 'quần áo khô', 'làm khô quần áo'],
  ['服', '汚れる', 'よごれる', '汚す', 'よごす', 'quần áo bẩn', 'làm bẩn quần áo'],
  ['服', '濡れる', 'ぬれる', '濡らす', 'ぬらす', 'quần áo ướt', 'làm ướt quần áo'],
  ['机', '動く', 'うごく', '動かす', 'うごかす', 'bàn chuyển động', 'di chuyển bàn'],
  ['客', '並ぶ', 'ならぶ', '並べる', 'ならべる', 'khách xếp hàng', 'cho khách xếp hàng'],
  ['ご飯', '残る', 'のこる', '残す', 'のこす', 'cơm còn thừa', 'để thừa cơm'],
  ['声', '聞こえる', 'きこえる', '聞く', 'きく', 'nghe thấy tiếng (tự lọt vào tai)', 'lắng nghe tiếng'],
  ['山', '見える', 'みえる', '見る', 'みる', 'nhìn thấy núi (hiện ra trước mắt)', 'ngắm núi'],
  ['電話', 'つながる', 'つながる', 'つなぐ', 'つなぐ', 'điện thoại nối máy được', 'nối máy điện thoại'],
  ['道', '続く', 'つづく', '続ける', 'つづける', 'con đường kéo dài', 'làm con đường kéo dài'],
  ['家', '建つ', 'たつ', '建てる', 'たてる', 'nhà được dựng lên', 'xây nhà'],
  ['ボール', '転がる', 'ころがる', '転がす', 'ころがす', 'bóng lăn', 'lăn bóng'],
  ['葉', '流れる', 'ながれる', '流す', 'ながす', 'lá trôi đi', 'thả lá trôi'],
  ['ボタン', '外れる', 'はずれる', '外す', 'はずす', 'cúc tuột ra', 'cởi cúc'],
  ['傷', '広がる', 'ひろがる', '広げる', 'ひろげる', 'vết thương lan rộng', 'làm vết thương rộng ra'],
  ['問題', '起こる', 'おこる', '起こす', 'おこす', 'vấn đề xảy ra', 'gây ra vấn đề'],
];

const A_RU = /[かがさざただなはばまらわ]る$/;
const E_RU = /[えけげせぜてでねへべめれ]る$/;
/** Nhóm theo kiểu đổi đuôi, để nhớ quy luật thay vì nhớ từng cặp. */
const kindOf = ([, , vi, , vt]: Pair) => (vt.endsWith('す') ? 'su' : A_RU.test(vi) && E_RU.test(vt) ? 'aru' : !E_RU.test(vi) && E_RU.test(vt) ? 'eru' : 'other');
export const PAIR_GROUPS = (
  [
    ['aru', '-aru → -eru'],
    ['su', 'Tha động từ có đuôi su'],
    ['eru', '-u → -eru'],
    ['other', '-eru → -u'],
  ] as const
).map(([id, title]) => {
  const pairs = PAIRS.filter((p) => kindOf(p) === id);
  return { id, title, pairs, eg: pairs.slice(0, 2).map((p) => `${p[1]}・${p[3]}`).join('、') };
});
