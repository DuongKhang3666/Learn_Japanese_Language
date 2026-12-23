import { lazy, Suspense, useRef } from 'react';
import { HashRouter, Navigate, NavLink, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Icon, type IconName } from './components/Icon';
import { MissingNotice, PageGuard } from './components/Offline';
import { OverlayHost } from './components/overlay';
import { ScrollManager } from './components/ScrollManager';
import { db } from './db';
import Home, { Onboarding } from './pages/Home';
import Course, { LessonPage } from './pages/Course';
import Review from './pages/Review';
import { useLeave } from './lib/leave';
import { useOffline } from './lib/offline';
import { useSettings } from './store/settings';

// Các trang ít mở hơn được tách riêng để app khởi động nhanh. Service worker vẫn lưu sẵn mọi phần nên chạy offline được.
const Study = lazy(() => import('./pages/Study'));
const Decks = lazy(() => import('./pages/Decks'));
const Chart = lazy(() => import('./pages/Chart'));
const Lookup = lazy(() => import('./pages/Lookup'));
const More = lazy(() => import('./pages/More'));
const ExamList = lazy(() => import('./pages/ExamList'));
const ReadingPage = lazy(() => import('./pages/ReadingPage'));
const ReadingList = lazy(() => import('./pages/Library').then((m) => ({ default: m.ReadingList })));
const DialogueList = lazy(() => import('./pages/Library').then((m) => ({ default: m.DialogueList })));
const DialoguePage = lazy(() => import('./pages/DialoguePage'));
const ExamPage = lazy(() => import('./pages/ExamPage'));
const SpeakPage = lazy(() => import('./pages/SpeakPage'));
const Stats = lazy(() => import('./pages/Stats'));
const Quiz = lazy(() => import('./pages/Quiz'));
const SettingsPage = lazy(() => import('./pages/Settings'));
const ReminderGuide = lazy(() => import('./pages/Settings').then((m) => ({ default: m.ReminderGuide })));
const WordPage = lazy(() => import('./pages/Details').then((m) => ({ default: m.WordPage })));
const EntryPage = lazy(() => import('./pages/Entry'));
const KanjiPage = lazy(() => import('./pages/Details').then((m) => ({ default: m.KanjiPage })));
const GrammarPage = lazy(() => import('./pages/Details').then((m) => ({ default: m.GrammarPage })));
const WritePage = lazy(() => import('./pages/Details').then((m) => ({ default: m.WritePage })));
const SentencePractice = lazy(() => import('./pages/Sentences').then((m) => ({ default: m.SentencePractice })));
const SentenceWriting = lazy(() => import('./pages/Sentences').then((m) => ({ default: m.SentenceWriting })));
const WritingIndex = lazy(() => import('./pages/Tools').then((m) => ({ default: m.WritingIndex })));
const MyWords = lazy(() => import('./pages/Tools').then((m) => ({ default: m.MyWords })));
const AddWord = lazy(() => import('./pages/Tools').then((m) => ({ default: m.AddWord })));
const Leeches = lazy(() => import('./pages/Tools').then((m) => ({ default: m.Leeches })));

const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Trang chủ', icon: 'home' },
  { to: '/course', label: 'Lộ trình', icon: 'path' },
  { to: '/review', label: 'Ôn tập', icon: 'cards' },
  { to: '/lookup', label: 'Tra cứu', icon: 'search' },
  { to: '/more', label: 'Thêm', icon: 'more' },
];

function TabBar() {
  const { pathname } = useLocation();
  const due = useLiveQuery(() => db.cards.where('due').belowOrEqual(Date.now()).filter((c) => !c.suspended).count(), [pathname]);
  const at = TABS.findIndex((t) => t.to === pathname);
  // Trang con có nút quay lại riêng, nên thanh này trượt đi.
  return at < 0 ? null : <Tabs at={at} due={due ?? 0} />;
}

function Tabs({ at, due }: { at: number; due: number }) {
  const box = useRef<HTMLElement>(null);
  useLeave(box, 'down', 20);
  return (
    <nav ref={box} className="tabbar pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card" aria-label="Điều hướng chính">
      <div className="relative mx-auto flex max-w-md">
        <span aria-hidden className="absolute top-1.5 left-0 flex w-1/5 justify-center transition-transform duration-[260ms] ease-(--ease-spring)" style={{ transform: `translateX(${at * 100}%)` }}>
          <span className="h-8 w-14 rounded-full bg-accent-soft" />
        </span>
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.to === '/'} className={({ isActive }) => `tap relative flex flex-1 flex-col items-center gap-0.5 pt-1.5 pb-2 text-[11px] ${isActive ? 'font-semibold text-accent' : 'font-medium text-muted'}`}>
            {({ isActive }) => (
              <>
                <span className="relative flex h-8 w-14 items-center justify-center">
                  <Icon name={t.icon} className="h-[22px] w-[22px]" width={t.icon === 'more' ? 3 : isActive ? 2.1 : 1.7} />
                  {t.to === '/review' && !!due && (
                    <span className="bump absolute -top-1 left-[calc(50%+3px)] min-w-5 rounded-full bg-chalk px-1 text-center text-[10px] leading-[18px] font-bold text-[#2b2408]" key={due}>{due > 99 ? '99+' : due}</span>
                  )}
                </span>
                {t.label}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

/** Chuyển trang: đi tới, quay lại và đổi tab có hướng trượt khác nhau. */
function View({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const epoch = useOffline((s) => s.epoch);
  const type = useNavigationType();
  const prev = useRef(pathname);
  const mode = useRef('view-tab');
  if (prev.current !== pathname) {
    const isTab = (p: string) => TABS.some((t) => t.to === p);
    mode.current = isTab(prev.current) && isTab(pathname) ? 'view-tab' : type === 'POP' ? 'view-back' : type === 'PUSH' ? 'view-forward' : 'view-tab';
    prev.current = pathname;
  }
  return (
    <div key={`${pathname}#${epoch}`} className={mode.current}>
      <PageGuard>
        <Suspense fallback={<div className="min-h-dvh" />}>{children}</Suspense>
      </PageGuard>
    </div>
  );
}

export default function App() {
  const onboarded = useSettings((s) => s.onboarded);
  if (!onboarded) return <Onboarding />;
  return (
    <HashRouter>
      <ScrollManager />
      <div className="pt-safe mx-auto min-h-dvh max-w-md overflow-x-clip">
        <MissingNotice />
        <View>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/course" element={<Course />} />
            <Route path="/lesson/:id" element={<LessonPage />} />
            <Route path="/review" element={<Review />} />
            <Route path="/study" element={<Study />} />
            <Route path="/decks" element={<Decks />} />
            <Route path="/chart" element={<Chart />} />
            <Route path="/lookup" element={<Lookup />} />
            <Route path="/word/:lv/:id" element={<WordPage />} />
            <Route path="/entry/:w/:r" element={<EntryPage />} />
            <Route path="/kanji/:c" element={<KanjiPage />} />
            <Route path="/grammar/:lv/:id" element={<GrammarPage />} />
            <Route path="/write" element={<WritingIndex />} />
            <Route path="/write/:c" element={<WritePage />} />
            <Route path="/more" element={<More />} />
            <Route path="/exam" element={<ExamList />} />
            <Route path="/readings" element={<ReadingList />} />
            <Route path="/dialogues" element={<DialogueList />} />
            <Route path="/dialogue/:id" element={<DialoguePage />} />
            <Route path="/quiz" element={<Quiz />} />
            <Route path="/sentences" element={<SentencePractice />} />
            <Route path="/sentence-writing" element={<SentenceWriting />} />
            <Route path="/reading/:id" element={<ReadingPage />} />
            <Route path="/exam/:lv" element={<ExamPage />} />
            <Route path="/speak" element={<SpeakPage />} />
            <Route path="/stats" element={<Stats />} />
            <Route path="/mywords" element={<MyWords />} />
            <Route path="/add" element={<AddWord />} />
            <Route path="/leeches" element={<Leeches />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/reminder" element={<ReminderGuide />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </View>
      </div>
      <TabBar />
      <OverlayHost />
    </HashRouter>
  );
}
