// Dựng gói giọng người cho từ vựng: public/audio/<cấp>.bin và index.json. Chạy sau build-data.mjs: node scripts/build-audio.mjs
// Nguồn: Kanji alive (CC BY 4.0, Harumi Hibino Lory và Arno Bosse), người bản xứ đọc hơn 10.000 từ. https://kanjialive.com
// Mỗi gói là các tệp AAC nối liền nhau; index.json ghi vị trí từng từ, nên nghe một từ chỉ cần tải vài KB.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, 'scripts/.cache/kanjialive');
const DATA = join(ROOT, 'public/data');
const OUT = join(ROOT, 'public/audio');
const LEVELS = ['n5', 'n4', 'n3', 'n2', 'n1'];
const SOURCES = {
  'ka_data.csv': 'https://raw.githubusercontent.com/kanjialive/kanji-data-media/master/language-data/ka_data.csv',
  'audio-aac.zip': 'https://media.kanjialive.com/examples_audio/audio-aac.zip',
};

async function cached(name) {
  const file = join(CACHE, name);
  if (!existsSync(file)) {
    mkdirSync(CACHE, { recursive: true });
    console.log('Tải', SOURCES[name]);
    const res = await fetch(SOURCES[name]);
    if (!res.ok) throw new Error(`Không tải được ${name}: ${res.status}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return readFileSync(file);
}

/** Đọc CSV có dấu nháy kép. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') cell += text[++i];
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  const [head, ...rest] = rows;
  return rest.map((r) => Object.fromEntries(head.map((h, i) => [h.replace(/^\ufeff/, ''), r[i]])));
}

const files = unzipSync(await cached('audio-aac.zip'));
/** "chữ<TAB>cách đọc" → tệp âm thanh. */
const clips = new Map();
/** cách đọc → các chữ có bản thu. */
const byReading = new Map();
for (const r of parseCsv((await cached('ka_data.csv')).toString('utf8'))) {
  let list;
  try {
    list = JSON.parse(r.examples);
  } catch {
    continue;
  }
  // Số tệp phải khớp số ví dụ, nếu không thì không chắc tệp nào ứng với từ nào.
  const names = list.map((_, i) => `audio-aac/${r.kname}_06_${String.fromCharCode(97 + i)}.aac`);
  if (names.some((n) => !files[n]) || files[`audio-aac/${r.kname}_06_${String.fromCharCode(97 + list.length)}.aac`]) continue;
  list.forEach(([jp], i) => {
    const m = /^(.+?)（(.+?)）/.exec(jp.trim());
    if (!m || clips.has(`${m[1]}\t${m[2]}`)) return;
    clips.set(`${m[1]}\t${m[2]}`, files[names[i]]);
    if (!byReading.has(m[2])) byReading.set(m[2], []);
    byReading.get(m[2]).push(m[1]);
  });
}

// Từ app viết khác (きれい) với bản thu (綺麗): chỉ nhận khi JMdict coi là cùng một từ và không có từ đồng âm nào khác.
const dict = JSON.parse(readFileSync(join(DATA, 'dict.json'), 'utf8'));
const entries = new Map();
for (const [kanji, kana] of dict) for (const form of [...kanji, ...kana]) entries.set(form, [...(entries.get(form) ?? []), { kanji, kana }]);
function sameWord(w, r) {
  const same = (entries.get(w) ?? []).filter((e) => e.kana.includes(r));
  if (same.length !== 1) return null;
  const hit = (byReading.get(r) ?? []).find((k) => same[0].kanji.includes(k));
  return hit ? clips.get(`${hit}\t${r}`) : null;
}

mkdirSync(OUT, { recursive: true });
const index = {};
const seen = new Set();
for (const lv of LEVELS) {
  const { vocab } = JSON.parse(readFileSync(join(DATA, `${lv}.json`), 'utf8'));
  const parts = [];
  const words = {};
  let at = 0;
  for (const { w, r } of vocab) {
    const key = `${w}\t${r}`;
    if (seen.has(key)) continue;
    const clip = clips.get(key) ?? sameWord(w, r);
    if (!clip) continue;
    seen.add(key);
    words[key] = [at, clip.length];
    parts.push(Buffer.from(clip));
    at += clip.length;
  }
  writeFileSync(join(OUT, `${lv}.bin`), Buffer.concat(parts));
  index[lv] = { size: at, words };
  console.log(`${lv}: ${Object.keys(words).length}/${vocab.length} từ, ${(at / 1048576).toFixed(1)} MB`);
}
writeFileSync(join(OUT, 'index.json'), JSON.stringify(index));
console.log(`Tổng ${seen.size} từ có giọng người`);
