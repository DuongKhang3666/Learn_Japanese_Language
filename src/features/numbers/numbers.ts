/** Số đếm: cách đọc số, tiền, giờ, ngày và các từ đếm, kèm câu hỏi luyện. */
import type { Choice } from '../../components/ChoiceDrill';
import { shuffle, type Rng } from '../quiz/quiz';

const KANJI = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
const BASE = ['いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう', 'じゅう'];

/** Đọc số nguyên dưới một trăm triệu. */
export function readNumber(n: number): string {
  if (n === 0) return 'ゼロ';
  const below = (x: number) => {
    const [t, h, d, u] = [Math.floor(x / 1000), Math.floor(x / 100) % 10, Math.floor(x / 10) % 10, x % 10];
    return (
      (t ? ({ 1: 'せん', 3: 'さんぜん', 8: 'はっせん' }[t] ?? BASE[t - 1] + 'せん') : '') +
      (h ? ({ 1: 'ひゃく', 3: 'さんびゃく', 6: 'ろっぴゃく', 8: 'はっぴゃく' }[h] ?? BASE[h - 1] + 'ひゃく') : '') +
      (d ? (d === 1 ? '' : BASE[d - 1]) + 'じゅう' : '') +
      (u ? BASE[u - 1] : '')
    );
  };
  const man = Math.floor(n / 10000);
  // 1000 man đọc いっせんまん.
  return (man ? (man === 1000 ? 'いっ' : '') + below(man) + 'まん' : '') + below(n % 10000);
}
export const readYen = (n: number) => readNumber(n).replace(/よん$/, 'よ') + 'えん';

export interface Counter {
  c: string;
  use: string;
  /** Cách đọc từ 1 đến 10. */
  r: string[];
  ask: string;
  /** Đồ vật tiêu biểu, chỉ dùng được với từ đếm này trong số các từ có nouns. */
  nouns?: string[];
  /** Cách đọc khác cũng đúng, không đem làm lựa chọn sai. */
  also?: string;
}
const make = (c: string, use: string, r: string, ask: string, nouns?: string, also?: string): Counter => ({ c, use, r: r.split(' '), ask, nouns: nouns?.split(' '), also });

export const C: Record<string, Counter> = Object.fromEntries(
  [
    make('つ', 'đồ vật nói chung, món ăn khi gọi', 'ひとつ ふたつ みっつ よっつ いつつ むっつ ななつ やっつ ここのつ とお', 'いくつ'),
    make('個', 'vật nhỏ, tròn: trứng, táo, kẹo', 'いっこ にこ さんこ よんこ ごこ ろっこ ななこ はっこ きゅうこ じゅっこ', 'なんこ'),
    make('人', 'người', 'ひとり ふたり さんにん よにん ごにん ろくにん しちにん はちにん きゅうにん じゅうにん', 'なんにん', '学生 子ども', '七人 cũng đọc ななにん'),
    make('歳', 'tuổi', 'いっさい にさい さんさい よんさい ごさい ろくさい ななさい はっさい きゅうさい じゅっさい', 'なんさい', undefined, '二十歳 đọc はたち'),
    make('番', 'số thứ tự', 'いちばん にばん さんばん よんばん ごばん ろくばん ななばん はちばん きゅうばん じゅうばん', 'なんばん'),
    make('本', 'vật dài: bút, ô, chai, cây', 'いっぽん にほん さんぼん よんほん ごほん ろっぽん ななほん はっぽん きゅうほん じゅっぽん', 'なんぼん', '鉛筆 傘 木 ネクタイ'),
    make('枚', 'vật mỏng, phẳng: giấy, vé, áo phông, đĩa', 'いちまい にまい さんまい よんまい ごまい ろくまい ななまい はちまい きゅうまい じゅうまい', 'なんまい', '切符 紙 写真 皿'),
    make('冊', 'sách, vở, tạp chí', 'いっさつ にさつ さんさつ よんさつ ごさつ ろくさつ ななさつ はっさつ きゅうさつ じゅっさつ', 'なんさつ', '本 辞書 雑誌 ノート'),
    make('台', 'xe cộ, máy móc', 'いちだい にだい さんだい よんだい ごだい ろくだい ななだい はちだい きゅうだい じゅうだい', 'なんだい', '車 自転車 テレビ パソコン'),
    make('匹', 'con vật nhỏ: chó, mèo, cá', 'いっぴき にひき さんびき よんひき ごひき ろっぴき ななひき はっぴき きゅうひき じゅっぴき', 'なんびき', '犬 猫 魚'),
    make('頭', 'con vật lớn: bò, ngựa, voi', 'いっとう にとう さんとう よんとう ごとう ろくとう ななとう はっとう きゅうとう じゅっとう', 'なんとう', '牛 馬 象'),
    make('羽', 'chim, và cả thỏ', 'いちわ にわ さんわ よんわ ごわ ろくわ ななわ はちわ きゅうわ じゅうわ', 'なんわ', '鳥 にわとり'),
    make('杯', 'cốc, bát', 'いっぱい にはい さんばい よんはい ごはい ろっぱい ななはい はっぱい きゅうはい じゅっぱい', 'なんばい', 'コーヒー お茶 ラーメン'),
    make('階', 'tầng', 'いっかい にかい さんがい よんかい ごかい ろっかい ななかい はっかい きゅうかい じゅっかい', 'なんがい', undefined, '三階 cũng có người đọc さんかい'),
    make('回', 'số lần', 'いっかい にかい さんかい よんかい ごかい ろっかい ななかい はっかい きゅうかい じゅっかい', 'なんかい'),
    make('度', 'số lần, nhiệt độ', 'いちど にど さんど よんど ごど ろくど ななど はちど きゅうど じゅうど', 'なんど'),
    make('軒', 'nhà, cửa hàng', 'いっけん にけん さんげん よんけん ごけん ろっけん ななけん はっけん きゅうけん じゅっけん', 'なんげん', '家 店'),
    make('足', 'đôi giày, đôi tất', 'いっそく にそく さんぞく よんそく ごそく ろくそく ななそく はっそく きゅうそく じゅっそく', 'なんぞく', '靴 靴下'),
    make('着', 'bộ quần áo', 'いっちゃく にちゃく さんちゃく よんちゃく ごちゃく ろくちゃく ななちゃく はっちゃく きゅうちゃく じゅっちゃく', 'なんちゃく', 'スーツ コート'),
    make('時', 'giờ trên đồng hồ', 'いちじ にじ さんじ よじ ごじ ろくじ しちじ はちじ くじ じゅうじ', 'なんじ'),
    make('分', 'phút', 'いっぷん にふん さんぷん よんぷん ごふん ろっぷん ななふん はっぷん きゅうふん じゅっぷん', 'なんぷん'),
    make('月', 'tháng trong năm', 'いちがつ にがつ さんがつ しがつ ごがつ ろくがつ しちがつ はちがつ くがつ じゅうがつ', 'なんがつ'),
    make('日', 'ngày trong tháng, số ngày', 'ついたち ふつか みっか よっか いつか むいか なのか ようか ここのか とおか', 'なんにち', undefined, 'Một ngày (khoảng thời gian) đọc いちにち'),
    make('時間', 'số giờ', 'いちじかん にじかん さんじかん よじかん ごじかん ろくじかん しちじかん はちじかん くじかん じゅうじかん', 'なんじかん', undefined, '七時間 cũng đọc ななじかん'),
    make('週間', 'số tuần', 'いっしゅうかん にしゅうかん さんしゅうかん よんしゅうかん ごしゅうかん ろくしゅうかん ななしゅうかん はっしゅうかん きゅうしゅうかん じゅっしゅうかん', 'なんしゅうかん'),
    make('か月', 'số tháng', 'いっかげつ にかげつ さんかげつ よんかげつ ごかげつ ろっかげつ ななかげつ はっかげつ きゅうかげつ じゅっかげつ', 'なんかげつ'),
    make('年', 'năm, số năm', 'いちねん にねん さんねん よねん ごねん ろくねん ななねん はちねん きゅうねん じゅうねん', 'なんねん', undefined, '七年 cũng đọc しちねん'),
  ].map((x) => [x.c, x]),
);

export interface NumTopic {
  id: string;
  title: string;
  sub: string;
  group: 'Số, tiền, thời gian' | 'Từ đếm';
  counters?: string[];
  /** Bảng cho phần không phải từ đếm. */
  rows?: [ja: string, kana: string, vi?: string][];
  tip?: string;
}
export const NUM_TOPICS: NumTopic[] = [
  {
    id: 'so', group: 'Số, tiền, thời gian', title: 'Số lớn', sub: 'Trăm, nghìn, vạn',
    rows: [
      ['百', 'ひゃく', '100'], ['三百', 'さんびゃく', '300'], ['六百', 'ろっぴゃく', '600'], ['八百', 'はっぴゃく', '800'], ['千', 'せん', '1.000'], ['三千', 'さんぜん', '3.000'], ['八千', 'はっせん', '8.000'],
      ['一万', 'いちまん', '10.000'], ['十万', 'じゅうまん', '100.000'], ['百万', 'ひゃくまん', '1 triệu'], ['一千万', 'いっせんまん', '10 triệu'], ['一億', 'いちおく', '100 triệu'],
    ],
    tip: 'Tiếng Nhật ngắt số theo bốn chữ số: 1 vạn là 10.000. 25.000 là hai vạn năm nghìn: にまんごせん.',
  },
  {
    id: 'tien', group: 'Số, tiền, thời gian', title: 'Tiền', sub: 'Nghe giá, đọc giá',
    rows: [['四円', 'よえん', '4 yên'], ['百円', 'ひゃくえん', '100 yên'], ['五百円', 'ごひゃくえん', '500 yên'], ['千円', 'せんえん', '1.000 yên'], ['五千円', 'ごせんえん', '5.000 yên'], ['一万円', 'いちまんえん', '10.000 yên']],
    tip: 'Hỏi giá: いくらですか. Số tận cùng là 4 thì đọc よえん, không phải よんえん.',
  },
  { id: 'gio', group: 'Số, tiền, thời gian', title: 'Giờ và phút', sub: '4 giờ, 7 giờ, 9 giờ đọc khác', counters: ['時', '分'], tip: 'Nửa giờ là 半（はん）: 七時半. Sáng là 午前（ごぜん）, chiều tối là 午後（ごご）, đặt trước giờ.' },
  { id: 'ngay', group: 'Số, tiền, thời gian', title: 'Ngày và tháng', sub: 'Mùng 1 đến mùng 10, ngày 20', counters: ['月', '日'], tip: 'Từ ngày 11 đọc số cộng にち, trừ ba ngày: 十四日 じゅうよっか, 二十日 はつか, 二十四日 にじゅうよっか.' },
  {
    id: 'thu', group: 'Số, tiền, thời gian', title: 'Thứ và mốc thời gian', sub: 'Thứ hai, hôm qua, tuần sau',
    rows: [
      ['月曜日', 'げつようび', 'thứ hai'], ['火曜日', 'かようび', 'thứ ba'], ['水曜日', 'すいようび', 'thứ tư'], ['木曜日', 'もくようび', 'thứ năm'], ['金曜日', 'きんようび', 'thứ sáu'], ['土曜日', 'どようび', 'thứ bảy'], ['日曜日', 'にちようび', 'chủ nhật'],
      ['一昨日', 'おととい', 'hôm kia'], ['昨日', 'きのう', 'hôm qua'], ['今日', 'きょう', 'hôm nay'], ['明日', 'あした', 'ngày mai'], ['明後日', 'あさって', 'ngày kia'],
      ['先週', 'せんしゅう', 'tuần trước'], ['今週', 'こんしゅう', 'tuần này'], ['来週', 'らいしゅう', 'tuần sau'], ['先月', 'せんげつ', 'tháng trước'], ['今月', 'こんげつ', 'tháng này'], ['来月', 'らいげつ', 'tháng sau'],
      ['去年', 'きょねん', 'năm ngoái'], ['今年', 'ことし', 'năm nay'], ['来年', 'らいねん', 'năm sau'],
    ],
  },
  { id: 'khoang', group: 'Số, tiền, thời gian', title: 'Khoảng thời gian', sub: 'Mấy tiếng, mấy tuần, mấy năm', counters: ['時間', '週間', 'か月', '年'] },
  { id: 'chung', group: 'Từ đếm', title: 'Đồ vật nói chung', sub: 'つ và 個', counters: ['つ', '個'], tip: 'Không nhớ từ đếm nào thì dùng つ: ひとつ, ふたつ. Từ 11 trở đi không có つ, chỉ nói số.' },
  { id: 'nguoi', group: 'Từ đếm', title: 'Người, tuổi, thứ tự', sub: '人, 歳, 番', counters: ['人', '歳', '番'] },
  { id: 'dai', group: 'Từ đếm', title: 'Vật dài, vật phẳng', sub: '本 và 枚', counters: ['本', '枚'] },
  { id: 'sach', group: 'Từ đếm', title: 'Sách, xe, máy móc', sub: '冊 và 台', counters: ['冊', '台'] },
  { id: 'vat', group: 'Từ đếm', title: 'Con vật', sub: '匹, 頭, 羽', counters: ['匹', '頭', '羽'] },
  { id: 'coc', group: 'Từ đếm', title: 'Cốc, tầng, số lần', sub: '杯, 階, 回, 度', counters: ['杯', '階', '回', '度'], tip: '一階 (tầng 1) và 一回 (một lần) đọc giống nhau. 三階 đọc さんがい, còn 三回 đọc さんかい.' },
  { id: 'nha', group: 'Từ đếm', title: 'Nhà, giày, quần áo', sub: '軒, 足, 着', counters: ['軒', '足', '着'] },
];

const tail = (r: string) => r.replace(/^(いち|いっ|に|さん|よん|よ|しち|し|ご|ろく|ろっ|なな|はち|はっ|きゅう|く|じゅう|じゅっ)/, '');
/** Đọc lệch so với ghép số với từ đếm: chỗ cần nhớ. */
export const isOdd = (c: Counter, i: number) => c.r[i] !== BASE[i] + tail(c.r[4]);

const STARTS = [['いち', 'いっ'], ['に'], ['さん'], ['よん', 'よ', 'し'], ['ご'], ['ろく', 'ろっ'], ['なな', 'しち'], ['はち', 'はっ'], ['きゅう', 'く'], ['じゅう', 'じゅっ']];
/** Cách đọc sai hay gặp của một số đếm; không gồm cách đọc khác cũng được chấp nhận. */
export function wrongReadings(c: Counter, i: number): string[] {
  const right = c.r[i];
  if (c.c === '日' || c.c === 'つ') return [BASE[i] + (c.c === '日' ? 'にち' : 'つ')].filter((x) => !(c.c === '日' && i === 0) && x !== right);
  if (c.c === '人' && i < 2) return [BASE[i] + 'にん'];
  const ends = [...new Set(c.r.slice(c.c === '人' ? 2 : 0).map(tail))];
  const strict = ['時', '月', '時間'].includes(c.c);
  let starts = STARTS[i];
  if (!strict && (i === 6 || i === 8)) starts = [i === 6 ? 'なな' : 'きゅう'];
  if (c.c === '時間' && i === 6) starts = ['しち'];
  if (i === 7 && right.startsWith('はっ')) starts = ['はっ'];
  if (c.c === '人' && i === 6) return [];
  return starts.flatMap((s) => ends.map((e) => s + e)).filter((x) => x !== right && !(c.c === '階' && x === 'さんかい'));
}

const pick = <T,>(l: T[], rng: Rng) => l[Math.floor(rng() * l.length)];
const DAYS = (d: number) => (d <= 10 ? C['日'].r[d - 1] : d === 14 ? 'じゅうよっか' : d === 20 ? 'はつか' : d === 24 ? 'にじゅうよっか' : readNumber(d).replace(/なな$/, 'しち').replace(/きゅう$/, 'く') + 'にち');
export const readDate = (m: number, d: number) => (m <= 10 ? C['月'].r[m - 1] : m === 11 ? 'じゅういちがつ' : 'じゅうにがつ') + DAYS(d);
export function readTime(h: number, m: number): string {
  const hour = h <= 10 ? C['時'].r[h - 1] : h === 11 ? 'じゅういちじ' : 'じゅうにじ';
  if (!m) return hour;
  const [t, u] = [Math.floor(m / 10), m % 10];
  const tens = t ? (t > 1 ? BASE[t - 1] : '') : '';
  return hour + (u ? (t ? tens + 'じゅう' : '') + C['分'].r[u - 1] : tens + 'じゅっぷん');
}

type Rand = { jp: string; kana: string; vi: string };
/** Số, giá, giờ, ngày ngẫu nhiên. */
function random(id: string, rng: Rng): Rand {
  const int = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1));
  if (id === 'gio') {
    const [h, m] = [int(1, 12), pick([0, 5, 10, 15, 20, 25, 30, 40, 45, 50, 3, 4, 6, 8], rng)];
    return { jp: m ? `${h}時${m}分` : `${h}時`, kana: readTime(h, m), vi: `${h} giờ${m ? ` ${m} phút` : ''}` };
  }
  if (id === 'ngay') {
    const [m, d] = [int(1, 12), rng() < 0.6 ? pick([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 20, 24], rng) : int(11, 28)];
    return { jp: `${m}月${d}日`, kana: readDate(m, d), vi: `ngày ${d} tháng ${m}` };
  }
  const yen = id === 'tien';
  const n = pick([() => int(2, 9) * 100 + (yen ? int(0, 9) * 10 : int(0, 99)), () => int(1, 9) * 1000 + int(0, 9) * 100, () => int(1, 9) * 10000 + int(0, 9) * 1000 + (rng() < 0.4 ? int(1, 9) * 100 : 0)], rng)();
  return { jp: `${n}${yen ? '円' : ''}`, kana: yen ? readYen(n) : readNumber(n), vi: `${n.toLocaleString('vi-VN')}${yen ? ' yên' : ''}` };
}
/** Đổi một chỗ để ra lựa chọn sai gần giống. */
function near(id: string, x: Rand, rng: Rng): Rand {
  for (let k = 0; k < 200; k++) {
    const y = random(id, rng);
    const [a, b] = [x.jp.match(/\d+/g)!, y.jp.match(/\d+/g)!];
    const close = a.length === 2 ? b.length === 2 && (a[0] === b[0]) !== (a[1] === b[1]) : a[0].length === b[0].length && b.length === a.length && [...a[0]].filter((c, i) => c !== b[0][i]).length <= 2;
    if (close && y.jp !== x.jp) return y;
  }
  return random(id, rng);
}

export function numQuestions(topic: NumTopic, n = 10, rng: Rng = Math.random): Choice[] {
  const mix = (right: string, wrong: string[]) => {
    const options = shuffle([right, ...shuffle([...new Set(wrong.filter((x) => x !== right))], rng).slice(0, 3)], rng);
    return { options, answer: options.indexOf(right) };
  };
  const out: Choice[] = [];
  const seen = new Set<string>();
  const add = (key: string, q: Choice) => {
    if (!seen.has(key) && q.options.length === 4) {
      seen.add(key);
      out.push(q);
    }
  };
  if (topic.id === 'thu')
    return shuffle(topic.rows!, rng).slice(0, n).map(([ja, kana, vi], i) => {
      const day = /曜日$/.test(ja);
      const mates = topic.rows!.filter((r) => /曜日$/.test(r[0]) === day);
      const base = { right: `${ja}（${kana}）`, note: vi!, say: ja };
      return i % 2 ? { ...base, ask: 'Nghe rồi chọn nghĩa', audio: ja, ...mix(vi!, mates.map((r) => r[2]!)) } : { ...base, ask: 'Đọc thế nào?', text: ja, jp: true, sub: vi, ...mix(kana, mates.map((r) => r[1])), optionsJp: true };
    });

  if (!topic.counters || topic.id === 'gio' || topic.id === 'ngay') {
    for (let k = 0; k < 300 && out.length < n; k++) {
      const x = random(topic.id, rng);
      const others = Array.from({ length: 12 }, () => near(topic.id, x, rng));
      const base = { right: `${x.jp}（${x.kana}）`, note: x.vi, say: x.jp };
      if (out.length % 2) add(x.jp, { ...base, ask: 'Nghe rồi chọn đúng số', audio: x.jp, ...mix(x.vi, others.map((o) => o.vi)) });
      else add(x.jp, { ...base, ask: 'Đọc thế nào?', text: x.jp, jp: true, ...mix(x.kana, others.map((o) => o.kana)), optionsJp: true });
    }
    return out;
  }

  const list = topic.counters.map((c) => C[c]);
  const nouns = Object.values(C).filter((c) => c.nouns);
  for (let k = 0; k < 400 && out.length < n; k++) {
    const c = pick(list, rng);
    const i = Math.floor(rng() * 10);
    const ja = KANJI[i] + c.c;
    const base = { right: `${ja}（${c.r[i]}）`, note: c.also ? `${c.c}: ${c.use}. ${c.also}.` : `${c.c}: ${c.use}.`, say: ja };
    const kind = out.length % 3;
    if (kind === 2 && c.nouns) {
      const noun = pick(c.nouns, rng);
      add(noun, { ...base, ask: 'Đếm vật này dùng từ nào?', text: noun, jp: true, ...mix(ja, nouns.filter((x) => x !== c).map((x) => KANJI[i] + x.c)), optionsJp: true, right: `${noun}を${ja}（${c.r[i]}）`.replace(/^(学生|子ども|犬|猫|魚|牛|馬|象|鳥|にわとり|家|店|木)を/, '$1が'), say: ja });
    } else if (kind === 1) {
      const more = c.r.map((_, j) => KANJI[j] + c.c);
      add(ja, { ...base, ask: 'Nghe rồi chọn đúng số', audio: c.r[i], ...mix(ja, more), optionsJp: true, say: c.r[i] });
    } else {
      if (rng() < 0.5 && !isOdd(c, i)) continue; // hỏi nhiều hơn ở các số đọc lệch
      const wrong = shuffle(wrongReadings(c, i), rng).slice(0, 3);
      add(ja, { ...base, ask: 'Đọc thế nào?', text: ja, jp: true, ...mix(c.r[i], [...wrong, ...shuffle(c.r.filter((x) => x !== c.r[i]), rng).slice(0, 3 - wrong.length)]), optionsJp: true });
    }
  }
  return out;
}
