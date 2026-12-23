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
}

export interface Reading {
  id: string;
  level: Level;
  title: string;
  titleVi: string;
  text: string;
  vi: string;
  questions: { q: string; options: string[]; answer: number }[];
  /** Tách từ lúc build (kuromoji): s = chữ, b = thể gốc, f = cách đọc (hiragana), x = trợ từ/dấu câu. */
  tokens: { s: string; b?: string; f?: string; x?: 1 }[];
}

/** Hội thoại ngắn hai người (hoặc hơn), có câu hỏi nghe hiểu. */
export interface Dialogue {
  id: string;
  level: Level;
  title: string;
  titleVi: string;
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
