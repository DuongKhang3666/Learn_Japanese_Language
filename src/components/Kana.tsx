import { moras, patternOf, PATTERN_LABEL, pitchLevels } from '../lib/pitch';
import { useSettings } from '../store/settings';

/** Cách đọc của một từ, tô mora cao và thấp theo trọng âm Tokyo. Không có trọng âm hoặc đã tắt thì hiện như chữ thường. */
export function Kana({ r, p, w, className = '', plain = 'text-muted' }: { r: string; p?: number[]; /** Mặt chữ của từ: trùng cách đọc mà không có gì để tô thì khỏi lặp lại. */ w?: string; className?: string; /** Màu khi không tô. */ plain?: string }) {
  const on = useSettings((s) => s.pitchColor);
  const n = p?.[0];
  const m = moras(r);
  if (!on || n === undefined || n > m.length)
    return w === r ? null : (
      <span lang="ja" className={`font-jp ${plain} ${className}`}>
        {r}
      </span>
    );
  const high = pitchLevels(n, m.length);
  return (
    <span lang="ja" role="img" aria-label={`${r}, trọng âm ${PATTERN_LABEL[patternOf(n, m.length)].vi.toLowerCase()}`} className={`kana-pitch font-jp ${className}`}>
      {m.map((x, i) => (
        <span key={i} className="mora" data-high={high[i] || undefined} data-drop={(high[i] && !high[i + 1]) || undefined}>
          {x}
        </span>
      ))}
    </span>
  );
}

/** Chú thích hai màu trọng âm. */
export const PitchLegend = () => (
  <p className="text-xs text-muted">
    <b className="text-(--pitch-high)">Hồng, có gạch trên</b>: đọc cao. <b className="text-(--pitch-low)">Xanh ngọc</b>: đọc thấp. Gạch gập xuống là chỗ hạ giọng.
  </p>
);
