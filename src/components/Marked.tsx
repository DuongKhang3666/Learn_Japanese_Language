/** Câu hỏi đề thi: phần trong [ ] được gạch chân, ★ được tô màu. */
export function Marked({ text }: { text: string }) {
  return text.split(/(\[[^\]]+\]|★)/).map((p, i) =>
    p === '★' ? (
      <b key={i} className="text-accent">
        ★
      </b>
    ) : p.startsWith('[') ? (
      <span key={i} className="border-b-2 border-accent">
        {p.slice(1, -1)}
      </span>
    ) : (
      p
    ),
  );
}
