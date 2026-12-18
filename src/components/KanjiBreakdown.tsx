import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { isKanji, loadKanjiIndex, type KanjiIndex } from '../data/content';

let index: KanjiIndex | null = null;

export function useKanjiIndex(): KanjiIndex | null {
  const [k, setK] = useState(index);
  useEffect(() => {
    if (!index) void loadKanjiIndex().then((v) => setK((index = v)));
  }, []);
  return k;
}

/** Nghĩa từng chữ Hán trong từ: 教室 = 教 GIÁO dạy + 室 THẤT phòng. */
export function KanjiBreakdown({ word, className = '' }: { word: string; className?: string }) {
  const idx = useKanjiIndex();
  const chars = [...new Set([...word].filter(isKanji))];
  if (!idx || chars.length === 0) return null;
  return (
    <div className={`flex flex-wrap justify-center gap-2 ${className}`}>
      {chars.map((c) => {
        const k = idx[c];
        return (
          <Link key={c} to={`/kanji/${encodeURIComponent(c)}`} className="rounded-xl border border-line bg-card px-3 py-1.5 text-left text-sm active:scale-95">
            <span className="font-jp text-lg">{c}</span>{' '}
            {k ? (
              <>
                <b className="text-accent">{k[0] || '—'}</b> <span className="text-muted">{k[1].split(/[;,]/)[0]}</span>
              </>
            ) : (
              <span className="text-muted">ngoài JLPT</span>
            )}
          </Link>
        );
      })}
    </div>
  );
}

/** Gợi ý chiều Nghĩa → chữ Nhật: số chữ và âm Hán Việt. */
export function hintOf(word: string, idx: KanjiIndex | null): string {
  const hv = [...word].filter(isKanji).map((c) => idx?.[c]?.[0] || '?');
  return `${[...word].length} chữ` + (hv.length ? ` · Hán Việt: ${hv.join(' ')}` : ' · chỉ có kana');
}
