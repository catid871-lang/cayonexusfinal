import { registerSW } from 'virtual:pwa-register';

export interface PwaUpdateState {
  needRefresh: boolean;
  offlineReady: boolean;
  updating: boolean;
  dismissed: boolean;
}

const UPDATE_CHECK_INTERVAL_MS = 3 * 60 * 1000;
const MIN_CHECK_GAP_MS = 15 * 1000;

let state: PwaUpdateState = {
  needRefresh: false,
  offlineReady: false,
  updating: false,
  dismissed: false,
};

const listeners = new Set<() => void>();
let initialized = false;
let activeRegistration: ServiceWorkerRegistration | null = null;
let updateServiceWorkerFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let lastUpdateCheckAt = 0;
let reloadingForUpdate = false;

function emit(): void {
  listeners.forEach((listener) => listener());
}

function setState(patch: Partial<PwaUpdateState>): void {
  state = { ...state, ...patch };
  emit();
}

export function getPwaUpdateSnapshot(): PwaUpdateState {
  return state;
}

export function subscribePwaUpdate(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function dismissPwaUpdate(): void {
  setState({ dismissed: true });
}

export async function checkForPwaUpdate(): Promise<void> {
  if (!activeRegistration) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  const now = Date.now();
  if (now - lastUpdateCheckAt < MIN_CHECK_GAP_MS) return;
  lastUpdateCheckAt = now;

  try {
    await activeRegistration.update();
    if (activeRegistration.waiting) {
      setState({ needRefresh: true, dismissed: false });
    }
  } catch {
    // Ignore transient offline update check errors
  }
}

export async function applyPwaUpdate(): Promise<void> {
  if (state.updating) return;
  setState({ updating: true });

  const triggerReload = () => {
    if (reloadingForUpdate) return;
    reloadingForUpdate = true;
    window.location.reload();
  };

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', triggerReload, {
      once: true,
    });
  }

  try {
    if (updateServiceWorkerFn) {
      await updateServiceWorkerFn(true);
    } else if (activeRegistration?.waiting) {
      activeRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
    } else {
      triggerReload();
      return;
    }

    // Secours si le navigateur a déjà basculé le contrôleur sans réémettre controllerchange
    window.setTimeout(() => {
      if (!reloadingForUpdate) {
        triggerReload();
      }
    }, 1500);
  } catch {
    setState({ updating: false });
  }
}

function isEmbeddedPreviewIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export async function initPwaServiceWorker(): Promise<void> {
  if (initialized || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  initialized = true;

  // Jamais de Service Worker en Vite DEV ou dans l'iframe d'aperçu AI Studio
  if (import.meta.env.DEV || isEmbeddedPreviewIframe()) {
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

  updateServiceWorkerFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      setState({ needRefresh: true, dismissed: false });
    },
    onOfflineReady() {
      setState({ offlineReady: true });
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      activeRegistration = registration;

      if (registration.waiting) {
        setState({ needRefresh: true, dismissed: false });
      }

      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            setState({ needRefresh: true, dismissed: false });
          }
        });
      });

      const handleVisibilityOrFocus = () => {
        if (document.visibilityState === 'visible') {
          void checkForPwaUpdate();
        }
      };

      window.addEventListener('focus', handleVisibilityOrFocus);
      window.addEventListener('online', handleVisibilityOrFocus);
      document.addEventListener('visibilitychange', handleVisibilityOrFocus);

      window.setInterval(() => {
        void checkForPwaUpdate();
      }, UPDATE_CHECK_INTERVAL_MS);

      void checkForPwaUpdate();
    },
    onRegisterError() {
      // Ignorer silencieusement si le navigateur bloque le Service Worker
    },
  });
}
