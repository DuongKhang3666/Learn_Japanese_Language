import { LEVELS, loadLevel, type Example, type Level, type Word } from '../../data/content';
import { db } from '../../db';
import { HIRAGANA, KATAKANA } from '../../data/kana';
import type { StudyItem } from '../decks/decks';
import { resolveItems } from '../review/srs';
import { shuffle } from '../quiz/quiz';

/** Nguồn luyện tập: một cấp JLPT, hoặc các từ đã vào lịch ôn. */
export type Source = Level | 'learned';

export const SOURCE_LABEL = (s: Source) => (s === 'learned' ? 'Từ đã học' : s.toUpperCase());

/** Từ vựng của nguồn (dạng StudyItem để dùng chung câu hỏi). */
export async function wordItems(src: Source): Promise<StudyItem[]> {
  if (src === 'learned') {
    const rows = await db.cards.where('type').equals('word').toArray();
    return [...(await resolveItems(rows)).values()];
  }
  const d = await loadLevel(src);
  return d.vocab.map((word) => ({ kind: 'word', cardId: `word:${word.id}`, deck: `vocab-${src}`, level: src, word }));
}

export const kanaItems = (): StudyItem[] =>
  [...HIRAGANA, ...KATAKANA].map((kana) => ({ kind: 'kana', cardId: `kana:${kana.id}`, deck: kana.script === 'hiragana' ? 'kana-h' : 'kana-k', kana }));

export interface SentenceRow {
  word: Word;
  ex: Example;
  /** Bản dịch: tiếng Việt nếu có, không thì tiếng Anh. */
  tr: string;
  trIsEn: boolean;
}

/** Câu ví dụ của nguồn, mỗi từ lấy một câu (ưu tiên câu ngắn). */
export async function sentenceRows(src: Source, maxLen = 30): Promise<SentenceRow[]> {
  const items = await wordItems(src);
  // Từ đã học còn ít thì thêm từ N5 để đủ phương án nhiễu.
  const words = items.flatMap((it) => (it.kind === 'word' ? [it.word] : []));
  const out: SentenceRow[] = [];
  for (const w of words) {
    const ex = w.ex.filter((e) => e.ja.length <= maxLen).sort((a, b) => a.ja.length - b.ja.length)[0];
    if (!ex) continue;
    out.push({ word: w, ex, tr: ex.vi ?? ex.en, trIsEn: !ex.vi });
  }
  return out;
}

/** Từ đệm làm phương án nhiễu khi nguồn quá ít (vd. mới học vài từ). */
export async function fillerWords(): Promise<Word[]> {
  return shuffle((await loadLevel(LEVELS[0])).vocab).slice(0, 60);
}
