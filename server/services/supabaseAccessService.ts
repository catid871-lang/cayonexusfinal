import { loadSupabaseServerConfig } from '../config/supabaseServer.ts';
import type { VerifiedAuthContext } from '../middleware/auth.ts';

export class MediaAuthorizationError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class SupabaseTokenVerificationError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface VerifiedSupabaseUser {
  id: string;
  email: string | null;
  emailVerified: boolean;
  lastSignInAt: number;
}

interface StaffUserDbSummary {
  id: string;
  role: 'SUPER_ADMIN' | 'EVENT_MANAGER' | 'GATEKEEPER';
  isActive: boolean;
}

const VALID_ROLES = new Set(['SUPER_ADMIN', 'EVENT_MANAGER', 'GATEKEEPER']);

export async function verifySupabaseUserToken(
  accessToken: string,
): Promise<VerifiedSupabaseUser> {
  const config = loadSupabaseServerConfig();
  if (!config) {
    throw new SupabaseTokenVerificationError(
      503,
      'SUPABASE_NOT_CONFIGURED',
      'La configuration Supabase du serveur est absente ou incomplète.',
    );
  }

  let response: Response;
  try {
    response = await fetch(`${config.url}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });
  } catch {
    throw new SupabaseTokenVerificationError(
      502,
      'SUPABASE_AUTH_UNREACHABLE',
      'Impossible de contacter le service d’authentification Supabase.',
    );
  }

  if (response.status === 401 || response.status === 403) {
    throw new SupabaseTokenVerificationError(
      401,
      'INVALID_OR_EXPIRED_TOKEN',
      'Session expirée ou jeton Supabase invalide.',
    );
  }

  if (!response.ok) {
    throw new SupabaseTokenVerificationError(
      502,
      'SUPABASE_VERIFICATION_FAILED',
      'Erreur lors de la vérification du jeton Supabase.',
    );
  }

  const user = (await response.json()) as {
    id?: unknown;
    email?: unknown;
    email_confirmed_at?: unknown;
    confirmed_at?: unknown;
    last_sign_in_at?: unknown;
  };

  if (typeof user.id !== 'string' || !user.id) {
    throw new SupabaseTokenVerificationError(
      401,
      'INVALID_TOKEN_PAYLOAD',
      'Jeton utilisateur Supabase invalide.',
    );
  }

  const email = typeof user.email === 'string' ? user.email : null;
  const emailVerified = Boolean(user.email_confirmed_at || user.confirmed_at);
  const lastSignInAt =
    typeof user.last_sign_in_at === 'string' && !Number.isNaN(Date.parse(user.last_sign_in_at))
      ? Math.floor(Date.parse(user.last_sign_in_at) / 1000)
      : Math.floor(Date.now() / 1000);

  return {
    id: user.id,
    email,
    emailVerified,
    lastSignInAt,
  };
}

async function querySupabaseRestWithCallerJwt<T extends Record<string, unknown>>(
  pathAndQuery: string,
  accessToken: string,
): Promise<{ status: number; rows: T[] }> {
  const config = loadSupabaseServerConfig();
  if (!config) {
    throw new MediaAuthorizationError(
      503,
      'SUPABASE_NOT_CONFIGURED',
      'Configuration Supabase manquante sur le serveur.',
    );
  }

  let response: Response;
  try {
    response = await fetch(`${config.url}/rest/v1/${pathAndQuery}`, {
      method: 'GET',
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });
  } catch {
    throw new MediaAuthorizationError(
      502,
      'SUPABASE_REST_UNREACHABLE',
      'Impossible de contacter PostgREST Supabase.',
    );
  }

  if (response.status === 401 || response.status === 403) {
    return { status: response.status, rows: [] };
  }

  if (!response.ok) {
    throw new MediaAuthorizationError(
      502,
      'SUPABASE_VERIFICATION_FAILED',
      'Impossible de vérifier les autorisations dans Supabase.',
    );
  }

  const data = (await response.json()) as unknown;
  return {
    status: 200,
    rows: Array.isArray(data) ? (data as T[]) : [],
  };
}

export async function fetchCallerStaffProfileWithRls(
  accessToken: string,
  userId: string,
): Promise<StaffUserDbSummary | null> {
  const { status, rows } = await querySupabaseRestWithCallerJwt<Record<string, unknown>>(
    `staff_users?id=eq.${encodeURIComponent(userId)}&select=id,role,status&limit=1`,
    accessToken,
  );

  if (status !== 200 || rows.length === 0) {
    return null;
  }

  const row = rows[0];
  const role = String(row.role ?? '').trim();
  if (!VALID_ROLES.has(role)) {
    return null;
  }

  const isActive = row.status === 'active';

  return {
    id: String(row.id ?? userId),
    role: role as StaffUserDbSummary['role'],
    isActive,
  };
}

export async function verifySupabaseMediaUploadPermission(input: {
  authContext: VerifiedAuthContext;
  accessToken: string;
  eventId?: string;
}): Promise<{ role: 'SUPER_ADMIN' | 'EVENT_MANAGER' }> {
  const { authContext, accessToken, eventId } = input;

  const staffProfile = await fetchCallerStaffProfileWithRls(accessToken, authContext.uid);
  if (!staffProfile) {
    throw new MediaAuthorizationError(
      403,
      'FORBIDDEN_STAFF_PROFILE',
      'Compte personnel actif requis pour téléverser des médias.',
    );
  }

  if (!staffProfile.isActive) {
    throw new MediaAuthorizationError(
      403,
      'ACCOUNT_DISABLED',
      'Votre compte personnel est désactivé.',
    );
  }

  if (staffProfile.role !== 'SUPER_ADMIN' && staffProfile.role !== 'EVENT_MANAGER') {
    throw new MediaAuthorizationError(
      403,
      'FORBIDDEN_ROLE',
      'Seuls les rôles SUPER_ADMIN et EVENT_MANAGER peuvent gérer les photos d’événement.',
    );
  }

  if (eventId) {
    const eventQuery = await querySupabaseRestWithCallerJwt<{
      id?: string;
      owner_uid?: string;
    }>(
      `events?id=eq.${encodeURIComponent(eventId)}&select=id,owner_uid&limit=1`,
      accessToken,
    );

    if (eventQuery.status !== 200 || eventQuery.rows.length === 0) {
      throw new MediaAuthorizationError(
        403,
        'FORBIDDEN_EVENT_ACCESS',
        'Événement introuvable ou accès refusé par les règles RLS.',
      );
    }

    const targetEvent = eventQuery.rows[0];
    if (staffProfile.role === 'EVENT_MANAGER' && targetEvent.owner_uid !== authContext.uid) {
      const assignQuery = await querySupabaseRestWithCallerJwt<{
        id?: string;
        assigned_role?: string;
        status?: string;
      }>(
        `event_staff?event_id=eq.${encodeURIComponent(eventId)}&user_uid=eq.${encodeURIComponent(
          authContext.uid,
        )}&select=id,assigned_role,status&limit=1`,
        accessToken,
      );

      const assignment = assignQuery.rows[0];
      if (
        assignQuery.status !== 200 ||
        !assignment ||
        assignment.status !== 'active' ||
        assignment.assigned_role !== 'EVENT_MANAGER'
      ) {
        throw new MediaAuthorizationError(
          403,
          'FORBIDDEN_EVENT_ROLE',
          'Votre affectation sur cet événement ne permet pas la gestion des photos.',
        );
      }
    }
  }

  return { role: staffProfile.role };
}
