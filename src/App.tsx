import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import Home from './pages/Home';
import Study from './pages/Study';
import Chart from './pages/Chart';
import SettingsPage, { ReminderGuide } from './pages/Settings';
import Lookup from './pages/Lookup';
import { GrammarPage, KanjiPage, WordPage, WritePage } from './pages/Details';
import Practice from './pages/Practice';
import ReadingPage from './pages/ReadingPage';
import ExamPage from './pages/ExamPage';
import SpeakPage from './pages/SpeakPage';
import Stats from './pages/Stats';

const icon = (d: string) => <path d={d} />;
const TABS = [
  { to: '/', label: 'Học', icon: icon('M4 19.5V5a2 2 0 0 1 2-2h12v15H6a2 2 0 0 0-2 2Zm0 0A2 2 0 0 0 6 21.5h12M9 7.5h5') },
  { to: '/chart', label: 'Bảng chữ', icon: icon('M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z') },
  { to: '/lookup', label: 'Tra cứu', icon: icon('M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM20 20l-4.8-4.8') },
  { to: '/practice', label: 'Luyện', icon: icon('M12 3v3M5.6 5.6l2.1 2.1M3 12h3M12 21a6 6 0 0 0 6-6c0-3-2-5-6-9-4 4-6 6-6 9a6 6 0 0 0 6 6Z') },
  { to: '/stats', label: 'Tiến độ', icon: icon('M4 20V10M10 20V4M16 20v-7M22 20H2') },
];

function TabBar() {
  const { pathname } = useLocation();
  if (/^\/(study|exam)/.test(pathname)) return null;
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card/95 backdrop-blur">
      <div className="mx-auto flex max-w-md">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.to === '/'} className={({ isActive }) => `flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] ${isActive ? 'text-accent' : 'text-muted'}`}>
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              {t.icon}
            </svg>
            {t.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

export default function App() {
  return (
    <HashRouter>
      <div className="pt-safe mx-auto min-h-dvh max-w-md">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/study" element={<Study />} />
          <Route path="/chart" element={<Chart />} />
          <Route path="/lookup" element={<Lookup />} />
          <Route path="/word/:lv/:id" element={<WordPage />} />
          <Route path="/kanji/:c" element={<KanjiPage />} />
          <Route path="/grammar/:lv/:id" element={<GrammarPage />} />
          <Route path="/write/:c" element={<WritePage />} />
          <Route path="/practice" element={<Practice />} />
          <Route path="/reading/:id" element={<ReadingPage />} />
          <Route path="/exam/:lv" element={<ExamPage />} />
          <Route path="/speak" element={<SpeakPage />} />
          <Route path="/stats" element={<Stats />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/reminder" element={<ReminderGuide />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </div>
      <TabBar />
    </HashRouter>
  );
}
