import { kanaOfFurigana } from '../../data/content';
import { tilesOf } from '../practice/chunks';
import { wordDecoys } from '../quiz/decoys';
import { grammarCores, wordGQ, wordMeaning, type Edits, type GQ, type WordQ } from '../quiz/questions';
import { shuffle } from '../quiz/quiz';
import type { SetItem, Tool } from './sets';

/** Dạng câu của mỗi công cụ: [mã, tên, giải thích]. */
export const TOOLS: Record<Tool, { title: string; intro: string; modes: [id: string, name: string, hint: string][] }> = {
  quiz: {
    title: 'Trắc nghiệm',
    intro: 'Mọi từ của từng cấp, chia thành các bài khoảng 10 từ.',
    modes: [
      ['mix', 'Trộn các dạng', 'Mỗi từ một dạng khác nhau.'],
      ['word-meaning', 'Chọn nghĩa', 'Nhìn chữ Nhật, chọn nghĩa đúng.'],
      ['meaning-word', 'Chọn từ', 'Đọc nghĩa, chọn từ tiếng Nhật đúng.'],
      ['listen', 'Nghe chọn từ', 'Nghe từ rồi chọn chữ đúng.'],
      ['read-choice', 'Cách đọc', 'Nhìn kanji, chọn cách đọc đúng.'],
      ['reading', 'Gõ cách đọc', 'Nhìn kanji, gõ cách đọc bằng romaji hoặc kana.'],
    ],
  },
  sent: {
    title: 'Luyện câu',
    intro: 'Câu ví dụ của từ vựng, mỗi bài khoảng 10 câu.',
    modes: [
      ['mix', 'Trộn các dạng', 'Mỗi câu một dạng khác nhau.'],
      ['order', 'Sắp xếp câu', 'Xếp các ô chữ thành câu đúng.'],
      ['fill', 'Điền từ', 'Chọn từ hợp với chỗ trống.'],
      ['read', 'Đọc hiểu', 'Đọc câu rồi chọn nghĩa đúng.'],
      ['listen', 'Nghe hiểu', 'Nghe câu rồi chọn nghĩa đúng.'],
      ['word', 'Nghe từ', 'Nghe câu rồi chọn từ còn thiếu.'],
    ],
  },
  write: {
    title: 'Viết câu',
    intro: 'Dịch từ tiếng Việt hoặc tự đặt câu, máy chấm từng câu.',
    modes: [
      ['tiles', 'Dịch có gợi ý', 'Có sẵn các ô chữ, trong đó có ô thừa.'],
      ['translate', 'Dịch Việt → Nhật', 'Tự gõ cả câu bằng kana, kanji hoặc romaji.'],
      ['compose', 'Đặt câu với từ', 'Tự nghĩ một câu có dùng từ cho sẵn.'],
    ],
  },
  dict: {
    title: 'Nghe chép',
    intro: 'Nghe câu rồi viết lại đúng từng chữ. Máy đánh dấu chữ sai và chữ thiếu.',
    modes: [
      ['dict-tiles', 'Ghép ô chữ', 'Xếp các ô theo đúng câu nghe được, có vài ô thừa.'],
      ['dict-type', 'Gõ cả câu', 'Gõ kana, kanji hoặc romaji đều được, không cần dấu câu.'],
    ],
  },
  speak: {
    title: 'Luyện nói',
    intro: 'Nghe mẫu, đọc to theo, máy chấm từng chữ. Không nhận dạng được thì ghi âm và tự so.',
    modes: [
      ['sentence', 'Câu', 'Đọc cả câu ví dụ.'],
      ['say-word', 'Từ', 'Chỉ đọc từ vựng của câu.'],
    ],
  },
  gram: {
    title: 'Bài tập ngữ pháp',
    intro: 'Câu luyện của mọi mẫu ngữ pháp trong cấp, xếp theo công dụng.',
    modes: [
      ['mix', 'Trộn các dạng', 'Mỗi câu một dạng khác nhau.'],
      ['fill', 'Điền từ', 'Chọn phần đúng của mẫu câu cho chỗ trống.'],
      ['order', 'Sắp xếp câu', 'Xếp các ô chữ thành câu đúng.'],
      ['read', 'Đọc hiểu', 'Đọc câu rồi chọn nghĩa đúng.'],
      ['listen', 'Nghe hiểu', 'Nghe câu rồi chọn nghĩa đúng.'],
    ],
  },
};

export type SentKind = 'order' | 'fill' | 'read' | 'listen' | 'word' | 'tiles' | 'translate' | 'compose' | 'dict-tiles' | 'dict-type' | 'sentence' | 'say-word';
export interface SentQ {
  kind: SentKind;
  it: SetItem;
  options?: string[];
  answer?: number;
  /** Các ô chữ (kể cả ô thừa ở cuối) và thứ tự bày ra. need: số ô của câu đúng. */
  tokens?: string[];
  bank?: number[];
  need?: number;
  tail?: string;
}

export const trOf = (it: SetItem) => it.ex!.vi ?? it.ex!.en;
export const kanaOf = (it: SetItem) => kanaOfFurigana(it.ex!.f);

/** Trợ từ và mẫu dễ cùng đúng ở một chỗ trống: không đem làm phương án nhiễu cho nhau. */
const NEAR = ['は が も', 'に へ', 'から より', 'と や', 'から ので ため', 'ね よ', 'けど が けれども のに', 'でしょう だろう かもしれない', 'たら ば と なら', 'です だ', 'まで までに', 'くらい ぐらい ほど ばかり', 'らしい ようだ みたい そうだ', 'こと の', 'だけ しか のみ'].map((l) => l.split(' '));
const near = (w: string) => NEAR.filter((l) => l.includes(w)).flat();

function choices(correct: string, others: string[]): Pick<SentQ, 'options' | 'answer'> | null {
  const uniq = [...new Set(others.filter((o) => o && o !== correct))].slice(0, 3);
  if (uniq.length < 2) return null;
  const options = shuffle([correct, ...uniq]);
  return { options, answer: options.indexOf(correct) };
}

/** Ba phương án nhiễu cho chỗ trống. */
function fillDecoys(it: SetItem, pool: SetItem[]): string[] {
  const ja = it.ex!.ja;
  if (it.word) {
    const words = pool.flatMap((p) => (p.word && !ja.includes(p.word.w) ? [p.word] : []));
    return wordDecoys(it.word, words, 5, Math.random).map((w) => w.w);
  }
  const skip = new Set(near(it.core!));
  const same = it.grammar!.t === 'b'; // trợ từ thì nhiễu cũng phải là trợ từ
  const list = pool.filter((p) => p.grammar && (p.grammar.t === 'b') === same && (same || p.grammar.t !== it.grammar!.t));
  const cores = shuffle([...new Set(list.flatMap((p) => grammarCores(p.grammar!.p)))]).filter((c) => !skip.has(c) && !ja.includes(c));
  return cores.sort((a, b) => Math.abs(a.length - it.core!.length) - Math.abs(b.length - it.core!.length)).slice(0, 3);
}

/** Các câu có bản dịch dài gần bằng, để không đoán được bằng độ dài. */
function meaningDecoys(it: SetItem, pool: SetItem[]): string[] {
  const tr = trOf(it);
  return shuffle(pool.filter((p) => p.ex && p.ex.ja !== it.ex!.ja))
    .slice(0, 40)
    .map(trOf)
    .sort((a, b) => Math.abs(a.length - tr.length) - Math.abs(b.length - tr.length))
    .slice(0, 3);
}

/** Vài ô thừa lấy từ câu khác, không trùng chữ nào của câu này. */
function extraTiles(it: SetItem, tokens: string[], pool: SetItem[]): string[] {
  const n = tokens.length <= 4 ? 2 : 3;
  const out = new Set<string>();
  for (const p of shuffle(pool).slice(0, 30))
    for (const t of tilesOf(p.ex!).tokens) if (t.length > 1 && t.length <= 6 && !it.ex!.ja.includes(t) && !/[、\s]/.test(t)) out.add(t);
  return shuffle([...out]).slice(0, n);
}

export function makeSent(it: SetItem, kind: SentKind, pool: SetItem[]): SentQ | null {
  switch (kind) {
    case 'order':
    case 'tiles':
    case 'dict-tiles': {
      const { tokens, tail } = tilesOf(it.ex!);
      if (tokens.length < 3) return null;
      const all = kind === 'order' ? tokens : [...tokens, ...extraTiles(it, tokens, pool)];
      let bank = shuffle(all.map((_, i) => i));
      if (bank.every((v, i) => v === i)) bank = bank.reverse();
      return { kind, it, tokens: all, bank, need: tokens.length, tail };
    }
    case 'fill':
    case 'word': {
      if (!it.core) return null;
      const c = choices(it.core, fillDecoys(it, pool));
      return c && { kind, it, ...c };
    }
    case 'read':
    case 'listen': {
      const c = choices(trOf(it), meaningDecoys(it, pool));
      return c && { kind, it, ...c };
    }
    default:
      return { kind, it };
  }
}

/** Đề của một bài câu. Câu không hợp dạng đã chọn thì đổi sang dạng gần nhất. */
export function sentQs(tool: Tool, mode: string, items: SetItem[], pool: SetItem[]): SentQ[] {
  const kinds = TOOLS[tool].modes.map(([id]) => id).filter((id) => id !== 'mix') as SentKind[];
  const back: SentKind[] = tool === 'dict' ? ['dict-type'] : tool === 'write' ? ['translate'] : ['fill', 'read', 'listen'];
  return shuffle(items).flatMap((it, i) => {
    const want = mode === 'mix' ? [...kinds.slice(i % kinds.length), ...kinds.slice(0, i % kinds.length)] : [mode as SentKind, ...back];
    for (const k of want) {
      const q = makeSent(it, k, pool);
      if (q) return [q];
    }
    return [];
  });
}

export interface WordSetQ {
  it: SetItem;
  q: GQ;
}
export function wordQs(mode: string, items: SetItem[], pool: SetItem[], edits: Edits): WordSetQ[] {
  const words = pool.map((p) => p.word!);
  const kinds: WordQ[] = ['word-meaning', 'listen', 'meaning-word', 'read-choice'];
  return shuffle(items).map((it, i) => {
    const w = it.word!;
    let type = (mode === 'mix' ? kinds[i % kinds.length] : mode) as WordQ;
    // Từ viết toàn kana thì không hỏi cách đọc được.
    if (w.w === w.r && (type === 'read-choice' || type === 'reading')) type = 'word-meaning';
    return { it, q: wordGQ(w, words, type, edits) };
  });
}

export { wordMeaning };
