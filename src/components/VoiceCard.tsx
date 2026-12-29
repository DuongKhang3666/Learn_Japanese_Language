import { useEffect, useState } from 'react';
import { LEVELS, type Level } from '../data/content';
import { audioIndex, checkPacks, removePack, savePack, useAudio } from '../lib/audio';
import { isNative } from '../lib/platform';
import { toast } from './overlay';

/** Các gói giọng người thật: mỗi cấp một gói, tải về để nghe khi không có mạng. */
export function VoicePacks() {
  const packs = useAudio((s) => s.packs);
  const [info, setInfo] = useState<Partial<Record<Level, { mb: string; words: number }>> | null>(null);
  useEffect(() => {
    void checkPacks();
    void audioIndex().then((i) => i && setInfo(Object.fromEntries(LEVELS.map((lv) => [lv, { mb: (i[lv].size / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 }), words: Object.keys(i[lv].words).length }]))));
  }, []);
  if (isNative || !info) return null;
  return (
    <div className="divide-y divide-line">
      {LEVELS.map((lv) => (
        <div key={lv} className="flex min-h-12 items-center gap-3 py-1 text-sm">
          <b className="w-8">{lv.toUpperCase()}</b>
          <span className="flex-1 text-muted tabular-nums">
            {info[lv]!.words} từ, {info[lv]!.mb} MB
          </span>
          {packs[lv] === 'saved' ? (
            <button onClick={() => void removePack(lv)} className="tap min-h-11 px-2 font-medium text-muted" aria-label={`Xoá gói giọng ${lv.toUpperCase()}`}>
              Đã tải, xoá
            </button>
          ) : (
            <button
              disabled={packs[lv] === 'loading'}
              onClick={() => void savePack(lv).then((ok) => !ok && toast('Chưa tải được, hãy thử lại khi có mạng', 'close'))}
              className="tap min-h-11 px-2 font-semibold text-accent"
              aria-label={`Tải gói giọng ${lv.toUpperCase()}`}
            >
              {packs[lv] === 'loading' ? 'Đang tải…' : 'Tải về'}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
