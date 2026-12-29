import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Card, Cells, DrawnIcon, Progress, Ring, SectionTitle, SkillIcon, primaryBtn, type Skill } from '../components/ui';
import { OfflineStrip } from '../components/Offline';
import { Icon, type IconName } from '../components/Icon';
import { ThemeToggle } from '../components/ThemePicker';
import { TOPIC_HUE } from '../data/topics';
import { db } from '../db';
import { xpOf, type XpInfo } from '../features/achievements/achievements';
import { downloadBackup } from '../features/backup/backup';
import { doneIds, itemHead, itemRoute, lessonItems, levelPath, nextItem, type PathItem } from '../features/course/course';
import { computeStreak, startOfDay } from '../features/review/srs';
import { useCountUp } from '../lib/motion';
import { isIOS, isNative, isStandalone } from '../lib/platform';
import { hasJapaneseVoice, speechSupported } from '../lib/speech';
import { useSettings } from '../store/settings';

function greeting() {
  const h = new Date().getHours();
  if (h >= 4 && h <= 10) return 'Chào buổi sáng';
  if (h >= 11 && h <= 13) return 'Chào buổi trưa';
  if (h >= 14 && h <= 17) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

/** Bảy ngày gần nhất, cũ trước mới sau. */
function weekOf(times: number[], now: number) {
  const have = new Set(times.filter((t) => t > now - 9 * 86_400_000).map(startOfDay));
  const today = startOfDay(now);
  return Array.from({ length: 7 }, (_, i) => {
    const d = startOfDay(today - (6 - i) * 86_400_000 + 43_200_000);
    return { label: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][new Date(d).getDay()], on: have.has(d), today: d === today };
  });
}

const PRACTICE: { to: string; icon: IconName; label: string; skill: Skill }[] = [
  { to: '/chart', icon: 'grid', label: 'Bảng chữ', skill: 'word' },
  { to: '/write', icon: 'pen', label: 'Viết chữ', skill: 'word' },
  { to: '/radicals', icon: 'brain', label: 'Bộ thủ', skill: 'word' },
  { to: '/quiz', icon: 'quiz', label: 'Trắc nghiệm', skill: 'word' },
  { to: '/sentences', icon: 'puzzle', label: 'Luyện câu', skill: 'grammar' },
  { to: '/sentence-writing', icon: 'note', label: 'Viết câu', skill: 'grammar' },
  { to: '/confuse', icon: 'target', label: 'Từ dễ nhầm', skill: 'grammar' },
  { to: '/speak', icon: 'mic', label: 'Luyện nói', skill: 'grammar' },
  { to: '/dictation', icon: 'repeat', label: 'Nghe chép', skill: 'text' },
  { to: '/listen', icon: 'sound', label: 'Nghe đoạn', skill: 'text' },
  { to: '/readings', icon: 'book', label: 'Bài đọc', skill: 'text' },
  { to: '/dialogues', icon: 'chat', label: 'Hội thoại', skill: 'text' },
];

const WIDE: { to: string; icon: IconName; label: string }[] = [
  { to: '/exam', icon: 'trophy', label: 'Thi thử JLPT' },
  { to: '/conjugate', icon: 'repeat', label: 'Chia từ' },
  { to: '/numbers', icon: 'grid', label: 'Số đếm' },
  { to: '/mywords', icon: 'star', label: 'Từ của tôi' },
];

export default function Home() {
  const s = useSettings();
  const data = useLiveQuery(async () => {
    const now = Date.now();
    const t0 = startOfDay(now);
    const [times, lessons, flags, scores, due, newToday, anyCard] = await Promise.all([
      db.reviews.orderBy('at').keys() as Promise<number[]>,
      db.lessons.toArray(),
      db.flags.toArray(),
      db.scores.toArray(),
      db.cards.where('due').belowOrEqual(now).filter((c) => !c.suspended).count(),
      db.cards.where('introducedAt').aboveOrEqual(t0).filter((c) => c.type === 'word').count(),
      db.cards.count(),
    ]);
    return {
      streak: computeStreak(times, now),
      reviewsToday: times.filter((t) => t >= t0).length,
      xp: xpOf(times, lessons, flags, scores, now),
      due,
      newToday,
      week: weekOf(times, now),
      anyCard,
      done: new Set([...lessons.map((l) => l.id), ...flags.map((f) => f.id)]),
    };
  }, []);
  const [next, setNext] = useState<{ item: PathItem; known: Set<string> } | null | undefined>(undefined);
  const [noVoice, setNoVoice] = useState(false);

  useEffect(() => {
    if (data)
      void doneIds()
        .then(nextItem)
        .then(async (item) => {
          if (!item) return setNext(null);
          const rows = await db.cards.bulkGet(lessonItems(item).map((it) => it.cardId));
          setNext({ item, known: new Set(rows.flatMap((r) => (r ? [r.id] : []))) });
        });
  }, [data?.done.size, data?.anyCard]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!speechSupported()) return setNoVoice(true);
    const t = setTimeout(() => void hasJapaneseVoice().then((ok) => setNoVoice(!ok)), 1200);
    return () => clearTimeout(t);
  }, []);

  if (!data) return null;
  const goal = Math.max(1, s.newWords);
  const backupDays = s.lastBackupAt ? Math.floor((Date.now() - s.lastBackupAt) / 86_400_000) : null;
  const remindBackup = data.anyCard > 0 && (backupDays === null || backupDays >= 7) && Date.now() > s.backupSnoozeUntil;

  return (
    <div className="space-y-4 px-5 pt-6 pb-28">
      <header className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <h1 className="text-[1.45rem] leading-tight font-bold tracking-tight">{greeting()}</h1>
          <p className="text-sm text-muted">
            <span lang="ja" className="font-jp">頑張って！</span> Cố lên nào!
          </p>
        </div>
        <ThemeToggle />
        <Link to="/stats" aria-label={`Chuỗi ${data.streak} ngày học liên tiếp, mở tiến độ`} className={`tap flex min-h-11 shrink-0 items-center gap-1 rounded-full pr-3 pl-2.5 text-sm whitespace-nowrap ${data.reviewsToday ? 'bg-warn-soft text-warn' : 'bg-line/60 text-muted'}`}>
          <Icon name="flame" className="h-5 w-5" />
          <b className="text-base"><SinceLast id="streak" value={data.streak} /></b> ngày
        </Link>
      </header>

      {next && <NextCard next={next.item} known={next.known} first={data.done.size === 0} newToday={data.newToday} goal={goal} due={data.due} />}
      <OfflineStrip />
      <TodayCard newToday={data.newToday} goal={goal} due={data.due} week={data.week} xp={data.xp} />

      {!isNative && isIOS && !isStandalone && !s.installHintDismissed && (
        <Card className="flex gap-2 border-accent/30 bg-accent-soft">
          <div className="text-sm">
            <div className="font-semibold">Cài app lên màn hình chính</div>
            Trong Safari, bấm <b>Chia sẻ</b> → <b>Thêm vào MH chính</b>. App mở toàn màn hình và dùng được khi không có mạng.
          </div>
          <button onClick={() => s.update({ installHintDismissed: true })} className="-mt-2 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center text-muted" aria-label="Ẩn gợi ý">
            <Icon name="close" />
          </button>
        </Card>
      )}

      {remindBackup && (
        <Card className="border-warn/40 bg-warn-soft text-sm">
          <div className="font-semibold text-warn">{backupDays === null ? 'Bạn chưa sao lưu tiến độ lần nào' : `Đã ${backupDays} ngày chưa sao lưu`}</div>
          <p className="mt-1">Tiến độ chỉ nằm trên máy này. Xoá dữ liệu trình duyệt hay gỡ app là mất hết.</p>
          <div className="mt-2 flex gap-2">
            <button onClick={() => void downloadBackup()} className="tap min-h-11 rounded-xl bg-accent px-4 font-semibold text-on-accent">
              Sao lưu ngay
            </button>
            <button onClick={() => s.update({ backupSnoozeUntil: Date.now() + 3 * 86_400_000 })} className="min-h-11 px-3 text-muted">
              Để sau
            </button>
          </div>
        </Card>
      )}

      {noVoice && (
        <Link to="/settings?mo=sound" className="tap flex items-center gap-2 rounded-2xl border border-warn/40 bg-warn-soft px-4 py-3 text-sm text-warn">
          <span className="flex-1">Máy chưa có giọng đọc tiếng Nhật nên chưa nghe được phát âm. Xem cách cài</span>
          <Icon name="next" className="h-4 w-4" />
        </Link>
      )}

      <SectionTitle>Luyện tập</SectionTitle>
      <Card className="grid grid-cols-4 gap-y-1 !px-1.5 !py-3">
        {PRACTICE.map((t) => (
          <Link key={t.to} to={t.to} className="tap flex flex-col items-center gap-1.5 rounded-2xl py-2">
            <SkillIcon icon={t.icon} skill={t.skill} className="h-12 w-12 rounded-2xl" />
            <span className="text-center text-xs font-medium">{t.label}</span>
          </Link>
        ))}
      </Card>
      <div className="grid grid-cols-2 gap-3">
        {WIDE.map((t) => (
          <Link key={t.to} to={t.to} className="tap flex items-center gap-2.5 rounded-[20px] border border-line bg-card p-3 text-sm font-semibold">
            <SkillIcon icon={t.icon} skill="plain" className="h-10 w-10 rounded-[14px]" />
            {t.label}
          </Link>
        ))}
      </div>
    </div>
  );
}

const lastSeen = new Map<string, number>();
/** Số chạy từ giá trị lần trước nhìn thấy tới giá trị mới, để thấy mình vừa thêm được bao nhiêu. */
function SinceLast({ id, value }: { id: string; value: number }) {
  const [from] = useState(() => lastSeen.get(id) ?? value);
  useEffect(() => void lastSeen.set(id, value), [id, value]);
  return <span className="tabular-nums">{useCountUp(value, 900, from)}</span>;
}

/** Việc nên làm tiếp: bảng đen với một nút lớn duy nhất, đứng đầu trang. */
function NextCard({ next, known, first, newToday, goal, due }: { next: PathItem; known: Set<string>; first: boolean; newToday: number; goal: number; due: number }) {
  const navigate = useNavigate();
  const h = itemHead(next, known);
  const rest = newToday >= goal && next.kind === 'vocab';
  // Đã đủ từ mới mà còn thẻ đến hạn: việc chính là ôn, học thêm thành nút phụ.
  if (rest && due > 0)
    return (
      <Hero where={`Đã đủ ${newToday} từ mới hôm nay`} title={`Ôn ${due} thẻ đến hạn`} sub="Ôn xong rồi để mai học tiếp, đừng học dồn." char="復" cta="Ôn tập ngay" to="/review">
        <Link to={itemRoute(next)} className="tap flex min-h-11 items-center justify-center font-medium text-board-ink">
          Vẫn học bài mới
        </Link>
      </Hero>
    );
  if (first)
    return (
      <Hero {...h} where="Bắt đầu từ đây" cta="Bắt đầu học" to={itemRoute(next)}>
        {next.kind === 'kana' && (
          <button onClick={() => void levelPath('n5').then((l) => navigate(itemRoute(l[0])))} className="tap flex min-h-11 w-full items-center justify-center font-medium text-board-ink">
            Tôi biết kana rồi, vào N5
          </button>
        )}
      </Hero>
    );
  return <Hero {...h} sub={rest ? 'Đã đủ từ mới hôm nay. Học thêm hay để mai đều được.' : h.sub} cta={rest ? 'Học thêm' : 'Học tiếp'} to={itemRoute(next)} />;
}

function Hero({ where, title, sub, char, jpTitle, topic, cta, to, children }: { topic?: string; where: string; title: string; sub: string; char: string; jpTitle?: boolean; cta: string; to: string; children?: ReactNode }) {
  return (
    <section className={`board px-5 pt-5 ${children ? 'pb-2' : 'pb-5'}`}>
      <div className="flex items-start gap-3.5">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-board-muted">{where}</p>
          <h2 lang={jpTitle ? 'ja' : undefined} className={`mt-0.5 line-clamp-2 text-2xl leading-tight font-bold text-balance ${jpTitle ? 'font-jp' : ''}`}>
            {title}
          </h2>
          <p className="mt-1 line-clamp-2 text-sm text-board-muted">{sub}</p>
        </div>
        <span data-hue={topic && TOPIC_HUE[topic]}>
          <Cells text={char} max={char.length > 1 ? 54 : 76} />
        </span>
      </div>
      <Link to={to} className="btn btn-chalk mt-4">
        {cta}
      </Link>
      {children}
    </section>
  );
}

/** Hôm nay: vòng từ mới, số thẻ cần ôn, bảy ngày gần nhất và cấp độ. */
function TodayCard({ newToday, goal, due, week, xp }: { newToday: number; goal: number; due: number; week: ReturnType<typeof weekOf>; xp: XpInfo }) {
  return (
    <Card>
      <div className="flex items-center gap-4">
        <Ring value={newToday / goal} size={92} width={9} label={`Hôm nay đã học ${newToday} trên ${goal} từ mới`}>
          <span className="text-lg font-bold tabular-nums">
            <SinceLast id="new" value={newToday} />/{goal}
          </span>
          <span className="mt-1 text-xs text-muted">từ mới</span>
        </Ring>
        <div className="min-w-0 flex-1">
          <p className="text-muted">
            <span className="text-xl font-bold text-ink tabular-nums"><SinceLast id="due" value={due} /></span> thẻ cần ôn
          </p>
          {due > 0 ? (
            <Link to="/review" className="tap mt-2 flex min-h-11 items-center justify-center rounded-[14px] bg-accent-soft font-semibold text-accent">
              Ôn tập
            </Link>
          ) : (
            <p className="mt-1 text-sm text-muted">Chưa có thẻ nào đến hạn. Mục sắp quên sẽ hiện ở đây.</p>
          )}
        </div>
      </div>

      <Link to="/stats" aria-label="Bảy ngày gần nhất, mở tiến độ" className="mt-4 grid grid-cols-7">
        {week.map((d, i) => (
          <span key={i} className={`flex flex-col items-center gap-1.5 text-xs ${d.today ? 'font-semibold text-ink' : 'text-muted'}`}>
            <span className={`flex h-7 w-7 items-center justify-center rounded-full ${d.on ? 'bg-chalk text-[#2b2408]' : 'bg-line/60'} ${d.today ? 'ring-2 ring-chalk ring-offset-2 ring-offset-card' : ''}`}>
              {d.on && <DrawnIcon kind="check" className="h-4 w-4" width={3.2} />}
            </span>
            {d.label}
          </span>
        ))}
      </Link>

      <Link to="/stats" className="mt-4 block border-t border-line pt-3">
        <span className="mb-2 flex justify-between gap-3 text-sm">
          <b className="shrink-0">Cấp {xp.level}</b>
          <span className="text-right text-muted tabular-nums">
            {xp.today > 0 ? `Hôm nay +${xp.today}, còn ${xp.size - xp.into} XP` : `Còn ${xp.size - xp.into} XP lên cấp ${xp.level + 1}`}
          </span>
        </span>
        <Progress value={xp.into / xp.size} tone="gold" label="Điểm kinh nghiệm của cấp này" />
      </Link>
    </Card>
  );
}

/** Màn hình chào lần đầu: chọn số từ mới mỗi ngày. */
export function Onboarding() {
  const s = useSettings();
  const [perDay, setPerDay] = useState(10);
  return (
    <div className="mx-auto max-w-md space-y-5 page-in px-6 pt-10 pb-10">
      <div className="board flex justify-center py-7"><Cells text="日本語" max={84} /></div>
      <h1 className="text-center text-2xl font-bold">Học tiếng Nhật</h1>
      <p className="text-center text-muted">Từ bảng chữ cái tới JLPT N1: 8.000 từ, 2.400 kanji có âm Hán Việt, 906 mẫu ngữ pháp, 386 bài đọc và 80 hội thoại. Mọi nghĩa đều có tiếng Việt. Chạy offline.</p>
      <Card>
        <div className="mb-2 font-semibold">Cách học</div>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>Học Hiragana, Katakana trước: nền móng để đọc.</li>
          <li>Mỗi ngày học số từ mới bạn chọn, theo lộ trình N5 → N1.</li>
          <li>Ôn tập mỗi ngày: app xếp lịch ôn đúng lúc bạn sắp quên.</li>
          <li>Luyện viết theo nét, luyện câu, nghe, nói, thi thử. Cần xem lại cách dùng thì mở Thêm, Hướng dẫn.</li>
        </ol>
      </Card>
      <Card>
        <div className="font-semibold">Số từ mới mỗi ngày: {perDay}</div>
        <input type="range" min={5} max={30} step={5} value={perDay} onChange={(e) => setPerDay(Number(e.target.value))} className="mt-2 w-full" aria-label="Số từ mới mỗi ngày" />
        <p className="text-xs text-muted">Có thể đổi sau trong Cài đặt. 10 từ/ngày ≈ 15 phút.</p>
      </Card>
      <button className={primaryBtn} onClick={() => s.update({ newWords: perDay, onboarded: true })}>
        Bắt đầu
      </button>
    </div>
  );
}
