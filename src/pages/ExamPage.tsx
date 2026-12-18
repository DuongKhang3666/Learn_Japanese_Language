import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Card, primaryBtn, secondaryBtn } from '../components/ui';
import { LEVELS, loadLevel, loadReadings, type Level } from '../data/content';
import { db } from '../db';
import { generateExam, type Exam } from '../features/exam/generate';
import { addToReview } from '../features/review/srs';
import { speak } from '../lib/speech';

export default function ExamPage() {
  const { lv } = useParams();
  const level = (LEVELS.includes(lv as Level) ? lv : 'n5') as Level;
  const navigate = useNavigate();
  const [exam, setExam] = useState<Exam | null>(null);
  const [started, setStarted] = useState(false);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [left, setLeft] = useState(0);
  const [finished, setFinished] = useState(false);
  const startAt = useRef(0);

  useEffect(() => {
    void Promise.all([loadLevel(level), loadReadings()]).then(([d, r]) => setExam(generateExam(level, d, r)));
  }, [level]);

  const total = exam ? exam.sections.reduce((n, s) => n + s.minutes, 0) * 60 : 0;

  useEffect(() => {
    if (!started || finished) return;
    const t = setInterval(() => {
      const l = total - Math.floor((Date.now() - startAt.current) / 1000);
      setLeft(l);
      if (l <= 0) setFinished(true);
    }, 500);
    return () => clearInterval(t);
  }, [started, finished, total]);

  const q = exam?.questions[i];
  useEffect(() => {
    if (started && q?.audio) void speak(q.audio);
  }, [started, q]);

  const result = useMemo(() => {
    if (!exam || !finished) return null;
    return exam.sections.map((s, si) => {
      const list = exam.questions.map((x, n) => ({ x, n })).filter(({ x }) => x.section === si);
      return { name: s.name, total: list.length, correct: list.filter(({ x, n }) => answers[n] === x.answer).length };
    });
  }, [exam, finished, answers]);

  // Lưu kết quả một lần.
  const saved = useRef(false);
  useEffect(() => {
    if (!result || saved.current) return;
    saved.current = true;
    void db.exams.add({ level, at: Date.now(), durationSec: Math.round((Date.now() - startAt.current) / 1000), sections: result });
  }, [result, level]);

  if (!exam) return <p className="p-10 text-center text-muted">Đang soạn đề…</p>;

  if (!started)
    return (
      <div className="space-y-4 px-5 pt-8 pb-28">
        <h1 className="text-2xl font-bold">Thi thử {level.toUpperCase()}</h1>
        <Card className="space-y-2">
          {exam.sections.map((s, si) => (
            <div key={si} className="flex justify-between">
              <span>{s.name}</span>
              <span className="text-muted">
                {exam.questions.filter((x) => x.section === si).length} câu · {s.minutes} phút
              </span>
            </div>
          ))}
        </Card>
        <p className="text-sm text-muted">Đề được sinh ngẫu nhiên từ từ vựng, ngữ pháp, bài đọc trong app. Thời gian rút gọn theo tỉ lệ đề JLPT thật. Phần nghe cần bật âm thanh.</p>
        <button
          className={primaryBtn}
          onClick={() => {
            startAt.current = Date.now();
            setLeft(total);
            setStarted(true);
          }}
        >
          Bắt đầu
        </button>
        <button className={secondaryBtn} onClick={() => navigate(-1)}>
          Quay lại
        </button>
      </div>
    );

  if (finished && result) {
    const c = result.reduce((n, s) => n + s.correct, 0);
    const t = result.reduce((n, s) => n + s.total, 0);
    const wrong = exam.questions.map((x, n) => ({ x, n })).filter(({ x, n }) => answers[n] !== x.answer);
    return (
      <div className="space-y-4 px-5 pt-8 pb-28">
        <h1 className="text-2xl font-bold">Kết quả {level.toUpperCase()}</h1>
        <div className="text-center text-5xl font-bold text-accent">{t ? Math.round((c / t) * 100) : 0}%</div>
        <p className={`text-center font-semibold ${t && (c / t) * 100 >= 60 ? 'text-good' : 'text-accent'}`}>{t && (c / t) * 100 >= 60 ? 'Đạt (từ 60%)' : 'Chưa đạt (cần 60%)'}</p>
        <Card className="space-y-2">
          {result.map((s) => (
            <div key={s.name} className="flex justify-between">
              <span>{s.name}</span>
              <span className="font-semibold tabular-nums">
                {s.correct}/{s.total}
              </span>
            </div>
          ))}
        </Card>
        {wrong.length > 0 && (
          <>
            <button
              className={secondaryBtn}
              onClick={(e) => {
                const items = wrong.flatMap(({ x }) => (x.item ? [x.item] : []));
                void Promise.all(items.map((it) => addToReview(it))).then(() => ((e.target as HTMLButtonElement).textContent = `Đã thêm ${items.length} mục vào ôn tập`));
              }}
            >
              Thêm các câu sai vào ôn tập
            </button>
            <h2 className="font-semibold">Câu sai</h2>
            {wrong.map(({ x, n }) => (
              <Card key={n} className="space-y-1 text-sm">
                <div className="text-xs text-muted">{x.kind}</div>
                <div className={x.jp ? 'font-jp text-base' : ''}>{x.audio ?? x.prompt}</div>
                <div className="text-good">
                  Đáp án: <span className={x.optionsJp ? 'font-jp' : ''}>{x.options[x.answer]}</span>
                </div>
                {answers[n] !== undefined && <div className="text-accent">Bạn chọn: {x.options[answers[n]]}</div>}
                <div className="text-muted">{x.explain}</div>
              </Card>
            ))}
          </>
        )}
        <button className={primaryBtn} onClick={() => navigate('/practice')}>
          Xong
        </button>
      </div>
    );
  }

  const passage = q?.passageId ? exam.passages.find((p) => p.id === q.passageId) : null;
  const mm = Math.max(0, Math.floor(left / 60));
  const ss = Math.max(0, left % 60);
  return (
    <div className="flex min-h-dvh flex-col px-5 pt-4 pb-8">
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted">
          {exam.sections[q!.section].name} · {i + 1}/{exam.questions.length}
        </span>
        <span className={`font-semibold tabular-nums ${left < 60 ? 'text-accent' : ''}`}>
          ⏱ {mm}:{String(ss).padStart(2, '0')}
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
        <div className="h-full bg-accent" style={{ width: `${(i / exam.questions.length) * 100}%` }} />
      </div>
      {passage && (
        <Card className="font-jp mt-4 max-h-64 overflow-auto text-base leading-relaxed">
          <div className="mb-1 font-bold">{passage.title}</div>
          {passage.text}
        </Card>
      )}
      <div className="my-6 text-center">
        <p className="text-xs text-muted">{q!.kind}</p>
        {q!.audio ? (
          <button onClick={() => void speak(q!.audio!)} className="mx-auto mt-3 flex h-24 w-24 items-center justify-center rounded-full bg-accent-soft text-4xl" aria-label="Nghe lại">
            🔊
          </button>
        ) : null}
        <p className={`mt-3 ${q!.jp ? 'font-jp text-2xl' : 'text-lg font-medium'}`}>{q!.prompt}</p>
      </div>
      <div className="space-y-2">
        {q!.options.map((o, oi) => (
          <button
            key={oi}
            onClick={() => {
              const a = [...answers];
              a[i] = oi;
              setAnswers(a);
              if (i + 1 >= exam.questions.length) setFinished(true);
              else setI(i + 1);
            }}
            className={`block w-full rounded-2xl border-2 border-line bg-card px-4 py-3 text-left active:scale-[0.98] ${q!.optionsJp ? 'font-jp text-xl' : ''}`}
          >
            <span className="mr-2 text-muted">{oi + 1}.</span>
            {o}
          </button>
        ))}
      </div>
      <button onClick={() => confirm('Nộp bài ngay?') && setFinished(true)} className="mt-auto pt-6 text-sm text-muted underline">
        Nộp bài
      </button>
    </div>
  );
}
