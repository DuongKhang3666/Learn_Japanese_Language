import { parseFurigana } from '../data/content';
import { useSettings } from '../store/settings';

/** Hiện câu có furigana ({漢字|かんじ}) bằng <ruby>; tắt furigana trong Cài đặt thì chỉ hiện chữ. */
export function Furigana({ f, className = '', show }: { f: string; className?: string; show?: boolean }) {
  const furigana = useSettings((s) => s.furigana);
  const on = show ?? furigana;
  return (
    <span className={`font-jp ${className}`} lang="ja">
      {parseFurigana(f).map((s, i) =>
        s.ruby && on ? (
          <ruby key={i}>
            {s.text}
            <rt className="text-[0.55em] text-muted">{s.ruby}</rt>
          </ruby>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </span>
  );
}
