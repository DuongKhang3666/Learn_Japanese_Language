import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Drill } from '../components/Drill';
import { useKanjiIndex } from '../components/KanjiBreakdown';
import { useRadicals } from '../components/KanjiMakeup';
import { Fold, Folds } from '../components/Folds';
import { Icon } from '../components/Icon';
import { Options } from '../components/practice/Sentence';
import { Card, Cells, Header, LevelBadge, Loading, SectionTitle } from '../components/ui';
import { LEVELS, type Radical } from '../data/content';
import { choiceOptions } from '../features/quiz/questions';
import { shuffle } from '../features/quiz/quiz';
import { PASS, saveScore, splitSets } from '../features/sets/sets';
import { useScores } from '../features/sets/useScores';
import { Tile } from './Sets';

/** Các bộ hay gặp nhất trong kanji JLPT, nên học trước. */
function useCommon() {
  const { radicals, parts } = useRadicals();
  return useMemo(() => {
    if (!radicals || !parts) return null;
    const count = new Map<number, number>();
    for (const [no] of Object.values(parts.k)) count.set(no, (count.get(no) ?? 0) + 1);
    return { count, sorted: [...radicals].sort((a, b) => (count.get(b.n) ?? 0) - (count.get(a.n) ?? 0)) };
  }, [radicals, parts]);
}
const meaningOf = (r: Radical) => `${r.hv.toUpperCase()}: ${r.vi}`;

export function RadicalList() {
  const navigate = useNavigate();
  const { radicals } = useRadicals();
  const common = useCommon();
  const scores = useScores('bt:');
  const [q, setQ] = useState('');
  const sets = common ? splitSets(common.sorted.slice(0, 120)) : [];
  const key = q.trim().toLowerCase();
  const list = radicals?.filter((r) => !key || r.c === key || r.v.includes(key) || r.ja.some((x) => x.includes(key)) || `${r.hv} ${r.vi}`.toLowerCase().includes(key)) ?? [];
  const strokes = [...new Set(list.map((r) => r.s))];
  const next = sets.findIndex((_, i) => (scores?.get(`bt:${i + 1}`) ?? -1) < PASS);
  const cell = (r: Radical) => (
    <Link key={r.n} to={`/radical/${r.n}`} className="tap flex min-w-0 flex-col items-center rounded-2xl border border-line bg-card px-1 py-2 text-center">
      <span lang="ja" className="font-jp text-3xl leading-tight">{r.c}</span>
      <span className="w-full truncate text-xs font-semibold text-accent uppercase">{r.hv}</span>
      <span className="w-full truncate text-xs text-muted">{r.vi.split(/[,;(]/)[0]}</span>
    </Link>
  );
  return (
    <div className="space-y-4 px-5 pt-3 pb-28">
      <Header title="Bộ thủ" onBack={() => navigate(-1)} right="214 bộ" />
      <p className="text-sm text-muted">Bộ thủ là phần gợi nghĩa của kanji. Thuộc các bộ hay gặp thì đoán được nghĩa của chữ mới và tra từ điển giấy được.</p>
      {!common && <Loading rows={5} />}
      {common && !key && (
        <>
          <SectionTitle right={<span className="text-sm text-muted">hay gặp trước</span>}>Bài nhận mặt bộ thủ</SectionTitle>
          <div className="grid grid-cols-4 gap-2.5">
            {sets.map((s, i) => (
              <Tile key={i} id={`bt:${i + 1}`} no={i + 1} score={scores?.get(`bt:${i + 1}`) ?? -1} next={i === next} count={s.slice(0, 3).map((r) => r.c).join('')} to={`/radicals/${i + 1}`} />
            ))}
          </div>
        </>
      )}
      <input value={q} onChange={(e) => setQ(e.target.value)} className="field" placeholder="Tìm: 水, thuỷ, nước, さんずい" aria-label="Tìm bộ thủ" type="search" />
      {key ? (
        <div className="grid grid-cols-4 gap-2">{list.map(cell)}</div>
      ) : (
        strokes.length > 0 && (
          <Folds id="radicals">
            {strokes.map((s) => {
              const of = list.filter((r) => r.s === s);
              return (
                <Fold key={s} id={String(s)} title={`${s} nét`} sub={<span lang="ja" className="block truncate font-jp">{of.map((r) => r.c).join(' ')}</span>} right={`${of.length} bộ`}>
                  <div className="grid grid-cols-4 gap-2">{of.map(cell)}</div>
                </Fold>
              );
            })}
          </Folds>
        )
      )}
      {radicals && !list.length && <p className="py-6 text-center text-muted">Không có bộ thủ nào khớp.</p>}
    </div>
  );
}

export function RadicalPage() {
  const { n } = useParams();
  const navigate = useNavigate();
  const { radicals, parts } = useRadicals();
  const idx = useKanjiIndex();
  const [all, setAll] = useState(false);
  const r = radicals?.find((x) => x.n === Number(n));
  const kanji = useMemo(() => (parts && idx ? Object.keys(parts.k).filter((c) => parts.k[c][0] === Number(n) && idx[c]).sort((a, b) => LEVELS.indexOf(idx[a][2]) - LEVELS.indexOf(idx[b][2])) : []), [parts, idx, n]);
  if (!radicals || !parts || !idx)
    return (
      <div className="px-5 pt-16">
        <Loading rows={3} />
      </div>
    );
  if (!r) return <p className="p-10 text-center text-muted">Không có bộ thủ này.</p>;
  const step = (d: number) => navigate(`/radical/${r.n + d}`, { replace: true });
  return (
    <div className="space-y-4 px-5 pt-3 pb-28">
      <Header title={`Bộ thủ ${r.n}`} onBack={() => navigate(-1)} right={`${r.s} nét`} />
      <div className="flex items-center gap-5">
        <Cells text={r.c} max={112} />
        <div className="min-w-0">
          <div className="text-2xl font-bold text-warn uppercase">{r.hv}</div>
          <div className="text-lg">{r.vi}</div>
          {r.v.length > 0 && (
            <div className="text-sm text-muted">
              Dạng khác: <span lang="ja" className="font-jp text-xl text-ink">{r.v.join(' ')}</span>
            </div>
          )}
        </div>
      </div>
      <Card className="space-y-2 text-sm">
        <p>
          <span className="text-muted">Tên tiếng Nhật: </span>
          <span lang="ja" className="font-jp text-base">{r.ja.join('、')}</span>
        </p>
        {r.hint && <p>{r.hint}.</p>}
      </Card>
      <SectionTitle right={<span className="text-sm text-muted">{kanji.length} chữ</span>}>Kanji thuộc bộ này</SectionTitle>
      {kanji.length ? (
        <div className="grid grid-cols-4 gap-2">
          {kanji.slice(0, all ? undefined : 24).map((c) => (
            <Link key={c} to={`/kanji/${encodeURIComponent(c)}`} className="tap flex min-w-0 flex-col items-center rounded-2xl border border-line bg-card px-1 py-2 text-center">
              <span lang="ja" className="font-jp text-3xl leading-tight">{c}</span>
              <span className="w-full truncate text-xs font-semibold text-accent">{idx[c][0]}</span>
              <span className="w-full truncate text-xs text-muted">{idx[c][1].split(/[;,]/)[0]}</span>
              <LevelBadge level={idx[c][2]} className="mt-1" />
            </Link>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted">Không có kanji JLPT nào xếp vào bộ này.</p>
      )}
      {kanji.length > 24 && !all && (
        <button className="btn btn-plain" onClick={() => setAll(true)}>
          Xem thêm ({kanji.length - 24})
        </button>
      )}
      <div className="flex justify-between">
        <button disabled={r.n === 1} onClick={() => step(-1)} className="tap flex min-h-11 items-center gap-1 px-2 text-accent disabled:opacity-30">
          <Icon name="back" className="h-4 w-4" /> Bộ trước
        </button>
        <button disabled={r.n === 214} onClick={() => step(1)} className="tap flex min-h-11 items-center gap-1 px-2 text-accent disabled:opacity-30">
          Bộ sau <Icon name="next" className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

interface RadQ {
  r: Radical;
  toMeaning: boolean;
  options: string[];
  answer: number;
}

export function RadicalQuiz() {
  const { no } = useParams();
  return <Quiz key={no} no={Number(no)} />;
}
function Quiz({ no }: { no: number }) {
  const navigate = useNavigate();
  const common = useCommon();
  if (!common)
    return (
      <div className="px-5 pt-16">
        <Loading rows={3} />
      </div>
    );
  const sets = splitSets(common.sorted.slice(0, 120));
  const make = (): RadQ[] =>
    shuffle(sets[no - 1] ?? []).map((r, i) => {
      const toMeaning = i % 2 === 0;
      const label = (x: Radical) => (toMeaning ? meaningOf(x) : [x.c, ...x.v].join(' '));
      const others = shuffle(common.sorted.slice(0, 120).filter((x) => x.n !== r.n && x.vi !== r.vi)).slice(0, 3);
      const options = choiceOptions({ id: 'a', label: label(r) }, others.map((x) => ({ id: String(x.n), label: label(x) })), Math.random);
      return { r, toMeaning, options: options.map((o) => o.label), answer: options.findIndex((o) => o.id === 'a') };
    });
  return (
    <Drill<RadQ>
      title={`Bộ thủ, bài ${no}`}
      make={make}
      onDone={(p) => void saveScore(`bt:${no}`, p)}
      next={no < sets.length ? { label: `Bài ${no + 1}`, go: () => navigate(`/radicals/${no + 1}`, { replace: true }) } : undefined}
      review={(q) => <RadRow r={q.r} />}
      view={(q, v) => (
        <div className="space-y-6">
          <p className="text-sm font-medium text-muted">{q.toMeaning ? 'Bộ này nghĩa là gì?' : 'Chọn bộ có nghĩa này'}</p>
          {q.toMeaning ? (
            <div className="flex justify-center">
              <Cells text={q.r.c} max={120} />
            </div>
          ) : (
            <p className="text-center text-2xl font-semibold">{meaningOf(q.r)}</p>
          )}
          <Options q={q} v={v} jp={!q.toMeaning} />
          {v.score !== null && (
            <Card className="pop-in">
              <RadRow r={q.r} />
            </Card>
          )}
        </div>
      )}
    />
  );
}
const RadRow = ({ r }: { r: Radical }) => (
  <Link to={`/radical/${r.n}`} className="flex items-center gap-3">
    <span lang="ja" className="font-jp text-4xl">{r.c}</span>
    <span className="min-w-0 flex-1 text-sm">
      <b className="text-warn uppercase">{r.hv}</b>: {r.vi}
      {r.hint && <span className="block text-muted">{r.hint}.</span>}
    </span>
  </Link>
);
