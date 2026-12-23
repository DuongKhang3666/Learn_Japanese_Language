import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface Visit {
  /** Trang chi tiết của từ. */
  to: string;
  word: string;
  reading: string;
  meaning: string;
  level?: string;
}

const MAX = 30;

/** Các từ đã mở từ từ điển, mới nhất đứng đầu. Lưu trên máy. */
export const useHistory = create<{ list: Visit[]; add: (v: Visit) => void; clear: () => void }>()(
  persist(
    (set, get) => ({
      list: [],
      add: (v) => set({ list: [v, ...get().list.filter((x) => x.to !== v.to)].slice(0, MAX) }),
      clear: () => set({ list: [] }),
    }),
    { name: 'nihongo-dict-history' },
  ),
);
