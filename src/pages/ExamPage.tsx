import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Card, CloseButton, CountUp, Header, Loading, Progress, Segmented, SpeakButton, primaryBtn, secondaryBtn } from '../components/ui';
import { Hanamaru } from '../components/Hanamaru';
import { Step } from '../components/Step';
import { askConfirm, toast } from '../components/overlay';
import { Marked } from '../components/Marked';
import { LEVELS, loadDialogues, loadExamBank, loadLevel, loadReadings, type Level } from '../data/content';
import { db } from '../db';
import { generateExam, type Exam, type ExamSize } from '../features/exam/generate';
import { addToReview } from '../features/review/srs';
import { speak, speakParts, stopSpeaking } from '../lib/speech';

/** Mỗi cấp một lượt thi riêng: đổi cấp thì bắt đầu lại từ màn hình chọn đề. */
export default function ExamPage() {
  const { lv } = useParams();
  return <ExamRun key={lv} />;
}

function ExamRun() {
  const { lv } = useParams();
  const level = (LEVELS.includes(lv as Level) ? lv : 'n5') as Level;
  const navigate = useNavigate();
  const [exam, setExam] = useState<Exam | null>(null);
  const [size, setSize] = useState<ExamSize>('short');
  const [started, setStarted] = useState(false);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [left, setLeft] = useState(0);
  const [finished, setFinished] = useState(false);
  const startAt = useRef(0);

  useEffect(() => {
    void Promise.all([loadLevel(level), loadReadings(level), loadDialogues(), loadExamBank()]).then(([d, r, t, b]) => setExam(generateExam(level, d, r, t, b[level], size)));
  }, [level, size]);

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
  const talk = q?.dialogueId ? exam?.dialogues.find((d) => d.id === q.dialogueId) : undefined;
  const playTalk = () => {
    if (!talk) return;
    const names = [...new Set(talk.lines.map((l) => l.s))];
    void speakParts(talk.lines.map((l) => ({ text: l.ja, speaker: Math.min(1, names.indexOf(l.s)) })));
  };
  // Hội thoại chỉ tự phát ở câu hỏi đầu tiên của nó.
  useEffect(() => {
    if (!started || finished) return stopSpeaking();
    if (q?.audio) void speak(q.audio);
    else if (talk && exam?.questions[i - 1]?.dialogueId !== talk.id) playTalk();
    else if (!talk) stopSpeaking();
  }, [started, finished, q]); // eslint-disable-line react-hooks/exhaustive-deps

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

  if (!exam)
    return (
      <div className="px-5 pt-16">
        <Loading rows={3} />
      </div>
    );

  if (!started)
    return (
      <div className="space-y-4 px-5 pt-3 pb-10">
        <Header title={`Thi thử ${level.toUpperCase()}`} onBack={() => navigate(-1)} />
        <Segmented<ExamSize>
          label="Độ dài đề"
          value={size}
          onChange={setSize}
          options={[
            { value: 'short', label: 'Rút gọn' },
            { value: 'full', label: 'Đầy đủ' },
          ]}
        />
        <Card className="space-y-2">
          {exam.sections.map((s, si) => (
            <div key={si} className="flex justify-between gap-3">
              <span>{s.name}</span>
              <span className="shrink-0 text-muted">
                {exam.questions.filter((x) => x.section === si).length} câu · {s.minutes} phút
              </span>
            </div>
          ))}
        </Card>
        <p className="text-sm text-muted">Đề do app tự soạn, mỗi lần một khác. {size === 'full' ? 'Thời gian bằng đề JLPT thật.' : 'Thời gian rút gọn theo tỉ lệ đề JLPT thật.'} Phần nghe cần bật âm thanh.</p>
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
      </div>
    );

  if (finished && result) {
    const c = result.reduce((n, s) => n + s.correct, 0);
    const t = result.reduce((n, s) => n + s.total, 0);
    const wrong = exam.questions.map((x, n) => ({ x, n })).filter(({ x, n }) => answers[n] !== x.answer);
    return (
      <div className="page-in space-y-4 px-5 pt-8 pb-10">
        <h1 className="text-2xl font-bold">Kết quả {level.toUpperCase()}</h1>
        {t > 0 && c / t >= 0.6 && <Hanamaru />}
        <div className="text-center text-5xl font-bold">
          <CountUp value={t ? Math.round((c / t) * 100) : 0} />%
        </div>
        <p className={`text-center font-semibold ${t && (c / t) * 100 >= 60 ? 'text-good' : 'text-bad'}`}>{t && (c / t) * 100 >= 60 ? 'Đạt (từ 60%)' : 'Chưa đạt (cần 60%)'}</p>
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
              onClick={() => {
                const items = wrong.flatMap(({ x }) => (x.item ? [x.item] : []));
                void Promise.all(items.map((it) => addToReview(it))).then(() => toast(`Đã thêm ${items.length} mục vào ôn tập`));
              }}
            >
              Thêm các câu sai vào ôn tập
            </button>
            <h2 className="font-semibold">Câu sai</h2>
            {wrong.map(({ x, n }) => (
              <Card key={n} className="space-y-1 text-sm">
                <div className="text-xs text-muted">{x.kind}</div>
                <div className={x.jp || x.audio ? 'font-jp text-base' : ''}>{x.audio ?? <Marked text={x.prompt} />}</div>
                <div className="text-good">
                  Đáp án: <span className={x.optionsJp ? 'font-jp' : ''}>{x.options[x.answer]}</span>
                </div>
                {answers[n] !== undefined && <div className="text-bad">Bạn chọn: {x.options[answers[n]]}</div>}
                <div className="whitespace-pre-line text-muted">{x.explain}</div>
              </Card>
            ))}
          </>
        )}
        <button className={primaryBtn} onClick={() => navigate(-1)}>
          Xong
        </button>
      </div>
    );
  }

  const passage = q?.passageId ? exam.passages.find((p) => p.id === q.passageId) : null;
  const mm = Math.max(0, Math.floor(left / 60));
  const ss = Math.max(0, left % 60);
  return (
    <div className="flex min-h-dvh flex-col px-5 pt-3 pb-8">
      <div className="flex items-center gap-2">
        <CloseButton
          label="Bỏ dở bài thi"
          onClick={() => void askConfirm({ title: 'Bỏ dở bài thi?', text: 'Các câu đã làm sẽ không được lưu.', ok: 'Bỏ dở', danger: true }).then((ok) => ok && navigate(-1))}
        />
        <Progress value={i / exam.questions.length} className="h-3" />
      </div>
      <div className="mt-1 flex items-center justify-between text-sm">
        <span className="shrink-0 text-muted">
          {exam.sections[q!.section].name} · {i + 1}/{exam.questions.length}
        </span>
        <span className={`font-semibold tabular-nums ${left < 60 ? 'text-bad' : ''}`}>
          {mm}:{String(ss).padStart(2, '0')}
        </span>
      </div>
      {passage && (
        <Card className="mt-4 max-h-64 overflow-auto font-jp !text-lg leading-loose !font-normal">
          {passage.title && <div className="mb-1 !font-semibold">{passage.title}</div>}
          <div className="whitespace-pre-line">{passage.text}</div>
        </Card>
      )}
      <Step order={i}>
      <div className="my-6 text-center">
        <p className="text-xs text-muted">{q!.kind}</p>
        {q!.audio || talk ? (
          <SpeakButton big text={q!.audio ?? ''} className="mt-3" play={async () => (talk ? playTalk() : speak(q!.audio!))} />
        ) : null}
        <p className={`mt-3 ${q!.jp ? 'font-jp text-2xl leading-relaxed' : 'text-lg font-medium'}`}>
          <Marked text={q!.prompt} />
        </p>
      </div>
      <div className="space-y-2.5">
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
            className={`option block w-full px-4 py-3 text-left ${q!.optionsJp ? 'font-jp text-xl' : ''}`}
          >
            <span className="mr-2 text-muted">{oi + 1}.</span>
            {o}
          </button>
        ))}
      </div>
      </Step>
      <button onClick={() => void askConfirm({ title: 'Nộp bài ngay?', text: `Còn ${exam.questions.length - i} câu chưa làm sẽ tính là sai.`, ok: 'Nộp bài' }).then((ok) => ok && setFinished(true))} className="mx-auto mt-auto min-h-11 px-4 pt-6 text-sm font-medium text-muted">
        Nộp bài
      </button>
    </div>
  );
}
