import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type CardRow } from '../../db';
import { DECKS, deckItems } from '../decks/decks';
import { computeStreak, masteryOf, startOfDay, type Mastery } from './srs';

export interface DeckStats {
  known: number;
  learning: number;
  due: number;
}

export interface Progress {
  perDeck: Map<string, DeckStats>;
  newToday: number;
  nextDue: number | null;
  streak: number;
}

/** Thống kê thẻ theo bộ, tự cập nhật khi cơ sở dữ liệu thay đổi. */
export function useProgress(): Progress | undefined {
  return useLiveQuery(async () => {
    const now = Date.now();
    const cards = await db.cards.toArray();
    const reviewTimes = (await db.reviews.orderBy('at').keys()) as number[];
    const perDeck = new Map<string, DeckStats>();
    let nextDue: number | null = null;
    let newToday = 0;
    const today = startOfDay(now);
    for (const c of cards) {
      const s = perDeck.get(c.deck) ?? { known: 0, learning: 0, due: 0 };
      const m = masteryOf(c);
      if (m === 'known') s.known++;
      else s.learning++;
      if (c.due <= now) s.due++;
      else if (nextDue === null || c.due < nextDue) nextDue = c.due;
      if (c.introducedAt >= today) newToday++;
      perDeck.set(c.deck, s);
    }
    return { perDeck, newToday, nextDue, streak: computeStreak(reviewTimes, now) };
  }, []);
}

/** Tổng số mục của mỗi bộ (cần tải dữ liệu cấp). */
export function useDeckTotals(deckIds: string[]): Map<string, number> {
  const [totals, setTotals] = useState(new Map<string, number>());
  const key = deckIds.join(',');
  useEffect(() => {
    let alive = true;
    void Promise.all(deckIds.map(async (d) => [d, (await deckItems(d)).length] as const))
      .then((list) => alive && setTotals(new Map(list)))
      .catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return totals;
}

export const ALL_DECK_IDS = DECKS.map((d) => d.id);

/** Mức thuộc của mọi thẻ, dùng để tô màu bảng chữ và danh sách. */
export function useMasteryMap(): Map<string, { mastery: Mastery; row: CardRow }> | undefined {
  return useLiveQuery(async () => {
    const rows = await db.cards.toArray();
    return new Map(rows.map((row) => [row.id, { mastery: masteryOf(row), row }]));
  }, []);
}
