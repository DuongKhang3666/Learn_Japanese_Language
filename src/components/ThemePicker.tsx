import { changeLook, useIsDark } from '../lib/theme';
import { useSettings, type DarkStyle, type Theme } from '../store/settings';
import { Icon } from './Icon';
import { CheckDot, Collapse } from './ui';

/** Nút mặt trời / mặt trăng: đổi nhanh giữa sáng và tối. */
export function ThemeToggle() {
  const dark = useIsDark();
  return (
    <button
      onClick={(e) => changeLook({ theme: dark ? 'light' : 'dark' }, e.currentTarget)}
      aria-label={dark ? 'Chuyển sang nền sáng' : 'Chuyển sang nền tối'}
      className="tap flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted active:bg-line"
    >
      <span key={String(dark)} className="orbit-in">
        <Icon name={dark ? 'sun' : 'moon'} className="h-6 w-6" />
      </span>
    </button>
  );
}

/** Trang chủ thu nhỏ, tô bằng chính bảng màu của giao diện đó. */
function Mini({ theme, dark = 'board', className = '' }: { theme: 'light' | 'dark'; dark?: DarkStyle; className?: string }) {
  return (
    <span data-theme={theme} data-dark={dark} className={`absolute inset-0 flex flex-col gap-1.5 bg-paper p-2 ${className}`}>
      <span className="h-1.5 w-3/5 rounded-full bg-ink" />
      <span className="flex flex-1 flex-col justify-between rounded-md border-b-2 border-(--ledge) bg-board p-1.5">
        <span className="font-jp text-sm leading-none text-board-ink" lang="ja">
          あ
        </span>
        <span className="h-2 rounded-sm bg-chalk" />
      </span>
      <span className="flex h-5 items-center gap-1 rounded-md border border-line bg-card px-1.5">
        <span className="h-2 w-2 rounded-full bg-accent" />
        <span className="h-1 flex-1 rounded-full bg-muted" />
      </span>
    </span>
  );
}

function Choice({ on, label, onPick, children }: { on: boolean; label: string; onPick: (el: Element) => void; children: React.ReactNode }) {
  return (
    <button role="radio" aria-checked={on} onClick={(e) => onPick(e.currentTarget)} className="tap flex min-w-0 flex-1 flex-col items-center gap-1.5">
      <span className={`relative block h-28 w-full overflow-hidden rounded-xl border-2 transition-colors duration-200 ${on ? 'border-accent' : 'border-line'}`} aria-hidden>
        {children}
        {on && (
          <span className="pop-in absolute right-1 bottom-1 flex h-6 w-6 items-center justify-center rounded-full bg-accent text-on-accent">
            <Icon name="check" className="h-4 w-4" width={3} />
          </span>
        )}
      </span>
      <span className={`text-sm ${on ? 'font-semibold text-accent' : 'font-medium text-muted'}`}>{label}</span>
    </button>
  );
}

const THEMES: { value: Theme; label: string }[] = [
  { value: 'system', label: 'Theo máy' },
  { value: 'light', label: 'Sáng' },
  { value: 'dark', label: 'Tối' },
];
const DARKS: { value: DarkStyle; label: string; note: string }[] = [
  { value: 'board', label: 'Bảng đen', note: 'Xanh lục trầm, dịu mắt' },
  { value: 'black', label: 'Đen tuyền', note: 'Đỡ tốn pin trên màn hình OLED' },
];

export function ThemePicker() {
  const theme = useSettings((s) => s.theme);
  const darkStyle = useSettings((s) => s.darkStyle);
  return (
    <div>
      <div role="radiogroup" aria-label="Giao diện" className="flex gap-3">
        {THEMES.map((t) => (
          <Choice key={t.value} on={theme === t.value} label={t.label} onPick={(el) => changeLook({ theme: t.value }, el)}>
            <Mini theme={t.value === 'dark' ? 'dark' : 'light'} dark={darkStyle} />
            {t.value === 'system' && <Mini theme="dark" dark={darkStyle} className="[clip-path:polygon(100%_0,100%_100%,0_100%)]" />}
          </Choice>
        ))}
      </div>
      <Collapse open={theme !== 'light'}>
        <div className="pt-4">
          <div className="mb-2 text-sm text-muted">Kiểu nền tối</div>
          <div role="radiogroup" aria-label="Kiểu nền tối" className="space-y-2">
            {DARKS.map((d) => (
              <button
                key={d.value}
                role="radio"
                aria-checked={darkStyle === d.value}
                onClick={(e) => changeLook({ darkStyle: d.value }, e.currentTarget)}
                className={`tap flex w-full items-center gap-3 rounded-xl border-[1.5px] px-3 py-2.5 text-left ${darkStyle === d.value ? 'border-accent bg-accent-soft' : 'border-line'}`}
              >
                <span data-theme="dark" data-dark={d.value} aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-paper">
                  <span className="h-5 w-5 rounded border-b-2 border-(--ledge) bg-board" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{d.label}</span>
                  <span className="block text-xs text-muted">{d.note}</span>
                </span>
                {darkStyle === d.value && <CheckDot done />}
              </button>
            ))}
          </div>
        </div>
      </Collapse>
      <p className="mt-3 text-xs text-muted">Nền sáng thường dễ đọc hơn khi học lâu; nền tối hợp lúc phòng tối.</p>
    </div>
  );
}
