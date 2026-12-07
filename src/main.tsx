import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

async function syncServiceWorkerForPreviewAndProd(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  let isEmbeddedIframe = false;
  try {
    isEmbeddedIframe = window.self !== window.top;
  } catch {
    isEmbeddedIframe = true;
  }

  // Never keep a caching Service Worker active in Vite dev or inside an embedded preview iframe,
  // because cached index.html intercepts proxy auth checks and serves stale Vite chunks.
  if (import.meta.env.DEV || isEmbeddedIframe) {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
      if ('caches' in window) {
        const cacheKeys = await caches.keys();
        await Promise.all(
          cacheKeys
            .filter((key) => key.startsWith('workbox-'))
            .map((key) => caches.delete(key)),
        );
      }
    } catch {
      // Ignore restricted iframe storage errors
    }
    return;
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
  });
}

void syncServiceWorkerForPreviewAndProd();

createRoot(document.getElementById('root')!).render(<App />);
