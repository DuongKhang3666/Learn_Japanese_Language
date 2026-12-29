// Phần dựng thêm cho build-data.mjs: cắt câu thành ô chữ, bộ thủ và cấu tạo kanji, từ dễ nhầm, tìm chỗ sai, nhập vai, thi nói.

import { existsSync, readFileSync } from 'node:fs';

const TAIL = /[。！？!?…]+[」』]?$/;
const MAX_TILES = 8;

/**
 * Cắt câu thành các ô chữ để xếp: từ + đuôi của nó là một ô (食べています), trợ từ là ô riêng.
 * Trả về c: độ dài từng ô, o: câu một mệnh đề nên các cụm có trợ từ đổi chỗ cho nhau vẫn đúng.
 */
export function makeTiler(tokenizer) {
  return (ja) => {
    const tail = TAIL.exec(ja)?.[0] ?? '';
    const body = tail ? ja.slice(0, -tail.length) : ja;
    if (!body) return {};
    const tiles = [];
    let glue = false; // ô kế tiếp phải dính vào ô này (dấu mở ngoặc, tiền tố)
    let prev = null;
    let free = true;
    const list = tokenizer.tokenize(body);
    list.forEach((t, i) => {
      const s = t.surface_form;
      const p = t.pos;
      const d = t.pos_detail_1;
      const last = tiles.at(-1);
      const isP = p === '助詞' && !['接続助詞', '終助詞', '副助詞／並立助詞／終助詞'].includes(d);
      const verbal = prev && (['動詞', '形容詞', '助動詞'].includes(prev.pos) || (prev.pos === '助詞' && prev.pos_detail_1 === '接続助詞' && /^(て|で|ちゃ|じゃ)$/.test(prev.surface_form)));
      let join = glue;
      if (!join && last) {
        if (p === '記号') join = !/[「『（(]/.test(s);
        else if (p === '助動詞') join = true;
        else if (p === '助詞') {
          if (d === '終助詞' || d === '副助詞／並立助詞／終助詞') join = true;
          else if (d === '接続助詞') join = verbal && /^(て|で|ば|ながら|ちゃ|じゃ|たり|だり|つつ)$/.test(s);
          else join = last.particle; // には, では, とは
        } else if ((p === '動詞' || p === '形容詞') && ['非自立', '接尾'].includes(d)) join = verbal;
        else if (p === '動詞' && t.basic_form === 'する' && prev?.pos_detail_1 === 'サ変接続') join = true;
        else if (p === '名詞' && d === '接尾') join = true;
        else if (p === '名詞' && d === '非自立' && /^(の|ん)$/.test(s)) join = verbal;
        else if (p === '名詞' && prev?.pos === '名詞' && !last.particle) {
          const plainNoun = (x) => ['一般', '固有名詞', 'サ変接続', '数'].includes(x.pos_detail_1);
          join = plainNoun(t) && plainNoun(prev) && ((d === '数' && prev.pos_detail_1 === '数') || last.s.length + s.length <= 6);
        }
      }
      if (join && last) {
        last.s += s;
        if (p !== '記号') last.particle = last.particle && p === '助詞';
        last.end = i;
      } else tiles.push({ s, particle: isP, start: i, end: i });
      glue = p === '接頭詞' || (p === '記号' && /[「『（(]/.test(s));
      if (p === '助詞' && (d === '並立助詞' || (d === '接続助詞' && !verbal))) free = false;
      prev = t;
    });

    // Vị ngữ chỉ được nằm ở ô cuối, còn lại là danh từ kèm trợ từ.
    const lastTile = tiles.at(-1);
    const isPred = (t) => ['動詞', '形容詞', '助動詞', '接続詞', '感動詞'].includes(t.pos) || (t.pos === '助詞' && t.pos_detail_1 === '接続助詞');
    if (lastTile.particle || list.slice(0, lastTile.start).some(isPred) || !list.slice(lastTile.start).some(isPred)) free = false;
    const parts = tiles.filter((t) => t.particle).map((t) => t.s.replace('、', ''));
    // 猫と犬が: と nối hai danh từ nên không đổi chỗ được. 象は鼻が長い cũng vậy.
    parts.forEach((p, i) => p === 'と' && /^(は|が|を|も|の)$/.test(parts[i + 1] ?? '') && (free = false));
    if (parts.includes('は') && parts.includes('が')) free = false;
    if (parts.filter((p) => p !== 'の').length < 2) free = false;

    const out = tiles.map(({ s, particle }) => ({ s, particle }));
    while (out.length > MAX_TILES) {
      let at = out.findIndex((t, i) => i > 0 && t.particle && !out[i - 1].particle);
      if (at < 0) at = out.reduce((b, t, i) => (i && t.s.length + out[i - 1].s.length < out[b].s.length + out[b - 1].s.length ? i : b), 1);
      out[at - 1] = { s: out[at - 1].s + out[at].s, particle: false };
      out.splice(at, 1);
    }
    if (out.map((t) => t.s).join('') !== body) throw new Error('Cắt ô sai: ' + ja);
    return { c: out.map((t) => t.s.length), ...(free ? { o: 1 } : {}) };
  };
}

// ---------- Bộ thủ và cấu tạo kanji ----------

/** content/radicals.tsv → [số, chữ, biến thể, số nét, tên Nhật, Hán Việt, nghĩa, gợi ý] */
export function loadRadicals(file) {
  return readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const p = l.split('\t');
      return { n: Number(p[0]), c: p[1], v: p[2] ? p[2].split(' ') : [], s: Number(p[3]), ja: p[4].split('・'), hv: p[5], vi: p[6], ...(p[7] ? { hint: p[7] } : {}) };
    });
}

/** Các phần của một chữ theo KanjiVG: [{el, phon}], phần viết tách hai chỗ được gộp lại. */
export function kanjiParts(svg, char) {
  const root = { kids: [] };
  const stack = [root];
  for (const m of svg.matchAll(/<g\b([^>]*)>|<\/g>|<path\b/g)) {
    if (m[0] === '</g>') stack.pop();
    else if (m[0] === '<path') stack.at(-1).loose = true;
    else {
      const at = (k) => new RegExp(`kvg:${k}="([^"]*)"`).exec(m[1])?.[1];
      const node = { el: at('element'), phon: at('phon'), kids: [] };
      stack.at(-1).kids.push(node);
      stack.push(node);
    }
  }
  const find = (n) => (n.el === char ? n : n.kids.map(find).find(Boolean));
  const top = find(root);
  if (!top) return [];
  const flat = (n) => n.kids.flatMap((k) => (k.el ? [k] : flat(k)));
  let parts = flat(top);
  while (parts.length === 1 && parts[0].kids.length && parts[0].el === char) parts = flat(parts[0]);
  const out = [];
  for (const { el, phon } of parts) {
    const have = out.find((x) => x.el === el);
    if (have) have.phon ||= !!phon;
    else if (el !== char) out.push({ el, phon: !!phon });
  }
  return out.length > 1 || (out.length === 1 && top.loose) ? out : [];
}

/** Unihan: số bộ thủ và âm On của mọi chữ. */
export function unihanTables(files) {
  const rad = new Map();
  const on = new Map();
  for (const text of files)
    for (const line of text.split('\n')) {
      const p = line.split('\t');
      if (!p[0].startsWith('U+')) continue;
      const ch = String.fromCodePoint(parseInt(p[0].slice(2), 16));
      if (p[1] === 'kRSUnicode') rad.set(ch, parseInt(p[2], 10));
      if (p[1] === 'kJapaneseOn') on.set(ch, p[2].trim().split(' '));
    }
  return { rad, on };
}

/**
 * Cấu tạo từng kanji: k[chữ] = [số bộ thủ, "phần" hoặc "phần!" (phần gợi âm), …].
 * Chỉ gọi là gợi âm khi phần đó và cả chữ có chung một âm On. x: tên của những phần không phải kanji JLPT hay bộ thủ.
 */
export function buildParts(chars, svgOf, { rad, on }, radicals, known, hanviet) {
  const radOf = new Map(radicals.flatMap((r) => [r.c, ...r.v].map((c) => [c, r.n])));
  const k = {};
  const x = {};
  for (const c of chars) {
    const no = rad.get(c);
    const parts = kanjiParts(svgOf(c) ?? '', c).map(({ el, phon }) => {
      const same = (on.get(el) ?? []).some((r) => (on.get(c) ?? []).includes(r));
      if (!known[el] && !radOf.has(el)) {
        const hv = hanviet(el);
        if (hv) x[el] = hv;
      }
      return el + (same && (phon || radOf.get(el) !== no) ? '!' : '');
    });
    if (no) k[c] = [no, ...parts];
  }
  return { k, x };
}

// ---------- Nội dung tự soạn ----------
/** Cắt theo dấu |, trừ dấu | nằm trong {漢字|かんじ}. */
const cut = (l) => l.split(/\|(?![^{}]*\})/).map((x) => x.trim());

/** Từ dễ nhầm. Xem định dạng ở đầu content/confuse.txt. */
export function loadConfuse(file, { blocks, plain, furigana, tile, grammarIds, levels }) {
  const ids = new Set();
  return blocks(file).map(([[id, level, words, tip], lines]) => {
    const bad = (why) => {
      throw new Error(`Từ dễ nhầm lỗi (${why}): ${id}`);
    };
    if (!levels.includes(level) || !words || !tip || ids.has(id)) bad('tiêu đề');
    ids.add(id);
    const ws = words.split(/\s+/);
    const g = { id, level, words: ws, tip, items: [], ex: [], qs: [] };
    for (const l of lines) {
      const [a, b, c] = cut(l.slice(1));
      if (l[0] === '=') g.items.push({ w: a, note: b ?? bad(l) });
      else if (l[0] === '-') g.ex.push({ ja: plain(a), f: furigana(a), en: '', vi: b ?? bad(l) });
      else if (l[0] === '?') {
        const [right, ...wrong] = b.split('/').map((s) => s.trim());
        const others = wrong.length ? wrong : ws.filter((w) => w !== right);
        if (!a.includes('___') || !c || !others.length || others.includes(right)) bad(l);
        const full = a.replace('___', right);
        g.qs.push({ q: plain(a), a: plain(right), no: others.map(plain), f: furigana(full), vi: c });
      } else if (l[0] === '>') {
        g.g = l.slice(1).trim().split(/\s+/);
        for (const x of g.g) if (!grammarIds.has(x)) bad('không có ngữ pháp ' + x);
      } else bad(l);
    }
    if (g.items.length < 2 || !g.ex.length || g.qs.length < 2) bad('thiếu mục');
    return g;
  });
}

/** Tìm chỗ sai: mỗi dòng "cấp | câu có [chỗ sai] | sửa lại phần đó | nghĩa | lý do". */
export function loadMistakes(file, { blocks, plain, furigana, tokenTiles, levels }) {
  return blocks(file).map(([[id, title], lines]) => ({
    id,
    title,
    items: lines.map((l) => {
      const [lv, s, fix, vi, why] = cut(l);
      const m = /^(.*)\[(.+)\](.*)$/.exec(s);
      if (!levels.includes(lv) || !m || fix === undefined || !vi || !why || m[2] === fix) throw new Error(`Câu tìm chỗ sai lỗi: ${id}: ${l}`);
      const [, a, wrong, b] = m;
      const before = a ? tokenTiles(plain(a)) : [];
      const after = b.replace(TAIL, '') ? tokenTiles(plain(b.replace(TAIL, ''))) : [];
      const full = a + (fix === '-' ? '' : fix) + b;
      return { lv, t: [...before, wrong, ...after], i: before.length, tail: TAIL.exec(b)?.[0] ?? '', fix: fix === '-' ? '' : fix, f: furigana(full), ja: plain(full), vi, why };
    }),
  }));
}

/** Bối cảnh nhập vai của hội thoại: #id | vai người thứ nhất | vai người thứ hai | bối cảnh, rồi các dòng "mẫu câu | nghĩa". */
export function loadScenes(file, { blocks, plain, furigana }) {
  return new Map(
    blocks(file).map(([[id, a, b, place], lines]) => {
      const say = lines.map((l) => cut(l)).map(([ja, vi]) => ({ ja: plain(ja), f: furigana(ja), vi }));
      if (!a || !b || !place || say.length < 2 || say.some((x) => !x.vi)) throw new Error('Bối cảnh lỗi: ' + id);
      return [id, { a, b, place, say }];
    }),
  );
}

/** Đề thi nói. Xem định dạng ở đầu content/speak.txt. */
export function loadSpeakTests(file, { blocks, plain, furigana, levels }) {
  const jv = (l) => {
    const [ja, vi] = cut(l);
    if (!vi) throw new Error('Đề nói thiếu nghĩa: ' + l);
    return { ja: plain(ja), f: furigana(ja), vi };
  };
  return blocks(file).map(([[id, title], lines]) => {
    const level = id.slice(0, 2);
    const t = { id, level, title, repeat: [], pictures: [], answers: [], retell: null };
    for (const l of lines) {
      const body = l.slice(1).trim();
      if (l[0] === '=') t.repeat.push(jv(body));
      else if (l[0] === '*') {
        const [pic, ask, ja, vi] = cut(body);
        t.pictures.push({ pic, ask, ...jv(`${ja}|${vi}`) });
      } else if (l[0] === '?') {
        const [q, qv, ja, vi] = cut(body);
        t.answers.push({ q: jv(`${q}|${qv}`), a: jv(`${ja}|${vi}`) });
      } else if (l[0] === '%') t.retell = jv(body);
      else throw new Error('Đề nói lỗi: ' + l);
    }
    if (!levels.includes(level) || !title || t.repeat.length < 3 || t.pictures.length < 2 || t.answers.length < 3 || !t.retell) throw new Error('Đề nói thiếu phần: ' + id);
    return t;
  });
}

export function loadGenres(file) {
  const names = [];
  const of = new Map();
  if (!existsSync(file)) throw new Error('Thiếu ' + file);
  for (const l of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!l.trim() || l.startsWith('#')) continue;
    const [name, ids] = l.split('\t');
    names.push(name);
    for (const id of ids.trim().split(/\s+/)) {
      if (of.has(id)) throw new Error('Bài đọc xếp hai thể loại: ' + id);
      of.set(id, names.length - 1);
    }
  }
  return { names, of };
}

const RUBY_G = /\{([^|{}]+)\|([^{}]+)\}/g;
const rowsOf = (file) => {
  if (!existsSync(file)) throw new Error('Thiếu ' + file);
  return readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));
};

/** Từ đời sống ngày nay. Xem các cột ở đầu content/vocab-modern.tsv. */
export function loadModernWords(file, idOf) {
  return rowsOf(file).map((l) => {
    // Câu Nhật có thể chứa {漢字|かな}: giấu dấu | bên trong trước khi cắt cột.
    const p = l.replace(RUBY_G, '{$1\u0001$2}').split('|').map((x) => x.trim().replaceAll('\u0001', '|'));
    const [level, topic, word, reading, pos, vi, en, ja, jaVi] = p;
    if (p.length !== 9 || !jaVi || !ja.replace(RUBY_G, '$1').includes(word)) throw new Error('Từ mới lỗi: ' + l);
    return { id: idOf(`${word}|${reading}`), level, topic, word, ...(/[\u4e00-\u9fff]/.test(word) ? { kanji: word } : {}), reading, pos: pos.split(' '), vi, meanings: [en], own: { ja, vi: jaVi } };
  });
}

/** Câu ví dụ tự soạn cho từ mà nguồn không có ví dụ: id<TAB>câu Nhật<TAB>câu Việt. */
export function loadWordExamples(file) {
  return new Map(
    rowsOf(file).map((l) => {
      const [id, ja, vi] = l.split('\t');
      if (!vi) throw new Error('Ví dụ lỗi: ' + l);
      return [id, { ja, vi }];
    }),
  );
}

/** content/exam.txt: ngân hàng câu theo dạng đề JLPT. Trong mọi danh sách lựa chọn, đáp án đúng đứng đầu. */
export function loadExamBank(file) {
  const out = Object.fromEntries(['n5', 'n4', 'n3', 'n2', 'n1'].map((lv) => [lv, { same: [], use: [], star: [], reply: [], cloze: [] }]));
  let kind = '';
  let list = [];
  let cloze = null;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line || line.startsWith('//')) continue;
    const bad = (why) => {
      throw new Error(`exam.txt: ${why}: ${line}`);
    };
    if (line.startsWith('#')) {
      const [id, title] = line.slice(1).split('|');
      const [lv, k] = id.split('-');
      if (!out[lv]?.[k]) bad('sai mục');
      [kind, list] = [k, out[lv][k]];
      if (k === 'cloze') list.push((cloze = { id, title, text: '', vi: '', qs: [] }));
      continue;
    }
    if (kind === 'cloze' && line[0] === '=') cloze.text = line.slice(1);
    else if (kind === 'cloze' && line[0] === '~') cloze.vi = line.slice(1);
    else {
      const p = line.split('|');
      if (p.length !== { same: 6, use: 6, star: 7, reply: 6, cloze: 5 }[kind]) bad('sai số cột');
      const o = kind === 'same' ? p.slice(1, 5) : kind === 'use' ? p.slice(2) : kind === 'star' ? p.slice(1, 5) : kind === 'reply' ? p.slice(2, 5) : p.slice(0, 4);
      if (new Set(o).size !== o.length || o.some((x) => !x)) bad('lựa chọn trùng hoặc trống');
      if (kind === 'same') /\[.+\]/.test(p[0]) ? list.push({ q: p[0], o, vi: p[5] }) : bad('thiếu [từ]');
      if (kind === 'use') list.push({ w: p[0], m: p[1], o });
      if (kind === 'star') list.push({ a: p[0], o, b: p[5], vi: p[6] });
      if (kind === 'reply') list.push({ q: p[0], vi: p[1], o, ovi: p[5] });
      if (kind === 'cloze') cloze.qs.push({ o, x: p[4] });
    }
  }
  for (const b of Object.values(out))
    for (const c of b.cloze) if (!c.vi || c.qs.some((_, i) => c.text.split(`(${i + 1})`).length !== 2) || c.text.includes(`(${c.qs.length + 1})`)) throw new Error(`exam.txt: ${c.id}: số ô trống không khớp`);
  return out;
}
