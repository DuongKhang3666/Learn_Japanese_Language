import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { requestPersistentStorage } from './db';
import './index.css';
import { useSettings } from './store/settings';

// Giao diện sáng/tối: "system" theo máy, còn lại ép theo lựa chọn.
const applyTheme = (t: string) => {
  if (t === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
};
applyTheme(useSettings.getState().theme);
useSettings.subscribe((s) => applyTheme(s.theme));

registerSW({ immediate: true });
void requestPersistentStorage();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
