import React from 'react';

interface StatCardProps {
  label: string;
  value: number | string;
  helperText: string;
  loading?: boolean;
  icon: React.ReactNode;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  helperText,
  loading = false,
  icon,
}) => {
  return (
    <div className="rounded-xl border border-[#E6E3EE] bg-white p-5 flex flex-col justify-between gap-4 transition-colors hover:border-[#D5CEE3]">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-[#3F3C4A]">{label}</span>
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFC] text-[#6B35C4]"
          aria-hidden="true"
        >
          {icon}
        </span>
      </div>

      <div>
        {loading ? (
          <div className="space-y-2" aria-label="Chargement">
            <div className="h-9 w-20 rounded-md bg-[#F3EEFC]" />
            <div className="h-3.5 w-40 rounded bg-[#F8F7FA]" />
          </div>
        ) : (
          <>
            <p className="text-3xl font-semibold tracking-tight text-[#111115] tabular-nums">
              {value}
            </p>
            <p className="mt-1.5 text-xs text-[#5A5766] leading-relaxed">{helperText}</p>
          </>
        )}
      </div>
    </div>
  );
};
