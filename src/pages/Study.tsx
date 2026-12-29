import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { Card, Cells, CloseButton, DrawnIcon, Progress, SpeakButton, primaryBtn, secondaryBtn } from '../components/ui';
import { Hanamaru } from '../components/Hanamaru';
import { Furigana } from '../components/Furigana';
import { Icon } from '../components/Icon';
import { Kana } from '../components/Kana';
import { PitchGraph } from '../components/PitchGraph';
import { Step } from '../components/Step';
import { HanViet, KanjiBreakdown } from '../components/KanjiBreakdown';
import { GROUP_LABEL } from '../data/kana';
import { isKanji, loadMnemonics, type Example, type Mnemonics } from '../data/content';
import { DECK_BY_ID, deckItems, type StudyItem } from '../features/decks/decks';
import { Editable, loadEdits } from '../features/edits/edits';
import { grammarMeaning, kanjiMeaning, makeGQ, wordMeaning, type Edits, type GQ } from '../features/quiz/questions';
import { buildSession, recordAnswer, type SessionItem } from '../features/review/srs';
import { useLeave } from '../lib/leave';
import { sayOf } from '../lib/voice';
import { speak } from '../lib/speech';
import { limitsOf, useSettings } from '../store/settings';

type Phase = 'loading' | 'intro' | 'question' | 'feedback' | 'done';
export interface Result {
  correct: boolean;
  picked: string;
}

export default function Study() {
  const navigate = useNavigate();
  const settings = useSettings();
  const { quizMode, autoSpeak } = settings;
  const [queue, setQueue] = useState<SessionItem[]>([]);
  const [pos, setPos] = useState(0);
  const [phase, setPhase] = useState<Phase>('loading');
  const [q, setQ] = useState<GQ | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [tally, setTally] = useState({ correct: 0, wrong: 0, fresh: 0 });
  const pools = useRef(new Map<string, StudyItem[]>());
  const edits = useRef<Edits>(new Map());
  const [mn, setMn] = useState<Mnemonics | null>(null);

  const question = useCallback(
    (item: StudyItem) => makeGQ(item, pools.current.get(item.deck) ?? [item], quizMode, edits.current),
    [quizMode],
  );

  const show = useCallback(
    (list: SessionItem[], i: number) => {
      setResult(null);
      if (i >= list.length) return setPhase('done');
      const s = list[i];
      if (s.isNew) {
        setQ(null);
        setPhase('intro');
      } else {
        setQ(question(s.item));
        setPhase('question');
      }
    },
    [question],
  );

  // Dựng phiên học một lần khi mở màn hình.
  useEffect(() => {
    let alive = true;
    void (async () => {
      const [list, e] = await Promise.all([buildSession(settings.decks, limitsOf(settings)), loadEdits()]);
      edits.current = e;
      for (const d of new Set(list.map((s) => s.item.deck))) pools.current.set(d, await deckItems(d));
      if (!alive) return;
      setQueue(list);
      setPos(0);
      show(list, 0);
    })();
    void loadMnemonics().then(setMn).catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const current = queue[pos];

  // Đọc to khi giới thiệu mục mới và khi câu hỏi là câu nghe.
  useEffect(() => {
    if (phase === 'intro' && current && autoSpeak) void speak(speakTextOf(current.item));
    if (phase === 'question' && q?.prompt.audio) void speak(q.prompt.audio);
  }, [phase, current, q, autoSpeak]);

  const startQuiz = () => {
    setTally((t) => ({ ...t, fresh: t.fresh + 1 }));
    setQ(question(current.item));
    setPhase('question');
  };

  const answer = (correct: boolean, picked: string) => {
    if (phase !== 'question' || !current) return;
    const item = current.item;
    setResult({ correct, picked });
    setPhase('feedback');
    setTally((t) => (correct ? { ...t, correct: t.correct + 1 } : { ...t, wrong: t.wrong + 1 }));
    // Sai → hỏi lại cuối phiên. Thêm vào hàng đợi trước khi ghi DB để không bị mất.
    if (!correct) setQueue((list) => [...list, { item, isNew: false }]);
    void recordAnswer(item, correct).catch((e) => console.error('Không ghi được câu trả lời', e));
    if (autoSpeak && q?.speak && !q.prompt.audio) void speak(q.speak);
  };

  const next = useCallback(() => {
    const i = pos + 1;
    setPos(i);
    show(queue, i);
  }, [pos, queue, show]);

  useEffect(() => {
    if (phase !== 'feedback' || !result?.correct) return;
    const t = setTimeout(next, 1100);
    return () => clearTimeout(t);
  }, [phase, result, next]);

  // Phím tắt trên máy tính: 1–4 chọn đáp án, Enter để tiếp.
  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandler.current = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    if (phase === 'intro' && e.key === 'Enter') startQuiz();
    else if (phase === 'feedback' && e.key === 'Enter') next();
    else if (phase === 'question' && q && q.options.length && /^[1-4]$/.test(e.key)) {
      const opt = q.options[Number(e.key) - 1];
      if (opt) answer(opt.id === q.answerId, opt.id);
    }
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyHandler.current(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  const progress = queue.length ? Math.min(pos, queue.length) / queue.length : 0;

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="flex items-center gap-3 px-4 pt-4">
        <CloseButton onClick={() => navigate('/')} label="Thoát phiên học" />
        <Progress value={progress} className="h-3" />
        <span className="w-14 text-right text-sm text-muted tabular-nums">
          {Math.min(pos + (phase === 'done' ? 0 : 1), queue.length)}/{queue.length}
        </span>
      </div>
      {current && phase !== 'done' && phase !== 'loading' && (
        <p className="mt-2 text-center text-xs text-muted">{DECK_BY_ID.get(current.item.deck)?.label}</p>
      )}

      <main className="flex flex-1 flex-col px-5 pt-4 pb-8">
        {phase === 'loading' && <p className="m-auto text-muted">Đang chuẩn bị…</p>}
        {current && (phase === 'intro' || phase === 'question' || phase === 'feedback') && (
          <Step order={pos * 2 + (phase === 'intro' ? 0 : 1)} className="flex-1">
            {phase === 'intro' ? <Intro item={current.item} mn={mn} edits={edits.current} onContinue={startQuiz} /> : q && <QuestionView q={q} result={result} onAnswer={answer} onNext={next} />}
          </Step>
        )}
        {phase === 'done' && <Summary tally={tally} empty={queue.length === 0} onHome={() => navigate('/')} />}
      </main>
    </div>
  );
}

export function speakTextOf(item: StudyItem): string {
  switch (item.kind) {
    case 'kana':
      return item.kana.char;
    case 'word':
    case 'pitch':
      return sayOf(item.word);
    case 'kanji':
      return item.kanji.kun[0]?.replace(/[.-]/g, '') || item.kanji.on[0] || item.kanji.c;
    case 'grammar':
      return item.grammar.ex[0]?.ja ?? '';
  }
}

function Intro({ item, mn, edits, onContinue }: { item: StudyItem; mn: Mnemonics | null; edits: Edits; onContinue: () => void }) {
  return (
    <div className="flex flex-1 flex-col">
      <p className="text-center text-sm font-semibold text-accent">Mới</p>
      <Card className="mt-3 flex flex-col items-center text-center">
        <IntroBody item={item} mn={mn} edits={edits} />
      </Card>
      <div className="sticky bottom-0 -mx-5 mt-auto bg-linear-to-t from-paper from-80% to-transparent px-5 pt-4 pb-4">
        <button onClick={onContinue} className={primaryBtn} autoFocus>
          Đã nhớ, hỏi thử
        </button>
      </div>
    </div>
  );
}

/** Nút vào trang luyện viết của một chữ. */
const WriteLink = ({ c }: { c: string }) => (
  <Link to={`/write/${encodeURIComponent(c)}`} className="tap mt-4 inline-flex min-h-11 items-center gap-2 rounded-[14px] border-[1.5px] border-line px-4 text-sm font-semibold">
    <Icon name="pen" className="h-5 w-5 text-accent" />
    Luyện viết
  </Link>
);

function Examples({ list }: { list: Example[] }) {
  if (!list.length) return null;
  return (
    <div className="mt-5 w-full space-y-4 border-t border-line pt-4 text-left">
      {list.map((e, i) => (
        <div key={i} className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <Furigana f={e.f} className="text-lg" />
            <div className="mt-0.5 text-sm text-muted">{e.vi ?? e.en}</div>
          </div>
          <SpeakButton text={e.ja} />
        </div>
      ))}
    </div>
  );
}

/** Mặt sau của thẻ, dùng chung cho học bài mới và ôn tập: chữ trong ô tập viết, cách đọc, Hán Việt, nghĩa, ví dụ. */
export function IntroBody({ item, mn, edits }: { item: StudyItem; mn: Mnemonics | null; edits?: Edits }) {
  const say = <SpeakButton text={speakTextOf(item)} />;
  switch (item.kind) {
    case 'kana': {
      const k = item.kana;
      const tip = mn?.kana[k.char];
      return (
        <>
          <Cells text={k.char} max={132} />
          <div className="mt-3 flex items-center gap-3">
            <span className="text-3xl font-semibold">{k.romaji}</span>
            {say}
          </div>
          {k.alt.length > 0 && <div className="mt-1 text-sm text-muted">cũng gõ được: {k.alt.join(', ')}</div>}
          <div className="mt-1 text-xs text-muted">{GROUP_LABEL[k.group]}</div>
          {tip && (
            <div className="mt-4 w-full rounded-2xl bg-warn-soft px-4 py-3 text-left text-sm">
              <span className="mr-1 text-lg">{tip.e}</span>
              <Editable editKey={`mn:${k.char}`} text={tip.m} edits={edits} label="mẹo nhớ" />
            </div>
          )}
          <WriteLink c={k.char} />
        </>
      );
    }
    case 'word': {
      const w = item.word;
      const first = [...w.w].find(isKanji);
      return (
        <>
          <Cells text={w.w} />
          <div className="mt-3 flex items-center gap-3">
            <Kana w={w.w} r={w.r} p={w.p} className="text-2xl" plain="text-accent" />
            {say}
          </div>
          <HanViet word={w.w} className="mt-2" />
          <div className="mt-2 text-xl font-semibold">
            <Editable editKey={`vi:word:${w.id}`} text={wordMeaning(w)} edits={edits} label="nghĩa" />
          </div>
          {w.vi && w.en && <div className="mt-1 text-xs text-muted">EN: {w.en}</div>}
          <KanjiBreakdown word={w.w} className="mt-4" />
          {first && <WriteLink c={first} />}
          <Examples list={w.ex.slice(0, 2)} />
        </>
      );
    }
    case 'kanji': {
      const k = item.kanji;
      return (
        <>
          <Cells text={k.c} max={132} />
          <div className="mt-3 flex items-center gap-3">
            <span className="text-2xl font-bold text-warn">{k.hv || '—'}</span>
            {say}
          </div>
          <div className="mt-1 text-xl font-semibold">
            <Editable editKey={`vi:kanji:${k.c}`} text={kanjiMeaning(k)} edits={edits} label="nghĩa" />
          </div>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-left text-sm">
            <dt className="text-muted">Âm On</dt>
            <dd lang="ja" className="font-jp">{k.on.join('、') || '–'}</dd>
            <dt className="text-muted">Âm Kun</dt>
            <dd lang="ja" className="font-jp">{k.kun.join('、') || '–'}</dd>
            <dt className="text-muted">Số nét</dt>
            <dd>{k.s}</dd>
          </dl>
          {k.words.length > 0 && (
            <div lang="ja" className="mt-3 font-jp">
              {k.words.slice(0, 5).join('・')}
            </div>
          )}
          <WriteLink c={k.c} />
        </>
      );
    }
    case 'grammar': {
      const g = item.grammar;
      return (
        <>
          <div lang="ja" className="font-jp text-4xl leading-tight">
            {g.p}
          </div>
          <div className="mt-3 text-xl font-semibold">
            <Editable editKey={`vi:grammar:${g.id}`} text={grammarMeaning(g)} edits={edits} label="nghĩa" />
          </div>
          {g.form && <div className="mt-2 font-jp text-sm text-muted">{g.form}</div>}
          <Examples list={g.ex.slice(0, 2)} />
        </>
      );
    }
    case 'pitch': {
      const w = item.word;
      return (
        <>
          <Cells text={w.w} />
          <div className="mt-3 flex items-center gap-3">
            <span className="text-muted">{wordMeaning(w, edits)}</span>
            {say}
          </div>
          <div className="mt-5">
            <PitchGraph reading={w.r} accents={w.p!} />
          </div>
        </>
      );
    }
  }
}

export function QuestionView({ q, result, onAnswer, onNext }: { q: GQ; result: Result | null; onAnswer: (c: boolean, p: string) => void; onNext: () => void }) {
  const answered = result !== null;
  const long = q.prompt.text.length > 6;
  return (
    <div className="flex flex-1 flex-col">
      <p className="text-center text-sm text-muted">{q.instruction}</p>
      <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
        {q.prompt.audio ? (
          <SpeakButton big text={q.prompt.audio} />
        ) : q.prompt.jp ? (
          long ? (
            <div lang="ja" className="font-jp text-3xl leading-tight">
              {q.prompt.text}
            </div>
          ) : (
            <Cells text={q.prompt.text} max={q.prompt.text.length > 1 ? 96 : 132} />
          )
        ) : (
          <div className={`font-semibold ${long ? 'text-2xl' : 'text-5xl'}`}>{q.prompt.text}</div>
        )}
        {q.prompt.sub && <div className="mt-3 max-w-sm text-sm text-muted">{q.prompt.sub}</div>}
      </div>

      {q.typing ? (
        <TypingAnswer q={q} result={result} onAnswer={onAnswer} />
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {q.options.map((o, i) => {
            const isRight = o.id === q.answerId;
            const isPicked = result?.picked === o.id;
            const tone = !answered ? '' : isRight ? 'option-right' : isPicked ? 'option-wrong' : 'option-dim';
            const size = o.jp ? (o.label.length > 6 ? 'text-lg' : o.label.length > 4 ? 'text-xl' : o.label.length > 2 ? 'text-2xl' : 'text-4xl') : o.label.length > 14 ? 'text-sm' : 'text-lg';
            return (
              <button
                key={o.id}
                disabled={answered}
                onClick={() => {
                  navigator.vibrate?.(isRight ? 12 : [25, 40, 25]);
                  onAnswer(isRight, o.id);
                }}
                className={`option min-h-[5.25rem] px-3 py-3 text-center ${tone}`}
              >
                <span className="absolute top-1.5 left-2.5 hidden text-xs text-muted sm:inline">{i + 1}</span>
                {answered && (isRight || isPicked) && <DrawnIcon kind={isRight ? 'check' : 'cross'} className="absolute top-1.5 right-1.5 h-4 w-4" width={3.4} />}
                <span lang={o.jp ? 'ja' : undefined} className={`${o.jp ? 'font-jp' : 'leading-snug font-semibold'} ${size}`}>
                  {o.label}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Chừa chỗ cho tấm kết quả trượt lên, để đáp án không bị che. */}
      <div className={`shrink-0 ${q.typing ? 'h-40' : 'h-[calc(10.75rem+env(safe-area-inset-bottom))]'}`} />
      {result && <Feedback q={q} correct={result.correct} onNext={onNext} />}
    </div>
  );
}

function TypingAnswer({ q, result, onAnswer }: { q: GQ; result: Result | null; onAnswer: (c: boolean, p: string) => void }) {
  const [value, setValue] = useState('');
  const answered = result !== null;
  const submit = () => {
    if (answered || !value.trim()) return;
    onAnswer(q.typing!.check(value), value.trim());
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex gap-2"
    >
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        readOnly={answered}
        autoFocus
        autoCapitalize="none"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="done"
        placeholder={q.typing!.placeholder}
        aria-label="Câu trả lời"
        className={`field min-w-0 flex-1 text-2xl ${
          answered ? (result.correct ? 'border-good text-good' : 'border-bad text-bad line-through') : ''
        }`}
      />
      {!answered && (
        <button type="submit" className="btn btn-primary !w-auto shrink-0" disabled={!value.trim()}>
          Kiểm tra
        </button>
      )}
    </form>
  );
}

/** Tấm kết quả trượt lên từ đáy, nút Tiếp nằm ngay tầm ngón cái. */
function Feedback({ q, correct, onNext }: { q: GQ; correct: boolean; onNext: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useLeave(box, 'down', 20);
  return createPortal(
    <div ref={box} className={`sheet-in pb-safe fixed inset-x-0 bottom-0 z-20 rounded-t-3xl ${correct ? 'bg-good-soft' : 'bg-bad-soft'}`} role="status">
      <div className="mx-auto max-w-md space-y-3 px-5 pt-4 pb-5">
        <div className="flex items-center gap-3">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center self-start rounded-full text-card ${correct ? 'bg-good' : 'bg-bad'}`}>
            <DrawnIcon kind={correct ? 'check' : 'cross'} className="h-6 w-6" width={3} />
          </span>
          <div className="min-w-0 flex-1">
            <div className={`font-semibold ${correct ? 'text-good' : 'text-bad'}`}>{correct ? 'Đúng rồi!' : 'Chưa đúng, sẽ hỏi lại sau'}</div>
            <div lang={q.reveal.jp ? 'ja' : undefined} className={`mt-0.5 ${q.reveal.jp ? 'font-jp text-lg' : ''}`}>{q.reveal.main}</div>
            {q.reveal.word?.p && <Kana w={q.reveal.word.w} r={q.reveal.word.r} p={q.reveal.word.p} className="text-lg" />}
            {q.reveal.detail && <div className="text-sm text-muted">{q.reveal.detail}</div>}
          </div>
          {q.speak && <SpeakButton text={q.speak} className="!bg-card" />}
        </div>
        {!correct && (
          <button onClick={onNext} autoFocus className={primaryBtn}>
            Tiếp
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}

function Summary({ tally, empty, onHome }: { tally: { correct: number; wrong: number; fresh: number }; empty: boolean; onHome: () => void }) {
  const total = tally.correct + tally.wrong;
  return (
    <div className="pop-in m-auto w-full text-center">
      {empty ? (
        <>
          <div className="font-jp text-4xl" lang="ja">
            ひと休み
          </div>
          <h2 className="mt-4 text-xl font-bold">Không có gì cần học lúc này</h2>
          <p className="mt-1 text-muted">Bật thêm bộ học ở trang chủ, hoặc quay lại khi có thẻ đến hạn.</p>
        </>
      ) : (
        <>
          <Hanamaru kind={total && tally.correct / total >= 0.8 ? 'flower' : 'circle'} />
          <div className="mt-4 font-jp text-3xl" lang="ja">
            お疲れ様
          </div>
          <p className="mt-1 text-muted">Xong phiên học!</p>
          <div className="mt-6 grid grid-cols-3 gap-2">
            <Stat value={tally.fresh} label="mục mới" />
            <Stat value={tally.correct} label="đúng" />
            <Stat value={total ? `${Math.round((tally.correct / total) * 100)}%` : '–'} label="tỉ lệ đúng" />
          </div>
        </>
      )}
      <button onClick={onHome} className={`mt-8 ${empty ? primaryBtn : secondaryBtn}`}>
        Về trang chủ
      </button>
    </div>
  );
}

function Stat({ value, label }: { value: number | string; label: string }) {
  return (
    <div className="rounded-2xl border border-line bg-card py-3">
      <div className="text-2xl font-bold tabular-nums">{value}</div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  );
}
