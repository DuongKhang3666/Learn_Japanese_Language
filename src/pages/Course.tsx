import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Card, PageTitle, SpeakButton, primaryBtn, secondaryBtn } from '../components/ui';
import { LEVELS, loadMnemonics, type Level, type Mnemonics } from '../data/content';
import { db } from '../db';
import { completeLesson, doneIds, findLesson, itemRoute, itemTitle, kanaPath, lessonItems, levelPath, nextItem, type PathItem } from '../features/course/course';
import { deckItems, type StudyItem } from '../features/decks/decks';
import { loadEdits } from '../features/edits/edits';
import { makeGQ, wordMeaning, kanjiMeaning, type Edits, type GQ } from '../features/quiz/questions';
import { shuffle } from '../features/quiz/quiz';
import { IntroBody, QuestionView, speakTextOf, type Result } from './Study';
import { speak } from '../lib/speech';
import { useSettings } from '../store/settings';

type Tab = 'kana' | Level;

/** Trang lộ trình: các bài theo thứ tự, đánh dấu bài đã xong, nút học tiếp. */
export default function Course() {
  const done = useLiveQuery(() => doneIds(), []);
  const [tab, setTab] = useState<Tab | null>(null);
  const [items, setItems] = useState<PathItem[] | null>(null);
  const [next, setNext] = useState<PathItem | null | undefined>(undefined);

  useEffect(() => {
    if (!done) return;
    void nextItem(done).then((n) => {
      setNext(n);
      setTab((t) => t ?? (n ? (n.kind === 'kana' ? 'kana' : n.level) : 'kana'));
    });
  }, [done]);

  useEffect(() => {
    if (!tab) return;
    setItems(null);
    if (tab === 'kana') setItems(kanaPath());
    else void levelPath(tab).then(setItems);
  }, [tab]);

  const count = items ? items.filter((p) => done?.has(p.id)).length : 0;

  return (
    <div className="pb-28">
      <PageTitle sub="Bảng chữ → N5 → N1. Bài ngữ pháp, kanji và bài đọc xen giữa các bài từ vựng.">Lộ trình</PageTitle>
      <div className="space-y-4 px-5">
        {next && (
          <Link to={itemRoute(next)} className="block rounded-2xl bg-accent px-5 py-4 text-white shadow-sm active:scale-[0.98]">
            <div className="text-xs opacity-80">Học tiếp</div>
            <div className="text-lg font-semibold">{itemTitle(next)}</div>
          </Link>
        )}
        <div className="flex gap-1.5 overflow-x-auto">
          {(['kana', ...LEVELS] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`shrink-0 rounded-lg border px-3 py-1.5 text-sm font-semibold ${t === tab ? 'border-accent bg-accent text-white' : 'border-line bg-card text-muted'}`}
            >
              {t === 'kana' ? 'Bảng chữ' : t.toUpperCase()}
            </button>
          ))}
        </div>
        {items && (
          <p className="text-sm text-muted">
            Đã xong {count}/{items.length} mục
          </p>
        )}
        {!items && <p className="py-10 text-center text-muted">Đang tải…</p>}
        <div className="space-y-2">
          {items?.map((p) => <PathRow key={p.id} p={p} done={!!done?.has(p.id)} isNext={next?.id === p.id} />)}
        </div>
      </div>
    </div>
  );
}

const ICON: Record<PathItem['kind'], string> = { kana: 'あ', vocab: '語', kanji: '字', grammar: '文', reading: '読' };

function PathRow({ p, done, isNext }: { p: PathItem; done: boolean; isNext: boolean }) {
  const sub =
    p.kind === 'kana'
      ? p.sub
      : p.kind === 'vocab'
        ? p.words.map((w) => w.w).slice(0, 6).join('・')
        : p.kind === 'kanji'
          ? p.kanji.map((k) => k.c).join(' ')
          : p.kind === 'grammar'
            ? (p.grammar.vi ?? p.grammar.en)
            : p.reading.titleVi;
  return (
    <Link
      to={itemRoute(p)}
      className={`flex items-center gap-3 rounded-2xl border px-3 py-3 ${isNext ? 'border-accent bg-accent-soft/40' : 'border-line bg-card'} ${p.kind === 'vocab' || p.kind === 'kana' ? '' : 'ml-4'}`}
    >
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-jp text-lg ${done ? 'bg-good text-white' : 'bg-line/70 text-ink'}`}>
        {done ? '✓' : ICON[p.kind]}
      </span>
      <div className="min-w-0 flex-1">
        <div className="font-semibold">{itemTitle(p)}</div>
        <div className="truncate font-jp text-sm text-muted">{sub}</div>
      </div>
    </Link>
  );
}

type Phase = 'overview' | 'learn' | 'quiz' | 'result';

/** Một bài học: xem trước → học từng thẻ → kiểm tra cuối bài (câu sai được hỏi lại một lần). */
export function LessonPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { autoSpeak } = useSettings();
  const [lesson, setLesson] = useState<PathItem | null | undefined>(undefined);
  const [pool, setPool] = useState<StudyItem[]>([]);
  const [mn, setMn] = useState<Mnemonics | null>(null);
  const [edits, setEdits] = useState<Edits>(new Map());
  const [phase, setPhase] = useState<Phase>('overview');
  const [li, setLi] = useState(0);
  const [questions, setQuestionsState] = useState<{ item: StudyItem; q: GQ }[]>([]);
  const qsRef = useRef<{ item: StudyItem; q: GQ }[]>([]);
  const setQuestions = (list: { item: StudyItem; q: GQ }[]) => {
    qsRef.current = list;
    setQuestionsState(list);
  };
  const [qi, setQi] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [results] = useState(() => new Map<string, { item: StudyItem; correct: boolean }>());
  const [retried] = useState(() => new Set<string>());
  const [next, setNext] = useState<PathItem | null>(null);
  const best = useLiveQuery(() => (id ? db.lessons.get(id) : undefined), [id]);

  useEffect(() => {
    void findLesson(id ?? '').then(async (p) => {
      setLesson(p);
      if (!p) return;
      const deck = lessonItems(p)[0]?.deck;
      setPool(deck ? await deckItems(deck) : []);
    });
    void loadMnemonics().then(setMn).catch(() => {});
    void loadEdits().then(setEdits);
  }, [id]);

  const items = useMemo(() => (lesson ? lessonItems(lesson) : []), [lesson]);

  useEffect(() => {
    if (phase === 'learn' && autoSpeak && items[li]) void speak(speakTextOf(items[li]));
  }, [phase, li, items, autoSpeak]);

  if (lesson === undefined) return <p className="p-10 text-center text-muted">Đang tải…</p>;
  if (lesson === null || items.length === 0) return <p className="p-10 text-center text-muted">Không tìm thấy bài học.</p>;

  // Câu hỏi trắc nghiệm; phương án nhiễu lấy từ bài và cả cấp.
  const ask = (item: StudyItem) => ({ item, q: makeGQ(item, [...items, ...shuffle(pool).slice(0, 40)], 'choice', edits) });
  const startQuiz = () => {
    results.clear();
    retried.clear();
    setQuestions(shuffle(items).map(ask));
    setQi(0);
    setResult(null);
    setPhase('quiz');
  };

  const onAnswer = (correct: boolean, picked: string) => {
    const cur = questions[qi];
    setResult({ correct, picked });
    if (!results.has(cur.item.cardId)) results.set(cur.item.cardId, { item: cur.item, correct });
    if (cur.q.speak && autoSpeak) void speak(cur.q.speak);
    if (!correct && !retried.has(cur.item.cardId)) {
      retried.add(cur.item.cardId);
      setQuestions([...qsRef.current, ask(cur.item)]);
    }
    if (correct) setTimeout(() => goNext(), 900);
  };

  const goNext = () => {
    setResult(null);
    if (qi + 1 < qsRef.current.length) setQi(qi + 1);
    else void finish();
  };

  const finish = async () => {
    const correct = [...results.values()].filter((r) => r.correct).length;
    const score = Math.floor((correct * 100) / items.length);
    await completeLesson(lesson.id, results, score);
    setNext(await nextItem(await doneIds()));
    setPhase('result');
  };

  const title = itemTitle(lesson);

  if (phase === 'overview')
    return (
      <div className="space-y-4 px-5 pt-4 pb-28">
        <button onClick={() => navigate(-1)} className="flex h-10 w-10 items-center justify-center rounded-full text-2xl text-muted" aria-label="Quay lại">
          ‹
        </button>
        <h1 className="text-2xl font-bold">{title}</h1>
        {best && <p className="text-sm text-good">Đã học · điểm cao nhất {best.bestScore}</p>}
        <Card className="divide-y divide-line p-0">
          {items.map((it) => (
            <div key={it.cardId} className="flex items-center gap-3 px-4 py-2.5">
              <span className="w-24 shrink-0 font-jp text-xl">{it.kind === 'kana' ? it.kana.char : it.kind === 'word' ? it.word.w : it.kind === 'kanji' ? it.kanji.c : ''}</span>
              <span className="min-w-0 flex-1 truncate text-sm text-muted">
                {it.kind === 'kana' ? it.kana.romaji : it.kind === 'word' ? `${it.word.r !== it.word.w ? it.word.r + ' · ' : ''}${wordMeaning(it.word, edits)}` : it.kind === 'kanji' ? `${it.kanji.hv} · ${kanjiMeaning(it.kanji, edits)}` : ''}
              </span>
              <SpeakButton text={speakTextOf(it)} className="h-9 w-9" />
            </div>
          ))}
        </Card>
        <button className={primaryBtn} onClick={() => (setLi(0), setPhase('learn'))}>
          Học {items.length} mục
        </button>
        <button className={secondaryBtn} onClick={startQuiz}>
          Làm bài kiểm tra luôn
        </button>
      </div>
    );

  if (phase === 'learn') {
    const last = li + 1 >= items.length;
    return (
      <div className="flex min-h-dvh flex-col px-5 pt-4 pb-6">
        <Top title={title} value={(li + 1) / items.length} label={`${li + 1}/${items.length}`} onClose={() => setPhase('overview')} />
        <div className="pop-in flex flex-1 flex-col items-center justify-center py-6 text-center" key={li}>
          <IntroBody item={items[li]} mn={mn} edits={edits} />
          <SpeakButton text={speakTextOf(items[li])} className="mt-5" />
        </div>
        <div className="flex gap-2">
          <button className={`${secondaryBtn} flex-1`} disabled={li === 0} onClick={() => setLi(li - 1)}>
            Trước
          </button>
          <button className={`${primaryBtn} flex-[2]`} onClick={() => (last ? startQuiz() : setLi(li + 1))}>
            {last ? 'Làm bài kiểm tra' : 'Tiếp'}
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'quiz') {
    const cur = questions[qi];
    return (
      <div className="flex min-h-dvh flex-col px-5 pt-4 pb-6">
        <Top title={`Kiểm tra · ${title}`} value={qi / questions.length} label={`${qi + 1}/${questions.length}`} onClose={() => setPhase('overview')} />
        <QuestionView key={qi} q={cur.q} result={result} onAnswer={onAnswer} onNext={goNext} />
      </div>
    );
  }

  const correct = [...results.values()].filter((r) => r.correct).length;
  const score = Math.floor((correct * 100) / items.length);
  const wrong = [...results.values()].filter((r) => !r.correct);
  return (
    <div className="space-y-4 px-5 pt-10 pb-28 text-center">
      <div className="font-jp text-5xl text-accent">{score >= 80 ? 'よくできました' : 'がんばって'}</div>
      <p className="text-muted">Xong bài {title}</p>
      <div className="text-5xl font-bold tabular-nums">{score}</div>
      <p className="text-sm text-muted">
        Đúng ngay lần đầu {correct}/{items.length}. Các mục đã vào lịch ôn tập{wrong.length ? `; ${wrong.length} mục sai sẽ được hỏi lại sớm` : ''}.
      </p>
      {next && (
        <Link to={itemRoute(next)} replace className={`block ${primaryBtn}`}>
          Học tiếp: {itemTitle(next)}
        </Link>
      )}
      <button className={secondaryBtn} onClick={() => navigate('/course')}>
        Về lộ trình
      </button>
    </div>
  );
}

function Top({ title, value, label, onClose }: { title: string; value: number; label: string; onClose: () => void }) {
  return (
    <div>
      <div className="flex items-center gap-2">
        <button onClick={onClose} className="h-9 w-9 text-2xl text-muted" aria-label="Đóng">
          ×
        </button>
        <span className="min-w-0 flex-1 truncate text-sm text-muted">{title}</span>
        <span className="text-sm text-muted tabular-nums">{label}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
        <div className="h-full bg-accent transition-all" style={{ width: `${value * 100}%` }} />
      </div>
    </div>
  );
}
