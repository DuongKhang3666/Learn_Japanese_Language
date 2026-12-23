import { useLayoutEffect, type RefObject } from 'react';
import { reducedMotion } from './motion';

/**
 * Hiệu ứng rời đi. Lúc React gỡ một khối, để lại bản sao bất động của nó và cho bản sao trượt ra rồi xoá.
 * Khối mới hiện ngay bên dưới, không phải chờ, nên bấm nhanh cũng không bị kẹt hay bấm trúng khối cũ.
 */
type Leave = 'down' | 'sheet' | 'fade' | 'step';

const EASE_IN = 'cubic-bezier(0.4, 0, 1, 1)';
const MS: Record<Leave, number> = { down: 200, sheet: 200, fade: 160, step: 100 };

export function useLeave(ref: RefObject<HTMLElement | null>, kind: Leave, z: number) {
  useLayoutEffect(() => {
    const el = ref.current;
    const parent = el?.parentElement;
    if (!el || !parent) return;
    return () => {
      if (reducedMotion() || document.hidden) return;
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const copy = el.cloneNode(true) as HTMLElement;
      // Đợi React gỡ xong. Khối còn nguyên (effect chạy lại) thì thôi; bước học chỉ trượt ra khi vẫn còn đang trong bài.
      queueMicrotask(() => {
        if (el.isConnected || (kind === 'step' && !parent.isConnected)) return;
        play(copy, box, kind, z, parent.dataset.back !== undefined);
      });
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

function play(copy: HTMLElement, box: DOMRect, kind: Leave, z: number, back: boolean) {
  const stage = document.createElement('div');
  stage.className = 'leaving';
  stage.style.zIndex = String(z);
  stage.inert = true;
  stage.setAttribute('aria-hidden', 'true');
  copy.removeAttribute('role');
  Object.assign(copy.style, { position: 'absolute', inset: 'auto', margin: '0', left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  stage.append(copy);
  document.body.append(stage);

  const opt: KeyframeAnimationOptions = { duration: MS[kind], easing: EASE_IN, fill: 'forwards' };
  if (kind === 'down') copy.animate({ transform: 'translateY(100%)' }, opt);
  else if (kind === 'fade') copy.animate({ opacity: 0, transform: 'translateY(6px)' }, opt);
  else if (kind === 'step') copy.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${back ? 28 : -28}px)` }], { ...opt, easing: 'ease-out' });
  else {
    copy.animate({ backgroundColor: 'transparent' }, opt);
    copy.firstElementChild?.animate({ transform: 'translateY(100%)' }, opt);
  }
  setTimeout(() => stage.remove(), MS[kind] + 20);
}
