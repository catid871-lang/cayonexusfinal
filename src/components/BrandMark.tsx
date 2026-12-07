import React from 'react';

interface BrandMarkProps {
  compact?: boolean;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ compact = false }) => {
  return (
    <div className="flex items-center gap-3 shrink-0">
      <div
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#6B35C4] text-white"
        aria-hidden="true"
      >
        <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none">
          <path
            d="M20.5 10.5C19.1 9.2 17.2 8.5 15.1 8.5C10.9 8.5 7.5 11.9 7.5 16C7.5 20.1 10.9 23.5 15.1 23.5C17.2 23.5 19.2 22.7 20.6 21.4"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M17.5 16H24.5"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <circle cx="24.5" cy="16" r="1.8" fill="currentColor" />
        </svg>
      </div>
      {!compact && (
        <span className="font-semibold tracking-tight text-[#111115] text-base whitespace-nowrap shrink-0">
          Cayo Nexus
        </span>
      )}
    </div>
  );
};
