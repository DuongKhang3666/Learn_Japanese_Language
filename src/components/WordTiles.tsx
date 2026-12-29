import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { dropAt, flow } from '../lib/tiles';

// Ghép câu: khung ở trên, các ô chữ ở dưới. Mỗi ô là một phần tử suốt cả câu, chỉ đổi transform:
// chạm thì bay vào hoặc ra, kéo thì đi theo ngón tay và chen vào đúng chỗ thả.

const GAP = 8;
const PAD = 12;
const SPACE = 16;
/** Đi quá chừng này (px) mới tính là kéo, dưới đó là chạm. */
const SLOP = 6;

/**
 * picked: chỉ số các ô trong khung, theo thứ tự. bank: thứ tự các ô ở dưới. tail: dấu cuối câu, hiện khi đã ghép đủ `need` ô.
 * tone: kết quả sau khi chấm.
 */
export function WordTiles({
  tokens,
  bank,
  picked,
  onPicked,
  disabled = false,
  hint,
  tail,
  need = tokens.length,
  tone,
}: {
  tokens: string[];
  bank: number[];
  picked: number[];
  onPicked: (p: number[]) => void;
  disabled?: boolean;
  hint?: string;
  tail?: string;
  need?: number;
  tone?: 'good' | 'bad';
}) {
  const root = useRef<HTMLDivElement>(null);
  const tailEl = useRef<HTMLSpanElement>(null);
  const els = useRef<(HTMLDivElement | null)[]>([]);
  const [size, setSize] = useState<{ w: number[]; h: number; max: number; tail: number } | null>(null);
  const [ready, setReady] = useState(false);
  const [drag, setDrag] = useState<{ i: number; order: number[] } | null>(null);
  const [top, setTop] = useState(-1);
  const grab = useRef<{ i: number; id: number; px: number; py: number; ox: number; oy: number; x: number; y: number; on: boolean; order: number[] } | null>(null);
  const moved = useRef(false);

  useLayoutEffect(() => {
    const box = root.current!;
    const read = () => {
      const s = { w: tokens.map((_, i) => els.current[i]?.offsetWidth ?? 0), h: els.current[0]?.offsetHeight ?? 0, max: box.clientWidth, tail: tailEl.current?.offsetWidth ?? 0 };
      setSize((o) => (o && JSON.stringify(o) === JSON.stringify(s) ? o : s));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(box);
    els.current.forEach((e) => e && ro.observe(e));
    // Lần đặt chỗ đầu tiên không được bay từ góc ra.
    const t = setTimeout(() => setReady(true), 40);
    return () => {
      ro.disconnect();
      clearTimeout(t);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const order = drag?.order ?? picked;
  const s = size ?? { w: tokens.map(() => 0), h: 0, max: 0, tail: 0 };
  const inner = s.max - 2 * PAD;
  const rowH = s.h + GAP;
  const full = !!tail && order.length === need;
  const up = flow([...order.map((i) => s.w[i]), ...(full ? [s.tail] : [])], inner, GAP, rowH, false);
  const down = flow(bank.map((i) => s.w[i]), inner, GAP, rowH, true);
  // Khung cao sẵn bằng phần ô ở dưới, nên đưa ô vào không đẩy cả màn hình xuống.
  const trayH = Math.max(1, up.rows, down.rows) * rowH - GAP + 2 * PAD;
  const bankY = trayH + SPACE;
  const slot = (i: number): [number, number] => {
    const [x, y] = down.at[bank.indexOf(i)] ?? [0, 0];
    return [PAD + x, bankY + y];
  };
  const spot = (i: number): [number, number] => {
    const k = order.indexOf(i);
    return k < 0 ? slot(i) : [PAD + up.at[k][0], PAD + up.at[k][1]];
  };

  // Đặt transform bằng tay: lúc kéo, vị trí đổi liên tục mà không dựng lại giao diện.
  useLayoutEffect(() => {
    if (!size) return;
    tokens.forEach((_, i) => {
      const g = grab.current;
      const [x, y] = drag?.i === i && g ? [g.x, g.y] : spot(i);
      const el = els.current[i];
      if (el) el.style.transform = `translate(${x}px, ${y}px)`;
    });
  });
  // Chấm bài trong lúc tay kia còn giữ một ô: bỏ lượt kéo, ô về chỗ cũ.
  useEffect(() => {
    if (disabled && grab.current) {
      grab.current = null;
      setDrag(null);
    }
  }, [disabled]);

  const toggle = (i: number) => {
    if (disabled || moved.current) return;
    setTop(i);
    onPicked(picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i]);
  };
  const onDown = (e: PointerEvent, i: number) => {
    if (disabled || e.button !== 0 || grab.current) return;
    (els.current[i]!.firstElementChild as HTMLElement).setPointerCapture(e.pointerId);
    grab.current = { i, id: e.pointerId, px: e.clientX, py: e.clientY, ox: 0, oy: 0, x: 0, y: 0, on: false, order: picked };
  };
  const onMove = (e: PointerEvent) => {
    const g = grab.current;
    if (!g || g.id !== e.pointerId) return;
    const el = els.current[g.i]!;
    if (!g.on) {
      if (Math.hypot(e.clientX - g.px, e.clientY - g.py) < SLOP) return;
      // Lấy chỗ đang nhìn thấy, vì ô có thể đang bay dở.
      const a = el.getBoundingClientRect();
      const b = root.current!.getBoundingClientRect();
      Object.assign(g, { on: true, px: e.clientX, py: e.clientY, ox: a.left - b.left, oy: a.top - b.top });
      navigator.vibrate?.(8);
      setTop(g.i);
    }
    g.x = g.ox + e.clientX - g.px;
    g.y = g.oy + e.clientY - g.py;
    const cx = g.x + s.w[g.i] / 2 - PAD;
    const cy = g.y + s.h / 2;
    const rest = g.order.filter((x) => x !== g.i);
    const k = dropAt(rest.map((x) => s.w[x]), inner, GAP, rowH, cx, cy - PAD);
    const next = cy > trayH + SPACE / 2 ? rest : [...rest.slice(0, k), g.i, ...rest.slice(k)];
    const first = drag?.i !== g.i;
    if (first || next.join() !== g.order.join()) {
      g.order = next;
      setDrag({ i: g.i, order: next });
    }
    if (!first) el.style.transform = `translate(${g.x}px, ${g.y}px)`;
  };
  const onUp = (e: PointerEvent, keep: boolean) => {
    const g = grab.current;
    if (!g || g.id !== e.pointerId) return;
    grab.current = null;
    if (!g.on) return;
    moved.current = true;
    setTimeout(() => (moved.current = false));
    setDrag(null);
    if (keep && g.order.join() !== picked.join()) onPicked(g.order);
  };

  const [tx, ty] = full ? up.at[order.length] : [0, 0];
  return (
    <div ref={root} className={`tiles font-jp ${ready ? 'ready' : ''}`} lang="ja" style={{ height: bankY + down.rows * rowH - GAP, visibility: size ? 'visible' : 'hidden' }}>
      <div className={`tiles-tray ${tone ?? ''}`} role="group" aria-label={`Câu đang ghép: ${order.map((i) => tokens[i]).join('') || 'chưa có ô nào'}`} style={{ height: trayH }}>
        {hint && (
          <span className={`tiles-hint ${order.length ? 'off' : ''}`} lang="vi">
            {hint}
          </span>
        )}
        {tail && (
          <span ref={tailEl} className={`tiles-tail ${full ? '' : 'off'}`} style={{ transform: `translate(${PAD + tx}px, ${PAD + ty}px)`, height: s.h }}>
            {tail}
          </span>
        )}
      </div>
      {bank.map((i) => {
        const [x, y] = slot(i);
        return <i key={`s${i}`} className="tiles-slot" style={{ left: x, top: y, width: s.w[i], height: Math.max(0, s.h - 3) }} />;
      })}
      {bank.map((i) => {
        const placed = order.includes(i);
        return (
          <div
            key={i}
            ref={(e) => {
              els.current[i] = e;
            }}
            className={`tile ${placed ? 'placed' : ''} ${drag?.i === i ? 'drag' : i === top ? 'top' : ''}`}
            onPointerDown={(e) => onDown(e, i)}
            onPointerMove={onMove}
            onPointerUp={(e) => onUp(e, true)}
            onPointerCancel={(e) => onUp(e, false)}
          >
            <button type="button" aria-pressed={placed} disabled={disabled} onClick={() => toggle(i)}>
              {tokens[i]}
            </button>
          </div>
        );
      })}
    </div>
  );
}
