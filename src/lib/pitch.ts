// Trọng âm cao độ kiểu Tokyo. n = vị trí mora mà sau nó giọng hạ xuống (0 = không hạ).

const SMALL = new Set([...'ゃゅょぁぃぅぇぉゎャュョァィゥェォヮ']);

/** Tách cách đọc kana thành các mora (âm ghép như きゃ tính là một mora; っ, ん, ー là một mora). */
export function moras(reading: string): string[] {
  const out: string[] = [];
  for (const ch of reading) {
    if (SMALL.has(ch) && out.length) out[out.length - 1] += ch;
    else out.push(ch);
  }
  return out;
}

export type PitchPattern = 'heiban' | 'atamadaka' | 'nakadaka' | 'odaka';

export function patternOf(n: number, moraCount: number): PitchPattern {
  if (n === 0) return 'heiban';
  if (n === 1) return 'atamadaka';
  if (n === moraCount) return 'odaka';
  return 'nakadaka';
}

export const PATTERN_LABEL: Record<PitchPattern, { jp: string; vi: string }> = {
  heiban: { jp: '平板', vi: 'Bằng' },
  atamadaka: { jp: '頭高', vi: 'Cao đầu' },
  nakadaka: { jp: '中高', vi: 'Cao giữa' },
  odaka: { jp: '尾高', vi: 'Cao cuối' },
};

/** Cao (true) / thấp (false) cho từng mora, cộng thêm một vị trí cho trợ từ phía sau. */
export function pitchLevels(n: number, moraCount: number): boolean[] {
  const out: boolean[] = [];
  for (let i = 1; i <= moraCount + 1; i++) {
    if (n === 0) out.push(i !== 1);
    else if (n === 1) out.push(i === 1);
    else out.push(i !== 1 && i <= n);
  }
  return out;
}
