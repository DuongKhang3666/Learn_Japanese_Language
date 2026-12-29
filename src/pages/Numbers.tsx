import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChoiceDrill } from '../components/ChoiceDrill';
import { Fold, Folds } from '../components/Folds';
import { Dock } from '../components/overlay';
import { Card, Header, SectionTitle, SpeakButton, primaryBtn } from '../components/ui';
import { C, NUM_TOPICS, isOdd, numQuestions, type Counter, type NumTopic } from '../features/numbers/numbers';
import { PASS, saveScore } from '../features/sets/sets';
import { useScores } from '../features/sets/useScores';
import { speak } from '../lib/speech';
import { TopicRow } from './Conjugate';

export function NumberList() {
  const navigate = useNavigate();
  const scores = useScores('so:');
  const ok = (id: string) => (scores?.get(`so:${id}`) ?? -1) >= PASS;
  return (
    <div className="space-y-4 px-5 pt-3 pb-10">
      <Header title="Số đếm" onBack={() => navigate(-1)} right={`${NUM_TOPICS.filter((t) => ok(t.id)).length}/${NUM_TOPICS.length}`} />
      {[...new Set(NUM_TOPICS.map((t) => t.group))].map((g) => (
        <section key={g} className="space-y-2">
          <SectionTitle>{g}</SectionTitle>
          <Card className="divide-y divide-line overflow-hidden !p-0">
            {NUM_TOPICS.filter((t) => t.group === g).map((t) => (
              <TopicRow key={t.id} to={`/numbers/${t.id}`} title={t.title} sub={t.sub} done={ok(t.id)} />
            ))}
          </Card>
        </section>
      ))}
    </div>
  );
}

export function NumberPage() {
  const { id } = useParams();
  return <Topic key={id} t={NUM_TOPICS.find((x) => x.id === id)} />;
}

function Topic({ t }: { t?: NumTopic }) {
  const navigate = useNavigate();
  const [drill, setDrill] = useState(false);
  if (!t) return <p className="p-10 text-center text-muted">Không có bài này.</p>;
  const after = NUM_TOPICS[NUM_TOPICS.indexOf(t) + 1];
  if (drill)
    return (
      <ChoiceDrill
        title={t.title}
        make={() => numQuestions(t)}
        onDone={(p) => void saveScore(`so:${t.id}`, p)}
        next={after && { label: `Bài tiếp: ${after.title}`, go: () => navigate(`/numbers/${after.id}`, { replace: true }) }}
      />
    );
  return (
    <div className="space-y-4 px-5 pt-3 pb-32">
      <Header title={t.title} onBack={() => navigate(-1)} />
      {t.tip && <p className="rounded-2xl bg-warn-soft px-4 py-3 font-medium text-warn">{t.tip}</p>}
      {t.counters && (
        <Folds id={`num.${t.id}`} first={t.counters[0]}>
          {t.counters.map((c) => (
            <Fold key={c} id={c} title={<span lang="ja" className="font-jp text-2xl leading-tight">{C[c].c}</span>} sub={C[c].use}>
              <CounterTable c={C[c]} />
            </Fold>
          ))}
        </Folds>
      )}
      {t.counters && <p className="text-sm text-muted">Chạm vào một ô để nghe. Chữ vàng là chỗ đọc khác thường, cần nhớ riêng.</p>}
      {t.rows && (
        <Card className="divide-y divide-line !py-1">
          {t.rows.map(([ja, kana, vi]) => (
            <div key={ja} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p lang="ja" className="font-jp text-xl">{ja}</p>
                <p className="text-sm text-muted">
                  <span className="font-jp">{kana}</span>, {vi}
                </p>
              </div>
              <SpeakButton text={ja} />
            </div>
          ))}
        </Card>
      )}
      <Dock>
        <button className={primaryBtn} onClick={() => setDrill(true)}>
          Luyện 10 câu
        </button>
      </Dock>
    </div>
  );
}

function CounterTable({ c }: { c: Counter }) {
  const cells = [...c.r.map((r, i) => ({ n: String(i + 1), r, odd: isOdd(c, i) })), { n: '?', r: c.ask, odd: false }];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1.5">
        {cells.map((x) => (
          <button key={x.n} onClick={() => void speak(x.r)} className="tap flex min-h-11 items-center gap-1.5 rounded-xl border border-line px-2.5 text-left">
            <span className="w-4 shrink-0 text-sm text-muted tabular-nums">{x.n}</span>
            <span lang="ja" className={`min-w-0 font-jp ${x.odd ? 'text-warn' : ''}`}>{x.r}</span>
          </button>
        ))}
      </div>
      {(c.nouns || c.also) && (
        <p className="text-sm text-muted">
          {c.nouns && <>Đếm: <span className="font-jp">{c.nouns.join('、')}</span>. </>}
          {c.also && `${c.also}.`}
        </p>
      )}
    </div>
  );
}
