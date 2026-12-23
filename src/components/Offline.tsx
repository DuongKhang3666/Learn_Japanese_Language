import { Component, useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { applyUpdate, checkDict, downloadDict, reachable, retryPage, useOffline } from '../lib/offline';
import { Icon } from './Icon';
import { toast } from './overlay';
import { Card, Progress, primaryBtn, secondaryBtn, smallBtn } from './ui';

const STILL_OFFLINE = 'Vẫn chưa có mạng, bạn thử lại sau nhé';

/** Trang chủ: tiến độ tải app về máy ở lần đầu. Tải xong thì biến mất. */
export function OfflineStrip() {
  const { app, percent } = useOffline();
  if (app !== 'loading' && app !== 'paused') return null;
  return (
    <Card className="space-y-2 text-sm">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{app === 'loading' ? 'Đang tải để dùng khi không có mạng' : 'Tạm dừng tải vì mất mạng'}</span>
        {percent !== null && <span className="text-muted tabular-nums">{percent}%</span>}
      </div>
      <Progress value={(percent ?? 0) / 100} label="Tiến độ tải app về máy" className="h-1.5" />
      <p className="text-muted">{app === 'loading' ? 'Khoảng 8 MB, chỉ tải một lần. Bạn cứ học, đừng tắt hẳn app.' : 'Có mạng lại app sẽ tự tải tiếp phần còn thiếu.'}</p>
    </Card>
  );
}

/** Báo trên đầu trang khi dữ liệu của trang chưa tải được. */
export function MissingNotice() {
  const { missing, online } = useOffline();
  const [busy, setBusy] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => useOffline.setState({ missing: false }), [pathname]); // trang mới tự báo nếu cũng thiếu
  if (!missing) return null;
  const retry = async () => {
    setBusy(true);
    if (!(await retryPage())) toast(STILL_OFFLINE, 'close');
    setBusy(false);
  };
  return (
    <div role="alert" className="page-in sticky top-[env(safe-area-inset-top)] z-10 flex items-center gap-3 border-b border-warn/40 bg-warn-soft px-5 py-3 text-sm text-warn">
      <span className="flex-1">{online ? 'Chưa tải được dữ liệu của trang này.' : 'Đang không có mạng và trang này chưa được tải về máy.'}</span>
      <button onClick={() => void retry()} disabled={busy} className={`${smallBtn} text-ink`}>
        {busy ? 'Đang thử…' : 'Thử lại'}
      </button>
    </div>
  );
}

/** Lỗi khi tải mã của một trang (mất mạng, hoặc tệp cũ đã bị thay). */
const isLoadError = (e: Error) => /dynamically imported module|Importing a module script|module script failed|Failed to fetch|Load failed|preload/i.test(e.message);

/** Chặn trang trắng: trang nào hỏng thì hiện lời giải thích và nút thử lại. */
export class PageGuard extends Component<{ children: ReactNode }, { error: Error | null; busy: boolean }> {
  state = { error: null as Error | null, busy: false };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidMount() {
    window.addEventListener('online', this.auto);
  }

  componentWillUnmount() {
    window.removeEventListener('online', this.auto);
  }

  componentDidCatch(error: Error) {
    console.error(error);
    this.auto();
  }

  /** Tự tải lại khi có mạng, nhưng không lặp mãi nếu lỗi vẫn còn. */
  auto = () => {
    if (!this.state.error || !isLoadError(this.state.error)) return;
    const last = Number(sessionStorage.getItem('nihongo.reloadAt') ?? 0);
    if (Date.now() - last > 30_000) void this.reload(true);
  };

  reload = async (quiet = false) => {
    this.setState({ busy: true });
    if (await reachable()) {
      sessionStorage.setItem('nihongo.reloadAt', String(Date.now()));
      return location.reload();
    }
    this.setState({ busy: false });
    if (!quiet) toast(STILL_OFFLINE, 'close');
  };

  render() {
    const { error, busy } = this.state;
    if (!error) return this.props.children;
    const load = isLoadError(error);
    return (
      <div role="alert" className="flex min-h-[80dvh] flex-col items-center justify-center gap-4 px-8 text-center">
        <span lang="ja" className="font-jp text-6xl text-muted">{load ? '待' : '困'}</span>
        <h1 className="text-xl font-bold">{load ? 'Trang này chưa được tải về máy' : 'Trang này gặp lỗi'}</h1>
        <p className="text-muted">{load ? 'Cần có mạng để tải lần đầu. Tiến độ học của bạn vẫn còn nguyên.' : 'Tiến độ học của bạn vẫn còn nguyên. Hãy tải lại trang.'}</p>
        <button className={primaryBtn} disabled={busy} onClick={() => (load ? void this.reload() : location.reload())}>
          {busy ? 'Đang thử…' : load ? 'Thử lại' : 'Tải lại'}
        </button>
        <a href="#/" className={secondaryBtn}>
          Về trang chủ
        </a>
      </div>
    );
  }
}

/** Nút tải phần từ ít gặp của từ điển. */
export function DictButton({ onDone }: { onDone?: () => void }) {
  const dict = useOffline((s) => s.dict);
  const run = async () => {
    if (!(await downloadDict())) return toast('Chưa tải được, hãy kiểm tra mạng', 'close');
    toast('Đã tải từ điển đầy đủ');
    onDone?.();
  };
  return (
    <button onClick={() => void run()} disabled={dict === 'loading'} className={secondaryBtn}>
      {dict === 'loading' ? 'Đang tải từ điển…' : 'Tải từ điển đầy đủ (6 MB)'}
    </button>
  );
}

/** Cài đặt: trạng thái dùng khi không có mạng. */
export function OfflineCard() {
  const { app, percent, update, dict } = useOffline();
  const [updating, setUpdating] = useState(false);
  useEffect(() => void checkDict(), []);
  const line = {
    none: 'Trình duyệt này chưa lưu được app. Hãy mở bằng Safari hoặc Chrome, không dùng chế độ ẩn danh.',
    loading: `Đang tải app về máy${percent === null ? '' : `, được ${percent}%`}.`,
    paused: 'Đang tạm dừng vì mất mạng. Có mạng lại app sẽ tự tải tiếp.',
    ready: 'Bài học, ôn tập, bài đọc và thi thử đều dùng được khi không có mạng.',
  }[app];
  return (
    <Card className="space-y-3">
      <h2 className="font-semibold">Dùng khi không có mạng</h2>
      <Status ok={app === 'ready'}>{line}</Status>
      {update && (
        <button
          onClick={() => {
            setUpdating(true);
            void applyUpdate();
          }}
          disabled={updating}
          className={primaryBtn}
        >
          {updating ? 'Đang cập nhật, đợi một chút…' : 'Cập nhật bản mới ngay'}
        </button>
      )}
      <Status ok={dict === 'ready'}>{dict === 'ready' ? 'Từ điển đầy đủ đã nằm trên máy.' : 'Từ điển trên máy có 22.685 từ thông dụng, chưa có phần từ ít gặp.'}</Status>
      {dict !== 'ready' && <DictButton />}
    </Card>
  );
}

function Status({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <p className="flex gap-2 text-sm text-muted">
      <Icon name={ok ? 'check' : 'more'} className={`mt-0.5 h-4 w-4 shrink-0 ${ok ? 'text-good' : ''}`} width={2.6} />
      {children}
    </p>
  );
}
