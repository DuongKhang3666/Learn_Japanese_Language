import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { getSettings } from '../store/settings';

// Web/iPhone: Web Speech API. APK Android: plugin TTS (WebView Android không có speechSynthesis ổn định).

const native = Capacitor.isNativePlatform();
let jaVoice: SpeechSynthesisVoice | null | undefined;

/** Các giọng tiếng Nhật có trên máy (bản web). */
export function japaneseVoices(): SpeechSynthesisVoice[] {
  if (native || typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  return window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('ja'));
}

function pickVoice(): SpeechSynthesisVoice | null {
  const want = getSettings().voice;
  if (jaVoice !== undefined && (!want || jaVoice?.name === want)) return jaVoice;
  const voices = japaneseVoices();
  if (!voices.length) return null; // danh sách giọng có thể chưa nạp xong
  jaVoice = (want && voices.find((v) => v.name === want)) || voices.find((v) => v.lang === 'ja-JP') || voices[0];
  return jaVoice;
}

if (!native && typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.addEventListener?.('voiceschanged', () => {
    jaVoice = undefined;
    pickVoice();
  });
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
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ja-JP';
    u.rate = rate;
    u.pitch = opt.pitch ?? 1;
    const voice = opt.voice ?? pickVoice();
    if (voice) u.voice = voice;
    u.onend = () => resolve();
    u.onerror = () => resolve();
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
  const other = japaneseVoices().find((v) => v.name !== main?.name);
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
