import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { stopSpeaking } from '../lib/speech';

const saved = new Map<string, number>();

/** Mở trang mới thì lên đầu trang; bấm Quay lại thì về đúng chỗ đang xem. */
export function ScrollManager() {
  const { key, pathname, search } = useLocation();
  const type = useNavigationType();
  // Mở một nhóm trong Tra cứu (?t=) cũng tính là sang trang mới.
  const page = `${pathname}#${new URLSearchParams(search).get('t') ?? ''}`;
  const prevPath = useRef(page);

  useEffect(() => {
    history.scrollRestoration = 'manual';
  }, []);

  // Ghi vị trí cuộn của trang đang mở. Bỏ qua các sự kiện cuộn xảy ra trong lúc đang chuyển trang.
  // Phải là layout effect: gỡ bộ ghi trước khi cuộn về đầu, nếu không vị trí 0 bị ghi nhầm cho trang vừa rời.
  useLayoutEffect(() => {
    let live = false;
    const t = setTimeout(() => {
      live = true;
      if (!saved.has(key)) saved.set(key, window.scrollY); // đổi bộ lọc rồi bấm vào luôn, không cuộn thêm
    }, 80);
    const onScroll = () => live && saved.set(key, window.scrollY);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener('scroll', onScroll);
    };
  }, [key]);

  useLayoutEffect(() => {
    const samePage = prevPath.current === page;
    if (!samePage) stopSpeaking();
    prevPath.current = page;
    if (type !== 'POP') {
      if (!samePage) window.scrollTo(0, 0); // đổi bộ lọc trong cùng trang thì giữ nguyên vị trí
      return;
    }
    const y = saved.get(key) ?? 0;
    window.scrollTo(0, y);
    if (!y) return;
    // Danh sách nạp dữ liệu xong mới đủ dài: thử lại tới khi cuộn được, tối đa 1,5 giây.
    let stop = false;
    let held = 0; // giữ đúng chỗ vài khung hình liền, vì nội dung đổi có thể đẩy trang đi
    const until = performance.now() + 1500;
    const cancel = () => (stop = true);
    const tick = () => {
      held = Math.abs(window.scrollY - y) < 2 ? held + 1 : 0;
      if (stop || held > 10 || performance.now() > until) return;
      if (!held) window.scrollTo(0, y);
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
