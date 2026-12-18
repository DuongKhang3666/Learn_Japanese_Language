import { Rating, State } from 'ts-fsrs';
import { GROUP_LABEL, groupsOf, kanaOf, type Kana, type Script } from '../../data/kana';
import { LEVELS, loadLevel, loadReadings, type GrammarPoint, type KanjiEntry, type Level, type Reading, type Word } from '../../data/content';
import { db as defaultDb, type NihongoDB } from '../../db';
import type { StudyItem } from '../decks/decks';
import { rateItem } from '../review/srs';

/**
 * Lộ trình học, đi theo thứ tự:
 *  Bước 1: bảng chữ (Hiragana rồi Katakana, chia theo nhóm, mỗi bài ≤ 10 chữ).
 *  Bước 2: từng cấp N5 → N1. Mỗi cấp gồm các bài từ vựng 10 từ; bài kanji, bài ngữ pháp
 *  rải đều giữa các bài từ vựng; bài đọc đặt sau bài từ vựng sớm nhất đã có đủ từ của bài đọc.
 */
export type PathItem =
  | { kind: 'kana'; id: string; title: string; sub: string; script: Script; items: Kana[] }
  | { kind: 'vocab'; id: string; level: Level; lesson: number; words: Word[] }
  | { kind: 'kanji'; id: string; level: Level; lesson: number; kanji: KanjiEntry[] }
  | { kind: 'grammar'; id: string; level: Level; grammar: GrammarPoint }
  | { kind: 'reading'; id: string; level: Level; reading: Reading };

export const WORDS_PER_LESSON = 10;
export const KANJI_PER_LESSON = 5;

const chunk = <T,>(list: T[], n: number): T[][] => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

export const grammarFlag = (lv: Level, id: string) => `g:${lv}:${id}`;
export const readingFlag = (id: string) => `r:${id}`;

let kanaCache: PathItem[] | null = null;
export function kanaPath(): PathItem[] {
  if (kanaCache) return kanaCache;
  const out: PathItem[] = [];
  for (const script of ['hiragana', 'katakana'] as Script[]) {
    const name = script === 'hiragana' ? 'Hiragana' : 'Katakana';
    for (const group of groupsOf(script)) {
      const list = kanaOf(script).filter((k) => k.group === group);
      chunk(list, 10).forEach((items, i, all) =>
        out.push({
          kind: 'kana',
          id: `kana-${script[0]}-${group}-${i + 1}`,
          title: `${name} · ${GROUP_LABEL[group]}${all.length > 1 ? ` ${i + 1}` : ''}`,
          sub: items.map((k) => k.char).join(' '),
          script,
          items,
        }),
      );
    }
  }
  return (kanaCache = out);
}

const levelCache = new Map<Level, Promise<PathItem[]>>();
export function levelPath(lv: Level): Promise<PathItem[]> {
  if (!levelCache.has(lv)) levelCache.set(lv, buildLevelPath(lv));
  return levelCache.get(lv)!;
}

async function buildLevelPath(lv: Level): Promise<PathItem[]> {
  const [data, readings] = await Promise.all([loadLevel(lv), loadReadings().catch(() => [] as Reading[])]);
  const vocabLessons = chunk(data.vocab, WORDS_PER_LESSON);
  const L = vocabLessons.length;
  const after = new Map<number, PathItem[]>();
  const add = (at: number, p: PathItem) => {
    const k = Math.min(L, Math.max(1, at));
    if (!after.has(k)) after.set(k, []);
    after.get(k)!.push(p);
  };
  // Rải đều: mục thứ i (trong n mục) đặt sau bài từ vựng thứ ceil((i + 1) * L / n).
  const spread = (i: number, n: number) => Math.ceil(((i + 1) * L) / n);

  const kanjiLessons = chunk(data.kanji, KANJI_PER_LESSON);
  kanjiLessons.forEach((kanji, i) => add(spread(i, kanjiLessons.length), { kind: 'kanji', id: `${lv}-k${i + 1}`, level: lv, lesson: i + 1, kanji }));
  data.grammar.forEach((g, i) => add(spread(i, data.grammar.length), { kind: 'grammar', id: grammarFlag(lv, g.id), level: lv, grammar: g }));

  // Bài đọc: sau bài từ vựng chứa từ muộn nhất (của cấp này) xuất hiện trong bài.
  const pos = new Map<string, number>();
  data.vocab.forEach((w, i) => {
    if (!pos.has(w.w)) pos.set(w.w, i);
    if (!pos.has(w.r)) pos.set(w.r, i);
  });
  for (const r of readings.filter((x) => x.level === lv)) {
    let last = 0;
    for (const t of r.tokens ?? []) {
      if (t.x) continue;
      const i = pos.get(t.b ?? t.s) ?? pos.get(t.s);
      if (i !== undefined) last = Math.max(last, i);
    }
    add(Math.floor(last / WORDS_PER_LESSON) + 1, { kind: 'reading', id: readingFlag(r.id), level: lv, reading: r });
  }

  const out: PathItem[] = [];
  vocabLessons.forEach((words, i) => {
    out.push({ kind: 'vocab', id: `${lv}-v${i + 1}`, level: lv, lesson: i + 1, words });
    out.push(...(after.get(i + 1) ?? []));
  });
  return out;
}

/** Id các mục đã xong (bài học + cờ ngữ pháp/bài đọc). */
export async function doneIds(db: NihongoDB = defaultDb): Promise<Set<string>> {
  const [lessons, flags] = await Promise.all([db.lessons.toCollection().primaryKeys(), db.flags.toCollection().primaryKeys()]);
  return new Set([...lessons, ...flags].map(String));
}

const levelOfId = (id: string): Level | null => {
  const m = /^(?:g:|r:)?(n[1-5])/.exec(id);
  return m ? (m[1] as Level) : null;
};

/**
 * Mục học tiếp theo: mục chưa xong đầu tiên sau mục đã xong xa nhất.
 * Nếu phía sau đã xong hết thì quay về mục chưa xong đầu tiên.
 */
export async function nextItem(done: Set<string>): Promise<PathItem | null> {
  const kana = kanaPath();
  const ordered = LEVELS.filter((lv) => [...done].some((id) => levelOfId(id) === lv));
  const furthest = ordered.length ? LEVELS.indexOf(ordered[ordered.length - 1]) : -1;

  const firstUndoneAfterLastDone = (list: PathItem[]) => {
    let last = -1;
    list.forEach((p, i) => done.has(p.id) && (last = i));
    return list.slice(last + 1).find((p) => !done.has(p.id)) ?? null;
  };

  if (furthest < 0) {
    const k = firstUndoneAfterLastDone(kana);
    if (k) return k;
  }
  for (let i = Math.max(0, furthest); i < LEVELS.length; i++) {
    const p = firstUndoneAfterLastDone(await levelPath(LEVELS[i]));
    if (p) return p;
  }
  // Phía sau đã xong hết: tìm từ đầu.
  const k = kana.find((p) => !done.has(p.id));
  if (k) return k;
  for (const lv of LEVELS) {
    const p = (await levelPath(lv)).find((x) => !done.has(x.id));
    if (p) return p;
  }
  return null;
}

export function itemRoute(p: PathItem): string {
  switch (p.kind) {
    case 'grammar':
      return `/grammar/${p.level}/${p.grammar.id}`;
    case 'reading':
      return `/reading/${p.reading.id}`;
    default:
      return `/lesson/${p.id}`;
  }
}

export function itemTitle(p: PathItem): string {
  switch (p.kind) {
    case 'kana':
      return p.title;
    case 'vocab':
      return `${p.level.toUpperCase()} · Bài ${p.lesson}`;
    case 'kanji':
      return `Kanji ${p.level.toUpperCase()} · Bài ${p.lesson}`;
    case 'grammar':
      return `Ngữ pháp · ${p.grammar.p}`;
    case 'reading':
      return `Bài đọc · ${p.reading.title}`;
  }
}

/** Tìm một bài theo id (để mở trang bài học). */
export async function findLesson(id: string): Promise<PathItem | null> {
  const k = kanaPath().find((p) => p.id === id);
  if (k) return k;
  const lv = levelOfId(id);
  return lv ? ((await levelPath(lv)).find((p) => p.id === id) ?? null) : null;
}

/** Các mục học của một bài (để giới thiệu và kiểm tra). */
export function lessonItems(p: PathItem): StudyItem[] {
  switch (p.kind) {
    case 'kana':
      return p.items.map((kana) => ({ kind: 'kana', cardId: `kana:${kana.id}`, deck: p.script === 'hiragana' ? 'kana-h' : 'kana-k', kana }));
    case 'vocab':
      return p.words.map((word) => ({ kind: 'word', cardId: `word:${word.id}`, deck: `vocab-${p.level}`, level: p.level, word }));
    case 'kanji':
      return p.kanji.map((kanji) => ({ kind: 'kanji', cardId: `kanji:${kanji.c}`, deck: `kanji-${p.level}`, level: p.level, kanji }));
    default:
      return [];
  }
}

/**
 * Hoàn thành bài: kết quả kiểm tra cuối bài là lần ôn đầu tiên của các mục mới
 * (đúng → Được, sai → Quên). Mục đã có trong lịch ôn thì giữ nguyên lịch.
 */
export async function completeLesson(
  id: string,
  results: Map<string, { item: StudyItem; correct: boolean }>,
  score: number,
  now = new Date(),
  db: NihongoDB = defaultDb,
): Promise<void> {
  for (const { item, correct } of results.values()) {
    const existing = await db.cards.get(item.cardId);
    if (existing && existing.fsrs.state !== State.New) continue;
    await rateItem(item, correct ? Rating.Good : Rating.Again, now, db);
  }
  const old = await db.lessons.get(id);
  await db.lessons.put({ id, completedAt: now.getTime(), bestScore: Math.max(score, old?.bestScore ?? 0) });
}

export async function setFlag(id: string, db: NihongoDB = defaultDb): Promise<void> {
  if (!(await db.flags.get(id))) await db.flags.put({ id, at: Date.now() });
}
