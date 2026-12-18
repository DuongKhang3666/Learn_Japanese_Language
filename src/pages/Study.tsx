import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { SpeakButton, primaryBtn, secondaryBtn } from '../components/ui';
import { Furigana } from '../components/Furigana';
import { PitchGraph } from '../components/PitchGraph';
import { KanjiBreakdown } from '../components/KanjiBreakdown';
import { GROUP_LABEL } from '../data/kana';
import { loadMnemonics, type Mnemonics } from '../data/content';
import { DECK_BY_ID, deckItems, type StudyItem } from '../features/decks/decks';
import { Editable, loadEdits } from '../features/edits/edits';
import { grammarMeaning, kanjiMeaning, makeGQ, wordMeaning, type Edits, type GQ } from '../features/quiz/questions';
import { buildSession, recordAnswer, type SessionItem } from '../features/review/srs';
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
        <button onClick={() => navigate('/')} aria-label="Thoát phiên học" className="flex h-10 w-10 items-center justify-center rounded-full text-2xl text-muted active:bg-line">
          ×
        </button>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-accent transition-all duration-300" style={{ width: `${progress * 100}%` }} />
        </div>
        <span className="w-14 text-right text-sm text-muted tabular-nums">
          {Math.min(pos + (phase === 'done' ? 0 : 1), queue.length)}/{queue.length}
        </span>
      </div>
      {current && phase !== 'done' && phase !== 'loading' && (
        <p className="mt-2 text-center text-xs text-muted">{DECK_BY_ID.get(current.item.deck)?.label}</p>
      )}

      <main className="flex flex-1 flex-col px-5 pt-4 pb-8">
        {phase === 'loading' && <p className="m-auto text-muted">Đang chuẩn bị…</p>}
        {phase === 'intro' && current && <Intro item={current.item} mn={mn} edits={edits.current} onContinue={startQuiz} />}
        {(phase === 'question' || phase === 'feedback') && q && <QuestionView key={pos} q={q} result={result} onAnswer={answer} onNext={next} />}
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
      return item.word.r;
    case 'kanji':
      return item.kanji.kun[0]?.replace(/[.-]/g, '') || item.kanji.on[0] || item.kanji.c;
    case 'grammar':
      return item.grammar.ex[0]?.ja ?? '';
  }
}

function Intro({ item, mn, edits, onContinue }: { item: StudyItem; mn: Mnemonics | null; edits: Edits; onContinue: () => void }) {
  return (
    <div className="pop-in flex flex-1 flex-col">
      <p className="text-center text-sm font-semibold tracking-wide text-accent uppercase">Mới</p>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <IntroBody item={item} mn={mn} edits={edits} />
        <SpeakButton text={speakTextOf(item)} className="mt-5" />
      </div>
      <button onClick={onContinue} className={`mt-6 ${primaryBtn}`} autoFocus>
        Đã nhớ, hỏi thử
      </button>
    </div>
  );
}

export function IntroBody({ item, mn, edits }: { item: StudyItem; mn: Mnemonics | null; edits?: Edits }) {
  switch (item.kind) {
    case 'kana': {
      const k = item.kana;
      const tip = mn?.kana[k.char];
      return (
        <>
          <div className="font-jp text-[8rem] leading-none">{k.char}</div>
          <div className="mt-3 text-3xl font-semibold">{k.romaji}</div>
          {k.alt.length > 0 && <div className="mt-1 text-sm text-muted">cũng gõ được: {k.alt.join(', ')}</div>}
          <div className="mt-1 text-xs text-muted">{GROUP_LABEL[k.group]}</div>
          {tip && (
            <div className="mt-5 max-w-sm rounded-2xl bg-accent-soft/60 px-4 py-3 text-left text-sm">
              <span className="mr-1 text-lg">{tip.e}</span>
              <Editable editKey={`mn:${k.char}`} text={tip.m} edits={edits} label="mẹo nhớ" />
            </div>
          )}
          <Link to={`/write/${encodeURIComponent(k.char)}`} className="mt-3 text-sm text-accent underline">
            Luyện viết chữ này
          </Link>
        </>
      );
    }
    case 'word': {
      const w = item.word;
      const ex = w.ex[0];
      return (
        <>
          <div className="text-sm text-muted font-jp">{w.w !== w.r ? w.r : ''}</div>
          <div className="font-jp text-6xl leading-tight">{w.w}</div>
          <div className="mt-3 text-xl font-semibold">
            <Editable editKey={`vi:word:${w.id}`} text={wordMeaning(w)} edits={edits} label="nghĩa" />
          </div>
          {w.vi && w.en && <div className="mt-1 text-xs text-muted">EN: {w.en}</div>}
          <KanjiBreakdown word={w.w} className="mt-4" />
          {ex && (
            <div className="mt-5 max-w-sm rounded-2xl border border-line bg-card px-4 py-3 text-left">
              <Furigana f={ex.f} className="text-lg" />
              <div className="mt-1 text-sm text-muted">{ex.vi ?? ex.en}</div>
            </div>
          )}
        </>
      );
    }
    case 'kanji': {
      const k = item.kanji;
      return (
        <>
          <div className="font-jp text-[7rem] leading-none">{k.c}</div>
          <div className="mt-3 text-2xl font-bold tracking-wide text-accent">{k.hv || '—'}</div>
          <div className="mt-1 text-lg">
            <Editable editKey={`vi:kanji:${k.c}`} text={kanjiMeaning(k)} edits={edits} label="nghĩa" />
          </div>
          <div className="mt-3 text-sm text-muted font-jp">
            On: {k.on.join('、') || '–'} · Kun: {k.kun.join('、') || '–'} · {k.s} nét
          </div>
          {k.words.length > 0 && <div className="mt-2 font-jp text-sm">{k.words.slice(0, 5).join('・')}</div>}
          <Link to={`/write/${encodeURIComponent(k.c)}`} className="mt-3 text-sm text-accent underline">
            Luyện viết chữ này
          </Link>
        </>
      );
    }
    case 'grammar': {
      const g = item.grammar;
      return (
        <>
          <div className="font-jp text-4xl leading-tight">{g.p}</div>
          <div className="mt-3 text-xl font-semibold">
            <Editable editKey={`vi:grammar:${g.id}`} text={grammarMeaning(g)} edits={edits} label="nghĩa" />
          </div>
          {g.form && <div className="mt-2 text-sm text-muted font-jp">{g.form}</div>}
          <div className="mt-4 w-full max-w-sm space-y-2 text-left">
            {g.ex.slice(0, 2).map((e, i) => (
              <div key={i} className="rounded-2xl border border-line bg-card px-4 py-2.5">
                <Furigana f={e.f} />
                <div className="text-sm text-muted">{e.vi ?? e.en}</div>
              </div>
            ))}
          </div>
        </>
      );
    }
    case 'pitch': {
      const w = item.word;
      return (
        <>
          <div className="font-jp text-5xl">{w.w}</div>
          <div className="mt-2 text-muted">{wordMeaning(w, edits)}</div>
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
    <div className="pop-in flex flex-1 flex-col">
      <p className="text-center text-sm text-muted">{q.instruction}</p>
      <div className={`flex flex-1 flex-col items-center justify-center py-6 text-center ${result && !result.correct ? 'shake' : ''}`}>
        {q.prompt.audio ? (
          <button onClick={() => void speak(q.prompt.audio!)} className="flex h-28 w-28 items-center justify-center rounded-full bg-accent-soft text-5xl" aria-label="Nghe lại">
            🔊
          </button>
        ) : q.prompt.jp ? (
          <div className={`font-jp leading-tight ${long ? 'text-3xl' : q.prompt.text.length > 2 ? 'text-6xl' : 'text-[7rem] leading-none'}`}>{q.prompt.text}</div>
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
            let tone = 'border-line bg-card';
            if (answered && isRight) tone = 'border-good bg-good-soft text-good';
            else if (answered && isPicked) tone = 'border-accent bg-accent-soft text-accent';
            else if (answered) tone = 'border-line bg-card opacity-50';
            const size = o.jp ? (o.label.length > 3 ? 'text-2xl' : 'text-4xl') : o.label.length > 14 ? 'text-sm' : 'text-xl';
            return (
              <button
                key={o.id}
                disabled={answered}
                onClick={() => onAnswer(isRight, o.id)}
                className={`relative min-h-20 rounded-2xl border-2 px-3 py-3 text-center transition active:scale-[0.97] ${tone}`}
              >
                <span className="absolute top-1.5 left-2.5 hidden text-xs text-muted sm:inline">{i + 1}</span>
                <span className={`${o.jp ? 'font-jp' : 'font-semibold'} ${size}`}>{o.label}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-4 min-h-28">{result && <Feedback q={q} correct={result.correct} onNext={onNext} />}</div>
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
        className={`min-w-0 flex-1 rounded-2xl border-2 bg-card px-4 py-3 text-2xl outline-none focus:border-accent ${
          answered ? (result.correct ? 'border-good text-good' : 'border-accent text-accent line-through') : 'border-line'
        }`}
      />
      {!answered && (
        <button type="submit" className="rounded-2xl bg-accent px-5 font-semibold text-white disabled:opacity-40" disabled={!value.trim()}>
          Kiểm tra
        </button>
      )}
    </form>
  );
}

function Feedback({ q, correct, onNext }: { q: GQ; correct: boolean; onNext: () => void }) {
  return (
    <div className={`pop-in flex items-center gap-3 rounded-2xl px-4 py-3 ${correct ? 'bg-good-soft text-good' : 'bg-accent-soft text-accent'}`} role="status">
      <div className="min-w-0 flex-1">
        <div className="font-semibold">{correct ? 'Đúng rồi!' : 'Chưa đúng, mục này sẽ được hỏi lại.'}</div>
        <div className={`mt-0.5 text-ink ${q.reveal.jp ? 'font-jp text-lg' : ''}`}>{q.reveal.main}</div>
        {q.reveal.detail && <div className="text-sm text-muted">{q.reveal.detail}</div>}
      </div>
      {q.speak && <SpeakButton text={q.speak} />}
      {!correct && (
        <button onClick={onNext} autoFocus className="rounded-xl bg-accent px-4 py-2.5 font-semibold text-white">
          Tiếp
        </button>
      )}
    </div>
  );
}

function Summary({ tally, empty, onHome }: { tally: { correct: number; wrong: number; fresh: number }; empty: boolean; onHome: () => void }) {
  const total = tally.correct + tally.wrong;
  return (
    <div className="pop-in m-auto w-full text-center">
      {empty ? (
        <>
          <div className="text-5xl">🍵</div>
          <h2 className="mt-4 text-xl font-bold">Không có gì cần học lúc này</h2>
          <p className="mt-1 text-muted">Bật thêm bộ học ở trang chủ, hoặc quay lại khi có thẻ đến hạn.</p>
        </>
      ) : (
        <>
          <div className="font-jp text-6xl text-accent">お疲れ様</div>
          <p className="mt-2 text-muted">Xong phiên học!</p>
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
