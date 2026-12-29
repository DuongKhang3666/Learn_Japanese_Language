// Dữ liệu theo cấp trong public/data (dựng bằng scripts/build-data.mjs), tải khi cần rồi giữ trong bộ nhớ.
// Workbox cache các file này nên vẫn dùng được khi offline.
import { useOffline } from '../lib/offline';

export const LEVELS = ['n5', 'n4', 'n3', 'n2', 'n1'] as const;
export type Level = (typeof LEVELS)[number];

export interface Example {
  ja: string;
  /** Câu có furigana dạng {漢字|かんじ}. */
  f: string;
  en: string;
  vi?: string;
  /** Độ dài từng mảnh khi cắt câu thành các ô chữ để ghép (tính lúc dựng). */
  c?: number[];
  /** Câu một mệnh đề: các cụm có trợ từ đổi chỗ cho nhau vẫn đúng. */
  o?: 1;
}

export interface Word {
  id: string;
  w: string;
  r: string;
  en: string;
  vi?: string;
  pos: string[];
  ex: Example[];
  /** Trọng âm (Kanjium): vị trí mora hạ giọng, 0 = bằng. */
  p?: number[];
  /** Mã chủ đề (xem data/topics.ts). */
  t?: string;
}

export interface KanjiEntry {
  c: string;
  hv: string;
  en: string;
  vi?: string;
  on: string[];
  kun: string[];
  s: number;
  words: string[];
  /** Từ đi kèm ngoài danh sách JLPT: [từ, cách đọc, nghĩa Việt]. */
  more?: [string, string, string][];
}

export interface GrammarPoint {
  id: string;
  p: string;
  en: string;
  vi?: string;
  form: string;
  note: string;
  noteVi?: string;
  ex: Example[];
  /** Nhóm công dụng (xem GRAMMAR_GROUPS trong data/topics.ts). */
  t: string;
}

export interface LevelData {
  level: string;
  vocab: Word[];
  kanji: KanjiEntry[];
  grammar: GrammarPoint[];
}

/** Bảng kê bài đọc (nhẹ, dùng cho lộ trình và danh sách). */
export interface ReadingInfo {
  id: string;
  level: Level;
  title: string;
  titleVi: string;
  /** Số chữ. */
  n: number;
  /** Thể loại. */
  g: string;
  /** info: thông báo, bảng tin để tìm thông tin; long: bài dài. Hai loại này đọc thêm, không nằm trong lộ trình. */
  k?: 'info' | 'long';
}

export interface Reading {
  id: string;
  level: Level;
  title: string;
  titleVi: string;
  text: string;
  vi: string;
  k?: 'info' | 'long';
  questions: { q: string; options: string[]; answer: number }[];
  /** Tách từ lúc build (kuromoji): s = chữ, b = thể gốc, f = cách đọc (hiragana), x = trợ từ/dấu câu. */
  tokens: { s: string; b?: string; f?: string; x?: 1 }[];
}

/** Một câu có furigana và bản dịch. */
export interface Line {
  ja: string;
  f: string;
  vi: string;
}

/** Hội thoại ngắn hai người (hoặc hơn), có câu hỏi nghe hiểu. */
export interface Dialogue {
  id: string;
  level: Level;
  title: string;
  titleVi: string;
  /** Bối cảnh nhập vai: vai người nói trước, vai người nói sau, chuyện gì đang xảy ra, mẫu câu dùng được. */
  scene: { a: string; b: string; place: string; say: Line[] };
  /** s: người nói; f: câu có furigana. */
  lines: { s: string; ja: string; f: string; vi: string }[];
  questions: { q: string; options: string[]; answer: number }[];
}

/** Đặt furigana chỉ trên phần kanji: 起き + おき → [起|お]き. */
export function splitRuby(surface: string, reading: string): { text: string; ruby?: string }[] {
  let a = 0;
  let b = 0;
  while (a < surface.length && a < reading.length && surface[a] === reading[a] && !/[一-鿿々]/.test(surface[a])) a++;
  while (b < surface.length - a && b < reading.length - a && surface[surface.length - 1 - b] === reading[reading.length - 1 - b]) b++;
  const out: { text: string; ruby?: string }[] = [];
  if (a) out.push({ text: surface.slice(0, a) });
  out.push({ text: surface.slice(a, surface.length - b), ruby: reading.slice(a, reading.length - b) });
  if (b) out.push({ text: surface.slice(surface.length - b) });
  return out;
}

export interface Mnemonics {
  kana: Record<string, { e: string; m: string }>;
  rules: { e: string; t: string; m: string }[];
}

/** [các cách viết kanji, các cách đọc kana, nghĩa tiếng Anh, loại từ theo JMdict, nghĩa tiếng Việt nếu đã dịch] */
export type DictEntry = [kanji: string[], kana: string[], en: string, pos: string, vi?: string];

const cache = new Map<string, Promise<unknown>>();

/** quiet: thiếu tệp này trang vẫn dùng được, nên không báo lên đầu trang. */
export function loadJson<T>(path: string, quiet = false): Promise<T> {
  let p = cache.get(path);
  if (!p) {
    p = fetch(`./data/${path}`).then((r) => {
      if (!r.ok) throw new Error(`Không tải được dữ liệu ${path}`);
      return r.json();
    });
    p.catch(() => {
      cache.delete(path);
      if (!quiet) useOffline.setState({ missing: true });
    });
    cache.set(path, p);
  }
  return p as Promise<T>;
}

export const loadLevel = (lv: Level) => loadJson<LevelData>(`${lv}.json`);
export const loadStrokes = (name: Level | 'kana') => loadJson<Record<string, string[]>>(`strokes/${name}.json`);
export const loadMnemonics = () => loadJson<Mnemonics>('mnemonics.json', true);
export const loadReadingIndex = () => loadJson<ReadingInfo[]>('readings/index.json');
export const loadReadings = (lv: Level) => loadJson<Reading[]>(`readings/${lv}.json`);
export const loadDialogues = () => loadJson<Dialogue[]>('dialogues.json');
export const loadDict = () => loadJson<DictEntry[]>('dict.json');
/** Phần từ ít gặp của JMdict, chỉ tải khi người dùng tra từ điển. */
export const loadDictExt = () => loadJson<DictEntry[]>('dict-ext-2.json', true);

export async function loadAllLevels(): Promise<Record<Level, LevelData>> {
  const all = await Promise.all(LEVELS.map(loadLevel));
  return Object.fromEntries(LEVELS.map((lv, i) => [lv, all[i]])) as Record<Level, LevelData>;
}

/** Tìm nét viết của một chữ (kana hoặc kanji) trong mọi file nét. */
export async function findStrokes(ch: string): Promise<string[] | null> {
  const kana = await loadStrokes('kana');
  if (kana[ch]) return kana[ch];
  for (const lv of LEVELS) {
    const s = await loadStrokes(lv);
    if (s[ch]) return s[ch];
  }
  return null;
}

/** Tách "{漢字|かんじ}です" thành các đoạn để hiện furigana bằng <ruby>. */
export function parseFurigana(f: string): { text: string; ruby?: string }[] {
  const out: { text: string; ruby?: string }[] = [];
  const re = /\{([^|{}]+)\|([^{}]+)\}/g;
  let last = 0;
  for (const m of f.matchAll(re)) {
    if (m.index! > last) out.push({ text: f.slice(last, m.index) });
    out.push({ text: m[1], ruby: m[2] });
    last = m.index! + m[0].length;
  }
  if (last < f.length) out.push({ text: f.slice(last) });
  return out;
}

export const stripFurigana = (f: string) => parseFurigana(f).map((s) => s.text).join('');

export const LEVEL_LABEL = (lv: Level) => lv.toUpperCase();

/** Bảng tra kanji gọn: chữ → [Hán Việt, nghĩa, cấp, số nét]. */
export type KanjiIndex = Record<string, [string, string, Level, number]>;
export const loadKanjiIndex = () => loadJson<KanjiIndex>('kanji-index.json', true);

/** Cách đọc toàn câu bằng kana, lấy từ furigana: "{私|わたし}は" → "わたしは". */
export const kanaOfFurigana = (f: string) => parseFurigana(f).map((s) => s.ruby ?? s.text).join('');

export const isKanji = (ch: string) => /[一-鿿々]/.test(ch);

/** Bộ thủ: số, chữ, biến thể, số nét, tên tiếng Nhật, Hán Việt, nghĩa, gợi ý về nhóm chữ. */
export interface Radical {
  n: number;
  c: string;
  v: string[];
  s: number;
  ja: string[];
  hv: string;
  vi: string;
  hint?: string;
}
export const loadRadicals = () => loadJson<Radical[]>('radicals.json');
/** k: chữ → [số bộ thủ, các phần; phần có dấu ! ở cuối là phần gợi âm]. x: âm Hán Việt của phần không phải kanji JLPT. */
export interface KanjiParts {
  k: Record<string, [number, ...string[]]>;
  x: Record<string, string>;
}
export const loadKanjiParts = () => loadJson<KanjiParts>('kanji-parts.json');

/** Nhóm từ dễ nhầm. g: mã bài ngữ pháp liên quan ("n5/wa"). */
export interface Confuse {
  id: string;
  level: Level;
  words: string[];
  tip: string;
  items: { w: string; note: string }[];
  ex: Example[];
  /** q: câu có ___; a: từ đúng; no: từ sai; f: câu đủ có furigana. */
  qs: { q: string; a: string; no: string[]; f: string; vi: string }[];
  g?: string[];
}
export const loadConfuse = () => loadJson<Confuse[]>('confuse.json');

/** Câu tìm chỗ sai. t: các ô chữ, i: ô sai, fix: phần đúng (rỗng = bỏ đi). */
export interface Mistake {
  lv: Level;
  t: string[];
  i: number;
  tail: string;
  fix: string;
  f: string;
  ja: string;
  vi: string;
  why: string;
}
export const loadMistakes = () => loadJson<{ id: string; title: string; items: Mistake[] }[]>('mistakes.json');

/** Câu theo dạng đề JLPT, tự soạn. Trong o, đáp án đúng đứng đầu; lúc ra đề mới xáo. */
export interface ExamBank {
  /** 言い換え: chọn cách nói gần nghĩa nhất với phần trong [ ]. */
  same: { q: string; o: string[]; vi: string }[];
  /** 用法: chọn câu dùng đúng từ w (nghĩa m). */
  use: { w: string; m: string; o: string[] }[];
  /** 文の組み立て: a + bốn mảnh theo đúng thứ tự + b, hỏi mảnh thứ ba (★). */
  star: { a: string; o: string[]; b: string; vi: string }[];
  /** 即時応答: nghe một câu, chọn câu đáp. */
  reply: { q: string; vi: string; o: string[]; ovi: string }[];
  /** 文章の文法: đoạn văn có các ô (1) (2)… */
  cloze: { id: string; title: string; text: string; vi: string; qs: { o: string[]; x: string }[] }[];
}
export const loadExamBank = () => loadJson<Record<Level, ExamBank>>('exam-bank.json');

export interface SpeakTest {
  id: string;
  level: Level;
  title: string;
  repeat: Line[];
  pictures: (Line & { pic: string; ask: string })[];
  answers: { q: Line; a: Line }[];
  retell: Line;
}
export const loadSpeakTests = () => loadJson<SpeakTest[]>('speak.json');
