import { useEffect, useMemo, useRef, useState } from 'react';
import { findStrokes } from '../../data/content';
import { Segmented, smallBtn } from '../../components/ui';
import { BOX, samplePath, scoreStroke, type Pt } from './scoring';

type Mode = 'anim' | 'trace' | 'free';

/** Luyện viết một chữ: xem hoạt ảnh thứ tự nét → tô theo mẫu mờ → ẩn mẫu và tự viết. */
export function StrokePractice({ char, onFinish }: { char: string; onFinish?: () => void }) {
  const [paths, setPaths] = useState<string[] | null | undefined>(undefined);
  const [mode, setMode] = useState<Mode>('anim');

  useEffect(() => {
    setPaths(undefined);
    void findStrokes(char).then(setPaths);
  }, [char]);

  if (paths === undefined) return <div className="skeleton mx-auto aspect-square w-full max-w-80 !rounded-2xl" role="status" aria-label="Đang tải nét chữ" />;
  if (paths === null) return <p className="py-10 text-center text-muted">Chưa có dữ liệu nét cho chữ {char}.</p>;

  return (
    <div className="space-y-4">
      <Segmented<Mode>
        label="Chế độ luyện viết"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'anim', label: 'Xem nét' },
          { value: 'trace', label: 'Tô theo' },
          { value: 'free', label: 'Tự viết' },
        ]}
      />
      {mode === 'anim' ? <Animation key={char} paths={paths} /> : <Drawing key={`${char}-${mode}`} paths={paths} guide={mode === 'trace'} onFinish={onFinish} />}
      <p className="text-center text-xs text-muted">{paths.length} nét · Nguồn nét: KanjiVG (CC BY-SA 3.0)</p>
    </div>
  );
}

function Frame({ children, onPointerDown, onPointerMove, onPointerUp, svgRef }: {
  children: React.ReactNode;
  onPointerDown?: (e: React.PointerEvent<SVGSVGElement>) => void;
  onPointerMove?: (e: React.PointerEvent<SVGSVGElement>) => void;
  onPointerUp?: (e: React.PointerEvent<SVGSVGElement>) => void;
  svgRef?: React.Ref<SVGSVGElement>;
}) {
  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${BOX} ${BOX}`}
      className="mx-auto aspect-square w-full max-w-80 touch-none rounded-2xl border border-line bg-card select-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <path d={`M${BOX / 2} 0V${BOX}M0 ${BOX / 2}H${BOX}`} stroke="var(--line)" strokeWidth={0.6} strokeDasharray="2 2" />
      {children}
    </svg>
  );
}

const strokeProps = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

function Animation({ paths }: { paths: string[] }) {
  const [run, setRun] = useState(0);
  const per = 0.7;
  return (
    <div className="space-y-3">
      <Frame>
        {paths.map((d, i) => (
          <path key={i} d={d} stroke="var(--line)" strokeWidth={3} {...strokeProps} />
        ))}
        {paths.map((d, i) => (
          <path
            key={`${run}-${i}`}
            d={d}
            stroke="var(--ink)"
            strokeWidth={3.2}
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1}
            {...strokeProps}
          >
            <animate attributeName="stroke-dashoffset" from="1" to="0" begin={`${i * per}s`} dur={`${per * 0.85}s`} fill="freeze" />
          </path>
        ))}
        {paths.map((d, i) => {
          const m = /M\s*([\d.]+)[ ,]([\d.]+)/.exec(d);
          return m ? (
            <text key={`n${i}`} x={Number(m[1]) - 4} y={Number(m[2]) - 2} fontSize={6} fill="var(--accent)">
              {i + 1}
            </text>
          ) : null;
        })}
      </Frame>
      <button onClick={() => setRun((r) => r + 1)} className={`${smallBtn} mx-auto !flex`}>
        Xem lại
      </button>
    </div>
  );
}

function Drawing({ paths, guide, onFinish }: { paths: string[]; guide: boolean; onFinish?: () => void }) {
  const targets = useMemo(() => paths.map((d) => samplePath(d)), [paths]);
  const svgRef = useRef<SVGSVGElement>(null);
  const [current, setCurrent] = useState<Pt[] | null>(null);
  const [done, setDone] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [hint, setHint] = useState(false);

  const toPt = (e: React.PointerEvent): Pt => {
    const r = svgRef.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * BOX, ((e.clientY - r.top) / r.height) * BOX];
  };

  const finished = done >= paths.length;

  return (
    <div className="space-y-3">
      <Frame
        svgRef={svgRef}
        onPointerDown={(e) => {
          if (finished) return;
          (e.target as Element).setPointerCapture?.(e.pointerId);
          setCurrent([toPt(e)]);
          setMsg(null);
        }}
        onPointerMove={(e) => current && setCurrent([...current, toPt(e)])}
        onPointerUp={() => {
          if (!current) return;
          if (current.length > 1 || targets[done]) {
            const res = scoreStroke(current.length > 1 ? current : [current[0], current[0]], targets[done]);
            if (res.ok) {
              setDone((d) => d + 1);
              if (done + 1 >= paths.length) onFinish?.();
              setHint(false);
              setMsg(done + 1 >= paths.length ? null : `Nét ${done + 1} đúng`);
            } else {
              setMistakes((m) => m + 1);
              setMsg(`Nét ${done + 1}: ${res.reason}`);
            }
          }
          setCurrent(null);
        }}
      >
        {guide && paths.map((d, i) => <path key={`g${i}`} d={d} stroke="var(--line)" strokeWidth={3.5} {...strokeProps} />)}
        {hint && !finished && <path d={paths[done]} stroke="var(--accent)" strokeWidth={3.5} opacity={0.5} {...strokeProps} />}
        {paths.slice(0, done).map((d, i) => (
          <path key={`d${i}`} d={d} stroke={finished ? 'var(--good)' : 'var(--ink)'} strokeWidth={3.2} style={{ transition: 'stroke 300ms' }} {...strokeProps} />
        ))}
        {current && current.length > 1 && <polyline points={current.map((p) => p.join(',')).join(' ')} stroke="var(--accent)" strokeWidth={3.2} {...strokeProps} />}
      </Frame>
      <div className="flex items-center justify-between text-sm">
        <span className={msg?.includes(':') ? 'text-bad' : 'text-good'}>
          {finished ? `Xong! ${mistakes === 0 ? 'Không sai nét nào' : `Sai ${mistakes} lần`}` : msg ?? `Nét ${done + 1}/${paths.length}`}
        </span>
        <div className="flex gap-2">
          {!finished && (
            <button onClick={() => setHint(true)} className={smallBtn}>
              Gợi ý
            </button>
          )}
          <button
            onClick={() => {
              setDone(0);
              setMistakes(0);
              setMsg(null);
              setHint(false);
            }}
            className={smallBtn}
          >
            Viết lại
          </button>
        </div>
      </div>
    </div>
  );
}
