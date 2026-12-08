import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Prevent iOS Safari pinch-to-zoom gestures
if (typeof document !== 'undefined') {
  const preventGesture = (event: Event) => {
    event.preventDefault();
  };
  document.addEventListener('gesturestart', preventGesture, { passive: false });
  document.addEventListener('gesturechange', preventGesture, { passive: false });
  document.addEventListener('gestureend', preventGesture, { passive: false });
}

// Register PWA service worker in production
if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  import.meta.env.PROD
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Ignore registration failures in unsupported contexts
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
