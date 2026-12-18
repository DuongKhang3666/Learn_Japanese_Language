import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, primaryBtn } from '../components/ui';
import { LEVELS } from '../data/content';
import { DECKS, DECK_BY_ID } from '../features/decks/decks';
import { useDeckTotals, useProgress } from '../features/review/useProgress';
import { relativeTime } from '../lib/format';
import { useSettings } from '../store/settings';

export default function Home() {
  const { decks, lastBackupAt, toggleDeck } = useSettings();
  const p = useProgress();
  const [picking, setPicking] = useState(false);
  const totals = useDeckTotals(decks);

  const due = p ? decks.reduce((n, d) => n + (p.perDeck.get(d)?.due ?? 0), 0) : 0;
  const learnedAny = p ? p.perDeck.size > 0 : false;
  const backupOld = learnedAny && (!lastBackupAt || Date.now() - lastBackupAt > 14 * 86_400_000);

  return (
    <div className="pb-28">
      <header className="flex items-center justify-between px-5 pt-6 pb-4">
        <div>
          <p className="text-sm text-muted">Hôm nay</p>
          <h1 className="text-2xl font-bold tracking-tight">Nihongo</h1>
        </div>
        <div className="flex items-center gap-2">
          {p && p.streak > 0 && (
            <div className="rounded-full bg-accent-soft px-3 py-1 text-sm font-semibold text-accent" title="Chuỗi ngày học liên tiếp">
              🔥 {p.streak} ngày
            </div>
          )}
          <Link to="/settings" aria-label="Cài đặt" className="flex h-10 w-10 items-center justify-center rounded-full text-muted active:bg-line">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden>
              <circle cx="12" cy="12" r="3" />
              <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
            </svg>
          </Link>
        </div>
      </header>

      <div className="space-y-4 px-5">
        <Card className="p-5">
          <div className="grid grid-cols-2 divide-x divide-line text-center">
            <div>
              <div className="text-4xl font-bold tabular-nums">{p ? due : '–'}</div>
              <div className="mt-1 text-sm text-muted">cần ôn</div>
            </div>
            <div>
              <div className="text-4xl font-bold tabular-nums">{p?.newToday ?? '–'}</div>
              <div className="mt-1 text-sm text-muted">mục mới hôm nay</div>
            </div>
          </div>
          <Link to="/study" className={`mt-5 block ${primaryBtn}`}>
            {due > 0 ? 'Ôn tập và học mới' : 'Học mới'}
          </Link>
          {p?.nextDue && due === 0 && <p className="mt-2 text-center text-xs text-muted">Lượt ôn tiếp theo: {relativeTime(p.nextDue)}</p>}
        </Card>

        {backupOld && (
          <Link to="/settings" className="block rounded-2xl border border-warn/40 bg-warn-soft px-4 py-3 text-sm text-warn">
            {lastBackupAt ? 'Đã hơn 14 ngày chưa sao lưu.' : 'Bạn chưa sao lưu lần nào.'} Chạm để xuất file sao lưu →
          </Link>
        )}

        <div className="flex items-baseline justify-between pt-2">
          <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">Bộ đang học</h2>
          <button onClick={() => setPicking((v) => !v)} className="text-sm font-medium text-accent">
            {picking ? 'Xong' : 'Chọn bộ học'}
          </button>
        </div>

        {picking ? (
          <DeckPicker selected={decks} toggle={toggleDeck} />
        ) : decks.length === 0 ? (
          <Card className="text-center text-muted">Chưa bật bộ học nào. Chạm "Chọn bộ học".</Card>
        ) : (
          decks.map((id) => {
            const def = DECK_BY_ID.get(id);
            if (!def) return null;
            const s = p?.perDeck.get(id);
            const total = totals.get(id) ?? 0;
            const known = s?.known ?? 0;
            const learning = s?.learning ?? 0;
            return (
              <Card key={id} className="flex items-center gap-4">
                <div className="font-jp flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-2xl text-accent">{def.short}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-semibold">{def.label}</span>
                    <span className="text-sm text-muted tabular-nums">
                      {known}/{total || '…'}
                    </span>
                  </div>
                  <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-line" aria-hidden>
                    <div className="bg-good" style={{ width: total ? `${(known / total) * 100}%` : 0 }} />
                    <div className="bg-warn/70" style={{ width: total ? `${(learning / total) * 100}%` : 0 }} />
                  </div>
                  <div className="mt-1 text-xs text-muted">
                    {learning} đang học{s?.due ? ` · ${s.due} cần ôn` : ''}
                  </div>
                </div>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}

function DeckPicker({ selected, toggle }: { selected: string[]; toggle: (id: string) => void }) {
  const groups = [{ title: 'Bảng chữ', ids: ['kana-h', 'kana-k'] }, ...LEVELS.map((lv) => ({ title: lv.toUpperCase(), ids: DECKS.filter((d) => d.level === lv).map((d) => d.id) }))];
  return (
    <div className="space-y-3">
      {groups.map((g) => (
        <Card key={g.title}>
          <h3 className="mb-2 text-sm font-semibold text-muted">{g.title}</h3>
          <div className="flex flex-wrap gap-2">
            {g.ids.map((id) => {
              const on = selected.includes(id);
              const def = DECK_BY_ID.get(id)!;
              return (
                <button
                  key={id}
                  onClick={() => toggle(id)}
                  aria-pressed={on}
                  className={`rounded-full border px-3 py-1.5 text-sm ${on ? 'border-accent bg-accent text-white' : 'border-line bg-card'}`}
                >
                  {def.kind === 'kana' ? def.label : def.label.replace(/ N\d$/, '')}
                  {def.kind === 'pitch' && ' (tuỳ chọn)'}
                </button>
              );
            })}
          </div>
        </Card>
      ))}
      <p className="text-xs text-muted">Học tự do, không cần học xong cấp này mới mở cấp sau. Giới hạn mục mới mỗi ngày chỉnh trong Cài đặt.</p>
    </div>
  );
}
