import { Kana } from '../Kana';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { sameOrder } from '../../features/practice/chunks';
import { grammarMeaning, wordMeaning } from '../../features/quiz/questions';
import { kanaOf, trOf, type SentQ } from '../../features/sets/build';
import { markDictation, normalizeJa, similarity, toComparable, type Dictation } from '../../features/speaking/speaking';
import { speak, speakSlow } from '../../lib/speech';
import { sayOf } from '../../lib/voice';
import type { DrillView } from '../Drill';
import { Furigana } from '../Furigana';
import { Dock } from '../overlay';
import { DrawnIcon, SpeakButton, primaryBtn } from '../ui';
import { WordTiles } from '../WordTiles';
import { SpeakPad } from './Speak';

const ASK: Record<SentQ['kind'], string> = {
  order: 'Xếp các ô thành câu đúng',
  tiles: 'Dịch câu này sang tiếng Nhật',
  'dict-tiles': 'Nghe rồi xếp lại câu',
  fill: 'Chọn từ điền vào chỗ trống',
  word: 'Nghe câu rồi chọn từ còn thiếu',
  read: 'Câu này nghĩa là gì?',
  listen: 'Nghe câu rồi chọn nghĩa đúng',
  translate: 'Dịch câu này sang tiếng Nhật',
  compose: 'Đặt một câu có dùng từ này',
  'dict-type': 'Nghe rồi viết lại cả câu',
  sentence: 'Nghe mẫu rồi đọc to câu này',
  'say-word': 'Nghe mẫu rồi đọc to từ này',
};

const Blank = ({ ja, core, fill }: { ja: string; core: string; fill?: string }) => {
  const at = ja.indexOf(core);
  return (
    <p lang="ja" className="font-jp text-2xl leading-relaxed">
      {ja.slice(0, at)}
      <span className={`mx-1 inline-block min-w-14 border-b-2 text-center ${fill ? 'border-good text-good' : 'border-accent'}`}>{fill ?? '\u3000'}</span>
      {ja.slice(at + core.length)}
    </p>
  );
};

export function ListenButtons({ text, big = true }: { text: string; big?: boolean }) {
  return (
    <div className="flex items-center justify-center gap-3">
      <SpeakButton big={big} text={text} />
      <button onClick={() => void speakSlow(text)} className="tap min-h-11 rounded-full border border-line bg-card px-4 text-sm font-medium">
        Nghe chậm
      </button>
    </div>
  );
}

/** Lời giải sau khi chấm: câu có furigana, bản dịch, và từ hoặc mẫu ngữ pháp đang luyện. */
export function SentAnswer({ q, score, note }: { q: Pick<SentQ, 'it'>; score?: number; note?: string }) {
  const { it } = q;
  const ok = score === undefined ? undefined : score >= 0.75;
  const tone = ok === undefined ? '' : `pop-in rounded-2xl p-4 ${ok ? 'bg-good-soft' : 'bg-bad-soft'}`;
  return (
    <div className={`space-y-2 ${tone}`} role={ok === undefined ? undefined : 'status'}>
      {ok !== undefined && (
        <p className={`flex items-center gap-1.5 font-semibold ${ok ? 'text-good' : 'text-bad'}`}>
          <DrawnIcon kind={ok ? 'check' : 'cross'} /> {note ?? (ok ? 'Đúng rồi!' : 'Chưa đúng')}
        </p>
      )}
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <Furigana f={it.ex!.f} className="text-lg" />
          <p className="mt-1 text-sm text-muted">{trOf(it)}</p>
        </div>
        <SpeakButton text={it.ex!.ja} className={ok === undefined ? '' : '!bg-card'} />
      </div>
      {it.word && (
        <Link to={`/word/${it.level}/${it.word.id}`} className="block text-sm">
          <span lang="ja" className="font-jp text-base font-semibold text-accent">{it.word.w}</span>
          {it.word.w !== it.word.r && <span lang="ja" className="font-jp"> ({it.word.r})</span>}: {wordMeaning(it.word)}
        </Link>
      )}
      {it.grammar && (
        <Link to={`/grammar/${it.level}/${it.grammar.id}`} className="block text-sm">
          <span lang="ja" className="font-jp text-base font-semibold text-accent">{it.grammar.p}</span>: {grammarMeaning(it.grammar)}
        </Link>
      )}
    </div>
  );
}

const Marks = ({ list, bad }: { list: { ch: string; ok: boolean }[]; bad: string }) => (
  <span lang="ja" className="font-jp text-xl tracking-wide">
    {list.map((m, i) => (
      <span key={i} className={m.ok ? 'text-good' : bad}>
        {m.ch}
      </span>
    ))}
  </span>
);

/** Một câu luyện, mọi dạng của Luyện câu, Viết câu, Nghe chép, Luyện nói và Bài tập ngữ pháp. */
export function SentenceQuestion({ q, v }: { q: SentQ; v: DrillView }) {
  const { it, kind } = q;
  const ex = it.ex!;
  const done = v.score !== null;
  const audio = kind === 'listen' || kind === 'word' || kind === 'dict-tiles' || kind === 'dict-type';
  useEffect(() => {
    if (audio) void speak(ex.ja);
    if (kind === 'sentence') void speak(ex.ja);
    if (kind === 'say-word' && it.word) void speak(sayOf(it.word));
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-5">
      <p className="text-sm font-medium text-muted">{ASK[kind]}</p>
      {audio && <ListenButtons text={ex.ja} />}
      {(kind === 'fill' || kind === 'word') && <Blank ja={ex.ja} core={it.core!} fill={done ? it.core : undefined} />}
      {kind === 'fill' && !done && <p className="text-sm text-muted">{trOf(it)}</p>}
      {kind === 'read' && !done && <Furigana f={ex.f} className="block text-2xl leading-relaxed" />}
      {(kind === 'order' || kind === 'tiles') && <p className="text-xl leading-snug font-semibold">{trOf(it)}</p>}
      {q.options && <Options q={q} v={v} jp={kind === 'fill' || kind === 'word'} />}
      {q.tokens && <TileAnswer q={q} v={v} />}
      {kind === 'dict-type' && <DictType q={q} v={v} />}
      {(kind === 'translate' || kind === 'compose') && <WriteAnswer q={q} v={v} />}
      {(kind === 'sentence' || kind === 'say-word') && <SayAnswer q={q} v={v} />}
      {done && (q.options || kind === 'dict-type') && <SentAnswer q={q} score={v.score!} note={kind === 'dict-type' ? `Đúng ${Math.round(v.score! * 100)}% số chữ` : undefined} />}
    </div>
  );
}

export function Options({ q, v, jp }: { q: { options?: string[]; answer?: number }; v: DrillView; jp: boolean }) {
  const [picked, setPicked] = useState<number | null>(null);
  const done = v.score !== null;
  return (
    <div className="space-y-2.5">
      {q.options!.map((o, i) => {
        const tone = !done ? '' : i === q.answer ? 'option-right' : i === picked ? 'option-wrong' : 'option-dim';
        return (
          <button
            key={i}
            disabled={done}
            onClick={() => {
              setPicked(i);
              navigator.vibrate?.(i === q.answer ? 12 : [25, 40, 25]);
              v.onScore(i === q.answer ? 1 : 0);
            }}
            className={`option flex min-h-13 w-full items-center gap-2 px-4 py-2.5 text-left ${jp ? 'font-jp text-xl' : ''} ${tone}`}
          >
            <span className="flex-1" lang={jp ? 'ja' : undefined}>
              {o}
            </span>
            {done && (i === q.answer || i === picked) && <DrawnIcon kind={i === q.answer ? 'check' : 'cross'} />}
          </button>
        );
      })}
    </div>
  );
}

function TileAnswer({ q, v }: { q: SentQ; v: DrillView }) {
  const [picked, setPicked] = useState<number[]>([]);
  const [how, setHow] = useState<'exact' | 'free' | false>(false);
  const done = v.score !== null;
  const right = q.tokens!.slice(0, q.need);
  const check = () => {
    // Nghe chép thì phải đúng thứ tự nghe được.
    const r = sameOrder(right, picked.map((i) => q.tokens![i]), !!q.it.ex!.o && q.kind !== 'dict-tiles');
    setHow(r);
    navigator.vibrate?.(r ? 12 : [25, 40, 25]);
    v.onScore(r ? 1 : 0);
  };
  const ready = q.kind === 'order' ? picked.length === q.need : picked.length > 0;
  return (
    <>
      <WordTiles
        tokens={q.tokens!}
        bank={q.bank!}
        need={q.need}
        tail={q.tail}
        picked={picked}
        onPicked={setPicked}
        disabled={done}
        tone={done ? (v.score ? 'good' : 'bad') : undefined}
        hint={q.kind === 'order' ? 'Chạm hoặc kéo các ô vào đây' : 'Chạm hoặc kéo vào đây, có vài ô thừa'}
      />
      {done && <SentAnswer q={q} score={v.score!} note={how === 'free' ? 'Đúng! Thứ tự này cũng được, câu mẫu là:' : undefined} />}
      {!done && (
        <Dock>
          <button className={primaryBtn} disabled={!ready} onClick={check}>
            Kiểm tra
          </button>
        </Dock>
      )}
    </>
  );
}

function JaInput({ value, onChange, disabled, onSubmit, placeholder }: { value: string; onChange: (s: string) => void; disabled: boolean; onSubmit: () => void; placeholder: string }) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing && !e.shiftKey) {
          e.preventDefault();
          onSubmit();
        }
      }}
      readOnly={disabled}
      rows={2}
      lang="ja"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      placeholder={placeholder}
      aria-label="Câu trả lời"
      className="field font-jp text-lg"
    />
  );
}

function DictType({ q, v }: { q: SentQ; v: DrillView }) {
  const [input, setInput] = useState('');
  const [res, setRes] = useState<Dictation | null>(null);
  const check = () => {
    if (!input.trim() || res) return;
    const r = markDictation({ ja: q.it.ex!.ja, kana: kanaOf(q.it) }, input);
    setRes(r);
    v.onScore(r.percent / 100);
  };
  return (
    <>
      <JaInput value={input} onChange={setInput} disabled={!!res} onSubmit={check} placeholder="Gõ câu bạn nghe được" />
      {res && res.percent < 100 && (
        <div className="space-y-2 rounded-2xl border border-line bg-card p-4 text-sm">
          <div>
            <span className="block text-muted">Câu mẫu, chữ đỏ là chữ bạn thiếu</span>
            <Marks list={res.target} bad="text-bad underline decoration-dotted" />
          </div>
          {res.mine.some((m) => !m.ok) && (
            <div>
              <span className="block text-muted">Bạn viết, chữ gạch là chữ sai hoặc thừa</span>
              <Marks list={res.mine} bad="text-bad line-through" />
            </div>
          )}
        </div>
      )}
      {!res && (
        <Dock>
          <button className={primaryBtn} disabled={!input.trim()} onClick={check}>
            Kiểm tra
          </button>
        </Dock>
      )}
    </>
  );
}

function WriteAnswer({ q, v }: { q: SentQ; v: DrillView }) {
  const { it, kind } = q;
  const [input, setInput] = useState('');
  const [hint, setHint] = useState(false);
  const [note, setNote] = useState('');
  const done = v.score !== null;
  const w = it.word!;
  const check = () => {
    if (!input.trim() || done) return;
    const mine = toComparable(input);
    if (kind === 'translate') {
      const pct = Math.round(Math.max(similarity(mine, it.ex!.ja), similarity(mine, kanaOf(it))) * 100);
      setNote(`Giống câu mẫu ${pct}%`);
      v.onScore(pct >= 95 ? 1 : pct / 100);
    } else {
      const has = [w.w, w.r].some((x) => mine.includes(normalizeJa(x))) || (it.c.startsWith('v') || it.c === 'i' ? mine.includes(normalizeJa(w.w).slice(0, -1)) || mine.includes(normalizeJa(w.r).slice(0, -1)) : false);
      const ok = has && mine.length >= normalizeJa(w.r).length + 3;
      setNote(ok ? 'Câu có dùng từ này. So với câu mẫu:' : `Câu cần có từ ${w.w} và dài hơn một chút`);
      v.onScore(ok ? 1 : 0);
    }
  };
  return (
    <>
      {kind === 'translate' ? (
        <>
          <p className="text-xl leading-snug font-semibold">{trOf(it)}</p>
          {!done &&
            (hint ? (
              <p className="text-sm">
                Dùng từ: <span lang="ja" className="font-jp text-lg text-accent">{w.w}</span> ({w.r})
              </p>
            ) : (
              <button onClick={() => setHint(true)} className="tap min-h-11 text-sm font-medium text-accent">
                Gợi ý một từ
              </button>
            ))}
        </>
      ) : (
        <div>
          <p lang="ja" className="font-jp text-4xl">{w.w}</p>
          <p className="mt-1 text-muted">
            {w.w !== w.r && <span lang="ja" className="font-jp">{w.r}: </span>}
            {wordMeaning(w)}
          </p>
        </div>
      )}
      <JaInput value={input} onChange={setInput} disabled={done} onSubmit={check} placeholder="Gõ kana, kanji hoặc romaji" />
      {done && <SentAnswer q={q} score={v.score!} note={note} />}
      {kind === 'translate' && done && v.score! < 0.95 && <p className="text-xs text-muted">Máy chấm theo độ giống câu mẫu. Cách dịch khác mà đúng vẫn có thể bị điểm thấp.</p>}
      {!done && (
        <Dock>
          <button className={primaryBtn} disabled={!input.trim()} onClick={check}>
            Kiểm tra
          </button>
        </Dock>
      )}
    </>
  );
}

function SayAnswer({ q, v }: { q: SentQ; v: DrillView }) {
  const { it, kind } = q;
  const word = kind === 'say-word';
  const t = useMemo(() => (word ? { text: it.word!.w, reading: it.word!.r, say: sayOf(it.word!) } : { text: it.ex!.ja, reading: kanaOf(it), say: it.ex!.ja }), [q]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="space-y-5 rounded-[20px] border border-line bg-card px-4 py-6 text-center">
      {word ? (
        <div>
          <p lang="ja" className="font-jp text-5xl">{t.text}</p>
          {word && it.word!.p ? <Kana w={t.text} r={t.reading} p={it.word!.p} className="mt-1 text-xl" /> : t.text !== t.reading && <p lang="ja" className="mt-1 font-jp text-lg text-muted">{t.reading}</p>}
          <p className="mt-1 text-muted">{wordMeaning(it.word!)}</p>
        </div>
      ) : (
        <div>
          <Furigana f={it.ex!.f} className="text-2xl leading-relaxed" />
          <p className="mt-2 text-sm text-muted">{trOf(it)}</p>
        </div>
      )}
      <ListenButtons text={t.say} big={false} />
      <SpeakPad text={t.text} reading={t.reading} say={t.say} kind={word ? 'word' : 'sentence'} done={v.score !== null} onScore={v.onScore} />
      {v.score !== null && <p className={`bump font-semibold ${v.score >= 0.75 ? 'text-good' : 'text-bad'}`}>{v.score >= 0.75 ? 'Đạt!' : `Rõ ${Math.round(v.score * 100)}%, nói lại hoặc sang câu sau.`}</p>}
    </div>
  );
}
