import { createEmptyCard, fsrs, generatorParameters, Rating, State, type Card } from 'ts-fsrs';
import { db as defaultDb, type CardRow, type NihongoDB } from '../../db';
import { DECK_BY_ID, cardTypeOf, deckItems, type LimitKey, type StudyItem } from '../decks/decks';

const scheduler = fsrs(generatorParameters({ enable_fuzz: true, request_retention: 0.9 }));

export const MAX_REVIEWS_PER_SESSION = 80;
const DAY = 86_400_000;

export type Limits = Record<LimitKey, number>;

export function startOfDay(t = Date.now()): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

const limitKeyOfDeck = (deckId: string): LimitKey => {
  const kind = DECK_BY_ID.get(deckId)?.kind ?? 'kana';
  return kind === 'vocab' ? 'word' : kind;
};

export async function getDueCards(decks: string[], now = Date.now(), db: NihongoDB = defaultDb): Promise<CardRow[]> {
  const set = new Set(decks);
  const rows = await db.cards.where('due').belowOrEqual(now).toArray();
  return rows.filter((c) => set.has(c.deck));
}

/** Số mục mới đã giới thiệu hôm nay, theo loại giới hạn. */
export async function countNewToday(now = Date.now(), db: NihongoDB = defaultDb): Promise<Record<LimitKey, number>> {
  const rows = await db.cards.where('introducedAt').aboveOrEqual(startOfDay(now)).toArray();
  const out: Record<LimitKey, number> = { kana: 0, word: 0, kanji: 0, grammar: 0, pitch: 0 };
  for (const r of rows) out[limitKeyOfDeck(r.deck)]++;
  return out;
}

export interface SessionItem {
  item: StudyItem;
  isNew: boolean;
}

/** Phiên học: thẻ đến hạn trước (sắp theo hạn), rồi mục mới theo giới hạn từng loại. */
export async function buildSession(
  decks: string[],
  limits: Limits,
  now = Date.now(),
  db: NihongoDB = defaultDb,
): Promise<SessionItem[]> {
  const itemsByDeck = new Map<string, StudyItem[]>();
  for (const d of decks) itemsByDeck.set(d, await deckItems(d));
  const byCard = new Map<string, StudyItem>();
  for (const list of itemsByDeck.values()) for (const it of list) byCard.set(it.cardId, it);

  const due = (await getDueCards(decks, now, db)).sort((a, b) => a.due - b.due).slice(0, MAX_REVIEWS_PER_SESSION);
  const known = new Set((await db.cards.toCollection().primaryKeys()).map(String));
  const used = await countNewToday(now, db);
  const left: Record<LimitKey, number> = { ...limits };
  for (const k of Object.keys(left) as LimitKey[]) left[k] = Math.max(0, left[k] - used[k]);

  const fresh: StudyItem[] = [];
  for (const d of decks) {
    const key = limitKeyOfDeck(d);
    for (const it of itemsByDeck.get(d) ?? []) {
      if (left[key] <= 0) break;
      if (known.has(it.cardId)) continue;
      fresh.push(it);
      left[key]--;
    }
  }

  return [
    ...due.flatMap((c) => {
      const item = byCard.get(c.id);
      return item ? [{ item, isNew: false }] : [];
    }),
    ...fresh.map((item) => ({ item, isNew: true })),
  ];
}

/** Ghi một câu trả lời: đúng → Good, sai → Again; FSRS tính hạn ôn mới. */
export async function recordAnswer(item: StudyItem, correct: boolean, now = new Date(), db: NihongoDB = defaultDb): Promise<CardRow> {
  const existing = await db.cards.get(item.cardId);
  const card: Card = existing?.fsrs ?? createEmptyCard(now);
  const rating = correct ? Rating.Good : Rating.Again;
  const next = scheduler.next(card, now, rating).card;
  const row: CardRow = {
    id: item.cardId,
    type: cardTypeOf(item),
    deck: item.deck,
    due: new Date(next.due).getTime(),
    introducedAt: existing?.introducedAt ?? now.getTime(),
    fsrs: next,
  };
  await db.transaction('rw', db.cards, db.reviews, async () => {
    await db.cards.put(row);
    await db.reviews.add({ cardId: item.cardId, correct, rating, at: now.getTime() });
  });
  return row;
}

/** Thêm một mục vào ôn tập ngay (từ bài đọc, từ điển, câu sai khi thi thử). Trả về false nếu đã có. */
export async function addToReview(item: StudyItem, now = Date.now(), db: NihongoDB = defaultDb): Promise<boolean> {
  if (await db.cards.get(item.cardId)) {
    await db.cards.update(item.cardId, { due: now });
    return false;
  }
  const card = createEmptyCard(new Date(now));
  await db.cards.put({ id: item.cardId, type: cardTypeOf(item), deck: item.deck, due: now, introducedAt: now, fsrs: card });
  return true;
}

export type Mastery = 'new' | 'learning' | 'known';

/** "Đã thuộc" = trạng thái Review và độ ổn định ≥ 3 ngày. */
export function masteryOf(row: CardRow | undefined): Mastery {
  if (!row) return 'new';
  return row.fsrs.state === State.Review && row.fsrs.stability >= 3 ? 'known' : 'learning';
}

const daysSet = (times: number[]) => new Set(times.map((t) => startOfDay(t)));
const prevDay = (d: number) => startOfDay(d - DAY / 2);

/** Số ngày học liên tiếp tính tới hôm nay (hoặc hôm qua nếu hôm nay chưa học). */
export function computeStreak(reviewTimes: number[], now = Date.now()): number {
  const days = daysSet(reviewTimes);
  let cursor = startOfDay(now);
  if (!days.has(cursor)) cursor = prevDay(cursor);
  let streak = 0;
  while (days.has(cursor)) {
    streak++;
    cursor = prevDay(cursor);
  }
  return streak;
}

/** Chuỗi ngày dài nhất từng đạt (cho huy hiệu). */
export function longestStreak(reviewTimes: number[]): number {
  const days = [...daysSet(reviewTimes)].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  let prev = -1;
  for (const d of days) {
    run = prev >= 0 && prevDay(d) === prev ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}
