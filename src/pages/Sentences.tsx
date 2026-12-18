import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toHiragana } from 'wanakana';
import { Card, SpeakButton, primaryBtn } from '../components/ui';
import { Furigana } from '../components/Furigana';
import { LEVELS, kanaOfFurigana } from '../data/content';
import { fillerWords, sentenceRows, SOURCE_LABEL, type SentenceRow, type Source } from '../features/practice/pool';
import { wordMeaning } from '../features/quiz/questions';
import { shuffle } from '../features/quiz/quiz';
import { normalizeJa, similarity } from '../features/speaking/speaking';
import { speak, speakSlow } from '../lib/speech';
import { chunkSentence } from './Details';
import { Header } from './Quiz';

type Mode = 'order' | 'fill' | 'listen' | 'read' | 'word';
const MODE_LABEL: Record<Mode, string> = { order: 'Sắp xếp câu', fill: 'Điền từ', listen: 'Nghe hiểu', read: 'Đọc hiểu', word: 'Nghe từ' };

function SourcePicker({ value, onChange }: { value: Source; onChange: (s: Source) => void }) {
  return (
    <div className="flex gap-1.5 overflow-x-auto">
      {(['learned', ...LEVELS] as Source[]).map((s) => (
        <button key={s} onClick={() => onChange(s)} className={`shrink-0 rounded-lg border px-3 py-1.5 text-sm font-semibold ${s === value ? 'border-accent bg-accent text-white' : 'border-line bg-card text-muted'}`}>
          {SOURCE_LABEL(s)}
        </button>
      ))}
    </div>
  );
}

function useRows(src: Source) {
  const [rows, setRows] = useState<SentenceRow[] | null>(null);
  const [filler, setFiller] = useState<SentenceRow[]>([]);
  useEffect(() => {
    setRows(null);
    void sentenceRows(src).then((r) => setRows(shuffle(r)));
    void fillerWords().then((ws) => setFiller(ws.flatMap((w) => (w.ex[0] ? [{ word: w, ex: w.ex[0], tr: w.ex[0].vi ?? w.ex[0].en, trIsEn: !w.ex[0].vi }] : []))));
  }, [src]);
  return { rows, filler };
}

interface Q {
  mode: Mode;
  row: SentenceRow;
  options?: string[];
  answer?: number;
  chunks?: string[];
}

function makeQ(mode: Mode, row: SentenceRow, others: SentenceRow[]): Q | null {
  const pick = (vals: string[], correct: string) => {
    const opts = shuffle([correct, ...shuffle([...new Set(vals.filter((v) => v && v !== correct))]).slice(0, 3)]);
    return { options: opts, answer: opts.indexOf(correct) };
  };
  switch (mode) {
    case 'order': {
      const chunks = chunkSentence(row.ex.ja);
      return chunks.length >= 3 ? { mode, row, chunks } : null;
    }
    case 'fill':
      if (!row.ex.ja.includes(row.word.w)) return null;
      return { mode, row, ...pick(others.filter((o) => o.word.pos[0] === row.word.pos[0]).map((o) => o.word.w), row.word.w) };
    case 'listen':
    case 'read':
      return { mode, row, ...pick(others.map((o) => o.tr), row.tr) };
    case 'word':
      return { mode, row, ...pick(others.map((o) => o.word.w), row.word.w) };
  }
}

/** Luyện câu: dùng câu ví dụ của từ vựng theo cấp hoặc từ đã học. */
export function SentencePractice() {
  const navigate = useNavigate();
  const [src, setSrc] = useState<Source>('n5');
  const [mode, setMode] = useState<Mode | 'mixed'>('mixed');
  const { rows, filler } = useRows(src);
  const [n, setN] = useState(0);
  const [stats, setStats] = useState({ done: 0, good: 0 });

  const q = useMemo(() => {
    if (!rows?.length) return null;
    const others = [...rows, ...filler];
    for (let k = 0; k < 20; k++) {
      const row = rows[(n + k) % rows.length];
      const m: Mode = mode === 'mixed' ? (['order', 'fill', 'listen', 'read', 'word'] as Mode[])[Math.floor(Math.random() * 5)] : mode;
      const made = makeQ(m, row, others);
      if (made) return made;
    }
    return null;
  }, [rows, filler, n, mode]);

  return (
    <div className="space-y-4 px-5 pt-4 pb-28">
      <Header title="Luyện câu" onBack={() => navigate(-1)} right={stats.done ? `${stats.good}/${stats.done}` : undefined} />
      <SourcePicker value={src} onChange={(s) => (setSrc(s), setN(0))} />
      <div className="flex flex-wrap gap-1.5">
        {(['mixed', 'order', 'fill', 'listen', 'read', 'word'] as const).map((m) => (
          <button key={m} onClick={() => setMode(m)} className={`rounded-full border px-3 py-1 text-sm ${m === mode ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted'}`}>
            {m === 'mixed' ? 'Trộn' : MODE_LABEL[m]}
          </button>
        ))}
      </div>
      {!rows && <p className="py-10 text-center text-muted">Đang tải…</p>}
      {rows && !q && <p className="py-10 text-center text-muted">{src === 'learned' ? 'Chưa có câu nào: hãy học vài bài từ vựng trước.' : 'Không tạo được câu hỏi.'}</p>}
      {q && (
        <QuestionCard
          key={`${n}-${q.mode}`}
          q={q}
          onDone={(ok) => setStats((s) => ({ done: s.done + 1, good: s.good + (ok ? 1 : 0) }))}
          onNext={() => setN((x) => x + 1)}
        />
      )}
    </div>
  );
}

function Translation({ row, show }: { row: SentenceRow; show: boolean }) {
  if (!show) return null;
  return (
    <p className="text-sm text-muted">
      {row.trIsEn && <span className="mr-1 rounded bg-line px-1 text-[10px]">EN</span>}
      {row.tr}
    </p>
  );
}

function QuestionCard({ q, onDone, onNext }: { q: Q; onDone: (ok: boolean) => void; onNext: () => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [built, setBuilt] = useState<number[]>([]);
  const [checked, setChecked] = useState<boolean | null>(null);
  const shuffled = useMemo(() => (q.chunks ? shuffle(q.chunks.map((c, i) => ({ c, i }))) : []), [q]);

  useEffect(() => {
    if (q.mode === 'listen') void speak(q.row.ex.ja);
    if (q.mode === 'word') void speak(q.row.word.r);
  }, [q]);

  const answered = picked !== null || checked !== null;
  const choose = (i: number) => {
    if (answered) return;
    setPicked(i);
    onDone(i === q.answer);
  };

  return (
    <Card className="space-y-4">
      <div className="text-xs font-semibold text-accent">{MODE_LABEL[q.mode]}</div>
      {q.mode === 'order' && (
        <>
          <Translation row={q.row} show />
          <div className="min-h-14 rounded-xl border-2 border-dashed border-line p-2 font-jp text-xl">
            {built.map((b, k) => (
              <button key={k} disabled={checked !== null} onClick={() => setBuilt(built.filter((_, j) => j !== k))} className="m-0.5 rounded-lg bg-accent-soft px-2 py-1">
                {shuffled[b].c}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5 font-jp text-xl">
            {shuffled.map((s, k) =>
              built.includes(k) ? null : (
                <button key={k} onClick={() => setBuilt([...built, k])} className="rounded-lg border border-line bg-card px-2 py-1 active:scale-95">
                  {s.c}
                </button>
              ),
            )}
          </div>
          {checked === null && built.length === shuffled.length && (
            <button
              className={primaryBtn}
              onClick={() => {
                const ok = built.map((b) => shuffled[b].c).join('') === q.chunks!.join('');
                setChecked(ok);
                onDone(ok);
              }}
            >
              Kiểm tra
            </button>
          )}
        </>
      )}
      {q.mode === 'fill' && (
        <>
          <p className="font-jp text-xl">{q.row.ex.ja.replace(q.row.word.w, '（　　）')}</p>
          <Translation row={q.row} show />
        </>
      )}
      {q.mode === 'listen' && (
        <div className="flex justify-center gap-2">
          <SpeakButton text={q.row.ex.ja} className="h-16 w-16" />
          <button onClick={() => void speakSlow(q.row.ex.ja)} className="rounded-full border border-line px-4 text-sm">
            🐢 Nghe chậm
          </button>
        </div>
      )}
      {q.mode === 'read' && <Furigana f={q.row.ex.f} className="text-xl" />}
      {q.mode === 'word' && (
        <div className="flex justify-center">
          <SpeakButton text={q.row.word.r} className="h-16 w-16" />
        </div>
      )}

      {q.options && (
        <div className="space-y-2">
          {q.options.map((o, i) => {
            const tone = !answered ? 'border-line' : i === q.answer ? 'border-good bg-good-soft text-good' : i === picked ? 'border-accent bg-accent-soft text-accent' : 'border-line opacity-50';
            const jp = q.mode === 'fill' || q.mode === 'word';
            return (
              <button key={i} disabled={answered} onClick={() => choose(i)} className={`block w-full rounded-xl border-2 px-3 py-2.5 text-left ${jp ? 'font-jp text-xl' : 'text-sm'} ${tone}`}>
                {o}
              </button>
            );
          })}
        </div>
      )}

      {answered && (
        <div className="space-y-2 rounded-xl bg-paper p-3">
          <p className={`font-semibold ${(checked ?? picked === q.answer) ? 'text-good' : 'text-accent'}`}>{(checked ?? picked === q.answer) ? 'Đúng rồi!' : 'Chưa đúng'}</p>
          <Furigana f={q.row.ex.f} className="text-lg" />
          <Translation row={q.row} show />
          <p className="text-sm">
            <span className="font-jp">{q.row.word.w}</span> ({q.row.word.r}): {wordMeaning(q.row.word)}
          </p>
          <button onClick={onNext} className={primaryBtn}>
            Câu tiếp
          </button>
        </div>
      )}
    </Card>
  );
}

/** Đưa câu trả lời về hiragana để so: romaji → kana, katakana → hiragana, bỏ dấu câu. */
export function toComparable(input: string): string {
  const s = /[a-z]/i.test(input) ? toHiragana(input.toLowerCase()) : input;
  return normalizeJa(s);
}

/** Viết câu: dịch Việt → Nhật, hoặc đặt câu với từ cho trước. */
export function SentenceWriting() {
  const navigate = useNavigate();
  const [src, setSrc] = useState<Source>('n5');
  const [mode, setMode] = useState<'translate' | 'make'>('translate');
  const { rows } = useRows(src);
  const [n, setN] = useState(0);
  const [input, setInput] = useState('');
  const [result, setResult] = useState<{ ok: boolean; pct?: number } | null>(null);
  const [stats, setStats] = useState({ done: 0, good: 0 });
  const row = rows?.length ? rows[n % rows.length] : null;

  const check = () => {
    if (!row || !input.trim()) return;
    let ok: boolean;
    let pct: number | undefined;
    if (mode === 'translate') {
      const mine = toComparable(input);
      pct = Math.round(Math.max(similarity(mine, row.ex.ja), similarity(mine, kanaOfFurigana(row.ex.f))) * 100);
      ok = pct >= 75;
    } else {
      const mine = toComparable(input);
      const has = mine.includes(normalizeJa(row.word.w)) || mine.includes(normalizeJa(row.word.r));
      ok = has && mine.length >= normalizeJa(row.word.r).length + 3;
    }
    setResult({ ok, pct });
    setStats((s) => ({ done: s.done + 1, good: s.good + (ok ? 1 : 0) }));
  };
  const next = () => {
    setN(n + 1);
    setInput('');
    setResult(null);
  };

  return (
    <div className="space-y-4 px-5 pt-4 pb-28">
      <Header title="Viết câu" onBack={() => navigate(-1)} right={stats.done ? `${stats.good}/${stats.done}` : undefined} />
      <SourcePicker value={src} onChange={(s) => (setSrc(s), next())} />
      <div className="flex gap-1.5">
        {(['translate', 'make'] as const).map((m) => (
          <button key={m} onClick={() => (setMode(m), next())} className={`rounded-full border px-3 py-1 text-sm ${m === mode ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted'}`}>
            {m === 'translate' ? 'Dịch Việt → Nhật' : 'Đặt câu với từ'}
          </button>
        ))}
      </div>
      {!row && <p className="py-10 text-center text-muted">{rows ? 'Chưa có câu nào.' : 'Đang tải…'}</p>}
      {row && (
        <Card className="space-y-3">
          {mode === 'translate' ? (
            <>
              <p className="text-xs text-muted">Dịch sang tiếng Nhật (gõ kana, kanji hoặc romaji):</p>
              <p className="text-lg font-medium">
                {row.trIsEn && <span className="mr-1 rounded bg-line px-1 text-[10px] text-muted">EN</span>}
                {row.tr}
              </p>
            </>
          ) : (
            <>
              <p className="text-xs text-muted">Đặt một câu có dùng từ:</p>
              <p>
                <span className="font-jp text-3xl">{row.word.w}</span> <span className="font-jp text-muted">{row.word.r}</span>
              </p>
              <p className="text-sm">{wordMeaning(row.word)}</p>
            </>
          )}
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            readOnly={!!result}
            rows={2}
            lang="ja"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Câu trả lời"
            className="w-full rounded-xl border-2 border-line bg-card px-3 py-2 font-jp text-lg outline-none focus:border-accent"
          />
          {!result ? (
            <button className={primaryBtn} disabled={!input.trim()} onClick={check}>
              Kiểm tra
            </button>
          ) : (
            <div className="space-y-2 rounded-xl bg-paper p-3">
              <p className={`font-semibold ${result.ok ? 'text-good' : 'text-accent'}`}>
                {mode === 'translate'
                  ? `${result.ok ? 'Đạt' : 'Chưa đạt'} · giống câu mẫu ${result.pct}%`
                  : result.ok
                    ? 'Câu có dùng đúng từ. Hãy so với câu mẫu bên dưới.'
                    : `Câu cần chứa từ「${row.word.w}」và dài hơn một chút.`}
              </p>
              <p className="text-xs text-muted">Câu mẫu:</p>
              <Furigana f={row.ex.f} className="text-lg" />
              <div className="flex gap-2">
                <SpeakButton text={row.ex.ja} />
                <button onClick={next} className={`${primaryBtn} flex-1 py-2.5`}>
                  Câu tiếp
                </button>
              </div>
            </div>
          )}
          <p className="text-[11px] text-muted">Máy chấm theo độ giống câu mẫu nên cách dịch khác mà đúng vẫn có thể bị chấm thấp. Hãy tự so với câu mẫu.</p>
        </Card>
      )}
    </div>
  );
}
