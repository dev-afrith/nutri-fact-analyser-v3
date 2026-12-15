import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { OfflineIndicator } from './components/pwa/OfflineIndicator.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { ToastProvider } from './components/ui/ToastProvider.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerSW({ immediate: true });
}

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <ToastProvider>
      <App />
      <OfflineIndicator />
    </ToastProvider>
  </ThemeProvider>
);
