import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { loadMnemonics, type Mnemonics } from '../data/content';
import { Editable, useEdits } from '../features/edits/edits';
import { Header, Segmented, SpeakButton, primaryBtn, secondaryBtn } from '../components/ui';
import { Fold, Folds } from '../components/Folds';
import { Sheet } from '../components/overlay';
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
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const script: Script = params.get('script') === 'katakana' ? 'katakana' : 'hiragana';
  const map = useMasteryMap();
  const [selected, setSelected] = useState<Kana | null>(null);

  const known = kanaOf(script).filter((k) => map?.get(kanaCardId(k.id))?.mastery === 'known').length;

  return (
    <div className="pb-28">
      <div className="px-5 pt-3 pb-3">
        <Header title="Bảng chữ cái" onBack={() => navigate(-1)} right={`${known}/${kanaOf(script).length}`} />
        <p className="mt-1 text-sm text-muted">Chạm vào chữ để nghe và xem mẹo nhớ.</p>
      </div>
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

        <div className="mt-4">
          <Folds key={script} id={`chart.${script}`} first="basic">
            {groupsOf(script).map((group) => {
              const rows = chartRows(script, group);
              const all = kanaOf(script).filter((k) => k.group === group);
              const cols = rows[0].cells.length === 3 ? 'grid-cols-3' : 'grid-cols-5';
              return (
                <Fold key={group} id={group} title={GROUP_LABEL[group]} sub={<span lang="ja" className="font-jp">{all.slice(0, 4).map((k) => k.char).join(' ')} …</span>} right={`${all.filter((k) => map?.get(kanaCardId(k.id))?.mastery === 'known').length}/${all.length}`}>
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
                            className={`flex aspect-square flex-col items-center justify-center rounded-xl border-[1.5px] tap ${TONE[m]}`}
                          >
                            <span className={`font-jp leading-none ${k.char.length > 1 ? 'text-xl' : 'text-2xl'}`}>{k.char}</span>
                            <span className="mt-1 text-[11px] text-muted">{k.romaji}</span>
                          </button>
                        );
                      }),
                    )}
                  </div>
                  {group === 'extended' && <p className="mt-2 text-xs text-muted">Âm dùng cho từ mượn, theo quy tắc 外来語の表記 (1991).</p>}
                </Fold>
              );
            })}
            <Rules />
          </Folds>
        </div>
      </div>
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
    <Sheet label={`Chi tiết chữ ${kana.char}`} onClose={onClose}>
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
          <div className="mt-3 rounded-xl bg-warn-soft px-4 py-3 text-sm">
            <span className="mr-1 text-lg">{tip.e}</span>
            <Editable editKey={`mn:${kana.char}`} text={tip.m} edits={edits} label="mẹo nhớ" />
          </div>
        )}
        <Link to={`/write/${encodeURIComponent(kana.char)}`} className={`${primaryBtn} mt-4`}>
          Luyện viết
        </Link>
        <button onClick={onClose} className={`${secondaryBtn} my-4`}>
          Đóng
        </button>
    </Sheet>
  );
}

function Rules() {
  const [mn, setMn] = useState<Mnemonics | null>(null);
  useEffect(() => {
    void loadMnemonics().then(setMn).catch(() => {});
  }, []);
  if (!mn) return null;
  return (
    <Fold id="rules" title="Quy tắc cần nhớ" sub="Âm ngắt, âm dài, trợ từ đọc khác" right={mn.rules.length} flush>
      {mn.rules.map((r) => (
        <div key={r.t} className="flex gap-3 px-4 py-3">
          <span className="font-jp text-2xl text-accent">{r.e}</span>
          <div>
            <div className="font-semibold">{r.t}</div>
            <div className="text-sm text-muted">{r.m}</div>
          </div>
        </div>
      ))}
    </Fold>
  );
}
