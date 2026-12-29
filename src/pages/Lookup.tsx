import { Kana } from '../components/Kana';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { KanjiBreakdown } from '../components/KanjiBreakdown';
import { Fold, Folds } from '../components/Folds';
import { BackButton, Card, EnTag, LevelBadge, LevelTabs, Loading, PageTitle, SectionTitle, Segmented, secondaryBtn, TopicMark } from '../components/ui';
import { isKanji, LEVELS, loadLevel, type Level, type LevelData } from '../data/content';
import { GRAMMAR_GROUPS, SHELVES, TOPIC_CHAR, TOPIC_LABEL } from '../data/topics';
import { DictButton } from '../components/Offline';
import { checkDict, useOffline } from '../lib/offline';
import { grammarGroups, kanjiGroups, wordGroups, type Group } from '../features/dict/groups';
import { WORD_CLASSES, wordClass } from '../features/sets/sets';
import { deinflect, fits } from '../features/dict/conjugate';
import { useHistory } from '../features/dict/history';
import { byScore, formsOf, loadMain, searchDict, searchDictExt, splitSentence, viRank, type DictResult } from '../features/dict/search';
import { useEdits } from '../features/edits/edits';
import { grammarMeaning, kanjiMeaning, wordMeaning } from '../features/quiz/questions';
import type { Mastery } from '../features/review/srs';
import { useMasteryMap } from '../features/review/useProgress';

type Tab = 'vocab' | 'kanji' | 'grammar' | 'dict';
const PAGE = 150;
/** Cấp đang xem. Mặc định là mọi cấp vì người tra thường không biết từ đó thuộc cấp nào. */
type LevelPick = Level | 'all';
const PICKS: LevelPick[] = ['all', ...LEVELS];
const pickLabel = (p: LevelPick) => (p === 'all' ? 'Tất cả' : p.toUpperCase());

export default function Lookup() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'vocab';
  const level = (params.get('lv') as LevelPick) || 'all';
  const [query, setQuery] = useState(params.get('q') ?? '');
  const group = params.get('t');
  const location = useLocation();
  const navType = useNavigationType();
  // Đổi cấp thì vẫn ở lại chủ đề đang xem, đổi loại thì về danh sách nhóm.
  const set = (patch: Record<string, string>, keep = false) =>
    setParams({ tab, lv: level, ...(keep && group ? { t: group } : {}), ...(query.trim() ? { q: query } : {}), ...patch }, { replace: true });

  // Ghi từ khoá vào đường dẫn để mở một kết quả rồi quay lại vẫn còn. Đợi gõ xong mới ghi: Safari giới hạn số lần đổi đường dẫn.
  const urlQuery = params.get('q') ?? '';
  useEffect(() => {
    if (query === urlQuery) return;
    const t = setTimeout(() => set({}, true), 400);
    return () => clearTimeout(t);
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (navType !== 'REPLACE') setQuery(urlQuery);
  }, [location]); // eslint-disable-line react-hooks/exhaustive-deps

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
          <LevelTabs<LevelPick> value={level} options={PICKS.map((p) => ({ value: p, label: pickLabel(p) }))} onChange={(lv) => set({ lv }, true)} />
        )}
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tab === 'dict' ? 'Tìm: ăn, 食べました, cat…' : 'Tìm: ăn, taberu, 食べる…'}
          autoCapitalize="none"
          autoCorrect="off"
          className="field"
          aria-label="Tìm kiếm"
        />
        {tab === 'dict' ? (
          <DictTab query={query} />
        ) : query.trim() ? (
          <SearchList tab={tab} query={query} />
        ) : (
          <Browse key={`${tab}-${level}`} tab={tab} level={level} group={group} />
        )}
      </div>
    </div>
  );
}

interface Row {
  key: string;
  to: string;
  jp: string;
  sub: string;
  /** Trọng âm của cách đọc ở sub. */
  p?: number[];
  text: string;
  card: string;
  level: Level;
  /** Phần chữ Nhật để so khớp. */
  ja: string[];
  /** Loại từ, để tra được dạng đã chia. */
  pos?: string[];
  /** Nghĩa tiếng Việt, tiếng Anh. */
  vi: string;
  en: string;
}

function rowsOf(tab: Exclude<Tab, 'dict'>, level: Level, data: LevelData, edits: ReturnType<typeof useEdits>): Row[] {
  if (tab === 'vocab')
    return data.vocab.map((w) => ({ key: w.id, to: `/word/${level}/${w.id}`, jp: w.w, sub: w.w !== w.r || w.p ? w.r : '', p: w.p, text: wordMeaning(w, edits), card: `word:${w.id}`, level, ja: [w.w, w.r], pos: w.pos, vi: w.vi ?? '', en: w.en }));
  if (tab === 'kanji')
    return data.kanji.map((k) => ({
      key: k.c, to: `/kanji/${encodeURIComponent(k.c)}`, jp: k.c, sub: k.hv, text: kanjiMeaning(k, edits), card: `kanji:${k.c}`, level,
      ja: [k.c, ...k.on, ...k.kun.map((x) => x.replace(/[.-]/g, ''))], vi: `${k.hv}; ${k.vi ?? ''}`, en: k.en,
    }));
  return data.grammar.map((g) => ({ key: g.id, to: `/grammar/${level}/${g.id}`, jp: g.p, sub: '', text: grammarMeaning(g, edits), card: `grammar:${g.id}`, level, ja: g.p.split(/\s*\/\s*/).map((x) => x.replace(/^[〜～]/, '')), vi: g.vi ?? '', en: g.en }));
}

/** Nạp dữ liệu của một cấp hoặc mọi cấp, xếp từ dễ (N5) đến khó (N1). */
function useLevels(pick: LevelPick) {
  const [data, setData] = useState<{ level: Level; data: LevelData }[] | null>(null);
  useEffect(() => {
    let alive = true;
    void Promise.all((pick === 'all' ? LEVELS : [pick]).map(async (level) => ({ level, data: await loadLevel(level) }))).then((d) => alive && setData(d));
    return () => {
      alive = false;
    };
  }, [pick]);
  return data;
}

const UNIT = { vocab: 'từ', kanji: 'chữ', grammar: 'mẫu' };

/** Các nhóm của một cấp, mỗi nhóm kèm sẵn dòng để hiện và vài mục làm ví dụ. */
function groupsOf(tab: Exclude<Tab, 'dict'>, level: Level, data: LevelData, edits: ReturnType<typeof useEdits>) {
  const rows = new Map(rowsOf(tab, level, data, edits).map((r) => [r.key, r]));
  const pack = <T,>(gs: Group<T>[], keyOf: (x: T) => string, typeOf?: (x: T) => string) =>
    gs.map((g) => ({ id: g.id, label: g.label, char: g.char, rows: g.items.map((x) => ({ ...rows.get(keyOf(x))!, type: typeOf?.(x) })) }));
  if (tab === 'vocab') return pack(wordGroups(data), (w) => w.id, (w) => wordClass(w.pos));
  if (tab === 'kanji') return pack(kanjiGroups(data), (k) => k.c);
  return pack(grammarGroups(data), (g) => g.id);
}

/** Gộp nhóm của nhiều cấp: trong mỗi nhóm, mục N5 đứng trước, N1 đứng sau. */
function mergeGroups(tab: Exclude<Tab, 'dict'>, lists: ReturnType<typeof groupsOf>[]) {
  const by = new Map<string, ReturnType<typeof groupsOf>[number]>();
  for (const g of lists.flat()) {
    const had = by.get(g.id);
    by.set(g.id, had ? { ...had, rows: [...had.rows, ...g.rows] } : g);
  }
  const order = tab === 'kanji' ? '' : SHELVES[tab].map(([, ids]) => ids).join(''); // cùng thứ tự với trang chọn nhóm
  return [...by.values()].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id) || a.id.localeCompare(b.id));
}

/** Chưa gõ gì: xem theo nhóm. Chọn một nhóm rồi mới hiện danh sách. */
function Browse({ tab, level, group }: { tab: Exclude<Tab, 'dict'>; level: LevelPick; group: string | null }) {
  const data = useLevels(level);
  const [picked, setPicked] = useState<{ group: string | null; type: string }>({ group: null, type: 'all' });
  const type = picked.group === group ? picked.type : 'all'; // sang nhóm khác thì bỏ lọc
  const edits = useEdits();
  const mastery = useMasteryMap();
  const navigate = useNavigate();
  const { state } = useLocation();
  const groups = useMemo(() => mergeGroups(tab, data?.map((d) => groupsOf(tab, d.level, d.data, edits)) ?? []), [data, tab, edits]);
  const url = (t?: string) => `/lookup?tab=${tab}&lv=${level}${t ? `&t=${t}` : ''}`;

  if (!data) return <Loading />;
  if (!group) {
    const row = (g: (typeof groups)[number]) => {
      const known = g.rows.filter((r) => mastery?.get(r.card)?.mastery === 'known').length;
      return (
        <Link key={g.id} to={url(g.id)} state={{ from: `${tab}-${level}` }} className="row-tap flex items-center gap-3 px-4 py-3">
          {tab === 'vocab' ? (
            <TopicMark topic={g.id} />
          ) : (
            <span lang="ja" className="font-jp flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-accent-soft text-2xl text-accent" aria-hidden>
              {g.char}
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{g.label}</span>
            <span lang="ja" className="font-jp block truncate text-sm text-muted">
              {g.rows.slice(0, 8).map((r) => r.jp.replace(/（.*?）/g, '')).join('　')}
            </span>
          </span>
          <span className="shrink-0 text-right text-sm text-muted tabular-nums">
            {g.rows.length} {UNIT[tab]}
            {known > 0 && <span className="block text-xs text-good">thuộc {known}</span>}
          </span>
          <Icon name="next" className="h-4 w-4 shrink-0 text-muted" />
        </Link>
      );
    };
    if (tab === 'kanji') return <Card className="page-in divide-y divide-line overflow-hidden !p-0">{groups.map(row)}</Card>;
    return (
      <div className="page-in">
        <Folds id={`lookup.${tab}`}>
          {SHELVES[tab].map(([name, ids]) => {
            const list = [...ids].flatMap((id) => groups.find((g) => g.id === id) ?? []);
            if (!list.length) return null;
            return (
              <Fold key={name} id={ids} title={name} sub={<span className="line-clamp-2">{list.map((g) => g.label).join(' · ')}</span>} right={`${list.reduce((n, g) => n + g.rows.length, 0).toLocaleString('vi-VN')} ${UNIT[tab]}`} flush>
                {list.map(row)}
              </Fold>
            );
          })}
        </Folds>
      </div>
    );
  }

  const at = groups.findIndex((g) => g.id === group);
  const g = groups[at];
  const next = groups[at + 1];
  const types = g ? WORD_CLASSES.filter(([k]) => g.rows.some((r) => r.type === k)) : [];
  const rows = g?.rows.filter((r) => type === 'all' || r.type === type) ?? [];
  const label = g?.label ?? (tab === 'vocab' ? TOPIC_LABEL.get(group) : GRAMMAR_GROUPS.find((x) => x[0] === group)?.[1]) ?? 'Nhóm này';
  // Vào từ danh sách nhóm thì quay lại đúng chỗ đang cuộn, mở thẳng hoặc đã đổi cấp thì về danh sách nhóm của cấp đó.
  const back = () => (state?.from === `${tab}-${level}` ? navigate(-1) : navigate(url(), { replace: true }));
  return (
    <div key={group} className="page-in space-y-3">
      <div className="flex items-center gap-1">
        <BackButton onClick={back} />
        {tab === 'vocab' && TOPIC_CHAR[group] && <TopicMark topic={group} className="mr-1.5 h-9 w-9 rounded-xl text-xl" />}
        <h2 className="min-w-0 flex-1 text-lg leading-tight font-bold">{label}</h2>
        <span className="shrink-0 text-sm text-muted tabular-nums">
          {rows.length} {UNIT[tab]}
        </span>
      </div>
      {types.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Loại từ">
          {[['all', 'Tất cả'], ...types].map(([k, name]) => (
            <button key={k} onClick={() => setPicked({ group, type: k })} aria-pressed={k === type} className="chip tap">
              {name}
            </button>
          ))}
        </div>
      )}
      {level === 'all' && <p className="text-xs text-muted">Xếp từ dễ (N5) đến khó (N1)</p>}
      {!g && <p className="py-10 text-center text-muted">{pickLabel(level)} chưa có {UNIT[tab]} nào thuộc nhóm này. Hãy chọn cấp khác.</p>}
      {tab === 'kanji' && g ? <KanjiGrid rows={rows} /> : rows.length > 0 && <Rows key={type} rows={rows} />}
      {next && (
        <Link to={url(next.id)} replace state={state} className={secondaryBtn}>
          Nhóm tiếp: {next.label}
        </Link>
      )}
    </div>
  );
}

const Dot = ({ m, className = '' }: { m: Mastery | undefined; className?: string }) =>
  m ? <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${m === 'known' ? 'bg-good' : 'bg-warn'} ${className}`} title={m === 'known' ? 'Đã thuộc' : 'Đang học'} /> : null;

const More = ({ left, onMore }: { left: number; onMore: () => void }) =>
  left > 0 ? (
    <button onClick={onMore} className={secondaryBtn}>
      Xem thêm ({left})
    </button>
  ) : null;

function KanjiGrid({ rows }: { rows: Row[] }) {
  const mastery = useMasteryMap();
  const [limit, setLimit] = useState(PAGE);
  return (
    <>
      <div className="grid grid-cols-4 gap-2">
        {rows.slice(0, limit).map((r) => (
          <Link key={r.key} to={r.to} className="tap relative flex min-w-0 flex-col items-center rounded-2xl border border-line bg-card px-1 py-2 text-center">
            <span lang="ja" className="font-jp text-3xl leading-tight">{r.jp}</span>
            <span className="w-full truncate text-xs font-semibold text-accent">{r.sub}</span>
            <span className="w-full truncate text-xs text-muted">{r.text.split(/[,;]/)[0]}</span>
            <LevelBadge level={r.level} className="mt-1" />
            <Dot m={mastery?.get(r.card)?.mastery} className="absolute top-1.5 right-1.5" />
          </Link>
        ))}
      </div>
      <More left={rows.length - limit} onMore={() => setLimit((l) => l + PAGE)} />
    </>
  );
}

function Rows({ rows, kanji = false }: { rows: Row[]; kanji?: boolean }) {
  const [limit, setLimit] = useState(PAGE);
  const mastery = useMasteryMap();
  return (
    <>
      <Card className="divide-y divide-line overflow-hidden !p-0">
        {rows.slice(0, limit).map((r) => (
          <Link key={r.key} to={r.to} className="row-tap flex items-center gap-3 px-4 py-3">
            <span className={`font-jp shrink-0 ${kanji ? 'w-10 text-center text-3xl' : 'max-w-[55%] text-xl'}`}>{r.jp}</span>
            <span className="min-w-0 flex-1">
              {r.sub && (kanji ? <span className="block text-xs font-semibold text-accent">{r.sub}</span> : <Kana w={r.jp} r={r.sub} p={r.p} className="text-sm" />)}
              <span className="line-clamp-2 block text-sm">{r.text}</span>
            </span>
            <LevelBadge level={r.level} />
            <Dot m={mastery?.get(r.card)?.mastery} />
          </Link>
        ))}
      </Card>
      <More left={rows.length - limit} onMore={() => setLimit((l) => l + PAGE)} />
    </>
  );
}

/** Có gõ: tìm trong mọi cấp, khớp nhất đứng trước. */
function SearchList({ tab, query }: { tab: Exclude<Tab, 'dict'>; query: string }) {
  const data = useLevels('all');
  const edits = useEdits();
  const q = query.trim().toLowerCase();
  const [picked, setPicked] = useState<{ q: string; level: LevelPick }>({ q, level: 'all' });
  const level = picked.q === q ? picked.level : 'all'; // tìm từ khác thì xem lại mọi cấp
  const all = useMemo(() => data?.flatMap((d) => rowsOf(tab, d.level, d.data, edits)) ?? [], [data, tab, edits]);
  const rows = useMemo(() => {
    const { jpForms, latin } = formsOf(q);
    const forms = [...jpForms];
    const origins = forms.flatMap(deinflect);
    const chia = (r: Row) => !!r.pos && origins.some((o) => r.ja.includes(o.base) && fits(o.type, r.pos!));
    const byVi = viRank(q);
    const en = latin && q.length > 2 ? new RegExp(`\\b${q.replace(/[^a-z\s]/g, '')}`, 'i') : null;
    return all
      .flatMap((r) => {
        const ja = r.ja.some((x) => jpForms.has(x)) ? 0 : chia(r) ? 0.5 : r.ja.some((x) => forms.some((f) => x.startsWith(f))) ? 2.5 : r.ja.some((x) => forms.some((f) => f.length > 1 && x.includes(f))) ? 4.5 : 9;
        const score = Math.min(ja, byVi(r.vi), en?.test(r.en) ? 7 : 9);
        return score < 9 ? [{ r, score }] : [];
      })
      .sort((a, b) => a.score - b.score)
      .map((x) => x.r);
  }, [all, q]);

  if (!data) return <Loading />;
  return (
    <>
      {rows.length > 0 && (
        <LevelTabs<LevelPick>
          value={level}
          options={PICKS.map((p) => ({ value: p, n: p === 'all' ? rows.length : rows.filter((r) => r.level === p).length }))
            .filter((o) => o.n)
            .map((o) => ({ value: o.value, label: `${pickLabel(o.value)} (${o.n})` }))}
          onChange={(lv) => setPicked({ q, level: lv })}
        />
      )}
      {rows.length ? (
        <Rows key={level} rows={level === 'all' ? rows : rows.filter((r) => r.level === level)} kanji={tab === 'kanji'} />
      ) : (
        <Link to={`/lookup?tab=dict&q=${encodeURIComponent(query.trim())}`} className={secondaryBtn}>
          Tìm “{query.trim()}” trong từ điển
        </Link>
      )}
    </>
  );
}

const urlOf = (r: DictResult) =>
  r.jlpt ? `/word/${r.jlpt.level}/${r.jlpt.word.id}` : `/entry/${encodeURIComponent(r.word)}/${encodeURIComponent(r.reading)}`;

function DictRow({ r }: { r: DictResult }) {
  const add = useHistory((s) => s.add);
  const to = urlOf(r);
  return (
    <Link to={to} onClick={() => add({ to, word: r.word, reading: r.reading, meaning: r.meaning, level: r.jlpt?.level })} className="row-tap block px-4 py-3">
      <span className="flex flex-wrap items-baseline gap-x-2">
        <span lang="ja" className="font-jp text-xl">{r.word}</span>
        {r.word !== r.reading && <Kana r={r.reading} p={r.jlpt?.word.r === r.reading ? r.jlpt.word.p : undefined} className="text-sm" />}
        {r.also && <span lang="ja" className="font-jp text-sm text-muted">{r.also}</span>}
        {!r.unsure && <LevelBadge level={r.jlpt?.level} className="ml-auto" />}
      </span>
      {r.via && <span className="block text-xs font-medium text-accent">Dạng chia: {r.via}</span>}
      <span className="line-clamp-2 block text-sm">
        {r.lang === 'en' && <EnTag />}
        {r.meaning}
      </span>
    </Link>
  );
}

/** Chưa gõ gì: các từ đã mở gần đây và cách tra. */
function DictStart() {
  const { list, clear } = useHistory();
  const dict = useOffline((s) => s.dict);
  return (
    <div className="page-in space-y-3">
      {list.length > 0 && (
        <>
          <SectionTitle
            right={
              <button onClick={clear} className="tap min-h-11 px-2 text-sm font-medium text-accent">
                Xoá
              </button>
            }
          >
            Đã tra gần đây
          </SectionTitle>
          <Card className="divide-y divide-line overflow-hidden !p-0">
            {list.slice(0, 15).map((v) => (
              <Link key={v.to} to={v.to} className="row-tap flex items-center gap-3 px-4 py-3">
                <span lang="ja" className="font-jp max-w-[50%] shrink-0 text-lg">{v.word}</span>
                <span className="min-w-0 flex-1 truncate text-sm text-muted">{v.meaning}</span>
                {v.level && <LevelBadge level={v.level} />}
              </Link>
            ))}
          </Card>
        </>
      )}
      <div className="space-y-1 py-3 text-sm text-muted">
        <p>Gõ được tiếng Việt, tiếng Anh, romaji hoặc chữ Nhật. Ví dụ:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>từ đã chia: <span lang="ja" className="font-jp">食べました</span></li>
          <li>cả câu: <span lang="ja" className="font-jp">日本語を勉強する</span></li>
          <li>chữ chưa nhớ thì thay bằng dấu *: <span lang="ja" className="font-jp">*学</span></li>
        </ul>
        <p>{dict === 'ready' ? 'Có hơn 219.000 mục từ, tra được cả khi không có mạng.' : 'Khi không có mạng tra được 22.685 từ thông dụng. Tải thêm phần từ ít gặp trong Cài đặt.'}</p>
      </div>
    </div>
  );
}

function DictTab({ query }: { query: string }) {
  const [res, setRes] = useState<DictResult[] | null>(null);
  const [parts, setParts] = useState<DictResult[]>([]);
  const [more, setMore] = useState(false);
  const [partial, setPartial] = useState(false);
  const [round, setRound] = useState(0);
  useEffect(() => {
    void checkDict();
    void loadMain().catch(() => {}); // nạp trước để lần gõ đầu không phải đợi
  }, []);
  useEffect(() => {
    if (!query.trim()) return setRes(null);
    let alive = true;
    const t = setTimeout(async () => {
      const first = await searchDict(query);
      if (!alive) return;
      setRes(first);
      setMore(true);
      // Từ ít gặp tìm sau rồi xếp chung theo độ khớp.
      const rest = await searchDictExt(query).catch(() => null);
      if (!alive) return;
      const seen = new Set(first.map((r) => r.key));
      const all = [...first, ...(rest ?? []).filter((r) => !seen.has(r.key))].sort(byScore).slice(0, 100);
      // Không có mục nào khớp trọn chuỗi đang gõ thì có thể đó là một câu.
      const split = all[0]?.score < 1.5 ? [] : await splitSentence(query);
      if (!alive) return;
      setParts(split);
      setPartial(rest === null);
      setMore(false);
      setRes(all);
    }, 180);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [query, round]);

  if (!query.trim() || !res) return query.trim() ? <Loading /> : <DictStart />;
  const kanji = [...query].some(isKanji) && [...query].length <= 6;
  return (
    <>
      {kanji && <KanjiBreakdown word={query} className="!justify-start" />}
      {parts.length > 0 && (
        <>
          <p className="text-sm font-semibold">Các từ trong câu</p>
          <Card className="page-in divide-y divide-line overflow-hidden !p-0">
            {parts.map((r) => (
              <DictRow key={r.key} r={r} />
            ))}
          </Card>
        </>
      )}
      {(res.length > 0 || !parts.length) && (
        <p className="text-xs text-muted">
          {res.length ? `${res.length} kết quả` : more ? 'Đang tìm trong từ điển đầy đủ…' : partial ? 'Không có trong 22.685 từ thông dụng' : 'Không tìm thấy từ nào. Thử gõ ngắn hơn, hoặc gõ cách đọc bằng kana.'}
        </p>
      )}
      {res.length > 0 && (
        <Card className="page-in divide-y divide-line overflow-hidden !p-0">
          {res.map((r) => (
            <DictRow key={r.key} r={r} />
          ))}
        </Card>
      )}
      {partial && !more && (
        <Card className="space-y-3 text-sm">
          <p>Mới tìm trong từ thông dụng. Phần từ ít gặp chưa có trên máy, cần mạng để tải một lần.</p>
          <DictButton onDone={() => setRound((n) => n + 1)} />
        </Card>
      )}
    </>
  );
}
