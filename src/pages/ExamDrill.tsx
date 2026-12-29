import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Drill } from '../components/Drill';
import { Marked } from '../components/Marked';
import { ListenButtons, Options } from '../components/practice/Sentence';
import { Card, Loading, SpeakButton } from '../components/ui';
import { LEVELS, loadExamBank, loadReadings, type ExamBank, type Level, type Reading } from '../data/content';
import { BANK_KINDS, bankQuestions, type BankKind, type ExamQuestion, type Passage } from '../features/exam/generate';
import { shuffle } from '../features/quiz/quiz';
import { saveScore } from '../features/sets/sets';
import { speak } from '../lib/speech';

export const KINDS: Record<BankKind, { label: string; sub: string }> = {
  same: { label: 'Gần nghĩa', sub: 'Chọn cách nói cùng nghĩa với phần gạch chân' },
  use: { label: 'Cách dùng từ', sub: 'Chọn câu dùng đúng từ đã cho' },
  star: { label: 'Xếp câu ★', sub: 'Xếp bốn mảnh, chọn mảnh ở vị trí ★' },
  cloze: { label: 'Ngữ pháp trong đoạn văn', sub: 'Điền các ô trống trong một đoạn' },
  info: { label: 'Tìm thông tin', sub: 'Đọc thông báo, bảng giá, trả lời nhanh' },
  reply: { label: 'Đáp nhanh', sub: 'Nghe một câu, chọn câu đáp' },
};
/** N5 không có dạng cách dùng từ, giống đề thật. */
export const kindsOf = (lv: Level) => BANK_KINDS.filter((k) => !(k === 'use' && lv === 'n5'));
export const examScore = (lv: Level, k: BankKind) => `de:${lv}:${k}`;

type Q = ExamQuestion & { passage?: Passage };

function make(kind: BankKind, bank: ExamBank, readings: Reading[]): Q[] {
  const { questions, passages } = bankQuestions(kind, bank, readings, 0);
  if (!passages.length) return shuffle(questions).slice(0, 10);
  return shuffle(passages).flatMap((p) => questions.filter((q) => q.passageId === p.id).map((q) => ({ ...q, passage: p })));
}

/** Luyện riêng một dạng câu của đề JLPT, chấm ngay từng câu. */
export default function ExamDrill() {
  const { lv, kind } = useParams();
  return <Run key={`${lv}${kind}`} lv={lv as Level} kind={kind as BankKind} />;
}

function Run({ lv, kind }: { lv: Level; kind: BankKind }) {
  const navigate = useNavigate();
  const [data, setData] = useState<{ bank: ExamBank; readings: Reading[] } | null>(null);
  const ok = LEVELS.includes(lv) && BANK_KINDS.includes(kind);
  useEffect(() => {
    if (ok) void Promise.all([loadExamBank(), loadReadings(lv)]).then(([b, readings]) => setData({ bank: b[lv], readings }));
  }, [lv, ok]);
  if (!ok) return <p className="p-10 text-center text-muted">Không có dạng câu này.</p>;
  if (!data)
    return (
      <div className="px-5 pt-16">
        <Loading rows={3} />
      </div>
    );
  const list = kindsOf(lv);
  const after = list[list.indexOf(kind) + 1];
  return (
    <Drill<Q>
      title={`${KINDS[kind].label} ${lv.toUpperCase()}`}
      make={() => make(kind, data.bank, data.readings)}
      onDone={(p) => void saveScore(examScore(lv, kind), p)}
      next={after && { label: `Dạng tiếp: ${KINDS[after].label}`, go: () => navigate(`/exam/${lv}/${after}`, { replace: true }) }}
      review={(q) => <Answer q={q} />}
      view={(q, v) => (
        <div className="space-y-4">
          <p className="text-sm font-medium text-muted">{KINDS[kind].sub}</p>
          {q.passage && (
            <Card className="font-jp !text-lg leading-loose !font-normal">
              {q.passage.title && <div className="mb-1 !font-semibold">{q.passage.title}</div>}
              <div lang="ja" className="whitespace-pre-line">{q.passage.text}</div>
            </Card>
          )}
          {q.audio ? (
            <Heard text={q.audio} />
          ) : (
            <p lang={q.jp ? 'ja' : undefined} className={q.jp ? 'font-jp text-2xl leading-relaxed' : 'text-lg font-medium'}>
              <Marked text={q.prompt} />
            </p>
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

/** Câu nghe: tự phát một lần khi vào câu. */
function Heard({ text }: { text: string }) {
  useEffect(() => void speak(text), [text]);
  return <ListenButtons text={text} />;
}

const sayable = (q: Q) => q.audio ?? (q.kind.startsWith('Xếp câu') ? q.explain.split(' — ')[0] : q.kind === 'Cách dùng từ' ? q.options[q.answer] : null);
function Answer({ q }: { q: Q }) {
  const say = sayable(q);
  return (
    <div className="flex items-start gap-3">
      <div className="min-w-0 flex-1 space-y-1">
        <p className={q.jp || q.audio ? 'font-jp text-lg' : 'font-medium'}>{q.audio ?? <Marked text={q.prompt} />}</p>
        <p className={`text-good ${q.optionsJp ? 'font-jp text-lg' : 'font-medium'}`}>{q.options[q.answer]}</p>
        <p className="text-sm whitespace-pre-line text-muted">{q.explain}</p>
      </div>
      {say && <SpeakButton text={say} className="!bg-card" />}
    </div>
  );
}
