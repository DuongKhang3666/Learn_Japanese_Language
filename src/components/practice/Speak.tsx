import { useEffect, useRef, useState } from 'react';
import { db } from '../../db';
import { charMarks, judgeSpeech, NEEDS_NET, recognitionAvailable, recognizeOnce, ShadowRecorder } from '../../features/speaking/speaking';
import { useOffline } from '../../lib/offline';
import { isNative } from '../../lib/platform';
import { speak } from '../../lib/speech';
import { plainSay } from '../../lib/voice';
import { Icon } from '../Icon';
import { primaryBtn } from '../ui';

let known: boolean | null = null;
/** Có chấm được bằng nhận dạng giọng nói không. Bản web cần mạng cho việc này. */
export function useRecognition(): boolean | null {
  const [can, setCan] = useState(known);
  const offline = useOffline((s) => !s.online) && !isNative;
  useEffect(() => {
    if (known === null) void recognitionAvailable().then((ok) => setCan((known = ok)));
  }, []);
  return can === null ? null : can && !offline;
}

/** Nút ghi âm dùng chung: bấm để ghi, bấm lại để dừng, trả về đường dẫn đoạn ghi. */
export function useRecorder() {
  const rec = useRef<ShadowRecorder | null>(null);
  const [on, setOn] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const live = useRef<string | null>(null);
  const clear = () => {
    if (live.current) URL.revokeObjectURL(live.current);
    live.current = null;
    setUrl(null);
  };
  useEffect(
    () => () => {
      if (live.current) URL.revokeObjectURL(live.current);
      void rec.current?.stop();
    },
    [],
  );
  const start = async () => {
    clear();
    setError(null);
    const r = new ShadowRecorder();
    try {
      await r.start();
      rec.current = r;
      setOn(true);
      return true;
    } catch {
      setError('Không mở được micro. Hãy cấp quyền micro cho app.');
      return false;
    }
  };
  const stop = async () => {
    const r = rec.current;
    rec.current = null;
    setOn(false);
    if (!r) return;
    live.current = await r.stop();
    setUrl(live.current);
  };
  return { on, url, error, start, stop, clear };
}

export const RecDot = () => (
  <span className="relative flex h-3 w-3">
    <span className="ring-out absolute inset-0 rounded-full bg-current" />
    <span className="h-3 w-3 rounded-full bg-current" />
  </span>
);

/** Hai nút tự chấm sau khi nghe lại giọng mình. */
export function SelfGrade({ onGrade, labels = ['Nói được', 'Còn vấp'] }: { onGrade: (ok: boolean) => void; labels?: [string, string] }) {
  return (
    <div className="flex gap-3">
      <button onClick={() => onGrade(false)} className="tap min-h-12 flex-1 rounded-2xl bg-bad-soft font-semibold text-bad">
        {labels[1]}
      </button>
      <button onClick={() => onGrade(true)} className="tap min-h-12 flex-1 rounded-2xl bg-good-soft font-semibold text-good">
        {labels[0]}
      </button>
    </div>
  );
}

/**
 * Nói một từ hoặc một câu rồi chấm: máy nhận dạng và chấm từng chữ, không nhận dạng được thì ghi âm,
 * nghe mẫu xen với giọng mình rồi tự chấm. onScore nhận điểm 0 đến 1.
 */
export function SpeakPad({ text, reading, say, kind, done, onScore }: { text: string; reading: string; say: string; kind: 'word' | 'sentence'; done: boolean; onScore: (s: number) => void }) {
  const can = useRecognition();
  const [forced, setForced] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [heard, setHeard] = useState<string[] | null>(null);
  const rec = useRecorder();
  const machine = can && !forced;
  const marks = heard ? charMarks(reading, heard) : null;

  const grade = (score: number, mode: 'recognition' | 'shadowing', passed: boolean) => {
    void db.speaking.add({ at: Date.now(), text, mode, passed });
    onScore(score);
  };
  const listen = async () => {
    setHeard(null);
    setMsg(null);
    setBusy(true);
    try {
      const res = await recognizeOnce();
      if (!res.length) setMsg('Chưa nghe thấy gì, hãy nói lại.');
      else {
        setHeard(res);
        const ok = judgeSpeech(res, { text, reading }, kind);
        const m = charMarks(reading, res);
        grade(ok ? 1 : m.filter((x) => x.ok).length / Math.max(1, m.length), 'recognition', ok);
      }
    } catch (e) {
      const m = e instanceof Error ? e.message : 'Không nhận dạng được.';
      if (m === NEEDS_NET) setForced(true);
      setMsg(m === NEEDS_NET ? `${m} Chuyển sang ghi âm rồi tự chấm.` : m);
    } finally {
      setBusy(false);
    }
  };
  const compare = async () => {
    await speak(say);
    if (rec.url) await new Audio(rec.url).play().catch(() => {});
  };

  return (
    <div className="space-y-3 text-center">
      {machine ? (
        <button onClick={() => void listen()} disabled={busy} className={`${done ? 'btn btn-plain' : primaryBtn} inline-flex items-center justify-center gap-2.5`}>
          {busy ? <RecDot /> : <Icon name="mic" />}
          {busy ? 'Đang nghe, hãy nói…' : done ? 'Nói lại' : 'Bấm rồi nói'}
        </button>
      ) : (
        <button onClick={() => void (rec.on ? rec.stop() : rec.start())} className={`${done ? 'btn btn-plain' : primaryBtn} inline-flex items-center justify-center gap-2.5`}>
          {rec.on ? <RecDot /> : <Icon name="mic" />}
          {rec.on ? 'Dừng ghi' : rec.url ? 'Ghi lại' : 'Ghi âm giọng mình'}
        </button>
      )}
      {rec.url && !rec.on && (
        <button onClick={() => void compare()} className="btn btn-plain">
          Nghe mẫu rồi nghe mình
        </button>
      )}
      {rec.url && !rec.on && !done && <SelfGrade labels={['Giống mẫu', 'Chưa giống']} onGrade={(ok) => grade(ok ? 1 : 0.4, 'shadowing', ok)} />}
      {(msg || rec.error) && <p className="text-sm text-muted">{msg ?? rec.error}</p>}
      {marks && (
        <div className="space-y-1">
          <p lang="ja" className="font-jp text-2xl tracking-wide">
            {marks.map((m, k) => (
              <span key={k} className={m.ok ? 'text-good' : 'text-bad underline decoration-dotted'}>
                {m.ch}
              </span>
            ))}
          </p>
          <p className="text-xs text-muted">Xanh là chữ máy nghe ra, đỏ là chữ chưa rõ.</p>
          <p className="text-sm text-muted">
            Nghe được: <span lang="ja" className="font-jp">{heard![0]}</span>
          </p>
        </div>
      )}
      {!machine && can !== null && !rec.url && <p className="text-xs text-muted">Nghe mẫu, ghi giọng mình, nghe xen kẽ rồi tự chấm. App không lưu file ghi âm.</p>}
      <span className="sr-only">{plainSay(say)}</span>
    </div>
  );
}
