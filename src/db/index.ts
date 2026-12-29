import Dexie, { type EntityTable } from 'dexie';
import type { Card } from 'ts-fsrs';

export type CardType = 'kana' | 'word' | 'kanji' | 'grammar' | 'pitch';

/** Tất cả bảng dữ liệu người dùng (sao lưu, xoá). */
export const userTables = (db: NihongoDB) => [db.cards, db.reviews, db.edits, db.exams, db.speaking, db.achievements, db.lessons, db.flags, db.custom, db.scores];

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
  /** Tạm ẩn khỏi lịch ôn (từ hay quên). */
  suspended?: boolean;
}

export interface ReviewRow {
  id?: number;
  cardId: string;
  correct: boolean;
  rating: number;
  at: number;
  /** Trạng thái FSRS trước lượt ôn (0 mới, 1 đang học, 2 ôn tập, 3 học lại); dùng tính tỉ lệ nhớ. */
  stateBefore?: number;
}

/** Bài học trên lộ trình đã xong: "n5-3" (từ vựng), "kana-h-2" (bảng chữ). */
export interface LessonRow {
  id: string;
  completedAt: number;
  bestScore: number;
}

/** Cờ đánh dấu: "g:<id>" bài ngữ pháp đã học, "r:<id>" bài đọc đã xong, "wr:<chữ>" đã luyện viết. */
export interface FlagRow {
  id: string;
  at: number;
}

/**
 * Điểm cao nhất của một bài luyện cố định: "<công cụ>:<cấp>-<cách chia><nhóm>-<số bài>" (xem features/sets),
 * "ln:<id>" nghe đoạn văn, "vai:<id>" nhập vai, "noi:<id>" đề thi nói, "sai:<chủ điểm>-<số>" tìm chỗ sai, "nham:<id>" từ dễ nhầm.
 */
export interface ScoreRow {
  id: string;
  /** Phần trăm cao nhất. */
  best: number;
  /** Lần đầu đạt; chưa đạt thì là lần làm gần nhất. */
  at: number;
  /** Số lần đã làm. */
  n: number;
}

/** Từ của tôi: từ gặp ngoài đời, tự thêm. */
export interface CustomWordRow {
  id?: number;
  w: string;
  r: string;
  meaning: string;
  note: string;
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
  lessons: EntityTable<LessonRow, 'id'>;
  flags: EntityTable<FlagRow, 'id'>;
  custom: EntityTable<CustomWordRow, 'id'>;
  scores: EntityTable<ScoreRow, 'id'>;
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
  // v5 (v4.0): lộ trình, cờ đánh dấu, từ của tôi.
  db.version(5).stores({ lessons: 'id, completedAt', flags: 'id, at', custom: '++id, w' });
  // v6 (v6.0): điểm của các bài luyện cố định.
  db.version(6).stores({ scores: 'id, at' });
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
