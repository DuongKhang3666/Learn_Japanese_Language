const C = 60;
const f = (n: number) => n.toFixed(1);

/** Hoa 花丸 vẽ một nét: xoắn ốc từ giữa ra, rồi 7 cánh vòng quanh. Hơi lệch cho giống nét bút tay. */
function flowerPath(): string {
  const pts: string[] = [];
  for (let i = 0; i <= 66; i++) {
    const t = i / 66;
    const a = -Math.PI / 2 + t * Math.PI * 2 * 2.6;
    const r = 3 + t * 27;
    pts.push(`${i ? 'L' : 'M'}${f(C + Math.cos(a) * r)} ${f(C + Math.sin(a) * r * 0.97)}`);
  }
  const start = -Math.PI / 2 + Math.PI * 2 * 2.6;
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a1 = start + ((i + 1) / n) * Math.PI * 2;
    const at = (a: number, r: number) => `${f(C + Math.cos(a) * r)} ${f(C + Math.sin(a) * r)}`;
    const wob = i % 2 ? 58 : 55;
    const a0 = start + (i / n) * Math.PI * 2;
    pts.push(`C${at(a0 + 0.02, wob)} ${at(a1 - 0.02, wob)} ${at(a1, 33)}`);
  }
  return pts.join('');
}

const FLOWER = flowerPath();
const CIRCLE = 'M64 14C34 12 14 34 15 62C16 90 38 106 64 105C92 104 107 82 105 56C103 30 82 13 56 16';

/** Dấu chấm bài của giáo viên Nhật: 花丸 cho bài làm tốt, vòng tròn cho bài đạt. */
export function Hanamaru({ kind = 'flower', className = 'h-36 w-36' }: { kind?: 'flower' | 'circle'; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={`mx-auto text-seal ${className}`} fill="none" stroke="currentColor" strokeWidth={kind === 'flower' ? 4.2 : 5.5} strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={kind === 'flower' ? 'Hoa điểm tốt' : 'Dấu đạt'}>
      <path d={kind === 'flower' ? FLOWER : CIRCLE} pathLength={1} className="draw-slow" />
    </svg>
  );
}
