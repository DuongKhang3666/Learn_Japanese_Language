/** Chia động từ, tính từ; và dò ngược từ dạng đã chia về từ gốc. Mã loại từ theo JMdict. */

type Row = [u: string, a: string, i: string, e: string, o: string, te: string, ta: string];
/** Đuôi của động từ nhóm 1 theo từng hàng. */
const GODAN: Record<string, Row> = {
  v5u: ['う', 'わ', 'い', 'え', 'お', 'って', 'った'],
  v5k: ['く', 'か', 'き', 'け', 'こ', 'いて', 'いた'],
  v5g: ['ぐ', 'が', 'ぎ', 'げ', 'ご', 'いで', 'いだ'],
  v5s: ['す', 'さ', 'し', 'せ', 'そ', 'して', 'した'],
  v5t: ['つ', 'た', 'ち', 'て', 'と', 'って', 'った'],
  v5n: ['ぬ', 'な', 'に', 'ね', 'の', 'んで', 'んだ'],
  v5b: ['ぶ', 'ば', 'び', 'べ', 'ぼ', 'んで', 'んだ'],
  v5m: ['む', 'ま', 'み', 'め', 'も', 'んで', 'んだ'],
  v5r: ['る', 'ら', 'り', 'れ', 'ろ', 'って', 'った'],
};

/** Các gốc để ghép đuôi của một động từ. */
interface Stems {
  /** Trước ない. */ nai: string;
  /** Trước ます. */ masu: string;
  te: string;
  ta: string;
  ba: string;
  volitional: string;
  imperative: string;
  potential: string;
  passive: string;
  causative: string;
}

/** Loại chia của một từ, hoặc null nếu không chia được. */
export function conjClass(pos: string[]): string | null {
  for (const p of pos) {
    if (p === 'v5k-s' || p === 'v5u-s' || p === 'v5aru' || p === 'v5r-i') return p;
    if (GODAN[p]) return p;
    if (p === 'v1' || p === 'v1-s' || p === 'vz') return 'v1';
    if (p === 'vk' || p === 'adj-i' || p === 'adj-ix') return p;
    if (p === 'vs-i' || p === 'vs-s') return 'vs-i';
  }
  if (pos.includes('vs')) return 'vs';
  if (pos.includes('adj-na')) return 'adj-na';
  return null;
}

function stemsOf(word: string, cls: string): Stems | null {
  const cut = (n: number) => word.slice(0, -n);
  if (cls === 'v1' && word.endsWith('る') && !word.endsWith('ずる')) {
    const s = cut(1);
    return { nai: s, masu: s, te: s + 'て', ta: s + 'た', ba: s + 'れば', volitional: s + 'よう', imperative: s + 'ろ', potential: s + 'られる', passive: s + 'られる', causative: s + 'させる' };
  }
  if (cls === 'vs-i' && word.endsWith('する')) {
    const s = cut(2);
    return { nai: s + 'し', masu: s + 'し', te: s + 'して', ta: s + 'した', ba: s + 'すれば', volitional: s + 'しよう', imperative: s + 'しろ', potential: s + 'できる', passive: s + 'される', causative: s + 'させる' };
  }
  if (cls === 'vk') {
    const m = word.match(/^(.*)(くる|来る|來る)$/);
    if (!m) return null;
    const [ko, ki, ku] = m[2] === 'くる' ? ['こ', 'き', 'く'] : [m[2][0], m[2][0], m[2][0]];
    const s = m[1];
    return { nai: s + ko, masu: s + ki, te: s + ki + 'て', ta: s + ki + 'た', ba: s + ku + 'れば', volitional: s + ko + 'よう', imperative: s + ko + 'い', potential: s + ko + 'られる', passive: s + ko + 'られる', causative: s + ko + 'させる' };
  }
  const base = cls === 'v5k-s' ? 'v5k' : cls === 'v5u-s' ? 'v5u' : cls === 'v5aru' || cls === 'v5r-i' ? 'v5r' : cls;
  const g = GODAN[base];
  if (!g || !word.endsWith(g[0])) return null;
  const s = cut(1);
  let [, a, i, e, , te, ta] = g;
  if (cls === 'v5k-s') [te, ta] = ['って', 'った'];
  if (cls === 'v5u-s') [te, ta] = ['うて', 'うた'];
  let imperative = s + e;
  if (cls === 'v5aru') {
    i = 'い';
    imperative = s + 'い';
  }
  const nai = cls === 'v5r-i' && /ある$|有る$|在る$/.test(word) ? null : s + a;
  return { nai: nai ?? '', masu: s + i, te: s + te, ta: s + ta, ba: s + e + 'ば', volitional: s + g[4] + 'う', imperative, potential: s + e + 'る', passive: s + a + 'れる', causative: s + a + 'せる' };
}

export interface Form {
  label: string;
  form: string;
}

/** Bảng chia của một từ, [] nếu từ không chia. */
export function conjugate(word: string, pos: string[]): Form[] {
  const cls = conjClass(pos);
  if (!cls) return [];
  const out = (rows: [string, string][]) => rows.map(([label, form]) => ({ label, form }));
  if (cls === 'adj-na') {
    return out([
      ['Trước danh từ', word + 'な'], ['Lịch sự', word + 'です'], ['Phủ định', word + 'じゃない'], ['Quá khứ', word + 'だった'],
      ['Phủ định quá khứ', word + 'じゃなかった'], ['Nối câu', word + 'で'], ['Trạng từ', word + 'に'],
    ]);
  }
  if (cls === 'adj-i' || cls === 'adj-ix') {
    if (!word.endsWith('い')) return [];
    const s = cls === 'adj-ix' && word.endsWith('いい') ? word.slice(0, -2) + 'よ' : word.slice(0, -1);
    return out([
      ['Lịch sự', word + 'です'], ['Phủ định', s + 'くない'], ['Quá khứ', s + 'かった'], ['Phủ định quá khứ', s + 'くなかった'],
      ['Nối câu', s + 'くて'], ['Trạng từ', s + 'く'], ['Nếu', s + 'ければ'], ['Quá mức', s + 'すぎる'],
    ]);
  }
  const verb = cls === 'vs' ? word + 'する' : word;
  const st = stemsOf(verb, cls === 'vs' ? 'vs-i' : cls);
  if (!st) return [];
  const aru = !st.nai; // ある: phủ định là ない
  const nai = aru ? verb.slice(0, -2) + 'ない' : st.nai + 'ない';
  return out([
    ['Lịch sự', st.masu + 'ます'],
    ['Phủ định', nai],
    ['Quá khứ', st.ta],
    ['Phủ định quá khứ', nai.slice(0, -1) + 'かった'],
    ['Thể て', st.te],
    ['Đang', st.te + 'いる'],
    ['Muốn', (cls === 'v5aru' ? verb.slice(0, -1) + 'り' : st.masu) + 'たい'],
    ...((aru ? [] : [['Khả năng', st.potential], ['Bị động', st.passive], ['Sai khiến', st.causative]]) as [string, string][]),
    ['Ý chí, rủ', st.volitional],
    ['Nếu (ば)', st.ba],
    ['Nếu (たら)', st.ta + 'ら'],
    ['Mệnh lệnh', st.imperative],
  ]);
}

/** Một khả năng về từ gốc của dạng đã chia. */
export interface Origin {
  base: string;
  /** Loại từ gốc phải có. */
  type: string;
  /** Các bước chia, từ trong ra ngoài. */
  steps: string[];
}

/** [đuôi đang thấy, đuôi trước khi chia, loại của dạng đang thấy, loại của dạng trước, tên]. Loại '' = dạng cuối, không chia tiếp. */
type Rule = [from: string, to: string, inType: string, outType: string, name: string];
const RULES: Rule[] = [];
const rule = (from: string, to: string, inType: string, outType: string, name: string) => RULES.push([from, to, inType, outType, name]);

/** Đuôi của một nhóm động từ, tất cả tính từ phần gốc. */
function verbRules(type: string, dict: string, s: Stems) {
  const add = (from: string, inType: string, name: string) => rule(from, dict, inType, type, name);
  add(s.nai + 'ない', 'adj-i', 'phủ định');
  add(s.nai + 'ず', '', 'phủ định ず');
  add(s.nai + 'ずに', '', 'phủ định ずに');
  add(s.nai + 'なきゃ', '', 'phải');
  add(s.masu + 'ます', 'masu', 'lịch sự');
  add(s.masu + 'たい', 'adj-i', 'muốn');
  add(s.masu + 'たがる', 'v5r', 'người khác muốn');
  add(s.masu + 'ながら', '', 'vừa… vừa');
  add(s.masu + 'なさい', '', 'mệnh lệnh nhẹ');
  add(s.masu + 'そう', 'na', 'trông có vẻ');
  add(s.masu + 'すぎる', 'v1', 'quá mức');
  add(s.masu + '過ぎる', 'v1', 'quá mức');
  add(s.masu + 'やすい', 'adj-i', 'dễ');
  add(s.masu + 'にくい', 'adj-i', 'khó');
  add(s.masu + '始める', 'v1', 'bắt đầu');
  if (s.masu) add(s.masu, '', 'dạng nối (bỏ ます)');
  add(s.te, 'te', 'thể て');
  add(s.ta, '', 'quá khứ');
  add(s.ta + 'ら', '', 'nếu (たら)');
  add(s.ta + 'り', '', 'liệt kê (たり)');
  add(s.ba, '', 'nếu (ば)');
  add(s.volitional, '', 'ý chí, rủ');
  add(s.imperative, '', 'mệnh lệnh');
  add(s.potential, 'v1', s.potential === s.passive ? 'khả năng hoặc bị động' : 'khả năng');
  if (s.potential !== s.passive) add(s.passive, 'v1', 'bị động');
  add(s.causative, 'v1', 'sai khiến');
}

for (const [type, g] of Object.entries(GODAN)) verbRules(type, g[0], stemsOf(g[0], type)!);
verbRules('v1', 'る', stemsOf('る', 'v1')!);
rule('れる', 'る', 'v1', 'v1', 'khả năng (nói tắt)');
rule('よ', 'る', '', 'v1', 'mệnh lệnh');
verbRules('vs-i', 'する', stemsOf('する', 'vs-i')!);
rule('せず', 'する', '', 'vs-i', 'phủ định ず');
rule('せずに', 'する', '', 'vs-i', 'phủ định ずに');
verbRules('vk', 'くる', stemsOf('くる', 'vk')!);
verbRules('vk', '来る', stemsOf('来る', 'vk')!);
for (const k of ['い', '行']) for (const [f, inT, name] of [['って', 'te', 'thể て'], ['った', '', 'quá khứ'], ['ったら', '', 'nếu (たら)'], ['ったり', '', 'liệt kê (たり)']]) rule(k + f, k + 'く', inT, 'v5k', name);
rule('います', 'る', 'masu', 'v5aru', 'lịch sự');
rule('い', 'る', '', 'v5aru', 'mệnh lệnh');
for (const w of ['ある', '有る', '在る']) rule('ない', w, 'adj-i', 'v5r', 'phủ định');
// 問う, 乞う
for (const [f, inT, name] of [['うて', 'te', 'thể て'], ['うた', '', 'quá khứ'], ['うたら', '', 'nếu (たら)']]) rule(f, 'う', inT, 'v5u-s', name);
// Danh từ ghép する: 勉強する, 勉強できる.
rule('する', '', 'vs-i', 'vs', 'làm (する)');
// Các đuôi nối sau ます.
for (const [f, name] of [['ました', 'quá khứ'], ['ません', 'phủ định'], ['ませんでした', 'phủ định, quá khứ'], ['ましょう', 'rủ'], ['ましょうか', 'rủ'], ['ますか', 'hỏi'], ['ませんか', 'mời'], ['まして', 'thể て'], ['ましたら', 'nếu (たら)']]) rule(f, 'ます', '', 'masu', name);
// Các đuôi nối sau thể て.
for (const t of ['て', 'で']) {
  for (const [f, inT, name] of [
    ['いる', 'v1', 'đang'], ['る', 'v1', 'đang'], ['いく', 'v5k', 'tiếp tục'], ['くる', 'vk', 'dần dần (くる)'], ['おく', 'v5k', 'làm sẵn'], ['しまう', 'v5u', 'xong hẳn hoặc lỡ (しまう)'], ['みる', 'v1', 'thử'],
    ['ある', 'v5r', 'đã làm sẵn'], ['もらう', 'v5u', 'được làm cho'], ['くれる', 'v1', 'làm cho mình'], ['あげる', 'v1', 'làm cho'], ['ほしい', 'adj-i', 'muốn người khác'], ['いただく', 'v5k', 'được làm cho'],
    ['ください', '', 'hãy'], ['下さい', '', 'hãy'], ['も', '', 'dù'], ['は', '', 'mà, thì'], ['から', '', 'sau khi'],
  ]) rule(t + f, t, inT, 'te', name);
}
for (const [short, te] of [['ちゃう', 'て'], ['じゃう', 'で']]) rule(short, te, 'v5u', 'te', 'xong hẳn hoặc lỡ (nói tắt)');
for (const [short, te] of [['とく', 'て'], ['どく', 'で']]) rule(short, te, 'v5k', 'te', 'làm sẵn (nói tắt)');
for (const [short, te] of [['ちゃ', 'て'], ['じゃ', 'で']]) rule(short, te, '', 'te', 'mà, thì (nói tắt)');
// Tính từ い.
const adjRules = (s: string, dict: string) => {
  for (const [f, inT, name] of [
    ['くない', 'adj-i', 'phủ định'], ['かった', '', 'quá khứ'], ['かったら', '', 'nếu (たら)'], ['くて', 'te', 'nối câu'], ['く', '', 'trạng từ'], ['ければ', '', 'nếu (ば)'], ['そう', 'na', 'trông có vẻ'],
    ['すぎる', 'v1', 'quá mức'], ['過ぎる', 'v1', 'quá mức'], ['くなる', 'v5r', 'trở nên'], ['くありません', '', 'phủ định, lịch sự'], ['さ', '', 'danh từ hoá'], ['きゃ', '', 'phải'],
  ]) rule(s + f, dict, inT, 'adj-i', name);
  rule(dict + 'です', dict, '', 'adj-i', 'lịch sự');
  rule(s + 'かったです', dict, '', 'adj-i', 'quá khứ, lịch sự');
  rule(s + 'くないです', dict, '', 'adj-i', 'phủ định, lịch sự');
};
adjRules('', 'い');
adjRules('よ', 'いい');
// Tính từ な và danh từ.
for (const [f, name] of [['です', 'lịch sự'], ['でした', 'quá khứ, lịch sự'], ['だ', 'là'], ['だった', 'quá khứ'], ['で', 'nối câu'], ['じゃない', 'phủ định'], ['ではない', 'phủ định'], ['じゃなかった', 'phủ định, quá khứ'], ['ではなかった', 'phủ định, quá khứ'], ['じゃありません', 'phủ định, lịch sự'], ['ではありません', 'phủ định, lịch sự'], ['でしょう', 'có lẽ'], ['な', 'trước danh từ'], ['に', 'trạng từ']]) rule(f, '', '', 'na', name);

const BY_END = new Map<string, Rule[]>();
for (const r of RULES) {
  const k = r[0].at(-1)!;
  BY_END.set(k, [...(BY_END.get(k) ?? []), r]);
}

/** Mọi từ gốc có thể có của một dạng đã chia. Phải đối chiếu loại từ (fits) với từ điển vì nhiều kết quả là từ không có thật. */
export function deinflect(text: string): Origin[] {
  const out: Origin[] = [];
  const seen = new Set<string>();
  const queue: Origin[] = [{ base: text, type: '', steps: [] }];
  for (let n = 0; n < queue.length && n < 600; n++) {
    const cur = queue[n];
    if (cur.steps.length > 6) continue;
    for (const [from, to, inType, outType, name] of BY_END.get(cur.base.at(-1) ?? '') ?? []) {
      // Dạng đầu tiên thì đuôi nào cũng thử; các bước sau phải đúng loại.
      if (cur.steps.length && inType !== cur.type) continue;
      if (!cur.base.endsWith(from) || (cur.base.length === from.length && !to)) continue;
      const base = cur.base.slice(0, cur.base.length - from.length) + to;
      if (base.length < 1 || base === to && to.length < 2 && to !== 'する') continue;
      const key = `${base}|${outType}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const next = { base, type: outType, steps: [name, ...cur.steps] };
      queue.push(next);
      if (outType !== 'te' && outType !== 'masu') out.push(next);
    }
  }
  return out;
}

/** Loại từ trong từ điển có hợp với loại mà phép dò ngược đòi hỏi không. */
export function fits(type: string, pos: string[]): boolean {
  if (type === 'na') return pos.some((p) => /^(adj-na|n|adj-no|pn)$/.test(p));
  if (type === 'vs-i') return pos.some((p) => /^vs-/.test(p));
  if (type === 'v1') return pos.some((p) => /^v(1|z)/.test(p));
  if (type === 'adj-i') return pos.some((p) => /^adj-i/.test(p));
  if (type === 'vs' || type === 'v5aru') return pos.includes(type);
  return pos.some((p) => p === type || p.startsWith(type + '-') || (type === 'v5r' && p === 'v5aru'));
}

const POS_VI: [RegExp, string][] = [
  [/^v1/, 'động từ nhóm 2'], [/^v5/, 'động từ nhóm 1'], [/^(vk|vs-)/, 'động từ bất quy tắc'], [/^vs$/, 'ghép được với する'],
  [/^vt$/, 'tha động từ'], [/^vi$/, 'tự động từ'], [/^adj-i/, 'tính từ い'], [/^adj-na$/, 'tính từ な'], [/^adj-no$/, 'dùng với の'],
  [/^(adj-pn|adj-f)$/, 'đứng trước danh từ'], [/^adj-t$/, 'tính từ たる'], [/^adv-to$/, 'trạng từ dùng với と'], [/^adv$/, 'trạng từ'], [/^n$/, 'danh từ'], [/^pn$/, 'đại từ'], [/^n?-?pref$/, 'tiền tố'],
  [/^(suf|n-suf)$/, 'hậu tố'], [/^ctr$/, 'từ đếm'], [/^num$/, 'số từ'], [/^exp$/, 'cụm từ'], [/^int$/, 'thán từ'], [/^conj$/, 'liên từ'], [/^prt$/, 'trợ từ'], [/^(aux|aux-v|aux-adj|cop)$/, 'trợ động từ'],
];
/** Tên loại từ bằng tiếng Việt, bỏ các mã ít gặp. */
export const posLabels = (pos: string[]) => [...new Set(pos.flatMap((p) => POS_VI.find(([re]) => re.test(p))?.[1] ?? []))];
