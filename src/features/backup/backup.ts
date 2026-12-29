import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { db as defaultDb, userTables, type AchievementRow, type CardRow, type CustomWordRow, type EditRow, type ExamRow, type FlagRow, type LessonRow, type NihongoDB, type ReviewRow, type ScoreRow, type SpeakingRow } from '../../db';
import { isNative } from '../../lib/platform';
import { settingsSnapshot, useSettings, type Settings } from '../../store/settings';

/**
 * Định dạng file sao lưu:
 *  1 (MVP): cards, reviews, edits · 2 (v1): thẻ có deck · 3 (v2): exams · 4 (v3): speaking, achievements
 *  5 (v4): lessons, flags, custom · 6 (v6): scores.
 * Bản mới luôn đọc được file cũ.
 */
export const BACKUP_FORMAT = 6;

export interface BackupFile {
  app: 'nihongo';
  format: number;
  exportedAt: string;
  settings: Settings;
  cards: CardRow[];
  reviews: ReviewRow[];
  edits: EditRow[];
  exams?: ExamRow[];
  speaking?: SpeakingRow[];
  achievements?: AchievementRow[];
  lessons?: LessonRow[];
  flags?: FlagRow[];
  custom?: CustomWordRow[];
  scores?: ScoreRow[];
}

export async function exportBackup(db: NihongoDB = defaultDb, settings: Settings = settingsSnapshot()): Promise<BackupFile> {
  return {
    app: 'nihongo',
    format: BACKUP_FORMAT,
    exportedAt: new Date().toISOString(),
    settings,
    cards: await db.cards.toArray(),
    reviews: await db.reviews.toArray(),
    edits: await db.edits.toArray(),
    exams: await db.exams.toArray(),
    speaking: await db.speaking.toArray(),
    achievements: await db.achievements.toArray(),
    lessons: await db.lessons.toArray(),
    flags: await db.flags.toArray(),
    custom: await db.custom.toArray(),
    scores: await db.scores.toArray(),
  };
}

/** Khôi phục: kiểm tra định dạng, ghi đè toàn bộ tiến độ. Ngày tháng trong JSON được đổi lại thành Date. */
export async function importBackup(json: string, db: NihongoDB = defaultDb): Promise<{ cards: number; reviews: number; settings?: Settings }> {
  const data = JSON.parse(json) as Partial<BackupFile>;
  if (data.app !== 'nihongo' || typeof data.format !== 'number' || !Array.isArray(data.cards)) {
    throw new Error('File này không phải bản sao lưu của Nihongo.');
  }
  if (data.format > BACKUP_FORMAT) {
    throw new Error('Bản sao lưu được tạo bởi phiên bản app mới hơn. Hãy cập nhật app trước.');
  }
  const cards: CardRow[] = data.cards.map((c) => ({
    ...c,
    // Định dạng 1 chưa có deck.
    deck: c.deck ?? (c.id.startsWith('kana:k-') ? 'kana-k' : 'kana-h'),
    fsrs: {
      ...c.fsrs,
      due: new Date(c.fsrs.due),
      last_review: c.fsrs.last_review ? new Date(c.fsrs.last_review) : undefined,
    },
  }));
  const tables = userTables(db);
  await db.transaction('rw', tables, async () => {
    await Promise.all(tables.map((t) => t.clear()));
    await db.cards.bulkPut(cards);
    await db.lessons.bulkPut(data.lessons ?? []);
    await db.flags.bulkPut(data.flags ?? []);
    await db.custom.bulkPut(data.custom ?? []);
    await db.scores.bulkPut(data.scores ?? []);
    await db.reviews.bulkPut(data.reviews ?? []);
    await db.edits.bulkPut(data.edits ?? []);
    await db.exams.bulkPut(data.exams ?? []);
    await db.speaking.bulkPut(data.speaking ?? []);
    await db.achievements.bulkPut(data.achievements ?? []);
  });
  return { cards: cards.length, reviews: data.reviews?.length ?? 0, settings: data.settings };
}

export async function downloadBackup(): Promise<void> {
  const json = JSON.stringify(await exportBackup());
  const name = `nihongo-backup-${new Date().toISOString().slice(0, 10)}.json`;
  if (isNative) {
    // Android: ghi file tạm rồi mở bảng Chia sẻ (lưu vào Google Drive, gửi qua Zalo…).
    const { uri } = await Filesystem.writeFile({ path: name, data: json, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: 'Sao lưu Nihongo', files: [uri] });
  } else {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  useSettings.getState().update({ lastBackupAt: Date.now() });
}

export async function restoreFromFile(file: File): Promise<{ cards: number; reviews: number }> {
  const result = await importBackup(await file.text());
  if (result.settings) {
    const s = { ...result.settings } as Partial<Settings> & { scripts?: string };
    delete s.lastBackupAt;
    if (!s.decks) s.decks = s.scripts === 'katakana' ? ['kana-k'] : s.scripts === 'both' ? ['kana-h', 'kana-k'] : ['kana-h'];
    delete s.scripts;
    useSettings.getState().update(s);
  }
  return result;
}

export async function resetAll(db: NihongoDB = defaultDb): Promise<void> {
  const tables = userTables(db);
  await db.transaction('rw', tables, async () => {
    await Promise.all(tables.map((t) => t.clear()));
  });
}
