import type { Dialogue, ExamBank, LevelData, Level, Reading, Word } from '../../data/content';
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

export type Passage = Pick<Reading, 'id' | 'text'> & { title?: string; k?: Reading['k'] };

export interface Exam {
  level: Level;
  sections: { name: string; minutes: number }[];
  questions: ExamQuestion[];
  passages: Passage[];
  dialogues: Dialogue[];
}

export type ExamSize = 'short' | 'full';
/** Số câu từng dạng. Bản đầy đủ gần với số câu của đề thật. */
const SIZE: Record<ExamSize, { read: number; write: number; context: number; same: number; use: number; grammar: number; star: number; cloze: number; passages: number; info: number; long: number; listen: number; talks: number; reply: number }> = {
  short: { read: 4, write: 3, context: 4, same: 2, use: 1, grammar: 5, star: 2, cloze: 0, passages: 1, info: 1, long: 0, listen: 3, talks: 1, reply: 3 },
  full: { read: 8, write: 6, context: 9, same: 5, use: 5, grammar: 12, star: 5, cloze: 1, passages: 3, info: 1, long: 1, listen: 6, talks: 5, reply: 8 },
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

export const BANK_KINDS = ['same', 'use', 'star', 'cloze', 'info', 'reply'] as const;
export type BankKind = (typeof BANK_KINDS)[number];

/** Mọi câu của một dạng trong ngân hàng, đã xáo lựa chọn. Đoạn văn đi kèm nằm ở passages. */
export function bankQuestions(kind: BankKind, bank: ExamBank, readings: Reading[], section: number, rng: Rng = Math.random): { questions: ExamQuestion[]; passages: Passage[] } {
  const mix = (o: string[]) => {
    const options = shuffle(o, rng);
    return { options, answer: options.indexOf(o[0]) };
  };
  const passages: Passage[] = [];
  const questions: ExamQuestion[] = [];
  if (kind === 'same') for (const x of bank.same) questions.push({ section, kind: 'Gần nghĩa', prompt: x.q, jp: true, ...mix(x.o), optionsJp: true, explain: x.vi });
  if (kind === 'use') for (const x of bank.use) questions.push({ section, kind: 'Cách dùng từ', prompt: `「${x.w}」 dùng đúng ở câu nào?`, jp: true, ...mix(x.o), optionsJp: true, explain: `${x.w}: ${x.m}` });
  if (kind === 'star')
    for (const x of bank.star) {
      const c = mix(x.o);
      questions.push({ section, kind: 'Xếp câu, chọn mảnh ở ★', prompt: `${x.a} ＿＿ ＿＿ ★ ＿＿ ${x.b}`, jp: true, options: c.options, answer: c.options.indexOf(x.o[2]), optionsJp: true, explain: `${x.a}${x.o.join('')}${x.b} — ${x.vi}` });
    }
  if (kind === 'reply') for (const x of bank.reply) questions.push({ section, kind: 'Đáp nhanh', prompt: 'Nghe rồi chọn câu đáp hợp nhất', audio: x.q, ...mix(x.o), optionsJp: true, explain: `${x.vi} — ${x.ovi}` });
  if (kind === 'cloze')
    for (const x of bank.cloze) {
      passages.push({ id: x.id, text: x.text.replace(/\((\d)\)/g, '（$1）') });
      x.qs.forEach((c, i) => questions.push({ section, kind: 'Ngữ pháp trong đoạn văn', prompt: `Ô （${i + 1}） điền gì?`, passageId: x.id, ...mix(c.o), optionsJp: true, explain: c.x }));
    }
  if (kind === 'info')
    for (const r of readings.filter((x) => x.k === 'info')) {
      passages.push(r);
      for (const c of r.questions) questions.push({ section, kind: 'Tìm thông tin', prompt: c.q, passageId: r.id, options: c.options, answer: c.answer, explain: r.vi });
    }
  return { questions, passages };
}

/**
 * Sinh đề thi thử từ dữ liệu sẵn có và ngân hàng câu tự soạn (không dùng đề chính thức), theo các dạng câu của JLPT:
 *  1. Từ vựng: đọc kanji, cách viết, chọn từ hợp ngữ cảnh, gần nghĩa, cách dùng từ.
 *  2. Ngữ pháp và đọc hiểu: điền mẫu ngữ pháp, xếp câu ★, ngữ pháp trong đoạn văn, bài ngắn, bài dài, tìm thông tin.
 *  3. Nghe: nghe câu chọn nghĩa, hội thoại, đáp nhanh.
 * Bản rút gọn chia thời gian theo tỉ lệ đề thật; bản đầy đủ dùng đúng thời gian đề thật.
 */
export function generateExam(level: Level, data: LevelData, readings: Reading[], talks: Dialogue[], bank: ExamBank, size: ExamSize = 'short', rng: Rng = Math.random): Exam {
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

  const passages: Passage[] = [];
  /** Lấy n câu của một dạng; dạng có đoạn văn thì lấy n đoạn cùng mọi câu hỏi của nó. */
  const fromBank = (kind: BankKind, n: number, section: number) => {
    const b = bankQuestions(kind, bank, mine, section, rng);
    if (!b.passages.length) return void qs.push(...shuffle(b.questions, rng).slice(0, n));
    const pick = shuffle(b.passages, rng).slice(0, n);
    passages.push(...pick);
    for (const p of pick) qs.push(...b.questions.filter((q) => q.passageId === p.id));
  };
  const mine = readings.filter((r) => r.level === level);
  fromBank('same', N.same, 0);
  fromBank('use', N.use, 0);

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
  fromBank('star', N.star, 1);
  fromBank('cloze', N.cloze, 1);
  const texts = [...shuffle(mine.filter((r) => !r.k), rng).slice(0, N.passages), ...shuffle(mine.filter((r) => r.k === 'long'), rng).slice(0, N.long)];
  passages.push(...texts);
  for (const r of texts)
    for (const rq of r.questions)
      qs.push({ section: 1, kind: 'Đọc hiểu', prompt: rq.q, passageId: r.id, options: rq.options, answer: rq.answer, explain: r.vi });

  fromBank('info', N.info, 1);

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

  fromBank('reply', N.reply, 2);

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
