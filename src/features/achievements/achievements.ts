import { HIRAGANA, KATAKANA } from '../../data/kana';
import { LEVELS } from '../../data/content';
import { db as defaultDb, type CardRow, type ExamRow, type NihongoDB } from '../../db';
import { longestStreak, masteryOf } from '../review/srs';

export interface Badge {
  id: string;
  icon: string;
  title: string;
  desc: string;
}

/** Huy hiệu mốc (không XP, không nhiệm vụ). */
export const BADGES: Badge[] = [
  ...[7, 30, 100, 365].map((n) => ({ id: `streak-${n}`, icon: '🔥', title: `${n} ngày liên tiếp`, desc: `Học ${n} ngày không nghỉ` })),
  { id: 'hiragana', icon: 'あ', title: 'Thuộc Hiragana', desc: 'Thuộc cả 104 chữ Hiragana' },
  { id: 'katakana', icon: 'ア', title: 'Thuộc Katakana', desc: 'Thuộc cả 129 chữ Katakana' },
  ...[100, 500, 1000].map((n) => ({ id: `kanji-${n}`, icon: '字', title: `${n} kanji`, desc: `Thuộc ${n} chữ Hán` })),
  ...LEVELS.map((lv) => ({ id: `exam-${lv}`, icon: '📝', title: `Thi thử ${lv.toUpperCase()}`, desc: `Làm xong một đề thi thử ${lv.toUpperCase()}` })),
];

/** Tính các huy hiệu đã đạt từ dữ liệu có sẵn (nên mốc cũ hiện ngay). */
export function earnedBadges(cards: CardRow[], reviewTimes: number[], exams: ExamRow[]): Set<string> {
  const out = new Set<string>();
  const best = longestStreak(reviewTimes);
  for (const n of [7, 30, 100, 365]) if (best >= n) out.add(`streak-${n}`);
  const known = new Set(cards.filter((c) => masteryOf(c) === 'known').map((c) => c.id));
  if (HIRAGANA.every((k) => known.has(`kana:${k.id}`))) out.add('hiragana');
  if (KATAKANA.every((k) => known.has(`kana:${k.id}`))) out.add('katakana');
  const kanjiKnown = cards.filter((c) => c.type === 'kanji' && known.has(c.id)).length;
  for (const n of [100, 500, 1000]) if (kanjiKnown >= n) out.add(`kanji-${n}`);
  for (const e of exams) out.add(`exam-${e.level}`);
  return out;
}

/** Ghi các huy hiệu mới đạt vào bảng achievements (giữ ngày đạt), trả về danh sách đã có. */
export async function syncAchievements(db: NihongoDB = defaultDb): Promise<Map<string, number>> {
  const [cards, times, exams, have] = await Promise.all([
    db.cards.toArray(),
    db.reviews.orderBy('at').keys() as Promise<number[]>,
    db.exams.toArray(),
    db.achievements.toArray(),
  ]);
  const map = new Map(have.map((a) => [a.id, a.at]));
  const now = Date.now();
  const fresh = [...earnedBadges(cards, times, exams)].filter((id) => !map.has(id));
  if (fresh.length) {
    await db.achievements.bulkPut(fresh.map((id) => ({ id, at: now })));
    for (const id of fresh) map.set(id, now);
  }
  return map;
}
