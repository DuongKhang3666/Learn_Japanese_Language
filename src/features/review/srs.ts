import { createEmptyCard, fsrs, generatorParameters, Rating, State, type Card, type FSRS, type Grade } from 'ts-fsrs';
import { db as defaultDb, type CardRow, type NihongoDB } from '../../db';
import { getSettings } from '../../store/settings';
import { DECK_BY_ID, cardTypeOf, deckItems, type LimitKey, type StudyItem } from '../decks/decks';

let cached: { r: number; s: FSRS } | null = null;
/** Bộ lập lịch FSRS theo mức ghi nhớ trong Cài đặt; có độ lệch ngẫu nhiên (fuzz) như Anki. */
export function scheduler(): FSRS {
  const r = getSettings().retention ?? 0.9;
  if (cached?.r !== r) cached = { r, s: fsrs(generatorParameters({ enable_fuzz: true, request_retention: r })) };
  return cached.s;
}

/** Quên từ ngần này lần thì coi là "từ hay quên". */
export const LEECH_LAPSES = 3;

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
  return rows.filter((c) => set.has(c.deck) && !c.suspended);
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
  return (await rateItem(item, correct ? Rating.Good : Rating.Again, now, db)).after;
}

/**
 * Đánh giá một thẻ theo 4 mức (1 Quên, 2 Khó, 3 Được, 4 Dễ).
 * Trả về thẻ trước (để Hoàn tác) và sau khi đánh giá.
 */
export async function rateItem(
  item: Pick<StudyItem, 'cardId' | 'deck' | 'kind'>,
  rating: Grade,
  now = new Date(),
  db: NihongoDB = defaultDb,
): Promise<{ before: CardRow | undefined; after: CardRow }> {
  const before = await db.cards.get(item.cardId);
  const card: Card = before?.fsrs ?? createEmptyCard(now);
  const next = scheduler().next(card, now, rating).card;
  const after: CardRow = {
    id: item.cardId,
    type: cardTypeOf(item as StudyItem),
    deck: item.deck,
    due: new Date(next.due).getTime(),
    introducedAt: before?.introducedAt ?? now.getTime(),
    fsrs: next,
    ...(before?.suspended ? { suspended: true } : {}),
  };
  await db.transaction('rw', db.cards, db.reviews, async () => {
    await db.cards.put(after);
    await db.reviews.add({ cardId: item.cardId, correct: rating > Rating.Again, rating, at: now.getTime(), stateBefore: card.state });
  });
  return { before, after };
}

/** Hoàn tác lần đánh giá vừa rồi: trả thẻ về như trước và xoá lượt ôn cuối của thẻ đó. */
export async function undoRating(cardId: string, before: CardRow | undefined, db: NihongoDB = defaultDb): Promise<void> {
  await db.transaction('rw', db.cards, db.reviews, async () => {
    if (before) await db.cards.put(before);
    else await db.cards.delete(cardId);
    const last = await db.reviews.where('cardId').equals(cardId).last();
    if (last?.id !== undefined) await db.reviews.delete(last.id);
  });
}

/** Khoảng ôn tiếp theo cho từng mức đánh giá (để hiện trên nút). */
export function previewIntervals(row: CardRow | undefined, now = new Date()): Record<Grade, number> {
  const card = row?.fsrs ?? createEmptyCard(now);
  const out = {} as Record<Grade, number>;
  for (const g of [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy] as Grade[])
    out[g] = new Date(scheduler().next(card, now, g).card.due).getTime() - now.getTime();
  return out;
}

/**
 * Một phiên ôn: lấy các thẻ đến hạn lâu nhất trước, rồi xáo thứ tự để không nhớ theo vị trí.
 * total là số thẻ đến hạn tất cả, để báo còn bao nhiêu sau phiên này.
 */
export async function dueCards(now = Date.now(), db: NihongoDB = defaultDb, limit = Infinity): Promise<{ rows: CardRow[]; total: number }> {
  const all = (await db.cards.where('due').belowOrEqual(now).toArray()).filter((c) => !c.suspended).sort((a, b) => a.due - b.due);
  const rows = all.slice(0, limit);
  for (let i = rows.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rows[i], rows[j]] = [rows[j], rows[i]];
  }
  return { rows, total: all.length };
}

/** Tìm lại nội dung học của các thẻ (theo bộ của thẻ). */
export async function resolveItems(rows: CardRow[]): Promise<Map<string, StudyItem>> {
  const out = new Map<string, StudyItem>();
  for (const deck of new Set(rows.map((r) => r.deck))) {
    const want = new Set(rows.filter((r) => r.deck === deck).map((r) => r.id));
    for (const it of await deckItems(deck)) if (want.has(it.cardId)) out.set(it.cardId, it);
  }
  return out;
}

/** Từ hay quên (quên từ 3 lần) và thẻ đang tạm ẩn. */
export async function leeches(db: NihongoDB = defaultDb): Promise<CardRow[]> {
  return (await db.cards.toArray())
    .filter((c) => c.fsrs.lapses >= LEECH_LAPSES || c.suspended)
    .sort((a, b) => b.fsrs.lapses - a.fsrs.lapses);
}

export const setSuspended = (id: string, suspended: boolean, db: NihongoDB = defaultDb) => db.cards.update(id, { suspended });
/** Đưa thẻ vào hàng ôn ngay và bỏ tạm ẩn. */
export const reviewNow = (id: string, db: NihongoDB = defaultDb) => db.cards.update(id, { due: Date.now(), suspended: false });

/** Tỉ lệ nhớ thực tế 30 ngày: lượt ôn thẻ đã ở trạng thái Ôn tập, bao nhiêu lượt không bấm "Quên". */
export async function actualRetention(now = Date.now(), db: NihongoDB = defaultDb): Promise<{ total: number; passed: number }> {
  const rows = (await db.reviews.where('at').aboveOrEqual(now - 30 * DAY).toArray()).filter((r) => r.stateBefore === State.Review);
  return { total: rows.length, passed: rows.filter((r) => r.rating > Rating.Again).length };
}

/** Lời khuyên theo tỉ lệ nhớ thực tế so với mức mong muốn. */
export function retentionAdvice(total: number, passed: number, targetPct: number): string {
  if (total < 30) return `Cần ít nhất 30 lượt ôn thẻ đã thuộc để đánh giá (hiện có ${total}). Mục tiêu: ${targetPct}%.`;
  const r = Math.floor((passed * 100) / total);
  return (
    `Tỉ lệ nhớ thực tế 30 ngày: ${r}% (mục tiêu ${targetPct}%). ` +
    (r < targetPct - 5
      ? 'Thấp hơn mục tiêu: nên giảm số mục mới mỗi ngày và ôn đều hơn.'
      : r > targetPct + 4
        ? 'Cao hơn mục tiêu: bạn có thể tăng số mục mới mỗi ngày.'
        : 'Đúng nhịp, cứ giữ như hiện tại.')
  );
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
