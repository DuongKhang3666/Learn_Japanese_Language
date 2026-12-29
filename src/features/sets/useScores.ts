import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { LEVELS, type Level } from '../../data/content';
import { db } from '../../db';

/** Điểm cao nhất của mọi bài có id bắt đầu bằng tiền tố. */
export function useScores(prefix: string): Map<string, number> | undefined {
  return useLiveQuery(async () => new Map((await db.scores.where('id').startsWith(prefix).toArray()).map((s) => [s.id, s.best])), [prefix]);
}

/** Cấp đang chọn, nhớ chung cho mọi màn hình luyện tập. */
export function useLevel(): [Level, (lv: Level) => void] {
  const [level, set] = useState<Level>(() => {
    const v = localStorage.getItem('nihongo.libLevel') as Level;
    return LEVELS.includes(v) ? v : 'n5';
  });
  return [
    level,
    (lv) => {
      localStorage.setItem('nihongo.libLevel', lv);
      set(lv);
    },
  ];
}

const seen = new Map<string, boolean>();
/** true khi mục vừa chuyển sang đã xong kể từ lần nhìn trước, để dấu tích nảy lên một lần. */
export function useJustDone(id: string, done: boolean): boolean {
  const [just] = useState(() => done && seen.get(id) === false);
  seen.set(id, done);
  return just;
}
