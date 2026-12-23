import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Card, EnTag, LevelTabs, Loading, PageTitle, Segmented, secondaryBtn, smallBtn } from '../components/ui';
import { LEVELS, loadLevel, type Level, type LevelData } from '../data/content';
import { DictButton } from '../components/Offline';
import { checkDict, useOffline } from '../lib/offline';
import { formsOf, searchDict, searchDictExt, viRank, type DictResult } from '../features/dict/search';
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
        {tab !== 'dict' && !query.trim() && (
          <LevelTabs<Level> value={level} options={LEVELS.map((lv) => ({ value: lv, label: lv.toUpperCase() }))} onChange={(lv) => set({ lv })} />
        )}
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tab === 'dict' ? 'Gõ kana, romaji, kanji hoặc tiếng Việt…' : 'Tìm: tiếng Việt, romaji, kana, kanji…'}
          autoCapitalize="none"
          autoCorrect="off"
          className="field"
          aria-label="Tìm kiếm"
        />
        {tab === 'dict' ? <DictTab query={query} /> : <LevelList tab={tab} level={level} query={query} />}
      </div>
    </div>
  );
}

interface Row {
  key: string;
  to: string;
  jp: string;
  sub: string;
  text: string;
  card: string;
  level: Level;
  /** Phần chữ Nhật để so khớp. */
  ja: string[];
  /** Nghĩa tiếng Việt, tiếng Anh. */
  vi: string;
  en: string;
}

function rowsOf(tab: Exclude<Tab, 'dict'>, level: Level, data: LevelData, edits: ReturnType<typeof useEdits>): Row[] {
  if (tab === 'vocab')
    return data.vocab.map((w) => ({ key: w.id, to: `/word/${level}/${w.id}`, jp: w.w, sub: w.w !== w.r ? w.r : '', text: wordMeaning(w, edits), card: `word:${w.id}`, level, ja: [w.w, w.r], vi: w.vi ?? '', en: w.en }));
  if (tab === 'kanji')
    return data.kanji.map((k) => ({
      key: k.c, to: `/kanji/${encodeURIComponent(k.c)}`, jp: k.c, sub: k.hv, text: kanjiMeaning(k, edits), card: `kanji:${k.c}`, level,
      ja: [k.c, ...k.on, ...k.kun.map((x) => x.replace(/[.-]/g, ''))], vi: `${k.hv}; ${k.vi ?? ''}`, en: k.en,
    }));
  return data.grammar.map((g) => ({ key: g.id, to: `/grammar/${level}/${g.id}`, jp: g.p, sub: '', text: grammarMeaning(g, edits), card: `grammar:${g.id}`, level, ja: g.p.split(/\s*\/\s*/).map((x) => x.replace(/^[〜～]/, '')), vi: g.vi ?? '', en: g.en }));
}

/** Không gõ gì: danh sách của một cấp. Có gõ: tìm trong mọi cấp, khớp nhất đứng trước. */
function LevelList({ tab, level, query }: { tab: Exclude<Tab, 'dict'>; level: Level; query: string }) {
  const [data, setData] = useState<{ level: Level; data: LevelData }[] | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const edits = useEdits();
  const mastery = useMasteryMap();
  const q = query.trim().toLowerCase();
  const scope = q ? 'all' : level;
  useEffect(() => {
    let alive = true;
    setLimit(PAGE);
    const levels = scope === 'all' ? LEVELS : [scope];
    void Promise.all(levels.map(async (lv) => ({ level: lv, data: await loadLevel(lv) }))).then((d) => alive && setData(d));
    return () => {
      alive = false;
    };
  }, [scope]);

  const all = useMemo(() => data?.flatMap((d) => rowsOf(tab, d.level, d.data, edits)) ?? [], [data, tab, edits]);
  const rows = useMemo(() => {
    if (!q) return all;
    const { jpForms, latin } = formsOf(q);
    const forms = [...jpForms];
    const byVi = viRank(q);
    const en = latin && q.length > 2 ? new RegExp(`\\b${q.replace(/[^a-z\s]/g, '')}`, 'i') : null;
    return all
      .flatMap((r) => {
        const ja = r.ja.some((x) => jpForms.has(x)) ? 0 : r.ja.some((x) => forms.some((f) => x.startsWith(f))) ? 2.5 : r.ja.some((x) => forms.some((f) => f.length > 1 && x.includes(f))) ? 4.5 : 9;
        const score = Math.min(ja, byVi(r.vi), en?.test(r.en) ? 7 : 9);
        return score < 9 ? [{ r, score }] : [];
      })
      .sort((a, b) => a.score - b.score)
      .map((x) => x.r);
  }, [all, q]);

  if (!data) return <Loading />;
  return (
    <>
      <p className="text-xs text-muted">{q ? `${rows.length} kết quả trong mọi cấp` : `${rows.length} mục`}</p>
      {q && !rows.length && (
        <Link to={`/lookup?tab=dict&q=${encodeURIComponent(query.trim())}`} className={secondaryBtn}>
          Tìm “{query.trim()}” trong từ điển
        </Link>
      )}
      {rows.length > 0 && <Card className="page-in divide-y divide-line overflow-hidden !p-0">
        {rows.slice(0, limit).map((r) => {
          const m = mastery?.get(r.card)?.mastery;
          return (
            <Link key={r.key} to={r.to} className="row-tap flex items-center gap-3 px-4 py-3">
              <span className={`font-jp shrink-0 ${tab === 'kanji' ? 'w-10 text-center text-3xl' : 'text-xl'}`}>{r.jp}</span>
              <span className="min-w-0 flex-1">
                {r.sub && <span className={`block text-xs ${tab === 'kanji' ? 'font-semibold text-accent' : 'font-jp text-muted'}`}>{r.sub}</span>}
                <span className="line-clamp-2 block text-sm">{r.text}</span>
              </span>
              {q && <span className="shrink-0 rounded bg-accent-soft px-1.5 text-xs font-semibold text-accent">{r.level.toUpperCase()}</span>}
              {m && <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${m === 'known' ? 'bg-good' : 'bg-warn'}`} title={m === 'known' ? 'Đã thuộc' : 'Đang học'} />}
            </Link>
          );
        })}
      </Card>}
      {rows.length > limit && (
        <button onClick={() => setLimit((l) => l + PAGE)} className={secondaryBtn}>
          Xem thêm ({rows.length - limit})
        </button>
      )}
    </>
  );
}

function DictTab({ query }: { query: string }) {
  const [res, setRes] = useState<DictResult[] | null>(null);
  const [more, setMore] = useState(false);
  const [partial, setPartial] = useState(false);
  const [round, setRound] = useState(0);
  const dict = useOffline((s) => s.dict);
  useEffect(() => void checkDict(), []);
  useEffect(() => {
    if (!query.trim()) return setRes(null);
    let alive = true;
    const t = setTimeout(async () => {
      const first = await searchDict(query);
      if (!alive) return;
      setRes(first);
      setMore(true);
      // Từ ít gặp tìm sau, nối vào cuối danh sách.
      const rest = await searchDictExt(query).catch(() => null);
      if (!alive) return;
      setPartial(rest === null);
      setMore(false);
      if (!rest) return;
      const seen = new Set(first.map((r) => r.key));
      setRes([...first, ...rest.filter((r) => !seen.has(r.key))].slice(0, 100));
    }, 180);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [query, round]);

  if (!res)
    return (
      <p className="py-6 text-center text-sm text-muted">
        Hơn 219.000 mục từ. Gõ được <i>taberu</i>, 食べる hoặc <i>ăn</i>.
        <br />
        {dict === 'ready' ? 'Tra được cả khi không có mạng.' : 'Khi không có mạng tra được 22.685 từ thông dụng. Tải thêm phần từ ít gặp trong Cài đặt.'}
      </p>
    );
  return (
    <>
      <p className="text-xs text-muted">
        {res.length ? `${res.length} kết quả` : more ? 'Đang tìm trong từ điển đầy đủ…' : partial ? 'Không có trong 22.685 từ thông dụng' : 'Không tìm thấy từ nào'}
      </p>
      {partial && !more && (
        <Card className="space-y-3 text-sm">
          <p>Mới tìm trong từ thông dụng. Phần từ ít gặp chưa có trên máy, cần mạng để tải một lần.</p>
          <DictButton onDone={() => setRound((n) => n + 1)} />
        </Card>
      )}
      {res.length > 0 && <Card className="page-in divide-y divide-line overflow-hidden !p-0">
        {res.map((r) => {
          const inner = (
            <>
              <div className="flex items-baseline gap-2">
                <span className="font-jp text-xl">{r.word}</span>
                {r.word !== r.reading && <span className="font-jp text-sm text-muted">{r.reading}</span>}
                {r.jlpt && <span className="ml-auto rounded bg-accent-soft px-1.5 text-xs font-semibold text-accent">{r.jlpt.level.toUpperCase()}</span>}
              </div>
              <div className="text-sm">
                {r.lang === 'en' && <EnTag />}
                {r.meaning}
              </div>
            </>
          );
          return r.jlpt ? (
            <Link key={r.key} to={`/word/${r.jlpt.level}/${r.jlpt.word.id}`} className="row-tap block px-4 py-3">
              {inner}
            </Link>
          ) : (
            <div key={r.key} className="flex items-start gap-2 px-4 py-3">
              <div className="min-w-0 flex-1">{inner}</div>
              <Link
                to={`/add?w=${encodeURIComponent(r.word)}&r=${encodeURIComponent(r.reading)}&m=${encodeURIComponent(r.meaning.split(' | ')[0])}`}
                className={`${smallBtn} text-accent`}
              >
                Lưu từ
              </Link>
            </div>
          );
        })}
      </Card>}
    </>
  );
}
