export interface SupabaseServerConfig {
  url: string;
  publishableKey: string;
  projectRef: string | null;
}

/**
 * Charge la configuration Supabase côté serveur Express.
 * Priorise les variables serveur dédiées (SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY),
 * avec repli uniquement sur les variables publiques VITE_* si absentes.
 * N'utilise jamais service_role : toutes les requêtes passent sous le JWT utilisateur et RLS.
 */
const DEFAULT_PUBLIC_SUPABASE_URL = 'https://hpmbyojbdhcfiohboafe.supabase.co';
const DEFAULT_PUBLIC_SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_p3N4vnyGANHkUzWoWiIYZg_2ziwiCLj';

export function loadSupabaseServerConfig(): SupabaseServerConfig | null {
  const url = (
    process.env.SUPABASE_URL ??
    process.env.VITE_SUPABASE_URL ??
    DEFAULT_PUBLIC_SUPABASE_URL
  ).trim().replace(/\/+$/, '');

  const publishableKey = (
    process.env.SUPABASE_PUBLISHABLE_KEY ??
    process.env.SUPABASE_ANON_KEY ??
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
    process.env.VITE_SUPABASE_ANON_KEY ??
    DEFAULT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  ).trim();

  if (!url || !publishableKey) {
    return null;
  }

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') {
      return null;
    }
    const projectRef = parsed.hostname.split('.')[0] || null;
    return {
      url,
      publishableKey,
      projectRef,
    };
  } catch {
    return null;
  }
}
