import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ConjugationTable } from '../components/ConjugationTable';
import { HanViet, KanjiBreakdown } from '../components/KanjiBreakdown';
import { Cells, EnTag, LevelBadge, Loading, primaryBtn, SpeakButton } from '../components/ui';
import { isKanji, LEVELS, loadLevel, type Example } from '../data/content';
import { conjClass, posLabels } from '../features/dict/conjugate';
import { findEntries, type DictItem } from '../features/dict/search';
import { Back, ExampleList, NotFound } from './Details';

/** Câu ví dụ có sẵn trong app chứa từ này. Động từ, tính từ thì tìm theo phần không đổi khi chia. */
async function examplesOf(word: string, pos: string[]): Promise<Example[]> {
  const cls = conjClass(pos);
  const stem = cls && cls !== 'vs' && cls !== 'adj-na' && word.length > 1 ? word.slice(0, -1) : word;
  // Chữ kana ngắn dễ trùng với từ khác nên bỏ qua.
  if (stem.length < 2 && ![...stem].some(isKanji)) return [];
  if (stem.length < 3 && /^[\u3041-\u309f]+$/.test(stem)) return [];
  const out = new Map<string, Example>();
  for (const lv of LEVELS) {
    const d = await loadLevel(lv);
    for (const x of [...d.vocab, ...d.grammar]) for (const e of x.ex) if (e.ja.includes(stem)) out.set(e.ja, e);
    if (out.size >= 5) break;
  }
  return [...out.values()].sort((a, b) => a.ja.length - b.ja.length).slice(0, 5);
}

/** Chi tiết một từ trong từ điển mà không có trong danh sách JLPT. */
export default function EntryPage() {
  const { w = '', r = '' } = useParams();
  const [list, setList] = useState<DictItem[] | null>(null);
  const [ex, setEx] = useState<Example[]>([]);
  useEffect(() => {
    let alive = true;
    setList(null);
    setEx([]);
    void findEntries(w, r).then((items) => {
      if (!alive) return;
      setList(items);
      if (items.length) void examplesOf(w, items[0].pos).then((e) => alive && setEx(e));
    });
    return () => {
      alive = false;
    };
  }, [w, r]);

  if (!list)
    return (
      <div className="pb-28">
        <Back title="Từ điển" />
        <div className="px-5 pt-4">
          <Loading rows={2} />
        </div>
      </div>
    );
  if (!list.length) return <NotFound />;
  const first = list[0];
  const others = [...new Set(list.flatMap((x) => [...x.kanji, ...x.kana]))].filter((f) => f !== w && f !== r);
  return (
    <div className="pb-28">
      <Back title="Từ điển" />
      <div className="space-y-4 px-5">
        <div className="flex items-end gap-4 pt-2">
          <div className="min-w-0 flex-1">
            {w !== r && <div lang="ja" className="mb-1 font-jp text-xl text-accent">{r}</div>}
            <Cells text={w} max={72} room={104} />
          </div>
          <SpeakButton text={r} />
        </div>
        <HanViet word={w} />
        {list.map((x) => (
          <div key={x.id} className="space-y-1">
            <div className="text-xl font-semibold">
              {!x.vi && <EnTag />}
              {x.vi ?? x.en}
            </div>
            {x.vi && <p className="text-sm text-muted">EN: {x.en}</p>}
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
              {!x.unsure && <LevelBadge level={x.jlpt?.level} />}
              {posLabels(x.pos).join(', ')}
            </p>
          </div>
        ))}
        {others.length > 0 && (
          <p className="text-sm text-muted">
            Cách viết, cách đọc khác: <span lang="ja" className="font-jp text-base">{others.slice(0, 6).join('、')}</span>
          </p>
        )}
        <KanjiBreakdown word={w} className="!justify-start" />
        {ex.length > 0 && <ExampleList list={ex} />}
        <ConjugationTable word={w} pos={first.pos} />
        <Link
          to={`/add?w=${encodeURIComponent(w)}&r=${encodeURIComponent(r)}&m=${encodeURIComponent((first.vi ?? first.en).split(' | ')[0])}`}
          className={`block ${primaryBtn}`}
        >
          Lưu vào Từ của tôi
        </Link>
      </div>
    </div>
  );
}
