import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { installMobile, IS_MOBILE } from './mobile';

installMobile();

// Only register Service Worker in browser HTTP/HTTPS contexts (not inside Electron)
const isElectron =
  typeof navigator !== 'undefined' && navigator.userAgent.includes('Electron');
if (!isElectron && !IS_MOBILE && window.location.protocol.startsWith('http')) {
  registerSW({ immediate: true });
}

createRoot(document.getElementById('root')!).render(<App />);
