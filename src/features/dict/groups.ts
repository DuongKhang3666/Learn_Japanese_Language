import type { GrammarPoint, KanjiEntry, LevelData, Word } from '../../data/content';
import { GRAMMAR_GROUPS, TOPIC_CHAR, TOPIC_LABEL } from '../../data/topics';

/** Chia sẵn danh sách tra cứu: từ theo chủ đề, kanji theo số nét, ngữ pháp theo công dụng. */
export interface Group<T> {
  id: string;
  label: string;
  /** Chữ đại diện. */
  char: string;
  items: T[];
}

function collect<T>(items: T[], idOf: (x: T) => string, defs: [id: string, label: string, char: string][]): Group<T>[] {
  const by = new Map<string, T[]>(defs.map(([id]) => [id, []]));
  for (const x of items) by.get(idOf(x))?.push(x);
  return defs.map(([id, label, char]) => ({ id, label, char, items: by.get(id)! })).filter((g) => g.items.length);
}

export const wordGroups = (d: LevelData): Group<Word>[] =>
  collect(d.vocab, (w) => (w.t && TOPIC_LABEL.has(w.t) ? w.t : 'z'), [...TOPIC_LABEL].map(([id, label]) => [id, label, TOPIC_CHAR[id]]));

/** Mốc trên của mỗi nhóm số nét. */
const STROKES = [3, 5, 7, 9, 11, 13, 15, 99];
const strokeId = (n: number) => `s${STROKES.findIndex((max) => n <= max)}`;

export function kanjiGroups(d: LevelData): Group<KanjiEntry>[] {
  const sorted = [...d.kanji].sort((a, b) => a.s - b.s);
  const defs = STROKES.map((max, i): [string, string, string] => {
    const min = i ? STROKES[i - 1] + 1 : 1;
    return [`s${i}`, max === 99 ? `Từ ${min} nét trở lên` : `${min}–${max} nét`, ''];
  });
  return collect(sorted, (k) => strokeId(k.s), defs).map((g) => ({ ...g, char: g.items[0].c }));
}

export const grammarGroups = (d: LevelData): Group<GrammarPoint>[] => collect(d.grammar, (g) => g.t, GRAMMAR_GROUPS.map((g) => [...g]));

export type WordType = 'noun' | 'verb' | 'adj' | 'other';
export const WORD_TYPES: [WordType, string][] = [
  ['noun', 'Danh từ'],
  ['verb', 'Động từ'],
  ['adj', 'Tính từ'],
  ['other', 'Từ khác'],
];

/** Loại từ theo nhãn của JMdict. Danh từ ghép する (勉強) tính là danh từ. */
export function wordType(pos: string[]): WordType {
  if (pos.some((p) => /^adj-(i|na|t|ix|nari)$/.test(p))) return 'adj';
  if (pos.some((p) => /^v(1|5|k|z|s-)/.test(p))) return 'verb';
  if (pos.some((p) => /^(n|pn|num|ctr)$/.test(p))) return 'noun';
  return 'other';
}
