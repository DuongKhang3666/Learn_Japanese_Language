import { readingsOf, type Kana } from '../../data/kana';
import type { QuizMode } from '../../store/settings';

export type QuestionType = 'kana-to-romaji' | 'romaji-to-kana' | 'kana-typing';

export interface Question {
  kana: Kana;
  type: QuestionType;
  /** Câu trắc nghiệm: 4 lựa chọn đã xáo, gồm đáp án đúng. */
  options: Kana[];
}

export type Rng = () => number;

export function shuffle<T>(arr: T[], rng: Rng = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const sharesReading = (a: Kana, b: Kana) => {
  const ra = readingsOf(a);
  return readingsOf(b).some((r) => ra.includes(r));
};

/**
 * 3 phương án nhiễu: cùng bảng chữ, ưu tiên cùng nhóm; loại mọi chữ có cách đọc trùng
 * với đáp án hoặc trùng nhau (じ/ぢ, ず/づ, ヲ/ウォ, ツ/トゥ, チ/ティ…), để chỉ có đúng một đáp án.
 */
export function pickDistractors(kana: Kana, pool: Kana[], rng: Rng = Math.random, count = 3): Kana[] {
  const valid = pool.filter((k) => k.script === kana.script && k.id !== kana.id && !sharesReading(k, kana));
  const ordered = [...shuffle(valid.filter((k) => k.group === kana.group), rng), ...shuffle(valid.filter((k) => k.group !== kana.group), rng)];
  const picked: Kana[] = [];
  for (const k of ordered) {
    if (picked.some((p) => sharesReading(p, k))) continue;
    picked.push(k);
    if (picked.length === count) break;
  }
  return picked;
}

export function makeQuestion(kana: Kana, mode: QuizMode, pool: Kana[], rng: Rng = Math.random): Question {
  let type: QuestionType;
  if (mode === 'typing') type = 'kana-typing';
  else if (mode === 'choice') type = rng() < 0.5 ? 'kana-to-romaji' : 'romaji-to-kana';
  else {
    const r = rng();
    type = r < 0.4 ? 'kana-to-romaji' : r < 0.7 ? 'romaji-to-kana' : 'kana-typing';
  }
  const options = type === 'kana-typing' ? [] : shuffle([kana, ...pickDistractors(kana, pool, rng)], rng);
  return { kana, type, options };
}
