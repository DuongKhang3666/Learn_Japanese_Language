import { Icon } from '../components/Icon';
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Fold, Folds } from '../components/Folds';
import { Card, CountUp, Header, Progress } from '../components/ui';
import { db } from '../db';
import { DECK_BY_ID } from '../features/decks/decks';
import { syncAchievements, xpOf, type Badge } from '../features/achievements/achievements';
import { useSettings } from '../store/settings';
import { Link, useNavigate } from 'react-router-dom';
import { actualRetention, computeStreak, longestStreak, masteryOf, retentionAdvice, startOfDay } from '../features/review/srs';
import { formatDate } from '../lib/format';

const DAY = 86_400_000;

export default function Stats() {
  const data = useLiveQuery(async () => {
    const now = Date.now();
    const reviews = await db.reviews.where('at').aboveOrEqual(now - 30 * DAY).toArray();
    const allTimes = (await db.reviews.orderBy('at').keys()) as number[];
    const cards = await db.cards.toArray();
    const acc = (days: number) => {
      const list = reviews.filter((r) => r.at >= now - days * DAY);
      return list.length ? Math.round((list.filter((r) => r.correct).length / list.length) * 100) : null;
    };
    const today = startOfDay(now);
    const perDay = Array.from({ length: 30 }, (_, i) => {
      const start = startOfDay(today - (29 - i) * DAY + DAY / 2);
      return reviews.filter((r) => r.at >= start && r.at < start + DAY).length;
    });
    const upcoming = Array.from({ length: 7 }, (_, i) => {
      const start = today + i * DAY;
      return cards.filter((c) => (i === 0 ? c.due < start + DAY : c.due >= start && c.due < start + DAY)).length;
    });
    const perDeck = new Map<string, { known: number; learning: number }>();
    for (const c of cards) {
      const s = perDeck.get(c.deck) ?? { known: 0, learning: 0 };
      if (masteryOf(c) === 'known') s.known++;
      else s.learning++;
      perDeck.set(c.deck, s);
    }
    const xp = xpOf(allTimes, await db.lessons.toArray(), await db.flags.toArray(), await db.scores.toArray(), now);
    const ret = await actualRetention(now);
    return { streak: computeStreak(allTimes, now), best: longestStreak(allTimes), acc7: acc(7), acc30: acc(30), perDay, upcoming, perDeck, total: allTimes.length, xp, ret };
  }, []);
  const navigate = useNavigate();
  const target = Math.round(useSettings((st) => st.retention) * 100);
  const [badges, setBadges] = useState<{ badges: Badge[]; earned: Map<string, number> }>({ badges: [], earned: new Map() });
  useEffect(() => {
    void syncAchievements().then(setBadges);
  }, [data?.total]);

  if (!data) return null;
  const maxDay = Math.max(1, ...data.perDay);
  const maxUp = Math.max(1, ...data.upcoming);

  return (
    <div className="space-y-4 px-5 pb-28">
      <div className="pt-3">
        <Header title="Tiến độ" onBack={() => navigate(-1)} />
      </div>
      <XpCard xp={data.xp} />
      <Card className="text-sm">
        <h2 className="mb-1 font-semibold">Tỉ lệ nhớ</h2>
        <p className="text-muted">{retentionAdvice(data.ret.total, data.ret.passed, target)}</p>
        <Link to="/leeches" className="mt-1 inline-flex min-h-11 items-center font-medium text-accent">
          Xem từ hay quên
        </Link>
      </Card>
      <div className="grid grid-cols-2 gap-3">
        <Big value={data.streak} label={`ngày liên tiếp (dài nhất ${data.best})`} />
        <Big value={data.total} label="lượt ôn tổng cộng" />
        <Big value={data.acc7 === null ? '–' : `${data.acc7}%`} label="đúng 7 ngày qua" />
        <Big value={data.acc30 === null ? '–' : `${data.acc30}%`} label="đúng 30 ngày qua" />
      </div>

      <Folds id="stats" first={data.total ? 'days' : undefined}>
        <Fold id="days" title="Số lượt ôn 30 ngày qua" right={data.perDay.reduce((x, y) => x + y, 0)}>
          <div className="flex h-28 items-end gap-[3px]" role="img" aria-label="Biểu đồ số lượt ôn mỗi ngày">
            {data.perDay.map((n, i) => (
              <div key={i} className="grow-y flex-1 rounded-t bg-accent" style={{ animationDelay: `${i * 8}ms`, height: `${(n / maxDay) * 100}%`, minHeight: n ? 3 : 1, opacity: n ? 1 : 0.25 }} title={`${n} lượt`} />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-muted">
            <span>30 ngày trước</span>
            <span>hôm nay</span>
          </div>
        </Fold>
        <Fold id="next" title="Thẻ cần ôn 7 ngày tới" right={data.upcoming.reduce((x, y) => x + y, 0)}>
          <div className="flex h-24 items-end gap-2">
            {data.upcoming.map((n, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[11px] text-muted tabular-nums">{n}</span>
                <div className="grow-y w-full rounded-t-md bg-accent" style={{ animationDelay: `${i * 25}ms`, height: `${(n / maxUp) * 64}px`, minHeight: 2 }} />
                <span className="text-[11px] text-muted">{i === 0 ? 'Nay' : `+${i}`}</span>
              </div>
            ))}
          </div>
        </Fold>
        <Fold id="decks" title="Theo bộ" sub="Đã thuộc và đang học ở từng cấp">
          <div className="space-y-2">
          {[...data.perDeck.entries()].map(([d, s]) => (
            <div key={d} className="flex justify-between text-sm">
              <span>{DECK_BY_ID.get(d)?.label ?? d}</span>
              <span className="tabular-nums">
                <b className="text-good">{s.known}</b> thuộc · {s.learning} đang học
              </span>
            </div>
          ))}
          {data.perDeck.size === 0 && <p className="text-sm text-muted">Chưa có dữ liệu.</p>}
          </div>
        </Fold>
        <Fold id="badges" title="Huy hiệu" right={`${badges.badges.filter((b) => b.value >= b.goal).length}/${badges.badges.length}`}>
        <div className="grid grid-cols-3 gap-2">
          {badges.badges.map((b) => {
            const done = b.value >= b.goal;
            const at = badges.earned.get(b.id);
            return (
              <div key={b.id} className={`rounded-2xl border p-3 text-center ${done ? 'border-warn/40 bg-warn-soft' : 'border-line bg-card'}`}>
                <Icon name={b.icon} className={`mx-auto h-7 w-7 ${done ? 'bump text-warn' : 'text-muted opacity-50'}`} />
                <div className="mt-1 text-xs font-semibold">{b.title}</div>
                {done ? (
                  at && <div className="text-[11px] text-muted">{formatDate(at)}</div>
                ) : (
                  <>
                    <Progress value={b.value / b.goal} label={b.title} className="mt-1.5 h-1.5" />
                    <div className="mt-0.5 text-[11px] text-muted tabular-nums">
                      {Math.min(b.value, b.goal)}/{b.goal}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
        </Fold>
      </Folds>
    </div>
  );
}

export function XpCard({ xp }: { xp: ReturnType<typeof xpOf> }) {
  return (
    <Card>
      <div className="flex items-baseline justify-between">
        <div>
          <div className="text-xs text-muted">Cấp {xp.level}</div>
          <div className="font-semibold">{xp.title}</div>
        </div>
        <div className="text-right text-sm text-muted tabular-nums">
          <CountUp value={xp.total} /> XP{xp.today > 0 && <span className="text-good"> · +{xp.today} hôm nay</span>}
        </div>
      </div>
      <Progress value={xp.into / xp.size} label="Điểm kinh nghiệm của cấp này" className="mt-2 h-2.5" />
      <div className="mt-1 text-right text-[11px] text-muted tabular-nums">
        {xp.into}/{xp.size} XP lên cấp {xp.level + 1}
      </div>
    </Card>
  );
}

function Big({ value, label }: { value: string | number; label: string }) {
  return (
    <Card className="text-center">
      <div className="text-2xl font-bold tabular-nums">{typeof value === 'number' ? <CountUp value={value} /> : value}</div>
      <div className="text-xs text-muted">{label}</div>
    </Card>
  );
}
