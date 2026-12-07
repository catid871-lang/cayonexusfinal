import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LAST_ROUTE_STORAGE_KEY, useAuth } from '../hooks/useAuth';
import { readSafeStorageItem } from '../lib/supabase/client';
import { AppShell } from '../layouts/AppShell';
import { AccessDeniedPage } from '../pages/AccessDeniedPage';
import { ClientsPage } from '../pages/ClientsPage';
import { DashboardPage } from '../pages/DashboardPage';
import { DisabledAccountPage } from '../pages/DisabledAccountPage';
import { DrinksPage } from '../pages/DrinksPage';
import { EventsPage } from '../pages/EventsPage';
import { GuestbookPage } from '../pages/GuestbookPage';
import { GuestsPage } from '../pages/GuestsPage';
import { InvitationsPage } from '../pages/InvitationsPage';
import { LoginPage } from '../pages/LoginPage';
import { ProgramPage } from '../pages/ProgramPage';
import { AnimatedInvitationScreen } from '../components/invitation/animated';
import { PublicInvitationPage } from '../pages/PublicInvitationPage';
import { SettingsPage } from '../pages/SettingsPage';
import { SmartScanPage } from '../pages/SmartScanPage';
import { TablesPage } from '../pages/TablesPage';
import { TeamPage } from '../pages/TeamPage';
import { UserRole } from '../types/domain';
import { ProtectedRoute } from './ProtectedRoute';
import { isPublicInvitationPathname } from './publicRoutes';

export { isPublicInvitationPathname };

const MANAGER_ALLOWED_PREFIXES = [
  '/tableau-de-bord',
  '/evenements',
  '/clients',
  '/invitations',
  '/invites',
  '/tables',
  '/programme',
  '/boissons',
  '/livre-dor',
  '/parametres',
];

function isRouteAllowedForRole(path: string | null, role: UserRole): path is string {
  if (!path || !path.startsWith('/') || path.startsWith('//')) return false;
  const pathname = path.split('?')[0].split('#')[0];
  if (role === UserRole.SUPER_ADMIN) {
    return (
      MANAGER_ALLOWED_PREFIXES.includes(pathname) ||
      pathname === '/smart-scan' ||
      pathname === '/equipe'
    );
  }
  if (role === UserRole.EVENT_MANAGER) {
    return MANAGER_ALLOWED_PREFIXES.includes(pathname) || pathname === '/smart-scan';
  }
  if (role === UserRole.GATEKEEPER) {
    return pathname === '/smart-scan';
  }
  return false;
}

const RootRedirect: React.FC = () => {
  const { profile, loading } = useAuth();

  if (loading && !profile) {
    return (
      <div className="min-h-screen bg-[#F8F7FA] flex items-center justify-center p-6">
        <div className="rounded-xl border border-[#E6E3EE] bg-white px-6 py-5 text-sm text-[#5A5766]">
          Chargement du portail Cayo Nexus...
        </div>
      </div>
    );
  }

  if (!profile) {
    return <Navigate to="/connexion" replace />;
  }
  if (profile.status === 'disabled') {
    return <Navigate to="/compte-desactive" replace />;
  }

  const lastRoute = readSafeStorageItem(LAST_ROUTE_STORAGE_KEY);
  const role = profile.role as UserRole;
  if (isRouteAllowedForRole(lastRoute, role)) {
    return <Navigate to={lastRoute} replace />;
  }

  if (role === UserRole.SUPER_ADMIN || role === UserRole.EVENT_MANAGER) {
    return <Navigate to="/tableau-de-bord" replace />;
  }
  if (role === UserRole.GATEKEEPER) {
    return <Navigate to="/smart-scan" replace />;
  }
  return <Navigate to="/acces-refuse" replace />;
};

export const AppRouter: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<RootRedirect />} />
        <Route path="/connexion" element={<LoginPage />} />
        <Route path="/acces-refuse" element={<AccessDeniedPage />} />
        <Route path="/compte-desactive" element={<DisabledAccountPage />} />

        {/* Routes d'invitation numérique publiques (accès anonyme sans authentification) */}
        <Route path="/i/:token" element={<PublicInvitationPage />} />
        <Route path="/i/:token/*" element={<PublicInvitationPage />} />
        <Route path="/invite/:token" element={<PublicInvitationPage />} />
        <Route path="/invite/:token/*" element={<PublicInvitationPage />} />
        <Route path="/invitation/:slug" element={<PublicInvitationPage />} />
        <Route path="/invitation/:slug/*" element={<PublicInvitationPage />} />
        <Route path="/animation-demo" element={<AnimatedInvitationScreen />} />

        {/* Alias privés protégés (authentification et rôle staff obligatoires) */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={[UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER]}>
              <Navigate to="/tableau-de-bord" replace />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/*"
          element={
            <ProtectedRoute allowedRoles={[UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER]}>
              <Navigate to="/tableau-de-bord" replace />
            </ProtectedRoute>
          }
        />
        <Route
          path="/acces-prive"
          element={
            <ProtectedRoute allowedRoles={[UserRole.SUPER_ADMIN]}>
              <Navigate to="/equipe" replace />
            </ProtectedRoute>
          }
        />
        <Route
          path="/acces-prive/*"
          element={
            <ProtectedRoute allowedRoles={[UserRole.SUPER_ADMIN]}>
              <Navigate to="/equipe" replace />
            </ProtectedRoute>
          }
        />
        <Route
          path="/scanner"
          element={
            <ProtectedRoute
              allowedRoles={[UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER, UserRole.GATEKEEPER]}
            >
              <Navigate to="/smart-scan" replace />
            </ProtectedRoute>
          }
        />
        <Route
          path="/scanner/*"
          element={
            <ProtectedRoute
              allowedRoles={[UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER, UserRole.GATEKEEPER]}
            >
              <Navigate to="/smart-scan" replace />
            </ProtectedRoute>
          }
        />

        <Route
          path="/tableau-de-bord"
          element={
            <ProtectedRoute allowedRoles={[UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER]}>
              <AppShell>
                <DashboardPage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path="/evenements"
          element={
            <ProtectedRoute allowedRoles={[UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER]}>
              <AppShell>
                <EventsPage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path="/clients"
          element={
            <ProtectedRoute allowedRoles={[UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER]}>
              <AppShell>
                <ClientsPage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path="/invitations"
          element={
            <ProtectedRoute allowedRoles={[UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER]}>
              <AppShell>
                <InvitationsPage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path="/invites"
          element={
            <ProtectedRoute allowedRoles={[UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER]}>
              <AppShell>
                <GuestsPage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path="/tables"
          element={
            <ProtectedRoute allowedRoles={[UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER]}>
              <AppShell>
                <TablesPage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path="/programme"
          element={
            <ProtectedRoute allowedRoles={[UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER]}>
              <AppShell>
                <ProgramPage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path="/boissons"
          element={
            <ProtectedRoute allowedRoles={[UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER]}>
              <AppShell>
                <DrinksPage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path="/livre-dor"
          element={
            <ProtectedRoute allowedRoles={[UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER]}>
              <AppShell>
                <GuestbookPage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path="/smart-scan"
          element={
            <ProtectedRoute
              allowedRoles={[UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER, UserRole.GATEKEEPER]}
            >
              <AppShell>
                <SmartScanPage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path="/equipe"
          element={
            <ProtectedRoute allowedRoles={[UserRole.SUPER_ADMIN]}>
              <AppShell>
                <TeamPage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route
          path="/parametres"
          element={
            <ProtectedRoute allowedRoles={[UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER]}>
              <AppShell>
                <SettingsPage />
              </AppShell>
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
};

