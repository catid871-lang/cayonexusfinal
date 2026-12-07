import React, { useSyncExternalStore } from 'react';
import { RefreshCw, X } from 'lucide-react';
import {
  applyPwaUpdate,
  dismissPwaUpdate,
  getPwaUpdateSnapshot,
  subscribePwaUpdate,
} from '../lib/pwaUpdate';

export const PWAUpdateBanner: React.FC = () => {
  const { needRefresh, updating, dismissed } = useSyncExternalStore(
    subscribePwaUpdate,
    getPwaUpdateSnapshot,
    getPwaUpdateSnapshot,
  );

  if (!needRefresh || dismissed) {
    return null;
  }

  return (
    <div
      role="alert"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 w-[min(360px,calc(100vw-2rem))] rounded-xl border border-[#6B35C4] bg-white p-4 shadow-xl"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[#111115]">
            Nouvelle version disponible
          </p>
          <p className="text-[11px] leading-relaxed text-[#5A5766]">
            Une mise à jour de Cayo Nexus est prête. Actualisez pour charger la dernière interface.
          </p>
        </div>
        <button
          type="button"
          onClick={dismissPwaUpdate}
          disabled={updating}
          aria-label="Fermer la notification de mise à jour"
          className="rounded-lg p-1 text-[#5A5766] hover:bg-[#F8F7FA] hover:text-[#111115] cursor-pointer disabled:opacity-50"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="mt-3 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={dismissPwaUpdate}
          disabled={updating}
          className="rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs font-medium text-[#5A5766] hover:text-[#111115] cursor-pointer disabled:opacity-50"
        >
          Plus tard
        </button>
        <button
          type="button"
          onClick={() => void applyPwaUpdate()}
          disabled={updating}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#6B35C4] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#5828A8] cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${updating ? 'animate-spin' : ''}`} />
          <span>{updating ? 'Mise à jour...' : 'Actualiser'}</span>
        </button>
      </div>
    </div>
  );
};
