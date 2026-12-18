import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { loadMnemonics, type Mnemonics } from '../data/content';
import { Editable, useEdits } from '../features/edits/edits';
import { PageTitle, Segmented, SpeakButton } from '../components/ui';
import { GROUP_LABEL, chartRows, groupsOf, kanaOf, type Kana, type Script } from '../data/kana';
import { kanaCardId } from '../db';
import type { Mastery } from '../features/review/srs';
import { useMasteryMap } from '../features/review/useProgress';
import { relativeTime } from '../lib/format';
import { speak } from '../lib/speech';

const TONE: Record<Mastery, string> = {
  new: 'border-line bg-card',
  learning: 'border-warn/40 bg-warn-soft',
  known: 'border-good/40 bg-good-soft',
};

const MASTERY_LABEL: Record<Mastery, string> = { new: 'Chưa học', learning: 'Đang học', known: 'Đã thuộc' };

export default function Chart() {
  const [params, setParams] = useSearchParams();
  const script: Script = params.get('script') === 'katakana' ? 'katakana' : 'hiragana';
  const map = useMasteryMap();
  const [selected, setSelected] = useState<Kana | null>(null);

  const known = kanaOf(script).filter((k) => map?.get(kanaCardId(k.id))?.mastery === 'known').length;

  return (
    <div className="pb-28">
      <PageTitle sub={`${known}/${kanaOf(script).length} chữ đã thuộc · chạm vào chữ để nghe`}>Bảng chữ</PageTitle>
      <div className="px-5">
        <Segmented
          label="Chọn bảng chữ"
          value={script}
          options={[
            { value: 'hiragana', label: 'Hiragana' },
            { value: 'katakana', label: 'Katakana' },
          ]}
          onChange={(v) => setParams({ script: v }, { replace: true })}
        />
        <div className="mt-3 flex gap-3 text-xs text-muted">
          {(['new', 'learning', 'known'] as Mastery[]).map((m) => (
            <span key={m} className="flex items-center gap-1">
              <span className={`inline-block h-3 w-3 rounded border ${TONE[m]}`} /> {MASTERY_LABEL[m]}
            </span>
          ))}
        </div>

        {groupsOf(script).map((group) => {
          const rows = chartRows(script, group);
          const cols = rows[0].cells.length === 3 ? 'grid-cols-3' : 'grid-cols-5';
          return (
            <section key={group} className="mt-6">
              <h2 className="mb-2 text-sm font-semibold tracking-wide text-muted uppercase">{GROUP_LABEL[group]}</h2>
              <div className={`grid ${cols} gap-1.5`}>
                {rows.flatMap(({ row, cells }) =>
                  cells.map((k, col) => {
                    if (!k) return <div key={`${row}-${col}`} aria-hidden />;
                    const m = map?.get(kanaCardId(k.id))?.mastery ?? 'new';
                    return (
                      <button
                        key={k.id}
                        onClick={() => {
                          setSelected(k);
                          speak(k.char);
                        }}
                        aria-label={`${k.char}, ${k.romaji}, ${MASTERY_LABEL[m]}`}
                        className={`flex aspect-square flex-col items-center justify-center rounded-xl border active:scale-95 ${TONE[m]}`}
                      >
                        <span className={`font-jp leading-none ${k.char.length > 1 ? 'text-xl' : 'text-2xl'}`}>{k.char}</span>
                        <span className="mt-1 text-[11px] text-muted">{k.romaji}</span>
                      </button>
                    );
                  }),
                )}
              </div>
              {group === 'extended' && <p className="mt-2 text-xs text-muted">Âm dùng cho từ mượn, theo quy tắc 外来語の表記 (1991).</p>}
            </section>
          );
        })}
      </div>

      <Rules />
      {selected && <KanaSheet kana={selected} info={map?.get(kanaCardId(selected.id))} onClose={() => setSelected(null)} />}
    </div>
  );
}

function KanaSheet({
  kana,
  info,
  onClose,
}: {
  kana: Kana;
  info: { mastery: Mastery; row: { due: number } } | undefined;
  onClose: () => void;
}) {
  const mastery = info?.mastery ?? 'new';
  const [mn, setMn] = useState<Mnemonics | null>(null);
  const edits = useEdits();
  useEffect(() => {
    void loadMnemonics().then(setMn).catch(() => {});
  }, []);
  const tip = mn?.kana[kana.char];
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/40" onClick={onClose} role="dialog" aria-modal aria-label={`Chi tiết chữ ${kana.char}`}>
      <div className="pop-in pb-safe w-full max-w-md rounded-t-3xl bg-card px-6 pt-3" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-line" />
        <div className="flex items-center gap-5">
          <div className="font-jp text-8xl leading-none">{kana.char}</div>
          <div className="flex-1">
            <div className="text-3xl font-semibold">{kana.romaji}</div>
            {kana.alt.length > 0 && <div className="text-sm text-muted">cũng gõ: {kana.alt.join(', ')}</div>}
            <div className="mt-1 text-sm text-muted">
              {kana.script === 'hiragana' ? 'Hiragana' : 'Katakana'} · {GROUP_LABEL[kana.group]}
            </div>
          </div>
          <SpeakButton text={kana.char} />
        </div>
        <div className={`mt-5 rounded-xl border px-4 py-3 text-sm ${TONE[mastery]}`}>
          <b>{MASTERY_LABEL[mastery]}</b>
          {info && <span className="text-muted"> · ôn lại {relativeTime(info.row.due)}</span>}
        </div>
        {tip && (
          <div className="mt-3 rounded-xl bg-accent-soft/60 px-4 py-3 text-sm">
            <span className="mr-1 text-lg">{tip.e}</span>
            <Editable editKey={`mn:${kana.char}`} text={tip.m} edits={edits} label="mẹo nhớ" />
          </div>
        )}
        <Link to={`/write/${encodeURIComponent(kana.char)}`} className="mt-3 block rounded-2xl bg-accent py-3 text-center font-semibold text-white">
          ✍️ Luyện viết
        </Link>
        <button onClick={onClose} className="my-3 w-full rounded-2xl border border-line py-3 font-medium">
          Đóng
        </button>
      </div>
    </div>
  );
}

function Rules() {
  const [mn, setMn] = useState<Mnemonics | null>(null);
  useEffect(() => {
    void loadMnemonics().then(setMn).catch(() => {});
  }, []);
  if (!mn) return null;
  return (
    <section className="mt-8 space-y-2 px-5">
      <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">Quy tắc cần nhớ</h2>
      {mn.rules.map((r) => (
        <div key={r.t} className="flex gap-3 rounded-2xl border border-line bg-card px-4 py-3">
          <span className="font-jp text-2xl text-accent">{r.e}</span>
          <div>
            <div className="font-semibold">{r.t}</div>
            <div className="text-sm text-muted">{r.m}</div>
          </div>
        </div>
      ))}
    </section>
  );
}
