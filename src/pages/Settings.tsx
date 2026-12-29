import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BackButton, Card, Header, Segmented, secondaryBtn, smallBtn } from '../components/ui';
import { askConfirm } from '../components/overlay';
import { Fold, Folds } from '../components/Folds';
import { Icon } from '../components/Icon';
import { OfflineStatus } from '../components/Offline';
import { VoicePacks } from '../components/VoiceCard';
import { Kana } from '../components/Kana';
import { ThemePicker } from '../components/ThemePicker';
import { downloadBackup, resetAll, restoreFromFile } from '../features/backup/backup';
import { scheduleDailyReminder } from '../features/reminders/reminders';
import { formatDate } from '../lib/format';
import { isNative } from '../lib/platform';
import { hasJapaneseVoice, japaneseVoices, speak, speechSupported } from '../lib/speech';
import { useSettings, type QuizMode, type ReviewDirection, type Settings } from '../store/settings';

const VOICE_GUIDE =
  'iPhone: Cài đặt → Trợ năng → Nội dung được đọc → Giọng nói → thêm Tiếng Nhật. Android: Cài đặt → Ngôn ngữ → Chuyển văn bản thành giọng nói → cài dữ liệu giọng Nhật cho “Dịch vụ lời nói của Google”.';

export default function SettingsPage() {
  const s = useSettings();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [voiceOk, setVoiceOk] = useState<boolean | null>(null);
  const [reminderMsg, setReminderMsg] = useState<string | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    if (!speechSupported()) return setVoiceOk(false);
    // Danh sách giọng nạp không đồng bộ, đợi một chút rồi kiểm tra.
    const t = setTimeout(() => {
      void hasJapaneseVoice().then(setVoiceOk);
      setVoices(japaneseVoices());
    }, 700);
    return () => clearTimeout(t);
  }, []);

  const onImport = async (file: File | undefined) => {
    if (!file) return;
    if (!(await askConfirm({ title: 'Khôi phục từ file?', text: 'Toàn bộ tiến độ hiện tại sẽ bị ghi đè bằng dữ liệu trong file.', ok: 'Khôi phục', danger: true }))) return;
    try {
      const r = await restoreFromFile(file);
      setMessage({ ok: true, text: `Đã khôi phục ${r.cards} thẻ và ${r.reviews} lượt ôn.` });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'Không đọc được file.' });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const onReset = async () => {
    if (!(await askConfirm({ title: 'Xoá toàn bộ tiến độ?', text: 'Không thể hoàn tác nếu chưa có file sao lưu.', ok: 'Tiếp tục', danger: true }))) return;
    if (!(await askConfirm({ title: 'Chắc chắn xoá?', text: 'Mọi thẻ, lịch ôn và huy hiệu sẽ mất.', ok: 'Xoá hết', danger: true }))) return;
    await resetAll();
    setMessage({ ok: true, text: 'Đã xoá toàn bộ tiến độ.' });
  };

  const limit = (key: keyof Settings, label: string, max: number, step: number) => (
    <div className="flex items-center justify-between">
      <span>{label}</span>
      <Stepper value={s[key] as number} min={0} max={max} step={step} onChange={(v) => s.update({ [key]: v })} />
    </div>
  );

  return (
    <div className="space-y-4 px-5 pb-28">
      <div className="pt-3">
        <Header title="Cài đặt" onBack={() => navigate(-1)} />
      </div>

      <Folds id="settings" jump={params.get('mo')}>
        <Fold id="look" title="Giao diện" sub="Nền sáng, nền tối, màu, chuyển động">
          <div className="space-y-4">
          <ThemePicker />
          <div className="flex items-center justify-between gap-3">
            <div>
              <div>Giảm chuyển động</div>
              <div className="text-xs text-muted">Tắt hiệu ứng trượt, lật, nảy.</div>
            </div>
            <Toggle checked={s.reduceMotion} onChange={(v) => s.update({ reduceMotion: v })} label="Giảm chuyển động" />
          </div>
          </div>
        </Fold>
        <Fold id="lesson" title="Bài học" sub="Số mục mới mỗi ngày, kiểu câu hỏi, furigana">
          <div className="space-y-4">
          <p className="text-sm text-muted">Số mục mới mỗi ngày</p>
          {limit('newPerDay', 'Chữ kana', 50, 5)}
          {limit('newWords', 'Từ vựng', 50, 5)}
          {limit('newKanji', 'Kanji', 30, 1)}
          {limit('newGrammar', 'Ngữ pháp', 10, 1)}
          <Row label="Kiểu câu hỏi">
            <Segmented<QuizMode>
              label="Kiểu câu hỏi"
              value={s.quizMode}
              onChange={(v) => s.update({ quizMode: v })}
              options={[
                { value: 'mixed', label: 'Trộn' },
                { value: 'choice', label: 'Trắc nghiệm' },
                { value: 'typing', label: 'Gõ' },
              ]}
            />
          </Row>
          <div className="flex items-center justify-between">
            <span>Hiện furigana</span>
            <Toggle checked={s.furigana} onChange={(v) => s.update({ furigana: v })} label="Hiện furigana" />
          </div>
          </div>
        </Fold>
        <Fold id="review" title="Ôn tập" sub="Mức ghi nhớ, số thẻ, cách hỏi">
          <div className="space-y-4">
          <Row label={`Mức ghi nhớ mong muốn: ${Math.round(s.retention * 100)}%`}>
            <input type="range" min={0.8} max={0.97} step={0.01} value={s.retention} onChange={(e) => s.update({ retention: Number(e.target.value) })} className="w-full" aria-label="Mức ghi nhớ" />
            <p className="mt-1 text-xs text-muted">Cao hơn thì nhớ chắc hơn nhưng phải ôn nhiều lượt hơn. 90% là mức cân bằng.</p>
          </Row>
          <Row label="Số thẻ mỗi phiên">
            <Segmented<string>
              label="Số thẻ mỗi phiên"
              value={String(s.reviewBatch)}
              onChange={(v) => s.update({ reviewBatch: Number(v) })}
              options={['20', '30', '50', '100'].map((v) => ({ value: v, label: v }))}
            />
          </Row>
          <Row label="Thẻ hỏi bằng">
            <Segmented<ReviewDirection>
              label="Thẻ hỏi bằng"
              value={s.reviewDirection}
              onChange={(v) => s.update({ reviewDirection: v })}
              options={[
                { value: 'mixed', label: 'Trộn' },
                { value: 'jp', label: 'Chữ Nhật' },
                { value: 'vi', label: 'Nghĩa' },
                { value: 'listen', label: 'Nghe' },
              ]}
            />
          </Row>
          <div className="flex items-center justify-between">
            <div>
              <div>Gõ cách đọc trước khi lật thẻ</div>
              <div className="text-xs text-muted">Gõ romaji hoặc kana, máy chấm rồi mới lật.</div>
            </div>
            <Toggle checked={s.typeBeforeFlip} onChange={(v) => s.update({ typeBeforeFlip: v })} label="Gõ trước khi lật" />
          </div>
          </div>
        </Fold>
        <Fold id="sound" title="Âm thanh và trọng âm" sub="Giọng đọc, tốc độ, màu cao thấp">
          <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div>Tự phát âm</div>
              <div className="text-xs text-muted">Đọc khi giới thiệu và sau mỗi câu trả lời.</div>
            </div>
            <Toggle checked={s.autoSpeak} onChange={(v) => s.update({ autoSpeak: v })} label="Tự phát âm" />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <div>Giọng người thật cho từ vựng</div>
              <div className="text-xs text-muted">Có cho khoảng 2.900 từ. Từ khác và câu dùng giọng của máy.{isNative ? '' : ' Tải gói của cấp đang học để nghe khi mất mạng.'}</div>
            </div>
            <Toggle checked={s.humanVoice} onChange={(v) => s.update({ humanVoice: v })} label="Giọng người thật" />
          </div>
          {s.humanVoice && <VoicePacks />}
          <div className="flex items-center justify-between gap-3">
            <div>
              <div>
                Tô màu trọng âm <Kana r="たまご" p={[2]} className="ml-1 text-lg" />
              </div>
              <div className="text-xs text-muted">Hồng có gạch trên là đọc cao, xanh ngọc là đọc thấp.</div>
            </div>
            <Toggle checked={s.pitchColor} onChange={(v) => s.update({ pitchColor: v })} label="Tô màu trọng âm" />
          </div>
          <Row label={`Tốc độ đọc: ${s.speechRate.toFixed(1)}×`}>
            <div className="flex items-center gap-3">
              <input type="range" min={0.5} max={1.2} step={0.1} value={s.speechRate} onChange={(e) => s.update({ speechRate: Number(e.target.value) })} className="flex-1" aria-label="Tốc độ đọc" />
              <button onClick={() => void speak('あいうえお')} className={smallBtn}>
                Nghe thử
              </button>
            </div>
          </Row>
          {voices.length > 1 && (
            <Row label="Giọng đọc">
              <select value={s.voice} onChange={(e) => s.update({ voice: e.target.value })} className="w-full rounded-xl border border-line bg-card px-3 py-2" aria-label="Giọng đọc">
                <option value="">Tự chọn</option>
                {voices.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.name}
                    {v.localService ? '' : ' (cần mạng)'}
                  </option>
                ))}
              </select>
            </Row>
          )}
          {voiceOk && voices.length > 0 && !voices.some((v) => v.localService) && (
            <p className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn">Giọng tiếng Nhật hiện có cần mạng nên sẽ im lặng khi mất mạng. {VOICE_GUIDE}</p>
          )}
          {voiceOk === false && (
            <p className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn">
              Máy chưa có giọng đọc tiếng Nhật. {VOICE_GUIDE}
            </p>
          )}
          </div>
        </Fold>
        <Fold id="remind" title="Nhắc học hằng ngày" sub="Đặt giờ nhắc">
          <div className="space-y-3">
          {isNative ? (
            <>
              <div className="flex items-center gap-3">
                <input
                  type="time"
                  value={s.reminderTime ?? ''}
                  onChange={(e) => s.update({ reminderTime: e.target.value || null })}
                  className="rounded-xl border border-line bg-card px-3 py-2"
                  aria-label="Giờ nhắc"
                />
                <button onClick={() => void scheduleDailyReminder(s.reminderTime).then(setReminderMsg)} className="tap min-h-11 rounded-xl bg-accent px-4 font-semibold text-on-accent">
                  Lưu
                </button>
                {s.reminderTime && (
                  <button
                    onClick={() => {
                      s.update({ reminderTime: null });
                      void scheduleDailyReminder(null).then(setReminderMsg);
                    }}
                    className="text-sm text-muted underline"
                  >
                    Tắt
                  </button>
                )}
              </div>
              {reminderMsg && <p className="text-sm text-good">{reminderMsg}</p>}
            </>
          ) : (
            <Link to="/reminder" className="row-tap flex min-h-11 items-center gap-2 text-sm font-medium text-accent">
              <span className="flex-1">Trên iPhone: hướng dẫn tạo lời nhắc bằng ứng dụng Phím tắt</span>
              <Icon name="next" className="h-4 w-4" />
            </Link>
          )}
          </div>
        </Fold>
        {!isNative && (
          <Fold id="offline" title="Dùng khi không có mạng" sub="Tải app và từ điển về máy, cập nhật">
            <OfflineStatus />
          </Fold>
        )}
        <Fold id="backup" title="Sao lưu" sub="Xuất file, khôi phục, xoá tiến độ">
          <div className="space-y-3">
          <p className="text-sm text-muted">
            Tiến độ chỉ nằm trên máy này. Hãy xuất file định kỳ và cất vào iCloud Drive hoặc Google Drive. File dùng được cho cả iPhone và Android.
            {s.lastBackupAt ? ` Lần gần nhất: ${formatDate(s.lastBackupAt)}.` : ' Chưa sao lưu lần nào.'}
          </p>
          <button
            onClick={() =>
              void downloadBackup()
                .then(() => setMessage({ ok: true, text: 'Đã xuất file sao lưu.' }))
                .catch((e) => setMessage({ ok: false, text: `Không xuất được: ${e instanceof Error ? e.message : e}` }))
            }
            className={secondaryBtn}
          >
            Xuất file sao lưu
          </button>
          <button onClick={() => fileRef.current?.click()} className={secondaryBtn}>
            Khôi phục từ file
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onImport(e.target.files?.[0])} />
          {message && <p role="status" className={`rounded-xl px-3 py-2 text-sm ${message.ok ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'}`}>{message.text}</p>}
          <button onClick={() => void onReset()} className="min-h-11 w-full text-sm font-medium text-bad">
            Xoá toàn bộ tiến độ
          </button>
          </div>
        </Fold>
        <Fold id="source" title="Nguồn dữ liệu" sub="Từ điển, câu, giọng đọc lấy từ đâu">
          <div className="space-y-2 text-sm text-muted">
          <ul className="list-disc space-y-1 pl-5">
            <li>Từ vựng, kanji, ngữ pháp JLPT: OpenJLPT 0.3.0 (CC BY-SA 4.0), dựa trên danh sách của Jonathan Waller / tanos.co.uk (CC BY), JMdict và KANJIDIC2 của EDRDG.</li>
            <li>Câu ví dụ: Tatoeba (CC BY 2.0 FR).</li>
            <li>Nét chữ và cấu tạo kanji: KanjiVG © Ulrich Apel (CC BY-SA 3.0).</li>
            <li>Âm Hán Việt, bộ thủ: Unicode Unihan, bổ sung tay.</li>
            <li>Từ điển: JMdict qua jmdict-simplified (CC BY-SA 4.0).</li>
            <li>Giọng người đọc từ vựng: Kanji alive, Harumi Hibino Lory và Arno Bosse (CC BY 4.0), nén lại từ bản gốc.</li>
            <li>Trọng âm: Kanjium (CC BY-SA 4.0).</li>
            <li>Truyện đọc theo cấp: Tadoku (chỉ đặt link, CC BY-NC-ND 4.0).</li>
            <li>Nghĩa tiếng Việt, mẹo nhớ, bài đọc: do AI soạn, sửa được bằng nút "Sửa".</li>
            <li>Phông chữ: Klee One (Fontworks), Be Vietnam Pro (OFL).</li>
            <li>Thư viện: ts-fsrs, WanaKana, Dexie, React, Capacitor (MIT/Apache).</li>
          </ul>
          </div>
        </Fold>
      </Folds>
      <p className="text-center text-sm text-muted">Nihongo v{__APP_VERSION__} · app cá nhân, phi thương mại</p>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2">{label}</div>
      {children}
    </div>
  );
}

function Stepper({ value, min, max, step, onChange }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const btn = 'tap h-11 w-11 rounded-xl border-[1.5px] border-line text-lg disabled:opacity-30';
  return (
    <div className="flex items-center gap-2">
      <button className={btn} onClick={() => onChange(Math.max(min, value - step))} disabled={value <= min} aria-label="Giảm">
        −
      </button>
      <span key={value} className="bump w-8 text-center font-semibold tabular-nums">
        {value}
      </span>
      <button className={btn} onClick={() => onChange(Math.min(max, value + step))} disabled={value >= max} aria-label="Tăng">
        +
      </button>
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={`relative h-8 w-14 shrink-0 rounded-full transition-colors duration-200 ${checked ? 'bg-accent' : 'bg-muted/45'}`}>
      <span className={`absolute top-1 left-1 h-6 w-6 rounded-full bg-white shadow transition-transform duration-[220ms] ease-(--ease-spring) ${checked ? 'translate-x-6' : ''}`} />
    </button>
  );
}

export function ReminderGuide() {
  const navigate = useNavigate();
  const url = typeof location !== 'undefined' ? location.href.split('#')[0] : '';
  return (
    <div className="space-y-4 px-5 pt-4 pb-28">
      <BackButton onClick={() => navigate(-1)} />
      <h1 className="text-2xl font-bold">Nhắc học trên iPhone</h1>
      <p className="text-sm text-muted">Web app trên iPhone không tự gửi thông báo được ổn định, nên dùng ứng dụng Phím tắt (có sẵn) để nhắc mỗi ngày. Làm một lần:</p>
      <Card>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          <li>Mở ứng dụng <b>Phím tắt</b> → tab <b>Tự động hoá</b> → <b>+</b> (Tạo tự động hoá mới).</li>
          <li>Chọn <b>Thời gian trong ngày</b>, đặt giờ muốn học, chọn <b>Hằng ngày</b>, chọn <b>Chạy ngay</b> → <b>Tiếp</b>.</li>
          <li>Chọn <b>Tự động hoá trống mới</b> → <b>Thêm tác vụ</b> → tìm và chọn <b>Hiển thị thông báo</b>.</li>
          <li>Gõ nội dung, ví dụ: “Đến giờ học tiếng Nhật” → <b>Xong</b>.</li>
          <li>(Tuỳ chọn) Thêm tác vụ <b>Mở URL</b> với địa chỉ app bên dưới để chạm vào là mở luôn.</li>
        </ol>
      </Card>
      <Card className="text-sm">
        <div className="text-muted">Địa chỉ app:</div>
        <div className="mt-1 break-all font-mono text-xs">{url}</div>
        <button onClick={() => void navigator.clipboard?.writeText(url)} className={`${smallBtn} mt-2`}>
          Chép địa chỉ
        </button>
      </Card>
    </div>
  );
}
