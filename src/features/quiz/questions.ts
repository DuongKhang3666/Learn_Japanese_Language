import { toHiragana } from 'wanakana';
import { ALL_KANA } from '../../data/kana';
import { stripFurigana, type GrammarPoint, type KanjiEntry, type Word } from '../../data/content';
import { moras, patternOf, PATTERN_LABEL, type PitchPattern } from '../../lib/pitch';
import type { QuizMode } from '../../store/settings';
import type { StudyItem } from '../decks/decks';
import { sayOf } from '../../lib/voice';
import { kanjiDecoys, readingDecoys, sameMeaning, wordDecoys } from './decoys';
import { makeQuestion, shuffle, type Rng } from './quiz';
import { isRomajiCorrect } from './romaji';

export interface Option {
  id: string;
  label: string;
  jp?: boolean;
}

/** Câu hỏi dùng chung cho mọi loại thẻ. */
export interface GQ {
  instruction: string;
  /** Nội dung đề. audio: chỉ phát âm, không hiện chữ (câu nghe). */
  prompt: { text: string; jp?: boolean; sub?: string; audio?: string };
  options: Option[];
  answerId: string;
  typing?: { check: (s: string) => boolean; ime: boolean; placeholder: string };
  /** Hiện sau khi trả lời. */
  reveal: { main: string; jp?: boolean; detail?: string; /** Có trọng âm thì hiện cách đọc tô màu ở dòng riêng. */ word?: Word };
  speak?: string;
}

/** Bản sửa của người dùng (bảng edits), khoá "vi:word:<id>"… */
export type Edits = Map<string, string>;

export const wordMeaning = (w: Word, e?: Edits) => e?.get(`vi:word:${w.id}`) ?? w.vi ?? w.en;
export const kanjiMeaning = (k: KanjiEntry, e?: Edits) => e?.get(`vi:kanji:${k.c}`) ?? k.vi ?? k.en;
export const grammarMeaning = (g: GrammarPoint, e?: Edits) => e?.get(`vi:grammar:${g.id}`) ?? g.vi ?? g.en;

function pick<T>(pool: T[], n: number, exclude: (t: T) => boolean, rng: Rng): T[] {
  return shuffle(pool.filter((t) => !exclude(t)), rng).slice(0, n);
}

export function choiceOptions(correct: Option, others: Option[], rng: Rng): Option[] {
  const seen = new Set([correct.label]);
  const uniq = others.filter((o) => (seen.has(o.label) ? false : (seen.add(o.label), true))).slice(0, 3);
  return shuffle([correct, ...uniq], rng);
}

/** Tách mẫu ngữ pháp "〜ないでください" → "ないでください" (bỏ 〜 và phần chú thích). */
export function grammarCores(p: string): string[] {
  return p
    .split(/\s*\/\s*/)
    .map((s) => s.replace(/（[^）]*）|\([^)]*\)/g, '').replace(/[〜～]/g, '').trim())
    .filter((s) => s.length >= 1);
}

/** Dạng câu hỏi từ vựng. read-choice: chọn cách đọc, reading: gõ cách đọc. */
export type WordQ = 'word-meaning' | 'meaning-word' | 'listen' | 'reading' | 'read-choice';

export function wordGQ(w: Word, words: Word[], type: WordQ, edits: Edits, rng: Rng = Math.random): GQ {
  const meaning = wordMeaning(w, edits);
  const reveal = { main: w.w !== w.r && !w.p ? `${w.w}（${w.r}）` : w.w, jp: true, detail: meaning, word: w };
  const speak = sayOf(w);
  if (type === 'reading')
    return {
      instruction: 'Gõ cách đọc (romaji tự đổi thành kana)',
      prompt: { text: w.w, jp: true, sub: meaning },
      options: [],
      answerId: w.id,
      typing: { check: (s) => toHiragana(s.trim().toLowerCase()) === toHiragana(w.r) || s.trim() === w.r, ime: true, placeholder: 'ví dụ: taberu' },
      reveal,
      speak,
    };
  if (type === 'read-choice')
    return {
      instruction: 'Từ này đọc thế nào?',
      prompt: { text: w.w, jp: true, sub: meaning },
      options: choiceOptions({ id: w.id, label: w.r, jp: true }, readingDecoys(w, words, rng).map((r, i) => ({ id: `x${i}`, label: r, jp: true })), rng),
      answerId: w.id,
      reveal,
      speak,
    };
  const others = wordDecoys(w, words, 8, rng);
  if (type === 'word-meaning')
    return {
      instruction: 'Từ này nghĩa là gì?',
      prompt: { text: w.w, jp: true },
      options: choiceOptions({ id: w.id, label: meaning }, others.map((o) => ({ id: o.id, label: wordMeaning(o, edits) })), rng),
      answerId: w.id,
      reveal,
      speak,
    };
  const options = choiceOptions({ id: w.id, label: w.w, jp: true }, others.map((o) => ({ id: o.id, label: o.w, jp: true })), rng);
  if (type === 'listen') return { instruction: 'Nghe và chọn từ đúng', prompt: { text: '', audio: speak }, options, answerId: w.id, reveal, speak };
  return { instruction: 'Chọn từ có nghĩa này', prompt: { text: meaning }, options, answerId: w.id, reveal, speak };
}

export function makeGQ(item: StudyItem, pool: StudyItem[], mode: QuizMode, edits: Edits, rng: Rng = Math.random): GQ {
  switch (item.kind) {
    case 'kana': {
      const q = makeQuestion(item.kana, mode, ALL_KANA, rng);
      const k = item.kana;
      const reveal = { main: `${k.char} = ${k.romaji}`, jp: true, detail: k.alt.length ? `cũng gõ: ${k.alt.join(', ')}` : undefined };
      if (q.type === 'kana-typing')
        return {
          instruction: 'Gõ cách đọc bằng romaji',
          prompt: { text: k.char, jp: true },
          options: [],
          answerId: k.id,
          typing: { check: (s) => isRomajiCorrect(k, s), ime: false, placeholder: 'ví dụ: ka' },
          reveal,
          speak: k.char,
        };
      const toKana = q.type === 'romaji-to-kana';
      return {
        instruction: toKana ? `Chọn chữ ${k.script === 'hiragana' ? 'Hiragana' : 'Katakana'}` : 'Chữ này đọc là gì?',
        prompt: toKana ? { text: k.romaji } : { text: k.char, jp: true },
        options: q.options.map((o) => ({ id: o.id, label: toKana ? o.char : o.romaji, jp: toKana })),
        answerId: k.id,
        reveal,
        speak: k.char,
      };
    }

    case 'word': {
      const w = item.word;
      const words = pool.flatMap((p) => (p.kind === 'word' ? [p.word] : []));
      const hasKanji = w.w !== w.r;
      const r = rng();
      const types: WordQ[] = ['word-meaning', 'meaning-word', 'listen', ...(hasKanji && mode !== 'choice' ? (['reading', 'reading'] as const) : [])];
      return wordGQ(w, words, mode === 'typing' && hasKanji ? 'reading' : types[Math.floor(r * types.length)], edits, rng);
    }

    case 'kanji': {
      const k = item.kanji;
      const all = pool.flatMap((p) => (p.kind === 'kanji' ? [p.kanji] : []));
      const label = (x: KanjiEntry) => [x.hv, kanjiMeaning(x, edits)].filter(Boolean).join(' – ');
      const others = kanjiDecoys(k, all, 8, rng);
      const reveal = { main: `${k.c} ${k.hv}`, jp: true, detail: `${kanjiMeaning(k, edits)} · On: ${k.on.join('、') || '–'} · Kun: ${k.kun.join('、') || '–'}` };
      if (rng() < 0.6)
        return {
          instruction: 'Âm Hán Việt và nghĩa của chữ này?',
          prompt: { text: k.c, jp: true },
          options: choiceOptions({ id: k.c, label: label(k) }, others.map((o) => ({ id: o.c, label: label(o) })), rng),
          answerId: k.c,
          reveal,
        };
      return {
        instruction: 'Chọn chữ Hán đúng',
        prompt: { text: label(k) },
        options: choiceOptions({ id: k.c, label: k.c, jp: true }, others.map((o) => ({ id: o.c, label: o.c, jp: true })), rng),
        answerId: k.c,
        reveal,
      };
    }

    case 'grammar': {
      const g = item.grammar;
      const all = pool.flatMap((p) => (p.kind === 'grammar' ? [p.grammar] : []));
      const reveal = { main: g.p, jp: true, detail: grammarMeaning(g, edits) };
      const others = pick(all, 8, (x) => x.id === g.id || sameMeaning(grammarMeaning(x), grammarMeaning(g)), rng);
      // Điền vào chỗ trống: tìm mẫu trong câu ví dụ.
      const ex = shuffle(g.ex, rng).find((e) => grammarCores(g.p).some((c) => e.ja.includes(c)));
      if (ex && rng() < 0.7) {
        const core = grammarCores(g.p).filter((c) => ex.ja.includes(c)).sort((a, b) => b.length - a.length)[0];
        const blanked = ex.ja.replace(core, '＿＿');
        const otherCores = others.map((o) => ({ id: o.id, label: grammarCores(o.p)[0] ?? o.p, jp: true })).filter((o) => o.label && !ex.ja.includes(o.label));
        return {
          instruction: 'Chọn từ điền vào chỗ trống',
          prompt: { text: blanked, jp: true, sub: ex.vi ?? ex.en },
          options: choiceOptions({ id: g.id, label: core, jp: true }, otherCores, rng),
          answerId: g.id,
          reveal: { ...reveal, detail: `${grammarMeaning(g, edits)} · ${ex.ja}` },
          speak: ex.ja,
        };
      }
      return {
        instruction: 'Mẫu ngữ pháp này nghĩa là gì?',
        prompt: { text: g.p, jp: true },
        options: choiceOptions({ id: g.id, label: grammarMeaning(g, edits) }, others.map((o) => ({ id: o.id, label: grammarMeaning(o, edits) })), rng),
        answerId: g.id,
        reveal,
      };
    }

    case 'pitch': {
      const w = item.word;
      const count = moras(w.r).length;
      const answer = patternOf(w.p![0], count);
      const options = (Object.keys(PATTERN_LABEL) as PitchPattern[])
        .filter((p) => !(p === 'nakadaka' && count < 3) && !(p === 'odaka' && count < 2))
        .map((p) => ({ id: p, label: `${PATTERN_LABEL[p].jp} · ${PATTERN_LABEL[p].vi}` }));
      return {
        instruction: 'Từ này có kiểu trọng âm nào?',
        prompt: { text: w.w, jp: true, sub: `${w.r} · ${wordMeaning(w, edits)}` },
        options,
        answerId: answer,
        reveal: { main: `${w.w}（${w.r}）`, jp: true, detail: `${PATTERN_LABEL[answer].jp} ${PATTERN_LABEL[answer].vi} [${w.p!.join(', ')}]` },
        speak: sayOf(w),
      };
    }
  }
}

/**
 * Câu hỏi khó hơn cho vòng cuối bài: gõ cách đọc, điền từ vào câu, nghe. Khác vòng luyện (trắc nghiệm nghĩa)
 * để phải tự nhớ lại chứ không chỉ nhận mặt.
 */
export function makeFinalGQ(item: StudyItem, pool: StudyItem[], edits: Edits, rng: Rng = Math.random): GQ {
  if (item.kind === 'kana') return makeGQ(item, pool, rng() < 0.6 ? 'typing' : 'choice', edits, rng);
  if (item.kind !== 'word') return makeGQ(item, pool, 'mixed', edits, rng);
  const w = item.word;
  const ex = shuffle(w.ex, rng).find((e) => e.ja.includes(w.w));
  const r = rng();
  if (ex && r < 0.45) {
    const words = pool.flatMap((p) => (p.kind === 'word' && p.word.id !== w.id ? [p.word] : []));
    const same = words.filter((x) => x.pos[0] === w.pos[0] && !ex.ja.includes(x.w));
    const others = [...shuffle(same, rng), ...shuffle(words.filter((x) => !ex.ja.includes(x.w)), rng)];
    const options = choiceOptions({ id: w.id, label: w.w, jp: true }, others.map((o) => ({ id: o.id, label: o.w, jp: true })), rng);
    if (options.length >= 3)
      return {
        instruction: 'Chọn từ điền vào chỗ trống',
        prompt: { text: ex.ja.replace(w.w, '＿＿'), jp: true, sub: ex.vi ?? ex.en },
        options,
        answerId: w.id,
        reveal: { main: ex.ja, jp: true, detail: `${w.w}（${w.r}）: ${wordMeaning(w, edits)}` },
        speak: ex.ja,
      };
  }
  return makeGQ(item, pool, w.w !== w.r && r < 0.8 ? 'typing' : 'choice', edits, rng);
}

export { stripFurigana };
