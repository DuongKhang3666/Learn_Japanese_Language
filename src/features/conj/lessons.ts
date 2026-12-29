/** Bài luyện chia từ: quy tắc từng thể và câu hỏi sinh từ từ vựng N5, N4. */
import type { Word } from '../../data/content';
import { PAIRS } from '../../data/pairs';
import type { Choice } from '../../components/ChoiceDrill';
import { conjClass, conjugate } from '../dict/conjugate';
import { wordMeaning } from '../quiz/questions';
import { shuffle, type Rng } from '../quiz/quiz';

export interface ConjLesson {
  id: string;
  title: string;
  sub: string;
  of: 'verb' | 'adj' | 'other';
  /** Tên dạng trong conjugate(). */
  form?: string;
  /** Dùng để làm gì. */
  use: string;
  rules: { g: string; how: string; ex: [from: string, to: string][] }[];
  note?: string;
}

const irr = (suru: string, kuru: string): ConjLesson['rules'][number] => ({ g: 'Nhóm 3', how: 'Chỉ có hai từ, học thuộc.', ex: [['する', suru], ['来る（くる）', kuru]] });
const v = (id: string, form: string, title: string, sub: string, use: string, rules: ConjLesson['rules'], note?: string): ConjLesson => ({ id, form, title, sub, use, rules, note, of: 'verb' });
const a = (id: string, form: string, title: string, sub: string, use: string, i: [string, [string, string][]], na: [string, [string, string][]], note?: string): ConjLesson => ({
  id, form, title, sub, use, note, of: 'adj', rules: [{ g: 'Tính từ い', how: i[0], ex: i[1] }, { g: 'Tính từ な', how: na[0], ex: na[1] }],
});

export const CONJ_LESSONS: ConjLesson[] = [
  {
    id: 'nhom', of: 'other', title: 'Nhận ra nhóm động từ', sub: 'Biết nhóm thì mới chia đúng', use: 'Mọi quy tắc chia đều bắt đầu từ việc động từ thuộc nhóm nào.',
    rules: [
      { g: 'Nhóm 1', how: 'Đuôi không phải る, hoặc đuôi る mà trước đó là âm a, u, o.', ex: [['書く', 'かく'], ['飲む', 'のむ'], ['作る', 'つくる']] },
      { g: 'Nhóm 2', how: 'Đuôi る và trước đó là âm i hoặc e.', ex: [['食べる', 'たべる'], ['起きる', 'おきる']] },
      { g: 'Nhóm 3', how: 'Chỉ có する và 来る.', ex: [['する', 'する'], ['来る', 'くる']] },
    ],
    note: 'Có vài từ trông như nhóm 2 nhưng thuộc nhóm 1, phải nhớ riêng: 帰る, 入る, 走る, 知る, 切る, 要る.',
  },
  v('masu', 'Lịch sự', 'Thể ます', 'Nói lịch sự', 'Dùng với người lạ, người trên, nơi công việc.', [
    { g: 'Nhóm 1', how: 'Đổi đuôi hàng u sang hàng i, thêm ます.', ex: [['書く', '書きます'], ['話す', '話します']] },
    { g: 'Nhóm 2', how: 'Bỏ る, thêm ます.', ex: [['食べる', '食べます']] }, irr('します', '来ます（きます）'),
  ]),
  v('te', 'Thể て', 'Thể て', 'Nối câu, nhờ vả, đang làm', 'Dùng cho ～てください, ～ています, ～てもいい và nối các việc.', [
    { g: 'Nhóm 1', how: 'う, つ, る → って. む, ぶ, ぬ → んで. く → いて. ぐ → いで. す → して.', ex: [['買う', '買って'], ['飲む', '飲んで'], ['書く', '書いて'], ['泳ぐ', '泳いで'], ['話す', '話して']] },
    { g: 'Nhóm 2', how: 'Bỏ る, thêm て.', ex: [['見る', '見て']] }, irr('して', '来て（きて）'),
  ], '行く là ngoại lệ: 行って, không phải 行いて.'),
  v('nai', 'Phủ định', 'Thể ない', 'Không làm', 'Phủ định kiểu thân mật, và trong ～ないでください, ～なければならない.', [
    { g: 'Nhóm 1', how: 'Đổi đuôi hàng u sang hàng a, thêm ない. Đuôi う thành わ.', ex: [['書く', '書かない'], ['買う', '買わない']] },
    { g: 'Nhóm 2', how: 'Bỏ る, thêm ない.', ex: [['食べる', '食べない']] }, irr('しない', '来ない（こない）'),
  ]),
  v('ta', 'Quá khứ', 'Thể た', 'Đã làm', 'Quá khứ kiểu thân mật, và trong ～たことがある, ～たほうがいい.', [
    { g: 'Nhóm 1', how: 'Giống hệt thể て, thay て bằng た, で bằng だ.', ex: [['買う', '買った'], ['飲む', '飲んだ']] },
    { g: 'Nhóm 2', how: 'Bỏ る, thêm た.', ex: [['見る', '見た']] }, irr('した', '来た（きた）'),
  ], '行く thành 行った.'),
  v('nakatta', 'Phủ định quá khứ', 'Thể なかった', 'Đã không làm', 'Phủ định của quá khứ, kiểu thân mật.', [
    { g: 'Nhóm 1', how: 'Chia thể ない rồi đổi ない thành なかった.', ex: [['書く', '書かなかった']] },
    { g: 'Nhóm 2', how: 'Bỏ る, thêm なかった.', ex: [['食べる', '食べなかった']] }, irr('しなかった', '来なかった（こなかった）'),
  ]),
  v('tai', 'Muốn', 'Muốn làm: ～たい', 'Nói điều mình muốn', 'Chỉ dùng cho mình, hoặc để hỏi người khác. Sau đó chia như tính từ い.', [
    { g: 'Nhóm 1', how: 'Lấy thể ます, thay ます bằng たい.', ex: [['行く', '行きたい']] },
    { g: 'Nhóm 2', how: 'Bỏ る, thêm たい.', ex: [['食べる', '食べたい']] }, irr('したい', '来たい（きたい）'),
  ]),
  v('kanou', 'Khả năng', 'Thể khả năng', 'Có thể, biết làm', 'Nói làm được hay không. Tân ngữ thường đi với が: 漢字が読める.', [
    { g: 'Nhóm 1', how: 'Đổi đuôi hàng u sang hàng e, thêm る.', ex: [['読む', '読める'], ['話す', '話せる']] },
    { g: 'Nhóm 2', how: 'Bỏ る, thêm られる.', ex: [['食べる', '食べられる']] }, irr('できる', '来られる（こられる）'),
  ], 'Khi nói, người Nhật hay bỏ ら: 食べれる. Đi thi và viết thì dùng 食べられる.'),
  v('ikou', 'Ý chí, rủ', 'Thể ý chí', 'Rủ, định làm', 'Rủ bạn bè (行こう), và trong ～ようと思う.', [
    { g: 'Nhóm 1', how: 'Đổi đuôi hàng u sang hàng o, thêm う.', ex: [['行く', '行こう'], ['飲む', '飲もう']] },
    { g: 'Nhóm 2', how: 'Bỏ る, thêm よう.', ex: [['食べる', '食べよう']] }, irr('しよう', '来よう（こよう）'),
  ]),
  v('ba', 'Nếu (ば)', 'Điều kiện ば', 'Nếu… thì', 'Nêu điều kiện để có kết quả.', [
    { g: 'Nhóm 1', how: 'Đổi đuôi hàng u sang hàng e, thêm ば.', ex: [['書く', '書けば']] },
    { g: 'Nhóm 2', how: 'Bỏ る, thêm れば.', ex: [['食べる', '食べれば']] }, irr('すれば', '来れば（くれば）'),
  ]),
  v('tara', 'Nếu (たら)', 'Điều kiện たら', 'Nếu, sau khi', 'Dùng rộng nhất trong các dạng nếu.', [
    { g: 'Nhóm 1', how: 'Chia thể た rồi thêm ら.', ex: [['飲む', '飲んだら']] },
    { g: 'Nhóm 2', how: 'Bỏ る, thêm たら.', ex: [['見る', '見たら']] }, irr('したら', '来たら（きたら）'),
  ]),
  v('meirei', 'Mệnh lệnh', 'Thể mệnh lệnh', 'Ra lệnh, biển báo', 'Rất mạnh. Gặp trên biển báo, khi cổ vũ, khi khẩn cấp.', [
    { g: 'Nhóm 1', how: 'Đổi đuôi hàng u sang hàng e.', ex: [['行く', '行け'], ['待つ', '待て']] },
    { g: 'Nhóm 2', how: 'Bỏ る, thêm ろ.', ex: [['見る', '見ろ']] }, irr('しろ', '来い（こい）'),
  ]),
  v('ukemi', 'Bị động', 'Thể bị động', 'Bị, được', 'Nói việc mình chịu tác động, hoặc việc chung không nêu người làm.', [
    { g: 'Nhóm 1', how: 'Đổi đuôi hàng u sang hàng a, thêm れる. Đuôi う thành わ.', ex: [['読む', '読まれる'], ['使う', '使われる']] },
    { g: 'Nhóm 2', how: 'Bỏ る, thêm られる.', ex: [['見る', '見られる']] }, irr('される', '来られる（こられる）'),
  ]),
  v('shieki', 'Sai khiến', 'Thể sai khiến', 'Bắt làm, cho làm', 'Bắt hoặc cho phép ai làm việc gì.', [
    { g: 'Nhóm 1', how: 'Đổi đuôi hàng u sang hàng a, thêm せる. Đuôi う thành わ.', ex: [['書く', '書かせる'], ['手伝う', '手伝わせる']] },
    { g: 'Nhóm 2', how: 'Bỏ る, thêm させる.', ex: [['食べる', '食べさせる']] }, irr('させる', '来させる（こさせる）'),
  ]),
  a('a-nai', 'Phủ định', 'Tính từ: phủ định', 'Không đẹp, không cao', 'Nói điều gì không như vậy.', ['Bỏ い, thêm くない.', [['高い', '高くない'], ['いい', 'よくない']]], ['Thêm じゃない (trang trọng hơn: ではない).', [['静か', '静かじゃない']]], 'きれい, 嫌い, 有名 là tính từ な dù nghe như có い ở cuối.'),
  a('a-ta', 'Quá khứ', 'Tính từ: quá khứ', 'Đã vui, đã rẻ', 'Nói cảm giác, tình trạng trong quá khứ.', ['Bỏ い, thêm かった.', [['楽しい', '楽しかった'], ['いい', 'よかった']]], ['Thêm だった (lịch sự: でした).', [['有名', '有名だった']]], 'Không nói 高いでした. Lịch sự là 高かったです.'),
  a('a-nakatta', 'Phủ định quá khứ', 'Tính từ: phủ định quá khứ', 'Đã không ngon', 'Phủ định của quá khứ.', ['Bỏ い, thêm くなかった.', [['寒い', '寒くなかった']]], ['Thêm じゃなかった.', [['便利', '便利じゃなかった']]]),
  a('a-te', 'Nối câu', 'Tính từ: nối câu', 'Vừa rẻ vừa ngon', 'Nối hai tính chất, hoặc nêu lý do.', ['Bỏ い, thêm くて.', [['安い', '安くて'], ['いい', 'よくて']]], ['Thêm で.', [['親切', '親切で']]]),
  a('a-ku', 'Trạng từ', 'Tính từ thành trạng từ', 'Làm nhanh, trở nên đẹp', 'Bổ nghĩa cho động từ, hoặc đi với なる, する.', ['Bỏ い, thêm く.', [['早い', '早く'], ['いい', 'よく']]], ['Thêm に.', [['上手', '上手に']]]),
  {
    id: 'cap', of: 'other', title: 'Cặp tự động từ, tha động từ', sub: `${PAIRS.length} cặp: 開く và 開ける`, use: 'Tự động từ đi với が: sự việc tự xảy ra. Tha động từ đi với を: có người làm.',
    rules: [
      { g: 'Tự động từ', how: 'Nói về trạng thái, kết quả. Không nhắc người làm.', ex: [['ドアが開く', 'cửa mở']] },
      { g: 'Tha động từ', how: 'Nói về hành động của ai đó lên vật.', ex: [['ドアを開ける', 'mở cửa']] },
    ],
    note: 'Đuôi す gần như luôn là tha động từ: 消す, 出す, 落とす, 壊す.',
  },
];

/** Động từ N5, N4 dùng để luyện: đều là việc con người chủ động làm, nên thể nào chia ra cũng tự nhiên. */
const VERBS =
  '書く 読む 話す 聞く 飲む 食べる 見る 行く 来る する 帰る 泳ぐ 走る 歩く 買う 使う 作る 待つ 持つ 立つ 座る 教える 覚える 起きる 寝る 開ける 閉める 入る 出る 休む 遊ぶ 呼ぶ 洗う 切る 借りる 貸す 出す 乗る 歌う 働く 習う 運ぶ 着る 始める 止める 手伝う 答える 考える 調べる 捨てる 脱ぐ 急ぐ 返す 消す 吸う 会う 選ぶ 直す 置く 降りる 片付ける 決める 笑う 頑張る'.split(' ');
/** Nhìn như nhóm 2 mà là nhóm 1. */
const TRAPS = '帰る 入る 走る 知る 切る 要る'.split(' ');

export const groupOf = (w: Word): 1 | 2 | 3 => {
  const c = conjClass(w.pos);
  return c === 'v1' ? 2 : c === 'vk' || c === 'vs-i' ? 3 : 1;
};
const isVerb = (w: Word) => /^v[15]|^vk|^vs-i/.test(w.pos[0]);

export function conjWords(vocab: Word[], of: ConjLesson['of']): Word[] {
  if (of === 'adj') return vocab.filter((w) => /^adj-(i|ix|na)$/.test(w.pos[0]) && !/ない$|だ$/.test(w.w) && !['ソフト', 'いっぱい', 'たいてい', 'まっすぐ', 'いろいろ'].includes(w.w));
  const by = new Map(vocab.filter(isVerb).map((w) => [w.w, w]));
  return [...VERBS, ...TRAPS].flatMap((x, i, l) => (l.indexOf(x) === i ? (by.get(x) ?? []) : []));
}

const formOf = (word: string, pos: string[], label: string) => conjugate(word, pos).find((f) => f.label === label)?.form;

/** Các dạng chia sai hay gặp: áp quy tắc của nhóm khác, hoặc lẫn sang thể khác. */
export function wrongForms(word: string, w: Word, label: string, right: string, rng: Rng = Math.random): string[] {
  const near: string[] = [];
  const far: string[] = [];
  if (/^adj/.test(w.pos[0])) {
    const s = word.replace(/い$/, '');
    for (const x of [formOf(word, [w.pos[0] === 'adj-na' ? 'adj-i' : 'adj-na'], label), formOf(word, ['adj-i'], label), w.pos[0] === 'adj-na' ? '' : formOf(s, ['adj-na'], label), formOf(word + 'い', ['adj-i'], label)]) if (x) near.push(x);
    for (const l of ['Phủ định', 'Quá khứ', 'Phủ định quá khứ', 'Nối câu', 'Trạng từ']) if (l !== label) far.push(formOf(word, w.pos, l) ?? '');
  } else {
    const s = word.slice(0, -1);
    for (const [u, c] of [['る', 'v1'], ['る', 'v5r'], ['く', 'v5k'], ['む', 'v5m'], ['す', 'v5s'], ['ぐ', 'v5g'], ['う', 'v5u']]) {
      const x = formOf(s + u, [c], label);
      if (x) near.push(x);
    }
    if (w.pos[0] === 'vk') for (const k of ['こ', 'き', 'く']) near.push(k + right.slice(1));
    const mates = ['Khả năng', 'Bị động', 'Sai khiến', 'Nếu (ば)', 'Ý chí, rủ', 'Mệnh lệnh'];
    if (mates.includes(label)) for (const l of mates) if (l !== label) far.push(formOf(word, w.pos, l) ?? '');
  }
  const ok = (x: string) => !!x && x !== right && !(label === 'Khả năng' && x === word.replace(/る$/, 'れる'));
  const uniq = (l: string[]) => shuffle([...new Set(l.filter(ok))], rng);
  // Khi thể đó dễ lẫn với thể khác thì cho một lựa chọn là thể khác.
  const f = uniq(far);
  const n = uniq(near).filter((x) => !f.includes(x));
  return [...f.slice(0, far.length ? 1 : 0), ...n, ...f.slice(1)].slice(0, 3);
}

export function conjQuestions(lesson: ConjLesson, vocab: Word[], n = 10, rng: Rng = Math.random): Choice[] {
  const mix = (right: string, wrong: string[]) => {
    const options = shuffle([right, ...wrong], rng);
    return { options, answer: options.indexOf(right) };
  };
  if (lesson.id === 'cap')
    return shuffle(PAIRS, rng).slice(0, n).map(([noun, vi, viK, vt, vtK, m1, m2]) => {
      const self = rng() < 0.5;
      const all = [`${noun}が${vi}`, `${noun}を${vt}`, `${noun}を${vi}`, `${noun}が${vt}`];
      const right = all[self ? 0 : 1];
      return { ask: 'Chọn câu đúng nghĩa', text: self ? m1 : m2, ...mix(right, all.filter((x) => x !== right)), optionsJp: true, right, note: `${noun}が${vi}（${viK}）: ${m1}. ${noun}を${vt}（${vtK}）: ${m2}.`, say: right };
    });
  const words = conjWords(vocab, lesson.of === 'adj' ? 'adj' : 'verb');
  if (lesson.id === 'nhom') {
    const pick = [...shuffle(words.filter((w) => TRAPS.includes(w.w)), rng).slice(0, 2), ...shuffle(words.filter((w) => !TRAPS.includes(w.w) && groupOf(w) === 2), rng).slice(0, 3), ...shuffle(words.filter((w) => groupOf(w) === 3), rng).slice(0, 1)];
    const rest = shuffle(words.filter((w) => !pick.includes(w) && !TRAPS.includes(w.w) && groupOf(w) === 1), rng);
    return shuffle([...pick, ...rest.slice(0, n - pick.length)], rng).map((w) => {
      const g = groupOf(w);
      const trap = TRAPS.includes(w.w);
      return { ask: 'Động từ này thuộc nhóm nào?', text: w.w, jp: true, sub: `${w.r}, ${wordMeaning(w)}`, options: ['Nhóm 1', 'Nhóm 2', 'Nhóm 3'], answer: g - 1, right: `${w.w}（${w.r}）`, note: trap ? 'Nhóm 1. Đây là ngoại lệ, trông như nhóm 2.' : `Nhóm ${g}. ${lesson.rules[g - 1].how}`, say: w.w };
    });
  }
  const out: Choice[] = [];
  for (const w of shuffle(words.filter((x) => !(lesson.of === 'verb' && ['知る', '要る'].includes(x.w))), rng)) {
    if (out.length >= n) break;
    const word = w.pos[0] === 'vk' ? w.r : w.w; // 来る đọc き, こ, く tuỳ thể nên hỏi bằng kana
    const right = formOf(word, w.pos, lesson.form!);
    if (!right) continue;
    const wrong = wrongForms(word, w, lesson.form!, right, rng);
    if (wrong.length < 3) continue;
    const rule = lesson.rules[lesson.of === 'adj' ? (w.pos[0] === 'adj-na' ? 1 : 0) : groupOf(w) - 1];
    const kana = formOf(w.r, w.pos, lesson.form!);
    out.push({ ask: `Chia sang: ${lesson.title}`, text: w.w, jp: true, sub: `${w.r}, ${wordMeaning(w)}`, ...mix(right, wrong), optionsJp: true, right: kana && kana !== right ? `${w.w} → ${right}（${kana}）` : `${w.w} → ${right}`, note: `${rule.g}. ${rule.how}${lesson.note && /行く|いい/.test(w.w) ? ` ${lesson.note}` : ''}`, say: right });
  }
  return out;
}
