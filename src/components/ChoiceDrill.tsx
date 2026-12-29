import { useEffect } from 'react';
import { speak } from '../lib/speech';
import { Drill } from './Drill';
import { ListenButtons, Options } from './practice/Sentence';
import { SpeakButton } from './ui';

/** Câu chọn đáp án đơn giản: chữ hoặc tiếng, vài lựa chọn, lời giải một dòng. */
export interface Choice {
  ask: string;
  text?: string;
  /** text là tiếng Nhật. */
  jp?: boolean;
  sub?: string;
  /** Có audio thì phát tiếng, không hiện chữ. */
  audio?: string;
  options: string[];
  optionsJp?: boolean;
  answer: number;
  /** Dòng tiếng Nhật ở lời giải. */
  right: string;
  note: string;
  say?: string;
}

export function ChoiceDrill({ title, make, onDone, next }: { title: string; make: () => Choice[]; onDone: (percent: number) => void; next?: { label: string; go: () => void } }) {
  return (
    <Drill<Choice>
      title={title}
      make={make}
      onDone={onDone}
      next={next}
      review={(q) => <Answer q={q} />}
      view={(q, v) => (
        <div className="space-y-5">
          <p className="text-sm font-medium text-muted">{q.ask}</p>
          {q.audio ? (
            <Heard text={q.audio} />
          ) : (
            <div className="py-3 text-center">
              <p lang={q.jp ? 'ja' : undefined} className={q.jp ? 'font-jp text-4xl' : 'text-2xl font-semibold'}>{q.text}</p>
              {q.sub && <p className="mt-1 text-muted">{q.sub}</p>}
            </div>
          )}
          <Options q={q} v={v} jp={!!q.optionsJp} />
          {v.score !== null && (
            <div className={`pop-in rounded-2xl p-4 ${v.score ? 'bg-good-soft' : 'bg-bad-soft'}`} role="status">
              <Answer q={q} />
            </div>
          )}
        </div>
      )}
    />
  );
}

function Heard({ text }: { text: string }) {
  useEffect(() => void speak(text), [text]);
  return <ListenButtons text={text} />;
}

const Answer = ({ q }: { q: Choice }) => (
  <div className="flex items-start gap-3">
    <div className="min-w-0 flex-1">
      <p lang="ja" className="font-jp text-lg">{q.right}</p>
      <p className="mt-1 text-sm">{q.note}</p>
    </div>
    {q.say && <SpeakButton text={q.say} className="!bg-card" />}
  </div>
);
