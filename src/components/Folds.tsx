import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon';
import { Card, Collapse } from './ui';

const Ctx = createContext<{ has: (id: string) => boolean; toggle: (id: string) => void }>({ has: () => true, toggle: () => {} });

const read = (key: string): string[] | null => {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? 'null') as string[] | null;
  } catch {
    return null;
  }
};

/**
 * Các mục xổ xuống trong một khung. Mở được nhiều mục cùng lúc để không mục nào tự nhảy chỗ khi bấm mục khác.
 * Nhớ mục đang mở cho tới khi đóng app, nên quay lại từ trang khác vẫn thấy chỗ vừa xem.
 * first: mục mở sẵn khi người dùng chưa bấm gì. jump: mục phải mở và cuộn tới, khi đi từ một liên kết.
 */
export function Folds({ id, first, jump, children }: { id: string; first?: string; jump?: string | null; children: ReactNode }) {
  const key = `mo.${id}`;
  const [saved, setSaved] = useState(() => read(key));
  const box = useRef<HTMLDivElement>(null);
  const base = saved ?? (first ? [first] : []);
  const [jumped, setJumped] = useState(jump ?? null);
  const open = jumped ? [...new Set([...base, jumped])] : base;
  const now = useRef(open); // bấm hai mục liền nhau trước khi vẽ lại vẫn tính đủ
  useEffect(() => void (now.current = open));
  useEffect(() => {
    if (!jump) return;
    setJumped(jump);
    // Đợi trang mới về đầu rồi mới cuộn tới mục.
    const t = setTimeout(() => box.current?.querySelector(`[data-fold="${CSS.escape(jump)}"]`)?.scrollIntoView({ block: 'start' }), 60);
    return () => clearTimeout(t);
  }, [jump]);
  const toggle = (x: string) => {
    const v = now.current.includes(x) ? now.current.filter((y) => y !== x) : [...now.current, x];
    now.current = v;
    sessionStorage.setItem(key, JSON.stringify(v));
    setSaved(v);
    setJumped(null);
  };
  return (
    <Ctx.Provider value={{ has: (x) => open.includes(x), toggle }}>
      <div ref={box}>
        <Card className="divide-y divide-line overflow-hidden !p-0">{children}</Card>
      </div>
    </Ctx.Provider>
  );
}

/** Một mục: bấm tiêu đề thì nội dung xổ xuống. flush: nội dung sát mép, dùng cho danh sách có dòng kẻ. */
export function Fold({ id, title, sub, right, mark, flush = false, children }: { id: string; title: ReactNode; sub?: ReactNode; right?: ReactNode; mark?: ReactNode; flush?: boolean; children: ReactNode }) {
  const { has, toggle } = useContext(Ctx);
  const open = has(id);
  return (
    <section data-fold={id} className="scroll-mt-4">
      <h2>
        <button onClick={() => toggle(id)} aria-expanded={open} className="row-tap flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left">
          {mark}
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{title}</span>
            {sub && <span className="block text-sm font-normal text-muted">{sub}</span>}
          </span>
          {right && <span className="shrink-0 text-sm font-normal text-muted tabular-nums">{right}</span>}
          <Icon name="down" className={`h-5 w-5 shrink-0 text-muted transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </button>
      </h2>
      <Collapse open={open}>
        <div className={flush ? 'divide-y divide-line border-t border-line bg-line/20' : 'px-4 pt-1 pb-4'}>{children}</div>
      </Collapse>
    </section>
  );
}
