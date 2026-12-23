import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Step } from '../components/Step';
import { BackButton, Card, LevelTabs, Segmented, SpeakButton, primaryBtn, secondaryBtn } from '../components/ui';
import { LEVELS, loadLevel, type Level } from '../data/content';
import { db } from '../db';
import { wordMeaning } from '../features/quiz/questions';
import { shuffle } from '../features/quiz/quiz';
import { charMarks, judgeSpeech, NEEDS_NET, recognitionAvailable, recognizeOnce, ShadowRecorder } from '../features/speaking/speaking';
import { kanaOfFurigana } from '../data/content';
import { useOffline } from '../lib/offline';
import { isNative } from '../lib/platform';
import { speak } from '../lib/speech';

interface Target {
  text: string;
  reading?: string;
  meaning: string;
}

export default function SpeakPage() {
  const navigate = useNavigate();
  const [level, setLevel] = useState<Level>('n5');
  const [kind, setKind] = useState<'word' | 'sentence'>('word');
  const [targets, setTargets] = useState<Target[]>([]);
  const [i, setI] = useState(0);
  const [canRecognize, setCanRecognize] = useState<boolean | null>(null);
  const [picked, setMode] = useState<'recognition' | 'shadowing'>('shadowing');
  // Bản web gửi giọng nói lên máy chủ để nhận dạng, nên mất mạng thì chỉ còn shadowing.
  const offline = useOffline((s) => !s.online) && !isNative;
  const mode = offline ? 'shadowing' : picked;
  const [status, setStatus] = useState<string | null>(null);
  const [heard, setHeard] = useState<string[] | null>(null);
  const [passed, setPassed] = useState<boolean | null>(null);
  const [recording, setRecording] = useState(false);
  const [myAudio, setMyAudio] = useState<string | null>(null);
  const recorder = useRef(new ShadowRecorder());
  const [score, setScore] = useState({ pass: 0, total: 0 });

  useEffect(() => {
    void recognitionAvailable().then((ok) => {
      setCanRecognize(ok);
      setMode(ok ? 'recognition' : 'shadowing');
    });
  }, []);

  useEffect(() => {
    void loadLevel(level).then((d) => {
      const list =
        kind === 'word'
          ? shuffle(d.vocab).slice(0, 10).map((w) => ({ text: w.w, reading: w.r, meaning: wordMeaning(w) }))
          : shuffle(d.vocab.filter((w) => w.ex[0] && w.ex[0].ja.length <= 24)).slice(0, 10).map((w) => ({ text: w.ex[0].ja, reading: kanaOfFurigana(w.ex[0].f), meaning: w.ex[0].vi ?? w.ex[0].en }));
      setTargets(list);
      setI(0);
      reset();
    });
  }, [level, kind]);

  const reset = () => {
    setHeard(null);
    setPassed(null);
    setStatus(null);
    if (myAudio) URL.revokeObjectURL(myAudio);
    setMyAudio(null);
  };

  const t = targets[i];
  const record = (ok: boolean) => {
    setPassed(ok);
    setScore((s) => ({ pass: s.pass + (ok ? 1 : 0), total: s.total + 1 }));
    void db.speaking.add({ at: Date.now(), text: t.text, mode, passed: ok });
  };

  const listen = async () => {
    reset();
    setStatus('Đang nghe… hãy nói');
    try {
      const res = await recognizeOnce();
      setHeard(res);
      setStatus(null);
      record(judgeSpeech(res, t, kind));
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Không nhận dạng được.';
      if (msg === NEEDS_NET) setMode('shadowing');
      setStatus(msg === NEEDS_NET ? `${msg} Đã chuyển sang ghi âm: nghe mẫu, ghi giọng mình rồi tự chấm.` : msg);
    }
  };

  const toggleRecord = async () => {
    try {
      if (!recording) {
        reset();
        await recorder.current.start();
        setRecording(true);
      } else {
        setMyAudio(await recorder.current.stop());
        setRecording(false);
      }
    } catch {
      setStatus('Không mở được micro. Hãy cấp quyền micro cho app.');
      setRecording(false);
    }
  };

  const compare = async () => {
    await speak(kind === 'word' ? (t.reading ?? t.text) : t.text);
    if (myAudio) await new Audio(myAudio).play().catch(() => {});
  };

  return (
    <div className="space-y-4 px-5 pt-4 pb-28">
      <div className="flex items-center gap-2">
        <BackButton onClick={() => navigate(-1)} />
        <h1 className="text-xl font-bold">Luyện nói</h1>
        <span className="ml-auto text-sm text-muted tabular-nums">
          Đạt {score.pass}/{score.total}
        </span>
      </div>
      <LevelTabs<Level> value={level} options={LEVELS.map((lv) => ({ value: lv, label: lv.toUpperCase() }))} onChange={setLevel} />
      <Segmented
        label="Nội dung"
        value={kind}
        onChange={setKind}
        options={[
          { value: 'word', label: 'Từ' },
          { value: 'sentence', label: 'Câu' },
        ]}
      />
      {canRecognize && offline && <p className="text-xs text-muted">Đang không có mạng nên chưa chấm bằng nhận dạng giọng nói được. Hãy nghe mẫu, ghi âm giọng mình, nghe xen kẽ rồi tự chấm.</p>}
      {canRecognize && !offline && (
        <Segmented
          label="Cách luyện"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'recognition', label: 'Nhận dạng' },
            { value: 'shadowing', label: 'Shadowing' },
          ]}
        />
      )}
      {canRecognize === false && (
        <p className="text-xs text-muted">Thiết bị này không hỗ trợ nhận dạng giọng nói ổn định (thường gặp trên iPhone khi mở từ màn hình chính), nên dùng shadowing: nghe mẫu, ghi âm giọng mình, nghe xen kẽ rồi tự chấm.</p>
      )}

      {t && (
        <Step order={0} id={`${kind}-${i}`}>
        <Card className="space-y-4 py-6 text-center">
          <div className="text-xs text-muted">
            {i + 1}/{targets.length}
          </div>
          <div className={`font-jp ${kind === 'word' ? 'text-5xl' : 'text-2xl'}`}>{t.text}</div>
          {kind === 'word' && t.reading && t.reading !== t.text && <div className="font-jp text-muted">{t.reading}</div>}
          <div className="text-sm text-muted">{t.meaning}</div>
          <SpeakButton text={kind === 'word' ? (t.reading ?? t.text) : t.text} className="mx-auto" />

          {mode === 'recognition' ? (
            <button onClick={() => void listen()} className={primaryBtn}>
              Nói
            </button>
          ) : (
            <div className="space-y-2">
              <button onClick={() => void toggleRecord()} className={`${primaryBtn} relative`}>
                {recording ? (
                  <span className="inline-flex items-center gap-3">
                    <span className="relative flex h-3 w-3">
                      <span className="ring-out absolute inset-0 rounded-full bg-on-accent" />
                      <span className="h-3 w-3 rounded-full bg-on-accent" />
                    </span>
                    Dừng ghi
                  </span>
                ) : (
                  'Ghi âm giọng mình'
                )}
              </button>
              {myAudio && (
                <>
                  <button onClick={() => void compare()} className="btn btn-plain">
                    Nghe mẫu rồi nghe mình
                  </button>
                  {passed === null && (
                    <div className="flex gap-2">
                      <button onClick={() => record(true)} className="tap flex-1 rounded-2xl bg-good-soft py-3 font-semibold text-good">
                        Giống
                      </button>
                      <button onClick={() => record(false)} className="tap flex-1 rounded-2xl bg-bad-soft py-3 font-semibold text-bad">
                        Chưa giống
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
          {status && <p className="text-sm text-muted">{status}</p>}
          {heard && (
            <div className="space-y-1">
              <p className="font-jp text-2xl tracking-wide">
                {charMarks(t.reading ?? t.text, heard).map((m, k) => (
                  <span key={k} className={m.ok ? 'text-good' : 'text-bad underline decoration-dotted'}>
                    {m.ch}
                  </span>
                ))}
              </p>
              <p className="text-xs text-muted">Xanh: máy nghe ra · Đỏ: chưa nghe ra</p>
              <p className="font-jp text-sm text-muted">Nghe được: {heard[0] ?? '(không có)'}</p>
            </div>
          )}
          {passed !== null && <p className={`bump font-semibold ${passed ? 'text-good' : 'text-bad'}`}>{passed ? 'Đạt!' : 'Chưa đạt, thử lại nhé.'}</p>}
          <button
            onClick={() => {
              setI((n) => (n + 1) % Math.max(1, targets.length));
              reset();
            }}
            className={secondaryBtn}
          >
            {kind === 'word' ? 'Từ tiếp theo' : 'Câu tiếp theo'}
          </button>
        </Card>
        </Step>
      )}
      <p className="text-xs text-muted">Không lưu file ghi âm. Kết quả luyện nói không ảnh hưởng lịch ôn tập.</p>
    </div>
  );
}
