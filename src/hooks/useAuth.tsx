import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  getSupabaseConfigError,
  isSupabaseConfigured,
  readSafeStorageItem,
  removeSafeStorageItem,
  supabase,
  writeSafeStorageItem,
} from '../lib/supabase/client';
import {
  buildServerSessionFromSupabaseUser,
  formatSupabaseAuthError,
  getCurrentSupabaseSession,
  isDefinitiveAuthRejection,
  refreshSupabaseSession,
  resolveStaffProfile,
  signInStaffWithEmail,
  signInStaffWithGoogle,
  signOutStaff,
} from '../services/authService';
import { UserRole, type ServerSessionUser, type StaffUserProfile } from '../types/domain';

interface AuthContextValue {
  supabaseUser: User | null;
  session: Session | null;
  serverSession: ServerSessionUser | null;
  profile: StaffUserProfile | null;
  loading: boolean;
  authError: string | null;
  isUnauthorizedAccount: boolean;
  googleAuthEnabled: boolean;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const STAFF_PROFILE_CACHE_PREFIX = 'cayo-nexus:staff-profile:';
export const LAST_ROUTE_STORAGE_KEY = 'cayo-nexus:last-route';
const PROFILE_REVALIDATE_INTERVAL_MS = 5 * 60 * 1000;

const VALID_ROLES = new Set<string>([
  UserRole.SUPER_ADMIN,
  UserRole.EVENT_MANAGER,
  UserRole.GATEKEEPER,
]);

function readCachedStaffProfile(uid: string): StaffUserProfile | null {
  try {
    const raw = readSafeStorageItem(`${STAFF_PROFILE_CACHE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StaffUserProfile> | null;
    if (
      !parsed ||
      typeof parsed.uid !== 'string' ||
      parsed.uid !== uid ||
      typeof parsed.email !== 'string' ||
      !VALID_ROLES.has(String(parsed.role ?? ''))
    ) {
      return null;
    }
    return {
      uid: parsed.uid,
      email: parsed.email,
      displayName: String(parsed.displayName || 'Membre Cayo Nexus'),
      role: parsed.role as StaffUserProfile['role'],
      status: parsed.status === 'disabled' ? 'disabled' : 'active',
      createdBy: String(parsed.createdBy ?? ''),
      createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : null,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  } catch {
    return null;
  }
}

function writeCachedStaffProfile(profile: StaffUserProfile): void {
  try {
    writeSafeStorageItem(
      `${STAFF_PROFILE_CACHE_PREFIX}${profile.uid}`,
      JSON.stringify(profile),
    );
  } catch {
    // Ignore storage errors
  }
}

function removeCachedStaffProfile(uid?: string | null): void {
  if (!uid) return;
  removeSafeStorageItem(`${STAFF_PROFILE_CACHE_PREFIX}${uid}`);
}

function profilesEqual(a: StaffUserProfile | null, b: StaffUserProfile | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.uid === b.uid &&
    a.email === b.email &&
    a.displayName === b.displayName &&
    a.role === b.role &&
    a.status === b.status
  );
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [supabaseUser, setSupabaseUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [serverSession, setServerSession] = useState<ServerSessionUser | null>(null);
  const [profile, setProfile] = useState<StaffUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isUnauthorizedAccount, setIsUnauthorizedAccount] = useState(false);

  const hydrationSeqRef = useRef(0);
  const lastHydratedTokenRef = useRef<string | null>(null);
  const lastProfileVerifiedAtRef = useRef<number>(0);
  const profileRef = useRef<StaffUserProfile | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const bootstrapCompletedRef = useRef(false);

  const clearAuthState = useCallback((options?: { forgetCachedProfile?: boolean }) => {
    const previousUid = profileRef.current?.uid ?? sessionRef.current?.user?.id ?? null;
    if (options?.forgetCachedProfile !== false) {
      removeCachedStaffProfile(previousUid);
    }
    lastHydratedTokenRef.current = null;
    lastProfileVerifiedAtRef.current = 0;
    profileRef.current = null;
    sessionRef.current = null;
    setSupabaseUser(null);
    setSession(null);
    setServerSession(null);
    setProfile(null);
  }, []);

  const applyAuthenticatedState = useCallback(
    (activeSession: Session, staffProfile: StaffUserProfile) => {
      const prevProfile = profileRef.current;
      const prevSession = sessionRef.current;

      lastHydratedTokenRef.current = activeSession.access_token;
      profileRef.current = staffProfile;
      sessionRef.current = activeSession;
      writeCachedStaffProfile(staffProfile);

      if (prevSession?.access_token !== activeSession.access_token) {
        setSession(activeSession);
        setSupabaseUser(activeSession.user);
      }

      if (!profilesEqual(prevProfile, staffProfile)) {
        setProfile(staffProfile);
        setServerSession(
          buildServerSessionFromSupabaseUser(activeSession.user, staffProfile),
        );
      }
    },
    [],
  );

  const hydrateFromSession = useCallback(
    async (
      nextSession: Session | null,
      options?: { silent?: boolean; forceProfileCheck?: boolean },
    ) => {
      const seq = ++hydrationSeqRef.current;

      if (!nextSession || !nextSession.user) {
        clearAuthState();
        setIsUnauthorizedAccount(false);
        setLoading(false);
        return;
      }

      const sameUserAlreadyHydrated =
        profileRef.current !== null && profileRef.current.uid === nextSession.user.id;
      const effectiveSilent = Boolean(options?.silent || sameUserAlreadyHydrated);

      // Si aucun profil React n'est encore chargé mais qu'un profil vérifié est en cache,
      // on restaure immédiatement l'interface sans écran bloquant, puis on vérifie en arrière-plan.
      if (!sameUserAlreadyHydrated) {
        const cached = readCachedStaffProfile(nextSession.user.id);
        if (cached) {
          applyAuthenticatedState(nextSession, cached);
          setAuthError(null);
          setIsUnauthorizedAccount(false);
          setLoading(false);
        } else if (!effectiveSilent) {
          setLoading(true);
        }
      }

      const nowMs = Date.now();
      const recentlyVerified =
        sameUserAlreadyHydrated &&
        nowMs - lastProfileVerifiedAtRef.current < PROFILE_REVALIDATE_INTERVAL_MS;

      if (
        !options?.forceProfileCheck &&
        recentlyVerified &&
        lastHydratedTokenRef.current === nextSession.access_token
      ) {
        if (!effectiveSilent) {
          setLoading(false);
        }
        return;
      }

      if (!effectiveSilent && !profileRef.current) {
        setLoading(true);
      }
      setAuthError(null);
      setIsUnauthorizedAccount(false);

      try {
        let activeSession = nextSession;
        const nowSeconds = Math.floor(Date.now() / 1000);
        if (
          typeof activeSession.expires_at === 'number' &&
          activeSession.expires_at - nowSeconds < 60
        ) {
          try {
            const refreshed = await refreshSupabaseSession();
            if (refreshed) {
              activeSession = refreshed;
            }
          } catch (refreshError) {
            if (isDefinitiveAuthRejection(refreshError)) {
              throw refreshError;
            }
            // Erreur réseau transitoire : on conserve la session existante sans déconnecter.
          }
        }

        if (seq !== hydrationSeqRef.current) return;

        // Si l'utilisateur est déjà hydraté et récemment vérifié, on met simplement à jour la session.
        if (!options?.forceProfileCheck && recentlyVerified && profileRef.current) {
          applyAuthenticatedState(activeSession, profileRef.current);
          return;
        }

        const staffProfile = await resolveStaffProfile(activeSession.user);
        if (seq !== hydrationSeqRef.current) return;

        if (!staffProfile) {
          removeCachedStaffProfile(activeSession.user.id);
          removeSafeStorageItem(LAST_ROUTE_STORAGE_KEY);
          clearAuthState();
          setIsUnauthorizedAccount(true);
          await signOutStaff().catch(() => undefined);
          if (seq !== hydrationSeqRef.current) return;
          setAuthError(
            'Accès refusé : ce compte n’est pas enregistré dans le personnel Cayo Nexus. Contactez un SUPER_ADMIN.',
          );
          return;
        }

        lastProfileVerifiedAtRef.current = Date.now();
        applyAuthenticatedState(activeSession, staffProfile);
      } catch (error) {
        if (seq !== hydrationSeqRef.current) return;

        const hasValidFallback =
          profileRef.current !== null && profileRef.current.uid === nextSession.user.id;

        if (isDefinitiveAuthRejection(error) || !hasValidFallback) {
          clearAuthState({ forgetCachedProfile: isDefinitiveAuthRejection(error) });
          setAuthError(formatSupabaseAuthError(error));
        }
        // Si c'est une erreur réseau passagère et qu'on a déjà le profil en cache/état,
        // on laisse l'utilisateur travailler sur sa page sans déconnexion ni redirection.
      } finally {
        if (seq === hydrationSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [applyAuthenticatedState, clearAuthState],
  );

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthError(getSupabaseConfigError());
      setLoading(false);
      return;
    }

    let mounted = true;

    const bootstrapSession = async () => {
      try {
        const currentSession = await getCurrentSupabaseSession();
        if (!mounted) return;
        bootstrapCompletedRef.current = true;
        await hydrateFromSession(currentSession);
      } catch (error) {
        if (!mounted) return;
        bootstrapCompletedRef.current = true;
        if (isDefinitiveAuthRejection(error)) {
          clearAuthState();
          setAuthError(formatSupabaseAuthError(error));
        }
        setLoading(false);
      }
    };

    void bootstrapSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;

      if (event === 'SIGNED_OUT') {
        hydrationSeqRef.current += 1;
        removeSafeStorageItem(LAST_ROUTE_STORAGE_KEY);
        clearAuthState();
        setIsUnauthorizedAccount(false);
        setLoading(false);
        return;
      }

      if (event === 'INITIAL_SESSION') {
        if (!bootstrapCompletedRef.current && nextSession) {
          void hydrateFromSession(nextSession, { silent: true });
        }
        return;
      }

      if (event === 'TOKEN_REFRESHED') {
        void hydrateFromSession(nextSession, { silent: true });
        return;
      }

      if (event === 'SIGNED_IN') {
        // Supabase ré-émet SIGNED_IN lors d'un changement d'onglet ou reprise réseau :
        // si l'utilisateur est déjà connecté, on synchronise silencieusement sans démonter la page.
        const alreadyActiveSameUser =
          Boolean(nextSession?.user?.id) &&
          profileRef.current?.uid === nextSession?.user?.id;
        void hydrateFromSession(nextSession, { silent: alreadyActiveSameUser });
        return;
      }

      if (event === 'USER_UPDATED') {
        void hydrateFromSession(nextSession, { silent: true, forceProfileCheck: true });
      }
    });

    const handleOnline = () => {
      if (!mounted) return;
      const current = sessionRef.current;
      if (current && Date.now() - lastProfileVerifiedAtRef.current > PROFILE_REVALIDATE_INTERVAL_MS) {
        void hydrateFromSession(current, { silent: true, forceProfileCheck: true });
      }
    };

    window.addEventListener('online', handleOnline);

    return () => {
      mounted = false;
      subscription.unsubscribe();
      window.removeEventListener('online', handleOnline);
    };
  }, [clearAuthState, hydrateFromSession]);

  const loginWithGoogle = useCallback(async () => {
    setAuthError(null);
    setIsUnauthorizedAccount(false);
    try {
      await signInStaffWithGoogle();
    } catch (error) {
      setAuthError(formatSupabaseAuthError(error));
      throw error;
    }
  }, []);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      setAuthError(null);
      setIsUnauthorizedAccount(false);
      try {
        const signedInSession = await signInStaffWithEmail(email, password);
        await hydrateFromSession(signedInSession, { forceProfileCheck: true });
      } catch (error) {
        setAuthError(formatSupabaseAuthError(error));
        throw error;
      }
    },
    [hydrateFromSession],
  );

  const refreshSession = useCallback(async () => {
    try {
      const refreshed = await refreshSupabaseSession();
      await hydrateFromSession(refreshed, { silent: true, forceProfileCheck: true });
    } catch (error) {
      if (isDefinitiveAuthRejection(error)) {
        clearAuthState();
        setAuthError(formatSupabaseAuthError(error));
      }
    }
  }, [clearAuthState, hydrateFromSession]);

  const logout = useCallback(async () => {
    setAuthError(null);
    setIsUnauthorizedAccount(false);
    hydrationSeqRef.current += 1;
    removeSafeStorageItem(LAST_ROUTE_STORAGE_KEY);
    await signOutStaff().catch(() => undefined);
    clearAuthState();
    setLoading(false);
  }, [clearAuthState]);

  const clearError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        supabaseUser,
        session,
        serverSession,
        profile,
        loading,
        authError,
        isUnauthorizedAccount,
        googleAuthEnabled: false,
        loginWithGoogle,
        loginWithEmail,
        refreshSession,
        logout,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth doit être utilisé à l’intérieur de AuthProvider.');
  }
  return ctx;
}
