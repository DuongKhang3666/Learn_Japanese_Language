import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useNavigationType, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Card, CloseButton, Collapse, CountUp, Header, Loading, PageTitle, Progress, Ring, SKILL_CLS, SpeakButton, TopicMark, primaryBtn, secondaryBtn } from '../components/ui';
import { Kana } from '../components/Kana';
import { Hanamaru } from '../components/Hanamaru';
import { Icon } from '../components/Icon';
import { Step as StepView } from '../components/Step';
import { Dock } from '../components/overlay';
import { LEVELS, loadMnemonics, type Level, type Mnemonics } from '../data/content';
import { db } from '../db';
import { completeLesson, doneIds, findLesson, itemHead, itemRoute, itemRow, itemTitle, kanaPath, lessonItems, levelPath, nextItem, type PathItem } from '../features/course/course';
import { buildSteps, clearProgress, loadProgress, saveProgress, type Step } from '../features/course/lesson';
import { deckItems, type StudyItem } from '../features/decks/decks';
import { loadEdits } from '../features/edits/edits';
import { kanjiMeaning, makeFinalGQ, makeGQ, wordMeaning, type Edits, type GQ } from '../features/quiz/questions';
import { shuffle } from '../features/quiz/quiz';
import { IntroBody, QuestionView, speakTextOf, type Result } from './Study';
import { speak } from '../lib/speech';
import { useSettings } from '../store/settings';

type Section = 'kana' | Level;
const SECTIONS: Section[] = ['kana', ...LEVELS];
const SECTION_INFO: Record<Section, { name: string; desc: string }> = {
  kana: { name: 'Bảng chữ cái', desc: 'Hiragana và Katakana, học trước tiên' },
  n5: { name: 'N5', desc: 'Nhập môn: chào hỏi, gia đình, giờ giấc, mua sắm' },
  n4: { name: 'N4', desc: 'Sơ cấp: sinh hoạt, đi lại, trường học, công việc' },
  n3: { name: 'N3', desc: 'Trung cấp: trao đổi các chủ đề quen thuộc' },
  n2: { name: 'N2', desc: 'Trung cao cấp: tin tức, công việc, bày tỏ ý kiến' },
  n1: { name: 'N1', desc: 'Cao cấp: bài viết dài, văn phong trang trọng' },
};

interface UnitData {
  /** Mã chủ đề, để tô màu. */
  topic?: string;
  key: string;
  no: number;
  title: string;
  items: PathItem[];
}

function unitsOf(items: PathItem[]): UnitData[] {
  const out: UnitData[] = [];
  let name: string | null = null;
  for (const p of items) {
    if (p.unit !== name) {
      name = p.unit;
      out.push({ key: p.id, no: out.length + 1, title: name.replace(/^Chương \d+ · /, ''), items: [] });
    }
    const u = out[out.length - 1];
    u.items.push(p);
    if (p.kind === 'vocab') u.topic ??= p.topic;
  }
  return out;
}

const lessonRange = (u: UnitData) => {
  const n = u.items.flatMap((p) => (p.kind === 'vocab' ? [p.lesson] : []));
  if (!n.length) return `${u.items.length} bài`;
  return n.length > 1 ? `Bài ${n[0]}–${n[n.length - 1]}` : `Bài ${n[0]}`;
};

/** Cấp và chương người học tự mở, để quay lại vẫn thấy đúng chỗ. Sang bài mới thì mở lại theo bài mới. */
let opened: { at?: string; section?: Section | null; unit?: string | null } = {};

/** Trang lộ trình: mỗi cấp một thẻ, trong thẻ là các chương, trong chương là đường nối từng bài. */
export default function Course() {
  const type = useNavigationType();
  const done = useLiveQuery(() => doneIds(), []);
  const words = useLiveQuery(async () => new Set((await db.cards.where('type').equals('word').primaryKeys()).map(String)), []);
  const [paths, setPaths] = useState<Partial<Record<Section, PathItem[]>>>({ kana: kanaPath() });
  const [next, setNext] = useState<PathItem | null | undefined>(undefined);
  const [, redraw] = useState(0);

  useEffect(() => {
    if (done) void nextItem(done).then(setNext);
  }, [done]);

  // Nạp cấp đang học trước để hiện ngay, các cấp còn lại nạp dần sau đó.
  const nextSection: Section | undefined = next ? (next.kind === 'kana' ? 'kana' : next.level) : undefined;
  useEffect(() => {
    if (next === undefined) return;
    let alive = true;
    void (async () => {
      const order = nextSection && nextSection !== 'kana' ? [nextSection, ...LEVELS.filter((l) => l !== nextSection)] : LEVELS;
      for (const lv of order) {
        const list = await levelPath(lv);
        if (!alive) return;
        setPaths((p) => ({ ...p, [lv]: list }));
      }
    })();
    return () => {
      alive = false;
    };
  }, [next === undefined, nextSection]); // eslint-disable-line react-hooks/exhaustive-deps

  const units = useMemo(() => new Map(SECTIONS.map((s) => [s, paths[s] ? unitsOf(paths[s]) : null])), [paths]);
  const ready = !!next && !!nextSection && !!units.get(nextSection);

  // Mở trang là thấy ngay chỗ đang học.
  useEffect(() => {
    if (!ready || type === 'POP') return;
    const el = document.querySelector('[data-next]');
    if (el && el.getBoundingClientRect().bottom > window.innerHeight - 90) el.scrollIntoView({ block: 'center' });
  }, [ready, type]);

  if (!done || !words || next === undefined)
    return (
      <div className="px-5 pt-20">
        <Loading />
      </div>
    );

  if (opened.at !== (next?.id ?? '')) opened = { at: next?.id ?? '' };
  const nextUnit = next && nextSection ? units.get(nextSection)?.find((u) => u.items.some((p) => p.id === next.id)) : undefined;
  const section = opened.section === undefined ? (nextSection ?? null) : opened.section;
  const unit = opened.unit === undefined ? (nextUnit?.key ?? null) : opened.unit;
  const open = (patch: Partial<typeof opened>) => {
    opened = { ...opened, ...patch };
    redraw((n) => n + 1);
  };

  return (
    <div className="pb-28">
      <PageTitle sub="Từ bảng chữ cái tới N1, mỗi chương một chủ đề.">Lộ trình học</PageTitle>
      <div className="space-y-3 px-5">
        {SECTIONS.map((s) => (
          <LevelCard
            key={s}
            section={s}
            items={paths[s] ?? null}
            units={units.get(s) ?? null}
            done={done}
            words={words}
            nextId={next?.id}
            nextUnit={nextUnit?.key}
            open={section === s}
            openUnit={unit}
            onToggle={() => open({ section: section === s ? null : s })}
            onUnit={(k) => open({ unit: unit === k ? null : k })}
          />
        ))}
      </div>
    </div>
  );
}

function LevelCard({ section, items, units, done, words, nextId, nextUnit, open, openUnit, onToggle, onUnit }: {
  section: Section;
  items: PathItem[] | null;
  units: UnitData[] | null;
  done: Set<string>;
  words: Set<string>;
  nextId?: string;
  nextUnit?: string;
  open: boolean;
  openUnit: string | null;
  onToggle: () => void;
  onUnit: (key: string) => void;
}) {
  const info = SECTION_INFO[section];
  const n = items?.filter((p) => done.has(p.id)).length ?? 0;
  const pct = items?.length ? Math.floor((n * 100) / items.length) : 0;
  const counts = useMemo(() => {
    if (!items) return 'Đang tải…';
    const of = (label: string, ...kinds: PathItem['kind'][]) => {
      const list = items.filter((p) => kinds.includes(p.kind));
      return list.length ? [`${list.filter((p) => done.has(p.id)).length}/${list.length} ${label}`] : [];
    };
    const all = items.flatMap((p) => (p.kind === 'vocab' ? p.words : []));
    const known = all.filter((w) => words.has(`word:${w.id}`)).length;
    return [...(all.length ? [`${known}/${all.length} từ`] : []), ...of('bài', 'kana', 'vocab', 'kanji'), ...of('ngữ pháp', 'grammar'), ...of('bài đọc, hội thoại', 'reading', 'dialogue')].join(' · ');
  }, [items, done, words]);
  return (
    <section className="overflow-clip rounded-[20px] border border-line bg-card">
      <button onClick={onToggle} aria-expanded={open} className="row-tap flex w-full items-center gap-3.5 p-4 text-left">
        <Ring value={items?.length ? n / items.length : 0} size={60} width={6} label={`Đã xong ${pct}%`}>
          <b className="text-sm tabular-nums">{pct}%</b>
        </Ring>
        <span className="min-w-0 flex-1">
          <span className="block text-lg leading-snug font-bold">{info.name}</span>
          <span className="block text-sm text-muted">{info.desc}</span>
          <span className="mt-0.5 block text-xs text-muted tabular-nums">{counts}</span>
        </span>
        <Icon name="down" className={`h-5 w-5 text-muted transition-transform duration-[220ms] ${open ? 'rotate-180' : ''}`} />
      </button>
      <Collapse open={open}>
        {units ? (
          <>
            {section !== 'kana' && <Legend />}
            {units.map((u) => (
              <Unit key={u.key} u={u} done={done} nextId={nextId} isNext={u.key === nextUnit} open={openUnit === u.key} onToggle={() => onUnit(u.key)} />
            ))}
          </>
        ) : (
          <div className="px-4 pb-4">
            <Loading rows={2} />
          </div>
        )}
      </Collapse>
    </section>
  );
}

/** Chú thích màu các chấm trên lộ trình. */
const Legend = () => (
  <div className="flex flex-wrap gap-x-3 gap-y-1 px-4 pb-3 text-xs text-muted" aria-hidden>
    {[
      ['bg-accent', 'Từ, kanji'],
      ['bg-warn', 'Ngữ pháp'],
      ['bg-plum', 'Đọc, nghe'],
      ['bg-good', 'Đã xong'],
    ].map(([c, label]) => (
      <span key={label} className="flex items-center gap-1.5">
        <i className={`h-2.5 w-2.5 rounded-full ${c}`} />
        {label}
      </span>
    ))}
  </div>
);

function Unit({ u, done, nextId, isNext, open, onToggle }: { u: UnitData; done: Set<string>; nextId?: string; isNext: boolean; open: boolean; onToggle: () => void }) {
  const n = u.items.filter((p) => done.has(p.id)).length;
  const all = n === u.items.length;
  return (
    <div className="border-t border-line">
      <button onClick={onToggle} aria-expanded={open} className="row-tap flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left">
        <span className="relative shrink-0">
          {u.topic ? (
            <TopicMark topic={u.topic} className={`h-11 w-11 rounded-[14px] text-2xl ${isNext ? 'ring-2 ring-tint ring-offset-2 ring-offset-card' : ''}`} />
          ) : (
            <span lang="ja" className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-accent-soft font-jp text-2xl text-accent" aria-hidden>
              {u.title.startsWith('Kata') ? 'ア' : 'あ'}
            </span>
          )}
          {all && (
            <span className="absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full bg-good text-card ring-2 ring-card">
              <Icon name="check" className="h-3 w-3" width={3.4} />
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">
            {u.topic ? `${u.no}. ` : ''}
            {u.title}
          </span>
          <span className={`block text-xs ${all ? 'text-good' : 'text-muted'}`}>
            {lessonRange(u)}, {all ? 'đã xong' : `xong ${n}/${u.items.length} mục`}
          </span>
        </span>
        <Icon name="down" className={`h-5 w-5 text-muted transition-transform duration-[220ms] ${open ? 'rotate-180' : ''}`} />
      </button>
      <Collapse open={open}>
        <div className="px-2 pb-3">
          {u.items.map((p) => (
            <PathRow key={p.id} p={p} done={done.has(p.id)} isNext={nextId === p.id} />
          ))}
        </div>
      </Collapse>
    </div>
  );
}

const DOT: Record<PathItem['kind'], { mark: string; cls: string }> = {
  kana: { mark: 'あ', cls: SKILL_CLS.word },
  vocab: { mark: '語', cls: SKILL_CLS.word },
  kanji: { mark: '字', cls: SKILL_CLS.word },
  grammar: { mark: '文', cls: SKILL_CLS.grammar },
  reading: { mark: '読', cls: SKILL_CLS.text },
  dialogue: { mark: '話', cls: SKILL_CLS.text },
};

function PathRow({ p, done, isNext }: { p: PathItem; done: boolean; isNext: boolean }) {
  const row = itemRow(p);
  return (
    <Link to={itemRoute(p)} data-done={done} data-next={isNext || undefined} className={`trail tap relative flex min-h-[60px] items-center gap-3 rounded-2xl px-2.5 py-2 ${isNext ? 'bg-accent-soft' : ''}`}>
      <span className={`relative z-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-jp text-lg ${done ? 'bg-good text-card' : isNext ? 'bg-accent text-on-accent ring-4 ring-accent/25' : DOT[p.kind].cls}`}>
        {done ? <Icon name="check" width={2.6} /> : <span lang="ja">{DOT[p.kind].mark}</span>}
      </span>
      <span className="min-w-0 flex-1">
        <span lang={row.jpTitle ? 'ja' : undefined} className={`block truncate ${row.jpTitle ? 'font-jp' : 'font-medium'} ${done ? 'text-muted' : ''}`}>
          {row.title}
        </span>
        <span lang={row.jpSub ? 'ja' : undefined} className={`block truncate text-sm text-muted ${row.jpSub ? 'font-jp' : ''}`}>
          {row.sub}
        </span>
      </span>
      {isNext && <span className="shrink-0 rounded-[10px] bg-accent px-2.5 py-1.5 text-[13px] font-semibold text-on-accent">Học tiếp</span>}
    </Link>
  );
}

type Phase = 'overview' | 'run' | 'result';

/**
 * Một bài học: xem trước → học 5 mục rồi kiểm tra ngay 5 mục đó → … → kiểm tra cuối bài bằng câu khó hơn.
 * Câu sai được hỏi lại một lần ở cuối vòng. Thoát giữa bài thì lần sau học tiếp được.
 */
export function LessonPage() {
  const { id = '' } = useParams();
  return <Lesson key={id} id={id} />;
}

function Lesson({ id }: { id: string }) {
  const navigate = useNavigate();
  const { autoSpeak } = useSettings();
  const [lesson, setLesson] = useState<PathItem | null | undefined>(undefined);
  const [pool, setPool] = useState<StudyItem[]>([]);
  const [mn, setMn] = useState<Mnemonics | null>(null);
  const [edits, setEdits] = useState<Edits>(new Map());
  const [phase, setPhase] = useState<Phase>('overview');
  const [steps, setSteps] = useState<Step[]>([]);
  const [pos, setPos] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [next, setNext] = useState<PathItem | null>(null);
  const [saved, setSaved] = useState(() => loadProgress(id));
  const [known, setKnown] = useState<ReadonlySet<string>>(new Set());
  const finishing = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const best = useLiveQuery(() => db.lessons.get(id), [id]);

  useEffect(() => {
    void findLesson(id).then(async (p) => {
      const deck = p && lessonItems(p)[0]?.deck;
      setPool(deck ? await deckItems(deck) : []);
      const rows = p ? await db.cards.bulkGet(lessonItems(p).map((it) => it.cardId)) : [];
      setKnown(new Set(rows.flatMap((r) => (r ? [r.id] : []))));
      setLesson(p);
    });
    void loadMnemonics().then(setMn).catch(() => {});
    void loadEdits().then(setEdits);
    return () => clearTimeout(timer.current);
  }, [id]);

  const items = useMemo(() => (lesson ? lessonItems(lesson) : []), [lesson]);
  const step = phase === 'run' ? steps[pos] : undefined;
  const item = step && items[step.i];

  // Câu hỏi của bước hiện tại; phương án nhiễu lấy từ bài và cả cấp.
  const q = useMemo<GQ | null>(() => {
    if (!step || !item || step.k === 'learn') return null;
    const near = [...items, ...shuffle(pool).slice(0, 40)];
    return step.k === 'final' ? makeFinalGQ(item, near, edits) : makeGQ(item, near, 'choice', edits);
  }, [step, item]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (step?.k === 'learn' && item && autoSpeak) void speak(speakTextOf(item));
    if (q?.prompt.audio) void speak(q.prompt.audio);
  }, [step, item, q, autoSpeak]);

  if (lesson === undefined)
    return (
      <div className="px-5 pt-16">
        <Loading />
      </div>
    );
  if (lesson === null || items.length === 0) return (
      <div className="p-10 text-center text-muted">
        Không tìm thấy bài học.
        <Link to="/course" className="mt-4 block font-semibold text-accent">
          Về lộ trình
        </Link>
      </div>
    );
  const title = itemTitle(lesson);
  const head = itemHead(lesson, known);

  const start = (onlyFinal: boolean) => {
    clearProgress();
    setSaved(null);
    setSteps(buildSteps(items.length, onlyFinal));
    setPos(0);
    setAnswers({});
    setResult(null);
    setPhase('run');
  };
  const resume = () => {
    if (!saved) return;
    setSteps(saved.steps);
    setPos(saved.pos);
    setAnswers(saved.answers);
    setResult(null);
    setPhase('run');
  };
  const close = () => {
    clearTimeout(timer.current);
    setResult(null);
    setSaved(loadProgress(id));
    setPhase('overview');
  };

  const advance = (list: Step[], at: number, ans: Record<string, boolean>) => {
    clearTimeout(timer.current);
    if (at + 1 < list.length) {
      setResult(null);
      setPos(at + 1);
      saveProgress({ id, steps: list, pos: at + 1, answers: ans });
    } else if (!finishing.current) {
      finishing.current = true; // giữ nguyên câu cuối trên màn hình trong lúc lưu
      void finish(ans).finally(() => (finishing.current = false));
    }
  };

  const onAnswer = (correct: boolean, picked: string) => {
    if (!step || !item || result) return;
    setResult({ correct, picked });
    let list = steps;
    let ans = answers;
    // Điểm của bài là lần trả lời đầu tiên ở vòng cuối.
    if (step.k === 'final' && !(item.cardId in ans)) ans = { ...ans, [item.cardId]: correct };
    if (!correct && !step.retry) {
      // Hỏi lại ở cuối vòng đang làm.
      let end = pos + 1;
      while (end < list.length && list[end].k === step.k) end++;
      list = [...list.slice(0, end), { ...step, retry: true }, ...list.slice(end)];
    }
    setSteps(list);
    setAnswers(ans);
    saveProgress({ id, steps: list, pos: Math.min(pos + 1, list.length - 1), answers: ans });
    if (q?.speak && autoSpeak && !q.prompt.audio) void speak(q.speak);
    if (correct) timer.current = setTimeout(() => advance(list, pos, ans), 900);
  };

  const finish = async (ans: Record<string, boolean>) => {
    const results = new Map(items.map((it) => [it.cardId, { item: it, correct: ans[it.cardId] ?? false }]));
    const right = [...results.values()].filter((r) => r.correct).length;
    await completeLesson(lesson.id, results, Math.floor((right * 100) / items.length));
    clearProgress();
    setSaved(null);
    setNext(await nextItem(await doneIds()));
    setResult(null);
    setPhase('result');
    window.scrollTo(0, 0);
  };

  if (phase === 'overview')
    return (
      <div className={`space-y-4 px-5 pt-3 ${saved ? 'pb-48' : 'pb-32'}`}>
        <Header title={head.where} onBack={() => navigate(-1)} />
        <div>
          {head.topic && <TopicMark topic={head.topic} className="mb-2 h-14 w-14 rounded-2xl text-3xl" />}
          <h2 className="text-2xl font-bold">{head.title}</h2>
          <p className="font-semibold text-accent">{head.sub.replace(', có kiểm tra cuối bài', '')}</p>
          <p className="mt-1 text-sm text-muted">Xem từng thẻ, nghe phát âm, luyện 5 mục một lần rồi kiểm tra. Kết quả được đưa vào lịch ôn tập.</p>
        </div>
        {best && <p className="text-sm text-good">Đã học · điểm cao nhất {best.bestScore}</p>}
        <Card className="divide-y divide-line !p-0">
          {items.map((it, i) => (
            <div key={it.cardId} className="flex items-center gap-3 px-4 py-2.5">
              <span className="w-5 shrink-0 text-xs text-muted tabular-nums">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-jp text-xl">{it.kind === 'kana' ? it.kana.char : it.kind === 'word' ? it.word.w : it.kind === 'kanji' ? it.kanji.c : ''}</span>
                  {it.kind === 'word' && <Kana w={it.word.w} r={it.word.r} p={it.word.p} className="text-sm" />}
                  {it.kind === 'kanji' && <span className="text-sm font-semibold text-accent">{it.kanji.hv}</span>}
                </div>
                <div className="text-sm">{it.kind === 'kana' ? it.kana.romaji : it.kind === 'word' ? wordMeaning(it.word, edits) : it.kind === 'kanji' ? kanjiMeaning(it.kanji, edits) : ''}</div>
              </div>
              {known.has(it.cardId) && <Icon name="check" className="h-5 w-5 text-good" width={2.4} />}
              <SpeakButton text={speakTextOf(it)} />
            </div>
          ))}
        </Card>
        <Dock>
          <div className="space-y-3">
            {saved ? (
              <>
                <button className={primaryBtn} onClick={resume}>
                  Học tiếp bài đang dở ({Math.round((saved.pos / saved.steps.length) * 100)}%)
                </button>
                <button className={secondaryBtn} onClick={() => start(false)}>
                  Học lại từ đầu
                </button>
              </>
            ) : (
              <div className="flex gap-3">
                <button className={`${secondaryBtn} flex-1 !px-2`} onClick={() => start(true)}>
                  Kiểm tra luôn
                </button>
                <button className={`${primaryBtn} flex-1 !px-2`} onClick={() => start(false)}>
                  Bắt đầu học
                </button>
              </div>
            )}
          </div>
        </Dock>
      </div>
    );

  if (phase === 'run' && step && item) {
    const label = step.k === 'learn' ? 'Từ mới' : step.k === 'quiz' ? 'Luyện tập' : 'Kiểm tra cuối bài';
    return (
      <div className={`flex min-h-dvh flex-col px-5 pt-3 ${step.k === 'learn' ? '' : 'pb-6'}`}>
        <div className="flex items-center gap-2">
          <CloseButton onClick={close} label="Thoát, lưu chỗ đang học" />
          <Progress value={(pos + (result?.correct ? 1 : 0)) / steps.length} className="h-3" />
          <span className="shrink-0 text-sm font-semibold text-muted tabular-nums">
            {pos + 1}/{steps.length}
          </span>
        </div>
        <p className="mt-2 text-center text-sm font-medium text-muted">{step.retry ? 'Hỏi lại câu sai' : lesson.kind !== 'vocab' && step.k === 'learn' ? 'Chữ mới' : label}</p>
        <StepView order={pos} className="flex-1">
          {step.k === 'learn' ? (
            <Card className="mt-3 mb-5 flex flex-col items-center text-center">
              <IntroBody item={item} mn={mn} edits={edits} />
            </Card>
          ) : (
            q && <QuestionView q={q} result={result} onAnswer={onAnswer} onNext={() => advance(steps, pos, answers)} />
          )}
        </StepView>
        {step.k === 'learn' && (
          <div className="sticky bottom-0 z-6 -mx-5 flex gap-3 bg-linear-to-t from-paper from-80% to-transparent px-5 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            <button className={`${secondaryBtn} flex-1 !px-2`} disabled={steps[pos - 1]?.k !== 'learn'} onClick={() => setPos(pos - 1)}>
              Trước
            </button>
            <button className={`${primaryBtn} flex-1 !px-2`} onClick={() => advance(steps, pos, answers)}>
              {steps[pos + 1]?.k === 'learn' ? 'Tiếp' : 'Luyện tập'}
            </button>
          </div>
        )}
      </div>
    );
  }

  const right = items.filter((it) => answers[it.cardId]).length;
  const wrong = items.filter((it) => !answers[it.cardId]);
  const score = Math.floor((right * 100) / items.length);
  return (
    <div className="page-in space-y-5 px-5 pt-8 pb-10">
      <div className="text-center">
        {score >= 50 && <Hanamaru kind={score >= 80 ? 'flower' : 'circle'} className="mb-4 h-40 w-40" />}
        <div className="font-jp text-3xl" lang="ja">{score >= 80 ? 'よくできました' : 'もう少し！'}</div>
        <p className="mt-2 text-muted">Đã xong {title}</p>
        <p className="mt-4 text-5xl font-bold tabular-nums">
          <CountUp value={right} />
          <span className="text-2xl text-muted">/{items.length}</span>
        </p>
        <p className="mt-1 text-sm text-muted">câu cuối bài đúng ngay lần đầu</p>
      </div>
      {wrong.length > 0 && (
        <Card>
          <h2 className="text-sm font-semibold">Sẽ được ôn lại sớm</h2>
          <ul className="mt-2 space-y-1.5">
            {wrong.map((it) => (
              <li key={it.cardId} className="flex items-baseline gap-2 text-sm">
                <span className="font-jp text-lg">{it.kind === 'kana' ? it.kana.char : it.kind === 'word' ? it.word.w : it.kind === 'kanji' ? it.kanji.c : ''}</span>
                <span className="min-w-0 flex-1 text-muted">{it.kind === 'kana' ? it.kana.romaji : it.kind === 'word' ? wordMeaning(it.word, edits) : it.kind === 'kanji' ? kanjiMeaning(it.kanji, edits) : ''}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <p className="text-center text-sm text-muted">Tất cả đã vào lịch ôn tập.</p>
      {next && (
        <Link to={itemRoute(next)} replace className={`block ${primaryBtn}`}>
          Tiếp theo: {itemTitle(next)}
        </Link>
      )}
      <button className={secondaryBtn} onClick={() => navigate('/course')}>
        Về lộ trình
      </button>
    </div>
  );
}
