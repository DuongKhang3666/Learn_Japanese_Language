// Dựng toàn bộ dữ liệu trong public/data từ các nguồn mở. Chạy: node scripts/build-data.mjs
// Nguồn được tải về scripts/.cache (không commit). Kết quả trong public/data được commit.
//
//  - OpenJLPT 0.3.0 (CC BY-SA 4.0): từ vựng, kanji, ngữ pháp N5–N1, ví dụ Tatoeba có furigana
//  - KanjiVG (CC BY-SA 3.0): nét chữ kana và kanji
//  - Unihan (Unicode License): âm Hán Việt (kVietnamese, tra cả dạng cũ kJapaneseOldVariant)
//  - JMdict common qua jmdict-simplified (CC BY-SA 4.0): từ điển offline
//  - Kanjium accents.txt (CC BY-SA 4.0): trọng âm
//  - content/ (AI tạo, sửa dần): nghĩa tiếng Việt, mẹo nhớ, bài đọc

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync, strFromU8 } from 'fflate';
import kuromoji from 'kuromoji';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, 'scripts/.cache');
const OUT = join(ROOT, 'public/data');
const CONTENT = join(ROOT, 'content');
const LEVELS = ['n5', 'n4', 'n3', 'n2', 'n1'];

const SOURCES = {
  openjlpt: 'https://raw.githubusercontent.com/evanclan/OpenJLPT/main/data/json',
  kanjivg: 'https://github.com/KanjiVG/kanjivg/releases/download/r20260714/kanjivg-20260714-main.zip',
  unihan: 'https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip',
  jmdict: 'https://github.com/scriptin/jmdict-simplified/releases/download/3.6.2%2B20261215195728/jmdict-eng-common-3.6.2%2B20261215195728.json.zip',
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
  return (ch) => {
    const hex = ch.codePointAt(0).toString(16).padStart(5, '0');
    const svg = zip[`kanji/${hex}.svg`];
    if (!svg) return null;
    const text = strFromU8(svg);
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

const ex = (e, vi) => ({ ja: e.ja, f: e.furigana ?? e.ja, en: e.en ?? '', ...(vi ? { vi } : {}) });

async function main() {
  const hanviet = await loadHanViet();
  const strokesOf = await loadStrokes();
  const pitchOf = await loadPitch();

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

  const report = { vocab: {}, kanji: {}, grammar: {}, pitch: 0, pitchTotal: 0, viVocab: 0, viGrammar: 0, hanviet: 0 };
  const allWords = [];

  // Bảng tra kanji gọn cho mọi cấp: chữ → [Hán Việt, nghĩa, cấp, số nét].
  const kanjiIndex = {};
  for (const lv of LEVELS) {
    const vocabVi = readTsv(`vocab-${lv}.tsv`);
    const exVi = readTsv(`examples-${lv}.tsv`);
    const kanjiVi = readTsv(`kanji-${lv}.tsv`);
    const grammarVi = readTsv(`grammar-${lv}.tsv`);
    const grammarNoteVi = readTsv(`grammar-notes-${lv}.tsv`);

    const vocabSrc = json(await cached(`openjlpt/vocab/${lv}.json`, `${SOURCES.openjlpt}/vocab/${lv}.json`));
    const kanjiSrc = json(await cached(`openjlpt/kanji/${lv}.json`, `${SOURCES.openjlpt}/kanji/${lv}.json`));
    const grammarSrc = json(await cached(`openjlpt/grammar/${lv}.json`, `${SOURCES.openjlpt}/grammar/${lv}.json`));

    const ids = new Set();
    const vocab = vocabSrc
      .filter((v) => (ids.has(v.id) ? false : ids.add(v.id)))
      .map((v) => {
        const pitch = pitchOf(v.word, v.reading);
        report.pitchTotal++;
        if (pitch) report.pitch++;
        if (vocabVi.has(v.id)) report.viVocab++;
        const examples = (v.examples ?? []).slice(0, 2).map((e, i) => ex(e, i === 0 ? exVi.get(v.id) : undefined));
        allWords.push(v.word);
        return {
          id: v.id,
          w: v.word,
          r: v.reading,
          en: v.meanings.slice(0, 4).join('; '),
          ...(vocabVi.has(v.id) ? { vi: vocabVi.get(v.id) } : {}),
          pos: v.pos ?? [],
          ex: examples,
          ...(pitch ? { p: pitch } : {}),
        };
      });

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
        p: g.pattern,
        en: g.meaning,
        ...(grammarVi.has(g.id) ? { vi: grammarVi.get(g.id) } : {}),
        form: g.formation ?? '',
        note: g.notes ?? '',
        ...(grammarNoteVi.has(g.id) ? { noteVi: grammarNoteVi.get(g.id) } : {}),
        ex: (g.examples ?? []).map((e, i) => ex(e, exVi.get(`${g.id}#${i}`))),
      };
    });

    report.vocab[lv] = vocab.length;
    report.kanji[lv] = kanji.length;
    report.grammar[lv] = grammar.length;
    for (const k of kanji) kanjiIndex[k.c] ??= [k.hv, k.vi ?? k.en, lv, k.s];
    write(`${lv}.json`, { level: lv.toUpperCase(), vocab, kanji, grammar });
    write(`strokes/${lv}.json`, kanjiStrokes);
  }

  // Từ điển: JMdict common, rút gọn.
  const jm = unzipSync(await cached('jmdict-eng-common.json.zip', SOURCES.jmdict));
  const jmName = Object.keys(jm).find((n) => n.endsWith('.json'));
  const jmData = JSON.parse(strFromU8(jm[jmName]));
  const dict = jmData.words.map((w) => [
    w.kanji.map((k) => k.text),
    w.kana.map((k) => k.text),
    w.sense
      .slice(0, 3)
      .map((s) => s.gloss.slice(0, 3).map((g) => g.text).join('; '))
      .join(' | '),
  ]);
  write('dict.json', dict);
  write('kanji-index.json', kanjiIndex);

  // Nội dung AI viết: mẹo nhớ; bài đọc được tách từ và gắn furigana bằng kuromoji.
  write('mnemonics.json', JSON.parse(readFileSync(join(CONTENT, 'mnemonics.json'), 'utf8')));
  const readings = JSON.parse(readFileSync(join(CONTENT, 'readings.json'), 'utf8'));
  const tokenizer = await new Promise((res, rej) =>
    kuromoji.builder({ dicPath: join(ROOT, 'node_modules/kuromoji/dict') }).build((err, t) => (err ? rej(err) : res(t))),
  );
  const kataToHira = (s) => s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  for (const r of readings) {
    r.tokens = tokenizer.tokenize(r.text).map((t) => {
      const tok = { s: t.surface_form };
      if (t.basic_form && t.basic_form !== '*' && t.basic_form !== t.surface_form) tok.b = t.basic_form;
      if (/[\u4e00-\u9fff々]/.test(t.surface_form) && t.reading && t.reading !== '*') tok.f = kataToHira(t.reading);
      if (['助詞', '助動詞', '記号'].includes(t.pos)) tok.x = 1;
      return tok;
    });
  }
  write('readings.json', readings);

  const totalV = Object.values(report.vocab).reduce((a, b) => a + b, 0);
  const totalK = Object.values(report.kanji).reduce((a, b) => a + b, 0);
  write('meta.json', {
    builtAt: new Date().toISOString().slice(0, 10),
    counts: { vocab: report.vocab, kanji: report.kanji, grammar: report.grammar, dict: dict.length },
    sources: { openjlpt: '0.3.0', kanjivg: '20260714', jmdict: jmData.dictDate },
  });

  console.log('\nTừ vựng', report.vocab, 'Kanji', report.kanji, 'Ngữ pháp', report.grammar);
  console.log(`Nghĩa tiếng Việt: từ ${report.viVocab}/${totalV}, ngữ pháp ${report.viGrammar}`);
  console.log(`Hán Việt: ${report.hanviet}/${totalK} kanji`);
  console.log(`Trọng âm: ${report.pitch}/${report.pitchTotal} từ (${((report.pitch / report.pitchTotal) * 100).toFixed(1)}%)`);
  console.log(`Từ điển: ${dict.length} mục`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
