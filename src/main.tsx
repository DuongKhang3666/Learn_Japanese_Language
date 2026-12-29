import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { requestPersistentStorage } from './db';
import { toast } from './components/overlay';
import './index.css';
import { unlockAudio } from './lib/audio';
import { startOffline } from './lib/offline';
import { onVoiceTrouble } from './lib/speech';
import { startTheme } from './lib/theme';

startTheme();
unlockAudio();

startOffline(() => toast('Đã sẵn sàng dùng khi không có mạng'));
onVoiceTrouble(() => toast('Giọng đọc của máy cần có mạng. Xem cách cài trong Cài đặt', 'sound'));
void requestPersistentStorage();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
