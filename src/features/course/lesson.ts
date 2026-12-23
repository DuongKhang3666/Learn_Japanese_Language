/** Các bước của một bài học và phần lưu chỗ đang học dở. */
export interface Step {
  k: 'learn' | 'quiz' | 'final';
  /** Vị trí mục trong bài. */
  i: number;
  retry?: boolean;
}

export interface LessonProgress {
  id: string;
  steps: Step[];
  pos: number;
  /** Kết quả lần đầu ở vòng cuối, theo cardId. */
  answers: Record<string, boolean>;
}

const GROUP = 5;

function mix(list: number[], rng: () => number): number[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Học từng nhóm khoảng 5 mục rồi luyện ngay nhóm đó; cuối bài kiểm tra tất cả. */
export function buildSteps(n: number, onlyFinal = false, rng: () => number = Math.random): Step[] {
  const all = Array.from({ length: n }, (_, i) => i);
  const out: Step[] = [];
  if (!onlyFinal) {
    const groups = Math.max(1, Math.round(n / GROUP));
    for (let g = 0; g < groups; g++) {
      const part = all.slice(Math.round((g * n) / groups), Math.round(((g + 1) * n) / groups));
      out.push(...part.map((i) => ({ k: 'learn' as const, i })), ...mix(part, rng).map((i) => ({ k: 'quiz' as const, i })));
    }
  }
  out.push(...mix(all, rng).map((i) => ({ k: 'final' as const, i })));
  return out;
}

const KEY = 'nihongo.lesson';

export function loadProgress(id: string): LessonProgress | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as LessonProgress | null;
    return p && p.id === id && p.pos > 0 && p.pos < p.steps.length ? p : null;
  } catch {
    return null;
  }
}
export const saveProgress = (p: LessonProgress) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* bộ nhớ đầy: bỏ qua, chỉ mất chỗ đang học dở */
  }
};
export const clearProgress = () => localStorage.removeItem(KEY);
