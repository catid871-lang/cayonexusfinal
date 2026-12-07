import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center gap-2 rounded-lg border border-[#E6E3EE] bg-white px-3 py-2 text-xs font-medium text-[#111115] hover:border-[#6B35C4] hover:text-[#6B35C4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="h-3.5 w-3.5" />
        Installer l’app
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-[#E6E3EE] bg-white px-3 py-2 text-xs font-medium text-[#111115] hover:border-[#6B35C4] hover:text-[#6B35C4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          Installer sur iOS
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-xl border border-[#E6E3EE] bg-white p-6">
              <div className="flex items-center justify-between gap-4">
                <h2 id="ios-install-title" className="text-base font-semibold text-[#111115]">
                  Installer Cayo Nexus sur iOS
                </h2>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Fermer"
                  className="p-1.5 text-[#5A5766] hover:text-[#111115] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-2 text-sm text-[#5A5766] list-decimal list-inside">
                <li>Touchez le bouton Partager dans la barre Safari.</li>
                <li>Sélectionnez « Sur l’écran d’accueil ».</li>
                <li>Confirmez l’ajout pour lancer Cayo Nexus en plein écran.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#6B35C4] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#5828A8] transition-colors cursor-pointer"
              >
                Compris
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
