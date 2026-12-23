import { isRomaji, toHiragana, toKatakana } from 'wanakana';
import { isKanji, LEVELS, loadDict, loadDictExt, loadLevel, type DictEntry, type Level, type Word } from '../../data/content';
import { deinflect, fits } from './conjugate';

/** Một mục từ điển, đã nối với danh sách JLPT nếu có. */
export interface DictItem {
  id: string;
  kanji: string[];
  kana: string[];
  en: string;
  vi?: string;
  viFold: string;
  pos: string[];
  jlpt?: { level: Level; word: Word };
  /** Cùng cách đọc với một từ JLPT nhưng không chắc là cùng từ: không ghi cấp, cũng không nói là ngoài JLPT. */
  unsure?: boolean;
  /** Thuộc phần từ ít gặp. */
  rare?: boolean;
}

export interface DictResult {
  key: string;
  /** Cách viết khớp với chữ đang tra, không thì cách viết chính. */
  word: string;
  reading: string;
  meaning: string;
  lang: 'vi' | 'en';
  jlpt?: DictItem['jlpt'];
  unsure?: boolean;
  /** Cách viết khác, thường là chữ Hán của từ đang hiện bằng kana. */
  also?: string;
  /** Chữ đang tra là dạng đã chia của từ này: tên các bước chia. */
  via?: string;
  score: number;
  item: DictItem;
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .toLowerCase();

const STOP = new Set('the and for with from one out into not etc something someone oneself person thing'.split(' '));
/** Các từ chính trong nghĩa tiếng Anh, bỏ phần trong ngoặc. */
const keywords = (en: string) => (en.toLowerCase().replace(/\(.*?\)/g, '').match(/[a-z]{3,}/g) ?? []).filter((w) => !STOP.has(w));

interface Main {
  items: DictItem[];
  /** Tra theo chữ viết hoặc cách đọc. */
  byForm: Map<string, DictItem[]>;
}

const toItem = ([kanji, kana, en, pos, vi]: DictEntry, id: string): DictItem => ({ id, kanji, kana, en, vi, viFold: vi ? fold(vi) : '', pos: pos ? pos.split(' ') : [] });
/** Mọi từ JLPT theo "chữ|cách đọc". */
const jlptForms = new Map<string, { level: Level; word: Word }>();

/** JLPT ghi khác chữ với từ điển (可愛い và かわいい) thì đối chiếu theo kana, và nghĩa phải có chung từ chính để không lẫn từ đồng âm. */
function linkByKana(item: DictItem, loose: boolean) {
  for (const r of item.kana) {
    const hit = jlptForms.get(`${r}|${r}`);
    if (!hit) continue;
    const mine = new Set(keywords(item.en));
    if ((loose && !item.kanji.length) || keywords(hit.word.en).some((k) => mine.has(k))) return hit;
    item.unsure = true;
  }
}
const linkByKanji = (item: DictItem) => {
  for (const r of item.kana) for (const w of item.kanji) if (jlptForms.has(`${w}|${r}`)) return jlptForms.get(`${w}|${r}`);
};
const setJlpt = (item: DictItem, hit: NonNullable<DictItem['jlpt']>) => {
  item.jlpt = hit;
  item.unsure = false;
  item.vi = hit.word.vi ?? item.vi;
  item.viFold = fold(item.vi ?? '');
};

/** Các từ JLPT đã nối với một mục từ điển. */
const taken = new Set<string>();

let main: Promise<Main> | null = null;
/** Từ thông dụng và từ JLPT gộp làm một, dựng một lần khi mở từ điển. Giữ lời hứa để hai lần tra cùng lúc đều đợi nạp đủ. */
export function loadMain(): Promise<Main> {
  main ??= (async () => {
    const [dict, levels] = await Promise.all([loadDict(), Promise.all(LEVELS.map(async (level) => (await loadLevel(level)).vocab.map((word) => ({ level, word }))))]);
    const jlpt = levels.flat();
    for (const x of jlpt) jlptForms.set(`${x.word.w}|${x.word.r}`, x);
    const items = dict.map((e, i) => toItem(e, `m${i}`));
    for (const find of [linkByKanji, (x: DictItem) => linkByKana(x, true)])
      for (const item of items) {
        if (item.jlpt) continue;
        const hit = find(item);
        if (!hit) continue;
        if (taken.has(hit.word.id)) item.unsure = true;
        else {
          taken.add(hit.word.id);
          setJlpt(item, hit);
        }
      }
    // Từ JLPT không có trong phần thông dụng của JMdict.
    for (const { level, word } of jlpt)
      if (!taken.has(word.id)) {
        const item: DictItem = { id: `j${word.id}`, kanji: word.w === word.r ? [] : [word.w], kana: [word.r], en: word.en, viFold: '', pos: word.pos };
        setJlpt(item, { level, word });
        items.push(item);
      }
    const byForm = new Map<string, DictItem[]>();
    for (const item of items)
      for (const f of new Set([...item.kanji, ...item.kana, ...(item.jlpt ? [item.jlpt.word.w] : [])])) {
        const list = byForm.get(f);
        if (list) list.push(item);
        else byForm.set(f, [item]);
      }
    return { items, byForm };
  })().catch((e) => {
    main = null; // mất mạng giữa chừng thì lần sau nạp lại
    throw e;
  });
  return main;
}

/** Chuỗi tìm đã phân tích, dùng chung cho hai phần từ điển. */
function parseQuery(query: string) {
  const q = query.trim();
  const { jpForms, latin } = formsOf(q);
  /** Từ gốc nếu đang tra một dạng đã chia. */
  const origins = new Map<string, { type: string; steps: string[] }[]>();
  for (const f of jpForms) for (const o of deinflect(f)) origins.set(o.base, [...(origins.get(o.base) ?? []), o]);
  const wild = /[*?＊？]/.test(q) && q.replace(/[*?＊？]/g, '') ? new RegExp(`^${[...q].map((c) => (/[*＊]/.test(c) ? '.*' : /[?？]/.test(c) ? '.' : escapeRe(c))).join('')}$`) : null;
  const text = latin || /[^\u3000-\u9fff\uff00-\uffef]/.test(q);
  const qEn = q.toLowerCase().replace(/^(to|a|an|the) (?=.)/, '');
  return { q, jpForms, latin, origins, wild, rank: text && !wild ? viRank(q) : null, qEn: latin && qEn.length > 1 ? qEn : '', reEn: wordRe(qEn), kanji: [...q].some(isKanji) };
}
type Query = ReturnType<typeof parseQuery>;

/** Độ khớp tiếng Anh: đúng nghĩa đầu, đúng một nghĩa, có chứa từ đó. */
function enScore(en: string, { qEn, reEn }: Query): number {
  const low = en.toLowerCase();
  if (!low.includes(qEn)) return 99;
  // Ngoặc có thể lồng nhau: "dog (Canis (lupus) familiaris)".
  const senses = low.replace(/\([^()]*\)/g, '').replace(/\([^()]*\)/g, '').split(/\||;/).map((s) => s.trim().replace(/^(to|a|an|the) (?=.)/, ''));
  const at = senses.indexOf(qEn);
  return at === 0 ? 2.4 : at > 0 ? 3.4 : reEn.test(low) ? 7.5 : 99;
}
/** Hạng của nghĩa tiếng Việt đổi sang thang điểm chung. Gõ không dấu mà khớp thì đứng sau nghĩa tiếng Anh trùng khít. */
const VI_SCORE = [1, 1.3, 4, 5, 2.6, 6, 7, 99, 99, 99];

/** Điểm khớp, nhỏ hơn là khớp hơn; null = không khớp. */
function match(x: DictItem, p: Query): { score: number; form?: string; via?: string } | null {
  let score = 99;
  let form: string | undefined;
  let via: string | undefined;
  const take = (s: number, f?: string, v?: string) => {
    if (s < score) [score, form, via] = [s, f, v];
  };
  const forms = x.jlpt && !x.kanji.includes(x.jlpt.word.w) && !x.kana.includes(x.jlpt.word.w) ? [...x.kanji, x.jlpt.word.w, ...x.kana] : x.kanji.length ? [...x.kanji, ...x.kana] : x.kana;
  if (p.wild) {
    const f = forms.find((y) => p.wild!.test(y));
    return f ? { score: 3 + f.length / 20, form: f } : null;
  }
  if (p.jpForms.size)
    for (const f of forms) {
      if (p.jpForms.has(f)) take(0, f);
      else if (score > 0.5) {
        const o = p.origins.get(f)?.find((y) => !x.pos.length || fits(y.type, x.pos));
        if (o) take(0.5 + o.steps.length / 20, f, o.steps.join(', '));
        else if (score > 8)
          for (const j of p.jpForms) {
            if (f.startsWith(j)) take(8 + (f.length - j.length) / 50, f);
            else if (p.kanji && f.includes(j)) take(9 + f.length / 50, f);
          }
      }
    }
  if (p.rank && x.vi) {
    const r = p.rank(x.vi, x.viFold);
    // Nghĩa trùng khít: từ dễ (N5–N3) đứng trước dù nghĩa đó ghi thứ hai, để "lớn" ra 大きい chứ không ra 大幅.
    take(r === 0 && levelRank(x) > 2 ? 1.1 : r === 1 && levelRank(x) < 2 ? 1.05 : VI_SCORE[r]);
  }
  if (p.qEn && score > 2.4) take(enScore(x.en, p));
  return score < 99 ? { score, form, via } : null;
}

function toResult(x: DictItem, m: { score: number; form?: string; via?: string }): DictResult {
  const main = x.jlpt?.word.w ?? x.kanji[0] ?? x.kana[0];
  const isReading = !!m.form && x.kana.includes(m.form);
  const word = m.form && !isReading ? m.form : main;
  const reading = isReading ? m.form! : (x.jlpt?.word.r ?? x.kana[0]);
  return {
    key: x.id, word, reading, meaning: x.vi ?? x.en, lang: x.vi ? 'vi' : 'en', jlpt: x.jlpt, unsure: x.unsure || undefined,
    also: x.kana.includes(word) ? x.kanji[0] : undefined, via: m.via, score: m.score, item: x,
  };
}

const levelRank = (x: DictItem) => (x.jlpt ? LEVELS.indexOf(x.jlpt.level) : x.rare ? 7 : 5);
/** Khớp hơn đứng trước; ngang nhau thì từ dễ trước, ngắn trước. */
export const byScore = (a: DictResult, b: DictResult) => a.score - b.score || levelRank(a.item) - levelRank(b.item) || a.word.length - b.word.length;

function search(items: DictItem[], p: Query, limit: number): DictResult[] {
  const out: DictResult[] = [];
  for (const x of items) {
    const m = match(x, p);
    if (m) out.push(toResult(x, m));
  }
  return out.sort(byScore).slice(0, limit);
}

/** Tra từ JLPT và từ thông dụng: gõ kana, romaji, kanji, dạng đã chia, tiếng Việt, tiếng Anh, hoặc dùng * và ? thay chữ chưa biết. */
export async function searchDict(query: string, limit = 60): Promise<DictResult[]> {
  const p = parseQuery(query);
  return p.q ? search((await loadMain()).items, p, limit) : [];
}

/** Lần tra gần nhất không có phần từ ít gặp (chưa tải về máy và đang mất mạng). */
export let extMissing = false;

let ext: Promise<DictItem[]> | null = null;
function loadExt(): Promise<DictItem[]> {
  ext ??= Promise.all([loadDictExt(), loadMain()])
    .then(([dict]) =>
      dict.map((e, i) => {
        const item = toItem(e, `x${i}`);
        item.rare = true;
        const hit = linkByKanji(item) ?? linkByKana(item, false);
        if (hit && taken.has(hit.word.id)) item.unsure = true;
        else if (hit) {
          // Từ JLPT mà JMdict không xếp là thông dụng: cùng mã với mục đã có ở phần kia để không hiện hai lần.
          taken.add(hit.word.id);
          setJlpt(item, hit);
          item.id = `j${hit.word.id}`;
        }
        return item;
      }),
    )
    .catch((e) => {
      ext = null;
      throw e;
    });
  return ext;
}

/** Tìm thêm trong phần từ ít gặp của JMdict (gần 200.000 mục). Tách riêng vì file nặng, chỉ tải khi tra từ điển lần đầu. */
export async function searchDictExt(query: string, limit = 60): Promise<DictResult[]> {
  const p = parseQuery(query);
  if (!p.q) return [];
  const items = await loadExt().catch((e) => {
    extMissing = true;
    throw e;
  });
  extMissing = false;
  // Từ ít gặp đứng sau từ thông dụng khớp ngang nó.
  return search(items, p, limit).map((r) => ({ ...r, score: r.score + 0.45 }));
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
  const kanaQ = latin && isRomaji(q) ? toHiragana(q.toLowerCase().replace(/\s+/g, '')) : toHiragana(q);
  return { latin, jpForms: new Set([q, kanaQ, toKatakana(kanaQ)].filter((s) => s && !/[a-zA-Z\u00c0-\u1ef9*?＊？]/.test(s))) };
}

/** Tra nhanh một đoạn chữ (cho bài đọc): khớp chính xác hoặc là dạng chia, từ thông dụng trước rồi tới từ ít gặp. */
export async function lookupExact(text: string): Promise<DictResult | null> {
  const good = (r?: DictResult) => (r && r.score < 1.5 && (r.word === text || r.reading === text || r.via) ? r : null);
  return good((await searchDict(text, 1))[0]) ?? good((await searchDictExt(text, 1).catch(() => []))[0]);
}

/** Mọi mục có đúng cách viết và cách đọc này (từ đồng âm viết giống nhau thì có nhiều mục). */
export async function findEntries(word: string, reading: string): Promise<DictItem[]> {
  const same = (x: DictItem) => x.kana.includes(reading) && (x.kanji.includes(word) || (word === reading && !x.kanji.length) || x.kana.includes(word) || x.jlpt?.word.w === word);
  const common = ((await loadMain()).byForm.get(word) ?? []).filter(same);
  const rare = await loadExt().then((l) => l.filter(same)).catch(() => []);
  return [...common, ...rare];
}

/** Chữ có nhiều cách đọc cùng cấp: trong câu thì lấy cách đọc thường dùng. */
const USUAL: Record<string, string> = { 私: 'わたし', 何: 'なに', 今日: 'きょう', 明日: 'あした', 昨日: 'きのう', 一日: 'いちにち', 人: 'ひと', 家: 'いえ', 方: 'ほう' };
const PARTICLES = new Set('はがをにでとものへやかねよなぞさわ'.split('').concat(['から', 'まで', 'より', 'には', 'では', 'とは', 'です', 'でした', 'だ', 'だった', 'ます', 'ません', 'って', 'けど', 'ので', 'のに', 'など', 'だけ', 'しか', 'でも']));
const isJp = (c: string) => /[\u3041-\u30ff\u3400-\u9fff々ー]/.test(c);

/** Tách một câu hay cụm dài thành từng từ có trong từ điển, bỏ trợ từ. Trả về [] nếu chỉ có một từ. */
export async function splitSentence(query: string): Promise<DictResult[]> {
  const text = [...formsOf(query.trim()).jpForms][0]?.slice(0, 60) ?? '';
  if (text.length < 3) return [];
  const { byForm } = await loadMain();
  type Token = { from: number; cost: number; res?: DictResult };
  const best: (Token | undefined)[] = [{ from: -1, cost: 0 }];
  for (let i = 0; i < text.length; i++) {
    const here = best[i]!.cost;
    const put = (to: number, cost: number, res?: DictResult) => {
      if (!best[to] || here + cost < best[to]!.cost) best[to] = { from: i, cost: here + cost, res };
    };
    put(i + 1, isJp(text[i]) ? 30 : 0); // chữ không có trong từ điển
    for (let n = 1; n <= 14 && i + n <= text.length; n++) {
      const s = text.slice(i, i + n);
      if (PARTICLES.has(s)) put(i + n, 6);
      if (![...s].every(isJp)) break;
      // Từ viết toàn hiragana dễ trùng ngẫu nhiên nên tính đắt hơn, trừ khi thuộc JLPT.
      const price = (x: DictItem) => 10 + (/^[\u3041-\u309f]+$/.test(s) ? (n === 1 ? 16 : x.jlpt ? 2 : 8) : 0) + (x.jlpt ? LEVELS.indexOf(x.jlpt.level) / 10 : 1) +
        (USUAL[s] && !x.kana.includes(USUAL[s]) ? 1 : 0) +
        // Cách viết hiếm của từ thường viết kana, như 今日は của こんにちは.
        (x.jlpt && x.jlpt.word.w !== s && x.jlpt.word.w === x.jlpt.word.r && [...s].some(isKanji) ? 12 : 0);
      const hits = (byForm.get(s) ?? []).map((x) => ({ x, r: { score: 0, form: s }, c: price(x) }));
      if (n > 1)
        for (const o of deinflect(s)) for (const x of byForm.get(o.base) ?? []) if (fits(o.type, x.pos) && o.type !== 'na') hits.push({ x, r: { score: 0.5, form: o.base, via: o.steps.join(', ') } as never, c: price(x) + 1 + o.steps.length / 10 });
      const top = hits.sort((a, b) => a.c - b.c)[0];
      if (top) put(i + n, top.c, toResult(top.x, top.r));
    }
  }
  const out: DictResult[] = [];
  for (let i = text.length; i > 0; i = best[i]!.from) {
    const { res, from } = best[i]!;
    if (res) out.unshift({ ...res, key: `${from}-${res.key}` });
  }
  return out.length > 1 ? out : [];
}
