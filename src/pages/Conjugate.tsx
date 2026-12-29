import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChoiceDrill } from '../components/ChoiceDrill';
import { Fold, Folds } from '../components/Folds';
import { Dock } from '../components/overlay';
import { Card, CheckDot, Header, Loading, SectionTitle, SpeakButton, primaryBtn } from '../components/ui';
import { loadLevel, type Word } from '../data/content';
import { PAIR_GROUPS } from '../data/pairs';
import { CONJ_LESSONS, conjQuestions, type ConjLesson } from '../features/conj/lessons';
import { PASS, saveScore } from '../features/sets/sets';
import { useScores } from '../features/sets/useScores';

const GROUPS: [ConjLesson['of'], string][] = [['verb', 'Động từ'], ['adj', 'Tính từ']];

export function ConjList() {
  const navigate = useNavigate();
  const scores = useScores('chia:');
  const ok = (id: string) => (scores?.get(`chia:${id}`) ?? -1) >= PASS;
  const [first, last] = CONJ_LESSONS.filter((l) => l.of === 'other');
  const row = (l: ConjLesson) => <TopicRow key={l.id} to={`/conjugate/${l.id}`} title={l.title} sub={l.sub} done={ok(l.id)} />;
  return (
    <div className="space-y-4 px-5 pt-3 pb-10">
      <Header title="Chia từ" onBack={() => navigate(-1)} right={`${CONJ_LESSONS.filter((l) => ok(l.id)).length}/${CONJ_LESSONS.length}`} />
      <Card className="divide-y divide-line overflow-hidden !p-0">{row(first)}</Card>
      {scores && (
        <Folds id="conj" first={CONJ_LESSONS.find((l) => l.of !== 'other' && !ok(l.id))?.of}>
          {GROUPS.map(([of, name]) => {
            const list = CONJ_LESSONS.filter((l) => l.of === of);
            return (
              <Fold key={of} id={of} title={name} right={`${list.filter((l) => ok(l.id)).length}/${list.length}`} flush>
                {list.map(row)}
              </Fold>
            );
          })}
        </Folds>
      )}
      <Card className="divide-y divide-line overflow-hidden !p-0">{row(last)}</Card>
    </div>
  );
}

export function TopicRow({ to, title, sub, done }: { to: string; title: string; sub: string; done: boolean }) {
  return (
    <Link to={to} className="row-tap flex items-center gap-3 px-4 py-3">
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        <span className="block text-sm text-muted">{sub}</span>
      </span>
      <CheckDot done={done} />
    </Link>
  );
}

export function ConjPage() {
  const { id } = useParams();
  return <Lesson key={id} l={CONJ_LESSONS.find((x) => x.id === id)} />;
}

function Lesson({ l }: { l?: ConjLesson }) {
  const navigate = useNavigate();
  const [vocab, setVocab] = useState<Word[] | null>(null);
  const [drill, setDrill] = useState(false);
  useEffect(() => void Promise.all([loadLevel('n5'), loadLevel('n4')]).then((d) => setVocab(d.flatMap((x) => x.vocab))), []);
  if (!l) return <p className="p-10 text-center text-muted">Không có bài này.</p>;
  if (drill && !vocab)
    return (
      <div className="px-5 pt-16">
        <Loading rows={4} />
      </div>
    );
  const after = CONJ_LESSONS[CONJ_LESSONS.indexOf(l) + 1];
  if (drill)
    return (
      <ChoiceDrill
        title={l.title}
        make={() => conjQuestions(l, vocab!)}
        onDone={(p) => void saveScore(`chia:${l.id}`, p)}
        next={after && { label: `Bài tiếp: ${after.title}`, go: () => navigate(`/conjugate/${after.id}`, { replace: true }) }}
      />
    );
  return (
    <div className="space-y-4 px-5 pt-3 pb-32">
      <Header title={l.title} onBack={() => navigate(-1)} />
      <p>{l.use}</p>
      {l.rules.map((r) => (
        <Card key={r.g} className="space-y-2">
          <h2 className="font-semibold">{r.g}</h2>
          <p className="text-sm">{r.how}</p>
          {r.ex.map(([from, to]) => (
            <div key={from} className="flex items-center gap-2">
              <p lang="ja" className="min-w-0 flex-1 font-jp text-lg">
                {from} <span className="text-muted">→</span> <b className="!font-semibold">{to}</b>
              </p>
              <SpeakButton text={/[À-ỹ]|^[a-z]/i.test(to) ? from : to.replace(/^.*（(.+)）$/, '$1')} />
            </div>
          ))}
        </Card>
      ))}
      {l.note && <p className="rounded-2xl bg-warn-soft px-4 py-3 font-medium text-warn">{l.note}</p>}
      {l.id === 'cap' && (
        <>
          <SectionTitle>Các cặp</SectionTitle>
          <Folds id="pairs" first={PAIR_GROUPS[0].id}>
            {PAIR_GROUPS.map((g) => (
              <Fold key={g.id} id={g.id} title={g.title} sub={<span lang="ja" className="font-jp">{g.eg}</span>} right={`${g.pairs.length} cặp`}>
                <div className="divide-y divide-line">
                  {g.pairs.map(([noun, vi, viK, vt, vtK, m1, m2]) => (
                    <div key={noun + vi} className="grid grid-cols-2 gap-3 py-2.5">
                      {[[`${noun}が${vi}`, viK, m1], [`${noun}を${vt}`, vtK, m2]].map(([ja, k, m]) => (
                        <div key={ja}>
                          <p lang="ja" className="font-jp text-lg">{ja}</p>
                          <p className="text-sm text-muted">
                            <span className="font-jp">{k}</span>, {m}
                          </p>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </Fold>
            ))}
          </Folds>
        </>
      )}
      <Dock>
        <button className={primaryBtn} onClick={() => setDrill(true)}>
          Luyện 10 câu
        </button>
      </Dock>
    </div>
  );
}
