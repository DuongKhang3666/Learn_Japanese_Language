import { toHiragana, toKatakana } from 'wanakana';
import { readingsOf, type Kana } from '../../data/kana';

/** Chuẩn hoá câu trả lời: bỏ dấu (ō → o), chữ thường, chỉ giữ a–z. */
export function normalizeRomaji(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

/**
 * Chấm câu gõ romaji: đúng nếu khớp một cách đọc đã khai báo,
 * hoặc wanakana chuyển câu gõ ra đúng chữ (bắt thêm các kiểu gõ IME như "xtu", "thi").
 */
export function isRomajiCorrect(kana: Kana, answer: string): boolean {
  const a = normalizeRomaji(answer);
  if (!a) return false;
  if (readingsOf(kana).includes(a)) return true;
  const converted = kana.script === 'hiragana' ? toHiragana(a) : toKatakana(a);
  return converted === kana.char;
}
