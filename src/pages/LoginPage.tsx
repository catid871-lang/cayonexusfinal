import React, { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Info, Lock, Shield } from 'lucide-react';
import { motion } from 'motion/react';
import { BrandMark } from '../components/BrandMark';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { LAST_ROUTE_STORAGE_KEY, useAuth } from '../hooks/useAuth';
import { readSafeStorageItem } from '../lib/supabase/client';
import { staffLoginSchema } from '../schemas/auth.schema';
import { UserRole } from '../types/domain';

function getDefaultRouteForRole(role: UserRole): string {
  switch (role) {
    case UserRole.SUPER_ADMIN:
      return '/tableau-de-bord';
    case UserRole.EVENT_MANAGER:
      return '/evenements';
    case UserRole.GATEKEEPER:
      return '/smart-scan';
    default:
      return '/acces-refuse';
  }
}

function isSafeInternalRedirect(target?: string | null): target is string {
  if (!target || !target.startsWith('/') || target.startsWith('//')) return false;
  const pathname = target.split('?')[0].split('#')[0];
  return (
    pathname !== '/' &&
    pathname !== '/connexion' &&
    pathname !== '/acces-refuse' &&
    pathname !== '/compte-desactive'
  );
}

export const LoginPage: React.FC = () => {
  const location = useLocation();
  const {
    profile,
    loading,
    authError,
    googleAuthEnabled,
    loginWithGoogle,
    loginWithEmail,
    clearError,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!loading && profile) {
    if (profile.status === 'disabled') {
      return <Navigate to="/compte-desactive" replace />;
    }
    const fromState = (
      location.state as { from?: { pathname?: string; search?: string; hash?: string } } | null
    )?.from;
    const fromPath = fromState
      ? `${fromState.pathname ?? ''}${fromState.search ?? ''}${fromState.hash ?? ''}`
      : null;
    const savedLastRoute = readSafeStorageItem(LAST_ROUTE_STORAGE_KEY);
    const targetRoute = isSafeInternalRedirect(fromPath)
      ? fromPath
      : isSafeInternalRedirect(savedLastRoute)
        ? savedLastRoute
        : getDefaultRouteForRole(profile.role as UserRole);
    return <Navigate to={targetRoute} replace />;
  }

  const handleGoogleSignIn = async () => {
    if (!googleAuthEnabled) return;
    clearError();
    setValidationError(null);
    setSubmitting(true);
    try {
      await loginWithGoogle();
    } catch {
      // L'erreur est déjà gérée via authError dans useAuth
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setValidationError(null);

    const parsed = staffLoginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? 'Données de connexion invalides.';
      setValidationError(firstIssue);
      return;
    }

    setSubmitting(true);
    try {
      await loginWithEmail(parsed.data.email, parsed.data.password);
    } catch {
      // L'erreur est déjà gérée via authError dans useAuth
    } finally {
      setSubmitting(false);
    }
  };

  const displayedError = validationError ?? authError;

  return (
    <div className="min-h-screen bg-[#F8F7FA] flex flex-col justify-between">
      <header className="w-full border-b border-[#E6E3EE] bg-white px-4 sm:px-8 h-16 flex items-center justify-between gap-6">
        <BrandMark />
        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden sm:inline text-xs font-medium text-[#5A5766]">
            Studio d’administration · Agence
          </span>
          <PWAInstallButton />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-[#E6E3EE] bg-white overflow-hidden"
        >
          {/* Colonne gauche : Identité & Sécurité Agence */}
          <section className="lg:col-span-5 bg-[#111115] text-white p-7 sm:p-8 flex flex-col justify-between gap-8">
            <div>
              <p className="text-xs font-medium text-[#C4A8F5]">
                Modèle Agence · Accès Personnel
              </p>
              <h1 className="mt-3 text-2xl sm:text-3xl font-semibold tracking-tight text-balance">
                Studio d’administration Cayo Nexus
              </h1>
              <p className="mt-4 text-sm text-[#C7C4D1] leading-relaxed">
                Plateforme centralisée dédiée aux équipes Cayo Nexus pour orchestrer les
                événements clients, les invitations numériques et le contrôle d’accès.
              </p>
            </div>

            <div className="space-y-4 border-t border-white/15 pt-6 text-xs text-[#C7C4D1]">
              <div className="flex items-start gap-2.5">
                <Shield className="h-4 w-4 text-[#A782EC] shrink-0 mt-0.5" />
                <p>
                  Aucune inscription publique : les comptes du personnel sont créés et
                  administrés exclusivement par un Super Administrateur.
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <Lock className="h-4 w-4 text-[#A782EC] shrink-0 mt-0.5" />
                <p>
                  Sessions sécurisées via Supabase Auth et profils vérifiés dans la base
                  zéro-confiance (RLS).
                </p>
              </div>
            </div>
          </section>

          {/* Colonne droite : Authentification */}
          <section className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center">
            <div className="max-w-md w-full mx-auto">
              <h2 className="text-xl font-semibold text-[#111115]">
                Connexion du personnel
              </h2>
              <p className="mt-1.5 text-sm text-[#5A5766]">
                Identifiez-vous avec votre compte autorisé pour accéder à votre espace.
              </p>

              {displayedError && (
                <div className="mt-5">
                  <FeedbackBanner
                    variant="error"
                    message={displayedError}
                    onDismiss={() => {
                      setValidationError(null);
                      clearError();
                    }}
                  />
                </div>
              )}

              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => void handleGoogleSignIn()}
                  disabled={!googleAuthEnabled || submitting || loading}
                  aria-disabled={!googleAuthEnabled}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-3 rounded-lg bg-[#6B35C4] px-4 py-3 text-sm font-medium text-white hover:bg-[#5828A8] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-[#6B35C4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6B35C4] focus-visible:ring-offset-2"
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="currentColor"
                      d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                    />
                  </svg>
                  <span>
                    {googleAuthEnabled
                      ? 'Continuer avec Google'
                      : 'Continuer avec Google (temporairement désactivé)'}
                  </span>
                </button>
              </div>

              <div className="my-6 flex items-center gap-3">
                <div className="h-px flex-1 bg-[#E6E3EE]" />
                <span className="text-xs text-[#5A5766]">ou par e-mail professionnel</span>
                <div className="h-px flex-1 bg-[#E6E3EE]" />
              </div>

              <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="staff-email"
                    className="block text-xs font-medium text-[#111115] mb-1.5"
                  >
                    Adresse e-mail
                  </label>
                  <input
                    id="staff-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="prenom.nom@cayonexus.com"
                    className="w-full min-h-[44px] rounded-lg border border-[#E6E3EE] bg-white px-3.5 py-2.5 text-sm text-[#111115] placeholder:text-[#8E899B] focus:outline-none focus:border-[#6B35C4] focus:ring-2 focus:ring-[#6B35C4]/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="staff-password"
                    className="block text-xs font-medium text-[#111115] mb-1.5"
                  >
                    Mot de passe
                  </label>
                  <input
                    id="staff-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[44px] rounded-lg border border-[#E6E3EE] bg-white px-3.5 py-2.5 text-sm text-[#111115] placeholder:text-[#8E899B] focus:outline-none focus:border-[#6B35C4] focus:ring-2 focus:ring-[#6B35C4]/15"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || loading}
                  className="w-full min-h-[44px] rounded-lg bg-[#111115] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#26262F] transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111115] focus-visible:ring-offset-2"
                >
                  {submitting ? 'Vérification en cours...' : 'Se connecter'}
                </button>
              </form>

              <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#E6E3EE] bg-[#F8F7FA] p-3.5 text-xs text-[#5A5766] leading-relaxed">
                <Info className="h-4 w-4 text-[#6B35C4] shrink-0 mt-0.5" />
                <p>
                  Connectez-vous avec votre e-mail et mot de passe autorisés via Supabase Auth.
                  La connexion Google est temporairement désactivée le temps de sa configuration.
                </p>
              </div>
            </div>
          </section>
        </motion.div>
      </main>
    </div>
  );
};
