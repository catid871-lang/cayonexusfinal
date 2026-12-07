import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const DEFAULT_PUBLIC_SUPABASE_URL = 'https://hpmbyojbdhcfiohboafe.supabase.co';
const DEFAULT_PUBLIC_SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_p3N4vnyGANHkUzWoWiIYZg_2ziwiCLj';

const supabaseUrl = (
  import.meta.env.VITE_SUPABASE_URL || DEFAULT_PUBLIC_SUPABASE_URL
).trim();
const supabasePublishableKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  DEFAULT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
).trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export function getSupabaseConfigError(): string | null {
  if (!supabaseUrl || !supabasePublishableKey) {
    return 'Configuration Supabase manquante : vérifiez VITE_SUPABASE_URL et VITE_SUPABASE_PUBLISHABLE_KEY.';
  }
  return null;
}

const memoryStorageFallback = new Map<string, string>();

export function readSafeStorageItem(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const value = window.localStorage.getItem(key);
      if (value !== null) {
        memoryStorageFallback.set(key, value);
        return value;
      }
    }
  } catch {
    // Repli sessionStorage / mémoire si localStorage est bloqué dans un iframe
  }

  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const value = window.sessionStorage.getItem(key);
      if (value !== null) {
        memoryStorageFallback.set(key, value);
        return value;
      }
    }
  } catch {
    // Repli mémoire si sessionStorage est également bloqué
  }

  return memoryStorageFallback.get(key) ?? null;
}

export function writeSafeStorageItem(key: string, value: string): void {
  memoryStorageFallback.set(key, value);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Repli sessionStorage si localStorage est bloqué dans un iframe
  }
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(key, value);
    }
  } catch {
    // Repli mémoire uniquement
  }
}

export function removeSafeStorageItem(key: string): void {
  memoryStorageFallback.delete(key);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignorer
  }
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignorer
  }
}

const safeAuthStorage = {
  getItem: readSafeStorageItem,
  setItem: writeSafeStorageItem,
  removeItem: removeSafeStorageItem,
};

let cachedClient: SupabaseClient | null = null;

if (isSupabaseConfigured) {
  cachedClient = createClient(supabaseUrl, supabasePublishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'cayo-nexus-supabase-auth',
      storage: safeAuthStorage,
    },
  });
}

export const supabase: SupabaseClient | null = cachedClient;

export function requireSupabaseClient(): SupabaseClient {
  if (!cachedClient) {
    throw new Error(
      getSupabaseConfigError() ??
        'Client Supabase non initialisé. Vérifiez les variables d’environnement.',
    );
  }
  return cachedClient;
}
