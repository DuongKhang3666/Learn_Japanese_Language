// Tính chỗ của các ô chữ trong bài ghép câu.

/** Xếp các ô bề rộng w thành hàng rộng tối đa max. rowH = chiều cao một hàng gồm cả khe. */
export function flow(w: number[], max: number, gap: number, rowH: number, center: boolean): { at: [number, number][]; rows: number } {
  const at: [number, number][] = [];
  let rows = 0;
  for (let i = 0; i < w.length; ) {
    let end = i + 1;
    let width = w[i];
    while (end < w.length && width + gap + w[end] <= max) width += gap + w[end++];
    let x = center ? Math.max(0, (max - width) / 2) : 0;
    for (; i < end; i++) {
      at.push([x, rows * rowH]);
      x += w[i] + gap;
    }
    rows++;
  }
  return { at, rows };
}

/** Thả ô có tâm ở (cx, cy) thì chen vào vị trí thứ mấy trong hàng ô w (xếp từ trái). */
export function dropAt(w: number[], max: number, gap: number, rowH: number, cx: number, cy: number): number {
  const { at } = flow(w, max, gap, rowH, false);
  for (let k = 0; k < at.length; k++) {
    const [x, y] = at[k];
    if (cy < y || (cy < y + rowH && cx < x + w[k] / 2)) return k;
  }
  return w.length;
}
