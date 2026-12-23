import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { stopSpeaking } from '../lib/speech';

const saved = new Map<string, number>();

/** Mở trang mới thì lên đầu trang; bấm Quay lại thì về đúng chỗ đang xem. */
export function ScrollManager() {
  const { key, pathname } = useLocation();
  const type = useNavigationType();
  const prevPath = useRef(pathname);

  useEffect(() => {
    history.scrollRestoration = 'manual';
  }, []);

  // Ghi vị trí cuộn của trang đang mở. Bỏ qua các sự kiện cuộn xảy ra trong lúc đang chuyển trang.
  useEffect(() => {
    let live = false;
    const t = setTimeout(() => (live = true), 80);
    const onScroll = () => live && saved.set(key, window.scrollY);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener('scroll', onScroll);
    };
  }, [key]);

  useLayoutEffect(() => {
    const samePage = prevPath.current === pathname;
    if (!samePage) stopSpeaking();
    prevPath.current = pathname;
    if (type !== 'POP') {
      if (!samePage) window.scrollTo(0, 0); // đổi bộ lọc trong cùng trang thì giữ nguyên vị trí
      return;
    }
    const y = saved.get(key) ?? 0;
    window.scrollTo(0, y);
    if (!y) return;
    // Danh sách nạp dữ liệu xong mới đủ dài: thử lại tới khi cuộn được, tối đa 1,5 giây.
    let stop = false;
    const until = performance.now() + 1500;
    const cancel = () => (stop = true);
    const tick = () => {
      if (stop || Math.abs(window.scrollY - y) < 2 || performance.now() > until) return;
      window.scrollTo(0, y);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    window.addEventListener('touchstart', cancel, { passive: true, once: true });
    window.addEventListener('wheel', cancel, { passive: true, once: true });
    return () => {
      stop = true;
      window.removeEventListener('touchstart', cancel);
      window.removeEventListener('wheel', cancel);
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
