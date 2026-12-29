import { LEVELS, loadLevel, type Example, type GrammarPoint, type Level, type Word } from '../../data/content';
import { GRAMMAR_GROUPS, TOPIC_CHAR, TOPIC_LABEL } from '../../data/topics';
import { db as defaultDb, type NihongoDB, type ScoreRow } from '../../db';
import { levelPath } from '../course/course';
import { grammarCores } from '../quiz/questions';
import { shuffle } from '../quiz/quiz';

/**
 * Chia nội dung của một cấp thành các bài luyện cố định khoảng 10 câu, có lưu điểm cao nhất.
 * Cùng dữ liệu thì luôn ra cùng bài, nên điểm cũ không bị lệch.
 */
export type Tool = 'quiz' | 'sent' | 'write' | 'dict' | 'speak' | 'gram';
/** T: chủ đề, C: loại từ, U: chương trên lộ trình, G: nhóm công dụng của ngữ pháp. */
export type SetBy = 'T' | 'C' | 'U' | 'G';
export const BY_LABEL: Record<SetBy, string> = { T: 'Chủ đề', C: 'Loại từ', U: 'Chương', G: 'Công dụng' };

export const SET_SIZE = 10;
/** Nhóm rất lớn chỉ lấy chừng này bài câu; từ vựng thì lấy hết. */
export const MAX_SETS = 30;
const MAX_WORD_SETS = 80;
export const MIN_GROUP = 5;
/** Cấp có nhiều chương hơn thì không chia theo chương, danh sách sẽ quá dài. */
const MAX_UNITS = 40;
/** Từ ngần này phần trăm là đạt. */
export const PASS = 70;

export interface SetItem {
  id: string;
  level: Level;
  word?: Word;
  grammar?: GrammarPoint;
  ex?: Example;
  /** Phần bị khoét khi hỏi điền từ. */
  core?: string;
  t: string;
  c: string;
  u: number;
}
export interface SetGroup {
  by: SetBy;
  key: string;
  label: string;
  char: string;
  items: SetItem[];
}

/** Loại từ chi tiết, theo cách sách tiếng Nhật chia. [mã, tên, từ mẫu] */
export const WORD_CLASSES: [code: string, label: string, sample: string][] = [
  ['n', 'Danh từ', '本'],
  ['s', 'Danh từ + する', '勉強'],
  ['v1', 'Động từ nhóm 1', '書く'],
  ['v2', 'Động từ nhóm 2', '見る'],
  ['v3', 'Động từ nhóm 3', '来る'],
  ['i', 'Tính từ い', '高い'],
  ['na', 'Tính từ な', '静か'],
  ['adv', 'Trạng từ', '少し'],
  ['conj', 'Liên từ', 'でも'],
  ['pn', 'Đại từ, chỉ định', 'これ'],
  ['num', 'Số đếm, trợ số từ', '三'],
  ['fix', 'Tiền tố, hậu tố', '的'],
  ['exp', 'Cụm từ, cảm thán', 'はい'],
];
export function wordClass(pos: string[]): string {
  const has = (re: RegExp) => pos.some((p) => re.test(p));
  if (has(/^adj-(i|ix)$/)) return 'i';
  if (has(/^(vk|vz|vs-i|vs-s)$/)) return 'v3';
  if (has(/^v1/)) return 'v2';
  if (has(/^v5/)) return 'v1';
  if (has(/^adj-na/)) return 'na';
  if (has(/^(pn|adj-pn)$/)) return 'pn';
  if (has(/^conj$/)) return 'conj';
  if (has(/^(num|ctr)$/)) return 'num';
  if (has(/^vs$/)) return 's';
  if (has(/^(n|adj-no)$/)) return 'n';
  if (has(/^adv/)) return 'adv';
  if (has(/^(pref|suf|n-pref|n-suf)$/)) return 'fix';
  return 'exp';
}

/** Mỗi câu ví dụ ngữ pháp là một câu luyện; phần bị khoét là từ khoá của mẫu có trong câu. */
export function grammarItems(level: Level, grammar: GrammarPoint[]): SetItem[] {
  return grammar.flatMap((g) => {
    const cores = grammarCores(g.p).sort((a, b) => b.length - a.length);
    return g.ex.map((ex, i) => ({ id: `${g.id}#${i}`, level, grammar: g, ex, core: cores.find((c) => ex.ja.includes(c)), t: g.t, c: '', u: 0 }));
  });
}

/** Câu ví dụ của từ vựng: câu đầu của mọi từ đứng trước rồi tới câu thứ hai, bỏ câu trùng và câu quá dài. */
export function sentenceItems(words: SetItem[]): SetItem[] {
  const max = 40;
  const seen = new Set<string>();
  const nth = (i: number) =>
    words.flatMap((it) => {
      const ex = it.word!.ex[i];
      if (!ex || ex.ja.length > max || seen.has(ex.ja)) return [];
      seen.add(ex.ja);
      return [{ ...it, id: `${it.id}#${i}`, ex, core: ex.ja.includes(it.word!.w) ? it.word!.w : undefined }];
    });
  return [...nth(0), ...nth(1)];
}

/** Từ của một cấp, kèm chủ đề, loại từ và chương trên lộ trình. */
async function wordSetItems(level: Level): Promise<SetItem[]> {
  const [d, path] = await Promise.all([loadLevel(level), levelPath(level)]);
  const unit = new Map<string, number>();
  let u = 0;
  let last = '';
  for (const p of path) {
    if (p.unit !== last) {
      last = p.unit;
      u++;
    }
    if (p.kind === 'vocab') for (const w of p.words) unit.set(w.id, u);
  }
  return d.vocab.map((word) => ({ id: word.id, level, word, t: word.t ?? 'z', c: wordClass(word.pos), u: unit.get(word.id) ?? 1 }));
}

const cache = new Map<string, Promise<SetItem[]>>();
export function setItems(tool: Tool, level: Level): Promise<SetItem[]> {
  const kind = tool === 'gram' ? 'g' : tool === 'quiz' ? 'w' : 's';
  const key = kind + level;
  let p = cache.get(key);
  if (!p) {
    p = kind === 'g' ? loadLevel(level).then((d) => grammarItems(level, d.grammar)) : kind === 'w' ? wordSetItems(level) : setItems('quiz', level).then(sentenceItems);
    p.catch(() => cache.delete(key)); // mất mạng thì lần sau thử lại
    cache.set(key, p);
  }
  return p;
}

export function byOptions(tool: Tool, items: SetItem[]): SetBy[] {
  if (tool === 'gram') return ['G'];
  return Math.max(0, ...items.map((i) => i.u)) <= MAX_UNITS ? ['T', 'C', 'U'] : ['T', 'C'];
}

export function groupItems(items: SetItem[], by: SetBy): SetGroup[] {
  const map = new Map<string, SetItem[]>();
  for (const it of items) {
    const k = by === 'C' ? it.c : by === 'U' ? String(it.u) : it.t;
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(it);
  }
  const defs: [string, string, string][] =
    by === 'G'
      ? GRAMMAR_GROUPS.map((g) => [...g] as [string, string, string])
      : by === 'C'
        ? WORD_CLASSES
        : by === 'T'
          ? [...TOPIC_LABEL].map(([k, v]) => [k, v, TOPIC_CHAR[k]])
          : [...map.keys()].sort((a, b) => +a - +b).map((k) => [k, `Chương ${k}: ${TOPIC_LABEL.get(map.get(k)![0].t) ?? 'Từ khác'}`, k]);
  return defs.flatMap(([key, label, char]) => {
    const list = map.get(key) ?? [];
    return list.length >= MIN_GROUP ? [{ by, key, label, char, items: list }] : [];
  });
}

/** Chia đều thành các bài khoảng SET_SIZE mục. */
export function splitSets<T>(items: T[], max = MAX_SETS): T[][] {
  const n = Math.min(items.length, max * SET_SIZE);
  const k = Math.max(1, Math.round(n / SET_SIZE));
  return Array.from({ length: k }, (_, i) => items.slice(Math.floor((i * n) / k), Math.floor(((i + 1) * n) / k)));
}
export const setsOfGroup = (tool: Tool, g: SetGroup) => splitSets(g.items, tool === 'quiz' ? MAX_WORD_SETS : MAX_SETS);

export const scoreId = (tool: string, level: string, by: SetBy, key: string, no: number) => `${tool}:${level}-${by}${key}-${no}`;

/** Bài nên làm tiếp: bài đầu tiên chưa đạt; đạt hết rồi thì bài điểm thấp nhất. Trả về số thứ tự từ 1. */
export function nextSet(scores: number[]): number {
  const todo = scores.findIndex((s) => s < PASS);
  return (todo >= 0 ? todo : scores.indexOf(Math.min(...scores))) + 1;
}

/** Mục lấy từ những gì đã học: từ đã vào lịch ôn, hoặc mẫu ngữ pháp đã học. */
export async function learnedItems(tool: Tool, db: NihongoDB = defaultDb): Promise<SetItem[]> {
  const type = tool === 'gram' ? 'grammar' : 'word';
  const have = new Set((await db.cards.where('type').equals(type).primaryKeys()).map((k) => String(k).slice(type.length + 1)));
  if (tool === 'gram') for (const f of (await db.flags.toCollection().primaryKeys()).map(String)) if (f.startsWith('g:')) have.add(f.split(':')[2]);
  if (!have.size) return [];
  const all = (await Promise.all(LEVELS.map((lv) => setItems(tool, lv)))).flat();
  return all.filter((it) => have.has((it.word ?? it.grammar)!.id));
}

export const pickItems = (items: SetItem[], n = SET_SIZE) => shuffle(items).slice(0, n);

// ---------- Điểm ----------

/** Lưu điểm nếu cao hơn lần trước. Trả về điểm cao nhất. */
export async function saveScore(id: string, percent: number, db: NihongoDB = defaultDb, now = Date.now()): Promise<number> {
  const old = await db.scores.get(id);
  const best = Math.max(old?.best ?? 0, Math.round(percent));
  const row: ScoreRow = { id, best, at: old && old.best >= PASS ? old.at : now, n: (old?.n ?? 0) + 1 };
  await db.scores.put(row);
  return best;
}
