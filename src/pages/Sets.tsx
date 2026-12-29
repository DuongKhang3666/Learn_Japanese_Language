import { Kana } from '../components/Kana';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Drill } from '../components/Drill';
import { Fold, Folds } from '../components/Folds';
import { Icon } from '../components/Icon';
import { Dock } from '../components/overlay';
import { SentAnswer, SentenceQuestion } from '../components/practice/Sentence';
import { Card, CheckDot, DrawnIcon, Header, LevelTabs, Loading, Progress, SectionTitle, primaryBtn, TopicMark } from '../components/ui';
import { LEVELS, type Level } from '../data/content';
import type { StudyItem } from '../features/decks/decks';
import { loadEdits } from '../features/edits/edits';
import { kanaItems } from '../features/practice/pool';
import { makeGQ, type Edits, type GQ } from '../features/quiz/questions';
import { sentQs, TOOLS, wordQs, type SentQ } from '../features/sets/build';
import { BY_LABEL, byOptions, groupItems, learnedItems, nextSet, PASS, pickItems, saveScore, scoreId, setItems, setsOfGroup, type SetBy, type SetGroup, type SetItem, type Tool } from '../features/sets/sets';
import { useJustDone, useLevel, useScores } from '../features/sets/useScores';
import { speak } from '../lib/speech';
import { QuestionView } from './Study';

const isTool = (t: string | undefined): t is Tool => !!t && t in TOOLS;
const modeOf = (tool: Tool) => {
  const m = localStorage.getItem(`nihongo.mode.${tool}`);
  const ms = TOOLS[tool].modes;
  return ms.some(([id]) => id === m) ? m! : ms[0][0];
};
const path = (tool: Tool, ...rest: (string | number)[]) => ['/sets', tool, ...rest].join('/');
const unitOf = (tool: Tool) => (tool === 'quiz' ? 'từ' : 'câu');

function useGroups(tool: Tool, level: Level, want?: SetBy) {
  const [items, setItemsState] = useState<{ key: string; list: SetItem[] } | null>(null);
  const key = tool + level;
  useEffect(() => {
    let alive = true;
    void setItems(tool, level).then((list) => alive && setItemsState({ key, list }));
    return () => {
      alive = false;
    };
  }, [tool, level, key]);
  const list = items?.key === key ? items.list : null;
  const options = useMemo(() => (list ? byOptions(tool, list) : []), [tool, list]);
  const by = want && options.includes(want) ? want : options[0];
  const groups = useMemo(() => (list && by ? groupItems(list, by) : null), [list, by]);
  return { list, options, by, groups };
}

function GroupMark({ g }: { g: SetGroup }) {
  if (g.by === 'T') return <TopicMark topic={g.key} />;
  if (g.by === 'U') return <TopicMark topic={g.items[0].word?.t ?? 'z'} char={g.char} />;
  const n = [...g.char].length;
  return (
    <span lang="ja" aria-hidden className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-accent-soft font-jp text-accent ${n === 1 ? 'text-2xl' : n === 2 ? 'text-base' : 'text-xs'}`}>
      {g.char}
    </span>
  );
}

// ---------- Chọn cấp, dạng bài, nhóm ----------

export function SetHub({ tool: fixed }: { tool?: Tool }) {
  const params = useParams();
  const tool = fixed ?? params.tool;
  return isTool(tool) ? <Hub key={tool} tool={tool} /> : <p className="p-10 text-center text-muted">Không có phần này.</p>;
}

function Hub({ tool }: { tool: Tool }) {
  const navigate = useNavigate();
  const info = TOOLS[tool];
  const [level, setLevel] = useLevel();
  const [mode, setMode] = useState(() => modeOf(tool));
  const { list, options } = useGroups(tool, level);
  const scores = useScores(`${tool}:${level}-`);
  const row = 'row-tap flex w-full items-center gap-3 px-4 py-3 text-left';
  return (
    <div className="space-y-4 px-5 pt-3 pb-28">
      <Header title={info.title} onBack={() => navigate(-1)} />
      <p className="text-sm text-muted">
        {info.intro} App nhớ điểm cao nhất, từ {PASS}% là đạt.
      </p>
      <LevelTabs<Level> value={level} options={LEVELS.map((lv) => ({ value: lv, label: lv.toUpperCase() }))} onChange={setLevel} />
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Dạng bài">
          {info.modes.map(([id, name]) => (
            <button
              key={id}
              aria-pressed={id === mode}
              className="chip tap"
              onClick={() => {
                localStorage.setItem(`nihongo.mode.${tool}`, id);
                setMode(id);
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <p key={mode} className="page-in text-sm text-muted">
          {info.modes.find(([id]) => id === mode)?.[2]}
        </p>
      </div>
      <Card className="divide-y divide-line overflow-hidden !p-0">
        <Quick to={path(tool, level, 'q', 'mix', 1)} icon="target" title="Làm nhanh 10 câu" sub={`Trộn mọi nhóm của ${level.toUpperCase()}`} cls={row} />
        <Quick to={path(tool, 'learned', 'q', 'learned', 1)} icon="repeat" title={tool === 'gram' ? 'Ngữ pháp đã học' : tool === 'quiz' ? 'Từ đã học' : 'Câu của từ đã học'} sub="Lấy từ những gì đã vào lịch ôn" cls={row} />
        {tool === 'quiz' && <Quick to={path(tool, 'kana', 'q', 'kana', 1)} icon="grid" title="Bảng chữ" sub="Hiragana và Katakana" cls={row} />}
      </Card>
      <SectionTitle>Bài theo nhóm</SectionTitle>
      {!list && <Loading rows={3} />}
      {list && (
        <Folds key={level} id={`${tool}.${level}`}>
          {options.map((by) => {
            const groups = groupItems(list, by);
            return (
              <Fold key={by} id={by} title={BY_LABEL[by]} right={`${groups.length} nhóm`} flush>
                {groups.map((g) => (
                  <GroupRow key={g.key} tool={tool} level={level} g={g} scores={scores} cls={row} />
                ))}
              </Fold>
            );
          })}
        </Folds>
      )}
    </div>
  );
}

const Quick = ({ to, icon, title, sub, cls }: { to: string; icon: 'target' | 'repeat' | 'grid'; title: string; sub: string; cls: string }) => (
  <Link to={to} className={cls}>
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-warn-soft text-warn">
      <Icon name={icon} />
    </span>
    <span className="min-w-0 flex-1">
      <span className="block font-semibold">{title}</span>
      <span className="block text-sm text-muted">{sub}</span>
    </span>
    <Icon name="next" className="h-4 w-4 text-muted" />
  </Link>
);

function GroupRow({ tool, level, g, scores, cls }: { tool: Tool; level: Level; g: SetGroup; scores?: Map<string, number>; cls: string }) {
  const total = setsOfGroup(tool, g).length;
  let passed = 0;
  for (let i = 1; i <= total; i++) if ((scores?.get(scoreId(tool, level, g.by, g.key, i)) ?? -1) >= PASS) passed++;
  return (
    <Link to={path(tool, level, g.by, g.key)} className={cls}>
      <GroupMark g={g} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{g.label}</span>
        <span className="block text-sm text-muted">{passed ? `Đạt ${passed}/${total} bài` : `${total} bài`}</span>
        {passed > 0 && passed < total && <Progress value={passed / total} tone="good" className="mt-1 h-1.5" />}
      </span>
      {passed === total ? <CheckDot done /> : <Icon name="next" className="h-4 w-4 text-muted" />}
    </Link>
  );
}

// ---------- Các bài của một nhóm ----------

export function SetList() {
  const { tool, lv, by, key } = useParams();
  const navigate = useNavigate();
  const ok = isTool(tool) && LEVELS.includes(lv as Level);
  const { groups } = useGroups((ok ? tool : 'quiz') as Tool, (ok ? lv : 'n5') as Level, by as SetBy);
  const scores = useScores(`${tool}:${lv}-${by}${key}-`);
  if (!ok) return <p className="p-10 text-center text-muted">Không có nhóm này.</p>;
  const g = groups?.find((x) => x.key === key);
  if (!groups || !scores)
    return (
      <div className="px-5 pt-16">
        <Loading rows={3} />
      </div>
    );
  if (!g) return <p className="p-10 text-center text-muted">Không có nhóm này.</p>;
  const sets = setsOfGroup(tool, g);
  const list = sets.map((_, i) => scores.get(scoreId(tool, lv!, g.by, g.key, i + 1)) ?? -1);
  const next = nextSet(list);
  const mode = TOOLS[tool].modes.find(([id]) => id === modeOf(tool))!;
  const passed = list.filter((s) => s >= PASS).length;
  return (
    <div className="space-y-4 px-5 pt-3 pb-32">
      <Header title={g.label} onBack={() => navigate(-1)} right={`${passed}/${sets.length}`} />
      <Card className="flex items-center gap-3">
        <GroupMark g={g} />
        <div className="min-w-0 flex-1">
          <div className="font-semibold">
            {TOOLS[tool].title} {lv!.toUpperCase()}
          </div>
          <div className="text-sm text-muted">Dạng bài: {mode[1]}</div>
          <Progress value={passed / sets.length} tone="good" className="mt-2 h-2" label="Số bài đã đạt" />
        </div>
      </Card>
      <div className="grid grid-cols-4 gap-2.5">
        {sets.map((s, i) => (
          <Tile key={i} id={scoreId(tool, lv!, g.by, g.key, i + 1)} no={i + 1} score={list[i]} next={i + 1 === next} count={`${s.length} ${unitOf(tool)}`} to={path(tool, lv!, g.by, g.key, i + 1)} />
        ))}
      </div>
      <p className="text-sm text-muted">Từ {PASS}% là đạt. Bài đầu là những {unitOf(tool)} gặp sớm trên lộ trình.</p>
      <Dock>
        <Link to={path(tool, lv!, g.by, g.key, next)} className={primaryBtn}>
          Làm bài {next}
        </Link>
      </Dock>
    </div>
  );
}

export function Tile({ id, no, score, next, count, to }: { id: string; no: number; score: number; next: boolean; count: string; to: string }) {
  const done = score >= PASS;
  const just = useJustDone(id, done);
  return (
    <Link to={to} className={`set-tile tap ${just ? 'bump' : ''}`} data-state={done ? 'done' : next ? 'next' : ''} aria-label={`Bài ${no}, ${count}, ${score < 0 ? 'chưa làm' : `cao nhất ${score}%`}`}>
      {done && <DrawnIcon kind="check" className="absolute top-1.5 right-1.5 h-4 w-4 text-good" width={3.2} />}
      <span className="text-lg font-bold tabular-nums">{no}</span>
      <span className={`text-xs ${done ? 'text-good' : 'text-muted'}`}>{score < 0 ? count : `${score}%`}</span>
    </Link>
  );
}

// ---------- Làm bài ----------

/** Sang bài khác thì dựng lại từ đầu. */
export function SetRunner() {
  const { tool, lv, by, key, no } = useParams();
  if (!isTool(tool)) return <p className="p-10 text-center text-muted">Không có phần này.</p>;
  return <Runner key={`${lv}${by}${key}${no}`} tool={tool} lv={lv!} by={by!} k={key!} no={Number(no)} />;
}

interface Loaded {
  sets: SetItem[][];
  pool: SetItem[];
  edits: Edits;
}

function Runner({ tool, lv, by, k, no }: { tool: Tool; lv: string; by: string; k: string; no: number }) {
  const navigate = useNavigate();
  const [data, setData] = useState<Loaded | null>(null);
  const quick = by === 'q';
  const mode = modeOf(tool);
  useEffect(() => {
    void (async () => {
      const edits = await loadEdits();
      if (lv === 'kana') return setData({ sets: [], pool: [], edits });
      if (lv === 'learned') {
        const mine = await learnedItems(tool);
        // Mới học vài từ thì mượn thêm N5 làm phương án nhiễu.
        return setData({ sets: [], pool: mine, edits });
      }
      const pool = await setItems(tool, lv as Level);
      const g = quick ? null : groupItems(pool, by as SetBy).find((x) => x.key === k);
      setData({ sets: g ? setsOfGroup(tool, g) : [], pool, edits });
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [filler, setFiller] = useState<SetItem[] | null>(lv === 'learned' ? null : []);
  useEffect(() => {
    if (!filler) void setItems(tool, 'n5').then(setFiller);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data || !filler)
    return (
      <div className="px-5 pt-16">
        <Loading rows={3} />
      </div>
    );
  const { sets, edits } = data;
  const pool = [...data.pool, ...filler];
  const pick = () => (quick ? pickItems(data.pool) : (sets[no - 1] ?? []));
  const common = {
    title: quick ? TOOLS[tool].title : `${TOOLS[tool].title}, bài ${no}`,
    onDone: (percent: number) => {
      if (!quick) void saveScore(scoreId(tool, lv, by as SetBy, k, no), percent);
    },
    next: no < sets.length ? { label: `Bài ${no + 1}`, go: () => navigate(path(tool, lv, by, k, no + 1), { replace: true }) } : undefined,
    empty: lv === 'learned' ? 'Chưa có gì trong lịch ôn. Hãy học vài bài trên lộ trình trước.' : 'Không có bài này.',
  };

  if (tool === 'quiz') {
    const kana = lv === 'kana' ? kanaItems() : null;
    const make = (): { q: GQ; study?: StudyItem; it?: SetItem }[] => (kana ? pickAny(kana).map((study) => ({ study, q: makeGQ(study, kana, 'choice', edits) })) : wordQs(mode, pick(), pool, edits));
    return (
      <Drill
        {...common}
        make={make}
        selfNext
        again={(x) => (x.study ? { ...x, q: makeGQ(x.study, kana!, 'choice', edits) } : wordQs(mode, [x.it!], pool, edits)[0])}
        view={(x, v) => <VocabQuestion q={x.q} v={v} />}
        review={(x) => (
          <div>
            <p lang="ja" className="font-jp text-xl">{x.q.reveal.main}</p>
            {x.q.reveal.word?.p && <Kana w={x.q.reveal.word.w} r={x.q.reveal.word.r} p={x.q.reveal.word.p} />}
            <p className="text-sm text-muted">{x.q.reveal.detail}</p>
          </div>
        )}
      />
    );
  }
  return <Drill<SentQ> {...common} make={() => sentQs(tool, mode, pick(), pool)} view={(q, v) => <SentenceQuestion q={q} v={v} />} review={(q) => <SentAnswer q={q} />} />;
}

const pickAny = <T,>(l: T[]) => [...l].sort(() => Math.random() - 0.5).slice(0, 10);

/** Câu hỏi từ vựng, dùng lại màn hình câu hỏi của phần học. Đúng thì tự sang câu. */
function VocabQuestion({ q, v }: { q: GQ; v: { score: number | null; onScore: (s: number) => void; next: () => void } }) {
  const [picked, setPicked] = useState('');
  useEffect(() => {
    if (q.prompt.audio) void speak(q.prompt.audio);
  }, [q]);
  useEffect(() => {
    if (v.score !== 1) return;
    const t = setTimeout(v.next, 900);
    return () => clearTimeout(t);
  }, [v.score]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <QuestionView
      q={q}
      result={v.score === null ? null : { correct: v.score === 1, picked }}
      onAnswer={(ok, p) => {
        setPicked(p);
        if (q.speak) void speak(q.speak);
        v.onScore(ok ? 1 : 0);
      }}
      onNext={v.next}
    />
  );
}
