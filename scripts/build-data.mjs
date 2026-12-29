// Dựng toàn bộ dữ liệu trong public/data từ các nguồn mở. Chạy: node scripts/build-data.mjs
// Nguồn được tải về scripts/.cache (không commit). Kết quả trong public/data được commit.
//
//  - OpenJLPT 0.3.0 (CC BY-SA 4.0): từ vựng, kanji, ngữ pháp N5–N1, ví dụ Tatoeba có furigana
//  - KanjiVG (CC BY-SA 3.0): nét chữ kana và kanji
//  - Unihan (Unicode License): âm Hán Việt (kVietnamese, tra cả dạng cũ kJapaneseOldVariant)
//  - JMdict qua jmdict-simplified (CC BY-SA 4.0): từ điển offline, bản mới nhất lúc dựng
//  - Tatoeba (CC BY 2.0 FR): bản dịch tiếng Việt có sẵn của câu ví dụ
//  - Kanjium accents.txt (CC BY-SA 4.0): trọng âm
//  - content/ (AI tạo, sửa dần): nghĩa và câu dịch tiếng Việt, chủ đề, mẹo nhớ, bài đọc, hội thoại, ngữ pháp bổ sung

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { unzipSync, strFromU8 } from 'fflate';
import kuromoji from 'kuromoji';
import { annotateNumbers, fixReading } from './readings-fix.mjs';
import { buildParts, loadConfuse, loadExamBank, loadGenres, loadMistakes, loadModernWords, loadWordExamples, loadRadicals, loadScenes, loadSpeakTests, makeTiler, unihanTables } from './extras.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, 'scripts/.cache');
const OUT = join(ROOT, 'public/data');
const CONTENT = join(ROOT, 'content');
const LEVELS = ['n5', 'n4', 'n3', 'n2', 'n1'];

const SOURCES = {
  openjlpt: 'https://raw.githubusercontent.com/evanclan/OpenJLPT/main/data/json',
  kanjivg: 'https://github.com/KanjiVG/kanjivg/releases/download/r20260714/kanjivg-20260714-main.zip',
  unihan: 'https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip',
  jmdict: 'https://github.com/scriptin/jmdict-simplified/releases/download/3.6.2%2B20261221203755/jmdict-eng-3.6.2%2B20261221203755.json.zip',
  tatoebaLinks: 'https://downloads.tatoeba.org/exports/per_language/jpn/jpn-vie_links.tsv.bz2',
  tatoebaVie: 'https://downloads.tatoeba.org/exports/per_language/vie/vie_sentences.tsv.bz2',
  accents: 'https://raw.githubusercontent.com/mvf/kanjium/master/data/source_files/raw/accents.txt',
};

async function cached(name, url) {
  const file = join(CACHE, name);
  if (!existsSync(file)) {
    mkdirSync(dirname(file), { recursive: true });
    console.log('Tải', url);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Không tải được ${url}: ${res.status}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return readFileSync(file);
}

const json = (buf) => JSON.parse(buf.toString('utf8'));
const write = (name, data) => {
  const file = join(OUT, name);
  mkdirSync(dirname(file), { recursive: true });
  const text = JSON.stringify(data);
  writeFileSync(file, text);
  console.log(`  ${name}  ${(text.length / 1024).toFixed(0)} KB`);
};

/** content/vi/*.tsv: "id<TAB>nghĩa" (dòng # là chú thích). */
function readTsv(name) {
  const file = join(CONTENT, 'vi', name);
  const map = new Map();
  if (!existsSync(file)) return map;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [id, ...rest] = line.split('\t');
    map.set(id.trim(), rest.join('\t').trim());
  }
  return map;
}

// ---------- Hán Việt ----------
async function loadHanViet() {
  const zip = unzipSync(await cached('Unihan.zip', SOURCES.unihan), {
    filter: (f) => f.name === 'Unihan_Readings.txt' || f.name === 'Unihan_Variants.txt',
  });
  const cp = (s) => String.fromCodePoint(parseInt(s.slice(2), 16));
  const viet = new Map();
  for (const line of strFromU8(zip['Unihan_Readings.txt']).split('\n')) {
    const p = line.split('\t');
    if (p[1] === 'kVietnamese' && p[0].startsWith('U+')) viet.set(cp(p[0]), p[2].split(' '));
  }
  const old = new Map();
  for (const line of strFromU8(zip['Unihan_Variants.txt']).split('\n')) {
    const p = line.split('\t');
    if ((p[1] === 'kJapaneseOldVariant' || p[1] === 'kTraditionalVariant') && p[0].startsWith('U+') && !old.has(cp(p[0])))
      old.set(cp(p[0]), p[2].split(' ').map((v) => cp(v.split('<')[0])));
  }
  const overrides = readTsv('hanviet.tsv');
  return (ch) => {
    if (overrides.has(ch)) return overrides.get(ch) === '-' ? '' : overrides.get(ch);
    const r = viet.get(ch) ?? old.get(ch)?.map((o) => viet.get(o)).find(Boolean);
    return r ? r.slice(0, 2).join(', ').toUpperCase() : '';
  };
}

// ---------- KanjiVG ----------
async function loadStrokes() {
  const zip = unzipSync(await cached('kanjivg-20260714-main.zip', SOURCES.kanjivg), {
    filter: (f) => /^kanji\/[0-9a-f]{5}\.svg$/.test(f.name),
  });
  return (ch, raw = false) => {
    const hex = ch.codePointAt(0).toString(16).padStart(5, '0');
    const svg = zip[`kanji/${hex}.svg`];
    if (!svg) return null;
    const text = strFromU8(svg);
    if (raw) return text;
    return [...text.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1].replace(/\s+/g, ' ').trim());
  };
}

// ---------- Kanjium ----------
async function loadPitch() {
  const text = (await cached('accents.txt', SOURCES.accents)).toString('utf8');
  const map = new Map();
  for (const line of text.split('\n')) {
    const [word, reading, accents] = line.trim().split('\t');
    if (!word || !accents) continue;
    const nums = accents.split(',').map((a) => parseInt(a.replace(/\D/g, ''), 10)).filter((n) => !Number.isNaN(n));
    if (!nums.length) continue;
    const key = `${word}\t${reading || word}`;
    if (!map.has(key)) map.set(key, [...new Set(nums)]);
  }
  return (word, reading) => map.get(`${word}\t${reading}`) ?? map.get(`${reading}\t${reading}`) ?? null;
}

// ---------- Tatoeba: câu tiếng Nhật đã có người dịch sang tiếng Việt ----------
/** Giải nén .bz2 bằng lệnh bzip2 (có sẵn trong Git Bash, macOS, Linux). Không có thì bỏ qua nguồn này. */
function bunzip(buf) {
  for (const cmd of ['bzip2', 'C:/Program Files/Git/usr/bin/bzip2.exe'])
    try {
      return execFileSync(cmd, ['-dc'], { input: buf, maxBuffer: 1 << 28 }).toString('utf8');
    } catch {
      /* thử lệnh kế tiếp */
    }
  console.warn('Không có bzip2: bỏ qua bản dịch Tatoeba');
  return '';
}
async function loadTatoeba() {
  const vie = new Map();
  for (const l of bunzip(await cached('vie_sentences.tsv.bz2', SOURCES.tatoebaVie)).split('\n')) {
    const [id, , text] = l.split('\t');
    if (text) vie.set(id, text.trim());
  }
  const out = new Map();
  for (const l of bunzip(await cached('jpn-vie_links.tsv.bz2', SOURCES.tatoebaLinks)).split('\n')) {
    const [ja, vi] = l.split('\t');
    if (vie.has(vi) && !out.has(Number(ja))) out.set(Number(ja), vie.get(vi));
  }
  return out;
}

// ---------- Việt hoá phần cấu trúc ngữ pháp của OpenJLPT ----------
const FORM_VI = [
  ['potential of the same verb', 'thể khả năng của cùng động từ'], ['same verb', 'cùng động từ'], ['potential form', 'thể khả năng'],
  ['ichidan verbs', 'động từ nhóm 2'], ['short form', 'thể ngắn'], ['final u', 'âm u cuối'], ['Verb-dict', 'V-る'], ['Verb-nai stem', 'V-ない (bỏ ない)'],
  ['Verb-nai', 'V-ない'], ['Verb-stem', 'V-ます (bỏ ます)'], ['Verb-ta', 'V-た'], ['Verb-te', 'V-て'], ['Verb-ba', 'V-ば'],
  ['Verb-plain', 'V thể thường'], ['Verb-volitional', 'V ý chí'], ['i-Adj stem', 'A-い (bỏ い)'], ['i-Adj-ku', 'A-く'], ['i-Adj', 'A-い'],
  ['na-Adj', 'A-な'], ['Question word', 'Từ để hỏi'], ['Sentence', 'Câu'], ['Noun', 'N'], ['Group', 'nhóm'], ['giver', 'người cho'],
  ['receiver', 'người nhận'], ['quantity', 'số lượng'], ['number', 'số'], ['counter', 'từ đếm'], ['particle', 'trợ từ'], ['plain', 'thể thường'],
];
const PATTERN_VI = {
  subject: 'chủ ngữ', time: 'thời gian', destination: 'nơi đến', 'place of existence': 'nơi tồn tại', 'indirect object': 'đối tượng nhận',
  frequency: 'tần suất', 'place of action': 'nơi diễn ra', means: 'phương tiện', and: 'và', with: 'cùng với', or: 'hoặc', possessive: 'sở hữu',
  from: 'từ', until: 'đến', question: 'câu hỏi', while: 'trong khi', reason: 'lý do', but: 'nhưng', decide: 'quyết định', approximately: 'khoảng',
  'na-adjective': 'tính từ な', named: 'tên là', appearance: 'trông có vẻ', hearsay: 'nghe nói', 'hearsay/conjecture': 'nghe nói, suy đoán',
  potential: 'khả năng', passive: 'bị động', prohibition: 'cấm', conditional: 'điều kiện', although: 'mặc dù', purpose: 'mục đích',
  'embedded question': 'câu hỏi lồng', emphasis: 'nhấn mạnh', nominalizer: 'danh từ hoá', suggestion: 'gợi ý', make: 'bắt, cho làm',
  instruction: 'chỉ dẫn', 'typical of': 'đúng chất', like: 'giống như', extent: 'mức độ', even: 'thậm chí',
};
const formVi = (form) => FORM_VI.reduce((s, [en, vi]) => s.replace(new RegExp(`(?<![A-Za-z])${en}(?![A-Za-z])`, 'g'), vi), form);
const patternVi = (p) => p.replace(/([（(])([A-Za-z /-]+)([）)])/g, (all, a, en, b) => (PATTERN_VI[en] ? a + PATTERN_VI[en] + b : all));

// ---------- Nội dung tự viết (content/*.txt) ----------
/** Xáo đáp án theo cách cố định (theo nội dung câu hỏi), để mỗi lần dựng cho kết quả giống nhau. */
function question(line, where) {
  const [q, ...opts] = line.slice(1).split('|').map((x) => x.trim());
  if (opts.length < 2 || new Set(opts).size !== opts.length) throw new Error(`${where}: câu hỏi lỗi: ${line}`);
  let h = 0;
  for (const c of q + opts.join('')) h = (h * 31 + c.codePointAt(0)) >>> 0;
  const order = opts.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    // Bộ trộn mulberry32 (Math.imul để không mất chính xác khi vượt 2^53).
    h = (h + 0x6d2b79f5) >>> 0;
    let t = Math.imul(h ^ (h >>> 15), h | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const j = ((t ^ (t >>> 14)) >>> 0) % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { q, options: order.map((i) => opts[i]), answer: order.indexOf(0) };
}
/** Đọc file chia khối bằng dòng "#id|…"; trả về [các trường tiêu đề, các dòng còn lại]. */
function blocks(file) {
  if (!existsSync(file)) return [];
  const out = [];
  for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('//')) continue;
    if (line.startsWith('#')) out.push([line.slice(1).split('|').map((x) => x.trim()), []]);
    else if (out.length) out[out.length - 1][1].push(line);
  }
  return out;
}
const RUBY = /\{([^|{}]+)\|([^{}]+)\}/g;
const plain = (t) => t.replace(RUBY, '$1');


/**
 * Xếp từ theo chủ đề. Chủ đề nhiều từ được cắt thành các chương tối đa 40 từ, học xoay vòng các chủ đề:
 * chương 1 của mọi chủ đề, rồi chương 2… Trong chương, các từ đọc giống nhau (熱い/暑い/厚い) được tách sang bài khác nhau.
 */
function orderByTopic(vocab, order) {
  const groups = new Map();
  for (const w of vocab) {
    if (!groups.has(w.t)) groups.set(w.t, []);
    groups.get(w.t).push(w);
  }
  const keys = [...groups.keys()].sort((a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99));
  const waves = [];
  for (const k of keys) {
    const list = groups.get(k);
    const parts = Math.ceil(list.length / 40);
    // Rải đều từ vào các chương và các bài (bước nhảy) để hai từ cạnh nhau theo bảng あいうえお không học cùng lúc.
    for (let p = 0; p < parts; p++) {
      const chunk = list.filter((_, i) => i % parts === p);
      const lessons = Math.max(1, Math.round(chunk.length / 10));
      const mixed = Array.from({ length: lessons }, (_, l) => chunk.filter((_, i) => i % lessons === l)).flat();
      (waves[p] ??= []).push(mixed);
    }
  }
  return waves.flat(2);
}

async function main() {
  const hanviet = await loadHanViet();
  const strokesOf = await loadStrokes();
  const pitchOf = await loadPitch();
  const tatoeba = await loadTatoeba();
  const { TOPIC_ORDER } = await import('../src/data/topics.ts');
  const topics = readTsv('../topics.tsv');
  const grammarGroups = readTsv('../grammar-groups.tsv');
  const vocabExtra = JSON.parse(readFileSync(join(CONTENT, 'vocab-extra.json'), 'utf8'));
  const modernWords = loadModernWords(join(CONTENT, 'vocab-modern.tsv'), (s) => 'm' + createHash('sha1').update(s).digest('hex').slice(0, 9));
  const wordExamples = loadWordExamples(join(CONTENT, 'vocab-examples.tsv'));
  const sentencesVi = readTsv('sentences.tsv');
  /** Câu dịch: ưu tiên bản người dịch ở Tatoeba, rồi tới bản trong content/. */
  const exVi = (e) => tatoeba.get(e.tatoeba_id) ?? sentencesVi.get(e.ja);

  const tokenizer = await new Promise((res, rej) =>
    kuromoji.builder({ dicPath: join(ROOT, 'node_modules/kuromoji/dict') }).build((err, t) => (err ? rej(err) : res(t))),
  );
  const tile = makeTiler(tokenizer);
  const ex = (e, vi) => ({ ja: e.ja, f: e.furigana ?? e.ja, en: e.en ?? '', ...(vi ? { vi } : {}), ...tile(e.ja) });
  const kataToHira = (s) => s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  const HAS_KANJI = /[\u4e00-\u9fff々]/;
  /** Tách từ; chỗ ghi sẵn {漢字|かな} thì giữ nguyên cách đọc đó. */
  const tokenize = (text) => {
    const out = [];
    const sentence = text.replace(RUBY, '$1');
    let pos = 0;
    text = annotateNumbers(text);
    const plainPart = (part) => {
      for (const t of part ? tokenizer.tokenize(part) : []) {
        const before = sentence.slice(0, pos);
        pos += t.surface_form.length;
        const tok = { s: t.surface_form };
        if (t.basic_form && t.basic_form !== '*' && t.basic_form !== t.surface_form) tok.b = t.basic_form;
        if (HAS_KANJI.test(t.surface_form) && t.reading && t.reading !== '*') tok.f = fixReading(t.surface_form, kataToHira(t.reading), before, sentence.slice(pos));
        if (['助詞', '助動詞', '記号'].includes(t.pos)) tok.x = 1;
        out.push(tok);
      }
    };
    let last = 0;
    for (const m of text.matchAll(RUBY)) {
      plainPart(text.slice(last, m.index));
      out.push({ s: m[1], f: m[2] });
      pos += m[1].length;
      last = m.index + m[0].length;
    }
    plainPart(text.slice(last));
    return out;
  };
  /** Gắn furigana dạng {漢字|かんじ}, chỉ phủ phần kanji. */
  const furigana = (text) =>
    tokenize(text)
      .map(({ s, f }) => {
        if (!f) return s;
        let a = 0;
        let b = 0;
        while (a < s.length && s[a] === f[a] && !HAS_KANJI.test(s[a])) a++;
        while (b < s.length - a && b < f.length - a && s[s.length - 1 - b] === f[f.length - 1 - b]) b++;
        return `${s.slice(0, a)}{${s.slice(a, s.length - b)}|${f.slice(a, f.length - b)}}${s.slice(s.length - b)}`;
      })
      .join('');

  // Số chữ Hán khó hơn cấp đang học, để chọn câu ví dụ dễ hơn.
  const levelOf = new Map();
  for (const [i, lv] of LEVELS.entries()) for (const k of json(await cached(`openjlpt/kanji/${lv}.json`, `${SOURCES.openjlpt}/kanji/${lv}.json`))) if (!levelOf.has(k.character)) levelOf.set(k.character, i);
  const hardKanji = (text, lv) => [...text].filter((c) => HAS_KANJI.test(c) && (levelOf.get(c) ?? 5) > LEVELS.indexOf(lv)).length;

  // Kana: lấy nét của từng ký tự đơn (âm ghép = ghép các ký tự).
  const kanaChars = new Set();
  const { ALL_KANA } = await import('../src/data/kana.ts');
  for (const k of ALL_KANA) for (const ch of k.char) kanaChars.add(ch);
  const kanaStrokes = {};
  const missing = [];
  for (const ch of kanaChars) {
    const s = strokesOf(ch);
    if (s) kanaStrokes[ch] = s;
    else missing.push(ch);
  }
  if (missing.length) throw new Error('KanjiVG thiếu nét cho: ' + missing.join(' '));
  write('strokes/kana.json', kanaStrokes);

  const report = { vocab: {}, kanji: {}, grammar: {}, pitch: 0, pitchTotal: 0, viVocab: 0, viGrammar: 0, viKanji: 0, sent: 0, viSent: 0, hanviet: 0 };
  const allWords = [];
  const levelData = {};

  // Bảng tra kanji gọn cho mọi cấp: chữ → [Hán Việt, nghĩa, cấp, số nét].
  const kanjiIndex = {};
  for (const lv of LEVELS) {
    const vocabVi = readTsv(`vocab-${lv}.tsv`);
    const kanjiVi = readTsv(`kanji-${lv}.tsv`);
    const grammarVi = readTsv(`grammar-${lv}.tsv`);
    const grammarNoteVi = readTsv(`grammar-notes-${lv}.tsv`);

    // Từ cơ bản mà OpenJLPT bỏ sót (父, 母, 顔, tên các tháng).
    const extra = vocabExtra.filter((v) => v.level === lv.toUpperCase());
    for (const v of extra) {
      vocabVi.set(v.id, v.vi);
      topics.set(v.id, v.topic);
    }
    const modern = modernWords.filter((v) => v.level === lv);
    for (const v of modern) {
      vocabVi.set(v.id, v.vi);
      topics.set(v.id, v.topic);
    }
    const vocabSrc = [...json(await cached(`openjlpt/vocab/${lv}.json`, `${SOURCES.openjlpt}/vocab/${lv}.json`)), ...extra, ...modern];
    const kanjiSrc = json(await cached(`openjlpt/kanji/${lv}.json`, `${SOURCES.openjlpt}/kanji/${lv}.json`));
    const grammarSrc = json(await cached(`openjlpt/grammar/${lv}.json`, `${SOURCES.openjlpt}/grammar/${lv}.json`));

    const ids = new Set();
    const vocab = vocabSrc
      .filter((v) => (ids.has(v.id) ? false : ids.add(v.id)))
      .map((v) => {
        const pitch = pitchOf(v.kanji ?? v.word, v.reading);
        report.pitchTotal++;
        if (pitch) report.pitch++;
        if (vocabVi.has(v.id)) report.viVocab++;
        const own = wordExamples.get(v.id) ?? v.own;
        const examples = own ? [{ ja: plain(own.ja), f: furigana(own.ja), en: '', vi: own.vi, ...tile(plain(own.ja)) }] : (v.examples ?? []).slice(0, 2).map((e) => ex(e, e.vi ?? exVi(e)));
        // Câu dễ hơn đứng trước: thẻ học và bài tập dùng câu đầu tiên.
        if (examples.length > 1 && hardKanji(examples[1].ja, lv) < hardKanji(examples[0].ja, lv)) examples.reverse();
        allWords.push(v.word);
        return {
          id: v.id,
          w: v.word,
          r: v.reading,
          en: v.meanings.slice(0, 4).join('; '),
          ...(vocabVi.has(v.id) ? { vi: vocabVi.get(v.id) } : {}),
          t: topics.get(v.id) ?? 'z',
          pos: v.pos ?? [],
          ex: examples,
          ...(pitch ? { p: pitch } : {}),
        };
      });
    // Từ bổ sung đặt sau từ cuối cùng cùng chủ đề, để các bài đã học không bị chia lại.
    const extraIds = new Set(extra.map((v) => v.id));
    const modernIds = new Set(modern.map((v) => v.id));
    const ordered = orderByTopic(vocab.filter((w) => !extraIds.has(w.id) && !modernIds.has(w.id)), TOPIC_ORDER);
    for (const w of vocab) if (extraIds.has(w.id)) ordered.splice(ordered.findLastIndex((x) => x.t === w.t) + 1, 0, w);
    // Từ đời sống ngày nay là các chương riêng ở cuối cấp, cùng lý do.
    ordered.push(...vocab.filter((w) => modernIds.has(w.id)));

    const kanjiStrokes = {};
    const kanji = kanjiSrc.map((k) => {
      const hv = hanviet(k.character);
      if (hv) report.hanviet++;
      const s = strokesOf(k.character);
      if (s) kanjiStrokes[k.character] = s;
      return {
        c: k.character,
        hv,
        en: k.meanings.slice(0, 4).join('; '),
        ...(kanjiVi.has(k.character) ? { vi: kanjiVi.get(k.character) } : {}),
        on: k.onyomi ?? [],
        kun: k.kunyomi ?? [],
        s: k.strokes,
        words: (k.words ?? []).slice(0, 8),
      };
    });

    const grammar = grammarSrc.map((g) => {
      if (grammarVi.has(g.id)) report.viGrammar++;
      return {
        id: g.id,
        p: patternVi(g.pattern),
        en: g.meaning,
        ...(grammarVi.has(g.id) ? { vi: grammarVi.get(g.id) } : {}),
        form: formVi(g.formation ?? ''),
        note: g.notes ?? '',
        ...(grammarNoteVi.has(g.id) ? { noteVi: grammarNoteVi.get(g.id) } : {}),
        ex: (g.examples ?? []).map((e) => ex(e, exVi(e))),
      };
    });

    // Ngữ pháp bổ sung tự viết: #id|mẫu|nghĩa|cấu trúc, dòng đầu là giải thích, các dòng sau "câu Nhật|câu Việt".
    const have = new Set(grammar.map((g) => g.id));
    for (const [[id, p, vi, form], lines] of blocks(join(CONTENT, `grammar/${lv}.txt`))) {
      if (have.has(id)) throw new Error(`Ngữ pháp trùng id: ${id}`);
      have.add(id);
      const [note, ...exs] = lines;
      if (!p || !vi || !form || exs.length < 2) throw new Error(`Ngữ pháp thiếu nội dung: ${lv} ${id}`);
      grammar.push({
        id,
        p,
        en: '',
        vi,
        form,
        note: '',
        noteVi: note,
        ex: exs.map((l) => {
          const [ja, v] = l.split('|').length > 2 ? [l.slice(0, l.lastIndexOf('|')), l.slice(l.lastIndexOf('|') + 1)] : l.split('|');
          if (!v) throw new Error(`Ví dụ thiếu bản dịch: ${lv} ${id}: ${l}`);
          return { ja: plain(ja.trim()), f: furigana(ja.trim()), en: '', vi: v.trim(), ...tile(plain(ja.trim())) };
        }),
      });
      report.viGrammar++;
    }

    for (const g of grammar) {
      g.t = grammarGroups.get(`${lv}/${g.id}`);
      if (!g.t) throw new Error(`Ngữ pháp chưa xếp nhóm trong content/grammar-groups.tsv: ${lv}/${g.id}`);
    }

    report.vocab[lv] = vocab.length;
    report.kanji[lv] = kanji.length;
    report.grammar[lv] = grammar.length;
    for (const k of kanji) kanjiIndex[k.c] ??= [k.hv, k.vi ?? k.en, lv, k.s];
    levelData[lv] = { level: lv.toUpperCase(), vocab: ordered, kanji, grammar };
    report.sent += [...vocab, ...grammar].reduce((n, x) => n + x.ex.length, 0);
    report.viSent += [...vocab, ...grammar].reduce((n, x) => n + x.ex.filter((e) => e.vi).length, 0);
    report.viKanji += kanji.filter((k) => k.vi).length;
    write(`strokes/${lv}.json`, kanjiStrokes);
  }

  // Bộ thủ và cấu tạo của mọi kanji JLPT.
  const unihan = unzipSync(await cached('Unihan.zip', SOURCES.unihan), { filter: (f) => /Readings|IRGSources/.test(f.name) });
  const radicals = loadRadicals(join(CONTENT, 'radicals.tsv'));
  if (radicals.length !== 214) throw new Error('Thiếu bộ thủ');
  write('radicals.json', radicals);
  write('kanji-parts.json', buildParts(Object.keys(kanjiIndex), (c) => strokesOf(c, true), unihanTables(Object.values(unihan).map((u) => strFromU8(u))), radicals, kanjiIndex, hanviet));

  // Từ dễ nhầm, tìm chỗ sai, thi nói.
  const grammarIds = new Set(LEVELS.flatMap((lv) => levelData[lv].grammar.map((g) => `${lv}/${g.id}`)));
  const tokenTiles = (text) => {
    let at = 0;
    return tile(text).c.map((n) => text.slice(at, (at += n)));
  };
  const helpers = { blocks, plain, furigana, tile, tokenTiles, grammarIds, levels: LEVELS };
  const confuse = loadConfuse(join(CONTENT, 'confuse.txt'), helpers);
  const mistakes = loadMistakes(join(CONTENT, 'mistakes.txt'), helpers);
  const speakTests = loadSpeakTests(join(CONTENT, 'speak.txt'), helpers);
  write('confuse.json', confuse);
  write('mistakes.json', mistakes);
  write('speak.json', speakTests);
  const examBank = loadExamBank(join(CONTENT, 'exam.txt'));
  write('exam-bank.json', examBank);
  console.log(`Câu theo dạng đề: ${Object.values(examBank).reduce((n, b) => n + b.same.length + b.use.length + b.star.length + b.reply.length + b.cloze.reduce((m, c) => m + c.qs.length, 0), 0)}`);

  // Từ điển: JMdict đầy đủ. Từ thông dụng để riêng một file cho nhanh, từ ít gặp ở dict-ext-2.json (đổi số khi đổi cấu trúc, vì máy người dùng giữ bản đã tải).
  const jm = unzipSync(await cached('jmdict-eng-20261221.json.zip', SOURCES.jmdict));
  const jmName = Object.keys(jm).find((n) => n.endsWith('.json'));
  const jmData = JSON.parse(strFromU8(jm[jmName]));
  const isCommon = (w) => [...w.kanji, ...w.kana].some((k) => k.common);
  const shown = (list) => {
    const good = list.filter((k) => !k.tags?.some((t) => ['sK', 'sk', 'iK', 'ik', 'oK', 'ok'].includes(t)));
    return (good.length ? good : list).map((k) => k.text);
  };
  const entry = (w) => [
    w.kanji.length ? shown(w.kanji) : [],
    shown(w.kana),
    w.sense
      .slice(0, 3)
      .map((s) => s.gloss.slice(0, 3).map((g) => g.text).join('; '))
      .join(' | '),
    [...new Set(w.sense.slice(0, 3).flatMap((s) => s.partOfSpeech))].filter((p) => p !== 'unc').join(' '),
    ...(dictVi.has(w.id) ? [dictVi.get(w.id)] : []),
  ];
  const dictVi = readTsv('dict.tsv');
  const dict = jmData.words.filter(isCommon).map(entry);
  const dictExt = jmData.words.filter((w) => !isCommon(w)).map(entry);
  // Chữ có ít từ đi kèm: thêm từ trong danh sách JLPT, rồi tới từ thông dụng ngắn của từ điển.
  const handWords = readTsv('../kanji-words.tsv');
  const byKanji = new Map();
  const note = (word) => {
    for (const c of new Set(word)) if (levelOf.has(c)) byKanji.set(c, (byKanji.get(c) ?? new Set()).add(word));
  };
  for (const lv of LEVELS) for (const w of levelData[lv].vocab) note(w.w);
  for (const [forms] of dict) if (forms[0] && [...forms[0]].length <= 4) note(forms[0]);
  // Từ đi kèm ngoài danh sách JLPT ghi luôn cách đọc và nghĩa Việt; từ trong danh sách thì app tự tìm theo chữ.
  const inList = new Set(LEVELS.flatMap((lv) => levelData[lv].vocab.map((w) => w.w)));
  const info = new Map();
  for (const [forms, kana, , , vi] of [...dict, ...dictExt]) for (const w of forms) if (!info.has(w)) info.set(w, [kana[0], vi]);
  for (const [w, line] of readTsv('../kanji-word-meanings.tsv')) {
    const [vi, r] = line.split('\t');
    const reading = r ?? info.get(w)?.[0];
    if (!reading) throw new Error('Từ đi kèm kanji thiếu cách đọc: ' + w);
    info.set(w, [reading, vi]);
  }
  for (const lv of LEVELS) {
    for (const k of levelData[lv].kanji) {
      if (!k.words.length && handWords.has(k.c)) k.words = handWords.get(k.c).split(' ');
      if (k.words.length < 4) k.words = [...new Set([...k.words, ...(byKanji.get(k.c) ?? [])])].slice(0, 6);
      const more = (k.words.length ? k.words : [k.c]).filter((w) => !inList.has(w) && info.get(w)?.[1]).map((w) => [w, ...info.get(w)]);
      if (more.length) k.more = more;
    }
    write(`${lv}.json`, levelData[lv]);
  }
  const lonely = LEVELS.flatMap((lv) => levelData[lv].kanji.filter((k) => !k.words.length).map((k) => k.c));
  if (lonely.length) console.log(`Chữ chưa có từ đi kèm: ${lonely.length} (${lonely.join('')})`);
  write('dict.json', dict);
  write('dict-ext-2.json', dictExt);
  write('kanji-index.json', kanjiIndex);

  write('mnemonics.json', JSON.parse(readFileSync(join(CONTENT, 'mnemonics.json'), 'utf8')));

  // Bài đọc: #id|tiêu đề|tiêu đề tiếng Việt, một dòng tiếng Nhật, một dòng dịch, các dòng "?câu hỏi|đáp án đúng|sai|sai|sai".
  const readings = JSON.parse(readFileSync(join(CONTENT, 'readings.json'), 'utf8'));
  for (const lv of LEVELS)
    for (const [[id, title, titleVi], [text, vi, ...qs]] of blocks(join(CONTENT, `readings/${lv}.txt`))) {
      if (!id?.startsWith(lv + '-') || !titleVi || !vi || !qs.length || qs.some((q) => !q.startsWith('?'))) throw new Error(`Bài đọc lỗi: ${lv} ${id}`);
      readings.push({ id, level: lv, title, titleVi, text, vi, questions: qs.map((q) => question(q, id)) });
    }
  // Bài dài và bài tìm thông tin: nhiều đoạn, giữ chỗ xuống dòng.
  for (const [[id, title, titleVi], lines] of blocks(join(CONTENT, 'readings-long.txt'))) {
    const of = (c) => lines.filter((l) => l[0] === c).map((l) => l.slice(1).trim());
    const [ja, vi, qs] = [of('='), of('~'), lines.filter((l) => l[0] === '?')];
    if (!/^n[1-5]-[tl]\d+$/.test(id) || !titleVi || ja.length !== vi.length || qs.length < 2) throw new Error(`Bài đọc dài lỗi: ${id} (${ja.length} đoạn, ${vi.length} bản dịch)`);
    readings.push({ id, level: id.slice(0, 2), title, titleVi, k: id[3] === 't' ? 'info' : 'long', text: ja.join('\n'), vi: vi.join('\n'), questions: qs.map((q) => question(q, id)) });
  }
  if (new Set(readings.map((r) => r.id)).size !== readings.length) throw new Error('Bài đọc trùng id');
  for (const r of readings) {
    r.tokens = r.text.split('\n').flatMap((p, i) => [...(i ? [{ s: '\n', x: 1 }] : []), ...tokenize(p)]);
    r.text = plain(r.text);
  }
  const genres = loadGenres(join(CONTENT, 'reading-genres.tsv'));
  for (const r of readings) if (!genres.of.has(r.id)) throw new Error('Bài đọc chưa có thể loại: ' + r.id);
  for (const lv of LEVELS) write(`readings/${lv}.json`, readings.filter((r) => r.level === lv));
  write('readings/index.json', LEVELS.flatMap((lv) => readings.filter((r) => r.level === lv)).map((r) => ({ id: r.id, level: r.level, title: r.title, titleVi: r.titleVi, n: r.text.length, ...(r.k ? { k: r.k } : {}), g: genres.names[genres.of.get(r.id)] })));

  // Hội thoại: #id|tiêu đề|tiêu đề tiếng Việt, các dòng "người nói: câu Nhật|câu Việt", rồi các câu hỏi.
  const scenes = loadScenes(join(CONTENT, 'dialogue-scenes.txt'), helpers);
  const dialogues = blocks(join(CONTENT, 'dialogues.txt')).map(([[id, title, titleVi], lines]) => {
    const level = id.slice(0, 2);
    const qs = lines.filter((l) => l.startsWith('?')).map((q) => question(q, id));
    const talk = lines
      .filter((l) => !l.startsWith('?'))
      .map((l) => {
        const m = /^([^:：]+)[:：]\s*(.+)\|([^|]+)$/.exec(l);
        if (!m) throw new Error(`Hội thoại lỗi: ${id}: ${l}`);
        return { s: m[1].trim(), ja: plain(m[2].trim()), f: furigana(m[2].trim()), vi: m[3].trim() };
      });
    if (!LEVELS.includes(level) || !titleVi || !qs.length || talk.length < 4 || !scenes.has(id)) throw new Error(`Hội thoại lỗi: ${id}`);
    return { id, level, title, titleVi, scene: scenes.get(id), lines: talk, questions: qs };
  });
  if (new Set(dialogues.map((d) => d.id)).size !== dialogues.length) throw new Error('Hội thoại trùng id');
  write('dialogues.json', dialogues);

  const totalV = Object.values(report.vocab).reduce((a, b) => a + b, 0);
  const totalK = Object.values(report.kanji).reduce((a, b) => a + b, 0);
  write('meta.json', {
    builtAt: new Date().toISOString().slice(0, 10),
    counts: { vocab: report.vocab, kanji: report.kanji, grammar: report.grammar, dict: dict.length + dictExt.length, readings: readings.length, dialogues: dialogues.length, sentences: report.sent, radicals: radicals.length, confuse: confuse.length, mistakes: mistakes.reduce((n, t) => n + t.items.length, 0), speak: speakTests.length },
    sources: { openjlpt: '0.3.0', kanjivg: '20260714', jmdict: jmData.dictDate },
  });

  console.log('\nTừ vựng', report.vocab, 'Kanji', report.kanji, 'Ngữ pháp', report.grammar);
  const totalG = Object.values(report.grammar).reduce((a, b) => a + b, 0);
  console.log(`Nghĩa tiếng Việt: từ ${report.viVocab}/${totalV}, kanji ${report.viKanji}/${totalK}, ngữ pháp ${report.viGrammar}/${totalG}, câu ${report.viSent}/${report.sent}`);
  const bare = LEVELS.flatMap((lv) => levelData[lv].vocab.filter((w) => !w.ex.length).map((w) => w.w));
  console.log(`Từ chưa có câu ví dụ: ${bare.length} (${bare.join('、')})`);
  console.log(`Bài đọc: ${readings.length}, hội thoại: ${dialogues.length}`);
  console.log(`Hán Việt: ${report.hanviet}/${totalK} kanji`);
  console.log(`Trọng âm: ${report.pitch}/${report.pitchTotal} từ (${((report.pitch / report.pitchTotal) * 100).toFixed(1)}%)`);
  console.log(`Từ điển: ${dict.length} từ thông dụng + ${dictExt.length} từ khác`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
