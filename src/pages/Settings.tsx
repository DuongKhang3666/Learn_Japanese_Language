import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Card, PageTitle, Segmented, secondaryBtn } from '../components/ui';
import { downloadBackup, resetAll, restoreFromFile } from '../features/backup/backup';
import { scheduleDailyReminder } from '../features/reminders/reminders';
import { formatDate } from '../lib/format';
import { isNative } from '../lib/platform';
import { hasJapaneseVoice, japaneseVoices, speak, speechSupported } from '../lib/speech';
import { useSettings, type QuizMode, type ReviewDirection, type Settings, type Theme } from '../store/settings';

export default function SettingsPage() {
  const s = useSettings();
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
    if (!confirm('Khôi phục sẽ ghi đè toàn bộ tiến độ hiện tại bằng dữ liệu trong file. Tiếp tục?')) return;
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
    if (!confirm('Xoá toàn bộ tiến độ học? Không thể hoàn tác nếu chưa có file sao lưu.')) return;
    if (!confirm('Chắc chắn xoá?')) return;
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
      <div className="flex items-center gap-1 pt-4">
        <button onClick={() => navigate(-1)} className="flex h-10 w-10 items-center justify-center rounded-full text-2xl text-muted" aria-label="Quay lại">
          ‹
        </button>
      </div>
      <PageTitle>Cài đặt</PageTitle>

      <Card className="space-y-3">
        <h2 className="font-semibold">Mục mới mỗi ngày</h2>
        {limit('newPerDay', 'Chữ kana', 50, 5)}
        {limit('newWords', 'Từ vựng', 50, 5)}
        {limit('newKanji', 'Kanji', 30, 1)}
        {limit('newGrammar', 'Ngữ pháp', 10, 1)}
      </Card>

      <Card className="space-y-4">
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
        <Row label="Giao diện">
          <Segmented<Theme>
            label="Giao diện"
            value={s.theme}
            onChange={(v) => s.update({ theme: v })}
            options={[
              { value: 'system', label: 'Theo máy' },
              { value: 'light', label: 'Sáng' },
              { value: 'dark', label: 'Tối' },
            ]}
          />
        </Row>
      </Card>

      <Card className="space-y-4">
        <h2 className="font-semibold">Ôn tập</h2>
        <Row label={`Mức ghi nhớ mong muốn: ${Math.round(s.retention * 100)}%`}>
          <input type="range" min={0.8} max={0.97} step={0.01} value={s.retention} onChange={(e) => s.update({ retention: Number(e.target.value) })} className="w-full accent-[var(--accent)]" aria-label="Mức ghi nhớ" />
          <p className="mt-1 text-xs text-muted">Cao hơn thì nhớ chắc hơn nhưng phải ôn nhiều lượt hơn. 90% là mức cân bằng.</p>
        </Row>
        <Row label="Chiều hỏi">
          <Segmented<ReviewDirection>
            label="Chiều hỏi"
            value={s.reviewDirection}
            onChange={(v) => s.update({ reviewDirection: v })}
            options={[
              { value: 'mixed', label: 'Trộn' },
              { value: 'jp', label: 'Chữ→Nghĩa' },
              { value: 'vi', label: 'Nghĩa→Chữ' },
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
      </Card>

      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div>Tự phát âm</div>
            <div className="text-xs text-muted">Đọc khi giới thiệu và sau mỗi câu trả lời.</div>
          </div>
          <Toggle checked={s.autoSpeak} onChange={(v) => s.update({ autoSpeak: v })} label="Tự phát âm" />
        </div>
        <Row label={`Tốc độ đọc: ${s.speechRate.toFixed(1)}×`}>
          <div className="flex items-center gap-3">
            <input type="range" min={0.5} max={1.2} step={0.1} value={s.speechRate} onChange={(e) => s.update({ speechRate: Number(e.target.value) })} className="flex-1 accent-[var(--accent)]" aria-label="Tốc độ đọc" />
            <button onClick={() => void speak('あいうえお')} className="rounded-xl border border-line px-3 py-1.5 text-sm">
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
                </option>
              ))}
            </select>
          </Row>
        )}
        {voiceOk === false && (
          <p className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn">
            Máy chưa có giọng đọc tiếng Nhật. iPhone: Cài đặt → Trợ năng → Nội dung được đọc → Giọng nói → thêm Tiếng Nhật. Android: Cài đặt → Ngôn ngữ → Chuyển văn bản thành giọng nói → cài dữ liệu giọng Nhật cho “Dịch vụ lời nói của Google”.
          </p>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">Nhắc học hằng ngày</h2>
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
              <button onClick={() => void scheduleDailyReminder(s.reminderTime).then(setReminderMsg)} className="rounded-xl bg-accent px-4 py-2 font-semibold text-white">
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
          <Link to="/reminder" className="block text-sm text-accent underline">
            Trên iPhone: hướng dẫn tạo lời nhắc bằng ứng dụng Phím tắt →
          </Link>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">Sao lưu</h2>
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
        {message && <p role="status" className={`rounded-xl px-3 py-2 text-sm ${message.ok ? 'bg-good-soft text-good' : 'bg-accent-soft text-accent'}`}>{message.text}</p>}
        <button onClick={() => void onReset()} className="w-full py-2 text-sm text-accent">
          Xoá toàn bộ tiến độ
        </button>
      </Card>

      <Card className="space-y-2 text-sm text-muted">
        <h2 className="font-semibold text-ink">Nguồn dữ liệu</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Từ vựng, kanji, ngữ pháp JLPT: OpenJLPT 0.3.0 (CC BY-SA 4.0), dựa trên danh sách của Jonathan Waller / tanos.co.uk (CC BY), JMdict và KANJIDIC2 của EDRDG.</li>
          <li>Câu ví dụ: Tatoeba (CC BY 2.0 FR).</li>
          <li>Nét chữ: KanjiVG © Ulrich Apel (CC BY-SA 3.0).</li>
          <li>Âm Hán Việt: Unicode Unihan (kVietnamese), bổ sung tay.</li>
          <li>Từ điển: JMdict qua jmdict-simplified (CC BY-SA 4.0).</li>
          <li>Trọng âm: Kanjium (CC BY-SA 4.0).</li>
          <li>Truyện đọc theo cấp: Tadoku (chỉ đặt link, CC BY-NC-ND 4.0).</li>
          <li>Nghĩa tiếng Việt, mẹo nhớ, bài đọc: do AI soạn, sửa được bằng nút "Sửa".</li>
          <li>Thư viện: ts-fsrs, WanaKana, Dexie, React, Capacitor (MIT/Apache).</li>
        </ul>
        <p className="pt-2">Nihongo v{__APP_VERSION__} · app cá nhân, phi thương mại</p>
      </Card>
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
  const btn = 'h-9 w-9 rounded-xl border border-line text-lg disabled:opacity-30';
  return (
    <div className="flex items-center gap-2">
      <button className={btn} onClick={() => onChange(Math.max(min, value - step))} disabled={value <= min} aria-label="Giảm">
        −
      </button>
      <span className="w-8 text-center font-semibold tabular-nums">{value}</span>
      <button className={btn} onClick={() => onChange(Math.min(max, value + step))} disabled={value >= max} aria-label="Tăng">
        +
      </button>
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={`relative h-8 w-14 shrink-0 rounded-full transition ${checked ? 'bg-accent' : 'bg-line'}`}>
      <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${checked ? 'left-7' : 'left-1'}`} />
    </button>
  );
}

export function ReminderGuide() {
  const navigate = useNavigate();
  const url = typeof location !== 'undefined' ? location.href.split('#')[0] : '';
  return (
    <div className="space-y-4 px-5 pt-4 pb-28">
      <button onClick={() => navigate(-1)} className="flex h-10 w-10 items-center justify-center rounded-full text-2xl text-muted" aria-label="Quay lại">
        ‹
      </button>
      <h1 className="text-2xl font-bold">Nhắc học trên iPhone</h1>
      <p className="text-sm text-muted">Web app trên iPhone không tự gửi thông báo được ổn định, nên dùng ứng dụng Phím tắt (có sẵn) để nhắc mỗi ngày. Làm một lần:</p>
      <Card>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          <li>Mở ứng dụng <b>Phím tắt</b> → tab <b>Tự động hoá</b> → <b>+</b> (Tạo tự động hoá mới).</li>
          <li>Chọn <b>Thời gian trong ngày</b>, đặt giờ muốn học, chọn <b>Hằng ngày</b>, chọn <b>Chạy ngay</b> → <b>Tiếp</b>.</li>
          <li>Chọn <b>Tự động hoá trống mới</b> → <b>Thêm tác vụ</b> → tìm và chọn <b>Hiển thị thông báo</b>.</li>
          <li>Gõ nội dung, ví dụ: “Đến giờ học tiếng Nhật 🍵” → <b>Xong</b>.</li>
          <li>(Tuỳ chọn) Thêm tác vụ <b>Mở URL</b> với địa chỉ app bên dưới để chạm vào là mở luôn.</li>
        </ol>
      </Card>
      <Card className="text-sm">
        <div className="text-muted">Địa chỉ app:</div>
        <div className="mt-1 break-all font-mono text-xs">{url}</div>
        <button onClick={() => void navigator.clipboard?.writeText(url)} className="mt-2 rounded-xl border border-line px-3 py-1.5">
          Chép địa chỉ
        </button>
      </Card>
    </div>
  );
}
