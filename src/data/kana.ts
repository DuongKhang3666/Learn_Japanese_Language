// Bảng chữ cái: Hiragana 104 + Katakana 104 + 25 âm Katakana mở rộng = 233 chữ.
// Katakana sinh từ Hiragana bằng cách cộng 0x60 vào mã Unicode
// (ぁ U+3041 … ゖ U+3096 ↔ ァ U+30A1 … ヶ U+30F6, cùng thứ tự).

export type Script = 'hiragana' | 'katakana';
export type KanaGroup = 'basic' | 'dakuten' | 'yoon' | 'extended';

export interface Kana {
  /** Mã duy nhất, ví dụ "h-ka", "k-kya", "k-x-fa". */
  id: string;
  char: string;
  /** Romaji Hepburn. */
  romaji: string;
  /** Các cách gõ khác cũng được chấp nhận. */
  alt: string[];
  script: Script;
  group: KanaGroup;
  /** Hàng (gyō) để xếp bảng. */
  row: string;
  /** Cột trong bảng: 0–4 (a i u e o) hoặc 0–2 (ya yu yo). */
  col: number;
}

type Cell = [char: string, romaji: string, ...alt: string[]] | null;
type Row = { row: string; cells: Cell[] };

const BASIC: Row[] = [
  { row: 'a', cells: [['あ', 'a'], ['い', 'i'], ['う', 'u'], ['え', 'e'], ['お', 'o']] },
  { row: 'ka', cells: [['か', 'ka'], ['き', 'ki'], ['く', 'ku'], ['け', 'ke'], ['こ', 'ko']] },
  { row: 'sa', cells: [['さ', 'sa'], ['し', 'shi', 'si'], ['す', 'su'], ['せ', 'se'], ['そ', 'so']] },
  { row: 'ta', cells: [['た', 'ta'], ['ち', 'chi', 'ti'], ['つ', 'tsu', 'tu'], ['て', 'te'], ['と', 'to']] },
  { row: 'na', cells: [['な', 'na'], ['に', 'ni'], ['ぬ', 'nu'], ['ね', 'ne'], ['の', 'no']] },
  { row: 'ha', cells: [['は', 'ha'], ['ひ', 'hi'], ['ふ', 'fu', 'hu'], ['へ', 'he'], ['ほ', 'ho']] },
  { row: 'ma', cells: [['ま', 'ma'], ['み', 'mi'], ['む', 'mu'], ['め', 'me'], ['も', 'mo']] },
  { row: 'ya', cells: [['や', 'ya'], null, ['ゆ', 'yu'], null, ['よ', 'yo']] },
  { row: 'ra', cells: [['ら', 'ra'], ['り', 'ri'], ['る', 'ru'], ['れ', 're'], ['ろ', 'ro']] },
  { row: 'wa', cells: [['わ', 'wa'], null, null, null, ['を', 'wo', 'o']] },
  { row: 'n', cells: [['ん', 'n', 'nn']] },
];

const DAKUTEN: Row[] = [
  { row: 'ga', cells: [['が', 'ga'], ['ぎ', 'gi'], ['ぐ', 'gu'], ['げ', 'ge'], ['ご', 'go']] },
  { row: 'za', cells: [['ざ', 'za'], ['じ', 'ji', 'zi'], ['ず', 'zu'], ['ぜ', 'ze'], ['ぞ', 'zo']] },
  { row: 'da', cells: [['だ', 'da'], ['ぢ', 'ji', 'di'], ['づ', 'zu', 'du'], ['で', 'de'], ['ど', 'do']] },
  { row: 'ba', cells: [['ば', 'ba'], ['び', 'bi'], ['ぶ', 'bu'], ['べ', 'be'], ['ぼ', 'bo']] },
  { row: 'pa', cells: [['ぱ', 'pa'], ['ぴ', 'pi'], ['ぷ', 'pu'], ['ぺ', 'pe'], ['ぽ', 'po']] },
];

const YOON: Row[] = [
  { row: 'kya', cells: [['きゃ', 'kya'], ['きゅ', 'kyu'], ['きょ', 'kyo']] },
  { row: 'sha', cells: [['しゃ', 'sha', 'sya'], ['しゅ', 'shu', 'syu'], ['しょ', 'sho', 'syo']] },
  { row: 'cha', cells: [['ちゃ', 'cha', 'tya', 'cya'], ['ちゅ', 'chu', 'tyu', 'cyu'], ['ちょ', 'cho', 'tyo', 'cyo']] },
  { row: 'nya', cells: [['にゃ', 'nya'], ['にゅ', 'nyu'], ['にょ', 'nyo']] },
  { row: 'hya', cells: [['ひゃ', 'hya'], ['ひゅ', 'hyu'], ['ひょ', 'hyo']] },
  { row: 'mya', cells: [['みゃ', 'mya'], ['みゅ', 'myu'], ['みょ', 'myo']] },
  { row: 'rya', cells: [['りゃ', 'rya'], ['りゅ', 'ryu'], ['りょ', 'ryo']] },
  { row: 'gya', cells: [['ぎゃ', 'gya'], ['ぎゅ', 'gyu'], ['ぎょ', 'gyo']] },
  { row: 'ja', cells: [['じゃ', 'ja', 'zya', 'jya'], ['じゅ', 'ju', 'zyu', 'jyu'], ['じょ', 'jo', 'zyo', 'jyo']] },
  { row: 'bya', cells: [['びゃ', 'bya'], ['びゅ', 'byu'], ['びょ', 'byo']] },
  { row: 'pya', cells: [['ぴゃ', 'pya'], ['ぴゅ', 'pyu'], ['ぴょ', 'pyo']] },
];

// Q6: 25 âm Katakana mở rộng theo 外来語の表記 (1991).
// Bảng 1 (13 âm thông dụng) + 12 âm hay gặp của bảng 2. Xếp theo hàng phụ âm, cột theo nguyên âm a i u e o.
const EXTENDED: Row[] = [
  { row: 'v', cells: [['ヴァ', 'va'], ['ヴィ', 'vi'], ['ヴ', 'vu'], ['ヴェ', 've'], ['ヴォ', 'vo']] },
  { row: 'f', cells: [['ファ', 'fa'], ['フィ', 'fi'], ['フュ', 'fyu'], ['フェ', 'fe'], ['フォ', 'fo']] },
  { row: 'w', cells: [null, ['ウィ', 'wi'], null, ['ウェ', 'we'], ['ウォ', 'wo']] },
  { row: 'ts', cells: [['ツァ', 'tsa'], null, null, ['ツェ', 'tse'], ['ツォ', 'tso']] },
  { row: 't', cells: [null, ['ティ', 'ti', 'thi'], ['トゥ', 'tu', 'twu'], null, null] },
  { row: 'd', cells: [null, ['ディ', 'di', 'dhi'], ['ドゥ', 'du', 'dwu'], null, null] },
  { row: 'ty', cells: [null, null, ['テュ', 'tyu', 'thu'], null, null] },
  { row: 'dy', cells: [null, null, ['デュ', 'dyu', 'dhu'], null, null] },
  { row: 'sh', cells: [null, null, null, ['シェ', 'she', 'sye'], null] },
  { row: 'ch', cells: [null, null, null, ['チェ', 'che', 'tye'], null] },
  { row: 'j', cells: [null, null, null, ['ジェ', 'je', 'zye', 'jye'], null] },
];

export function toKatakana(text: string): string {
  return Array.from(text)
    .map((ch) => {
      const code = ch.codePointAt(0)!;
      return code >= 0x3041 && code <= 0x3096 ? String.fromCodePoint(code + 0x60) : ch;
    })
    .join('');
}

function build(rows: Row[], group: KanaGroup, script: Script): Kana[] {
  const prefix = script === 'hiragana' ? 'h' : 'k';
  const out: Kana[] = [];
  for (const { row, cells } of rows) {
    cells.forEach((cell, col) => {
      if (!cell) return;
      const [char, romaji, ...alt] = cell;
      // ぢ/づ trùng romaji với じ/ず → thêm tiền tố để id không trùng.
      let key = romaji;
      if (group === 'dakuten' && row === 'da' && (col === 1 || col === 2)) key = `d${romaji}`;
      if (group === 'extended') key = `x-${romaji}`;
      out.push({
        id: `${prefix}-${key}`,
        char: group === 'extended' || script === 'hiragana' ? char : toKatakana(char),
        romaji,
        alt,
        script,
        group,
        row,
        col,
      });
    });
  }
  return out;
}

export const HIRAGANA: Kana[] = [
  ...build(BASIC, 'basic', 'hiragana'),
  ...build(DAKUTEN, 'dakuten', 'hiragana'),
  ...build(YOON, 'yoon', 'hiragana'),
];

export const KATAKANA: Kana[] = [
  ...build(BASIC, 'basic', 'katakana'),
  ...build(DAKUTEN, 'dakuten', 'katakana'),
  ...build(YOON, 'yoon', 'katakana'),
  ...build(EXTENDED, 'extended', 'katakana'),
];

export const ALL_KANA: Kana[] = [...HIRAGANA, ...KATAKANA];
export const KANA_BY_ID = new Map(ALL_KANA.map((k) => [k.id, k]));

export function kanaOf(script: Script): Kana[] {
  return script === 'hiragana' ? HIRAGANA : KATAKANA;
}

/** Mọi cách đọc được chấp nhận của một chữ. */
export function readingsOf(k: Kana): string[] {
  return [k.romaji, ...k.alt];
}

const SOURCE: Record<KanaGroup, Row[]> = { basic: BASIC, dakuten: DAKUTEN, yoon: YOON, extended: EXTENDED };

/** Bố cục lưới để vẽ bảng (giữ ô trống như bảng gojūon). */
export function chartRows(script: Script, group: KanaGroup): { row: string; cells: (Kana | null)[] }[] {
  const list = kanaOf(script);
  return SOURCE[group].map(({ row, cells }) => ({
    row,
    cells: cells.map((_, col) => list.find((k) => k.group === group && k.row === row && k.col === col) ?? null),
  }));
}

export function groupsOf(script: Script): KanaGroup[] {
  return script === 'hiragana' ? ['basic', 'dakuten', 'yoon'] : ['basic', 'dakuten', 'yoon', 'extended'];
}

export const GROUP_LABEL: Record<KanaGroup, string> = {
  basic: 'Cơ bản',
  dakuten: 'Âm đục',
  yoon: 'Âm ghép',
  extended: 'Âm mở rộng',
};
