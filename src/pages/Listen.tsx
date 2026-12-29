import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Drill, type DrillView } from '../components/Drill';
import { Furigana } from '../components/Furigana';
import { Icon } from '../components/Icon';
import { Dock } from '../components/overlay';
import { ListenButtons, Options } from '../components/practice/Sentence';
import { Card, Header, Loading, primaryBtn } from '../components/ui';
import { LEVELS, loadReadingIndex, loadReadings, splitRuby, type Level, type Reading } from '../data/content';
import { shuffle } from '../features/quiz/quiz';
import { saveScore } from '../features/sets/sets';
import { speak, speakParts, splitSentences, stopSpeaking } from '../lib/speech';
import { useSettings } from '../store/settings';

type ListenQ = { options: string[]; answer: number } & ({ kind: 'ask'; q: string } | { kind: 'gap'; sentence: string; f: string; at: number; word: string });

/** Câu nghe rồi chọn từ còn thiếu: tối đa bốn câu, mỗi câu bỏ trống một từ có nghĩa. */
export function gapsOf(r: Reading, max = 4): ListenQ[] {
  const out: ListenQ[] = [];
  const pool = [...new Set(r.tokens.filter((t) => !t.x && t.s.length >= 2 && !/^[ぁ-ん]+$/.test(t.s)).map((t) => t.s))];
  const starts: number[] = [];
  r.tokens.reduce((at, t) => (starts.push(at), at + t.s.length), 0);
  let from = 0;
  for (const sentence of splitSentences(r.text)) {
    from = r.text.indexOf(sentence, from);
    const end = from + sentence.length;
    const mine = r.tokens.flatMap((t, i) => (starts[i] >= from && starts[i] + t.s.length <= end ? [{ at: starts[i] - from, t }] : []));
    from = end;
    const f = mine.map(({ t }) => (t.f ? splitRuby(t.s, t.f).map((x) => (x.ruby ? `{${x.text}|${x.ruby}}` : x.text)).join('') : t.s)).join('');
    const can = mine.filter(({ t }) => pool.includes(t.s) && sentence.split(t.s).length === 2);
    const hit = shuffle(can)[0];
    const no = shuffle(pool.filter((w) => !sentence.includes(w))).sort((a, b) => (hit ? Math.abs(a.length - hit.t.s.length) - Math.abs(b.length - hit.t.s.length) : 0));
    if (!hit || no.length < 3 || sentence.length > 60 || sentence.length < 8) continue;
    if (mine.map(({ t }) => t.s).join('') !== sentence) continue; // một ô chữ nằm vắt qua hai câu
    const options = shuffle([hit.t.s, ...no.slice(0, 3)]);
    out.push({ kind: 'gap', sentence, f, at: hit.at, word: hit.t.s, options, answer: options.indexOf(hit.t.s) });
  }
  const keep = new Set(shuffle(out.map((_, k) => k)).slice(0, max));
  return out.filter((_, k) => keep.has(k));
}

/** Nghe đoạn văn: nghe cả bài không nhìn chữ, trả lời câu hỏi, rồi nghe từng câu tìm từ còn thiếu. */
export default function ListenPage() {
  const { id } = useParams();
  return <Listen key={id} id={id!} />;
}

function Listen({ id }: { id: string }) {
  const navigate = useNavigate();
  const lv = id.split('-')[0] as Level;
  const [r, setR] = useState<Reading | null | undefined>(undefined);
  const [next, setNext] = useState<string | undefined>();
  const [started, setStarted] = useState(false);
  const { speechRate } = useSettings();
  const [slow, setSlow] = useState(false);
  const [part, setPart] = useState<number | null>(null);
  const [heard, setHeard] = useState(0);
  useEffect(() => {
    if (!LEVELS.includes(lv)) return setR(null);
    void loadReadings(lv).then((l) => setR(l.find((x) => x.id === id) ?? null));
    void loadReadingIndex().then((all) => {
      const l = all.filter((x) => x.level === lv);
      setNext(l[l.findIndex((x) => x.id === id) + 1]?.id);
    });
    return stopSpeaking;
  }, [id, lv]);
  const sentences = useMemo(() => splitSentences(r?.text ?? ''), [r]);
  if (r === undefined)
    return (
      <div className="px-5 pt-16">
        <Loading rows={3} />
      </div>
    );
  if (!r) return <p className="p-10 text-center text-muted">Không tìm thấy đoạn này.</p>;

  const play = async () => {
    if (part !== null) {
      stopSpeaking();
      return setPart(null);
    }
    const rate = slow ? Math.max(0.4, speechRate * 0.7) : speechRate;
    if (await speakParts(sentences.map((text) => ({ text })), { rate, gap: slow ? 600 : 300, onPart: setPart })) {
      setPart(null);
      setHeard((n) => n + 1);
    }
  };
  const player = (
    <Card className="flex items-center gap-4">
      <button onClick={() => void play()} aria-label={part !== null ? 'Dừng nghe' : 'Nghe cả đoạn'} className="tap flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent">
        <Icon name={part !== null ? 'close' : 'sound'} className="h-6 w-6" />
      </button>
      <div className="min-w-0 flex-1">
        <div className="font-semibold">{part !== null ? `Đang đọc câu ${part + 1}/${sentences.length}` : heard ? `Đã nghe ${heard} lần` : 'Nghe cả đoạn'}</div>
        <div className="mt-2 flex gap-1" aria-hidden>
          {sentences.map((_, i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${part !== null && i <= part ? 'bg-accent' : 'bg-line'}`} />
          ))}
        </div>
      </div>
      <button onClick={() => setSlow(!slow)} aria-pressed={slow} className="chip tap shrink-0">
        Chậm
      </button>
    </Card>
  );

  if (!started)
    return (
      <div className="space-y-4 px-5 pt-3 pb-32">
        <Header title={`Nghe đoạn ${lv.toUpperCase()}`} onBack={() => navigate(-1)} />
        <div>
          <h2 className="text-2xl font-bold">{r.titleVi}</h2>
          <p className="text-muted">
            {sentences.length} câu, {r.text.length} chữ
          </p>
        </div>
        {player}
        <Card className="space-y-2 text-sm">
          <p className="font-semibold">Nghe trước, chưa nhìn chữ</p>
          <p className="text-muted">Nghe hai, ba lần để nắm ý chính: ai, ở đâu, chuyện gì. Sau đó trả lời câu hỏi và tìm từ còn thiếu trong từng câu. Cuối bài có toàn văn.</p>
        </Card>
        <Dock>
          <button
            className={primaryBtn}
            onClick={() => {
              stopSpeaking();
              setPart(null);
              setStarted(true);
            }}
          >
            {heard ? 'Trả lời câu hỏi' : 'Vào câu hỏi'}
          </button>
        </Dock>
      </div>
    );

  return (
    <Drill<ListenQ>
      title={r.titleVi}
      make={() => [...r.questions.map((q) => ({ kind: 'ask' as const, ...q })), ...gapsOf(r)]}
      view={(q, v) => (q.kind === 'ask' ? <Ask q={q} v={v} player={player} /> : <Gap q={q} v={v} />)}
      review={(q) => (q.kind === 'ask' ? <p>{q.q} <b className="text-good">{q.options[q.answer]}</b></p> : <Furigana f={q.f} className="text-lg" />)}
      onDone={(p) => void saveScore(`ln:${id}`, p)}
      next={next ? { label: 'Đoạn tiếp', go: () => navigate(`/listen/${next}`, { replace: true }) } : undefined}
      footer={
        <button className="btn btn-plain" onClick={() => navigate(`/reading/${id}`)}>
          Đọc toàn văn
        </button>
      }
    />
  );
}

const Ask = ({ q, v, player }: { q: Extract<ListenQ, { kind: 'ask' }>; v: DrillView; player: React.ReactNode }) => (
  <div className="space-y-4">
    {player}
    <p className="text-lg font-semibold">{q.q}</p>
    <Options q={q} v={v} jp={false} />
  </div>
);

function Gap({ q, v }: { q: Extract<ListenQ, { kind: 'gap' }>; v: DrillView }) {
  useEffect(() => void speak(q.sentence), [q]);
  const done = v.score !== null;
  return (
    <div className="space-y-5">
      <p className="text-sm font-medium text-muted">Nghe câu rồi chọn từ còn thiếu</p>
      <ListenButtons text={q.sentence} />
      {done ? (
        <Furigana f={q.f} className="block text-xl leading-relaxed" />
      ) : (
        <p lang="ja" className="font-jp text-xl leading-relaxed">
          {q.sentence.slice(0, q.at)}
          <span className="mx-1 inline-block min-w-14 border-b-2 border-accent">{'\u3000'}</span>
          {q.sentence.slice(q.at + q.word.length)}
        </p>
      )}
      <Options q={q} v={v} jp />
    </div>
  );
}
