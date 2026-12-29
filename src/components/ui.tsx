import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { speak } from '../lib/speech';
import { plainSay } from '../lib/voice';
import { TOPIC_CHAR, TOPIC_HUE } from '../data/topics';
import { useCountUp } from '../lib/motion';
import { Icon, type IconName } from './Icon';

export function PageTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <header className="px-5 pt-6 pb-4">
      <h1 className="text-[1.65rem] leading-tight font-bold tracking-tight">{children}</h1>
      {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
    </header>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-[20px] border border-line bg-card p-4 ${className}`}>{children}</section>;
}

/** Nhóm kỹ năng, quyết định màu ô biểu tượng và chấm trên lộ trình. */
export type Skill = 'word' | 'grammar' | 'text' | 'plain';
export const SKILL_CLS: Record<Skill, string> = {
  word: 'bg-accent-soft text-accent',
  grammar: 'bg-warn-soft text-warn',
  text: 'bg-plum-soft text-plum',
  plain: 'bg-line/60 text-ink',
};

/** Ô biểu tượng của một công cụ. */
export function SkillIcon({ icon, skill, className = 'h-11 w-11 rounded-[14px]' }: { icon: IconName; skill: Skill; className?: string }) {
  return (
    <span className={`flex shrink-0 items-center justify-center ${SKILL_CLS[skill]} ${className}`}>
      <Icon name={icon} className="h-[22px] w-[22px]" />
    </span>
  );
}

/** Ô chữ đại diện của một chủ đề từ vựng, tô màu riêng của chủ đề đó. */
export function TopicMark({ topic, char, className = 'h-11 w-11 rounded-[14px] text-2xl' }: { topic: string; char?: string; className?: string }) {
  return (
    <span lang="ja" aria-hidden data-hue={TOPIC_HUE[topic] ?? 'olive'} className={`flex shrink-0 items-center justify-center bg-tint-soft font-jp text-tint ${className}`}>
      {char ?? TOPIC_CHAR[topic]}
    </span>
  );
}

/** Chữ Nhật đặt trong ô tập viết. Từ quá dài thì viết thường cho dễ đọc. */
export function Cells({ text, max = 88, room = 78 }: { text: string; max?: number; /** Phần bề ngang (px) đã dùng cho lề và nút bên cạnh. */ room?: number }) {
  const chars = [...text];
  if (chars.length > 7)
    return (
      <span lang="ja" className="font-jp text-4xl leading-tight">
        {text}
      </span>
    );
  return (
    <span lang="ja" role="img" aria-label={text} className="cells font-jp" style={{ '--cell': `min(${max}px, calc((min(100vw, 28rem) - ${room}px) / ${chars.length}))` } as CSSProperties}>
      {chars.map((c, i) => (
        <span key={i} className="cell" aria-hidden>
          {c}
        </span>
      ))}
    </span>
  );
}

/** Vòng tiến độ, chạy đầy dần khi hiện ra. */
export function Ring({ value, size = 84, width = 8, label, children }: { value: number; size?: number; width?: number; label: string; children: ReactNode }) {
  const k = Math.min(1, Math.max(0, value || 0));
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setShown(k), 60);
    return () => clearTimeout(t);
  }, [k]);
  const circle = { cx: size / 2, cy: size / 2, r: (size - width) / 2 };
  return (
    <span className="relative block shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90" fill="none" strokeWidth={width}>
        <circle {...circle} stroke="var(--line)" />
        <circle
          {...circle}
          stroke={k >= 1 ? 'var(--good)' : 'var(--accent)'}
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray="100 100"
          strokeDashoffset={100 - shown * 100}
          opacity={k ? 1 : 0}
          style={{ transition: 'stroke-dashoffset 500ms var(--ease-out)' }}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">{children}</span>
    </span>
  );
}

/** Chọn một trong vài mục; nền chọn trượt theo. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  const at = options.findIndex((o) => o.value === value);
  return (
    <div role="radiogroup" aria-label={label} className="relative flex rounded-[14px] bg-line/60 p-1">
      {at >= 0 && (
        <span
          aria-hidden
          className="absolute inset-y-1 left-1 rounded-[11px] bg-raised shadow-sm transition-transform duration-[240ms] ease-(--ease-out)"
          style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${at * 100}%)` }}
        />
      )}
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`relative z-1 min-h-10 min-w-0 flex-1 basis-0 rounded-[11px] px-1 text-sm transition-colors duration-200 ${value === o.value ? 'font-semibold text-accent' : 'font-medium text-muted'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Nút nghe: có sóng lan ra trong lúc máy đang đọc. */
export function SpeakButton({ text, className = '', big = false, play }: { text: string; className?: string; big?: boolean; play?: () => Promise<unknown> }) {
  const [on, setOn] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        setOn(true);
        const stop = setTimeout(() => alive.current && setOn(false), 20_000);
        void (play ?? (() => speak(text)))().finally(() => {
          clearTimeout(stop);
          if (alive.current) setOn(false);
        });
      }}
      aria-label={big ? 'Nghe lại' : `Nghe ${plainSay(text)}`}
      className={`tap relative inline-flex shrink-0 items-center justify-center rounded-full ${big ? 'h-28 w-28 bg-accent-soft' : 'h-11 w-11 bg-accent-soft'} text-accent ${className}`}
    >
      {on && <span aria-hidden className="ring-out absolute inset-0 rounded-full bg-accent-soft" />}
      <Icon name="sound" className={`relative ${big ? 'h-12 w-12' : 'h-5 w-5'}`} />
    </button>
  );
}

export const primaryBtn = 'btn btn-primary';
export const secondaryBtn = 'btn btn-plain';
/** Nút nhỏ trong thẻ, danh sách. */
export const smallBtn = 'tap inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl border border-line bg-card px-3.5 text-sm font-medium';

/** Nút quay lại dùng chung ở đầu trang. */
export function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="tap -ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted active:bg-line" aria-label="Quay lại">
      <Icon name="back" className="h-6 w-6" />
    </button>
  );
}

/** Thanh tiêu đề của trang con. */
export function Header({ title, onBack, right }: { title: string; onBack: () => void; right?: string }) {
  return (
    <div className="flex items-center gap-2">
      <BackButton onClick={onBack} />
      <h1 className="min-w-0 flex-1 truncate text-xl font-bold">{title}</h1>
      {right && <span className="text-sm text-muted tabular-nums">{right}</span>}
    </div>
  );
}

/** Nút thoát bài đang làm. */
export function CloseButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} className="tap -ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted active:bg-line" aria-label={label}>
      <Icon name="close" className="h-6 w-6" />
    </button>
  );
}

/** Thanh tiến độ: chạy đầy dần khi giá trị đổi. */
export function Progress({ value, label, tone = 'accent', className = 'h-2.5' }: { value: number; label?: string; tone?: 'accent' | 'good' | 'gold'; className?: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, value || 0)) * 1000) / 10;
  const bar = { accent: 'bg-accent', good: 'bg-good', gold: 'bg-chalk' }[tone];
  return (
    <div className={`w-full overflow-hidden rounded-full bg-line ${className}`} role="progressbar" aria-label={label ?? 'Tiến độ'} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`grow-x h-full rounded-full transition-[width] duration-300 ease-(--ease-out) ${bar}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Dấu đã xong / chưa xong. */
export function CheckDot({ done, className = '' }: { done: boolean; className?: string }) {
  return (
    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors ${done ? 'bump bg-good text-card' : 'border-2 border-line'} ${className}`} aria-label={done ? 'Đã xong' : 'Chưa xong'} role="img">
      {done && <DrawnIcon kind="check" className="h-3.5 w-3.5" width={3.2} />}
    </span>
  );
}

/** Dấu đúng / sai được vẽ ra bằng một nét. */
export function DrawnIcon({ kind, className = 'h-5 w-5', width = 2.6 }: { kind: 'check' | 'cross'; className?: string; width?: number }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {kind === 'check' ? <path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} className="draw" /> : <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />}
    </svg>
  );
}

/** Mở/đóng êm theo chiều cao nội dung. Chỉ dựng nội dung khi đã mở lần đầu. */
export function Collapse({ open, children }: { open: boolean; children: ReactNode }) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(open);
  useEffect(() => {
    if (!open) return setShown(false);
    setMounted(true);
    const t = setTimeout(() => setShown(true), 16);
    return () => clearTimeout(t);
  }, [open]);
  return (
    <div className="collapse-box" data-open={shown} inert={!open}>
      <div>{mounted && children}</div>
    </div>
  );
}

/** Khung chờ, giữ chỗ cho danh sách đang nạp. */
export function Loading({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3" role="status" aria-label="Đang tải">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl border border-line bg-card p-4">
          <div className="skeleton h-10 w-10 !rounded-full" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-4" style={{ width: `${70 - (i % 3) * 14}%` }} />
            <div className="skeleton h-3" style={{ width: `${46 - (i % 2) * 12}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export const CountUp = ({ value, ms }: { value: number; ms?: number }) => <span className="tabular-nums">{useCountUp(value, ms).toLocaleString('vi-VN')}</span>;

/** Nhãn cấp JLPT của một từ, kanji hay mẫu ngữ pháp. Không có cấp thì nói rõ là ngoài JLPT. */
export function LevelBadge({ level, className = '' }: { level?: string; className?: string }) {
  return (
    <span className={`shrink-0 rounded px-1.5 text-xs font-semibold ${level ? 'bg-accent-soft text-accent' : 'border border-line text-muted'} ${className}`}>
      {level ? level.toUpperCase() : 'Ngoài JLPT'}
    </span>
  );
}

/** Hàng nút chọn cấp JLPT. */
export function LevelTabs<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5 py-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={(e) => {
            e.currentTarget.scrollIntoView?.({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
            onChange(o.value);
          }}
          aria-pressed={o.value === value}
          className={`tap min-h-11 min-w-11 flex-auto shrink-0 rounded-xl border-[1.5px] px-3 text-sm font-semibold whitespace-nowrap ${o.value === value ? 'border-accent bg-accent text-on-accent' : 'border-line bg-card text-muted'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between pt-2">
      <h2 className="text-[1.05rem] font-semibold">{children}</h2>
      {right}
    </div>
  );
}

/** Nhãn "EN" cho nghĩa chưa có tiếng Việt. */
export const EnTag = () => <span className="mr-1 rounded bg-line px-1 text-[10px] text-muted">EN</span>;
