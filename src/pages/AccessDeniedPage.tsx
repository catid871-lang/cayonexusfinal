import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { ROLE_LABELS, UserRole } from '../types/domain';

export const AccessDeniedPage: React.FC = () => {
  const { profile, logout } = useAuth();

  const homePath =
    profile?.role === UserRole.GATEKEEPER
      ? '/smart-scan'
      : profile?.role === UserRole.EVENT_MANAGER
        ? '/evenements'
        : '/tableau-de-bord';

  return (
    <div className="min-h-screen bg-[#F8F7FA] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border border-[#E6E3EE] bg-white p-8">
        <div className="flex items-center gap-3 text-[#DC2626]">
          <ShieldAlert className="h-6 w-6 shrink-0" />
          <h1 className="text-lg font-semibold text-[#111115]">Accès non autorisé</h1>
        </div>
        <p className="mt-3 text-sm text-[#5A5766] leading-relaxed">
          Votre rôle actuel (
          <span className="font-medium text-[#111115]">
            {profile ? ROLE_LABELS[profile.role as UserRole] : 'Non attribué'}
          </span>
          ) ne dispose pas des permissions requises pour consulter cette page.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {profile && (
            <Link
              to={homePath}
              className="inline-flex items-center justify-center rounded-lg bg-[#6B35C4] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#5828A8] transition-colors whitespace-nowrap"
            >
              Retour à mon espace
            </Link>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center justify-center rounded-lg border border-[#E6E3EE] bg-white px-4 py-2.5 text-sm font-medium text-[#111115] hover:bg-[#F8F7FA] transition-colors whitespace-nowrap cursor-pointer"
          >
            Se déconnecter
          </button>
        </div>
      </div>
    </div>
  );
};
