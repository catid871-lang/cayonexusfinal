import type { Session, User } from '@supabase/supabase-js';
import { requireSupabaseClient, supabase } from '../lib/supabase/client';
import {
  UserRole,
  type ServerSessionUser,
  type StaffRole,
  type StaffUserProfile,
  type UserStatus,
} from '../types/domain';

const INITIAL_SUPER_ADMIN_EMAIL = 'cayodlanezo@gmail.com';
const VALID_STAFF_ROLES = new Set<StaffRole>([
  UserRole.SUPER_ADMIN,
  UserRole.EVENT_MANAGER,
  UserRole.GATEKEEPER,
]);

export function normalizeEmailToInviteKey(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_');
}

export function formatSupabaseAuthError(error: unknown): string {
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message?: unknown }).message ?? '')
        : String(error ?? '');

  const lower = rawMessage.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Identifiants invalides ou compte inexistant.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Votre adresse e-mail n’est pas encore confirmée. Vérifiez votre boîte de réception.';
  }
  if (lower.includes('too many requests') || lower.includes('rate limit')) {
    return 'Trop de tentatives de connexion. Veuillez patienter quelques instants avant de réessayer.';
  }
  if (lower.includes('user is banned') || lower.includes('user_banned')) {
    return 'Ce compte a été suspendu. Contactez un Super Administrateur.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Impossible de contacter le service d’authentification Supabase. Vérifiez votre connexion réseau.';
  }
  if (lower.includes('refresh_token') || lower.includes('session')) {
    return 'Votre session a expiré. Veuillez vous reconnecter.';
  }

  return rawMessage || 'Erreur d’authentification Supabase.';
}

export async function signInStaffWithGoogle(): Promise<never> {
  throw new Error(
    'La connexion Google est temporairement désactivée pendant la phase 1 de migration vers Supabase. Veuillez vous connecter par e-mail et mot de passe.',
  );
}

export async function signInStaffWithEmail(
  email: string,
  password: string,
): Promise<Session> {
  const client = requireSupabaseClient();
  const normalizedEmail = email.trim().toLowerCase();

  const { data, error } = await client.auth.signInWithPassword({
    email: normalizedEmail,
    password,
  });

  if (error) {
    throw new Error(formatSupabaseAuthError(error));
  }

  if (!data.session || !data.user) {
    throw new Error('Aucune session active retournée après la connexion.');
  }

  return data.session;
}

export async function signOutStaff(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(formatSupabaseAuthError(error));
  }
}

export async function getCurrentSupabaseSession(): Promise<Session | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    throw new Error(formatSupabaseAuthError(error));
  }
  return data.session;
}

let inFlightRefreshPromise: Promise<Session | null> | null = null;

export function isDefinitiveAuthRejection(error: unknown): boolean {
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message?: unknown }).message ?? '')
        : String(error ?? '');
  const lower = rawMessage.toLowerCase();

  return (
    lower.includes('invalid refresh token') ||
    lower.includes('refresh_token_not_found') ||
    lower.includes('invalid_grant') ||
    lower.includes('session_not_found') ||
    lower.includes('user is banned') ||
    lower.includes('user_banned') ||
    lower.includes('user from sub claim in jwt does not exist') ||
    lower.includes('votre session a expiré')
  );
}

export async function refreshSupabaseSession(): Promise<Session | null> {
  if (!supabase) return null;
  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }

  inFlightRefreshPromise = (async () => {
    const { data, error } = await supabase.auth.refreshSession();
    if (error) {
      throw new Error(formatSupabaseAuthError(error));
    }
    return data.session;
  })().finally(() => {
    inFlightRefreshPromise = null;
  });

  return inFlightRefreshPromise;
}

export function buildServerSessionFromSupabaseUser(
  user: User,
  profile: StaffUserProfile | null,
): ServerSessionUser {
  const emailVerified = Boolean(user.email_confirmed_at || user.confirmed_at);
  const authTime = user.last_sign_in_at
    ? Math.floor(new Date(user.last_sign_in_at).getTime() / 1000)
    : Math.floor(Date.now() / 1000);

  return {
    uid: user.id,
    email: user.email ?? null,
    emailVerified,
    isBootstrappedSuperAdmin: profile?.role === UserRole.SUPER_ADMIN,
    authTime,
  };
}

function mapStaffUserRow(
  row: Record<string, unknown>,
  authUser: User,
): StaffUserProfile | null {
  const rawRole = String(row.role ?? '').trim() as StaffRole;
  if (!VALID_STAFF_ROLES.has(rawRole)) {
    return null;
  }

  const status: UserStatus = row.status === 'active' ? 'active' : 'disabled';

  const rawDisplayName =
    row.display_name ??
    authUser.user_metadata?.display_name ??
    authUser.user_metadata?.full_name ??
    authUser.email?.split('@')[0] ??
    'Membre Cayo Nexus';

  return {
    uid: String(row.id ?? authUser.id),
    email: String(row.email ?? authUser.email ?? ''),
    displayName: String(rawDisplayName).trim() || 'Membre Cayo Nexus',
    role: rawRole,
    status,
    createdBy: String(row.created_by ?? ''),
    createdAt: typeof row.created_at === 'string' ? row.created_at : null,
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : null,
  };
}

export async function fetchStaffProfileByAuthUser(
  authUser: User,
): Promise<StaffUserProfile | null> {
  const client = requireSupabaseClient();
  const { data, error } = await client
    .from('staff_users')
    .select('id, email, display_name, role, status, created_by, created_at, updated_at')
    .eq('id', authUser.id)
    .maybeSingle();

  if (error) {
    throw new Error(
      `Impossible de récupérer votre profil dans public.staff_users : ${error.message}`,
    );
  }

  if (!data) {
    return null;
  }

  return mapStaffUserRow(data as Record<string, unknown>, authUser);
}

async function invokeInitialAdminBootstrap(): Promise<void> {
  const client = requireSupabaseClient();
  const { error } = await client.functions.invoke('initial-admin-bootstrap', {
    body: {},
  });

  if (error) {
    let serverMsg = '';
    const errWithContext = error as { message?: string; context?: Response };
    if (errWithContext.context && typeof errWithContext.context.json === 'function') {
      try {
        const body = (await errWithContext.context.json()) as {
          error?: string;
          message?: string;
        };
        serverMsg = body.message ?? body.error ?? '';
      } catch {
        // Ignore non-JSON body
      }
    }

    throw new Error(
      serverMsg ||
        errWithContext.message ||
        'L’initialisation du premier Super Administrateur a été refusée par le serveur.',
    );
  }
}

export async function resolveStaffProfile(
  supabaseUser: User,
): Promise<StaffUserProfile | null> {
  const existingProfile = await fetchStaffProfileByAuthUser(supabaseUser);
  if (existingProfile) {
    return existingProfile;
  }

  // Seul le premier SUPER_ADMIN autorisé peut déclencher l'Edge Function dédiée.
  // La décision finale et la création du profil restent exécutées exclusivement côté serveur.
  const userEmail = (supabaseUser.email ?? '').trim().toLowerCase();
  if (userEmail === INITIAL_SUPER_ADMIN_EMAIL) {
    await invokeInitialAdminBootstrap();
    await refreshSupabaseSession().catch(() => null);
    const bootstrappedProfile = await fetchStaffProfileByAuthUser(supabaseUser);
    if (!bootstrappedProfile) {
      throw new Error(
        'Le bootstrap administrateur s’est exécuté mais aucun profil actif n’a été retrouvé dans public.staff_users.',
      );
    }
    return bootstrappedProfile;
  }

  return null;
}
