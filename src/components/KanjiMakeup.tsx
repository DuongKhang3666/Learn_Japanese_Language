import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { loadKanjiParts, loadRadicals, type KanjiParts, type Radical } from '../data/content';
import { useKanjiIndex } from './KanjiBreakdown';
import { Card } from './ui';

export function useRadicals(): { radicals: Radical[] | null; parts: KanjiParts | null } {
  const [d, setD] = useState<{ radicals: Radical[] | null; parts: KanjiParts | null }>({ radicals: null, parts: null });
  useEffect(() => void Promise.all([loadRadicals(), loadKanjiParts()]).then(([radicals, parts]) => setD({ radicals, parts })), []);
  return d;
}

/** Cấu tạo của một kanji: bộ thủ, phần gợi nghĩa, phần gợi âm và các chữ cùng phần gợi âm. */
export function KanjiMakeup({ char }: { char: string }) {
  const { radicals, parts } = useRadicals();
  const idx = useKanjiIndex();
  const me = parts?.k[char];
  if (!radicals || !parts || !idx || !me) return null;
  const [no, ...list] = me;
  const rad = radicals.find((r) => r.n === no)!;
  const radOf = (c: string) => radicals.find((r) => r.c === c || r.v.includes(c));
  const phon = list.find((p) => p.endsWith('!'));
  const family = phon ? Object.keys(parts.k).filter((c) => c !== char && parts.k[c].includes(phon) && idx[c]).sort((a, b) => idx[b][2].localeCompare(idx[a][2])) : [];
  const sound = phon?.slice(0, -1);
  return (
    <Card className="space-y-3">
      <h2 className="text-sm font-semibold text-muted">Cấu tạo</h2>
      <Link to={`/radical/${rad.n}`} className="tap block text-sm">
        Bộ thủ <span lang="ja" className="font-jp text-lg text-accent">{rad.c}</span> <b className="uppercase">{rad.hv}</b>: {rad.vi}
      </Link>
      {list.length > 1 && (
        <div className="flex flex-wrap items-stretch gap-2">
          {list.map((p) => {
            const c = p.replace('!', '');
            const r = radOf(c);
            const role = p.endsWith('!') ? 'gợi âm' : r?.n === no ? 'gợi nghĩa' : null;
            const hv = idx[c]?.[0] || r?.hv.toUpperCase() || parts.x[c];
            const vi = idx[c]?.[1] ?? r?.vi;
            const to = idx[c] ? `/kanji/${encodeURIComponent(c)}` : r ? `/radical/${r.n}` : null;
            const body = (
              <>
                <span lang="ja" className="font-jp text-3xl leading-tight">{c}</span>
                {hv && <b className="text-warn">{hv}</b>}
                {vi && <span className="line-clamp-2 text-muted">{vi.split(/[;,(]/)[0]}</span>}
                {role && <span className={`mt-1 rounded-full px-2 py-0.5 ${role === 'gợi âm' ? 'bg-plum-soft text-plum' : 'bg-accent-soft text-accent'}`}>{role}</span>}
              </>
            );
            const cls = 'flex max-w-28 min-w-18 flex-col items-center rounded-2xl bg-line/45 px-3 py-2 text-center text-xs';
            return to ? (
              <Link key={p} to={to} className={`tap ${cls}`}>
                {body}
              </Link>
            ) : (
              <span key={p} className={cls}>
                {body}
              </span>
            );
          })}
        </div>
      )}
      {family.length > 0 && (
        <div>
          <p className="mb-1.5 text-sm text-muted">
            Chữ khác cũng lấy âm từ <span lang="ja" className="font-jp text-base text-ink">{sound}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {family.slice(0, 12).map((c) => (
              <Link key={c} to={`/kanji/${encodeURIComponent(c)}`} className="tap flex min-h-11 items-center gap-1.5 rounded-xl border border-line px-2.5 text-xs text-muted">
                <span lang="ja" className="font-jp text-2xl leading-none text-ink">{c}</span>
                {idx[c][0]}
              </Link>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
