import { useRef, type ReactNode } from 'react';
import { useLeave } from '../lib/leave';

/**
 * Một bước trong bài (thẻ học hoặc câu hỏi). Sang bước sau: cũ trượt ra trái, mới vào từ phải; lùi lại thì ngược chiều.
 * `order` là thứ tự để biết đang tiến hay lùi; `id` (mặc định là order) đổi thì coi là bước mới.
 */
export function Step({ order, id = order, className = '', children }: { order: number; id?: string | number; className?: string; children: ReactNode }) {
  const at = useRef({ id, order, back: false });
  if (at.current.id !== id) at.current = { id, order, back: order < at.current.order };
  const { back } = at.current;
  return (
    <div className={`flex flex-col ${className}`} data-back={back ? '' : undefined}>
      <Body key={id} back={back}>
        {children}
      </Body>
    </div>
  );
}

function Body({ back, children }: { back: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLeave(box, 'step', 5);
  return (
    <div ref={box} className={`flex flex-1 flex-col ${back ? 'step-back' : 'step-in'}`}>
      {children}
    </div>
  );
}
