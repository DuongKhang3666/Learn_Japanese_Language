import type { IconName } from '../../components/Icon';
import { HIRAGANA, KATAKANA } from '../../data/kana';
import { LEVELS } from '../../data/content';
import { db as defaultDb, type CardRow, type ExamRow, type FlagRow, type LessonRow, type NihongoDB, type ScoreRow } from '../../db';
import { PASS } from '../sets/sets';
import { computeStreak, longestStreak, masteryOf, startOfDay } from '../review/srs';

/** Điểm XP: tính từ dữ liệu đã có, không lưu riêng. */
export const XP = { review: 2, lesson: 20, grammar: 15, reading: 25, dialogue: 25, set: 10 };

/** XP cần để đạt cấp n: 0, 100, 300, 600, 1000… */
export const xpForLevel = (n: number) => 50 * n * (n - 1);

export function levelOfXp(xp: number): number {
  let l = 1;
  while (xpForLevel(l + 1) <= xp) l++;
  return l;
}

export const titleOfLevel = (l: number) =>
  l < 5 ? '初心者 · Người mới' : l < 10 ? '見習い · Học việc' : l < 20 ? '学者 · Học giả' : l < 35 ? '達人 · Cao thủ' : '師範 · Bậc thầy';

export interface XpInfo {
  total: number;
  today: number;
  level: number;
  title: string;
  into: number;
  size: number;
}

export function xpOf(reviewTimes: number[], lessons: LessonRow[], flags: FlagRow[], scores: ScoreRow[] = [], now = Date.now()): XpInfo {
  const t0 = startOfDay(now);
  const g = flags.filter((f) => f.id.startsWith('g:'));
  const r = flags.filter((f) => f.id.startsWith('r:'));
  const d = flags.filter((f) => f.id.startsWith('d:'));
  const passed = scores.filter((s) => s.best >= PASS);
  const sum = (rev: number, les: number, gr: number, rd: number, dl: number, st: number) => rev * XP.review + les * XP.lesson + gr * XP.grammar + rd * XP.reading + dl * XP.dialogue + st * XP.set;
  const total = sum(reviewTimes.length, lessons.length, g.length, r.length, d.length, passed.length);
  const today = sum(
    reviewTimes.filter((t) => t >= t0).length,
    lessons.filter((l) => l.completedAt >= t0).length,
    g.filter((f) => f.at >= t0).length,
    r.filter((f) => f.at >= t0).length,
    d.filter((f) => f.at >= t0).length,
    passed.filter((s) => s.at >= t0).length,
  );
  const level = levelOfXp(total);
  return { total, today, level, title: titleOfLevel(level), into: total - xpForLevel(level), size: xpForLevel(level + 1) - xpForLevel(level) };
}

export interface Badge {
  id: string;
  icon: IconName;
  title: string;
  /** Tiến độ hiện tại / mục tiêu. */
  value: number;
  goal: number;
}

/** Điểm đạt khi thi thử (phần trăm). */
export const EXAM_PASS = 60;
export const examPct = (e: ExamRow) => {
  const c = e.sections.reduce((n, s) => n + s.correct, 0);
  const t = e.sections.reduce((n, s) => n + s.total, 0);
  return t ? Math.round((c / t) * 100) : 0;
};

export interface BadgeInput {
  cards: CardRow[];
  reviewTimes: number[];
  exams: ExamRow[];
  flags: FlagRow[];
  now?: number;
}

/** Các huy hiệu mốc, tính lại từ dữ liệu (mốc cũ hiện ngay sau khi cập nhật app). */
export function badgesOf({ cards, reviewTimes, exams, flags, now = Date.now() }: BadgeInput): Badge[] {
  const known = new Set(cards.filter((c) => masteryOf(c) === 'known').map((c) => c.id));
  const words = cards.filter((c) => c.type === 'word').length;
  const knownWords = cards.filter((c) => c.type === 'word' && known.has(c.id)).length;
  const kanjiKnown = cards.filter((c) => c.type === 'kanji' && known.has(c.id)).length;
  const streak = Math.max(computeStreak(reviewTimes, now), longestStreak(reviewTimes));
  const grammar = flags.filter((f) => f.id.startsWith('g:')).length;
  const readings = flags.filter((f) => f.id.startsWith('r:')).length;
  const dialogues = flags.filter((f) => f.id.startsWith('d:')).length;
  const hira = HIRAGANA.filter((k) => known.has(`kana:${k.id}`)).length;
  const kata = KATAKANA.filter((k) => known.has(`kana:${k.id}`)).length;
  const passed = new Set(exams.filter((e) => examPct(e) >= EXAM_PASS).map((e) => e.level));
  return [
    ...[10, 100, 500, 1000, 2500, 5000].map((g) => ({ id: `words-${g}`, icon: 'cards' as const, title: `Học ${g} từ`, value: words, goal: g })),
    ...[100, 1000, 3000].map((g) => ({ id: `known-${g}`, icon: 'brain' as const, title: `Thuộc ${g} từ`, value: knownWords, goal: g })),
    ...[3, 7, 30, 100, 365].map((g) => ({ id: `streak-${g}`, icon: 'flame' as const, title: `${g} ngày liên tiếp`, value: streak, goal: g })),
    { id: 'hiragana', icon: 'medal' as const, title: 'Thuộc Hiragana', value: hira, goal: HIRAGANA.length },
    { id: 'katakana', icon: 'medal' as const, title: 'Thuộc Katakana', value: kata, goal: KATAKANA.length },
    ...[100, 500, 1000].map((g) => ({ id: `kanji-${g}`, icon: 'pen' as const, title: `Thuộc ${g} kanji`, value: kanjiKnown, goal: g })),
    ...[10, 50, 200].map((g) => ({ id: `grammar-${g}`, icon: 'note' as const, title: `${g} bài ngữ pháp`, value: grammar, goal: g })),
    ...[5, 10, 15, 50, 150, 300].map((g) => ({ id: `reading-${g}`, icon: 'book' as const, title: `${g} bài đọc`, value: readings, goal: g })),
    ...[5, 25, 60].map((g) => ({ id: `dialogue-${g}`, icon: 'chat' as const, title: `${g} hội thoại`, value: dialogues, goal: g })),
    ...LEVELS.map((lv) => ({ id: `exam-${lv}`, icon: 'trophy' as const, title: `Đậu thi thử ${lv.toUpperCase()}`, value: passed.has(lv) ? 1 : 0, goal: 1 })),
  ];
}

/** Ghi các huy hiệu mới đạt vào bảng achievements (giữ ngày đạt), trả về id → ngày đạt. */
export async function syncAchievements(db: NihongoDB = defaultDb): Promise<{ badges: Badge[]; earned: Map<string, number> }> {
  const [cards, reviewTimes, exams, flags, have] = await Promise.all([
    db.cards.toArray(),
    db.reviews.orderBy('at').keys() as Promise<number[]>,
    db.exams.toArray(),
    db.flags.toArray(),
    db.achievements.toArray(),
  ]);
  const badges = badgesOf({ cards, reviewTimes, exams, flags });
  const earned = new Map(have.map((a) => [a.id, a.at]));
  const now = Date.now();
  const fresh = badges.filter((b) => b.value >= b.goal && !earned.has(b.id)).map((b) => b.id);
  if (fresh.length) {
    await db.achievements.bulkPut(fresh.map((id) => ({ id, at: now })));
    for (const id of fresh) earned.set(id, now);
  }
  return { badges, earned };
}
