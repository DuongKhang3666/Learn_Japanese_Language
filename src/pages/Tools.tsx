import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { toHiragana } from 'wanakana';
import { Card, PageTitle, SpeakButton, primaryBtn } from '../components/ui';
import { useKanjiIndex } from '../components/KanjiBreakdown';
import { LEVELS, isKanji, type Level } from '../data/content';
import { HIRAGANA, KATAKANA } from '../data/kana';
import { db, type CardRow } from '../db';
import { customItem, type StudyItem } from '../features/decks/decks';
import { addToReview, leeches, LEECH_LAPSES, resolveItems, reviewNow, setSuspended } from '../features/review/srs';
import { wordMeaning } from '../features/quiz/questions';
import { lookupExact } from '../features/dict/search';
import { Header } from './Quiz';

type WTab = 'h' | 'k' | Level | 'learned';

/** Mục lục luyện viết: bảng chữ, kanji theo cấp, kanji trong từ đã học; sắp theo thứ tự hoặc số nét. */
export function WritingIndex() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<WTab>('h');
  const [byStrokes, setByStrokes] = useState(false);
  const idx = useKanjiIndex();
  const practiced = useLiveQuery(async () => new Set((await db.flags.where('id').startsWith('wr:').primaryKeys()).map((k) => String(k).slice(3))), []);
  const learned = useLiveQuery(async () => {
    const rows = await db.cards.where('type').anyOf('word', 'kanji').toArray();
    const items = await resolveItems(rows);
    const set = new Set<string>();
    for (const it of items.values()) {
      const text = it.kind === 'word' ? it.word.w : it.kind === 'kanji' ? it.kanji.c : '';
      for (const ch of text) if (isKanji(ch)) set.add(ch);
    }
    return set;
  }, []);

  const chars = useMemo(() => {
    if (tab === 'h') return HIRAGANA.filter((k) => k.char.length === 1).map((k) => k.char);
    if (tab === 'k') return KATAKANA.filter((k) => k.char.length === 1).map((k) => k.char);
    if (!idx) return [];
    let list = tab === 'learned' ? [...(learned ?? [])] : Object.keys(idx).filter((c) => idx[c][2] === tab);
    if (byStrokes) list = [...list].sort((a, b) => (idx[a]?.[3] ?? 99) - (idx[b]?.[3] ?? 99));
    return list;
  }, [tab, idx, learned, byStrokes]);

  const done = chars.filter((c) => practiced?.has(c)).length;

  return (
    <div className="space-y-4 px-5 pt-4 pb-28">
      <Header title="Luyện viết" onBack={() => navigate(-1)} />
      <div className="flex gap-1.5 overflow-x-auto">
        {(['h', 'k', ...LEVELS, 'learned'] as WTab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`shrink-0 rounded-lg border px-3 py-1.5 text-sm font-semibold ${t === tab ? 'border-accent bg-accent text-white' : 'border-line bg-card text-muted'}`}>
            {t === 'h' ? 'あ Hiragana' : t === 'k' ? 'ア Katakana' : t === 'learned' ? 'Đã học' : `Kanji ${t.toUpperCase()}`}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between text-sm text-muted">
        <span>
          Đã luyện {done}/{chars.length}
        </span>
        {tab !== 'h' && tab !== 'k' && (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={byStrokes} onChange={(e) => setByStrokes(e.target.checked)} className="accent-[var(--accent)]" />
            Sắp theo số nét
          </label>
        )}
      </div>
      {tab === 'learned' && chars.length === 0 && <p className="py-6 text-center text-muted">Chưa có kanji nào trong các từ đã học.</p>}
      <div className="grid grid-cols-5 gap-2">
        {chars.map((c) => (
          <Link key={c} to={`/write/${encodeURIComponent(c)}`} className={`relative flex aspect-square flex-col items-center justify-center rounded-xl border font-jp text-3xl active:scale-95 ${practiced?.has(c) ? 'border-good/50 bg-good-soft' : 'border-line bg-card'}`}>
            {c}
            {idx?.[c] && <span className="absolute right-1 bottom-0.5 font-sans text-[9px] text-muted">{idx[c][3]}</span>}
          </Link>
        ))}
      </div>
    </div>
  );
}

/** Từ của tôi: danh sách từ tự thêm. */
export function MyWords() {
  const navigate = useNavigate();
  const list = useLiveQuery(() => db.custom.orderBy('id').reverse().toArray(), []);
  const inReview = useLiveQuery(async () => new Set((await db.cards.where('deck').equals('custom').primaryKeys()).map(String)), []);
  return (
    <div className="space-y-4 px-5 pt-4 pb-28">
      <Header title="Từ của tôi" onBack={() => navigate(-1)} />
      <Link to="/add" className={`block ${primaryBtn}`}>
        + Thêm từ mới
      </Link>
      {list?.length === 0 && <p className="py-6 text-center text-sm text-muted">Chưa có từ nào. Gặp từ lạ ngoài đời thì thêm vào đây để ôn.</p>}
      <Card className="divide-y divide-line p-0">
        {list?.map((w) => (
          <div key={w.id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <div>
                <span className="font-jp text-xl">{w.w || w.r}</span> {w.w && w.r !== w.w && <span className="font-jp text-sm text-muted">{w.r}</span>}
              </div>
              <div className="text-sm">{w.meaning}</div>
              {w.note && <div className="text-xs text-muted">{w.note}</div>}
            </div>
            {inReview?.has(`custom:${w.id}`) ? (
              <span className="text-xs text-good">đang ôn</span>
            ) : (
              <button onClick={() => void addToReview(customItem(w))} className="rounded-lg border border-line px-2 py-1 text-xs">
                + Ôn
              </button>
            )}
            <SpeakButton text={w.r || w.w} className="h-9 w-9" />
            <button
              onClick={async () => {
                if (!confirm(`Xoá từ「${w.w || w.r}」?`)) return;
                await db.transaction('rw', db.custom, db.cards, async () => {
                  await db.custom.delete(w.id!);
                  await db.cards.delete(`custom:${w.id}`);
                });
              }}
              className="h-9 w-9 text-lg text-muted"
              aria-label="Xoá"
            >
              🗑
            </button>
          </div>
        ))}
      </Card>
    </div>
  );
}

/** Thêm từ gặp ngoài đời. Gõ từ thì tự gợi ý cách đọc và nghĩa từ từ điển. */
export function AddWord() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [w, setW] = useState(params.get('w') ?? '');
  const [r, setR] = useState(params.get('r') ?? '');
  const [meaning, setMeaning] = useState(params.get('m') ?? '');
  const [note, setNote] = useState('');
  const [review, setReview] = useState(true);
  const [suggest, setSuggest] = useState<{ reading: string; meaning: string } | null>(null);

  useEffect(() => {
    const t = setTimeout(async () => {
      const hit = w.trim() ? await lookupExact(w.trim()) : null;
      setSuggest(hit ? { reading: hit.reading ?? '', meaning: hit.meaning } : null);
    }, 300);
    return () => clearTimeout(t);
  }, [w]);

  const save = async () => {
    const reading = /[a-z]/i.test(r) ? toHiragana(r) : r;
    const word = /[a-z]/i.test(w) ? toHiragana(w) : w;
    const id = await db.custom.add({ w: word.trim(), r: reading.trim() || word.trim(), meaning: meaning.trim(), note: note.trim(), at: Date.now() });
    if (review) await addToReview(customItem({ id, w: word.trim(), r: reading.trim() || word.trim(), meaning: meaning.trim(), note, at: 0 }));
    navigate('/mywords', { replace: true });
  };

  const field = 'w-full rounded-xl border-2 border-line bg-card px-3 py-2.5 outline-none focus:border-accent';
  return (
    <div className="space-y-4 px-5 pt-4 pb-28">
      <Header title="Thêm từ mới" onBack={() => navigate(-1)} />
      <label className="block space-y-1">
        <span className="text-sm text-muted">Từ (kanji/kana)</span>
        <input value={w} onChange={(e) => setW(e.target.value)} lang="ja" className={`${field} font-jp text-xl`} />
      </label>
      {suggest && (
        <button
          onClick={() => {
            setR(suggest.reading);
            if (!meaning) setMeaning(suggest.meaning);
          }}
          className="w-full rounded-xl bg-accent-soft/60 px-3 py-2 text-left text-sm"
        >
          Gợi ý từ điển: <span className="font-jp">{suggest.reading}</span> · {suggest.meaning} <span className="text-accent">(dùng)</span>
        </button>
      )}
      <label className="block space-y-1">
        <span className="text-sm text-muted">Cách đọc (kana hoặc romaji)</span>
        <input value={r} onChange={(e) => setR(e.target.value)} lang="ja" autoCapitalize="none" className={`${field} font-jp text-lg`} />
      </label>
      <label className="block space-y-1">
        <span className="text-sm text-muted">Nghĩa</span>
        <input value={meaning} onChange={(e) => setMeaning(e.target.value)} className={field} />
      </label>
      <label className="block space-y-1">
        <span className="text-sm text-muted">Ghi chú (gặp ở đâu, câu ví dụ…)</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} className={field} />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={review} onChange={(e) => setReview(e.target.checked)} className="accent-[var(--accent)]" />
        Thêm vào ôn tập
      </label>
      <button className={primaryBtn} disabled={!(w.trim() || r.trim()) || !meaning.trim()} onClick={() => void save()}>
        Lưu
      </button>
    </div>
  );
}

/** Từ hay quên: quên từ 3 lần trở lên, hoặc đang tạm ẩn. */
export function Leeches() {
  const navigate = useNavigate();
  const data = useLiveQuery(async () => {
    const rows = await leeches();
    const items = await resolveItems(rows);
    return rows.flatMap((row) => (items.has(row.id) ? [{ row, item: items.get(row.id)! }] : []));
  }, []);
  return (
    <div className="space-y-4 px-5 pt-4 pb-28">
      <Header title="Từ hay quên" onBack={() => navigate(-1)} />
      <p className="text-sm text-muted">Các mục đã quên từ {LEECH_LAPSES} lần. Nên xem lại kỹ (mẹo nhớ, câu ví dụ) rồi ôn riêng, hoặc tạm ẩn khỏi lịch ôn.</p>
      {data?.length === 0 && <p className="py-6 text-center text-muted">Chưa có mục nào hay quên. Tốt lắm!</p>}
      <Card className="divide-y divide-line p-0">
        {data?.map(({ row, item }) => (
          <LeechRow key={row.id} row={row} item={item} />
        ))}
      </Card>
    </div>
  );
}

function LeechRow({ row, item }: { row: CardRow; item: StudyItem }) {
  const text = item.kind === 'kana' ? item.kana.char : item.kind === 'kanji' ? item.kanji.c : item.kind === 'grammar' ? item.grammar.p : item.word.w;
  const sub = item.kind === 'kana' ? item.kana.romaji : item.kind === 'kanji' ? item.kanji.hv : item.kind === 'grammar' ? (item.grammar.vi ?? item.grammar.en) : `${item.word.r} · ${wordMeaning(item.word)}`;
  return (
    <div className={`flex items-center gap-3 px-4 py-3 ${row.suspended ? 'opacity-60' : ''}`}>
      <div className="min-w-0 flex-1">
        <div className="font-jp text-xl">{text}</div>
        <div className="truncate text-sm text-muted">{sub}</div>
        <div className="text-xs text-accent">
          Quên {row.fsrs.lapses} lần{row.suspended ? ' · đang tạm ẩn' : ''}
        </div>
      </div>
      <button onClick={() => void reviewNow(row.id)} className="rounded-lg border border-line px-2 py-1 text-xs">
        Ôn ngay
      </button>
      <button onClick={() => void setSuspended(row.id, !row.suspended)} className="rounded-lg border border-line px-2 py-1 text-xs">
        {row.suspended ? 'Bỏ ẩn' : 'Tạm ẩn'}
      </button>
    </div>
  );
}

const MORE: { to: string; icon: string; label: string; sub: string }[] = [
  { to: '/chart', icon: 'あ', label: 'Bảng chữ cái', sub: 'Hiragana, Katakana, mẹo nhớ' },
  { to: '/practice', icon: '🎯', label: 'Luyện tập', sub: 'Trắc nghiệm, luyện câu, thi thử, bài đọc…' },
  { to: '/decks', icon: '🗂', label: 'Học theo bộ', sub: 'Chọn bộ kana/từ/kanji/ngữ pháp/trọng âm để học' },
  { to: '/stats', icon: '📊', label: 'Tiến độ', sub: 'Chuỗi ngày, XP, tỉ lệ nhớ, huy hiệu' },
  { to: '/mywords', icon: '★', label: 'Từ của tôi', sub: 'Từ tự thêm' },
  { to: '/leeches', icon: '🧩', label: 'Từ hay quên', sub: 'Ôn riêng hoặc tạm ẩn' },
  { to: '/settings', icon: '⚙️', label: 'Cài đặt', sub: 'Số mục mới, ghi nhớ, giọng đọc, giao diện, sao lưu' },
];

export function More() {
  return (
    <div className="pb-28">
      <PageTitle>Thêm</PageTitle>
      <div className="space-y-2 px-5">
        {MORE.map((m) => (
          <Link key={m.to} to={m.to} className="flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 active:scale-[0.99]">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft font-jp text-lg">{m.icon}</span>
            <div>
              <div className="font-semibold">{m.label}</div>
              <div className="text-sm text-muted">{m.sub}</div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
