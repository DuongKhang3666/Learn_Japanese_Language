import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Card, SpeakButton } from '../components/ui';
import { loadReadings, splitRuby, type Reading } from '../data/content';
import { lookupExact, type DictResult } from '../features/dict/search';
import { addToReview } from '../features/review/srs';
import { readingFlag, setFlag } from '../features/course/course';
import { speakSlow } from '../lib/speech';
import { useSettings } from '../store/settings';

export default function ReadingPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [r, setR] = useState<Reading | null | undefined>(undefined);
  const { furigana, update } = useSettings();
  const [sel, setSel] = useState<{ i: number; res: DictResult | null } | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [showVi, setShowVi] = useState(false);

  useEffect(() => {
    void loadReadings().then((list) => setR(list.find((x) => x.id === id) ?? null));
  }, [id]);

  if (r === undefined) return null;
  if (r === null) return <p className="p-10 text-center text-muted">Không tìm thấy bài đọc.</p>;

  const tap = async (i: number) => {
    const t = r.tokens[i];
    if (t.x) return;
    setSel({ i, res: null });
    const res = (t.b && (await lookupExact(t.b))) || (await lookupExact(t.s));
    setSel({ i, res });
  };

  return (
    <div className="pb-40">
      <div className="flex items-center gap-2 px-3 pt-4">
        <button onClick={() => navigate(-1)} className="flex h-10 w-10 items-center justify-center rounded-full text-2xl text-muted" aria-label="Quay lại">
          ‹
        </button>
        <span className="text-sm text-muted">Bài đọc {r.level.toUpperCase()}</span>
        <label className="ml-auto flex items-center gap-2 pr-2 text-sm text-muted">
          <input type="checkbox" checked={furigana} onChange={(e) => update({ furigana: e.target.checked })} className="accent-[var(--accent)]" />
          Furigana
        </label>
      </div>
      <div className="space-y-4 px-5">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="font-jp text-2xl font-bold">{r.title}</h1>
            <p className="text-sm text-muted">{r.titleVi}</p>
          </div>
          <SpeakButton text={r.text} className="ml-auto" />
          <button onClick={() => void speakSlow(r.text)} className="h-11 rounded-full border border-line px-3 text-sm" aria-label="Nghe chậm">
            🐢
          </button>
        </div>
        <p className="font-jp text-xl leading-[2.4]" lang="ja">
          {r.tokens.map((t, i) => (
            <span
              key={i}
              onClick={() => void tap(i)}
              className={t.x ? '' : `cursor-pointer rounded ${sel?.i === i ? 'bg-accent-soft' : 'active:bg-line'}`}
            >
              {t.f && furigana
                ? splitRuby(t.s, t.f).map((p, k) =>
                    p.ruby ? (
                      <ruby key={k}>
                        {p.text}
                        <rt className="text-[0.5em] text-muted">{p.ruby}</rt>
                      </ruby>
                    ) : (
                      <span key={k}>{p.text}</span>
                    ),
                  )
                : t.s}
            </span>
          ))}
        </p>
        <p className="text-xs text-muted">Chạm vào một từ để xem nghĩa.</p>

        <button onClick={() => setShowVi((v) => !v)} className="w-full rounded-2xl border border-line py-3 text-sm">
          {showVi ? 'Ẩn bản dịch' : 'Xem bản dịch'}
        </button>
        {showVi && <Card className="text-sm leading-relaxed">{r.vi}</Card>}

        <h2 className="pt-2 font-semibold">Câu hỏi</h2>
        {r.questions.map((q, qi) => (
          <Card key={qi} className="space-y-2">
            <p className="font-medium">
              {qi + 1}. {q.q}
            </p>
            {q.options.map((o, oi) => {
              const picked = answers[qi];
              const done = picked !== undefined;
              const tone = !done ? 'border-line' : oi === q.answer ? 'border-good bg-good-soft text-good' : oi === picked ? 'border-accent bg-accent-soft text-accent' : 'border-line opacity-60';
              return (
                <button key={oi} disabled={done} onClick={() => {
                  const a = { ...answers, [qi]: oi };
                  setAnswers(a);
                  if (Object.keys(a).length === r.questions.length) void setFlag(readingFlag(r.id));
                }} className={`block w-full rounded-xl border px-3 py-2 text-left text-sm ${tone}`}>
                  {o}
                </button>
              );
            })}
          </Card>
        ))}
      </div>

      {sel && <WordPopup token={r.tokens[sel.i]} res={sel.res} onClose={() => setSel(null)} />}
    </div>
  );
}

function WordPopup({ token, res, onClose }: { token: Reading['tokens'][number]; res: DictResult | null; onClose: () => void }) {
  const [added, setAdded] = useState<string | null>(null);
  return (
    <div className="pb-safe fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md px-3 pb-3">
      <div className="pop-in rounded-2xl border border-line bg-card p-4 shadow-lg">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2">
              <span className="font-jp text-2xl">{res?.word ?? token.b ?? token.s}</span>
              <span className="font-jp text-sm text-muted">{res?.reading ?? token.f}</span>
            </div>
            <div className="mt-1 text-sm">
              {res ? (
                <>
                  {res.lang === 'en' && <span className="mr-1 rounded bg-line px-1 text-[10px] text-muted">EN</span>}
                  {res.meaning}
                </>
              ) : (
                <span className="text-muted">Đang tra… (hoặc không có trong từ điển)</span>
              )}
            </div>
          </div>
          <SpeakButton text={res?.reading ?? token.f ?? token.s} className="h-9 w-9" />
          <button onClick={onClose} className="h-9 w-9 text-xl text-muted" aria-label="Đóng">
            ×
          </button>
        </div>
        {res?.jlpt && (
          <div className="mt-3 flex gap-2">
            <button
              onClick={() =>
                void addToReview({ kind: 'word', cardId: `word:${res.jlpt!.word.id}`, deck: `vocab-${res.jlpt!.level}`, level: res.jlpt!.level, word: res.jlpt!.word }).then((isNew) =>
                  setAdded(isNew ? 'Đã thêm vào ôn tập' : 'Đã có, đưa lên ôn ngay'),
                )
              }
              className="flex-1 rounded-xl bg-accent py-2 text-sm font-semibold text-white"
            >
              + Ôn tập
            </button>
            <Link to={`/word/${res.jlpt.level}/${res.jlpt.word.id}`} className="flex-1 rounded-xl border border-line py-2 text-center text-sm">
              Chi tiết
            </Link>
          </div>
        )}
        {added && <p className="mt-2 text-sm text-good">{added}</p>}
      </div>
    </div>
  );
}
