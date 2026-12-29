import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Drill, type DrillView } from '../components/Drill';
import { Furigana } from '../components/Furigana';
import { Icon } from '../components/Icon';
import { RecDot, useRecorder } from '../components/practice/Speak';
import { Card, CheckDot, Header, LevelTabs, Loading, SpeakButton, primaryBtn, secondaryBtn } from '../components/ui';
import { LEVELS, loadSpeakTests, type Level, type Line, type SpeakTest } from '../data/content';
import { PASS, saveScore } from '../features/sets/sets';
import { useLevel, useScores } from '../features/sets/useScores';
import { speak, stopSpeaking } from '../lib/speech';

function useTests() {
  const [list, setList] = useState<SpeakTest[] | null>(null);
  useEffect(() => void loadSpeakTests().then(setList), []);
  return list;
}

export function SpeakTestList() {
  const navigate = useNavigate();
  const [level, setLevel] = useLevel();
  const tests = useTests();
  const scores = useScores('noi:');
  return (
    <div className="space-y-4 px-5 pt-3 pb-28">
      <Header title="Thi nói" onBack={() => navigate(-1)} />
      <p className="text-sm text-muted">Mỗi đề có bốn phần: nhắc lại câu, tả tranh, trả lời câu hỏi và kể lại. App tính giờ, ghi âm, rồi bạn nghe lại và tự chấm theo câu mẫu.</p>
      <LevelTabs<Level> value={level} options={LEVELS.map((lv) => ({ value: lv, label: lv.toUpperCase() }))} onChange={setLevel} />
      {!tests && <Loading rows={2} />}
      {tests && (
        <Card key={level} className="page-in divide-y divide-line overflow-hidden !p-0">
          {tests
            .filter((t) => t.level === level)
            .map((t, i) => {
              const best = scores?.get(`noi:${t.id}`) ?? -1;
              return (
                <Link key={t.id} to={`/speak-test/${t.id}`} className="row-tap flex items-center gap-3 px-4 py-3.5">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">
                      Đề {i + 1}: {t.title}
                    </span>
                    <span className="block text-sm text-muted">{best < 0 ? 'Khoảng 10 phút' : `Cao nhất ${best}%`}</span>
                  </span>
                  <CheckDot done={best >= PASS} />
                </Link>
              );
            })}
        </Card>
      )}
      <p className="text-sm text-muted">Kỳ thi JLPT không có phần nói. Phần này để bạn tập nói thành câu dài và quen với việc bị tính giờ.</p>
    </div>
  );
}

type Item = { model: Line; seconds: number; part: string; guide: string } & ({ kind: 'repeat' | 'retell' } | { kind: 'picture'; pic: string; ask: string } | { kind: 'answer'; q: Line });

const itemsOf = (t: SpeakTest): Item[] => [
  ...t.repeat.map((model): Item => ({ kind: 'repeat', model, seconds: 12, part: 'Phần 1: Nhắc lại', guide: 'Nghe câu rồi nhắc lại y nguyên.' })),
  ...t.pictures.map((p): Item => ({ kind: 'picture', model: p, pic: p.pic, ask: p.ask, seconds: 25, part: 'Phần 2: Tả tranh', guide: 'Nhìn tranh, nói một hai câu tiếng Nhật.' })),
  ...t.answers.map((x): Item => ({ kind: 'answer', model: x.a, q: x.q, seconds: 45, part: 'Phần 3: Trả lời', guide: 'Nghe câu hỏi rồi trả lời ít nhất hai câu.' })),
  { kind: 'retell', model: t.retell, seconds: 90, part: 'Phần 4: Kể lại', guide: 'Nghe đoạn này một hai lần, rồi kể lại bằng lời của bạn.' },
];

export function SpeakTestPage() {
  const { id } = useParams();
  const tests = useTests();
  const t = tests?.find((x) => x.id === id);
  if (!tests)
    return (
      <div className="px-5 pt-16">
        <Loading rows={3} />
      </div>
    );
  if (!t) return <p className="p-10 text-center text-muted">Không có đề này.</p>;
  return (
    <Drill<Item>
      title={`Thi nói ${t.level.toUpperCase()}: ${t.title}`}
      make={() => itemsOf(t)}
      view={(q, v) => <Turn q={q} v={v} />}
      review={(q) => <Model line={q.model} />}
      onDone={(p) => void saveScore(`noi:${t.id}`, p)}
      passNote="Đạt đề này theo điểm bạn tự chấm"
    />
  );
}

const Model = ({ line }: { line: Line }) => (
  <div className="flex items-start gap-3 text-left">
    <div className="min-w-0 flex-1">
      <Furigana f={line.f} className="text-lg leading-relaxed" />
      <p className="mt-1 text-sm text-muted">{line.vi}</p>
    </div>
    <SpeakButton text={line.ja} />
  </div>
);

const GRADES: [label: string, score: number, cls: string][] = [
  ['Chưa nói được', 0.2, 'bg-bad-soft text-bad'],
  ['Còn vấp', 0.6, 'bg-warn-soft text-warn'],
  ['Trôi chảy', 1, 'bg-good-soft text-good'],
];

function Turn({ q, v }: { q: Item; v: DrillView }) {
  const rec = useRecorder();
  const [left, setLeft] = useState<number | null>(null); // giây còn lại khi đang nói
  const [spoken, setSpoken] = useState(false);
  const stopRef = useRef(rec.stop);
  stopRef.current = rec.stop;
  const listen = q.kind === 'answer' ? q.q.ja : q.kind === 'picture' ? null : q.model.ja;
  useEffect(() => {
    if (listen) void speak(listen);
  }, [listen]);

  const finish = () => {
    setLeft(null);
    setSpoken(true);
    void stopRef.current();
  };
  useEffect(() => {
    if (left === null) return;
    if (left <= 0) return finish();
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = async () => {
    stopSpeaking();
    setSpoken(false);
    await rec.start(); // không mở được micro thì vẫn tính giờ để tự nói
    setLeft(q.seconds);
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="font-semibold">{q.part}</p>
        <p className="text-sm text-muted">{q.guide}</p>
      </div>
      {q.kind === 'picture' && (
        <Card className="space-y-2 text-center">
          <div className="text-6xl leading-tight" aria-hidden>{q.pic}</div>
          <p className="text-muted">{q.ask}</p>
        </Card>
      )}
      {q.kind === 'answer' && (
        <Card>
          <Model line={q.q} />
        </Card>
      )}
      {(q.kind === 'repeat' || q.kind === 'retell') && left === null && (
        <button onClick={() => void speak(q.model.ja)} className={`${secondaryBtn} flex items-center justify-center gap-2`}>
          <Icon name="sound" /> {q.kind === 'repeat' ? 'Nghe lại câu' : 'Nghe lại đoạn'}
        </button>
      )}

      {left !== null ? (
        <div className="space-y-4 text-center">
          <p className="text-5xl font-bold tabular-nums" role="timer" aria-label={`Còn ${left} giây`}>
            {left}
          </p>
          <button onClick={finish} className={`${primaryBtn} flex items-center justify-center gap-2.5`}>
            <RecDot /> Nói xong
          </button>
        </div>
      ) : (
        <button onClick={() => void start()} className={`${spoken ? secondaryBtn : primaryBtn} flex items-center justify-center gap-2.5`}>
          <Icon name="mic" /> {spoken ? 'Nói lại' : `Bắt đầu nói (${q.seconds} giây)`}
        </button>
      )}
      {rec.error && <p className="text-center text-sm text-muted">{rec.error} Bạn vẫn nói và tự chấm được.</p>}

      {spoken && left === null && (
        <div className="page-in space-y-4">
          {rec.url && (
            <button onClick={() => void new Audio(rec.url!).play().catch(() => {})} className={`${secondaryBtn} flex items-center justify-center gap-2`}>
              <Icon name="sound" /> Nghe giọng mình
            </button>
          )}
          <Card className="space-y-2">
            <h2 className="text-sm font-semibold text-muted">{q.kind === 'repeat' ? 'Câu gốc' : 'Câu trả lời mẫu'}</h2>
            <Model line={q.model} />
          </Card>
          {v.score === null && (
            <div>
              <p className="mb-2 text-center text-sm text-muted">Bạn nói thế nào?</p>
              <div className="grid grid-cols-3 gap-2">
                {GRADES.map(([label, score, cls]) => (
                  <button key={label} onClick={() => v.onScore(score)} className={`tap min-h-12 rounded-2xl px-1 text-sm font-semibold ${cls}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {!spoken && left === null && (
        <button onClick={() => (v.onScore(0), setSpoken(true))} className="tap min-h-11 w-full text-sm text-muted">
          Bỏ qua câu này
        </button>
      )}
    </div>
  );
}
