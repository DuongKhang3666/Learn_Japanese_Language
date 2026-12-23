import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { isOnline } from './offline';
import { getSettings } from '../store/settings';

// Web/iPhone: Web Speech API. APK Android: plugin TTS (WebView Android không có speechSynthesis ổn định).

const native = Capacitor.isNativePlatform();

/** Các giọng tiếng Nhật có trên máy (bản web). */
export function japaneseVoices(): SpeechSynthesisVoice[] {
  if (native || typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  return window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('ja'));
}

type Voice = Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'localService'>;

/** Chọn giọng: theo cài đặt, rồi tới giọng nằm sẵn trên máy. Khi mất mạng thì bỏ qua giọng cần mạng nếu còn giọng khác. */
export function chooseVoice<V extends Voice>(voices: V[], want: string, online: boolean): V | null {
  const local = voices.filter((v) => v.localService);
  const usable = !online && local.length ? local : voices;
  const pool = local.length ? local : usable;
  return usable.find((v) => want && v.name === want) ?? pool.find((v) => v.lang.replace('_', '-') === 'ja-JP') ?? pool[0] ?? null;
}

// Danh sách giọng có thể nạp sau, nên hỏi lại mỗi lần đọc.
const pickVoice = () => chooseVoice(japaneseVoices(), getSettings().voice, isOnline());

// Gọi trước một lần để trình duyệt bắt đầu nạp danh sách giọng.
if (!native && typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.getVoices();

let trouble = () => {};
let told = false;
/** Gọi khi giọng đọc không phát được vì mất mạng. Chỉ báo một lần cho tới khi có mạng lại. */
export function onVoiceTrouble(f: () => void): void {
  trouble = f;
  window.addEventListener('online', () => (told = false));
}
function tell() {
  if (!told) trouble();
  told = true;
}

export function speechSupported(): boolean {
  return native || (typeof window !== 'undefined' && 'speechSynthesis' in window);
}

/** true nếu máy có giọng tiếng Nhật. */
export async function hasJapaneseVoice(): Promise<boolean> {
  if (native) {
    try {
      const { languages } = await TextToSpeech.getSupportedLanguages();
      return languages.some((l) => l.toLowerCase().startsWith('ja'));
    } catch {
      return false;
    }
  }
  return pickVoice() !== null;
}

/** Lượt đọc hiện tại: tăng lên thì mọi vòng đọc dài đang chạy tự dừng. */
let turn = 0;

export function stopSpeaking(): void {
  turn++;
  if (native) void TextToSpeech.stop().catch(() => {});
  else if (speechSupported()) window.speechSynthesis.cancel();
}

export function speak(text: string, rate = getSettings().speechRate): Promise<void> {
  turn++;
  return utter(text, rate);
}

function utter(text: string, rate: number, opt: { pitch?: number; voice?: SpeechSynthesisVoice } = {}): Promise<void> {
  if (!text) return Promise.resolve();
  if (native) {
    return TextToSpeech.stop()
      .then(() => TextToSpeech.speak({ text, lang: 'ja-JP', rate, pitch: opt.pitch ?? 1, category: 'playback' }))
      .catch((e) => console.warn('TTS', e));
  }
  if (!speechSupported()) return Promise.resolve();
  const synth = window.speechSynthesis;
  synth.cancel();
  const voice = opt.voice ?? pickVoice();
  if (voice && !voice.localService && !isOnline()) {
    tell();
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ja-JP';
    u.rate = rate;
    u.pitch = opt.pitch ?? 1;
    if (voice) u.voice = voice;
    u.onend = () => resolve();
    u.onerror = (e) => {
      if (/network|unavailable/.test(e.error)) tell();
      resolve();
    };
    synth.speak(u);
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Nghe chậm: đọc chậm hơn, tách câu theo dấu câu và nghỉ giữa các cụm. */
export async function speakSlow(text: string): Promise<void> {
  const rate = Math.max(0.4, getSettings().speechRate * 0.7);
  const parts = text.split(/(?<=[、。！？!?,，])/).map((p) => p.trim()).filter(Boolean);
  await speakParts(parts.map((p) => ({ text: p })), { rate, gap: 350 });
}

export const splitSentences = (text: string) => text.split(/(?<=[。！？!?]」?)(?!」)/).map((p) => p.trim()).filter(Boolean);

/**
 * Đọc lần lượt nhiều câu (bài đọc, hội thoại). Mỗi câu một lượt phát nên không bị trình duyệt cắt giữa chừng.
 * Người nói khác nhau được đọc bằng giọng khác (nếu máy có nhiều giọng) hoặc đổi độ cao.
 * Trả về true nếu đọc hết, false nếu bị dừng.
 */
export async function speakParts(
  parts: { text: string; speaker?: number }[],
  { rate = getSettings().speechRate, gap = 250, onPart }: { rate?: number; gap?: number; onPart?: (i: number) => void } = {},
): Promise<boolean> {
  const mine = ++turn;
  const main = pickVoice();
  const other = japaneseVoices().find((v) => v.name !== main?.name && (v.localService || isOnline()));
  if (main && !main.localService && !isOnline()) {
    tell();
    return true;
  }
  for (const [i, p] of parts.entries()) {
    if (mine !== turn) return false;
    onPart?.(i);
    const second = p.speaker === 1;
    await utter(p.text, rate, second ? (other ? { voice: other } : { pitch: 0.7 }) : { pitch: p.speaker === 0 && !other ? 1.15 : 1 });
    if (mine !== turn) return false;
    if (i < parts.length - 1) await sleep(gap);
  }
  return mine === turn;
}
