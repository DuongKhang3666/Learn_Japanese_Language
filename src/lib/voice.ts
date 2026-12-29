/**
 * Lời đọc của một từ: "chữ<TAB>cách đọc". speak() tìm bản thu giọng người của đúng từ đó (橋 khác 箸 dù cùng đọc はし),
 * không có thì để máy đọc phần kana. Câu thường không có dấu TAB nên máy đọc như cũ.
 */
export const sayOf = (w: { w: string; r: string }) => `${w.w}\t${w.r}`;
/** Phần để máy đọc và để hiện chữ. */
export const plainSay = (say: string) => say.slice(say.indexOf('\t') + 1);
