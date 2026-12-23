import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Card, CheckDot, Header, LevelTabs, Loading, Progress } from '../components/ui';
import { Icon } from '../components/Icon';
import { LEVELS, loadDialogues, loadReadingIndex, type Level } from '../data/content';
import { db } from '../db';
import { dialogueFlag, readingFlag } from '../features/course/course';

interface Row {
  id: string;
  level: Level;
  to: string;
  flag: string;
  title: string;
  titleVi: string;
  note: string;
}

function ListPage({ title, empty, load, footer }: { title: string; empty: string; load: () => Promise<Row[]>; footer?: React.ReactNode }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const level = (params.get('lv') as Level) || (localStorage.getItem('nihongo.libLevel') as Level) || 'n5';
  const [rows, setRows] = useState<Row[] | null>(null);
  const done = useLiveQuery(async () => new Set((await db.flags.toCollection().primaryKeys()).map(String)), []);
  useEffect(() => void load().then(setRows), []); // eslint-disable-line react-hooks/exhaustive-deps
  const list = rows?.filter((r) => r.level === level) ?? [];
  const n = list.filter((r) => done?.has(r.flag)).length;
  return (
    <div className="space-y-4 px-5 pt-3 pb-28">
      <Header title={title} onBack={() => navigate(-1)} right={rows ? `${n}/${list.length}` : undefined} />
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
      {list.length > 0 && (
        <Card className="page-in divide-y divide-line overflow-hidden !p-0" key={level}>
          {list.map((r) => {
            const ok = done?.has(r.flag);
            return (
              <Link key={r.id} to={r.to} className="row-tap flex items-center gap-3 px-4 py-3.5">
                <span className="min-w-0 flex-1">
                  <span className="block font-jp text-lg leading-snug">{r.title}</span>
                  <span className="block text-sm text-muted">{r.titleVi}</span>
                </span>
                <span className="shrink-0 text-xs text-muted tabular-nums">{r.note}</span>
                <CheckDot done={!!ok} />
              </Link>
            );
          })}
        </Card>
      )}
      {footer}
    </div>
  );
}

export function ReadingList() {
  return (
    <ListPage
      title="Bài đọc"
      empty="Chưa có bài đọc ở cấp này."
      load={async () => (await loadReadingIndex()).map((r) => ({ id: r.id, level: r.level, to: `/reading/${r.id}`, flag: readingFlag(r.id), title: r.title, titleVi: r.titleVi, note: `${r.n} chữ` }))}
      footer={
        <a href="https://tadoku.org/japanese/en/free-books-en/" target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3.5 text-sm">
          <span className="flex-1">Đọc thêm truyện theo cấp ở trang Tadoku (cần mạng)</span>
          <Icon name="next" className="h-4 w-4 text-muted" />
        </a>
      }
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
