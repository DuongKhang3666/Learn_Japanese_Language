import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { PASS } from '../features/sets/sets';
import { stopSpeaking } from '../lib/speech';
import { Hanamaru } from './Hanamaru';
import { Dock } from './overlay';
import { Step } from './Step';
import { Card, CloseButton, CountUp, Progress, SectionTitle, primaryBtn, secondaryBtn } from './ui';

export interface DrillView {
  /** Điểm của câu này, 0 đến 1; null khi chưa trả lời. */
  score: number | null;
  /** Chấm câu. Chỉ lần gọi đầu có tác dụng. */
  onScore: (score: number) => void;
  next: () => void;
}

/**
 * Khung làm một bài: thanh tiến độ, từng câu, rồi trang kết quả kèm danh sách câu sai.
 * Sau khi chấm, nút sang câu nằm ở đáy màn hình; đặt selfNext nếu phần câu hỏi tự có nút.
 */
export function Drill<Q>({
  title,
  make,
  view,
  review,
  again,
  selfNext = false,
  onDone,
  next,
  empty = 'Chưa có câu nào ở phần này.',
  passNote,
  footer,
}: {
  title: string;
  make: () => Q[];
  view: (q: Q, v: DrillView) => ReactNode;
  review?: (q: Q) => ReactNode;
  /** Câu sai được hỏi lại một lần ở cuối, không tính điểm lần hai. */
  again?: (q: Q) => Q;
  selfNext?: boolean;
  onDone?: (percent: number) => void;
  /** Bài kế tiếp trong nhóm. */
  next?: { label: string; go: () => void };
  empty?: string;
  passNote?: string;
  /** Nút thêm ở trang kết quả. */
  footer?: ReactNode;
}) {
  const navigate = useNavigate();
  const [round, setRound] = useState(0);
  const [qs, setQs] = useState<Q[]>(make);
  const base = useRef(qs.length);
  const [i, setI] = useState(0);
  const [scores, setScores] = useState<(number | null)[]>([]);
  const [finished, setFinished] = useState(false);
  useEffect(() => stopSpeaking, []);

  const n = base.current;
  const first = Array.from({ length: n }, (_, k) => scores[k] ?? 0);
  const percent = n ? Math.round((first.reduce((a, b) => a + b, 0) / n) * 100) : 0;
  const score = scores[i] ?? null;

  const onScore = (v: number) => {
    if (score !== null) return;
    const s = [...scores];
    s[i] = v;
    setScores(s);
    if (again && v < 1 && i < n) setQs((l) => [...l, again(qs[i])]);
  };
  const go = () => {
    stopSpeaking();
    if (i + 1 < qs.length) {
      setI(i + 1);
      window.scrollTo(0, 0);
    } else {
      setFinished(true);
      onDone?.(percent);
    }
  };
  const restart = () => {
    const l = make();
    base.current = l.length;
    setQs(l);
    setI(0);
    setScores([]);
    setFinished(false);
    setRound(round + 1);
  };

  if (!n)
    return (
      <div className="space-y-4 px-5 pt-16 text-center">
        <p className="text-muted">{empty}</p>
        <button className={secondaryBtn} onClick={() => navigate(-1)}>
          Quay lại
        </button>
      </div>
    );

  if (finished) {
    const wrong = qs.slice(0, n).filter((_, k) => first[k] < 0.75);
    const ok = percent >= PASS;
    return (
      <div className="page-in space-y-4 px-5 pt-8 pb-12">
        <h1 className="text-center text-lg font-semibold text-muted">{title}</h1>
        {percent >= 50 && <Hanamaru kind={percent >= 80 ? 'flower' : 'circle'} />}
        <div className="text-center text-5xl font-bold">
          <CountUp value={percent} />%
        </div>
        <p className={`text-center font-medium ${ok ? 'text-good' : 'text-muted'}`}>{ok ? (passNote ?? 'Đạt bài này') : `Cần ${PASS}% để đạt`}</p>
        <div className="space-y-3">
          {next && ok && (
            <button className={primaryBtn} onClick={next.go}>
              {next.label}
            </button>
          )}
          <button className={next && ok ? secondaryBtn : primaryBtn} onClick={restart}>
            Làm lại
          </button>
          {next && !ok && (
            <button className={secondaryBtn} onClick={next.go}>
              {next.label}
            </button>
          )}
          {footer}
          <button className={secondaryBtn} onClick={() => navigate(-1)}>
            Xong
          </button>
        </div>
        {review && wrong.length > 0 && (
          <>
            <SectionTitle right={<span className="text-sm text-muted">{wrong.length} câu</span>}>Xem lại câu sai</SectionTitle>
            {wrong.map((q, k) => (
              <Card key={k}>{review(q)}</Card>
            ))}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col px-5 pt-3 pb-32">
      <div className="mb-3 flex items-center gap-2">
        <CloseButton onClick={() => navigate(-1)} label="Dừng bài" />
        <Progress value={(i + (score !== null ? 1 : 0)) / qs.length} className="h-3" />
        <span className="w-12 shrink-0 text-right text-sm text-muted tabular-nums">
          {i + 1}/{qs.length}
        </span>
      </div>
      <Step order={i} id={`${round}-${i}`} className="flex-1">
        {view(qs[i], { score, onScore, next: go })}
      </Step>
      {score !== null && !selfNext && (
        <Dock>
          <button className={primaryBtn} onClick={go} autoFocus>
            {i + 1 < qs.length ? 'Câu tiếp' : 'Xem kết quả'}
          </button>
        </Dock>
      )}
    </div>
  );
}
