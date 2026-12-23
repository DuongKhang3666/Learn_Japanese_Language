import { conjClass, conjugate } from '../features/dict/conjugate';
import { Card } from './ui';

/** Bảng chia động từ, tính từ. Từ không chia được thì không hiện gì. */
export function ConjugationTable({ word, pos }: { word: string; pos: string[] }) {
  const rows = conjugate(word, pos);
  if (!rows.length) return null;
  return (
    <Card>
      <h2 className="mb-1 text-sm font-semibold text-muted">{conjClass(pos)?.startsWith('adj') ? 'Cách chia tính từ' : 'Cách chia động từ'}</h2>
      <dl className="divide-y divide-line">
        {rows.map((r) => (
          <div key={r.label} className="flex items-baseline justify-between gap-3 py-1.5">
            <dt className="shrink-0 text-sm text-muted">{r.label}</dt>
            <dd lang="ja" className="font-jp min-w-0 text-right text-lg break-words">{r.form}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
