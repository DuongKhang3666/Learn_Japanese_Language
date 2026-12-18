import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type QuizMode = 'mixed' | 'choice' | 'typing';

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
      version: 2,
      // MVP lưu bảng chữ bằng "scripts".
      migrate: (old, version) => {
        const s = { ...((old ?? {}) as Record<string, unknown>) } as Partial<Settings> & { scripts?: string };
        if (version < 2) {
          s.decks = s.scripts === 'katakana' ? ['kana-k'] : s.scripts === 'both' ? ['kana-h', 'kana-k'] : ['kana-h'];
          delete s.scripts;
        }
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
