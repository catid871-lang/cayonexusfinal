import React from 'react';
import { PLACEHOLDER_CONTENT } from './animationConfig';

export interface FloatingWhatsAppButtonProps {
  href?: string;
  ariaLabel?: string;
}

/**
 * Couche 3 : bouton WhatsApp flottant, rond (~56 px), vert foncé (#0B8457),
 * toujours visible en bas à droite au-dessus de tout, sans animation propre.
 */
export const FloatingWhatsAppButton: React.FC<FloatingWhatsAppButtonProps> = ({
  href = PLACEHOLDER_CONTENT.whatsappUrl,
  ariaLabel = 'Contacter sur WhatsApp',
}) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    aria-label={ariaLabel}
    className="fixed bottom-4 right-4 z-50 flex h-14 w-14 items-center justify-center rounded-full border-2 border-white bg-[#0B8457] text-white shadow-[0_6px_18px_rgba(0,0,0,0.32)]"
  >
    <svg viewBox="0 0 32 32" fill="currentColor" className="h-7 w-7" aria-hidden="true">
      <path d="M16.02 3.2c-7.07 0-12.8 5.73-12.8 12.8 0 2.26.59 4.46 1.71 6.4L3.1 28.8l6.58-1.72c1.88 1.03 4 1.57 6.34 1.57 7.07 0 12.8-5.73 12.8-12.8S23.09 3.2 16.02 3.2zm0 23.3c-1.97 0-3.9-.53-5.58-1.53l-.4-.24-3.91 1.02 1.04-3.81-.26-.41a10.47 10.47 0 01-1.61-5.53c0-5.8 4.72-10.52 10.52-10.52 5.8 0 10.52 4.72 10.52 10.52 0 5.8-4.72 10.5-10.32 10.5zm5.77-7.88c-.32-.16-1.88-.93-2.17-1.03-.29-.11-.5-.16-.71.16-.21.32-.82 1.03-1 1.24-.19.21-.37.24-.69.08-.32-.16-1.34-.49-2.55-1.57-.94-.84-1.58-1.88-1.76-2.2-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.55.16-.19.21-.32.32-.53.11-.21.05-.4-.03-.55-.08-.16-.71-1.72-.98-2.35-.26-.62-.52-.54-.71-.55h-.61c-.21 0-.55.08-.84.4-.29.32-1.11 1.08-1.11 2.64 0 1.56 1.14 3.06 1.29 3.27.16.21 2.24 3.42 5.43 4.8.76.33 1.35.52 1.81.67.76.24 1.46.21 2.01.13.61-.09 1.88-.77 2.14-1.51.26-.74.26-1.38.18-1.51-.07-.14-.29-.22-.6-.38z" />
    </svg>
  </a>
);
