import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Card, SpeakButton, secondaryBtn } from '../components/ui';
import { Furigana } from '../components/Furigana';
import { PitchGraph } from '../components/PitchGraph';
import { LEVELS, loadLevel, stripFurigana, type Example, type GrammarPoint, type KanjiEntry, type Level, type Word } from '../data/content';
import { ALL_KANA } from '../data/kana';
import { Editable, useEdits } from '../features/edits/edits';
import { grammarMeaning, kanjiMeaning, wordMeaning } from '../features/quiz/questions';
import { addToReview, rateItem } from '../features/review/srs';
import { grammarFlag, setFlag } from '../features/course/course';
import { KanjiBreakdown } from '../components/KanjiBreakdown';
import { useLiveQuery } from 'dexie-react-hooks';
import { Rating, State } from 'ts-fsrs';
import { db } from '../db';
import { useMasteryMap } from '../features/review/useProgress';
import { StrokePractice } from '../features/writing/StrokePractice';
import { shuffle } from '../features/quiz/quiz';
import { relativeTime } from '../lib/format';

function Back({ title }: { title?: string }) {
  const navigate = useNavigate();
  return (
    <div className="flex items-center gap-2 px-3 pt-4">
      <button onClick={() => navigate(-1)} className="flex h-10 w-10 items-center justify-center rounded-full text-2xl text-muted active:bg-line" aria-label="Quay lại">
        ‹
      </button>
      {title && <span className="text-sm text-muted">{title}</span>}
    </div>
  );
}

function ReviewButton({ cardId, make }: { cardId: string; make: () => Parameters<typeof addToReview>[0] }) {
  const mastery = useMasteryMap();
  const info = mastery?.get(cardId);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div>
      {info ? (
        <p className="text-sm text-muted">
          {info.mastery === 'known' ? 'Đã thuộc' : 'Đang học'} · ôn lại {relativeTime(info.row.due)}
        </p>
      ) : (
        <button
          onClick={() => void addToReview(make()).then(() => setMsg('Đã thêm, sẽ hỏi ở phiên học tới.'))}
          className={secondaryBtn}
        >
          + Thêm vào ôn tập
        </button>
      )}
      {msg && <p className="mt-1 text-sm text-good">{msg}</p>}
    </div>
  );
}

function ExampleList({ list }: { list: Example[] }) {
  return (
    <div className="space-y-2">
      {list.map((e, i) => (
        <Card key={i} className="flex items-start gap-3 py-3">
          <div className="min-w-0 flex-1">
            <Furigana f={e.f} className="text-lg" />
            <div className="mt-1 text-sm text-muted">{e.vi ?? e.en}</div>
            {e.vi && e.en && <div className="text-xs text-muted/70">EN: {e.en}</div>}
          </div>
          <SpeakButton text={e.ja} className="h-9 w-9" />
        </Card>
      ))}
    </div>
  );
}

function useLevelItem<T>(level: string | undefined, find: (d: Awaited<ReturnType<typeof loadLevel>>) => T | undefined) {
  const [item, setItem] = useState<T | null | undefined>(undefined);
  useEffect(() => {
    if (!level || !LEVELS.includes(level as Level)) return setItem(null);
    void loadLevel(level as Level).then((d) => setItem(find(d) ?? null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level]);
  return item;
}

export function WordPage() {
  const { lv, id } = useParams();
  const word = useLevelItem<Word>(lv, (d) => d.vocab.find((w) => w.id === id));
  const edits = useEdits();
  if (word === undefined) return <Back />;
  if (word === null) return <NotFound />;
  const kanji = [...word.w].filter((c) => /[一-鿿]/.test(c));
  return (
    <div className="pb-28">
      <Back title={`Từ vựng ${lv!.toUpperCase()}`} />
      <div className="space-y-4 px-5">
        <div className="flex items-end gap-4 pt-2">
          <div className="min-w-0 flex-1">
            {word.w !== word.r && <div className="font-jp text-muted">{word.r}</div>}
            <div className="font-jp text-5xl leading-tight">{word.w}</div>
          </div>
          <SpeakButton text={word.r} />
        </div>
        <div className="text-xl font-semibold">
          <Editable editKey={`vi:word:${word.id}`} text={wordMeaning(word)} edits={edits} label="nghĩa" />
        </div>
        <p className="text-sm text-muted">
          EN: {word.en}
          {word.pos.length > 0 && ` · ${word.pos.join(', ')}`}
        </p>
        <KanjiBreakdown word={word.w} className="!justify-start" />
        {word.p && (
          <Card>
            <h2 className="mb-2 text-sm font-semibold text-muted">Trọng âm (Tokyo)</h2>
            <PitchGraph reading={word.r} accents={word.p} />
            <p className="mt-2 text-xs text-muted">Giọng đọc máy không đảm bảo đúng trọng âm; hình vẽ là chuẩn.</p>
          </Card>
        )}
        {word.ex.length > 0 && <ExampleList list={word.ex} />}
        {kanji.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {kanji.map((c) => (
              <Link key={c} to={`/kanji/${encodeURIComponent(c)}`} className="font-jp rounded-xl border border-line bg-card px-4 py-2 text-2xl">
                {c}
              </Link>
            ))}
          </div>
        )}
        <ReviewButton cardId={`word:${word.id}`} make={() => ({ kind: 'word', cardId: `word:${word.id}`, deck: `vocab-${lv}`, level: lv as Level, word })} />
      </div>
    </div>
  );
}

export function KanjiPage() {
  const { c } = useParams();
  const ch = decodeURIComponent(c ?? '');
  const [found, setFound] = useState<{ level: Level; k: KanjiEntry; words: Word[] } | null | undefined>(undefined);
  const edits = useEdits();
  useEffect(() => {
    void (async () => {
      for (const lv of LEVELS) {
        const d = await loadLevel(lv);
        const k = d.kanji.find((x) => x.c === ch);
        if (k) {
          const all = (await Promise.all(LEVELS.map(loadLevel))).flatMap((x) => x.vocab);
          return setFound({ level: lv, k, words: all.filter((w) => w.w.includes(ch)).slice(0, 12) });
        }
      }
      setFound(null);
    })();
  }, [ch]);
  if (found === undefined) return <Back />;
  if (found === null) return <NotFound />;
  const { k, level, words } = found;
  return (
    <div className="pb-28">
      <Back title={`Kanji ${level.toUpperCase()}`} />
      <div className="space-y-4 px-5">
        <div className="flex items-center gap-5 pt-2">
          <div className="font-jp text-8xl leading-none">{k.c}</div>
          <div>
            <div className="text-2xl font-bold tracking-wide text-accent">{k.hv || '—'}</div>
            <div className="text-lg">
              <Editable editKey={`vi:kanji:${k.c}`} text={kanjiMeaning(k)} edits={edits} label="nghĩa" />
            </div>
            <div className="text-sm text-muted">
              {k.s} nét · EN: {k.en}
            </div>
          </div>
        </div>
        <Card className="font-jp space-y-1 text-sm">
          <div>
            <span className="text-muted">On: </span>
            {k.on.join('、') || '–'}
          </div>
          <div>
            <span className="text-muted">Kun: </span>
            {k.kun.join('、') || '–'}
          </div>
        </Card>
        {words.length > 0 && (
          <Card className="divide-y divide-line p-0">
            <WordLinks words={words} edits={edits} />
          </Card>
        )}
        <h2 className="pt-2 font-semibold">Luyện viết</h2>
        <StrokePractice char={k.c} />
        <ReviewButton cardId={`kanji:${k.c}`} make={() => ({ kind: 'kanji', cardId: `kanji:${k.c}`, deck: `kanji-${level}`, level, kanji: k })} />
      </div>
    </div>
  );
}

function WordLinks({ words, edits }: { words: Word[]; edits?: Map<string, string> }) {
  const [levels, setLevels] = useState<Map<string, Level>>(new Map());
  useEffect(() => {
    void Promise.all(LEVELS.map(async (lv) => (await loadLevel(lv)).vocab.map((w) => [w.id, lv] as const))).then((l) => setLevels(new Map(l.flat())));
  }, []);
  return (
    <>
      {words.map((w) => (
        <Link key={w.id} to={`/word/${levels.get(w.id) ?? 'n5'}/${w.id}`} className="flex items-baseline gap-3 px-4 py-2.5">
          <span className="font-jp text-lg">{w.w}</span>
          <span className="font-jp text-xs text-muted">{w.r}</span>
          <span className="ml-auto truncate text-sm">{wordMeaning(w, edits)}</span>
        </Link>
      ))}
    </>
  );
}

export function GrammarPage() {
  const { lv, id } = useParams();
  const g = useLevelItem<GrammarPoint>(lv, (d) => d.grammar.find((x) => x.id === id));
  const edits = useEdits();
  if (g === undefined) return <Back />;
  if (g === null) return <NotFound />;
  return (
    <div className="pb-28">
      <Back title={`Ngữ pháp ${lv!.toUpperCase()}`} />
      <div className="space-y-4 px-5">
        <div className="font-jp pt-2 text-4xl">{g.p}</div>
        <div className="text-xl font-semibold">
          <Editable editKey={`vi:grammar:${g.id}`} text={grammarMeaning(g)} edits={edits} label="nghĩa" />
        </div>
        {g.form && (
          <Card>
            <h2 className="text-sm font-semibold text-muted">Cấu trúc</h2>
            <p className="font-jp mt-1">{g.form}</p>
          </Card>
        )}
        {(g.note || g.noteVi) && (
          <Card>
            <h2 className="text-sm font-semibold text-muted">Giải thích</h2>
            <p className="mt-1 text-sm">
              <Editable editKey={`vi:grammar-note:${g.id}`} text={g.noteVi ?? g.note} edits={edits} label="giải thích" />
            </p>
            {!g.noteVi && !edits?.has(`vi:grammar-note:${g.id}`) && <p className="mt-1 text-xs text-muted">(Bản tiếng Anh gốc của OpenJLPT, chưa dịch.)</p>}
          </Card>
        )}
        <ExampleList list={g.ex} />
        <h2 className="pt-2 font-semibold">Bài tập: sắp xếp câu</h2>
        <Reorder examples={g.ex} />
        <GrammarDone level={lv as Level} g={g} />
        <ReviewButton cardId={`grammar:${g.id}`} make={() => ({ kind: 'grammar', cardId: `grammar:${g.id}`, deck: `grammar-${lv}`, level: lv as Level, grammar: g })} />
      </div>
    </div>
  );
}

/** Đánh dấu bài ngữ pháp đã học trên lộ trình; mẫu này vào lịch ôn tập như một thẻ mới. */
function GrammarDone({ level, g }: { level: Level; g: GrammarPoint }) {
  const navigate = useNavigate();
  const id = grammarFlag(level, g.id);
  const done = useLiveQuery(() => db.flags.get(id), [id]);
  if (done) return <p className="text-center text-sm text-good">✓ Đã học bài ngữ pháp này</p>;
  return (
    <button
      className="w-full rounded-2xl bg-accent px-5 py-3.5 font-semibold text-white active:scale-[0.98]"
      onClick={async () => {
        await setFlag(id);
        const card = await db.cards.get(`grammar:${g.id}`);
        if (!card || card.fsrs.state === State.New) await rateItem({ kind: 'grammar', cardId: `grammar:${g.id}`, deck: `grammar-${level}` }, Rating.Good);
        navigate(-1);
      }}
    >
      Đã học xong bài này
    </button>
  );
}

/** Tách câu thành các cụm bằng Intl.Segmenter (có sẵn trong trình duyệt), gộp trợ từ vào từ đứng trước. */
export function chunkSentence(ja: string): string[] {
  const text = ja.replace(/[。！？!?]$/, '');
  const Seg = (Intl as unknown as { Segmenter?: new (l: string, o: object) => { segment: (s: string) => Iterable<{ segment: string; isWordLike?: boolean }> } }).Segmenter;
  if (!Seg) return text.split(/(?<=[はがをにでとへもの、])/).filter(Boolean);
  const parts = [...new Seg('ja', { granularity: 'word' }).segment(text)].map((s) => s.segment);
  const chunks: string[] = [];
  for (const p of parts) {
    const attach = /^[はがをにでとへもやかねよのな、てたっ]+$/.test(p) || /^(です|ます|ました|ません|でした|ない|たい)$/.test(p);
    if (attach && chunks.length) chunks[chunks.length - 1] += p;
    else chunks.push(p);
  }
  // Gộp bớt cho còn 3–6 cụm.
  while (chunks.length > 6) {
    let best = 0;
    for (let i = 1; i < chunks.length - 1; i++) if (chunks[i].length + chunks[i + 1].length < chunks[best].length + chunks[best + 1].length) best = i;
    chunks.splice(best, 2, chunks[best] + chunks[best + 1]);
  }
  return chunks;
}

function Reorder({ examples }: { examples: Example[] }) {
  const [idx, setIdx] = useState(0);
  const ex = examples[idx % Math.max(1, examples.length)];
  const chunks = useMemo(() => (ex ? chunkSentence(ex.ja) : []), [ex]);
  const [pool, setPool] = useState<number[]>([]);
  const [picked, setPicked] = useState<number[]>([]);
  useEffect(() => {
    let order = shuffle(chunks.map((_, i) => i));
    if (chunks.length > 1 && order.every((v, i) => v === i)) order = order.reverse();
    setPool(order);
    setPicked([]);
  }, [chunks]);
  if (!ex || chunks.length < 2) return <p className="text-sm text-muted">Mẫu này chưa có câu phù hợp để luyện.</p>;
  const done = picked.length === chunks.length;
  const correct = done && picked.map((i) => chunks[i]).join('') === chunks.join('');
  return (
    <Card className="space-y-3">
      <p className="text-sm text-muted">{ex.vi ?? ex.en}</p>
      <div className={`font-jp flex min-h-12 flex-wrap gap-1.5 rounded-xl border-2 border-dashed p-2 ${done ? (correct ? 'border-good' : 'border-accent') : 'border-line'}`}>
        {picked.map((i, n) => (
          <button key={n} onClick={() => !done && setPicked(picked.filter((_, k) => k !== n))} className="rounded-lg bg-accent-soft px-2.5 py-1.5 text-lg">
            {chunks[i]}
          </button>
        ))}
      </div>
      <div className="font-jp flex flex-wrap gap-1.5">
        {pool
          .filter((i) => !picked.includes(i))
          .map((i) => (
            <button key={i} onClick={() => setPicked([...picked, i])} className="rounded-lg border border-line bg-card px-2.5 py-1.5 text-lg">
              {chunks[i]}
            </button>
          ))}
      </div>
      {done && (
        <div className={`text-sm ${correct ? 'text-good' : 'text-accent'}`}>
          {correct ? 'Đúng rồi!' : <>Chưa đúng. Đáp án: <span className="font-jp">{stripFurigana(ex.f)}</span></>}
        </div>
      )}
      <div className="flex gap-2">
        <button onClick={() => setPicked([])} className="flex-1 rounded-xl border border-line py-2 text-sm">
          Làm lại
        </button>
        <button onClick={() => setIdx((i) => i + 1)} className="flex-1 rounded-xl border border-line py-2 text-sm">
          Câu khác
        </button>
      </div>
    </Card>
  );
}

export function WritePage() {
  const { c } = useParams();
  const text = decodeURIComponent(c ?? '');
  const chars = [...text];
  const [i, setI] = useState(0);
  const kana = ALL_KANA.find((k) => k.char === text);
  return (
    <div className="pb-28">
      <Back title="Luyện viết" />
      <div className="space-y-4 px-5">
        <div className="flex items-center gap-3">
          <div className="font-jp text-5xl">{text}</div>
          {kana && <div className="text-xl text-muted">{kana.romaji}</div>}
          <SpeakButton text={text} className="ml-auto" />
        </div>
        {chars.length > 1 && (
          <div className="flex gap-2">
            {chars.map((ch, n) => (
              <button key={n} onClick={() => setI(n)} className={`font-jp rounded-xl border px-4 py-2 text-2xl ${n === i ? 'border-accent bg-accent-soft' : 'border-line'}`}>
                {ch}
              </button>
            ))}
          </div>
        )}
        <StrokePractice char={chars[i] ?? text} onFinish={() => void setFlag(`wr:${chars[i] ?? text}`)} />
        <p className="text-xs text-muted">Luyện viết không tính vào lịch ôn tập.</p>
      </div>
    </div>
  );
}

function NotFound() {
  return (
    <div>
      <Back />
      <p className="px-5 py-10 text-center text-muted">Không tìm thấy mục này.</p>
    </div>
  );
}
