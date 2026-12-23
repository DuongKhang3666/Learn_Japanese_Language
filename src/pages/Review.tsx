import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Rating, type Grade } from 'ts-fsrs';
import { toHiragana } from 'wanakana';
import { Cells, Loading, PageTitle, Progress, SpeakButton, primaryBtn, secondaryBtn, smallBtn } from '../components/ui';
import { Hanamaru } from '../components/Hanamaru';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/overlay';
import { hintOf, useKanjiIndex } from '../components/KanjiBreakdown';
import { loadMnemonics, type Mnemonics } from '../data/content';
import type { CardRow } from '../db';
import type { StudyItem } from '../features/decks/decks';
import { loadEdits } from '../features/edits/edits';
import { grammarMeaning, kanjiMeaning, wordMeaning, type Edits } from '../features/quiz/questions';
import { isRomajiCorrect } from '../features/quiz/romaji';
import { dueCards, LEECH_LAPSES, previewIntervals, rateItem, resolveItems, undoRating } from '../features/review/srs';
import { motionMs } from '../lib/motion';
import { speak, speakSlow } from '../lib/speech';
import { useSettings, type ReviewDirection } from '../store/settings';
import { IntroBody, speakTextOf } from './Study';

type Dir = Exclude<ReviewDirection, 'mixed'>;
interface Entry {
  row: CardRow;
  item: StudyItem;
  dir: Dir;
}

const RATINGS: { g: Grade; label: string; cls: string }[] = [
  { g: Rating.Again, label: 'Quên', cls: 'bg-bad-soft text-bad' },
  { g: Rating.Hard, label: 'Khó', cls: 'bg-warn-soft text-warn' },
  { g: Rating.Good, label: 'Được', cls: 'bg-good-soft text-good' },
  { g: Rating.Easy, label: 'Dễ', cls: 'bg-accent-soft text-accent' },
];

export function formatInterval(ms: number): string {
  const min = Math.round(ms / 60_000);
  if (min < 60) return `${Math.max(1, min)} phút`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} giờ`;
  const d = Math.round(h / 24);
  if (d < 31) return `${d} ngày`;
  const m = Math.round(d / 30);
  return m < 12 ? `${m} tháng` : `${(d / 365).toFixed(1)} năm`;
}

/** Chiều hỏi dùng được cho từng loại thẻ. */
function dirsOf(item: StudyItem): Dir[] {
  switch (item.kind) {
    case 'word':
    case 'kana':
      return ['jp', 'vi', 'listen'];
    case 'kanji':
    case 'grammar':
      return ['jp', 'vi'];
    case 'pitch':
      return ['jp'];
  }
}

function pickDir(item: StudyItem, want: ReviewDirection): Dir {
  const ok = dirsOf(item);
  if (want !== 'mixed' && ok.includes(want)) return want;
  if (want !== 'mixed') return 'jp';
  return ok[Math.floor(Math.random() * ok.length)];
}

/** Cách đọc để kiểm tra khi gõ trước khi lật thẻ (null: loại thẻ không cần gõ). */
function readingCheck(item: StudyItem): ((s: string) => boolean) | null {
  const norm = (s: string) => toHiragana(s.trim().toLowerCase().replace(/\s+/g, ''), { passRomaji: false });
  switch (item.kind) {
    case 'kana':
      return (s) => isRomajiCorrect(item.kana, s);
    case 'word':
    case 'pitch':
      return (s) => norm(s) === norm(item.word.r);
    case 'kanji':
      return (s) => [...item.kanji.on, ...item.kanji.kun].some((r) => norm(r.replace(/[.-]/g, '')) === norm(s) || norm(r.split('.')[0].replace('-', '')) === norm(s));
    default:
      return null;
  }
}

/** Ôn tập: thẻ lật, tự đánh giá 4 mức theo FSRS. */
export default function Review() {
  const s = useSettings();
  const [queue, setQueue] = useState<Entry[] | null>(null);
  const [pos, setPos] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [hint, setHint] = useState(false);
  const [typed, setTyped] = useState<{ text: string; ok: boolean } | null>(null);
  const [input, setInput] = useState('');
  const [last, setLast] = useState<{ entry: Entry; before: CardRow | undefined; pos: number; queue: Entry[] } | null>(null);
  const [done, setDone] = useState(0);
  /** Số thẻ đến hạn còn lại ngoài phiên này. */
  const [left, setLeft] = useState(0);
  const [session, setSession] = useState(0);
  const [leaving, setLeaving] = useState<'left' | 'right' | null>(null);
  const [undone, setUndone] = useState(false);
  const [picking, setPicking] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [mn, setMn] = useState<Mnemonics | null>(null);
  const [edits, setEdits] = useState<Edits>(new Map());
  const idx = useKanjiIndex();

  const load = async () => {
    const { rows, total } = await dueCards(Date.now(), undefined, s.reviewBatch);
    setLeft(total - rows.length);
    setSession((n) => n + 1);
    setDone(0);
    setLast(null);
    setToast(null);
    const items = await resolveItems(rows);
    setQueue(rows.flatMap((row) => (items.has(row.id) ? [{ row, item: items.get(row.id)!, dir: pickDir(items.get(row.id)!, s.reviewDirection) }] : [])));
    setPos(0);
    reset();
  };
  useEffect(() => {
    void load();
    void loadMnemonics().then(setMn).catch(() => {});
    void loadEdits().then(setEdits);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.reviewDirection]);

  const reset = () => {
    setRevealed(false);
    setHint(false);
    setTyped(null);
    setInput('');
  };

  const cur = queue?.[pos];
  useEffect(() => {
    if (cur && cur.dir === 'listen') void speak(speakTextOf(cur.item));
  }, [cur]);

  const reveal = () => {
    setRevealed(true);
    if (cur && s.autoSpeak && cur.dir !== 'listen') void speak(speakTextOf(cur.item));
  };

  const rate = async (g: Grade) => {
    if (!cur || leaving) return;
    navigator.vibrate?.(8);
    setLeaving(g === Rating.Again ? 'left' : 'right');
    const [{ before, after }] = await Promise.all([rateItem(cur.item, g), new Promise((r) => setTimeout(r, motionMs(140)))]);
    setLeaving(null);
    setUndone(false);
    setLast({ entry: cur, before, pos, queue: queue! });
    setDone((d) => d + 1);
    setToast(g === Rating.Again && after.fsrs.lapses >= LEECH_LAPSES ? 'Mục này đã quên nhiều lần, xem ở "Từ hay quên".' : null);
    // Thẻ bấm Quên/Khó mà hạn ôn trong 20 phút thì hỏi lại cuối phiên.
    const soon = after.due - Date.now() < 20 * 60_000;
    setQueue((q) => (q && soon ? [...q, { ...cur, row: after }] : q));
    setPos((p) => p + 1);
    window.scrollTo(0, 0);
    reset();
  };

  const undo = async () => {
    if (!last) return;
    await undoRating(last.entry.item.cardId, last.before);
    setQueue(last.queue);
    setPos(last.pos);
    setUndone(true);
    setDone((d) => Math.max(0, d - 1));
    setLast(null);
    reset();
  };

  if (!queue)
    return (
      <div className="px-5 pt-20">
        <Loading rows={3} />
      </div>
    );

  if (!cur)
    return (
      <div className="pb-28">
        <PageTitle>Ôn tập</PageTitle>
        <div className="space-y-4 px-5 text-center">
          {done > 0 && <Hanamaru />}
          <div className="font-jp text-3xl" lang="ja">
            {done ? 'お疲れさま' : 'ひと休み'}
          </div>
          <p className="text-lg font-semibold">{done ? `Xong ${done} lượt ôn!` : 'Không có thẻ nào cần ôn lúc này.'}</p>
          <p className="text-sm text-muted">{left ? `Còn ${left} thẻ đến hạn. Nghỉ một chút rồi ôn tiếp cũng được.` : 'Học bài mới ở Lộ trình, hoặc luyện thêm ở trang chủ.'}</p>
          {left > 0 && (
            <button className={primaryBtn} onClick={() => void load()}>
              Ôn tiếp {Math.min(left, s.reviewBatch)} thẻ
            </button>
          )}
          {last && (
            <button onClick={() => void undo()} className={`${smallBtn} gap-2`}>
              <Icon name="undo" className="h-4 w-4" /> Hoàn tác lượt vừa rồi
            </button>
          )}
          <Link to="/course" className={`block ${left ? secondaryBtn : primaryBtn}`}>
            Đến lộ trình
          </Link>
        </div>
      </div>
    );

  const check = s.typeBeforeFlip && cur.dir !== 'vi' ? readingCheck(cur.item) : null;
  const intervals = previewIntervals(cur.row.fsrs.state === 0 && cur.row.fsrs.reps === 0 ? undefined : cur.row);

  const remain = queue.length - pos + left;

  return (
    <div className="flex min-h-[calc(100dvh-4.4rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col px-5 pt-5">
      <header className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <h1 className="text-[1.65rem] leading-tight font-bold tracking-tight">Ôn tập</h1>
          <p className="text-sm text-muted tabular-nums">
            Còn {remain} thẻ, đã ôn {done}
          </p>
        </div>
        {last && (
          <button onClick={() => void undo()} className="tap flex h-11 w-11 items-center justify-center rounded-full text-ink active:bg-line" aria-label="Hoàn tác" title="Hoàn tác">
            <Icon name="undo" />
          </button>
        )}
        <button onClick={() => setPicking(true)} aria-haspopup="dialog" className="tap -mr-2 flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm font-semibold text-accent">
          {DIR_LABEL[s.reviewDirection]}
          <Icon name="down" className="h-4 w-4" width={2.2} />
        </button>
      </header>
      <Progress value={pos / queue.length} label="Tiến độ phiên ôn này" className="mt-2 h-2" />

      <div
        key={`${session}-${pos}-${revealed}`}
        className={`deck mt-3 mb-7 flex flex-col items-center rounded-[20px] border border-line bg-card px-4 py-5 text-center ${revealed ? '' : 'min-h-[42dvh] justify-center'} ${leaving ? `leave-${leaving}` : revealed ? 'flip-in' : undone ? 'step-back' : 'step-in'}`}
        onClick={() => !revealed && !check && reveal()}
      >
        {!revealed ? (
          <>
            <Front entry={cur} edits={edits} hint={hint} onHint={() => setHint(true)} hintText={cur.item.kind === 'word' ? hintOf(cur.item.word.w, idx) : cur.item.kind === 'kanji' ? `Hán Việt: ${cur.item.kanji.hv}` : ''} />
            {!check && <p className="mt-6 text-sm text-muted">Chạm để xem đáp án</p>}
          </>
        ) : (
          <>
            {typed && (
              <p className={`mb-4 font-semibold ${typed.ok ? 'text-good' : 'text-bad'}`}>
                {typed.ok ? `Đúng: ${typed.text}. Nên chọn Được hoặc Dễ` : `Chưa đúng, bạn gõ: ${typed.text}. Nên chọn Quên`}
              </p>
            )}
            <IntroBody item={cur.item} mn={mn} edits={edits} />
            <button onClick={() => void speakSlow(speakTextOf(cur.item))} className="tap mt-4 min-h-11 rounded-full bg-accent-soft px-4 text-sm font-medium text-accent">
              Nghe chậm
            </button>
          </>
        )}
      </div>

      <div className="sticky bottom-[calc(4.3rem+env(safe-area-inset-bottom))] z-10 -mx-5 mt-auto bg-linear-to-t from-paper from-85% to-transparent px-5 pt-4 pb-4">
        {toast && <p className="mb-2 rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn">{toast}</p>}
        {!revealed ? (
          check ? (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!input.trim()) return;
              setTyped({ text: input.trim(), ok: check(input) });
              reveal();
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              autoFocus
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              placeholder="Gõ cách đọc (romaji hoặc kana)"
              aria-label="Cách đọc"
              className="field min-w-0 flex-1 text-lg"
            />
            <button type="submit" className="btn btn-primary !w-auto shrink-0">
              Xem
            </button>
          </form>
          ) : (
            <button className={primaryBtn} onClick={reveal} autoFocus>
              Hiện đáp án
            </button>
          )
        ) : (
          <div className="grid grid-cols-4 gap-2">
            {RATINGS.map((r) => (
              <button key={r.g} onClick={() => void rate(r.g)} className={`rate min-h-16 py-2.5 font-semibold ${r.cls}`}>
                {r.label}
                <span className="block text-xs font-medium">{formatInterval(intervals[r.g])}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {picking && <DirectionSheet onClose={() => setPicking(false)} />}
    </div>
  );
}

const DIR_LABEL: Record<ReviewDirection, string> = { jp: 'Chữ → Nghĩa', vi: 'Nghĩa → Chữ', listen: 'Nghe → Nghĩa', mixed: 'Trộn cả ba chiều' };

/** Chọn chiều hỏi ngay trong lúc ôn. */
function DirectionSheet({ onClose }: { onClose: () => void }) {
  const s = useSettings();
  return (
    <Sheet label="Chiều hỏi" onClose={onClose}>
      <h2 className="text-lg font-semibold">Chiều hỏi</h2>
      <div role="radiogroup" aria-label="Chiều hỏi" className="mt-2 divide-y divide-line">
        {(['jp', 'vi', 'listen', 'mixed'] as ReviewDirection[]).map((d) => (
          <button
            key={d}
            role="radio"
            aria-checked={s.reviewDirection === d}
            onClick={() => {
              s.update({ reviewDirection: d });
              onClose();
            }}
            className={`flex min-h-13 w-full items-center gap-3 text-left font-medium ${s.reviewDirection === d ? 'text-accent' : ''}`}
          >
            <span className="flex-1">{DIR_LABEL[d]}</span>
            {s.reviewDirection === d && <Icon name="check" width={2.4} />}
          </button>
        ))}
      </div>
      <label className="flex min-h-14 items-center gap-3 border-t border-line pb-3 font-medium">
        <input type="checkbox" checked={s.typeBeforeFlip} onChange={(e) => s.update({ typeBeforeFlip: e.target.checked })} />
        Gõ cách đọc trước khi xem đáp án
      </label>
    </Sheet>
  );
}

function Front({ entry, edits, hint, onHint, hintText }: { entry: Entry; edits: Edits; hint: boolean; onHint: () => void; hintText: string }) {
  const { item, dir } = entry;
  if (dir === 'listen')
    return (
      <>
        <SpeakButton big text={speakTextOf(item)} />
        <p className="mt-4 text-sm text-muted">Nghe và nhớ lại nghĩa</p>
      </>
    );
  if (dir === 'vi') {
    const text =
      item.kind === 'word' ? wordMeaning(item.word, edits) : item.kind === 'kanji' ? kanjiMeaning(item.kanji, edits) : item.kind === 'grammar' ? grammarMeaning(item.grammar, edits) : item.kind === 'kana' ? item.kana.romaji : '';
    return (
      <>
        <div className="max-w-sm text-3xl font-semibold">{text}</div>
        <p className="mt-3 text-sm text-muted">Nhớ lại {item.kind === 'kana' ? 'chữ kana' : item.kind === 'grammar' ? 'mẫu ngữ pháp' : 'cách viết bằng tiếng Nhật'}</p>
        {hintText &&
          (hint ? (
            <p className="mt-2 text-sm text-accent">{hintText}</p>
          ) : (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onHint();
              }}
              className="tap mt-3 min-h-10 rounded-full bg-accent-soft px-4 text-sm font-medium text-accent"
            >
              Gợi ý
            </button>
          ))}
      </>
    );
  }
  const text = item.kind === 'kana' ? item.kana.char : item.kind === 'kanji' ? item.kanji.c : item.kind === 'grammar' ? item.grammar.p : item.word.w;
  return (
    <>
      {item.kind === 'grammar' ? <div lang="ja" className="font-jp text-4xl leading-tight">{text}</div> : <Cells text={text} max={text.length > 1 ? 96 : 132} />}
      {item.kind === 'pitch' && <p className="mt-3 font-jp text-muted">{item.word.r} · trọng âm thế nào?</p>}
    </>
  );
}
