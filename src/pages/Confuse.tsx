import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Drill, type DrillView } from '../components/Drill';
import { Fold, Folds } from '../components/Folds';
import { Furigana } from '../components/Furigana';
import { Icon } from '../components/Icon';
import { Dock } from '../components/overlay';
import { Options } from '../components/practice/Sentence';
import { Card, CheckDot, DrawnIcon, Header, LevelTabs, Loading, Progress, SectionTitle, SpeakButton, primaryBtn } from '../components/ui';
import { LEVELS, loadConfuse, loadLevel, loadMistakes, stripFurigana, type Confuse, type GrammarPoint, type Level, type Mistake } from '../data/content';
import { grammarMeaning } from '../features/quiz/questions';
import { shuffle } from '../features/quiz/quiz';
import { PASS, saveScore, splitSets } from '../features/sets/sets';
import { useJustDone, useLevel, useScores } from '../features/sets/useScores';
import { Tile } from './Sets';

type Q = Confuse['qs'][number] & { options: string[]; answer: number; tip: string };
const makeQ = (g: Confuse, q: Confuse['qs'][number]): Q => {
  const options = shuffle([q.a, ...q.no]);
  return { ...q, options, answer: options.indexOf(q.a), tip: g.tip };
};

function useConfuse() {
  const [list, setList] = useState<Confuse[] | null>(null);
  useEffect(() => void loadConfuse().then(setList), []);
  return list;
}
const Wait = () => (
  <div className="px-5 pt-16">
    <Loading rows={4} />
  </div>
);

export function ConfuseList() {
  const navigate = useNavigate();
  const [level, setLevel] = useLevel();
  const all = useConfuse();
  const scores = useScores('nham:');
  const list = all?.filter((g) => g.level === level) ?? [];
  const ok = (id: string) => (scores?.get(`nham:${id}`) ?? -1) >= PASS;
  const n = list.filter((g) => ok(g.id)).length;
  const firstTodo = list.find((g) => !ok(g.id));
  return (
    <div className="space-y-4 px-5 pt-3 pb-32">
      <Header title="Từ dễ nhầm" onBack={() => navigate(-1)} right={all ? `${n}/${list.length}` : undefined} />
      <p className="text-sm text-muted">Mỗi nhóm có mẹo phân biệt, câu ví dụ và vài câu luyện.</p>
      <LevelTabs<Level> value={level} options={LEVELS.map((lv) => ({ value: lv, label: lv.toUpperCase() }))} onChange={setLevel} />
      {list.length > 0 && <Progress value={n / list.length} tone="good" className="h-2" label="Số nhóm đã đạt" />}
      {!all && <Loading rows={6} />}
      {all && (
        <Folds key={level} id={`confuse.${level}`} first={scores && (firstTodo?.g ? 'gram' : 'word')}>
          {([['gram', 'Ngữ pháp, trợ từ', list.filter((g) => g.g)], ['word', 'Từ vựng', list.filter((g) => !g.g)]] as const)
            .filter(([, , l]) => l.length)
            .map(([id, name, l]) => (
              <Fold key={id} id={id} title={name} right={`${l.filter((g) => ok(g.id)).length}/${l.length}`} flush>
                {l.map((g) => (
                  <Row key={g.id} g={g} done={ok(g.id)} />
                ))}
              </Fold>
            ))}
        </Folds>
      )}
      <Dock>
        <Link to={`/confuse/${level}/mix`} className={primaryBtn}>
          Luyện 10 câu {level.toUpperCase()}
        </Link>
      </Dock>
    </div>
  );
}

function Row({ g, done }: { g: Confuse; done: boolean }) {
  const just = useJustDone(`nham:${g.id}`, done);
  return (
    <Link to={`/confuse/${g.id}`} className="row-tap flex items-center gap-3 px-4 py-3">
      <span className="min-w-0 flex-1">
        <span lang="ja" className="block font-jp text-lg leading-snug">{g.words.join('　')}</span>
        <span className="block text-sm text-muted">{g.tip}</span>
      </span>
      <span className={just ? 'bump' : ''}>
        <CheckDot done={done} />
      </span>
    </Link>
  );
}

export function ConfusePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const all = useConfuse();
  const [drill, setDrill] = useState(false);
  const [grammar, setGrammar] = useState<{ level: Level; g: GrammarPoint }[]>([]);
  const g = all?.find((x) => x.id === id);
  useEffect(() => {
    void Promise.all(
      (g?.g ?? []).map(async (x) => {
        const [level, gid] = x.split('/') as [Level, string];
        const point = (await loadLevel(level)).grammar.find((y) => y.id === gid);
        return point ? [{ level, g: point }] : [];
      }),
    ).then((l) => setGrammar(l.flat()));
  }, [g]);
  if (!all) return <Wait />;
  if (!g) return <p className="p-10 text-center text-muted">Không có nhóm này.</p>;
  if (drill) return <ConfuseDrill title={g.words.join('、')} make={() => shuffle(g.qs).map((q) => makeQ(g, q))} onDone={(p) => void saveScore(`nham:${g.id}`, p)} />;
  return (
    <div className="space-y-4 px-5 pt-3 pb-32">
      <Header title={`Từ dễ nhầm ${g.level.toUpperCase()}`} onBack={() => navigate(-1)} />
      <h2 lang="ja" className="font-jp text-3xl leading-snug">{g.words.join('　')}</h2>
      <p className="rounded-2xl bg-warn-soft px-4 py-3 font-medium text-warn">{g.tip}</p>
      <Card className="divide-y divide-line !py-1">
        {g.items.map((it) => (
          <div key={it.w} className="py-3">
            <p lang="ja" className="font-jp text-xl text-accent">{it.w}</p>
            <p className="mt-0.5 text-sm">{it.note}</p>
          </div>
        ))}
      </Card>
      <SectionTitle>Ví dụ</SectionTitle>
      <Card className="space-y-3">
        {g.ex.map((e) => (
          <div key={e.ja} className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <Furigana f={e.f} className="text-lg" />
              <p className="text-sm text-muted">{e.vi}</p>
            </div>
            <SpeakButton text={e.ja} />
          </div>
        ))}
      </Card>
      {grammar.length > 0 && (
        <>
          <SectionTitle>Ngữ pháp liên quan</SectionTitle>
          <Card className="divide-y divide-line overflow-hidden !p-0">
            {grammar.map((x) => (
              <Link key={x.level + x.g.id} to={`/grammar/${x.level}/${x.g.id}`} className="row-tap flex min-h-12 items-center gap-3 px-4 py-2.5">
                <span lang="ja" className="shrink-0 font-jp">{x.g.p}</span>
                <span className="ml-auto truncate text-sm text-muted">{grammarMeaning(x.g)}</span>
              </Link>
            ))}
          </Card>
        </>
      )}
      <Dock>
        <button className={primaryBtn} onClick={() => setDrill(true)}>
          Luyện {g.qs.length} câu
        </button>
      </Dock>
    </div>
  );
}

export function ConfuseMix() {
  const { lv } = useParams();
  const all = useConfuse();
  if (!all) return <Wait />;
  const list = all.filter((g) => g.level === lv);
  return (
    <ConfuseDrill
      title={`Từ dễ nhầm ${lv!.toUpperCase()}`}
      make={() =>
        shuffle(list.flatMap((g) => g.qs.map((q) => makeQ(g, q))))
          .slice(0, 10)
      }
    />
  );
}

function ConfuseDrill({ title, make, onDone }: { title: string; make: () => Q[]; onDone?: (p: number) => void }) {
  return (
    <Drill<Q>
      title={title}
      make={make}
      onDone={onDone}
      review={(q) => <Answer q={q} />}
      view={(q, v) => (
        <div className="space-y-5">
          <p className="text-sm font-medium text-muted">Chọn từ đúng cho chỗ trống</p>
          <p lang="ja" className="font-jp text-2xl leading-relaxed">
            {q.q.split('___')[0]}
            <span className={`mx-1 inline-block min-w-14 border-b-2 text-center ${v.score !== null ? 'border-good text-good' : 'border-accent'}`}>{v.score !== null ? q.a : '\u3000'}</span>
            {q.q.split('___')[1]}
          </p>
          <p className="text-sm text-muted">{q.vi}</p>
          <Options q={q} v={v} jp />
          {v.score !== null && (
            <div className={`pop-in space-y-2 rounded-2xl p-4 ${v.score ? 'bg-good-soft' : 'bg-bad-soft'}`} role="status">
              <Answer q={q} />
            </div>
          )}
        </div>
      )}
    />
  );
}
const Answer = ({ q }: { q: Q }) => (
  <div className="flex items-start gap-3">
    <div className="min-w-0 flex-1">
      <Furigana f={q.f} className="text-lg" />
      <p className="text-sm text-muted">{q.vi}</p>
      <p className="mt-1 text-sm">{q.tip}</p>
    </div>
    <SpeakButton text={stripFurigana(q.f)} className="!bg-card" />
  </div>
);

/** Dẫn từ trang từ vựng hoặc ngữ pháp tới nhóm dễ nhầm có chứa nó. */
export function ConfuseLinks({ word, grammar }: { word?: string; grammar?: string }) {
  const all = useConfuse();
  const list = all?.filter((g) => (word ? g.words.includes(word) : g.g?.includes(grammar!))) ?? [];
  if (!list.length) return null;
  return (
    <Card className="divide-y divide-line overflow-hidden !p-0">
      {list.map((g) => (
        <Link key={g.id} to={`/confuse/${g.id}`} className="row-tap flex items-center gap-3 px-4 py-3">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-warn">Dễ nhầm</span>
            <span lang="ja" className="block font-jp text-lg leading-snug">{g.words.join('　')}</span>
            <span className="block text-sm text-muted">{g.tip}</span>
          </span>
          <Icon name="next" className="h-4 w-4 text-muted" />
        </Link>
      ))}
    </Card>
  );
}

// ---------- Tìm chỗ sai ----------

function useMistakes() {
  const [list, setList] = useState<{ id: string; title: string; items: Mistake[] }[] | null>(null);
  useEffect(() => void loadMistakes().then(setList), []);
  return list;
}

export function MistakeList() {
  const navigate = useNavigate();
  const topics = useMistakes();
  const scores = useScores('sai:');
  const at = (id: string) => scores?.get(id) ?? -1;
  const first = topics?.flatMap((t) => splitSets(t.items).map((_, i) => `sai:${t.id}-${i + 1}`)).find((id) => at(id) < PASS);
  return (
    <div className="space-y-4 px-5 pt-3 pb-28">
      <Header title="Tìm chỗ sai" onBack={() => navigate(-1)} />
      <p className="text-sm text-muted">Mỗi câu có một lỗi người Việt hay mắc. Chạm vào phần sai để xem cách sửa và lý do.</p>
      {!topics && <Loading rows={5} />}
      {topics?.map((t) => (
        <section key={t.id} className="space-y-2">
          <SectionTitle right={<span className="text-sm text-muted">{t.items.length} câu</span>}>{t.title}</SectionTitle>
          <div className="grid grid-cols-4 gap-2.5">
            {splitSets(t.items).map((s, i) => {
              const id = `sai:${t.id}-${i + 1}`;
              return <Tile key={id} id={id} no={i + 1} score={at(id)} next={id === first} count={`${s.length} câu`} to={`/mistakes/${t.id}/${i + 1}`} />;
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

export function MistakeRunner() {
  const { topic, no } = useParams();
  const navigate = useNavigate();
  const topics = useMistakes();
  if (!topics) return <Wait />;
  const sets = splitSets(topics.find((t) => t.id === topic)?.items ?? []);
  const n = Number(no);
  return (
    <Drill<Mistake>
      key={`${topic}${no}`}
      title={`Tìm chỗ sai, bài ${n}`}
      make={() => shuffle(sets[n - 1] ?? [])}
      onDone={(p) => void saveScore(`sai:${topic}-${n}`, p)}
      next={n < sets.length ? { label: `Bài ${n + 1}`, go: () => navigate(`/mistakes/${topic}/${n + 1}`, { replace: true }) } : undefined}
      view={(q, v) => <FindMistake q={q} v={v} />}
      review={(q) => <Fixed q={q} />}
    />
  );
}

function FindMistake({ q, v }: { q: Mistake; v: DrillView }) {
  const [picked, setPicked] = useState<number | null>(null);
  const done = v.score !== null;
  return (
    <div className="space-y-5">
      <p className="text-sm font-medium text-muted">Chạm vào phần sai trong câu</p>
      <p className="text-lg font-semibold">{q.vi}</p>
      <div className="flex flex-wrap items-center gap-2" lang="ja">
        {q.t.map((t, i) => {
          const tone = !done ? '' : i === q.i ? 'option-wrong line-through' : i === picked ? 'option-dim' : 'option-dim';
          return (
            <button
              key={i}
              disabled={done}
              onClick={() => {
                setPicked(i);
                navigator.vibrate?.(i === q.i ? 12 : [25, 40, 25]);
                v.onScore(i === q.i ? 1 : 0);
              }}
              className={`option min-h-12 !w-auto px-3 py-2 font-jp text-xl ${tone}`}
            >
              {t}
            </button>
          );
        })}
        <span className="font-jp text-xl">{q.tail}</span>
      </div>
      {done && (
        <div className={`pop-in space-y-2 rounded-2xl p-4 ${v.score ? 'bg-good-soft' : 'bg-bad-soft'}`} role="status">
          <p className={`flex items-center gap-1.5 font-semibold ${v.score ? 'text-good' : 'text-bad'}`}>
            <DrawnIcon kind={v.score ? 'check' : 'cross'} /> {v.score ? 'Đúng chỗ rồi!' : `Phần sai là ${q.t[q.i]}`}
          </p>
          <Fixed q={q} />
        </div>
      )}
    </div>
  );
}
const Fixed = ({ q }: { q: Mistake }) => (
  <div className="flex items-start gap-3">
    <div className="min-w-0 flex-1 space-y-1">
      <p lang="ja" className="font-jp text-base">
        <s className="text-bad">{q.t[q.i]}</s> {q.fix ? <span className="text-good">{q.fix}</span> : <span className="font-sans text-sm text-good">bỏ đi</span>}
      </p>
      <Furigana f={q.f} className="text-lg" />
      <p className="text-sm text-muted">{q.vi}</p>
      <p className="text-sm">{q.why}</p>
    </div>
    <SpeakButton text={q.ja} className="!bg-card" />
  </div>
);
