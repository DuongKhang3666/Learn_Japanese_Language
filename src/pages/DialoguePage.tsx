import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Card, Header, Segmented, SpeakButton, primaryBtn } from '../components/ui';
import { Dock } from '../components/overlay';
import { Comprehension } from '../components/Comprehension';
import { Furigana } from '../components/Furigana';
import { Icon } from '../components/Icon';
import { loadDialogues, type Dialogue } from '../data/content';
import { db } from '../db';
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
  const best = useLiveQuery(async () => (await db.scores.get(`vai:${id}`))?.best, [id]);
  const [active, setActive] = useState<number | null>(null);
  const [slow, setSlow] = useState(false);
  const [open, setOpen] = useState<Set<number>>(new Set());

  useEffect(() => void loadDialogues().then((l) => setD(l.find((x) => x.id === id) ?? null)), [id]);
  const speakers = useMemo(() => [...new Set(d?.lines.map((l) => l.s) ?? [])], [d]);
  if (d === undefined) return null;
  if (d === null) return <p className="p-10 text-center text-muted">Không tìm thấy hội thoại.</p>;

  const stop = () => {
    stopSpeaking();
    setActive(null);
  };
  const rate = slow ? Math.max(0.4, speechRate * 0.75) : speechRate;
  const say = (i: number) => speakParts([{ text: d.lines[i].ja, speaker: Math.min(1, speakers.indexOf(d.lines[i].s)) }], { rate });

  const play = async () => {
    for (let i = 0; i < d.lines.length; i++) {
      setActive(i);
      if (!(await say(i))) return;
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

      {mode === 'role' ? (
        <Scene d={d} speakers={speakers} best={best} />
      ) : (
        <>
      <ol className="space-y-3">
        {d.lines.map((l, i) => {
          const right = speakers.indexOf(l.s) % 2 === 1;
          const hidden = mode === 'listen' && !open.has(i);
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
                  <span className="text-sm text-muted">･･･</span>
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
          <button className={primaryBtn} onClick={() => (active !== null ? stop() : void play())}>
            {active !== null ? 'Dừng' : 'Nghe cả đoạn'}
          </button>
        </div>
      </Dock>
        </>
      )}
    </div>
  );
}

/** Bối cảnh trước khi nhập vai: chuyện gì đang xảy ra, mẫu câu dùng được, chọn vai. */
function Scene({ d, speakers, best }: { d: Dialogue; speakers: string[]; best?: number }) {
  return (
    <div className="page-in space-y-4">
      <p className="text-lg">{d.scene.place}</p>
      <h3 className="font-semibold">Mẫu câu dùng được</h3>
      <Card className="space-y-3">
        {d.scene.say.map((l) => (
          <div key={l.ja} className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <Furigana f={l.f} className="text-lg" />
              <p className="text-sm text-muted">{l.vi}</p>
            </div>
            <SpeakButton text={l.ja} />
          </div>
        ))}
      </Card>
      <h3 className="font-semibold">Bạn đóng vai nào?</h3>
      {[d.scene.a, d.scene.b].map((who, i) => (
        <Link key={who} to={`/role/${d.id}/${i}`} className="tap flex items-center gap-3 rounded-2xl border-[1.5px] border-line bg-card px-4 py-3">
          <span className="min-w-0 flex-1">
            <span lang="ja" className="block font-jp text-lg">{speakers[i]}</span>
            <span className="block text-sm text-muted">{who}</span>
          </span>
          <Icon name="next" className="h-4 w-4 text-muted" />
        </Link>
      ))}
      {best !== undefined && <p className="text-center text-sm text-muted">Lần nhập vai cao nhất: {best}%</p>}
    </div>
  );
}
