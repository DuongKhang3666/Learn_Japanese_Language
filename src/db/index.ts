import Dexie, { type EntityTable } from 'dexie';
import type { Card } from 'ts-fsrs';

export type CardType = 'kana' | 'word' | 'kanji' | 'grammar' | 'pitch';

/**
 * Một thẻ ôn tập. id có tiền tố loại: "kana:h-ka", "word:<id>", "kanji:学", "grammar:<id>", "pitch:<id>".
 * deck: "kana-h", "kana-k", "vocab-n5", "kanji-n5", "grammar-n5", "pitch-n5"…
 */
export interface CardRow {
  id: string;
  type: CardType;
  deck: string;
  due: number;
  introducedAt: number;
  fsrs: Card;
}

export interface ReviewRow {
  id?: number;
  cardId: string;
  correct: boolean;
  rating: number;
  at: number;
}

/** Bản sửa nội dung của người dùng: "vi:word:<id>", "vi:kanji:学", "vi:grammar:<id>", "mn:あ"… */
export interface EditRow {
  id: string;
  value: string;
  at: number;
}

export interface ExamRow {
  id?: number;
  level: string;
  at: number;
  durationSec: number;
  sections: { name: string; correct: number; total: number }[];
}

export interface SpeakingRow {
  id?: number;
  at: number;
  text: string;
  mode: 'recognition' | 'shadowing';
  passed: boolean;
}

export interface AchievementRow {
  id: string;
  at: number;
}

export type NihongoDB = Dexie & {
  cards: EntityTable<CardRow, 'id'>;
  reviews: EntityTable<ReviewRow, 'id'>;
  edits: EntityTable<EditRow, 'id'>;
  exams: EntityTable<ExamRow, 'id'>;
  speaking: EntityTable<SpeakingRow, 'id'>;
  achievements: EntityTable<AchievementRow, 'id'>;
};

export function createDb(name = 'nihongo'): NihongoDB {
  const db = new Dexie(name) as NihongoDB;
  // v1 (MVP): chỉ có kana.
  db.version(1).stores({
    cards: 'id, due, type, introducedAt',
    reviews: '++id, cardId, at',
    edits: 'id',
  });
  // v2 (v1.0): thêm bộ học; thẻ kana cũ được gán bộ theo bảng chữ.
  db.version(2)
    .stores({ cards: 'id, due, type, deck, introducedAt' })
    .upgrade((tx) =>
      tx
        .table('cards')
        .toCollection()
        .modify((c: CardRow) => {
          c.deck ??= c.id.startsWith('kana:k-') ? 'kana-k' : 'kana-h';
        }),
    );
  // v3 (v2.0): kết quả thi thử.
  db.version(3).stores({ exams: '++id, level, at' });
  // v4 (v3.0): luyện nói, huy hiệu.
  db.version(4).stores({ speaking: '++id, at', achievements: 'id' });
  return db;
}

export const db = createDb();

/** Xin trình duyệt giữ dữ liệu lâu dài (quan trọng với Safari trên iPhone). */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

export const kanaCardId = (kanaId: string) => `kana:${kanaId}`;
export const kanaIdOf = (cardId: string) => cardId.replace(/^kana:/, '');
