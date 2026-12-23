import { useState } from 'react';
import { Card, DrawnIcon } from './ui';

/** Câu hỏi hiểu bài: chọn một lần, hiện đáp án ngay; trả lời hết thì gọi onDone. */
export function Comprehension({ questions, onDone }: { questions: { q: string; options: string[]; answer: number }[]; onDone: () => void }) {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const n = Object.keys(answers).length;
  const right = questions.filter((q, i) => answers[i] === q.answer).length;
  return (
    <>
      {questions.map((q, qi) => (
        <Card key={qi} className="space-y-2.5">
          <p className="font-medium">
            {qi + 1}. {q.q}
          </p>
          {q.options.map((o, oi) => {
            const picked = answers[qi];
            const done = picked !== undefined;
            const tone = !done ? '' : oi === q.answer ? 'option-right' : oi === picked ? 'option-wrong' : 'option-dim';
            return (
              <button
                key={oi}
                disabled={done}
                onClick={() => {
                  const a = { ...answers, [qi]: oi };
                  setAnswers(a);
                  if (Object.keys(a).length === questions.length) onDone();
                }}
                className={`option flex min-h-12 w-full items-center gap-2 !rounded-xl px-3.5 py-2 text-left ${tone}`}
              >
                <span className="flex-1">{o}</span>
                {done && (oi === q.answer || oi === picked) && <DrawnIcon kind={oi === q.answer ? 'check' : 'cross'} />}
              </button>
            );
          })}
        </Card>
      ))}
      {n === questions.length && n > 0 && (
        <p className="pop-in rounded-2xl bg-good-soft px-4 py-3 text-center font-semibold text-good" role="status">
          Đúng {right}/{n} câu. Đã đánh dấu xong bài này.
        </p>
      )}
    </>
  );
}
