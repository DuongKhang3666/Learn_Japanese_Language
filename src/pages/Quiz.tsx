import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { primaryBtn, secondaryBtn } from '../components/ui';
import { LEVELS } from '../data/content';
import type { StudyItem } from '../features/decks/decks';
import { loadEdits } from '../features/edits/edits';
import { kanaItems, SOURCE_LABEL, wordItems, type Source } from '../features/practice/pool';
import { makeGQ, type Edits, type GQ } from '../features/quiz/questions';
import { shuffle } from '../features/quiz/quiz';
import { speak } from '../lib/speech';
import { QuestionView, type Result } from './Study';

type QuizSource = Source | 'kana';
const N = 10;

/**
 * Trắc nghiệm nhanh: 10 câu nghĩa / cách đọc / nghe. Câu sai được hỏi lại một lần ở cuối.
 * Không ảnh hưởng lịch ôn tập.
 */
export default function Quiz() {
  const navigate = useNavigate();
  const [src, setSrc] = useState<QuizSource | null>(null);
  const [qs, setQsState] = useState<{ item: StudyItem; q: GQ }[]>([]);
  const ref = useRef<{ item: StudyItem; q: GQ }[]>([]);
  const setQs = (l: { item: StudyItem; q: GQ }[]) => {
    ref.current = l;
    setQsState(l);
  };
  const [pool, setPool] = useState<StudyItem[]>([]);
  const [i, setI] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [score, setScore] = useState({ first: 0, total: 0 });
  const [retried] = useState(() => new Set<string>());
  const [finished, setFinished] = useState(false);
  const [edits, setEdits] = useState<Edits>(new Map());
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => void loadEdits().then(setEdits), []);

  const start = async (s: QuizSource) => {
    setMsg(null);
    const all = s === 'kana' ? kanaItems() : await wordItems(s);
    if (all.length < 4) return setMsg('Cần học ít nhất 4 từ để làm trắc nghiệm từ đã học.');
    const pick = shuffle(all).slice(0, N);
    retried.clear();
    setPool(all);
    setQs(pick.map((item) => ({ item, q: makeGQ(item, all, 'choice', edits) })));
    setI(0);
    setResult(null);
    setScore({ first: 0, total: pick.length });
    setFinished(false);
    setSrc(s);
  };

  const onAnswer = (correct: boolean, picked: string) => {
    const cur = qs[i];
    setResult({ correct, picked });
    if (cur.q.speak) void speak(cur.q.speak);
    if (!retried.has(cur.item.cardId)) {
      if (correct) setScore((x) => ({ ...x, first: x.first + 1 }));
      else {
        retried.add(cur.item.cardId);
        setQs([...ref.current, { item: cur.item, q: makeGQ(cur.item, pool, 'choice', edits) }]);
      }
    }
    if (correct) setTimeout(next, 900);
  };
  const next = () => {
    setResult(null);
    if (i + 1 < ref.current.length) setI(i + 1);
    else setFinished(true);
  };

  if (!src)
    return (
      <div className="space-y-4 px-5 pt-4 pb-28">
        <Header title="Trắc nghiệm" onBack={() => navigate(-1)} />
        <p className="text-sm text-muted">10 câu nghĩa, cách đọc, nghe. Câu sai được hỏi lại ở cuối. Không tính vào lịch ôn.</p>
        <div className="grid grid-cols-2 gap-2">
          {(['kana', 'learned', ...LEVELS] as QuizSource[]).map((s) => (
            <button key={s} onClick={() => void start(s)} className="rounded-2xl border border-line bg-card py-4 font-semibold active:scale-95">
              {s === 'kana' ? 'Bảng chữ' : SOURCE_LABEL(s)}
            </button>
          ))}
        </div>
        {msg && <p className="text-sm text-accent">{msg}</p>}
      </div>
    );

  if (finished)
    return (
      <div className="space-y-4 px-5 pt-10 pb-28 text-center">
        <div className="text-5xl font-bold tabular-nums text-accent">
          {score.first}/{score.total}
        </div>
        <p className="text-muted">Đúng ngay lần đầu</p>
        <button className={primaryBtn} onClick={() => void start(src)}>
          Làm lại
        </button>
        <button className={secondaryBtn} onClick={() => setSrc(null)}>
          Chọn nguồn khác
        </button>
      </div>
    );

  return (
    <div className="flex min-h-dvh flex-col px-5 pt-4 pb-6">
      <Header title={`Trắc nghiệm · ${src === 'kana' ? 'Bảng chữ' : SOURCE_LABEL(src)}`} onBack={() => setSrc(null)} right={`${i + 1}/${qs.length}`} />
      <QuestionView key={i} q={qs[i].q} result={result} onAnswer={onAnswer} onNext={next} />
    </div>
  );
}

export function Header({ title, onBack, right }: { title: string; onBack: () => void; right?: string }) {
  return (
    <div className="flex items-center gap-2">
      <button onClick={onBack} className="flex h-10 w-10 items-center justify-center rounded-full text-2xl text-muted" aria-label="Quay lại">
        ‹
      </button>
      <h1 className="min-w-0 flex-1 truncate text-xl font-bold">{title}</h1>
      {right && <span className="text-sm text-muted tabular-nums">{right}</span>}
    </div>
  );
}

