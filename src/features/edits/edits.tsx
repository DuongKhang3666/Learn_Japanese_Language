import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db';
import type { Edits } from '../quiz/questions';

/** Toàn bộ bản sửa (ít, nạp một lần cho phiên học). */
export async function loadEdits(): Promise<Edits> {
  return new Map((await db.edits.toArray()).map((e) => [e.id, e.value]));
}

export function useEdits(): Edits | undefined {
  return useLiveQuery(loadEdits, []);
}

export async function saveEdit(id: string, value: string | null): Promise<void> {
  if (value === null) return;
  const v = value.trim();
  if (v) await db.edits.put({ id, value: v, at: Date.now() });
  else await db.edits.delete(id);
}

/** Văn bản có nút "Sửa": bản sửa lưu trong bảng edits và nằm trong file sao lưu. Để trống để quay về bản gốc. */
export function Editable({ editKey, text, edits, className = '', label = 'nội dung' }: { editKey: string; text: string; edits?: Edits; className?: string; label?: string }) {
  const value = edits?.get(editKey) ?? text;
  const edited = edits?.has(editKey);
  return (
    <span className={className}>
      {value}
      <button
        onClick={() => void saveEdit(editKey, window.prompt(`Sửa ${label} (để trống để dùng lại bản gốc):`, value))}
        className="ml-1.5 inline-flex translate-y-[-1px] items-center rounded-md px-1 text-xs text-muted underline decoration-dotted"
        aria-label={`Sửa ${label}`}
      >
        {edited ? 'đã sửa' : 'Sửa'}
      </button>
    </span>
  );
}
