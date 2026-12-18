import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Card, PageTitle } from '../components/ui';
import { LEVELS, loadReadings, type Reading } from '../data/content';
import { db } from '../db';
import { formatDate } from '../lib/format';
import { EXAM_PASS, examPct } from '../features/achievements/achievements';

const TADOKU = 'https://tadoku.org/japanese/en/free-books-en/';

export default function Practice() {
  const [readings, setReadings] = useState<Reading[]>([]);
  const exams = useLiveQuery(() => db.exams.orderBy('at').reverse().limit(5).toArray(), []);
  const allExams = useLiveQuery(() => db.exams.toArray(), []);
  useEffect(() => {
    void loadReadings().then(setReadings).catch(() => {});
  }, []);

  return (
    <div className="space-y-5 px-5 pb-28">
      <PageTitle>Luyện tập</PageTitle>

      <div className="grid grid-cols-2 gap-2">
        {[
          ['/quiz', '✅', 'Trắc nghiệm'],
          ['/sentences', '🔀', 'Luyện câu'],
          ['/sentence-writing', '📝', 'Viết câu'],
          ['/write', '✍️', 'Luyện viết'],
          ['/speak', '🎙️', 'Luyện nói'],
          ['/mywords', '★', 'Từ của tôi'],
        ].map(([to, ic, label]) => (
          <Link key={to} to={to} className="flex items-center gap-3 rounded-2xl border border-line bg-card px-3 py-3 active:scale-[0.98]">
            <span className="font-jp text-xl">{ic}</span>
            <span className="text-sm font-semibold">{label}</span>
          </Link>
        ))}
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">Thi thử JLPT (tự sinh)</h2>
        <div className="grid grid-cols-5 gap-2">
          {LEVELS.map((lv) => {
            const best = Math.max(-1, ...(allExams ?? []).filter((e) => e.level === lv).map(examPct));
            return (
              <Link key={lv} to={`/exam/${lv}`} className={`rounded-2xl border py-2 text-center font-bold active:scale-95 ${best >= EXAM_PASS ? 'border-good bg-good-soft' : 'border-line bg-card'}`}>
                {lv.toUpperCase()}
                <span className="block text-[10px] font-normal text-muted">{best >= 0 ? `cao nhất ${best}` : 'chưa thi'}</span>
              </Link>
            );
          })}
        </div>
        {exams && exams.length > 0 && (
          <Card className="divide-y divide-line p-0 text-sm">
            {exams.map((e) => {
              const c = e.sections.reduce((n, s) => n + s.correct, 0);
              const t = e.sections.reduce((n, s) => n + s.total, 0);
              return (
                <div key={e.id} className="flex justify-between px-4 py-2">
                  <span>
                    {e.level.toUpperCase()} · {formatDate(e.at)}
                  </span>
                  <span className={`font-semibold tabular-nums ${examPct(e) >= EXAM_PASS ? 'text-good' : 'text-accent'}`}>
                    {t ? Math.round((c / t) * 100) : 0}% · {examPct(e) >= EXAM_PASS ? 'Đạt' : 'Chưa đạt'}
                  </span>
                </div>
              );
            })}
          </Card>
        )}
        <p className="text-xs text-muted">
          Đề sinh từ dữ liệu trong app, đạt từ {EXAM_PASS}%, điểm chỉ để tham khảo. Đề mẫu chính thức:{' '}
          <a href="https://www.jlpt.jp/e/samples/forlearners.html" target="_blank" rel="noreferrer" className="underline">
            jlpt.jp
          </a>
          .
        </p>
      </section>

      <section className="space-y-2">
        <h2 id="readings" className="text-sm font-semibold tracking-wide text-muted uppercase">Bài đọc</h2>
        {LEVELS.map((lv) => {
          const list = readings.filter((r) => r.level === lv);
          if (!list.length) return null;
          return (
            <Card key={lv} className="p-0">
              <div className="px-4 pt-3 text-xs font-bold text-accent">{lv.toUpperCase()}</div>
              <div className="divide-y divide-line">
                {list.map((r) => (
                  <Link key={r.id} to={`/reading/${r.id}`} className="flex items-baseline gap-3 px-4 py-3">
                    <span className="font-jp text-lg">{r.title}</span>
                    <span className="truncate text-sm text-muted">{r.titleVi}</span>
                  </Link>
                ))}
              </div>
            </Card>
          );
        })}
        <a href={TADOKU} target="_blank" rel="noreferrer" className="block rounded-2xl border border-line bg-card px-4 py-3 text-sm">
          📚 Truyện đọc theo cấp của Tadoku (mở trang web) →
          <span className="block text-xs text-muted">Giấy phép CC BY-NC-ND không cho phép đưa vào app, nên chỉ đặt link.</span>
        </a>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">Nói</h2>
        <Link to="/speak" className="block rounded-2xl border border-line bg-card px-4 py-4">
          <div className="font-semibold">🎙️ Luyện nói</div>
          <div className="text-sm text-muted">Nghe mẫu, nói theo, so sánh. Không lưu file ghi âm.</div>
        </Link>
      </section>
    </div>
  );
}
