import { create } from 'zustand';
import { LEVELS, type Level } from '../data/content';
import { isNative } from './platform';

/**
 * Giọng người thật cho từ vựng (Kanji alive). Mỗi cấp một gói public/audio/<cấp>.bin gồm các tệp AAC nối nhau.
 * Gói đã lưu trên máy thì cắt ra phát, chưa lưu mà có mạng thì chỉ tải đúng đoạn của từ đó.
 */
interface Pack {
  size: number;
  words: Record<string, [offset: number, length: number]>;
}
type Index = Record<Level, Pack>;

const CACHE = 'audio-1';
const url = (lv: Level) => `./audio/${lv}.bin`;

interface AudioState {
  /** Trạng thái từng gói: saved = nằm trên máy. */
  packs: Record<Level, 'none' | 'loading' | 'saved'>;
}
export const useAudio = create<AudioState>()(() => ({ packs: Object.fromEntries(LEVELS.map((lv) => [lv, isNative ? 'saved' : 'none'])) as AudioState['packs'] }));
const mark = (lv: Level, v: AudioState['packs'][Level]) => useAudio.setState((s) => ({ packs: { ...s.packs, [lv]: v } }));

let index: Promise<Index | null> | null = null;
export function audioIndex(): Promise<Index | null> {
  index ??= fetch('./audio/index.json')
    .then((r) => (r.ok ? (r.json() as Promise<Index>) : null))
    .catch(() => null)
    .then((v) => {
      if (!v) index = null; // lần sau thử lại
      return v;
    });
  return index;
}

const blobs = new Map<Level, Blob>();
async function savedPack(lv: Level): Promise<Blob | null> {
  const have = blobs.get(lv);
  if (have) return have;
  let res: Response | undefined;
  if (isNative) res = await fetch(url(lv));
  else if (typeof caches !== 'undefined') res = await (await caches.open(CACHE)).match(url(lv));
  if (!res?.ok) return null;
  const b = await res.blob();
  blobs.set(lv, b);
  if (useAudio.getState().packs[lv] !== 'saved') mark(lv, 'saved');
  return b;
}

/** Xem gói nào đã nằm trên máy (cho trang Cài đặt). */
export async function checkPacks(): Promise<void> {
  if (isNative || typeof caches === 'undefined') return;
  const c = await caches.open(CACHE);
  const idx = await audioIndex();
  for (const lv of LEVELS) {
    if (useAudio.getState().packs[lv] === 'loading') continue;
    const res = await c.match(url(lv));
    // Gói của bản cũ khác cỡ thì vị trí các từ đã lệch: bỏ đi.
    if (res && idx && Number(res.headers.get('x-size')) !== idx[lv].size) {
      await c.delete(url(lv));
      blobs.delete(lv);
      mark(lv, 'none');
    } else mark(lv, res ? 'saved' : 'none');
  }
}

export async function savePack(lv: Level): Promise<boolean> {
  if (useAudio.getState().packs[lv] !== 'none') return true;
  mark(lv, 'loading');
  try {
    const res = await fetch(url(lv));
    if (!res.ok) throw new Error(String(res.status));
    const b = await res.blob();
    if (typeof caches !== 'undefined') await (await caches.open(CACHE)).put(url(lv), new Response(b, { headers: { 'x-size': String(b.size), 'content-type': 'application/octet-stream' } }));
    blobs.set(lv, b);
    mark(lv, 'saved');
    return true;
  } catch {
    mark(lv, 'none');
    return false;
  }
}

export async function removePack(lv: Level): Promise<void> {
  blobs.delete(lv);
  await (await caches.open(CACHE)).delete(url(lv));
  mark(lv, 'none');
}

let checked: Promise<void> | null = null;
/** Đoạn âm thanh của một từ, null nếu không có bản thu hoặc không lấy được. */
async function clipOf(say: string): Promise<Blob | null> {
  const idx = await audioIndex();
  const lv = LEVELS.find((l) => idx?.[l].words[say]);
  if (!idx || !lv) return null;
  await (checked ??= checkPacks());
  const [at, len] = idx[lv].words[say];
  const pack = await savedPack(lv);
  if (pack) return pack.slice(at, at + len, 'audio/aac');
  if (navigator.onLine === false) return null;
  const res = await fetch(url(lv), { headers: { Range: `bytes=${at}-${at + len - 1}` } });
  if (!res.ok) return null;
  const b = await res.blob();
  // Nghe từ của cấp nào thì lưu luôn gói cấp đó để lần sau không cần mạng, trừ khi máy đang tiết kiệm dữ liệu.
  if (!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData) void savePack(lv);
  return b.size === len ? new Blob([b], { type: 'audio/aac' }) : b.slice(at, at + len, 'audio/aac');
}

let player: HTMLAudioElement | null = null;
let finish = () => {};
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
/** iPhone chỉ cho phát tiếng sau khi người dùng chạm vào màn hình: mở khoá sẵn ở lần chạm đầu. */
export function unlockAudio(): void {
  if (typeof Audio === 'undefined') return;
  window.addEventListener(
    'pointerdown',
    () => {
      player ??= new Audio();
      if (player.src) return;
      player.src = SILENCE;
      void player.play().catch(() => {});
      void audioIndex();
    },
    { once: true },
  );
}

export function stopClip(): void {
  player?.pause();
  finish();
}

/** Phát bản thu của từ. Trả về false nếu không có, để nơi gọi chuyển sang giọng máy. still: lượt đọc này còn hiệu lực không. */
export async function playClip(say: string, rate: number, still: () => boolean): Promise<boolean> {
  if (typeof Audio === 'undefined') return false;
  const clip = await clipOf(say).catch(() => null);
  if (!clip || !still()) return false;
  const src = URL.createObjectURL(clip);
  const a = (player ??= new Audio());
  try {
    return await new Promise<boolean>((resolve) => {
      finish = () => resolve(true);
      a.onended = () => resolve(true);
      a.onerror = () => resolve(false);
      a.src = src;
      a.playbackRate = rate;
      a.play().catch(() => resolve(false));
    });
  } finally {
    finish = () => {};
    a.onended = a.onerror = null;
    URL.revokeObjectURL(src);
  }
}
