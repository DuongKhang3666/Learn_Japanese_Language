import { isRomaji, toHiragana, toKatakana } from 'wanakana';
import { LEVELS, loadDict, loadLevel, type DictEntry, type Level, type Word } from '../../data/content';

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

  const latin = /^[a-zA-Z\s'-]+$/.test(q);
  const kanaQ = latin && isRomaji(q) ? toHiragana(q.toLowerCase().replace(/\s+/g, '')) : toHiragana(q, { passRomaji: true });
  const kataQ = toKatakana(kanaQ);
  const jpForms = new Set([q, kanaQ, kataQ].filter((s) => s && !/[a-z]/i.test(s)));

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
    const fq = fold(q);
    const re = new RegExp(`(^|[\\s,;(])${fq.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
    for (const { level, word, viFold } of jlpt)
      if (viFold && re.test(viFold))
        push({ key: `${word.w}|${word.r}`, word: word.w, reading: word.r, meaning: word.vi!, jlpt: { level, word }, lang: 'vi' });
    if (latin) {
      const reEn = new RegExp(`\\b${q.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
      for (const e of dict) if (reEn.test(e[2].toLowerCase())) pushDict(e, push);
    }
  }
  return out;
}

function pushDict(e: DictEntry, push: (r: DictResult) => void) {
  const word = e[0][0] ?? e[1][0];
  const reading = e[1][0];
  push({ key: `${word}|${reading}`, word, reading, meaning: e[2], lang: 'en' });
}

/** Tra nhanh một đoạn chữ (cho bài đọc): khớp chính xác. */
export async function lookupExact(text: string): Promise<DictResult | null> {
  const res = await searchDict(text, 5);
  return res.find((r) => r.word === text || r.reading === text) ?? null;
}
