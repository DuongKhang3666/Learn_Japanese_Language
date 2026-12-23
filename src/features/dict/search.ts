import { isRomaji, toHiragana, toKatakana } from 'wanakana';
import { LEVELS, loadDict, loadDictExt, loadLevel, type DictEntry, type Level, type Word } from '../../data/content';

export interface DictResult {
  key: string;
  word: string;
  reading: string;
  meaning: string;
  /** Có trong danh sách JLPT (có nghĩa tiếng Việt nếu đã dịch). */
  jlpt?: { level: Level; word: Word };
  lang: 'vi' | 'en';
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .toLowerCase();

let jlptIndex: { level: Level; word: Word; viFold: string }[] | null = null;
async function jlptWords() {
  if (!jlptIndex) {
    jlptIndex = [];
    for (const lv of LEVELS) for (const w of (await loadLevel(lv)).vocab) jlptIndex.push({ level: lv, word: w, viFold: fold(w.vi ?? '') });
  }
  return jlptIndex;
}

/**
 * Tra từ offline: gõ kana, romaji (tự đổi sang kana), kanji, hoặc tiếng Việt (chỉ với từ JLPT đã dịch).
 * Từ JLPT đứng trước, sau đó tới JMdict (nghĩa tiếng Anh).
 */
export async function searchDict(query: string, limit = 60): Promise<DictResult[]> {
  const q = query.trim();
  if (!q) return [];
  const [dict, jlpt] = await Promise.all([loadDict(), jlptWords()]);
  const out: DictResult[] = [];
  const seen = new Set<string>();
  const push = (r: DictResult) => {
    if (seen.has(r.key) || out.length >= limit) return;
    seen.add(r.key);
    out.push(r);
  };

  const { jpForms, latin } = formsOf(q);

  // 1. Khớp chính xác chữ Nhật.
  if (jpForms.size) {
    for (const { level, word } of jlpt) {
      if (jpForms.has(word.w) || jpForms.has(word.r))
        push({ key: `${word.w}|${word.r}`, word: word.w, reading: word.r, meaning: word.vi ?? word.en, jlpt: { level, word }, lang: word.vi ? 'vi' : 'en' });
    }
    const starts: DictEntry[] = [];
    for (const e of dict) {
      const forms = [...e[0], ...e[1]];
      if (forms.some((f) => jpForms.has(f))) pushDict(e, push);
      else if (forms.some((f) => [...jpForms].some((j) => f.startsWith(j)))) starts.push(e);
    }
    // 2. Bắt đầu bằng chuỗi tìm.
    for (const { level, word } of jlpt) {
      if ([...jpForms].some((j) => word.w.startsWith(j) || word.r.startsWith(j)))
        push({ key: `${word.w}|${word.r}`, word: word.w, reading: word.r, meaning: word.vi ?? word.en, jlpt: { level, word }, lang: word.vi ? 'vi' : 'en' });
    }
    for (const e of starts.sort((a, b) => (a[0][0] ?? a[1][0]).length - (b[0][0] ?? b[1][0]).length)) pushDict(e, push);
  }

  // 3. Tìm theo nghĩa tiếng Việt (bỏ dấu), rồi tiếng Anh.
  if (latin || /[^　-鿿＀-￯]/.test(q)) {
    const rank = viRank(q);
    const hits = jlpt.flatMap((x) => {
      const r = x.word.vi ? rank(x.word.vi, x.viFold) : 9;
      return r < 9 ? [{ ...x, r }] : [];
    });
    for (const { level, word } of hits.sort((a, b) => a.r - b.r)) push({ key: `${word.w}|${word.r}`, word: word.w, reading: word.r, meaning: word.vi!, jlpt: { level, word }, lang: 'vi' });
    if (latin) {
      const reEn = wordRe(q);
      for (const e of dict) if (reEn.test(e[2])) pushDict(e, push);
    }
  }
  return out;
}

function pushDict(e: DictEntry, push: (r: DictResult) => void) {
  const word = e[0][0] ?? e[1][0];
  const reading = e[1][0];
  push({ key: `${word}|${reading}`, word, reading, meaning: e[2], lang: 'en' });
}

/** Lần tra gần nhất không có phần từ ít gặp (chưa tải về máy và đang mất mạng). */
export let extMissing = false;

/**
 * Tìm thêm trong phần từ ít gặp của JMdict (gần 200.000 mục). Tách riêng vì file nặng, chỉ tải khi tra từ điển lần đầu.
 */
export async function searchDictExt(query: string, limit = 60): Promise<DictResult[]> {
  const q = query.trim();
  if (!q) return [];
  const dict = await loadDictExt().catch((e) => {
    extMissing = true;
    throw e;
  });
  extMissing = false;
  const { jpForms, latin } = formsOf(q);
  const exact: DictEntry[] = [];
  const starts: DictEntry[] = [];
  const byMeaning: DictEntry[] = [];
  const reEn = latin && q.length > 2 ? wordRe(q) : null;
  for (const e of dict) {
    let hit = 0;
    for (const j of jpForms) {
      for (const list of [e[0], e[1]])
        for (const f of list) {
          if (f === j) hit = 2;
          else if (!hit && f.startsWith(j)) hit = 1;
        }
    }
    if (hit === 2) exact.push(e);
    else if (hit === 1) starts.push(e);
    else if (reEn && byMeaning.length < limit && reEn.test(e[2])) byMeaning.push(e);
  }
  starts.sort((a, b) => (a[0][0] ?? a[1][0]).length - (b[0][0] ?? b[1][0]).length);
  const out: DictResult[] = [];
  for (const e of [...exact, ...starts, ...byMeaning].slice(0, limit)) pushDict(e, (r) => out.push(r));
  return out;
}

/**
 * Xếp hạng nghĩa tiếng Việt theo chuỗi tìm, nhỏ hơn là khớp hơn, 9 = không khớp.
 * Gõ có dấu thì "ăn" không lẫn với "an ninh"; gõ không dấu thì khớp cả hai.
 */
export function viRank(query: string): (vi: string, folded?: string) => number {
  const q = query.trim().toLowerCase().normalize('NFC');
  const fq = fold(q);
  const marked = fq !== q;
  const word = (s: string) => new RegExp(`(^|[\\s,;(/])${escapeRe(s)}(?=$|[\\s,;)/])`);
  const start = (s: string) => new RegExp(`(^|[\\s,;(/])${escapeRe(s)}`);
  const [reWord, reStart, reWordF, reStartF] = [word(q), start(q), word(fq), start(fq)];
  return (vi, folded = fold(vi)) => {
    const raw = vi.toLowerCase().normalize('NFC');
    const senses = raw.split(/[,;]/).map((s) => s.replace(/\(.*?\)/g, '').trim());
    if (senses.includes(q)) return senses[0] === q ? 0 : 1;
    if (reWord.test(raw)) return 2;
    if (reStart.test(raw)) return 3;
    if (marked) return 9;
    if (folded.split(/[,;]/).some((s) => s.replace(/\(.*?\)/g, '').trim() === fq)) return 4;
    return reWordF.test(folded) ? 5 : reStartF.test(folded) ? 6 : 9;
  };
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRe = (q: string) => new RegExp(`\\b${escapeRe(q)}\\b`, 'i');

/** Các dạng chữ Nhật của chuỗi tìm: nguyên văn, hiragana, katakana (romaji được đổi sang kana). */
export function formsOf(q: string): { jpForms: Set<string>; latin: boolean } {
  const latin = /^[a-zA-Z\s'-]+$/.test(q);
  const kanaQ = latin && isRomaji(q) ? toHiragana(q.toLowerCase().replace(/\s+/g, '')) : toHiragana(q, { passRomaji: true });
  return { latin, jpForms: new Set([q, kanaQ, toKatakana(kanaQ)].filter((s) => s && !/[a-z]/i.test(s))) };
}

/** Tra nhanh một đoạn chữ (cho bài đọc): khớp chính xác, từ thông dụng trước rồi tới từ ít gặp. */
export async function lookupExact(text: string): Promise<DictResult | null> {
  const same = (r: DictResult) => r.word === text || r.reading === text;
  return (await searchDict(text, 5)).find(same) ?? (await searchDictExt(text, 5).catch(() => [])).find(same) ?? null;
}
