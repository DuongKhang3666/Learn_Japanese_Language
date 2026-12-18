import { describe, expect, it } from 'vitest';
import { ALL_KANA, HIRAGANA, KATAKANA, chartRows, toKatakana } from './kana';
import { isRomajiCorrect } from '../features/quiz/romaji';

const find = (char: string) => ALL_KANA.find((k) => k.char === char)!;

describe('dữ liệu kana', () => {
  it('đủ 233 chữ: 46 + 25 + 33 mỗi bảng, cộng 25 âm Katakana mở rộng', () => {
    for (const list of [HIRAGANA, KATAKANA]) {
      expect(list.filter((k) => k.group === 'basic')).toHaveLength(46);
      expect(list.filter((k) => k.group === 'dakuten')).toHaveLength(25);
      expect(list.filter((k) => k.group === 'yoon')).toHaveLength(33);
    }
    expect(KATAKANA.filter((k) => k.group === 'extended')).toHaveLength(25);
    expect(ALL_KANA).toHaveLength(233);
  });

  it('không trùng id, không trùng chữ', () => {
    expect(new Set(ALL_KANA.map((k) => k.id)).size).toBe(233);
    expect(new Set(ALL_KANA.map((k) => k.char)).size).toBe(233);
  });

  it('Katakana sinh đúng từ Hiragana', () => {
    expect(toKatakana('きゃ')).toBe('キャ');
    expect(find('ツ').romaji).toBe('tsu');
    expect(find('ヲ').alt).toContain('o');
  });

  it('âm mở rộng đều là Katakana', () => {
    for (const k of KATAKANA.filter((x) => x.group === 'extended')) {
      expect(k.char).toMatch(/^[゠-ヿ]+$/);
    }
  });

  it('bảng giữ ô trống', () => {
    const ya = chartRows('hiragana', 'basic').find((r) => r.row === 'ya')!;
    expect(ya.cells.map((c) => c?.char ?? null)).toEqual(['や', null, 'ゆ', null, 'よ']);
  });
});

describe('chấm romaji', () => {
  it('chấp nhận các cách gõ khác', () => {
    expect(isRomajiCorrect(find('し'), 'shi')).toBe(true);
    expect(isRomajiCorrect(find('し'), ' SI ')).toBe(true);
    expect(isRomajiCorrect(find('つ'), 'tu')).toBe(true);
    expect(isRomajiCorrect(find('を'), 'o')).toBe(true);
    expect(isRomajiCorrect(find('ん'), 'nn')).toBe(true);
    expect(isRomajiCorrect(find('じゃ'), 'zya')).toBe(true);
    expect(isRomajiCorrect(find('ティ'), 'thi')).toBe(true);
    expect(isRomajiCorrect(find('ファ'), 'fa')).toBe(true);
  });

  it('từ chối câu sai', () => {
    expect(isRomajiCorrect(find('し'), 'chi')).toBe(false);
    expect(isRomajiCorrect(find('ティ'), 'chi')).toBe(false);
    expect(isRomajiCorrect(find('あ'), '')).toBe(false);
  });

  it('mọi chữ đều chấm đúng với romaji chuẩn của nó', () => {
    for (const k of ALL_KANA) expect(isRomajiCorrect(k, k.romaji), k.char).toBe(true);
  });
});
