import type { KanjiEntry, Word } from '../../data/content';
import type { Rng } from './quiz';

// Phương án nhiễu: đủ giống để phải nhớ thật mới chọn đúng, nhưng không bao giờ cũng đúng (từ đồng nghĩa bị loại).

const KANJI = /[一-鿿々]/;
const kanjiOf = (s: string) => [...s].filter((c) => KANJI.test(c));
/** Phần kana ở cuối: 食べる → べる, 学校 → ''. */
const okurigana = (s: string) => /[ぁ-ゖ]*$/.exec(s)![0];
const senses = (s: string) =>
  s
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .split(/[;,/]/)
    .map((x) => x.trim())
    .filter(Boolean);
export const sameMeaning = (a: string, b: string) => {
  const set = new Set(senses(a));
  return senses(b).some((x) => set.has(x));
};
const vi = (w: { vi?: string; en: string }) => w.vi ?? w.en;

/** Lấy n mục có điểm cao nhất; điểm bằng nhau thì ngẫu nhiên. */
function best<T>(list: T[], score: (t: T) => number, n: number, rng: Rng): T[] {
  return list
    .map((t) => ({ t, s: score(t) + rng() * 1.5 }))
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map((x) => x.t);
}

/** Từ nhiễu: ưu tiên chung chữ Hán, cùng chủ đề, cùng loại từ, dài gần bằng. */
export function wordDecoys(w: Word, pool: Word[], n: number, rng: Rng): Word[] {
  const ks = new Set(kanjiOf(w.w));
  const tail = okurigana(w.w).slice(-1);
  return best(
    pool.filter((x) => x.id !== w.id && x.w !== w.w && x.r !== w.r && !sameMeaning(vi(x), vi(w))),
    (x) =>
      (kanjiOf(x.w).some((c) => ks.has(c)) ? 1.5 : 0) +
      (x.t && x.t === w.t ? 1 : 0) +
      (x.pos[0] === w.pos[0] ? 1 : 0) +
      (KANJI.test(x.w) === KANJI.test(w.w) ? 0.8 : 0) +
      (okurigana(x.w).slice(-1) === tail ? 0.5 : 0) -
      0.4 * Math.abs(x.w.length - w.w.length),
    n,
    rng,
  );
}

const VOICE: Record<string, string> = Object.fromEntries(
  ['かが', 'きぎ', 'くぐ', 'けげ', 'こご', 'さざ', 'しじ', 'すず', 'せぜ', 'そぞ', 'ただ', 'てで', 'とど', 'はば', 'ひび', 'ふぶ', 'へべ', 'ほぼ'].flatMap(([a, b]) => [
    [a, b],
    [b, a],
  ]),
);
/** Biến thể sai của một cách đọc, kiểu bẫy của đề thật: thừa/thiếu trường âm, đục/không đục, thừa/thiếu âm ngắt. */
export function misreadings(r: string): string[] {
  const out = new Set<string>();
  const c = [...r];
  c.forEach((x, i) => {
    const put = (s: string, del = 1) => out.add([...c.slice(0, i), s, ...c.slice(i + del)].join(''));
    if (VOICE[x]) put(VOICE[x]);
    if (x === 'う' && i > 0 && /[おこそとのほもよろごぞどぼぽょゅうくすつぬふむゆる]/.test(c[i - 1])) put('');
    if (/[ょゅ]/.test(x) && c[i + 1] !== 'う') put(`${x}う`);
    if (x === 'っ') put('');
    else if (i > 0 && /[かきくけこさしすせそたちつてとぱぴぷぺぽ]/.test(x) && c[i - 1] !== 'っ' && c[i - 1] !== 'ん') put(`っ${x}`);
  });
  out.delete(r);
  return [...out];
}

/** Ba cách đọc sai cho một từ có kanji. Từ có đuôi kana (行く) thì nhiễu cũng giữ đúng đuôi đó. */
export function readingDecoys(w: Word, pool: Word[], rng: Rng): string[] {
  const tail = okurigana(w.w);
  const valid = new Set(pool.filter((x) => x.w === w.w).map((x) => x.r));
  const ks = new Set(kanjiOf(w.w));
  const fits = (r: string) => !valid.has(r) && r.endsWith(tail);
  const real = best(
    pool.filter((x) => KANJI.test(x.w) && fits(x.r) && Math.abs(x.r.length - w.r.length) <= 1),
    (x) => (kanjiOf(x.w).some((c) => ks.has(c)) ? 2 : 0) + (okurigana(x.w) === tail ? 1 : 0) + (x.r[0] === w.r[0] ? 1 : 0) - 0.5 * Math.abs(x.r.length - w.r.length),
    6,
    rng,
  ).map((x) => x.r);
  const stem = tail ? w.r.slice(0, -tail.length) : w.r;
  const fake = tail || !/^[ぁ-ゖ]+$/.test(w.r) ? [] : best(misreadings(stem), () => 0, 2, rng).filter(fits);
  const out = new Set([...fake, ...real, ...misreadings(stem).map((s) => s + tail).filter(fits)]);
  // Đuôi hiếm (お願いします…): lấy thêm từ có cùng kana cuối, rồi từ bất kỳ dài gần bằng.
  if (out.size < 3)
    for (const x of best(pool, (x) => (x.r.slice(-1) === w.r.slice(-1) ? 2 : 0) - 0.5 * Math.abs(x.r.length - w.r.length), 8, rng)) if (!valid.has(x.r)) out.add(x.r);
  return [...out].slice(0, 3);
}

/** Chữ Hán nhiễu: số nét gần bằng, không cùng nghĩa. */
export function kanjiDecoys(k: KanjiEntry, pool: KanjiEntry[], n: number, rng: Rng): KanjiEntry[] {
  return best(
    pool.filter((x) => x.c !== k.c && x.hv !== k.hv && !sameMeaning(vi(x), vi(k))),
    (x) => -0.6 * Math.abs(x.s - k.s) + (x.on.some((o) => k.on.includes(o)) ? 1 : 0),
    n,
    rng,
  );
}
