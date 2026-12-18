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

export function speak(text: string, rate = getSettings().speechRate): Promise<void> {
  if (!text) return Promise.resolve();
  if (native) {
    return TextToSpeech.stop()
      .then(() => TextToSpeech.speak({ text, lang: 'ja-JP', rate, category: 'playback' }))
      .catch((e) => console.warn('TTS', e));
  }
  if (!speechSupported()) return Promise.resolve();
  const synth = window.speechSynthesis;
  synth.cancel();
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ja-JP';
    u.rate = rate;
    const voice = pickVoice();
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
  for (const [i, p] of parts.entries()) {
    await speak(p, rate);
    if (i < parts.length - 1) await sleep(350);
  }
}
