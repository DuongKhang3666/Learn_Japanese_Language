import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Card, primaryBtn } from '../components/ui';
import { db } from '../db';
import { xpOf } from '../features/achievements/achievements';
import { downloadBackup } from '../features/backup/backup';
import { doneIds, itemRoute, itemTitle, nextItem, type PathItem } from '../features/course/course';
import { computeStreak, startOfDay } from '../features/review/srs';
import { isIOS, isNative, isStandalone } from '../lib/platform';
import { hasJapaneseVoice, speechSupported } from '../lib/speech';
import { useSettings } from '../store/settings';
import { XpCard } from './Stats';

function greeting() {
  const h = new Date().getHours();
  if (h >= 4 && h <= 10) return 'Chào buổi sáng';
  if (h >= 11 && h <= 13) return 'Chào buổi trưa';
  if (h >= 14 && h <= 17) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

const TILES: { to: string; icon: string; label: string }[] = [
  { to: '/quiz', icon: '✅', label: 'Trắc nghiệm' },
  { to: '/write', icon: '✍️', label: 'Luyện viết' },
  { to: '/sentences', icon: '🔀', label: 'Luyện câu' },
  { to: '/practice', icon: '🏆', label: 'Thi thử JLPT' },
  { to: '/speak', icon: '🎙️', label: 'Luyện nói' },
  { to: '/sentence-writing', icon: '📝', label: 'Viết câu' },
  { to: '/chart', icon: 'あ', label: 'Bảng chữ' },
  { to: '/add', icon: '➕', label: 'Thêm từ mới' },
  { to: '/mywords', icon: '★', label: 'Từ của tôi' },
  { to: '/practice#readings', icon: '📖', label: 'Bài đọc' },
];

export default function Home() {
  const s = useSettings();
  const data = useLiveQuery(async () => {
    const now = Date.now();
    const t0 = startOfDay(now);
    const [times, lessons, flags, due, newToday, anyCard] = await Promise.all([
      db.reviews.orderBy('at').keys() as Promise<number[]>,
      db.lessons.toArray(),
      db.flags.toArray(),
      db.cards.where('due').belowOrEqual(now).filter((c) => !c.suspended).count(),
      db.cards.where('introducedAt').aboveOrEqual(t0).filter((c) => c.type === 'word').count(),
      db.cards.count(),
    ]);
    return {
      streak: computeStreak(times, now),
      reviewsToday: times.filter((t) => t >= t0).length,
      xp: xpOf(times, lessons, flags, now),
      due,
      newToday,
      anyCard,
      done: new Set([...lessons.map((l) => l.id), ...flags.map((f) => f.id)]),
    };
  }, []);
  const [next, setNext] = useState<PathItem | null | undefined>(undefined);
  const [noVoice, setNoVoice] = useState(false);

  useEffect(() => {
    if (data) void doneIds().then(nextItem).then(setNext);
  }, [data?.done.size]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!speechSupported()) return setNoVoice(true);
    const t = setTimeout(() => void hasJapaneseVoice().then((ok) => setNoVoice(!ok)), 1200);
    return () => clearTimeout(t);
  }, []);

  if (!data) return null;
  const goal = Math.max(1, s.newWords);
  const rest = data.newToday >= s.newWords && next?.kind === 'vocab';
  const backupDays = s.lastBackupAt ? Math.floor((Date.now() - s.lastBackupAt) / 86_400_000) : null;
  const remindBackup = data.anyCard > 0 && (backupDays === null || backupDays >= 7) && Date.now() > s.backupSnoozeUntil;

  return (
    <div className="space-y-4 px-5 pt-6 pb-28">
      <header className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight">{greeting()} 👋</h1>
          <p className="font-jp text-sm text-muted">頑張って！ Ganbatte! · Cố lên!</p>
        </div>
        <div className="rounded-full bg-accent-soft px-3 py-1 text-sm font-semibold text-accent" title="Chuỗi ngày học liên tiếp">
          🔥 {data.streak}
        </div>
        <Link to="/settings" aria-label="Cài đặt" className="flex h-9 w-9 items-center justify-center rounded-full text-xl text-muted active:bg-line">
          ⚙︎
        </Link>
      </header>

      {!isNative && isIOS && !isStandalone && !s.installHintDismissed && (
        <Card className="flex gap-2 bg-accent-soft/40">
          <div className="text-sm">
            <div className="font-semibold">Cài app lên màn hình chính</div>
            Trong Safari, bấm <b>Chia sẻ</b> → <b>Thêm vào MH chính</b>. App mở toàn màn hình và dùng được khi không có mạng.
          </div>
          <button onClick={() => s.update({ installHintDismissed: true })} className="h-8 w-8 shrink-0 text-lg text-muted" aria-label="Ẩn gợi ý">
            ×
          </button>
        </Card>
      )}

      {remindBackup && (
        <Card className="border-warn/40 bg-warn-soft text-sm">
          <div className="font-semibold text-warn">{backupDays === null ? 'Bạn chưa sao lưu tiến độ lần nào' : `Đã ${backupDays} ngày chưa sao lưu`}</div>
          <p className="mt-1">Tiến độ chỉ nằm trên máy này. Xoá dữ liệu trình duyệt hay gỡ app là mất hết.</p>
          <div className="mt-2 flex gap-2">
            <button onClick={() => void downloadBackup()} className="rounded-xl bg-accent px-4 py-2 font-semibold text-white">
              Sao lưu ngay
            </button>
            <button onClick={() => s.update({ backupSnoozeUntil: Date.now() + 3 * 86_400_000 })} className="px-3 py-2 text-muted">
              Để sau
            </button>
          </div>
        </Card>
      )}

      {noVoice && (
        <Link to="/settings" className="block rounded-2xl border border-warn/40 bg-warn-soft px-4 py-3 text-sm text-warn">
          Máy chưa có giọng đọc tiếng Nhật nên chưa nghe được phát âm. Chạm để xem cách cài →
        </Link>
      )}

      <XpCard xp={data.xp} />

      <Card className="space-y-2">
        <div className="font-semibold">Hôm nay</div>
        <div className="text-sm">
          Từ mới: {data.newToday} / {goal}
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-line">
          <div className="h-full bg-good" style={{ width: `${Math.min(100, (data.newToday / goal) * 100)}%` }} />
        </div>
        <div className="text-sm text-muted">
          Đã ôn: {data.reviewsToday} lượt · Cần ôn: {data.due}
        </div>
        {data.due > 0 ? (
          <Link to="/review" className={`mt-2 block ${primaryBtn}`}>
            Ôn tập ({data.due})
          </Link>
        ) : (
          <p className="pt-1 text-sm text-good">Không có thẻ cần ôn 🎉</p>
        )}
      </Card>

      {next && (
        <Link to={itemRoute(next)} className={`flex items-center gap-3 rounded-2xl border px-4 py-4 active:scale-[0.99] ${rest ? 'border-line bg-card opacity-80' : 'border-accent/50 bg-accent-soft/40'}`}>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent font-jp text-lg text-white">
            {{ kana: 'あ', vocab: '語', kanji: '字', grammar: '文', reading: '読' }[next.kind]}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-accent">
              {rest ? `Đã đủ ${data.newToday} từ mới hôm nay 🎯` : next.kind === 'kana' ? 'Bước 1: Bảng chữ cái' : data.done.size === 0 ? 'Bắt đầu lộ trình' : 'Học tiếp'}
            </div>
            <div className="font-semibold">{itemTitle(next)}</div>
            <div className="text-xs text-muted">
              {rest
                ? 'Nên ôn tập rồi mai học tiếp: học dồn làm số thẻ cần ôn tăng vọt.'
                : next.kind === 'vocab'
                  ? `${next.words.length} từ mới, kèm kiểm tra cuối bài`
                  : next.kind === 'kana'
                    ? next.sub
                    : next.kind === 'kanji'
                      ? `${next.kanji.length} chữ Hán: âm Hán Việt, nghĩa, cách viết`
                      : next.kind === 'grammar'
                        ? 'Giải thích, ví dụ, bài sắp xếp câu'
                        : 'Đọc hiểu, nghe, câu hỏi'}
            </div>
          </div>
          <span className="rounded-xl bg-card px-3 py-1.5 text-sm font-semibold">{rest ? 'Vẫn học' : 'Học'}</span>
        </Link>
      )}

      <h2 className="pt-2 text-sm font-semibold tracking-wide text-muted uppercase">Luyện tập</h2>
      <div className="grid grid-cols-2 gap-2">
        {TILES.map((t) => (
          <Link key={t.label} to={t.to} className="flex items-center gap-3 rounded-2xl border border-line bg-card px-3 py-3 active:scale-[0.98]">
            <span className="font-jp text-xl">{t.icon}</span>
            <span className="text-sm font-semibold">{t.label}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

/** Màn hình chào lần đầu: chọn số từ mới mỗi ngày. */
export function Onboarding() {
  const s = useSettings();
  const [perDay, setPerDay] = useState(10);
  return (
    <div className="mx-auto max-w-md space-y-5 px-6 pt-14 pb-10">
      <div className="text-center font-jp text-6xl text-accent">日本語</div>
      <h1 className="text-center text-2xl font-bold">Học tiếng Nhật</h1>
      <p className="text-center text-muted">Từ bảng chữ cái tới JLPT N1: 7.800 từ, 2.400 kanji có âm Hán Việt, 526 mẫu ngữ pháp, ôn tập thông minh FSRS. Chạy offline.</p>
      <Card>
        <div className="mb-2 font-semibold">Cách học</div>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>Học Hiragana, Katakana trước: nền móng để đọc.</li>
          <li>Mỗi ngày học số từ mới bạn chọn, theo lộ trình N5 → N1.</li>
          <li>Ôn tập mỗi ngày: app xếp lịch ôn đúng lúc bạn sắp quên.</li>
          <li>Luyện viết theo nét, luyện câu, luyện nói, thi thử.</li>
        </ol>
      </Card>
      <Card>
        <div className="font-semibold">Số từ mới mỗi ngày: {perDay}</div>
        <input type="range" min={5} max={30} step={5} value={perDay} onChange={(e) => setPerDay(Number(e.target.value))} className="mt-2 w-full accent-[var(--accent)]" aria-label="Số từ mới mỗi ngày" />
        <p className="text-xs text-muted">Có thể đổi sau trong Cài đặt. 10 từ/ngày ≈ 15 phút.</p>
      </Card>
      <button className={primaryBtn} onClick={() => s.update({ newWords: perDay, onboarded: true })}>
        Bắt đầu
      </button>
    </div>
  );
}
