import { moras, patternOf, pitchLevels, PATTERN_LABEL } from '../lib/pitch';

/** Đồ thị trọng âm: chấm cao/thấp trên từng mora, chấm rỗng là trợ từ phía sau. Hiện mọi kiểu nếu từ có nhiều kiểu. */
export function PitchGraph({ reading, accents }: { reading: string; accents: number[] }) {
  const m = moras(reading);
  return (
    <div className="space-y-2">
      {accents.map((n) => {
        const lv = pitchLevels(n, m.length);
        const step = 34;
        const w = step * (m.length + 1);
        const y = (high: boolean) => (high ? 10 : 34);
        const pat = patternOf(n, m.length);
        return (
          <div key={n} className="flex items-center gap-3">
            <svg viewBox={`0 0 ${w} 64`} width={w} height={64} className="shrink-0 overflow-visible" role="img" aria-label={`Trọng âm ${PATTERN_LABEL[pat].vi}`}>
              <polyline
                points={lv.map((h, i) => `${i * step + step / 2},${y(h)}`).join(' ')}
                fill="none"
                stroke="var(--muted)"
                strokeWidth={2}
              />
              {lv.map((h, i) => (
                <circle key={i} cx={i * step + step / 2} cy={y(h)} r={5} fill={i === m.length ? 'var(--card)' : h ? 'var(--pitch-high)' : 'var(--pitch-low)'} stroke={h ? 'var(--pitch-high)' : 'var(--pitch-low)'} strokeWidth={2} />
              ))}
              {m.map((mo, i) => (
                <text key={i} x={i * step + step / 2} y={58} textAnchor="middle" fontSize={15} fill={lv[i] ? 'var(--pitch-high)' : 'var(--pitch-low)'} className="font-jp">
                  {mo}
                </text>
              ))}
            </svg>
            <div className="text-sm">
              <div className="font-jp">{PATTERN_LABEL[pat].jp}</div>
              <div className="text-muted">
                {PATTERN_LABEL[pat].vi} [{n}]
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
