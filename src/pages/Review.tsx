import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Rating, type Grade } from 'ts-fsrs';
import { toHiragana } from 'wanakana';
import { PageTitle, SpeakButton, primaryBtn } from '../components/ui';
import { hintOf, useKanjiIndex } from '../components/KanjiBreakdown';
import { loadMnemonics, type Mnemonics } from '../data/content';
import type { CardRow } from '../db';
import type { StudyItem } from '../features/decks/decks';
import { loadEdits } from '../features/edits/edits';
import { grammarMeaning, kanjiMeaning, wordMeaning, type Edits } from '../features/quiz/questions';
import { isRomajiCorrect } from '../features/quiz/romaji';
import { dueCards, LEECH_LAPSES, previewIntervals, rateItem, resolveItems, undoRating } from '../features/review/srs';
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
  { g: Rating.Again, label: 'Quên', cls: 'bg-accent text-white' },
  { g: Rating.Hard, label: 'Khó', cls: 'bg-warn-soft text-warn' },
  { g: Rating.Good, label: 'Được', cls: 'bg-good-soft text-good' },
  { g: Rating.Easy, label: 'Dễ', cls: 'bg-line text-ink' },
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
  const [toast, setToast] = useState<string | null>(null);
  const [mn, setMn] = useState<Mnemonics | null>(null);
  const [edits, setEdits] = useState<Edits>(new Map());
  const idx = useKanjiIndex();

  const load = async () => {
    const rows = await dueCards();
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
    if (!cur) return;
    const { before, after } = await rateItem(cur.item, g);
    setLast({ entry: cur, before, pos, queue: queue! });
    setDone((d) => d + 1);
    setToast(g === Rating.Again && after.fsrs.lapses >= LEECH_LAPSES ? 'Mục này đã quên nhiều lần, xem ở "Từ hay quên".' : null);
    // Thẻ bấm Quên/Khó mà hạn ôn trong 20 phút thì hỏi lại cuối phiên.
    const soon = after.due - Date.now() < 20 * 60_000;
    setQueue((q) => (q && soon ? [...q, { ...cur, row: after }] : q));
    setPos((p) => p + 1);
    reset();
  };

  const undo = async () => {
    if (!last) return;
    await undoRating(last.entry.item.cardId, last.before);
    setQueue(last.queue);
    setPos(last.pos);
    setDone((d) => Math.max(0, d - 1));
    setLast(null);
    reset();
  };

  if (!queue) return <p className="p-10 text-center text-muted">Đang tải…</p>;

  if (!cur)
    return (
      <div className="pb-28">
        <PageTitle>Ôn tập</PageTitle>
        <div className="space-y-4 px-5 text-center">
          <div className="text-5xl">{done ? '🎉' : '🍵'}</div>
          <p className="text-lg font-semibold">{done ? `Xong ${done} lượt ôn!` : 'Không có thẻ nào cần ôn lúc này.'}</p>
          <p className="text-sm text-muted">Học bài mới ở Lộ trình, hoặc luyện thêm ở mục Luyện tập.</p>
          {last && (
            <button onClick={() => void undo()} className="text-sm text-accent underline">
              ↶ Hoàn tác lượt vừa rồi
            </button>
          )}
          <Link to="/course" className={`block ${primaryBtn}`}>
            Đến lộ trình
          </Link>
        </div>
      </div>
    );

  const check = s.typeBeforeFlip && cur.dir !== 'vi' ? readingCheck(cur.item) : null;
  const intervals = previewIntervals(cur.row.fsrs.state === 0 && cur.row.fsrs.reps === 0 ? undefined : cur.row);

  return (
    <div className="flex min-h-[calc(100dvh-5rem)] flex-col px-5 pt-4 pb-24">
      <div className="flex items-center gap-2 text-sm text-muted">
        <span className="font-semibold text-ink">Ôn tập</span>
        <span className="tabular-nums">
          {pos + 1}/{queue.length}
        </span>
        <span className="ml-auto">{{ jp: 'Chữ → Nghĩa', vi: 'Nghĩa → Chữ', listen: 'Nghe → Nghĩa' }[cur.dir]}</span>
        {last && (
          <button onClick={() => void undo()} className="h-9 w-9 rounded-full text-lg active:bg-line" aria-label="Hoàn tác" title="Hoàn tác">
            ↶
          </button>
        )}
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
        <div className="h-full bg-accent transition-all" style={{ width: `${(pos / queue.length) * 100}%` }} />
      </div>

      <div className="flex flex-1 flex-col items-center justify-center py-6 text-center" onClick={() => !revealed && !check && reveal()}>
        {!revealed ? (
          <Front entry={cur} edits={edits} hint={hint} onHint={() => setHint(true)} hintText={cur.item.kind === 'word' ? hintOf(cur.item.word.w, idx) : cur.item.kind === 'kanji' ? `Hán Việt: ${cur.item.kanji.hv}` : ''} />
        ) : (
          <div className="pop-in flex flex-col items-center">
            <IntroBody item={cur.item} mn={mn} edits={edits} />
            <div className="mt-4 flex gap-2">
              <SpeakButton text={speakTextOf(cur.item)} />
              <button onClick={() => void speakSlow(speakTextOf(cur.item))} className="h-11 rounded-full border border-line px-3 text-sm" aria-label="Nghe chậm">
                🐢 Chậm
              </button>
            </div>
          </div>
        )}
        {typed && (
          <p className={`mt-4 font-semibold ${typed.ok ? 'text-good' : 'text-accent'}`}>
            {typed.ok ? `✓ ${typed.text} — đúng, nên chọn Được hoặc Dễ` : `✗ Bạn gõ: ${typed.text} — nên chọn Quên`}
          </p>
        )}
      </div>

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
              className="min-w-0 flex-1 rounded-2xl border-2 border-line bg-card px-4 py-3 text-lg outline-none focus:border-accent"
            />
            <button type="submit" className="rounded-2xl bg-accent px-4 font-semibold text-white">
              Lật
            </button>
          </form>
        ) : (
          <button className={primaryBtn} onClick={reveal} autoFocus>
            Lật thẻ
          </button>
        )
      ) : (
        <div className="grid grid-cols-4 gap-2">
          {RATINGS.map((r) => (
            <button key={r.g} onClick={() => void rate(r.g)} className={`rounded-2xl py-3 font-semibold active:scale-95 ${r.cls}`}>
              {r.label}
              <span className="block text-[11px] font-normal opacity-80">{formatInterval(intervals[r.g])}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Front({ entry, edits, hint, onHint, hintText }: { entry: Entry; edits: Edits; hint: boolean; onHint: () => void; hintText: string }) {
  const { item, dir } = entry;
  if (dir === 'listen')
    return (
      <>
        <button
          onClick={(e) => {
            e.stopPropagation();
            void speak(speakTextOf(item));
          }}
          className="flex h-28 w-28 items-center justify-center rounded-full bg-accent-soft text-5xl"
          aria-label="Nghe lại"
        >
          🔊
        </button>
        <p className="mt-4 text-sm text-muted">Nghe và nhớ lại nghĩa, rồi lật thẻ</p>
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
              className="mt-2 text-sm text-accent underline"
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
      <div className={`font-jp leading-tight ${text.length > 4 ? 'text-5xl' : 'text-[6rem] leading-none'}`}>{text}</div>
      {item.kind === 'pitch' && <p className="mt-3 font-jp text-muted">{item.word.r} · trọng âm thế nào?</p>}
    </>
  );
}
