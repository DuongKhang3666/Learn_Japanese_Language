import type { Dialogue, LevelData, Level, Reading, Word } from '../../data/content';
import type { StudyItem } from '../decks/decks';
import { grammarCores, wordMeaning } from '../quiz/questions';
import { readingDecoys, wordDecoys } from '../quiz/decoys';
import { shuffle, type Rng } from '../quiz/quiz';

export interface ExamQuestion {
  section: number;
  kind: string;
  prompt: string;
  jp?: boolean;
  audio?: string;
  passageId?: string;
  /** Hội thoại phát trong phần nghe. */
  dialogueId?: string;
  options: string[];
  optionsJp?: boolean;
  answer: number;
  explain: string;
  item?: StudyItem;
}

export interface Exam {
  level: Level;
  sections: { name: string; minutes: number }[];
  questions: ExamQuestion[];
  passages: Reading[];
  dialogues: Dialogue[];
}

export type ExamSize = 'short' | 'full';
/** Số câu từng dạng. Bản đầy đủ gần với số câu của đề thật. */
const SIZE: Record<ExamSize, { read: number; write: number; context: number; grammar: number; passages: number; listen: number; talks: number }> = {
  short: { read: 5, write: 5, context: 5, grammar: 8, passages: 1, listen: 4, talks: 1 },
  full: { read: 10, write: 8, context: 14, grammar: 18, passages: 5, listen: 10, talks: 5 },
};

/** Thời gian (phút) theo cấu trúc đề JLPT chính thức: từ vựng / ngữ pháp + đọc / nghe. N2, N1 gộp phần đầu. */
export const JLPT_MINUTES: Record<Level, [number, number, number]> = {
  n5: [20, 40, 30],
  n4: [25, 55, 35],
  n3: [30, 70, 40],
  n2: [0, 105, 50],
  n1: [0, 110, 55],
};

const hasKanji = (s: string) => /[一-鿿]/.test(s);

function choices(correct: string, pool: string[], rng: Rng): { options: string[]; answer: number } {
  const others = shuffle([...new Set(pool.filter((p) => p && p !== correct))], rng).slice(0, 3);
  const options = shuffle([correct, ...others], rng);
  return { options, answer: options.indexOf(correct) };
}

/**
 * Sinh đề thi thử từ dữ liệu sẵn có (không dùng đề chính thức):
 *  1. Từ vựng: đọc kanji, cách viết, chọn từ hợp ngữ cảnh.
 *  2. Ngữ pháp và đọc hiểu: điền mẫu ngữ pháp, các bài đọc của cấp.
 *  3. Nghe: nghe câu chọn nghĩa, nghe hội thoại trả lời câu hỏi.
 * Bản rút gọn chia thời gian theo tỉ lệ đề thật; bản đầy đủ dùng đúng thời gian đề thật.
 */
export function generateExam(level: Level, data: LevelData, readings: Reading[], talks: Dialogue[] = [], size: ExamSize = 'short', rng: Rng = Math.random): Exam {
  const N = SIZE[size];
  const qs: ExamQuestion[] = [];
  const kanjiWords = data.vocab.filter((w) => hasKanji(w.w) && w.w !== w.r);
  const wItem = (w: Word): StudyItem => ({ kind: 'word', cardId: `word:${w.id}`, deck: `vocab-${level}`, level, word: w });

  // 1a. Đọc kanji
  for (const w of shuffle(kanjiWords, rng).slice(0, N.read)) {
    const c = choices(w.r, readingDecoys(w, kanjiWords, rng), rng);
    qs.push({ section: 0, kind: 'Cách đọc', prompt: `「${w.w}」 đọc là gì?`, jp: true, ...c, optionsJp: true, explain: `${w.w}（${w.r}）: ${wordMeaning(w)}`, item: wItem(w) });
  }
  // 1b. Cách viết
  for (const w of shuffle(kanjiWords, rng).slice(0, N.write)) {
    const c = choices(w.w, wordDecoys(w, kanjiWords, 3, rng).map((x) => x.w), rng);
    if (c.options.length < 2) continue;
    qs.push({ section: 0, kind: 'Cách viết', prompt: `「${w.r}」 viết bằng chữ Hán thế nào?`, jp: true, ...c, optionsJp: true, explain: `${w.w}（${w.r}）: ${wordMeaning(w)}`, item: wItem(w) });
  }
  // 1c. Ngữ cảnh
  const withEx = shuffle(data.vocab.filter((w) => w.ex.some((e) => e.ja.includes(w.w))), rng).slice(0, N.context);
  for (const w of withEx) {
    const ex = w.ex.find((e) => e.ja.includes(w.w))!;
    const c = choices(w.w, wordDecoys(w, data.vocab.filter((x) => x.pos[0] === w.pos[0]), 3, rng).map((x) => x.w), rng);
    if (c.options.length < 2) continue;
    qs.push({ section: 0, kind: 'Ngữ cảnh', prompt: ex.ja.replace(w.w, '（　　）'), jp: true, ...c, optionsJp: true, explain: `${ex.ja} — ${ex.vi ?? ex.en}`, item: wItem(w) });
  }

  // 2a. Ngữ pháp
  const gram = shuffle(data.grammar, rng);
  let gCount = 0;
  for (const g of gram) {
    if (gCount >= N.grammar) break;
    const ex = g.ex.find((e) => grammarCores(g.p).some((c) => e.ja.includes(c)));
    if (!ex) continue;
    const core = grammarCores(g.p).filter((c) => ex.ja.includes(c)).sort((a, b) => b.length - a.length)[0];
    const pool = gram.filter((o) => o.id !== g.id).map((o) => grammarCores(o.p)[0]).filter((x) => x && !ex.ja.includes(x));
    const c = choices(core, pool, rng);
    qs.push({
      section: 1,
      kind: 'Ngữ pháp',
      prompt: ex.ja.replace(core, '（　　）'),
      jp: true,
      ...c,
      optionsJp: true,
      explain: `${g.p}: ${g.vi ?? g.en} — ${ex.ja}`,
      item: { kind: 'grammar', cardId: `grammar:${g.id}`, deck: `grammar-${level}`, level, grammar: g },
    });
    gCount++;
  }
  // 2b. Đọc hiểu
  const passages = shuffle(readings.filter((r) => r.level === level), rng).slice(0, N.passages);
  for (const r of passages)
    for (const rq of r.questions)
      qs.push({ section: 1, kind: 'Đọc hiểu', prompt: rq.q, passageId: r.id, options: rq.options, answer: rq.answer, explain: r.vi });

  // 3. Nghe
  const listen = shuffle(data.vocab.filter((w) => w.ex[0] && (w.ex[0].vi || w.ex[0].en)), rng).slice(0, N.listen);
  for (const w of listen) {
    const ex = w.ex[0];
    const tr = (x: Word) => x.ex[0]?.vi ?? x.ex[0]?.en ?? '';
    const c = choices(tr(w), shuffle(data.vocab, rng).slice(0, 20).map(tr), rng);
    qs.push({ section: 2, kind: 'Nghe', prompt: 'Nghe câu và chọn nghĩa đúng', audio: ex.ja, ...c, explain: `${ex.ja} — ${tr(w)}`, item: wItem(w) });
  }

  const dialogues = shuffle(talks.filter((d) => d.level === level), rng).slice(0, N.talks);
  for (const d of dialogues)
    for (const dq of d.questions)
      qs.push({ section: 2, kind: 'Nghe hội thoại', prompt: dq.q, dialogueId: d.id, options: dq.options, answer: dq.answer, explain: d.lines.map((l) => `${l.s}：${l.ja}`).join(' ') });

  const [m1, m2, m3] = JLPT_MINUTES[level];
  const counts = [0, 1, 2].map((s) => qs.filter((q) => q.section === s).length);
  // Đề thật có ~30–35 câu mỗi phần; rút gọn thời gian theo số câu.
  const scale = (m: number, n: number, real: number) => (size === 'full' ? m : Math.max(3, Math.round((m * n) / real)));
  const sections =
    m1 > 0
      ? [
          { name: 'Từ vựng', minutes: scale(m1, counts[0], 33) },
          { name: 'Ngữ pháp · Đọc hiểu', minutes: scale(m2, counts[1], 32) },
          { name: 'Nghe', minutes: scale(m3, counts[2], 24) },
        ]
      : [
          { name: 'Từ vựng · Ngữ pháp · Đọc hiểu', minutes: scale(m2, counts[0] + counts[1], 70) },
          { name: 'Nghe', minutes: scale(m3, counts[2], 32) },
        ];
  if (m1 === 0) for (const q of qs) q.section = q.section === 2 ? 1 : 0;
  return { level, sections, questions: qs, passages, dialogues };
}
