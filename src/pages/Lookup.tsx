import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Card, PageTitle, Segmented } from '../components/ui';
import { LEVELS, loadLevel, type Level, type LevelData } from '../data/content';
import { searchDict, type DictResult } from '../features/dict/search';
import { useEdits } from '../features/edits/edits';
import { grammarMeaning, kanjiMeaning, wordMeaning } from '../features/quiz/questions';
import { useMasteryMap } from '../features/review/useProgress';

type Tab = 'vocab' | 'kanji' | 'grammar' | 'dict';
const PAGE = 150;

export default function Lookup() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'vocab';
  const level = (params.get('lv') as Level) || 'n5';
  const [query, setQuery] = useState(params.get('q') ?? '');
  const set = (patch: Record<string, string>) => setParams({ tab, lv: level, ...patch }, { replace: true });

  return (
    <div className="pb-28">
      <PageTitle>Tra cứu</PageTitle>
      <div className="space-y-3 px-5">
        <Segmented<Tab>
          label="Loại"
          value={tab}
          onChange={(v) => set({ tab: v })}
          options={[
            { value: 'vocab', label: 'Từ vựng' },
            { value: 'kanji', label: 'Kanji' },
            { value: 'grammar', label: 'Ngữ pháp' },
            { value: 'dict', label: 'Từ điển' },
          ]}
        />
        {tab !== 'dict' && (
          <div className="flex gap-1.5">
            {LEVELS.map((lv) => (
              <button
                key={lv}
                onClick={() => set({ lv })}
                className={`flex-1 rounded-lg border py-1.5 text-sm font-semibold ${lv === level ? 'border-accent bg-accent text-white' : 'border-line bg-card text-muted'}`}
              >
                {lv.toUpperCase()}
              </button>
            ))}
          </div>
        )}
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tab === 'dict' ? 'Gõ kana, romaji, kanji hoặc tiếng Việt…' : 'Lọc…'}
          autoCapitalize="none"
          autoCorrect="off"
          className="w-full rounded-2xl border border-line bg-card px-4 py-3 outline-none focus:border-accent"
          aria-label="Tìm kiếm"
        />
        {tab === 'dict' ? <DictTab query={query} /> : <LevelList tab={tab} level={level} query={query} />}
      </div>
    </div>
  );
}

function LevelList({ tab, level, query }: { tab: Exclude<Tab, 'dict'>; level: Level; query: string }) {
  const [data, setData] = useState<LevelData | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const edits = useEdits();
  const mastery = useMasteryMap();
  useEffect(() => {
    setData(null);
    setLimit(PAGE);
    void loadLevel(level).then(setData);
  }, [level]);

  const q = query.trim().toLowerCase();
  const rows = useMemo(() => {
    if (!data) return [];
    if (tab === 'vocab')
      return data.vocab
        .map((w) => ({ key: w.id, to: `/word/${level}/${w.id}`, jp: w.w, sub: w.w !== w.r ? w.r : '', text: wordMeaning(w, edits), card: `word:${w.id}`, hay: `${w.w} ${w.r} ${w.vi ?? ''} ${w.en}` }))
        .filter((r) => !q || r.hay.toLowerCase().includes(q));
    if (tab === 'kanji')
      return data.kanji
        .map((k) => ({ key: k.c, to: `/kanji/${encodeURIComponent(k.c)}`, jp: k.c, sub: k.hv, text: kanjiMeaning(k, edits), card: `kanji:${k.c}`, hay: `${k.c} ${k.hv} ${k.vi ?? ''} ${k.en} ${k.on.join(' ')} ${k.kun.join(' ')}` }))
        .filter((r) => !q || r.hay.toLowerCase().includes(q));
    return data.grammar
      .map((g) => ({ key: g.id, to: `/grammar/${level}/${g.id}`, jp: g.p, sub: '', text: grammarMeaning(g, edits), card: `grammar:${g.id}`, hay: `${g.p} ${g.vi ?? ''} ${g.en}` }))
      .filter((r) => !q || r.hay.toLowerCase().includes(q));
  }, [data, tab, q, level, edits]);

  if (!data) return <p className="py-8 text-center text-muted">Đang tải…</p>;
  return (
    <>
      <p className="text-xs text-muted">{rows.length} mục</p>
      <Card className="divide-y divide-line p-0">
        {rows.slice(0, limit).map((r) => {
          const m = mastery?.get(r.card)?.mastery;
          return (
            <Link key={r.key} to={r.to} className="flex items-center gap-3 px-4 py-3 active:bg-line/50">
              <span className={`font-jp shrink-0 ${tab === 'kanji' ? 'w-10 text-center text-3xl' : 'text-xl'}`}>{r.jp}</span>
              <span className="min-w-0 flex-1">
                {r.sub && <span className={`block text-xs ${tab === 'kanji' ? 'font-semibold text-accent' : 'font-jp text-muted'}`}>{r.sub}</span>}
                <span className="line-clamp-2 block text-sm">{r.text}</span>
              </span>
              {m && <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${m === 'known' ? 'bg-good' : 'bg-warn'}`} title={m === 'known' ? 'Đã thuộc' : 'Đang học'} />}
            </Link>
          );
        })}
      </Card>
      {rows.length > limit && (
        <button onClick={() => setLimit((l) => l + PAGE)} className="w-full rounded-2xl border border-line py-3 text-sm">
          Xem thêm ({rows.length - limit})
        </button>
      )}
    </>
  );
}

function DictTab({ query }: { query: string }) {
  const [res, setRes] = useState<DictResult[] | null>(null);
  const [ms, setMs] = useState(0);
  useEffect(() => {
    if (!query.trim()) return setRes(null);
    let alive = true;
    const t = setTimeout(() => {
      const t0 = performance.now();
      void searchDict(query).then((r) => {
        if (!alive) return;
        setMs(Math.round(performance.now() - t0));
        setRes(r);
      });
    }, 180);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [query]);

  if (!res)
    return (
      <p className="py-6 text-center text-sm text-muted">
        Từ điển offline: hơn 22.000 từ thông dụng (JMdict) và 7.800 từ JLPT.
        <br />
        Ví dụ: <i>taberu</i>, 食べる, <i>ăn</i>.
      </p>
    );
  return (
    <>
      <p className="text-xs text-muted">
        {res.length} kết quả · {ms} ms
      </p>
      <Card className="divide-y divide-line p-0">
        {res.map((r) => {
          const inner = (
            <>
              <div className="flex items-baseline gap-2">
                <span className="font-jp text-xl">{r.word}</span>
                {r.word !== r.reading && <span className="font-jp text-sm text-muted">{r.reading}</span>}
                {r.jlpt && <span className="ml-auto rounded bg-accent-soft px-1.5 text-xs font-semibold text-accent">{r.jlpt.level.toUpperCase()}</span>}
              </div>
              <div className="text-sm">
                {r.lang === 'en' && <span className="mr-1 rounded bg-line px-1 text-[10px] text-muted">EN</span>}
                {r.meaning}
              </div>
            </>
          );
          return r.jlpt ? (
            <Link key={r.key} to={`/word/${r.jlpt.level}/${r.jlpt.word.id}`} className="block px-4 py-3 active:bg-line/50">
              {inner}
            </Link>
          ) : (
            <div key={r.key} className="flex items-start gap-2 px-4 py-3">
              <div className="min-w-0 flex-1">{inner}</div>
              <Link
                to={`/add?w=${encodeURIComponent(r.word)}&r=${encodeURIComponent(r.reading)}&m=${encodeURIComponent(r.meaning.split(' | ')[0])}`}
                className="shrink-0 rounded-lg border border-line px-2 py-1 text-xs text-accent"
              >
                + Từ của tôi
              </Link>
            </div>
          );
        })}
      </Card>
    </>
  );
}
