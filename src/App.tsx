import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import Home, { Onboarding } from './pages/Home';
import Study from './pages/Study';
import Decks from './pages/Decks';
import Chart from './pages/Chart';
import SettingsPage, { ReminderGuide } from './pages/Settings';
import Lookup from './pages/Lookup';
import { GrammarPage, KanjiPage, WordPage, WritePage } from './pages/Details';
import Practice from './pages/Practice';
import ReadingPage from './pages/ReadingPage';
import ExamPage from './pages/ExamPage';
import SpeakPage from './pages/SpeakPage';
import Stats from './pages/Stats';
import Course, { LessonPage } from './pages/Course';
import Review from './pages/Review';
import Quiz from './pages/Quiz';
import { SentencePractice, SentenceWriting } from './pages/Sentences';
import { AddWord, Leeches, More, MyWords, WritingIndex } from './pages/Tools';
import { useSettings } from './store/settings';

const icon = (d: string) => <path d={d} />;
const TABS = [
  { to: '/', label: 'Trang chủ', icon: icon('M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z') },
  { to: '/course', label: 'Lộ trình', icon: icon('M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5zM9 4v13.5M15 6.5V20') },
  { to: '/review', label: 'Ôn tập', icon: icon('M4 7h13v13H4zM7 4h13v13') },
  { to: '/lookup', label: 'Tra cứu', icon: icon('M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM20 20l-4.8-4.8') },
  { to: '/more', label: 'Thêm', icon: icon('M5 12h.01M12 12h.01M19 12h.01') },
];

function TabBar() {
  const { pathname } = useLocation();
  const due = useLiveQuery(() => db.cards.where('due').belowOrEqual(Date.now()).filter((c) => !c.suspended).count(), [pathname]);
  if (/^\/(study|exam|lesson)/.test(pathname)) return null;
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card/95 backdrop-blur" aria-label="Điều hướng chính">
      <div className="mx-auto flex max-w-md">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.to === '/'} className={({ isActive }) => `flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] ${isActive ? 'text-accent' : 'text-muted'}`}>
            <span className="relative">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={t.to === '/more' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                {t.icon}
              </svg>
              {t.to === '/review' && !!due && (
                <span className="absolute -top-1.5 -right-3 min-w-5 rounded-full bg-accent px-1 text-center text-[10px] leading-4 font-bold text-white">{due > 99 ? '99+' : due}</span>
              )}
            </span>
            {t.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

export default function App() {
  const onboarded = useSettings((s) => s.onboarded);
  if (!onboarded) return <Onboarding />;
  return (
    <HashRouter>
      <div className="pt-safe mx-auto min-h-dvh max-w-md">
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
          <Route path="/kanji/:c" element={<KanjiPage />} />
          <Route path="/grammar/:lv/:id" element={<GrammarPage />} />
          <Route path="/write" element={<WritingIndex />} />
          <Route path="/write/:c" element={<WritePage />} />
          <Route path="/practice" element={<Practice />} />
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
          <Route path="/more" element={<More />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/reminder" element={<ReminderGuide />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </div>
      <TabBar />
    </HashRouter>
  );
}
