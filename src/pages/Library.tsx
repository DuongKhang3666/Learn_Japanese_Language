import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Card, CheckDot, Header, LevelTabs, Loading, Progress } from '../components/ui';
import { Fold, Folds } from '../components/Folds';
import { Icon } from '../components/Icon';
import { LEVELS, loadDialogues, loadReadingIndex, type Level } from '../data/content';
import { db } from '../db';
import { dialogueFlag, readingFlag } from '../features/course/course';
import { PASS } from '../features/sets/sets';
import { useJustDone, useScores } from '../features/sets/useScores';

interface Row {
  id: string;
  level: Level;
  to: string;
  /** Mục đánh dấu đã xong; score: mã điểm, đạt từ PASS là xong. */
  flag?: string;
  score?: string;
  /** Nhóm trong danh sách. */
  group?: string;
  title: string;
  titleVi: string;
  note: string;
}

function ListPage({ title, intro, empty, load, footer, go }: { title: string; intro?: string; empty: string; load: () => Promise<Row[]>; footer?: React.ReactNode; /** Chữ trên nút tới bài chưa xong đầu tiên. */ go?: string }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const level = (params.get('lv') as Level) || (localStorage.getItem('nihongo.libLevel') as Level) || 'n5';
  const [rows, setRows] = useState<Row[] | null>(null);
  const flags = useLiveQuery(async () => new Set((await db.flags.toCollection().primaryKeys()).map(String)), []);
  const scores = useScores('');
  const isDone = (r: Row) => (r.score ? (scores?.get(r.score) ?? -1) >= PASS : !!flags?.has(r.flag!));
  useEffect(() => void load().then(setRows), []); // eslint-disable-line react-hooks/exhaustive-deps
  const list = rows?.filter((r) => r.level === level) ?? [];
  const n = list.filter(isDone).length;
  const groups = [...new Set(list.map((r) => r.group))];
  const next = flags && scores ? list.find((r) => !isDone(r)) : undefined;
  const row = (r: Row) => <ListRow key={r.id} r={r} done={isDone(r)} best={r.score ? scores?.get(r.score) : undefined} />;
  return (
    <div className="space-y-4 px-5 pt-3 pb-28">
      <Header title={title} onBack={() => navigate(-1)} right={rows ? `${n}/${list.length}` : undefined} />
      {intro && <p className="text-sm text-muted">{intro}</p>}
      <LevelTabs<Level>
        value={level}
        options={LEVELS.map((lv) => ({ value: lv, label: lv.toUpperCase() }))}
        onChange={(lv) => {
          localStorage.setItem('nihongo.libLevel', lv);
          setParams({ lv }, { replace: true });
        }}
      />
      {list.length > 0 && <Progress value={n / list.length} tone="good" className="h-2" label="Số bài đã xong" />}
      {!rows && <Loading rows={7} />}
      {rows && !list.length && <p className="py-10 text-center text-muted">{empty}</p>}
      {go && next && (
        <Link to={next.to} className="tap flex items-center gap-3 rounded-2xl bg-accent-soft px-4 py-3">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-accent">{n ? go : 'Bắt đầu từ bài này'}</span>
            <span className={`block truncate text-lg ${next.titleVi ? 'font-jp' : ''}`}>{next.title}</span>
          </span>
          <Icon name="next" className="h-4 w-4 text-accent" />
        </Link>
      )}
      {list.length > 0 && groups.length === 1 && <Card className="page-in divide-y divide-line overflow-hidden !p-0">{list.map(row)}</Card>}
      {groups.length > 1 && flags && scores && (
        <Folds key={level} id={`${title}.${level}`}>
          {groups.map((g) => {
            const items = list.filter((r) => r.group === g);
            return (
              <Fold key={g} id={g!} title={g} right={`${items.filter(isDone).length}/${items.length}`} flush>
                {items.map(row)}
              </Fold>
            );
          })}
        </Folds>
      )}
      {footer}
    </div>
  );
}

function ListRow({ r, done, best }: { r: Row; done: boolean; best?: number }) {
  const just = useJustDone(r.score ?? r.flag!, done);
  return (
    <Link to={r.to} className="row-tap flex items-center gap-3 px-4 py-3.5">
      <span className="min-w-0 flex-1">
        <span className={`block text-lg leading-snug ${r.titleVi ? 'font-jp' : ''}`}>{r.title}</span>
        {r.titleVi && <span className="block text-sm text-muted">{r.titleVi}</span>}
      </span>
      <span className="shrink-0 text-xs text-muted tabular-nums">{best !== undefined ? `${best}%` : r.note}</span>
      <span className={just ? 'bump' : ''}>
        <CheckDot done={done} />
      </span>
    </Link>
  );
}

export function ReadingList() {
  return (
    <ListPage
      title="Bài đọc"
      go="Đọc tiếp"
      empty="Chưa có bài đọc ở cấp này."
      load={async () => (await loadReadingIndex()).map((r) => ({ id: r.id, level: r.level, to: `/reading/${r.id}`, flag: readingFlag(r.id), group: r.g, title: r.title, titleVi: r.titleVi, note: `${r.n} chữ` }))}
      footer={
        <a href="https://tadoku.org/japanese/en/free-books-en/" target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3.5 text-sm">
          <span className="flex-1">Đọc thêm truyện theo cấp ở trang Tadoku (cần mạng)</span>
          <Icon name="next" className="h-4 w-4 text-muted" />
        </a>
      }
    />
  );
}

/** Nghe đoạn văn: cùng nội dung với bài đọc nhưng nghe trước, không hiện chữ. Tên bài để tiếng Việt cho khỏi lộ từ. */
export function ListenList() {
  return (
    <ListPage
      title="Nghe đoạn văn"
      intro="Nghe cả đoạn không nhìn chữ, trả lời câu hỏi, rồi tìm từ còn thiếu trong từng câu."
      go="Nghe tiếp"
      empty="Chưa có đoạn nào ở cấp này."
      load={async () => (await loadReadingIndex()).filter((r) => r.k !== 'info').map((r) => ({ id: r.id, level: r.level, to: `/listen/${r.id}`, score: `ln:${r.id}`, group: r.g, title: r.titleVi, titleVi: '', note: `${r.n} chữ` }))}
    />
  );
}

export function DialogueList() {
  return (
    <ListPage
      title="Hội thoại"
      empty="Chưa có hội thoại ở cấp này."
      load={async () => (await loadDialogues()).map((d) => ({ id: d.id, level: d.level, to: `/dialogue/${d.id}`, flag: dialogueFlag(d.id), title: d.title, titleVi: d.titleVi, note: `${d.lines.length} câu` }))}
    />
  );
}
