import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type QuizMode = 'mixed' | 'choice' | 'typing';
/** Chiều hỏi khi ôn thẻ: chữ Nhật → nghĩa, nghĩa → chữ Nhật, nghe → nghĩa, hoặc trộn. */
export type ReviewDirection = 'jp' | 'vi' | 'listen' | 'mixed';
export type Theme = 'system' | 'light' | 'dark';
/** Kiểu nền tối: bảng đen xanh lục hoặc đen tuyền. */
export type DarkStyle = 'board' | 'black';

export interface Settings {
  /** Các bộ học đang bật (xem features/decks). */
  decks: string[];
  /** Chữ kana mới mỗi ngày. */
  newPerDay: number;
  newWords: number;
  newKanji: number;
  newGrammar: number;
  quizMode: QuizMode;
  speechRate: number;
  autoSpeak: boolean;
  furigana: boolean;
  lastBackupAt: number | null;
  /** "HH:MM" hoặc null; chỉ dùng trên Android. */
  reminderTime: string | null;
  /** Mức ghi nhớ mong muốn của FSRS (0.80–0.97). */
  retention: number;
  reviewDirection: ReviewDirection;
  /** Số thẻ mỗi phiên ôn. */
  reviewBatch: number;
  /** Gõ cách đọc trước khi lật thẻ. */
  typeBeforeFlip: boolean;
  /** Tên giọng đọc (web); rỗng = tự chọn. */
  voice: string;
  /** Nghe từ bằng giọng người thu sẵn, không có thì mới dùng giọng máy. */
  humanVoice: boolean;
  /** Tô mora cao, thấp ngay trên cách đọc. */
  pitchColor: boolean;
  theme: Theme;
  darkStyle: DarkStyle;
  /** Tắt bớt hiệu ứng chuyển động (máy bật sẵn thì cũng tắt). */
  reduceMotion: boolean;
  /** Đã qua màn hình chào lần đầu. */
  onboarded: boolean;
  /** Hoãn nhắc sao lưu tới thời điểm này. */
  backupSnoozeUntil: number;
  installHintDismissed: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  decks: ['kana-h'],
  newPerDay: 10,
  newWords: 10,
  newKanji: 5,
  newGrammar: 2,
  quizMode: 'mixed',
  speechRate: 0.8,
  autoSpeak: true,
  furigana: true,
  lastBackupAt: null,
  reminderTime: null,
  retention: 0.9,
  reviewDirection: 'mixed',
  reviewBatch: 30,
  typeBeforeFlip: false,
  voice: '',
  humanVoice: true,
  pitchColor: true,
  theme: 'system',
  darkStyle: 'board',
  reduceMotion: false,
  onboarded: false,
  backupSnoozeUntil: 0,
  installHintDismissed: false,
};

interface SettingsStore extends Settings {
  update: (patch: Partial<Settings>) => void;
  toggleDeck: (id: string) => void;
}

export const useSettings = create<SettingsStore>()(
  persist(
    (set, get) => ({
      ...DEFAULT_SETTINGS,
      update: (patch) => set(patch),
      toggleDeck: (id) => {
        const decks = get().decks;
        set({ decks: decks.includes(id) ? decks.filter((d) => d !== id) : [...decks, id] });
      },
    }),
    {
      name: 'nihongo.settings',
      version: 4,
      // MVP lưu bảng chữ bằng "scripts".
      migrate: (old, version) => {
        const s = { ...((old ?? {}) as Record<string, unknown>) } as Partial<Settings> & { scripts?: string };
        if (version < 2) {
          s.decks = s.scripts === 'katakana' ? ['kana-k'] : s.scripts === 'both' ? ['kana-h', 'kana-k'] : ['kana-h'];
          delete s.scripts;
        }
        // Người dùng bản cũ đã học rồi, không cần màn hình chào.
        if (version < 3) s.onboarded = true;
        return { ...DEFAULT_SETTINGS, ...s } as SettingsStore;
      },
    },
  ),
);

export const getSettings = (): Settings => useSettings.getState();

export function settingsSnapshot(): Settings {
  const { update: _u, toggleDeck: _t, ...rest } = useSettings.getState();
  void _u;
  void _t;
  return rest;
}

export function limitsOf(s: Settings) {
  return { kana: s.newPerDay, word: s.newWords, kanji: s.newKanji, grammar: s.newGrammar, pitch: s.newWords };
}
