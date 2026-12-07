import React from 'react';
import { Ban } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export const DisabledAccountPage: React.FC = () => {
  const { profile, logout } = useAuth();

  return (
    <div className="min-h-screen bg-[#F8F7FA] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border border-[#E6E3EE] bg-white p-8">
        <div className="flex items-center gap-3 text-[#DC2626]">
          <Ban className="h-6 w-6 shrink-0" />
          <h1 className="text-lg font-semibold text-[#111115]">Compte désactivé</h1>
        </div>
        <p className="mt-3 text-sm text-[#5A5766] leading-relaxed">
          Le compte <span className="font-medium text-[#111115]">{profile?.email}</span> a
          été suspendu par un Super Administrateur Cayo Nexus. Toutes les opérations de lecture
          et d’écriture sont bloquées.
        </p>
        <button
          type="button"
          onClick={() => void logout()}
          className="mt-6 w-full rounded-lg bg-[#111115] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#26262F] transition-colors cursor-pointer"
        >
          Fermer la session
        </button>
      </div>
    </div>
  );
};
