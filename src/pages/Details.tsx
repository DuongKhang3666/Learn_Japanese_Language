import { KanjiMakeup } from '../components/KanjiMakeup';
import { ConfuseLinks } from './Confuse';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BackButton, Card, Cells, SpeakButton, secondaryBtn, smallBtn } from '../components/ui';
import { Furigana } from '../components/Furigana';
import { Kana, PitchLegend } from '../components/Kana';
import { TOPIC_CHAR, TOPIC_HUE, TOPIC_LABEL } from '../data/topics';
import { PitchGraph } from '../components/PitchGraph';
import { LEVELS, loadLevel, type Example, type GrammarPoint, type KanjiEntry, type Level, type Word } from '../data/content';
import { ALL_KANA } from '../data/kana';
import { Editable, useEdits } from '../features/edits/edits';
import { grammarMeaning, kanjiMeaning, wordMeaning } from '../features/quiz/questions';
import { addToReview, rateItem } from '../features/review/srs';
import { grammarFlag, setFlag } from '../features/course/course';
import { ConjugationTable } from '../components/ConjugationTable';
import { posLabels } from '../features/dict/conjugate';
import { HanViet, KanjiBreakdown } from '../components/KanjiBreakdown';
import { useLiveQuery } from 'dexie-react-hooks';
import { Rating, State } from 'ts-fsrs';
import { db } from '../db';
import { useMasteryMap } from '../features/review/useProgress';
import { StrokePractice } from '../features/writing/StrokePractice';
import { shuffle } from '../features/quiz/quiz';
import { sameOrder, tilesOf } from '../features/practice/chunks';
import { WordTiles } from '../components/WordTiles';
import { sayOf } from '../lib/voice';
import { relativeTime } from '../lib/format';

export function Back({ title }: { title?: string }) {
  const navigate = useNavigate();
  return (
    <div className="flex items-center gap-2 px-3 pt-4">
      <BackButton onClick={() => navigate(-1)} />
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

export function ExampleList({ list }: { list: Example[] }) {
  return (
    <div className="space-y-2">
      {list.map((e, i) => (
        <Card key={i} className="flex items-start gap-3 py-3">
          <div className="min-w-0 flex-1">
            <Furigana f={e.f} className="text-lg" />
            <div className="mt-1 text-sm text-muted">{e.vi ?? e.en}</div>
            {e.vi && e.en && <div className="text-xs text-muted">EN: {e.en}</div>}
          </div>
          <SpeakButton text={e.ja}  />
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
  return (
    <div className="pb-28">
      <Back title={`Từ vựng ${lv!.toUpperCase()}`} />
      <div className="space-y-4 px-5">
        <div className="flex items-end gap-4 pt-2">
          <div className="flex min-w-0 flex-1 flex-col items-start">
            <Kana w={word.w} r={word.r} p={word.p} className="mt-2 mb-1.5 text-2xl" plain="text-accent" />
            <Cells text={word.w} max={72} room={104} />
          </div>
          <SpeakButton text={sayOf(word)} />
        </div>
        <HanViet word={word.w} />
        {word.t && TOPIC_LABEL.has(word.t) && (
          <Link to={`/lookup?tab=vocab&lv=${lv}&t=${word.t}`} data-hue={TOPIC_HUE[word.t]} className="tap inline-flex min-h-11 items-center gap-2 rounded-full bg-tint-soft px-3.5 text-sm font-medium text-tint">
            <span lang="ja" className="font-jp text-lg" aria-hidden>{TOPIC_CHAR[word.t]}</span>
            {TOPIC_LABEL.get(word.t)}
          </Link>
        )}
        <div className="text-xl font-semibold">
          <Editable editKey={`vi:word:${word.id}`} text={wordMeaning(word)} edits={edits} label="nghĩa" />
        </div>
        <p className="text-sm text-muted">
          EN: {word.en}
          {posLabels(word.pos).length > 0 && ` · ${posLabels(word.pos).join(', ')}`}
        </p>
        <KanjiBreakdown word={word.w} className="!justify-start" />
        {word.p && (
          <Card>
            <h2 className="mb-2 text-sm font-semibold text-muted">Trọng âm (Tokyo)</h2>
            <PitchGraph reading={word.r} accents={word.p} />
            <div className="mt-2 space-y-1">
              <PitchLegend />
              <p className="text-xs text-muted">Giọng đọc máy có thể sai trọng âm, hãy theo hình này.</p>
            </div>
          </Card>
        )}
        {word.ex.length > 0 && <ExampleList list={word.ex} />}
        <ConfuseLinks word={word.w} />
        <ConjugationTable word={word.w} pos={word.pos} />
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
          <Cells text={k.c} max={112} />
          <div>
            <div className="text-2xl font-bold text-warn">{k.hv || '—'}</div>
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
        <KanjiMakeup char={k.c} />
        {words.length > 0 && (
          <Card className="divide-y divide-line overflow-hidden !p-0">
            <WordLinks words={words} edits={edits} />
          </Card>
        )}
        {words.length < 6 && k.more && (
          <Card>
            <h2 className="mb-2 text-sm font-medium text-muted">Từ khác có chữ này</h2>
            <ul className="space-y-2">
              {k.more.map(([w, r, vi]) => (
                <li key={w} className="flex items-baseline gap-3">
                  <span className="shrink-0 font-jp text-lg whitespace-nowrap">{w}</span>
                  <Kana r={r} className="text-xs" />
                  <span className="ml-auto text-right text-sm">{vi}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {!words.length && !k.more && <p className="text-sm text-muted">Chữ này ngày nay chủ yếu gặp trong tên người, tên đất.</p>}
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
        <Link key={w.id} to={`/word/${levels.get(w.id) ?? 'n5'}/${w.id}`} className="row-tap flex min-h-12 items-baseline gap-3 px-4 py-3">
          <span className="shrink-0 font-jp text-lg whitespace-nowrap">{w.w}</span>
          <Kana r={w.r} p={w.p} className="text-xs" />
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
        <ConfuseLinks grammar={`${lv}/${g.id}`} />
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
  if (done) return <p className="text-center text-sm text-good">Đã học bài ngữ pháp này</p>;
  return (
    <button
      className="btn btn-primary"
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

function Reorder({ examples }: { examples: Example[] }) {
  const list = examples.filter((e) => tilesOf(e).tokens.length >= 3);
  const [n, setN] = useState(0);
  if (!list.length) return <p className="text-sm text-muted">Mẫu này chưa có câu phù hợp để luyện.</p>;
  return <ReorderCard key={n} ex={list[n % list.length]} onNext={() => setN(n + 1)} />;
}

function ReorderCard({ ex, onNext }: { ex: Example; onNext: () => void }) {
  const { tokens, tail } = useMemo(() => tilesOf(ex), [ex]);
  const [bank] = useState(() => {
    const b = shuffle(tokens.map((_, i) => i));
    return b.every((v, i) => v === i) ? b.reverse() : b;
  });
  const [picked, setPicked] = useState<number[]>([]);
  const full = picked.length === tokens.length;
  const ok = full && sameOrder(tokens, picked.map((i) => tokens[i]), !!ex.o);
  return (
    <Card className="space-y-3">
      <p className="text-sm text-muted">{ex.vi ?? ex.en}</p>
      <WordTiles tokens={tokens} bank={bank} tail={tail} picked={picked} onPicked={setPicked} disabled={!!ok} tone={full ? (ok ? 'good' : 'bad') : undefined} hint="Chạm hoặc kéo các ô vào đây" />
      {full && (
        <div className={`text-sm ${ok ? 'text-good' : 'text-bad'}`} role="status">
          {ok === 'exact' ? 'Đúng rồi!' : <>{ok ? 'Đúng! Thứ tự này cũng được, câu mẫu là:' : 'Chưa đúng. Câu mẫu:'} <span lang="ja" className="font-jp text-base">{ex.ja}</span></>}
        </div>
      )}
      <div className="flex gap-2">
        <button onClick={() => setPicked([])} className={`${smallBtn} flex-1`}>
          Làm lại
        </button>
        <button onClick={onNext} className={`${smallBtn} flex-1`}>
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
              <button key={n} onClick={() => setI(n)} className={`tap font-jp rounded-xl border-[1.5px] px-4 py-2 text-2xl ${n === i ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-card'}`}>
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

export function NotFound() {
  return (
    <div>
      <Back />
      <p className="px-5 py-10 text-center text-muted">Không tìm thấy mục này.</p>
    </div>
  );
}
