import React from 'react';

interface WhatsAppShareButtonProps {
  href: string;
  disabled?: boolean;
  disabledReason?: string;
  size?: 'md' | 'lg';
  ariaLabel?: string;
  title?: string;
}

const WhatsAppLogoIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 32 32"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M16.002 2.667C8.64 2.667 2.667 8.638 2.667 16c0 2.349.615 4.641 1.784 6.663L2.667 29.333l6.831-1.751A13.275 13.275 0 0 0 16.002 29.333C23.362 29.333 29.333 23.36 29.333 16c0-7.362-5.971-13.333-13.331-13.333Zm0 24.427c-2.069 0-4.098-.555-5.869-1.605l-.421-.25-4.054 1.039 1.081-3.952-.274-.436a11.05 11.05 0 0 1-1.696-5.89c0-6.113 4.974-11.088 11.091-11.088 6.115 0 11.087 4.975 11.087 11.088 0 6.114-4.972 11.094-11.087 11.094Zm6.082-8.308c-.333-.167-1.972-.973-2.278-1.084-.305-.111-.528-.167-.75.167-.222.334-.861 1.084-1.055 1.306-.195.223-.389.25-.722.083-.333-.166-1.407-.519-2.681-1.655-.991-.884-1.66-1.976-1.855-2.31-.194-.333-.021-.513.146-.68.15-.149.333-.389.5-.583.167-.195.222-.334.333-.556.111-.223.056-.417-.028-.584-.083-.167-.75-1.807-1.028-2.474-.271-.651-.546-.563-.75-.573-.194-.01-.416-.012-.639-.012s-.583.083-.889.417c-.305.334-1.167 1.14-1.167 2.78 0 1.64 1.195 3.225 1.361 3.448.167.222 2.35 3.588 5.694 5.032.796.344 1.417.549 1.901.703.799.254 1.526.218 2.1.132.641-.096 1.972-.806 2.25-1.584.278-.779.278-1.446.195-1.585-.084-.139-.306-.222-.639-.389Z" />
  </svg>
);

export const WhatsAppShareButton: React.FC<WhatsAppShareButtonProps> = ({
  href,
  disabled = false,
  disabledReason,
  size = 'md',
  ariaLabel = 'Envoyer sur WhatsApp',
  title = 'Envoyer sur WhatsApp',
}) => {
  const dimensions = size === 'lg' ? 'h-11 w-11' : 'h-10 w-10';
  const iconSize = size === 'lg' ? 'h-6 w-6' : 'h-5 w-5';

  if (disabled || !href) {
    return (
      <button
        type="button"
        disabled
        aria-label={ariaLabel}
        title={disabledReason || title}
        className={`inline-flex ${dimensions} shrink-0 items-center justify-center rounded-full bg-[#25D366]/40 text-white cursor-not-allowed`}
      >
        <WhatsAppLogoIcon className={iconSize} />
      </button>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={ariaLabel}
      title={title}
      className={`inline-flex ${dimensions} shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white shadow-sm transition-transform hover:scale-105 hover:bg-[#1EBE5D] active:scale-95`}
    >
      <WhatsAppLogoIcon className={iconSize} />
    </a>
  );
};
