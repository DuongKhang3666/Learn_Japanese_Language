import { Link, useNavigate } from 'react-router-dom';
import { Fold, Folds } from '../components/Folds';
import { Icon } from '../components/Icon';
import { Header } from '../components/ui';
import { GUIDE, type GuideBlock } from '../data/guide';
import { isNative } from '../lib/platform';

export default function Guide() {
  const navigate = useNavigate();
  return (
    <div className="space-y-3 px-5 pt-3 pb-28">
      <Header title="Hướng dẫn" onBack={() => navigate(-1)} />
      <Folds id="guide" first="start">
        {GUIDE.map((s) => (
          <Fold key={s.id} id={s.id} title={s.title} sub={s.sub}>
            <div className="space-y-3">
              {s.blocks
                .filter((b) => !b.only || (b.only === 'android') === isNative)
                .map((b, i) => (
                  <Block key={i} b={b} />
                ))}
            </div>
          </Fold>
        ))}
      </Folds>
    </div>
  );
}

function Block({ b }: { b: GuideBlock }) {
  if ('p' in b) return <p>{b.p}</p>;
  if ('steps' in b)
    return (
      <ol className="list-decimal space-y-1.5 pl-5">
        {b.steps.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ol>
    );
  if ('list' in b)
    return (
      <dl className="space-y-2">
        {b.list.map(([head, text]) => (
          <div key={head}>
            <dt className="font-semibold">{head}</dt>
            <dd className="text-muted">{text}</dd>
          </div>
        ))}
      </dl>
    );
  return (
    <div className="divide-y divide-line rounded-2xl bg-line/45">
      {b.go.map(([label, sub, to]) => (
        <Link key={to} to={to} className="tap flex min-h-12 items-center gap-3 px-3.5 py-2">
          <span className="min-w-0 flex-1">
            <span className="block font-medium">{label}</span>
            {sub && <span className="block text-sm text-muted">{sub}</span>}
          </span>
          <Icon name="next" className="h-4 w-4 text-muted" />
        </Link>
      ))}
    </div>
  );
}
