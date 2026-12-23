import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Header, Segmented, primaryBtn } from '../components/ui';
import { Dock } from '../components/overlay';
import { Comprehension } from '../components/Comprehension';
import { Furigana } from '../components/Furigana';
import { Icon } from '../components/Icon';
import { loadDialogues, type Dialogue } from '../data/content';
import { dialogueFlag, setFlag } from '../features/course/course';
import { speakParts, stopSpeaking } from '../lib/speech';
import { useSettings } from '../store/settings';

type Mode = 'read' | 'listen' | 'role';

/** Hội thoại: đọc có dịch, nghe không nhìn chữ, hoặc nhập vai một người. */
export default function DialoguePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { speechRate } = useSettings();
  const [d, setD] = useState<Dialogue | null | undefined>(undefined);
  const [mode, setMode] = useState<Mode>('listen');
  const [role, setRole] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const [slow, setSlow] = useState(false);
  const [open, setOpen] = useState<Set<number>>(new Set());
  const resume = useRef<(() => void) | null>(null);
  const [yourTurn, setYourTurn] = useState(false);

  useEffect(() => void loadDialogues().then((l) => setD(l.find((x) => x.id === id) ?? null)), [id]);
  const speakers = useMemo(() => [...new Set(d?.lines.map((l) => l.s) ?? [])], [d]);
  if (d === undefined) return null;
  if (d === null) return <p className="p-10 text-center text-muted">Không tìm thấy hội thoại.</p>;

  const stop = () => {
    stopSpeaking();
    resume.current = null;
    setYourTurn(false);
    setActive(null);
  };
  const rate = slow ? Math.max(0.4, speechRate * 0.75) : speechRate;
  const say = (i: number) => speakParts([{ text: d.lines[i].ja, speaker: Math.min(1, speakers.indexOf(d.lines[i].s)) }], { rate });

  const play = async () => {
    for (let i = 0; i < d.lines.length; i++) {
      setActive(i);
      if (mode === 'role' && speakers.indexOf(d.lines[i].s) === role) {
        // Tới lượt mình: chờ người học tự nói rồi bấm tiếp.
        setYourTurn(true);
        const go = await new Promise<boolean>((r) => {
          resume.current = () => r(true);
        });
        setYourTurn(false);
        if (!go) return;
      } else if (!(await say(i))) return;
      await new Promise((r) => setTimeout(r, 300));
    }
    setActive(null);
  };

  return (
    <div className="space-y-4 px-5 pt-3 pb-48">
      <Header title={`Hội thoại ${d.level.toUpperCase()}`} onBack={() => navigate(-1)} />
      <div>
        <h2 className="font-jp text-2xl font-bold">{d.title}</h2>
        <p className="text-muted">{d.titleVi}</p>
      </div>
      <Segmented<Mode>
        label="Cách học"
        value={mode}
        onChange={(m) => {
          stop();
          setMode(m);
          setOpen(new Set());
        }}
        options={[
          { value: 'listen', label: 'Nghe' },
          { value: 'read', label: 'Đọc' },
          { value: 'role', label: 'Nhập vai' },
        ]}
      />
      {mode === 'listen' && <p className="text-sm text-muted">Nghe trước, chưa nhìn chữ. Chạm vào một câu để xem câu đó.</p>}
      {mode === 'role' && (
        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted">Bạn đóng vai</span>
          {speakers.map((s, i) => (
            <button key={s} onClick={() => (stop(), setRole(i))} aria-pressed={i === role} className={'chip tap font-jp'}>
              {s}
            </button>
          ))}
        </div>
      )}

      <ol className="space-y-3">
        {d.lines.map((l, i) => {
          const right = speakers.indexOf(l.s) % 2 === 1;
          const mine = mode === 'role' && speakers.indexOf(l.s) === role;
          const hidden = (mode === 'listen' || mine) && !open.has(i);
          return (
            <li key={i} className={`flex flex-col ${right ? 'items-end' : 'items-start'}`}>
              <span className="px-2 font-jp text-xs text-muted">{l.s}</span>
              <button
                onClick={() => {
                  if (hidden) return setOpen(new Set(open).add(i));
                  if (active === null) void say(i);
                }}
                className={`tap max-w-[88%] rounded-2xl border-[1.5px] px-4 py-2.5 text-left ${right ? 'rounded-tr-md' : 'rounded-tl-md'} ${active === i ? 'border-accent bg-accent-soft' : right ? 'border-line bg-line/40' : 'border-line bg-card'}`}
              >
                {hidden ? (
                  <span className="text-sm text-muted">{mine ? l.vi : '･･･'}</span>
                ) : (
                  <>
                    <Furigana f={l.f} className="text-lg" />
                    <span className="mt-0.5 block text-sm text-muted">{l.vi}</span>
                  </>
                )}
              </button>
            </li>
          );
        })}
      </ol>

      <h2 className="pt-2 text-base font-bold">Câu hỏi</h2>
      <Comprehension questions={d.questions} onDone={() => void setFlag(dialogueFlag(d.id))} />

      <Dock>
        <div className="flex gap-3">
          <button onClick={() => setSlow(!slow)} aria-pressed={slow} className={`btn btn-plain flex !w-auto shrink-0 items-center gap-1.5 ${slow ? '!border-accent !bg-accent-soft !text-accent' : ''}`}>
            <Icon name="slow" /> Chậm
          </button>
          <button className={primaryBtn} onClick={() => (yourTurn ? resume.current?.() : active !== null ? stop() : void play())}>
            {yourTurn ? 'Tôi nói xong, tiếp' : active !== null ? 'Dừng' : mode === 'role' ? 'Bắt đầu nhập vai' : 'Nghe cả đoạn'}
          </button>
        </div>
      </Dock>
    </div>
  );
}
