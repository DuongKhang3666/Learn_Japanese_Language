import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { SystemBars, SystemBarsStyle } from '@capacitor/core';
import { useSettings, type DarkStyle, type Theme } from '../store/settings';
import { reducedMotion } from './motion';
import { isNative } from './platform';

const media = () => window.matchMedia('(prefers-color-scheme: dark)');

/** Giao diện thật sự đang hiện: "system" được đổi thành sáng hoặc tối theo máy. */
export const resolveTheme = (theme: Theme, systemDark: boolean): 'light' | 'dark' => (theme === 'system' ? (systemDark ? 'dark' : 'light') : theme);

/** Ghi lựa chọn giao diện lên thẻ <html>. index.html làm việc này trước một lần để không loé nền sáng. */
export function applyLook() {
  const { theme, darkStyle, reduceMotion } = useSettings.getState();
  const root = document.documentElement;
  const now = resolveTheme(theme, media().matches);
  const changed = root.dataset.theme !== now;
  root.dataset.theme = now;
  root.dataset.dark = darkStyle;
  if (reduceMotion) root.dataset.motion = 'reduced';
  else delete root.dataset.motion;
  // Thanh trạng thái của điện thoại cùng màu nền, chữ trên đó đủ tương phản.
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--paper').trim() || '#f1f6f1');
  if (isNative && (changed || !started)) void SystemBars.setStyle({ style: now === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
  started = true;
}
let started = false;

/** Đổi màu bằng cách mờ dần, dùng khi máy không hỗ trợ hiệu ứng lan. */
function fade(change: () => void) {
  const root = document.documentElement;
  if (reducedMotion()) return change();
  root.classList.add('theme-fade');
  change();
  setTimeout(() => root.classList.remove('theme-fade'), 340);
}

export function startTheme() {
  applyLook();
  useSettings.subscribe(applyLook);
  media().addEventListener?.('change', () => fade(applyLook));
}

let spreads = 0;
/** Đổi giao diện; màu mới lan thành vòng tròn từ nút vừa bấm. */
export function changeLook(patch: { theme?: Theme; darkStyle?: DarkStyle }, from?: Element) {
  const s = useSettings.getState();
  const look = (o: { theme: Theme; darkStyle: DarkStyle }) => {
    const t = resolveTheme(o.theme, media().matches);
    return t === 'dark' ? o.darkStyle : t;
  };
  const change = () => flushSync(() => s.update(patch));
  if (look(s) === look({ ...s, ...patch })) return change();
  if (reducedMotion() || document.hidden || !document.startViewTransition) return fade(change);

  const root = document.documentElement;
  const b = from?.getBoundingClientRect();
  const x = b ? b.left + b.width / 2 : innerWidth / 2;
  const y = b ? b.top + b.height / 2 : 0;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const id = ++spreads;
  root.classList.add('theme-spread');
  const vt = document.startViewTransition(change);
  vt.ready
    .then(() =>
      root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] }, { duration: 480, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' }),
    )
    .catch(() => {});
  void vt.finished.catch(() => {}).then(() => id === spreads && root.classList.remove('theme-spread')) /* bấm liên tiếp: để lần sau cùng dọn */;
}

const watch = (cb: () => void) => {
  const off = useSettings.subscribe(cb);
  const m = media();
  m.addEventListener?.('change', cb);
  return () => {
    off();
    m.removeEventListener?.('change', cb);
  };
};

/** true khi app đang hiện nền tối. */
export const useIsDark = () => useSyncExternalStore(watch, () => resolveTheme(useSettings.getState().theme, media().matches) === 'dark');
