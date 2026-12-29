import { useEffect, useRef, useState } from 'react';
import { useSettings } from '../store/settings';

/** true nếu máy hoặc app đang bật giảm chuyển động. */
export function reducedMotion(): boolean {
  if (typeof window === 'undefined') return true;
  return useSettings.getState().reduceMotion || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Thời gian (ms) chờ một hiệu ứng rời đi; 0 khi giảm chuyển động. */
export const motionMs = (ms: number) => (reducedMotion() ? 0 : ms);

/** Số chạy dần tới giá trị mới. */
export function useCountUp(value: number, ms = 600, start = 0): number {
  const [shown, setShown] = useState(() => (reducedMotion() ? value : start));
  const from = useRef(shown);
  useEffect(() => {
    const a = from.current;
    if (a === value) return;
    if (reducedMotion() || document.hidden) {
      from.current = value;
      setShown(value);
      return;
    }
    const t0 = performance.now();
    let raf = requestAnimationFrame(function tick(t) {
      const k = Math.min(1, Math.max(0, (t - t0) / ms));
      const v = Math.round(a + (value - a) * (1 - (1 - k) ** 3));
      from.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return shown;
}
