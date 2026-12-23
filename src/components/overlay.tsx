import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { create } from 'zustand';
import { useLeave } from '../lib/leave';
import { Icon, type IconName } from './Icon';
import { primaryBtn, secondaryBtn } from './ui';

/** Thanh hành động ghim đáy màn hình. Đặt ngoài trang để không bị lệch khi trang đang trượt. */
export function Dock({ children, className = '' }: { children: ReactNode; className?: string }) {
  return createPortal(
    <div className={`page-in pb-safe fixed inset-x-0 bottom-0 z-10 bg-linear-to-t from-paper from-60% to-transparent pt-8 ${className}`}>
      <div className="mx-auto max-w-md px-5 pb-4">{children}</div>
    </div>,
    document.body,
  );
}

/** Tấm trượt từ dưới lên. Chạm nền hoặc bấm Esc để đóng. */
export function Sheet({ label, onClose, scrim = true, children }: { label: string; onClose: () => void; scrim?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  useLeave(root, 'sheet', 40);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    window.addEventListener('keydown', h);
    const before = document.activeElement as HTMLElement | null;
    if (scrim) box.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener('keydown', h);
      if (scrim) before?.focus?.({ preventScroll: true });
    };
  }, [scrim]);
  const body = (
    <div
      ref={box}
      tabIndex={-1}
      role="dialog"
      aria-modal={scrim || undefined}
      aria-label={label}
      onClick={(e) => e.stopPropagation()}
      className="sheet-in pb-safe pointer-events-auto w-full max-w-md rounded-t-3xl border-t border-line bg-raised px-5 pt-3 shadow-[0_-8px_30px_rgb(0_0_0/0.14)] outline-none"
    >
      <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" aria-hidden />
      {children}
    </div>
  );
  return createPortal(
    scrim ? (
      <div ref={root} className="scrim-in fixed inset-0 z-40 flex items-end justify-center bg-(--scrim)" onClick={onClose}>
        {body}
      </div>
    ) : (
      <div ref={root} className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center">{body}</div>
    ),
    document.body,
  );
}

type Ask =
  | { kind: 'confirm'; title: string; text?: string; ok: string; danger?: boolean; done: (v: boolean) => void }
  | { kind: 'text'; title: string; text?: string; value: string; done: (v: string | null) => void };

const useOverlay = create<{ ask: Ask | null; toast: { id: number; text: string; icon: IconName } | null }>(() => ({ ask: null, toast: null }));

/** Hỏi xác nhận, thay cho hộp thoại mặc định của trình duyệt. */
export const askConfirm = (o: { title: string; text?: string; ok: string; danger?: boolean }) =>
  new Promise<boolean>((done) => useOverlay.setState({ ask: { kind: 'confirm', ...o, done } }));

/** Hỏi một đoạn chữ; null nếu bỏ qua. */
export const askText = (o: { title: string; text?: string; value: string }) => new Promise<string | null>((done) => useOverlay.setState({ ask: { kind: 'text', ...o, done } }));

let toastId = 0;
/** Báo ngắn ở đáy màn hình, tự ẩn. */
export function toast(text: string, icon: IconName = 'check') {
  const id = ++toastId;
  useOverlay.setState({ toast: { id, text, icon } });
  setTimeout(() => useOverlay.setState((s) => (s.toast?.id === id ? { toast: null } : s)), 2600);
}

export function OverlayHost() {
  const { ask, toast: t } = useOverlay();
  const { pathname } = useLocation();
  // Rời trang (kể cả bằng nút Back của máy) thì coi như bấm Huỷ.
  useEffect(() => () => closeAsk(false), [pathname]);
  return (
    <>
      {ask && <AskSheet ask={ask} />}
      {createPortal(
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.4rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-5" role="status">
          {t && <ToastBubble key={t.id} text={t.text} icon={t.icon} />}
        </div>,
        document.body,
      )}
    </>
  );
}

function ToastBubble({ text, icon }: { text: string; icon: IconName }) {
  const box = useRef<HTMLDivElement>(null);
  useLeave(box, 'fade', 50);
  return (
    <div ref={box} className="pop-in flex items-center gap-2 rounded-2xl bg-(--toast) px-4 py-3 text-sm font-medium text-(--toast-ink) shadow-lg">
      <Icon name={icon} className="h-4 w-4 shrink-0" width={2.6} />
      {text}
    </div>
  );
}

function closeAsk(ok: boolean, value = '') {
  const { ask } = useOverlay.getState();
  if (!ask) return;
  useOverlay.setState({ ask: null });
  if (ask.kind === 'confirm') ask.done(ok);
  else ask.done(ok ? value : null);
}

function AskSheet({ ask }: { ask: Ask }) {
  const [value, setValue] = useState(ask.kind === 'text' ? ask.value : '');
  const end = (ok: boolean) => closeAsk(ok, value);
  return (
    <Sheet label={ask.title} onClose={() => end(false)}>
      <form
        className="space-y-4 pb-5"
        onSubmit={(e) => {
          e.preventDefault();
          end(true);
        }}
      >
        <div>
          <h2 className="text-lg font-semibold">{ask.title}</h2>
          {ask.text && <p className="mt-1 text-sm text-muted">{ask.text}</p>}
        </div>
        {ask.kind === 'text' && <textarea value={value} onChange={(e) => setValue(e.target.value)} rows={3} autoFocus className="field" aria-label={ask.title} />}
        <div className="flex gap-3">
          <button type="button" className={secondaryBtn} onClick={() => end(false)}>
            Huỷ
          </button>
          <button type="submit" className={primaryBtn} style={ask.kind === 'confirm' && ask.danger ? { background: 'var(--bad)', color: 'var(--card)', boxShadow: 'none' } : undefined}>
            {ask.kind === 'confirm' ? ask.ok : 'Lưu'}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
