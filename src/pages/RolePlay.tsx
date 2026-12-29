import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Drill, type DrillView } from '../components/Drill';
import { Furigana } from '../components/Furigana';
import { Icon } from '../components/Icon';
import { RecDot, SelfGrade, useRecorder } from '../components/practice/Speak';
import { Card, Loading, SpeakButton, secondaryBtn } from '../components/ui';
import { loadDialogues, type Dialogue } from '../data/content';
import { saveScore } from '../features/sets/sets';
import { speak, speakParts, stopSpeaking } from '../lib/speech';

type Line = Dialogue['lines'][number];
/** Một lượt của mình: các câu người kia nói ngay trước đó và câu mình cần nói. */
interface Turn {
  before: Line[];
  mine: Line;
}
export function turnsOf(d: Dialogue, role: number): Turn[] {
  const me = [...new Set(d.lines.map((l) => l.s))][role];
  const out: Turn[] = [];
  let before: Line[] = [];
  for (const l of d.lines) {
    if (l.s === me) {
      out.push({ before, mine: l });
      before = [];
    } else before.push(l);
  }
  return out;
}

/** Nhập vai từng lượt: nghe người kia, tự nói câu của mình, xem câu mẫu rồi tự chấm. */
export default function RolePlay() {
  const { id, role } = useParams();
  const navigate = useNavigate();
  const r = Number(role) || 0;
  const [d, setD] = useState<Dialogue | null | undefined>(undefined);
  useEffect(() => void loadDialogues().then((l) => setD(l.find((x) => x.id === id) ?? null)), [id]);
  if (d === undefined)
    return (
      <div className="px-5 pt-16">
        <Loading rows={3} />
      </div>
    );
  if (!d) return <p className="p-10 text-center text-muted">Không tìm thấy tình huống.</p>;
  return (
    <Drill<Turn>
      key={r}
      title={`Nhập vai: ${d.titleVi}`}
      make={() => turnsOf(d, r)}
      view={(t, v) => <MyTurn t={t} v={v} speaker={1 - r} />}
      review={(t) => <Said line={t.mine} />}
      onDone={(p) => void saveScore(`vai:${d.id}`, p)}
      passNote="Bạn nói được phần lớn vai này"
      footer={
        <button className={secondaryBtn} onClick={() => navigate(`/role/${d.id}/${1 - r}`, { replace: true })}>
          Đổi vai
        </button>
      }
    />
  );
}

const Said = ({ line }: { line: Line }) => (
  <div className="flex items-start gap-3">
    <div className="min-w-0 flex-1">
      <Furigana f={line.f} className="text-xl" />
      <p className="text-sm text-muted">{line.vi}</p>
    </div>
    <SpeakButton text={line.ja} />
  </div>
);

function MyTurn({ t, v, speaker }: { t: Turn; v: DrillView; speaker: number }) {
  const rec = useRecorder();
  const [shown, setShown] = useState(false);
  const hear = () => speakParts(t.before.map((l) => ({ text: l.ja, speaker })));
  useEffect(() => {
    if (t.before.length) void hear();
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps
  const record = async () => {
    stopSpeaking();
    if (rec.on) {
      await rec.stop();
      setShown(true);
    } else await rec.start();
  };
  const compare = async () => {
    await speak(t.mine.ja);
    if (rec.url) await new Audio(rec.url).play().catch(() => {});
  };
  return (
    <div className="space-y-5">
      {t.before.length > 0 ? (
        <div className="space-y-2">
          {t.before.map((l) => (
            <div key={l.ja} className="mr-8 rounded-2xl rounded-tl-md border-[1.5px] border-line bg-card px-4 py-2.5">
              <span lang="ja" className="font-jp text-xs text-muted">{l.s}</span>
              <Said line={l} />
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted">Bạn mở lời trước.</p>
      )}
      <div className="ml-8 rounded-2xl rounded-tr-md border-[1.5px] border-accent bg-accent-soft px-4 py-3">
        <p className="text-sm font-semibold text-accent">Lượt của bạn, hãy nói bằng tiếng Nhật</p>
        <p className="mt-1 text-lg">{t.mine.vi}</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <button onClick={() => void record()} className="btn btn-plain flex items-center justify-center gap-2 !px-2">
          {rec.on ? <RecDot /> : <Icon name="mic" />} {rec.on ? 'Dừng ghi' : rec.url ? 'Ghi lại' : 'Ghi âm'}
        </button>
        <button onClick={() => (shown ? void compare() : setShown(true))} className="btn btn-plain !px-2">
          {!shown ? 'Xem câu mẫu' : rec.url ? 'Nghe mẫu và mình' : 'Nghe mẫu'}
        </button>
      </div>
      {rec.error && <p className="text-sm text-muted">{rec.error} Bạn vẫn nói rồi tự chấm được.</p>}
      {shown && (
        <Card className="page-in space-y-3">
          <Said line={t.mine} />
          <p className="text-sm text-muted">Nói khác câu mẫu mà đúng ý thì vẫn tính là nói được.</p>
        </Card>
      )}
      {shown && v.score === null && <SelfGrade onGrade={(ok) => v.onScore(ok ? 1 : 0.4)} />}
    </div>
  );
}
