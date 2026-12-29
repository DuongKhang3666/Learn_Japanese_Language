import { create } from 'zustand';
import { isNative } from './platform';

/**
 * Dùng khi không có mạng (bản web).
 *  - Lần đầu, service worker tải cả app về máy. Bị ngắt giữa chừng thì tự tải tiếp khi có mạng lại.
 *  - Có bản mới thì chỉ thay khi vừa mở app hoặc khi người dùng rời app lúc không làm bài.
 */
interface OfflineState {
  online: boolean;
  /** none: trình duyệt không lưu được; loading: đang tải lần đầu; paused: bị ngắt, sẽ tải tiếp; ready: dùng được khi mất mạng. */
  app: 'none' | 'loading' | 'paused' | 'ready';
  /** 0–100, null khi chưa biết. */
  percent: number | null;
  /** Có bản mới đã tải xong, chờ thay. */
  update: boolean;
  /** Trang đang mở thiếu dữ liệu vì không tải được. */
  missing: boolean;
  /** Tăng lên để trang đang mở nạp lại dữ liệu. */
  epoch: number;
  /** Phần từ ít gặp của từ điển đã nằm trên máy chưa. */
  dict: 'none' | 'loading' | 'ready';
}

export const useOffline = create<OfflineState>()(() => ({
  online: isOnline(),
  app: isNative ? 'ready' : 'none',
  percent: null,
  update: false,
  missing: false,
  epoch: 0,
  dict: isNative ? 'ready' : 'none',
}));

const set = useOffline.setState;
const get = useOffline.getState;

export function isOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

/** Hỏi thẳng máy chủ, vì navigator.onLine vẫn báo có mạng khi Wi-Fi không ra được internet. */
export async function reachable(): Promise<boolean> {
  try {
    return (await fetch(`./sw.js?ping=${Date.now()}`, { method: 'HEAD', cache: 'no-store' })).ok;
  } catch {
    return false;
  }
}

/** Nạp lại dữ liệu của trang đang mở. Trả về false nếu vẫn chưa có mạng. */
export async function retryPage(): Promise<boolean> {
  if (!(await reachable())) return false;
  set({ missing: false, epoch: get().epoch + 1 });
  return true;
}

// ---------- Từ điển phần từ ít gặp ----------

const DICT_URL = './data/dict-ext-2.json';
/** Bản cũ đã tải trước 5.5.0, thiếu loại từ. */
const OLD_DICT_URL = './data/dict-ext.json';
const DICT_CACHE = 'dict-ext'; // trùng cacheName trong vite.config.ts

export async function checkDict(): Promise<void> {
  if (isNative || typeof caches === 'undefined' || get().dict === 'loading') return;
  const ready = !!(await caches.match(DICT_URL, { cacheName: DICT_CACHE }));
  set({ dict: ready ? 'ready' : 'none' });
  if (ready) void caches.open(DICT_CACHE).then((c) => c.delete(OLD_DICT_URL));
}

export async function downloadDict(): Promise<boolean> {
  if (get().dict !== 'none') return true;
  set({ dict: 'loading' });
  try {
    const res = await fetch(DICT_URL);
    if (!res.ok) throw new Error(String(res.status));
    await (await caches.open(DICT_CACHE)).put(DICT_URL, res);
    set({ dict: 'ready' });
    return true;
  } catch {
    set({ dict: 'none' });
    return false;
  }
}

// ---------- Tải app về máy và cập nhật ----------

/** Màn hình không có gì đang làm dở, nên tải lại trang cũng không mất gì. */
const IDLE = /^\/(course|lookup|more|stats|exam|readings|dialogues|decks|chart|quiz|sentences|sentence-writing|dictation|grammar-drill|speak|listen|radicals|confuse|conjugate|numbers|mistakes|speak-test|guide)?$/;
export function isIdlePath(hash: string): boolean {
  return IDLE.test(hash.replace(/^#/, '').split('?')[0] || '/');
}
const idle = () => isIdlePath(location.hash) && !document.querySelector('[role=dialog]') && !(document.activeElement instanceof HTMLInputElement);

let reg: ServiceWorkerRegistration | undefined;
let forced = false; // người dùng bấm nút cập nhật
let touched = false; // đã chạm vào app từ lúc mở
let seen: ServiceWorker | null = null;
let stale = false; // bản mới đã chạy nhưng trang này vẫn là bản cũ
let wait = 20_000;
let timer: ReturnType<typeof setTimeout> | undefined;
let onReady = () => {};

/** Bản mới đã chạy: tải lại trang, trừ khi người dùng vừa kịp vào bài. */
function takeOver() {
  if ((forced && location.hash.startsWith('#/settings')) || !touched || idle()) return location.reload();
  stale = true;
  set({ update: true });
}

/**
 * Trang đang chạy có khác bản đã lưu trên máy không. Trình duyệt có thể đổi sang bản mới đúng lúc trang đang mở
 * mà không báo gì, nên so tên tệp trong index.html (tên tệp đổi theo nội dung).
 */
async function shellChanged(): Promise<boolean> {
  if (!navigator.serviceWorker.controller) return false;
  try {
    const html = await (await fetch('./index.html')).text();
    return [...html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)].some(([, a]) => !document.querySelector(`[src$="${a}"],[href$="${a}"]`));
  } catch {
    return false;
  }
}

/**
 * Thay bản mới. Trình duyệt đợi bản cũ rảnh hẳn rồi mới thay, có khi hơn 30 giây;
 * lúc đó sự kiện controllerchange sẽ gọi takeOver. Đóng hẳn app rồi mở lại thì thay ngay.
 */
export async function applyUpdate(now = true): Promise<void> {
  forced = now;
  if (stale) return location.reload();
  for (let i = 0; i < 10; i++) {
    if (await shellChanged()) return takeOver();
    if (i && !reg?.waiting && !reg?.installing) return;
    reg?.waiting?.postMessage({ type: 'SKIP_WAITING' });
    await new Promise((ok) => setTimeout(ok, i < 3 ? 300 : 1000));
  }
}

function pause() {
  set({ app: 'paused' });
  clearTimeout(timer);
  timer = setTimeout(() => void install(), wait);
  wait = Math.min(wait * 2, 5 * 60_000);
}

function follow(worker: ServiceWorker) {
  const first = !reg?.active;
  if (first) {
    set({ app: 'loading' });
    void trackPercent();
  }
  worker.addEventListener('statechange', () => {
    if (first && worker.state === 'activated') {
      clearTimeout(timer);
      set({ app: 'ready', percent: 100 });
      onReady();
    } else if (first && worker.state === 'redundant' && !reg?.active) pause();
    else if (!first && worker.state === 'installed') set({ update: true });
  });
}

async function install(): Promise<void> {
  if (get().app === 'loading' || get().app === 'ready') return;
  try {
    reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
  } catch {
    return pause();
  }
  reg.addEventListener('updatefound', () => reg?.installing && reg.installing !== seen && follow((seen = reg.installing)));
  if (reg.active) set({ app: 'ready' });
  if (reg.active) void applyUpdate(false); // bản mới tải xong từ lần trước: thay ngay lúc vừa mở app
  if (reg.installing && reg.installing !== seen) follow((seen = reg.installing));
}

/** Phần trăm tệp đã lưu. Số tệp cần lưu đọc từ chính sw.js. */
async function trackPercent() {
  let total = 0;
  try {
    const text = await (await fetch('./sw.js')).text();
    total = new Set([...text.matchAll(/url:"([^"]+)"/g)].map((m) => m[1])).size;
  } catch {
    return;
  }
  while (total && get().app === 'loading') {
    const name = (await caches.keys()).find((k) => k.includes('precache'));
    const n = name ? (await (await caches.open(name)).keys()).length : 0;
    if (get().app === 'loading') set({ percent: Math.min(99, Math.round((n / total) * 100)) });
    await new Promise((r) => setTimeout(r, 800));
  }
}

export function startOffline(ready: () => void): void {
  onReady = ready;
  window.addEventListener('offline', () => set({ online: false }));
  window.addEventListener('online', () => {
    set({ online: true });
    if (get().app === 'paused') void install();
    if (get().missing && idle()) void retryPage();
  });
  if (isNative) return; // APK đã chứa sẵn mọi tệp
  void checkDict();
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  for (const e of ['pointerdown', 'keydown']) window.addEventListener(e, () => (touched = true), { once: true });

  let controlled = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!controlled) return void (controlled = true); // lần cài đầu tiên
    void shellChanged().then((yes) => yes && takeOver());
  });

  let checked = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (get().update && idle()) void applyUpdate(false);
      return;
    }
    if (get().app === 'paused') void install();
    if (Date.now() - checked > 60 * 60_000) {
      checked = Date.now();
      void reg?.update().catch(() => {});
    }
  });
  void install();
}
