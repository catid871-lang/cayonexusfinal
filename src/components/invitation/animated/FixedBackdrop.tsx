import React, { useEffect } from 'react';
import { PLACEHOLDER_CONTENT } from './animationConfig';

export interface FixedBackdropProps {
  /** URL de la photo B (couple assis, tons beige/brun chaud) affichée en fond fixe */
  photoBUrl?: string;
  /** URL optionnelle de la photo A à précharger pour éviter tout clignotement */
  preloadPhotoAUrl?: string;
}

/**
 * Couche 0 : fond fixe plein écran (position fixed, cover, centré).
 * Reste totalement immobile pendant le scroll tandis que les cartes passent par-dessus.
 * Précharge Photo A et Photo B dès le montage.
 */
export const FixedBackdrop: React.FC<FixedBackdropProps> = ({
  photoBUrl = PLACEHOLDER_CONTENT.photoBUrl,
  preloadPhotoAUrl = PLACEHOLDER_CONTENT.photoAUrl,
}) => {
  useEffect(() => {
    const urls = [photoBUrl, preloadPhotoAUrl].filter(Boolean);
    const preloaded: HTMLImageElement[] = urls.map((src) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      return img;
    });
    return () => {
      preloaded.length = 0;
    };
  }, [photoBUrl, preloadPhotoAUrl]);

  return (
    <div
      className="fixed inset-0 z-0 pointer-events-none bg-cover bg-center bg-no-repeat"
      style={{
        backgroundImage: `url("${photoBUrl}")`,
        transform: 'translateZ(0)',
      }}
      aria-hidden="true"
    />
  );
};
