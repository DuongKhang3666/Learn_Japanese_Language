import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Card, CheckDot, Header, LevelTabs, SectionTitle } from '../components/ui';
import { Icon } from '../components/Icon';
import { LEVELS, type Level } from '../data/content';
import { db } from '../db';
import { EXAM_PASS, examPct } from '../features/achievements/achievements';
import { formatDate } from '../lib/format';
import { PASS } from '../features/sets/sets';
import { useLevel, useScores } from '../features/sets/useScores';
import { KINDS, examScore, kindsOf } from './ExamDrill';

/** Chọn cấp để thi thử và xem các lần thi trước. */
export default function ExamList() {
  const navigate = useNavigate();
  const exams = useLiveQuery(() => db.exams.orderBy('at').reverse().toArray(), []);
  const [level, setLevel] = useLevel();
  const scores = useScores('de:');
  return (
    <div className="space-y-4 px-5 pt-3 pb-10">
      <Header title="Thi thử JLPT" onBack={() => navigate(-1)} />
      <Card className="divide-y divide-line overflow-hidden !p-0">
        {LEVELS.map((lv) => {
          const best = Math.max(-1, ...(exams ?? []).filter((e) => e.level === lv).map(examPct));
          const pass = best >= EXAM_PASS;
          return (
            <Link key={lv} to={`/exam/${lv}`} className="row-tap flex items-center gap-3 px-4 py-3">
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] font-bold ${pass ? 'bg-good-soft text-good' : 'bg-accent-soft text-accent'}`}>{lv.toUpperCase()}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">Đề {lv.toUpperCase()}</span>
                <span className={`block text-sm ${pass ? 'text-good' : 'text-muted'}`}>{best < 0 ? 'Chưa thi' : `Cao nhất ${best}%, ${pass ? 'đạt' : 'chưa đạt'}`}</span>
              </span>
              <Icon name="next" className="h-4 w-4 text-muted" />
            </Link>
          );
        })}
      </Card>
      <SectionTitle>Luyện từng dạng câu</SectionTitle>
      <LevelTabs<Level> value={level} options={LEVELS.map((lv) => ({ value: lv, label: lv.toUpperCase() }))} onChange={setLevel} />
      <Card className="divide-y divide-line overflow-hidden !p-0">
        {kindsOf(level).map((k) => {
          const best = scores?.get(examScore(level, k));
          return (
            <Link key={k} to={`/exam/${level}/${k}`} className="row-tap flex items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{KINDS[k].label}</span>
                <span className="block text-sm text-muted">{best === undefined ? KINDS[k].sub : `Cao nhất ${best}%`}</span>
              </span>
              <CheckDot done={(best ?? 0) >= PASS} />
            </Link>
          );
        })}
      </Card>
      {!!exams?.length && (
        <>
          <SectionTitle>Các lần thi gần đây</SectionTitle>
          <Card className="divide-y divide-line !py-1">
            {exams.slice(0, 5).map((e) => (
              <div key={e.id} className="flex items-center justify-between py-2.5 text-sm">
                <span>
                  {e.level.toUpperCase()}, {formatDate(e.at)}
                </span>
                <span className={`font-semibold tabular-nums ${examPct(e) >= EXAM_PASS ? 'text-good' : 'text-bad'}`}>
                  {examPct(e)}%, {examPct(e) >= EXAM_PASS ? 'đạt' : 'chưa đạt'}
                </span>
              </div>
            ))}
          </Card>
        </>
      )}
      <p className="text-sm text-muted">
        Đề do app tự soạn, đạt từ {EXAM_PASS}%, điểm chỉ để tham khảo. Đề mẫu chính thức có ở{' '}
        <a href="https://www.jlpt.jp/e/samples/forlearners.html" target="_blank" rel="noreferrer" className="font-medium text-accent underline">
          jlpt.jp
        </a>
        .
      </p>
    </div>
  );
}
