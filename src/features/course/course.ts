import { Rating, State } from 'ts-fsrs';
import { GROUP_LABEL, groupsOf, kanaOf, type Kana, type Script } from '../../data/kana';
import { LEVELS, loadDialogues, loadLevel, loadReadingIndex, type Dialogue, type GrammarPoint, type KanjiEntry, type Level, type ReadingInfo, type Word } from '../../data/content';
import { TOPIC_LABEL } from '../../data/topics';
import { db as defaultDb, type NihongoDB } from '../../db';
import type { StudyItem } from '../decks/decks';
import { rateItem } from '../review/srs';

/**
 * Lộ trình học, đi theo thứ tự:
 *  Bước 1: bảng chữ (Hiragana rồi Katakana, chia theo nhóm, mỗi bài ≤ 10 chữ).
 *  Bước 2: từng cấp N5 → N1. Từ vựng xếp theo chủ đề; mỗi chương là một chủ đề, gồm vài bài khoảng 10 từ.
 *  Bài kanji, ngữ pháp, hội thoại rải đều giữa các bài từ vựng; mỗi chương kết thúc bằng một bài đọc.
 *  Các bài đọc còn lại nằm ở thư viện bài đọc.
 */
interface Base {
  id: string;
  /** Tên chương, để gom nhóm trên trang lộ trình. */
  unit: string;
}
export type PathItem =
  | (Base & { kind: 'kana'; title: string; sub: string; script: Script; items: Kana[] })
  | (Base & { kind: 'vocab'; level: Level; lesson: number; topic: string; words: Word[] })
  | (Base & { kind: 'kanji'; level: Level; lesson: number; kanji: KanjiEntry[] })
  | (Base & { kind: 'grammar'; level: Level; grammar: GrammarPoint })
  | (Base & { kind: 'reading'; level: Level; reading: ReadingInfo })
  | (Base & { kind: 'dialogue'; level: Level; dialogue: Dialogue });

export const WORDS_PER_LESSON = 10;
export const KANJI_PER_LESSON = 5;

const chunk = <T,>(list: T[], n: number): T[][] => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
/** Chia đều thành các phần khoảng n mục, không để phần cuối lẻ vài mục. */
export function chunkEven<T>(list: T[], n: number): T[][] {
  const k = Math.max(1, Math.round(list.length / n));
  return Array.from({ length: k }, (_, i) => list.slice(Math.round((i * list.length) / k), Math.round(((i + 1) * list.length) / k)));
}

export const grammarFlag = (lv: Level, id: string) => `g:${lv}:${id}`;
export const readingFlag = (id: string) => `r:${id}`;
export const dialogueFlag = (id: string) => `d:${id}`;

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
          unit: name,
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
  if (!levelCache.has(lv)) {
    const p = buildLevelPath(lv);
    p.catch(() => levelCache.delete(lv)); // mất mạng thì lần sau thử lại
    levelCache.set(lv, p);
  }
  return levelCache.get(lv)!;
}

async function buildLevelPath(lv: Level): Promise<PathItem[]> {
  const [data, readingIndex, dialogues] = await Promise.all([
    loadLevel(lv),
    loadReadingIndex(),
    loadDialogues(),
  ]);

  // Dữ liệu đã xếp theo chủ đề lúc dựng: các từ liền nhau cùng chủ đề là một chương.
  const units: { topic: string; words: Word[] }[] = [];
  for (const w of data.vocab) {
    const t = w.t ?? 'z';
    const last = units[units.length - 1];
    if (last && last.topic === t && last.words.length < 4 * WORDS_PER_LESSON) last.words.push(w);
    else units.push({ topic: t, words: [w] });
  }
  const vocab: { unit: string; topic: string; words: Word[]; unitEnd: boolean }[] = [];
  units.forEach((u, i) => {
    const parts = chunkEven(u.words, WORDS_PER_LESSON);
    parts.forEach((words, k) => vocab.push({ unit: `Chương ${i + 1} · ${TOPIC_LABEL.get(u.topic) ?? 'Từ khác'}`, topic: u.topic, words, unitEnd: k === parts.length - 1 }));
  });

  const L = vocab.length;
  type Draft = PathItem extends infer P ? (P extends PathItem ? Omit<P, 'unit'> : never) : never;
  const after = new Map<number, Draft[]>();
  const add = (at: number, p: Draft) => {
    const k = Math.min(L, Math.max(1, at));
    if (!after.has(k)) after.set(k, []);
    after.get(k)!.push(p);
  };
  // Rải đều: mục thứ i (trong n mục) đặt sau bài từ vựng thứ ceil((i + 1) * L / n).
  const spread = (i: number, n: number) => Math.ceil(((i + 1) * L) / n);

  const kanjiLessons = chunk(data.kanji, KANJI_PER_LESSON);
  kanjiLessons.forEach((kanji, i) => add(spread(i, kanjiLessons.length), { kind: 'kanji', id: `${lv}-k${i + 1}`, level: lv, lesson: i + 1, kanji }));
  data.grammar.forEach((g, i) => add(spread(i, data.grammar.length), { kind: 'grammar', id: grammarFlag(lv, g.id), level: lv, grammar: g }));
  const talks = dialogues.filter((d) => d.level === lv);
  talks.forEach((d, i) => add(spread(i, talks.length), { kind: 'dialogue', id: dialogueFlag(d.id), level: lv, dialogue: d }));

  // Mỗi chương một bài đọc, chọn đều từ danh sách (đã xếp dễ trước, khó sau).
  const readings = readingIndex.filter((x) => x.level === lv && !x.k);
  const ends = vocab.flatMap((v, i) => (v.unitEnd ? [i + 1] : []));
  const n = Math.min(readings.length, ends.length);
  for (let i = 0; i < n; i++) {
    const r = readings[Math.floor((i * readings.length) / n)];
    add(ends[Math.floor(((i + 1) * ends.length) / n) - 1], { kind: 'reading', id: readingFlag(r.id), level: lv, reading: r });
  }

  const out: PathItem[] = [];
  vocab.forEach((v, i) => {
    out.push({ kind: 'vocab', id: vocabLessonId(lv, v.words), unit: v.unit, level: lv, lesson: i + 1, topic: v.topic, words: v.words });
    for (const p of after.get(i + 1) ?? []) out.push({ ...p, unit: v.unit } as PathItem);
  });
  return out;
}

/** Id bài từ vựng theo từ đầu tiên, nên thêm bớt từ ở chỗ khác không làm lệch tiến độ. */
const vocabLessonId = (lv: Level, words: Word[]) => `${lv}-w-${words[0].id}`;

/**
 * Id các mục đã xong (bài học + cờ ngữ pháp, bài đọc, hội thoại).
 * Bài từ vựng cũng tính là xong khi mọi từ trong bài đã vào lịch ôn: nhờ vậy tiến độ của bản cũ
 * (chia bài theo thứ tự khác) vẫn được giữ.
 */
export async function doneIds(db: NihongoDB = defaultDb): Promise<Set<string>> {
  const [lessons, flags, words] = await Promise.all([
    db.lessons.toCollection().primaryKeys(),
    db.flags.toCollection().primaryKeys(),
    db.cards.where('type').equals('word').primaryKeys(),
  ]);
  const done = new Set([...lessons, ...flags].map(String));
  const known = new Set(words.map(String));
  if (known.size)
    for (const lv of LEVELS)
      for (const p of await levelPath(lv)) if (p.kind === 'vocab' && !done.has(p.id) && p.words.every((w) => known.has(`word:${w.id}`))) done.add(p.id);
  return done;
}

const levelOfId = (id: string): Level | null => {
  const m = /^(?:g:|r:|d:)?(n[1-5])/.exec(id);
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
    case 'dialogue':
      return `/dialogue/${p.dialogue.id}`;
    default:
      return `/lesson/${p.id}`;
  }
}

export function itemTitle(p: PathItem): string {
  switch (p.kind) {
    case 'kana':
      return p.title;
    case 'vocab':
      return `Từ vựng ${p.level.toUpperCase()} · Bài ${p.lesson}`;
    case 'kanji':
      return `Kanji ${p.level.toUpperCase()} · Bài ${p.lesson}`;
    case 'grammar':
      return `Ngữ pháp · ${p.grammar.p}`;
    case 'reading':
      return `Bài đọc · ${p.reading.title}`;
    case 'dialogue':
      return `Hội thoại · ${p.dialogue.title}`;
  }
}

/** Tên ngắn trên lộ trình (thẻ cấp đã ghi cấp nên không nhắc lại). */
export function itemRow(p: PathItem): { title: string; sub: string; jpTitle?: boolean; jpSub?: boolean } {
  switch (p.kind) {
    case 'kana':
      return { title: p.title.split(' · ')[1] ?? p.title, sub: p.sub, jpSub: true };
    case 'vocab':
      return { title: `Từ vựng, bài ${p.lesson}`, sub: p.words.map((w) => w.w).join('、'), jpSub: true };
    case 'kanji':
      return { title: `Kanji, bài ${p.lesson}`, sub: p.kanji.map((k) => k.c).join(' '), jpSub: true };
    case 'grammar':
      return { title: p.grammar.p, sub: itemSub(p), jpTitle: true };
    case 'reading':
      return { title: p.reading.title, sub: itemSub(p), jpTitle: true };
    case 'dialogue':
      return { title: p.dialogue.title, sub: itemSub(p), jpTitle: true };
  }
}

const HAN = /\p{Script=Han}/u;

/** Nội dung thẻ "học tiếp" ở trang chủ. `known`: id các thẻ đã vào lịch ôn. */
export function itemHead(p: PathItem, known: ReadonlySet<string> = new Set()): { where: string; title: string; sub: string; char: string; jpTitle?: boolean; /** Mã chủ đề, để tô màu. */ topic?: string } {
  const items = lessonItems(p);
  const fresh = items.filter((it) => !known.has(it.cardId));
  const count = (unit: string) => {
    const old = items.length - fresh.length;
    if (!fresh.length) return `${old} ${unit} đã biết, có kiểm tra cuối bài`;
    return `${fresh.length} ${unit} mới${old ? `, ${old} ${unit} đã biết` : ''}, có kiểm tra cuối bài`;
  };
  const pick = (text: string) => [...text].find((c) => HAN.test(c)) ?? [...text][0] ?? '学';
  const lv = p.kind === 'kana' ? '' : p.level.toUpperCase();
  switch (p.kind) {
    case 'kana':
      return { where: 'Bảng chữ cái', title: p.title.replace(' · ', ': '), sub: count('chữ'), char: (fresh[0]?.kind === 'kana' ? fresh[0].kana : p.items[0]).char };
    case 'vocab':
      return { where: `${lv}, bài ${p.lesson}`, title: TOPIC_LABEL.get(p.topic) ?? 'Từ khác', topic: p.topic, sub: count('từ'), char: pick(fresh.map((it) => (it.kind === 'word' ? it.word.w : '')).join('') || p.words[0].w) };
    case 'kanji':
      return { where: `${lv}, kanji bài ${p.lesson}`, title: `Kanji ${p.kanji.map((k) => k.c).join('・')}`, sub: count('chữ'), char: (fresh[0]?.kind === 'kanji' ? fresh[0].kanji : p.kanji[0]).c };
    case 'grammar':
      return { where: `${lv}, ngữ pháp`, title: p.grammar.p, sub: itemSub(p), char: '文', jpTitle: true };
    case 'reading':
      return { where: `${lv}, bài đọc`, title: p.reading.title, sub: itemSub(p), char: pick(p.reading.title), jpTitle: true };
    case 'dialogue':
      return { where: `${lv}, hội thoại`, title: p.dialogue.title, sub: itemSub(p), char: pick(p.dialogue.title), jpTitle: true };
  }
}

export function itemSub(p: PathItem): string {
  switch (p.kind) {
    case 'kana':
      return p.sub;
    case 'vocab':
      return `${TOPIC_LABEL.get(p.topic) ?? 'Từ khác'} · ${p.words.length} từ`;
    case 'kanji':
      return p.kanji.map((k) => k.c).join(' ');
    case 'grammar':
      return p.grammar.vi ?? p.grammar.en;
    case 'reading':
      return p.reading.titleVi;
    case 'dialogue':
      return p.dialogue.titleVi;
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
