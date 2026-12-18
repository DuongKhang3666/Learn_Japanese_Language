import { toHiragana } from 'wanakana';
import { SpeechRecognition as NativeSR } from '@capacitor-community/speech-recognition';
import { isNative, isIOS, isStandalone } from '../../lib/platform';

/** Chuẩn hoá để so: bỏ dấu câu, khoảng trắng; katakana → hiragana. */
export function normalizeJa(s: string): string {
  return toHiragana(s.replace(/[\s、。！？!?,.「」『』（）()・ー〜～]/g, ''), { passRomaji: true });
}

export function similarity(a: string, b: string): number {
  const x = normalizeJa(a);
  const y = normalizeJa(b);
  if (!x.length && !y.length) return 1;
  const dp = Array.from({ length: x.length + 1 }, (_, i) => [i, ...Array(y.length).fill(0)]);
  for (let j = 1; j <= y.length; j++) dp[0][j] = j;
  for (let i = 1; i <= x.length; i++)
    for (let j = 1; j <= y.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
  return 1 - dp[x.length][y.length] / Math.max(x.length, y.length);
}

/**
 * Chấm luyện nói:
 *  - Từ: đạt khi kết quả nhận dạng chứa đúng từ (dạng kanji hay kana đều được).
 *  - Câu: đạt khi giống ≥ 80%.
 */
export function judgeSpeech(heard: string[], target: { text: string; reading?: string }, kind: 'word' | 'sentence'): boolean {
  if (kind === 'word') {
    const forms = [target.text, target.reading].filter(Boolean).map((s) => normalizeJa(s!));
    return heard.some((h) => forms.some((f) => normalizeJa(h).includes(f)));
  }
  return heard.some((h) => similarity(h, target.text) >= 0.8 || (target.reading ? similarity(h, target.reading) >= 0.8 : false));
}

type WebSR = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
};

function webSRClass(): (new () => WebSR) | null {
  const w = window as unknown as { SpeechRecognition?: new () => WebSR; webkitSpeechRecognition?: new () => WebSR };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Có dùng được nhận dạng giọng nói không. iPhone ở chế độ màn hình chính mặc định dùng shadowing. */
export async function recognitionAvailable(): Promise<boolean> {
  if (isNative) {
    try {
      return (await NativeSR.available()).available;
    } catch {
      return false;
    }
  }
  if (isIOS && isStandalone) return false;
  return webSRClass() !== null;
}

/** Nghe một lần, trả về các phương án văn bản. */
export async function recognizeOnce(): Promise<string[]> {
  if (isNative) {
    const perm = await NativeSR.requestPermissions();
    if (perm.speechRecognition !== 'granted') throw new Error('Chưa cấp quyền micro.');
    const res = await NativeSR.start({ language: 'ja-JP', maxResults: 5, popup: false, partialResults: false });
    return res.matches ?? [];
  }
  const SR = webSRClass();
  if (!SR) throw new Error('Trình duyệt không hỗ trợ nhận dạng giọng nói.');
  return new Promise((resolve, reject) => {
    const r = new SR();
    r.lang = 'ja-JP';
    r.interimResults = false;
    r.maxAlternatives = 5;
    let got: string[] = [];
    r.onresult = (e) => {
      const first = e.results[0];
      got = Array.from({ length: first.length }, (_, i) => first[i].transcript);
    };
    r.onerror = (e) => reject(new Error(e.error === 'not-allowed' ? 'Chưa cấp quyền micro.' : `Lỗi nhận dạng: ${e.error}`));
    r.onend = () => resolve(got);
    r.start();
    setTimeout(() => r.stop(), 6000);
  });
}

/** Ghi âm để shadowing. Không lưu file: chỉ giữ trong bộ nhớ cho tới khi rời màn hình. */
export class ShadowRecorder {
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private stream: MediaStream | null = null;

  async start(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.chunks = [];
    this.rec = new MediaRecorder(this.stream);
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.rec.start();
  }

  stop(): Promise<string> {
    return new Promise((resolve) => {
      if (!this.rec) return resolve('');
      this.rec.onstop = () => {
        this.stream?.getTracks().forEach((t) => t.stop());
        resolve(URL.createObjectURL(new Blob(this.chunks, { type: this.rec?.mimeType || 'audio/mp4' })));
      };
      this.rec.stop();
    });
  }
}
