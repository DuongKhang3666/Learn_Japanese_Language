// Chấm nét viết đơn giản (không tính vào ôn tập):
// so số nét, điểm đầu/cuối (≤ 18% khung 109) và hướng nét (≤ 45°) với nét mẫu KanjiVG.

export type Pt = [number, number];

export const BOX = 109;
export const MAX_DIST = 0.18 * BOX;
export const MAX_ANGLE = 45;

/** Lấy mẫu điểm trên đường SVG (dùng SVGPathElement của trình duyệt). */
export function samplePath(d: string, n = 32): Pt[] {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  el.setAttribute('d', d);
  const len = el.getTotalLength();
  return Array.from({ length: n }, (_, i) => {
    const p = el.getPointAtLength((len * i) / (n - 1));
    return [p.x, p.y] as Pt;
  });
}

export function resample(points: Pt[], n = 32): Pt[] {
  if (points.length < 2) return Array.from({ length: n }, () => points[0] ?? [0, 0]);
  const dist: number[] = [0];
  for (let i = 1; i < points.length; i++) dist.push(dist[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const total = dist[dist.length - 1] || 1;
  const out: Pt[] = [];
  let j = 1;
  for (let i = 0; i < n; i++) {
    const t = (total * i) / (n - 1);
    while (j < points.length - 1 && dist[j] < t) j++;
    const seg = dist[j] - dist[j - 1] || 1;
    const f = Math.min(1, Math.max(0, (t - dist[j - 1]) / seg));
    out.push([points[j - 1][0] + (points[j][0] - points[j - 1][0]) * f, points[j - 1][1] + (points[j][1] - points[j - 1][1]) * f]);
  }
  return out;
}

const angleOf = (p: Pt[]) => (Math.atan2(p[p.length - 1][1] - p[0][1], p[p.length - 1][0] - p[0][0]) * 180) / Math.PI;

export interface StrokeResult {
  ok: boolean;
  reason?: string;
}

export function scoreStroke(drawn: Pt[], target: Pt[]): StrokeResult {
  const d = resample(drawn);
  const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  if (dist(d[0], target[0]) > MAX_DIST) return { ok: false, reason: 'Điểm bắt đầu lệch' };
  if (dist(d[d.length - 1], target[target.length - 1]) > MAX_DIST) return { ok: false, reason: 'Điểm kết thúc lệch' };
  // Nét chấm rất ngắn: bỏ qua kiểm tra hướng.
  if (dist(target[0], target[target.length - 1]) > 8) {
    let diff = Math.abs(angleOf(d) - angleOf(target)) % 360;
    if (diff > 180) diff = 360 - diff;
    if (diff > MAX_ANGLE) return { ok: false, reason: 'Sai hướng nét' };
  }
  return { ok: true };
}
