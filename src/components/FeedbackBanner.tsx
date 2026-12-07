import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type FeedbackVariant = 'success' | 'error' | 'info';

interface FeedbackBannerProps {
  variant: FeedbackVariant;
  message: string;
  onDismiss?: () => void;
}

const VARIANT_STYLES: Record<
  FeedbackVariant,
  { container: string; icon: React.ReactNode }
> = {
  success: {
    container: 'border-[#16A34A]/25 bg-[#F0FDF4] text-[#166534]',
    icon: <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0 mt-0.5" />,
  },
  error: {
    container: 'border-[#DC2626]/25 bg-[#FEF2F2] text-[#991B1B]',
    icon: <AlertCircle className="h-4 w-4 text-[#DC2626] shrink-0 mt-0.5" />,
  },
  info: {
    container: 'border-[#6B35C4]/25 bg-[#F3EEFC] text-[#4E2396]',
    icon: <Info className="h-4 w-4 text-[#6B35C4] shrink-0 mt-0.5" />,
  },
};

export const FeedbackBanner: React.FC<FeedbackBannerProps> = ({
  variant,
  message,
  onDismiss,
}) => {
  const style = VARIANT_STYLES[variant];

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-xs leading-relaxed ${style.container}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        {style.icon}
        <span className="break-words">{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Fermer le message"
          className="p-0.5 opacity-70 hover:opacity-100 transition-opacity shrink-0 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
};
