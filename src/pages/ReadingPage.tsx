import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BackButton, Card, Collapse, EnTag, LevelBadge, primaryBtn, secondaryBtn, SpeakButton } from '../components/ui';
import { Sheet, toast } from '../components/overlay';
import { Comprehension } from '../components/Comprehension';
import { Icon } from '../components/Icon';
import { LEVELS, loadReadings, type Level, splitRuby, type Reading } from '../data/content';
import { extMissing, lookupExact, type DictResult } from '../features/dict/search';
import { addToReview } from '../features/review/srs';
import { readingFlag, setFlag } from '../features/course/course';
import { speakParts, splitSentences, stopSpeaking } from '../lib/speech';
import { useSettings } from '../store/settings';

export default function ReadingPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [r, setR] = useState<Reading | null | undefined>(undefined);
  const { furigana, speechRate, update } = useSettings();
  const [sel, setSel] = useState<{ i: number; res: DictResult | null | undefined } | null>(null);
  const [showVi, setShowVi] = useState(false);

  useEffect(() => {
    const lv = id?.split('-')[0] as Level;
    if (!LEVELS.includes(lv)) return setR(null);
    void loadReadings(lv).then((list) => setR(list.find((x) => x.id === id) ?? null));
  }, [id]);

  // Nghe cả bài: đọc từng câu, tô sáng câu đang đọc.
  const [playing, setPlaying] = useState<number | null>(null);
  const [slow, setSlow] = useState(false);
  const sentences = useMemo(() => splitSentences(r?.text ?? ''), [r]);
  /** Token thứ i thuộc câu nào. */
  const sentenceOf = useMemo(() => {
    const ends: number[] = [];
    let n = 0;
    for (const s of sentences) ends.push((n = r!.text.indexOf(s, n) + s.length));
    let at = 0;
    return (r?.tokens ?? []).map((t) => {
      const k = ends.findIndex((e) => at < e);
      at += t.s.length;
      return k;
    });
  }, [r, sentences]);
  const play = async () => {
    if (playing !== null) {
      stopSpeaking();
      return setPlaying(null);
    }
    const rate = slow ? Math.max(0.4, speechRate * 0.7) : speechRate;
    if (await speakParts(sentences.map((text) => ({ text })), { rate, gap: slow ? 500 : 250, onPart: setPlaying })) setPlaying(null);
  };

  if (r === undefined) return null;
  if (r === null) return <p className="p-10 text-center text-muted">Không tìm thấy bài đọc.</p>;

  const tap = async (i: number) => {
    const t = r.tokens[i];
    if (t.x) return;
    setSel({ i, res: undefined });
    const res = (t.b && (await lookupExact(t.b))) || (await lookupExact(t.s));
    setSel({ i, res });
  };

  return (
    <div className="pb-40">
      <div className="flex items-center gap-2 px-3 pt-4">
        <BackButton onClick={() => navigate(-1)} />
        <span className="text-sm text-muted">Bài đọc {r.level.toUpperCase()}</span>
        <label className="ml-auto flex items-center gap-2 pr-2 text-sm text-muted">
          <input type="checkbox" checked={furigana} onChange={(e) => update({ furigana: e.target.checked })} />
          Furigana
        </label>
      </div>
      <div className="space-y-4 px-5">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="font-jp text-2xl font-bold">{r.title}</h1>
            <p className="text-sm text-muted">{r.titleVi}</p>
          </div>
        </div>
        <div className="flex gap-3">
          <button onClick={() => void play()} className="btn btn-primary flex items-center justify-center gap-2 !py-2.5">
            <Icon name={playing === null ? 'sound' : 'close'} /> {playing === null ? 'Nghe cả bài' : 'Dừng'}
          </button>
          <button onClick={() => setSlow(!slow)} aria-pressed={slow} className={`btn btn-plain flex !w-auto shrink-0 items-center gap-1.5 !py-2 ${slow ? '!border-accent !bg-accent-soft !text-accent' : ''}`}>
            <Icon name="slow" /> Chậm
          </button>
        </div>
        <p className={`font-jp !font-normal ${r.k === 'info' ? 'rounded-2xl border border-line bg-card px-4 py-3 text-lg leading-[2.1]' : 'text-[1.3rem] leading-[2.3]'}`} lang="ja">
          {r.tokens.map((t, i) => t.s === '\n' ? <span key={i} className={`block ${r.k === 'info' ? 'my-1 border-t border-line' : 'h-4'}`} /> : (
            <span
              key={i}
              onClick={() => void tap(i)}
              className={`${t.x ? '' : 'cursor-pointer rounded-md transition-colors duration-150 active:bg-line'} ${sel?.i === i || (playing !== null && sentenceOf[i] === playing) ? 'bg-accent-soft' : ''}`}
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
        <p className="text-sm text-muted">Chạm vào một từ để xem nghĩa.</p>

        <button onClick={() => setShowVi((v) => !v)} className={secondaryBtn} aria-expanded={showVi}>
          {showVi ? 'Ẩn bản dịch' : 'Xem bản dịch'}
        </button>
        <Collapse open={showVi}>
          <Card className="leading-relaxed whitespace-pre-line">{r.vi}</Card>
        </Collapse>

        <h2 className="pt-2 font-semibold">Câu hỏi</h2>
        <Comprehension questions={r.questions} onDone={() => void setFlag(readingFlag(r.id))} />
      </div>

      {sel && <WordPopup token={r.tokens[sel.i]} res={sel.res} onClose={() => setSel(null)} />}
    </div>
  );
}

function WordPopup({ token, res, onClose }: { token: Reading['tokens'][number]; res: DictResult | null | undefined; onClose: () => void }) {
  return (
    <Sheet label="Nghĩa của từ" scrim={false} onClose={onClose}>
      <div className="pb-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2" lang="ja">
              <span className="font-jp text-3xl">{res?.word ?? token.b ?? token.s}</span>
              <span className="font-jp text-muted">{res?.reading ?? token.f}</span>
              {res && !res.unsure && <LevelBadge level={res.jlpt?.level} className="self-center" />}
            </div>
            <div className="mt-1">
              {res ? (
                <>
                  {res.lang === 'en' && <EnTag />}
                  {res.meaning}
                </>
              ) : (
                <span className="text-muted">{res === undefined ? 'Đang tra…' : extMissing ? 'Chưa có trong phần từ điển đã tải. Cần mạng để tra từ ít gặp.' : 'Không có trong từ điển'}</span>
              )}
            </div>
          </div>
          <SpeakButton text={res?.reading ?? token.f ?? token.s} />
          <button onClick={onClose} className="tap -mr-2 flex h-11 w-9 items-center justify-center text-muted" aria-label="Đóng">
            <Icon name="close" />
          </button>
        </div>
        {res?.jlpt && (
          <div className="mt-4 flex gap-3">
            <button
              onClick={() =>
                void addToReview({ kind: 'word', cardId: `word:${res.jlpt!.word.id}`, deck: `vocab-${res.jlpt!.level}`, level: res.jlpt!.level, word: res.jlpt!.word }).then((isNew) =>
                  toast(isNew ? 'Đã thêm vào ôn tập' : 'Đã có, đưa lên ôn ngay'),
                )
              }
              className={primaryBtn}
            >
              Thêm vào ôn tập
            </button>
            <Link to={`/word/${res.jlpt.level}/${res.jlpt.word.id}`} className={`${secondaryBtn} !w-auto shrink-0`}>
              Chi tiết
            </Link>
          </div>
        )}
      </div>
    </Sheet>
  );
}
