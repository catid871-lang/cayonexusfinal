import React, { useId } from 'react';

/**
 * Ornement filigrane : fines volutes, cœur au centre et deux petits points aux extrémités.
 */
export const FiligreeHeartOrnament: React.FC<{
  color?: string;
  width?: number;
  className?: string;
}> = ({ color = '#FFFFFF', width = 220, className = '' }) => (
  <svg
    width={width}
    height={Math.round((width * 34) / 260)}
    viewBox="0 0 260 34"
    fill="none"
    className={`max-w-full h-auto ${className}`}
    aria-hidden="true"
  >
    <circle cx="8" cy="20" r="2.6" fill={color} />
    <circle cx="252" cy="20" r="2.6" fill={color} />

    {/* Tiges horizontales + volutes symétriques */}
    <path
      d="M10.6 20H64C72 20 76 15.5 76.8 11C77.8 6.2 83 4.8 87 6.8C91 8.8 92 14 89.2 17.4C86.6 20.6 81.8 20.2 80.6 16.8C79.6 14 82 11.5 84.8 12.4"
      stroke={color}
      strokeWidth="1.4"
      strokeLinecap="round"
    />
    <path
      d="M249.4 20H196C188 20 184 15.5 183.2 11C182.2 6.2 177 4.8 173 6.8C169 8.8 168 14 170.8 17.4C173.4 20.6 178.2 20.2 179.4 16.8C180.4 14 178 11.5 175.2 12.4"
      stroke={color}
      strokeWidth="1.4"
      strokeLinecap="round"
    />

    {/* Courbes ondulées reliées au cœur central */}
    <path
      d="M62 20C78 20 86 25.5 103 25.5C116 25.5 123 21 130 14.5"
      stroke={color}
      strokeWidth="1.4"
      strokeLinecap="round"
    />
    <path
      d="M198 20C182 20 174 25.5 157 25.5C144 25.5 137 21 130 14.5"
      stroke={color}
      strokeWidth="1.4"
      strokeLinecap="round"
    />
    <path
      d="M130 22.8C130 22.8 120.5 16.5 120.5 10.6C120.5 7.4 123 5.2 125.8 5.2C127.8 5.2 129.2 6.4 130 8.2C130.8 6.4 132.2 5.2 134.2 5.2C137 5.2 139.5 7.4 139.5 10.6C139.5 16.5 130 22.8 130 22.8Z"
      stroke={color}
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Ornement avec deux cœurs entrelacés pour la carte Soirée.
 */
export const DoubleHeartOrnament: React.FC<{
  color?: string;
  width?: number;
}> = ({ color = '#111111', width = 230 }) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const maskId = `anim-hearts-${uid}`;
  const heartD =
    'M0 19 C-6.5 13 -20 3 -20 -8 C-20 -15 -14 -19 -8 -19 C-3.5 -19 -1 -16 0 -12 C1 -16 3.5 -19 8 -19 C14 -19 20 -15 20 -8 C20 3 6.5 13 0 19 Z';

  return (
    <svg
      width={width}
      height={Math.round((width * 52) / 360)}
      viewBox="0 0 360 52"
      fill="none"
      className="max-w-full h-auto mx-auto"
      aria-hidden="true"
    >
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse">
          <rect x="0" y="0" width="360" height="52" fill="white" />
          <g transform="translate(170,29) rotate(-10)">
            <path d={heartD} stroke="black" strokeWidth="5" fill="none" />
          </g>
        </mask>
      </defs>
      <polygon points="8,26.5 140,25 140,28" fill={color} opacity="0.88" />
      <polygon points="352,26.5 220,25 220,28" fill={color} opacity="0.88" />
      <g transform="translate(170,29) rotate(-10)">
        <path d={heartD} stroke={color} strokeWidth="2" fill="none" />
      </g>
      <g mask={`url(#${maskId})`}>
        <g transform="translate(191,24.5) rotate(10)">
          <path d={heartD} stroke={color} strokeWidth="2" fill="none" />
        </g>
      </g>
    </svg>
  );
};

export const ThinCircleClockIcon: React.FC = () => (
  <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <circle cx="24" cy="24" r="20" stroke="#1A1A1A" strokeWidth="1.4" />
    <circle cx="24" cy="24" r="17" stroke="#1A1A1A" strokeWidth="1.1" />
    <line x1="24" y1="24" x2="18" y2="18.5" stroke="#1A1A1A" strokeWidth="1.6" strokeLinecap="round" />
    <line x1="24" y1="24" x2="31" y2="18" stroke="#1A1A1A" strokeWidth="1.5" strokeLinecap="round" />
    <circle cx="24" cy="24" r="1.8" fill="#1A1A1A" />
  </svg>
);

export const ThinCirclePinIcon: React.FC = () => (
  <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <circle cx="24" cy="24" r="20" stroke="#1A1A1A" strokeWidth="1.4" />
    <ellipse cx="24" cy="34" rx="9" ry="2.6" stroke="#1A1A1A" strokeWidth="1.2" />
    <path
      d="M24 11C19.4 11 15.8 14.6 15.8 19.2C15.8 24.8 22.8 31.8 24 32.8C25.2 31.8 32.2 24.8 32.2 19.2C32.2 14.6 28.6 11 24 11Z"
      stroke="#1A1A1A"
      strokeWidth="1.5"
    />
    <circle cx="24" cy="19" r="3" stroke="#1A1A1A" strokeWidth="1.3" />
  </svg>
);

export const ThinCircleRoadIcon: React.FC = () => (
  <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <circle cx="24" cy="24" r="20" stroke="#1A1A1A" strokeWidth="1.4" />
    <path d="M16 36C19 29 24 25 26 19C27.2 15.5 25.5 13 23 11.5" stroke="#1A1A1A" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M27 36C29.5 30 33.5 26 34 20.5C34.4 16.5 31.5 13 28 11.2" stroke="#1A1A1A" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M21.5 35C24 29 28.5 25.5 29.8 20C30.4 17 28.5 14 25.5 11.8" stroke="#1A1A1A" strokeWidth="1.2" strokeDasharray="3 3" strokeLinecap="round" />
  </svg>
);

export const TwoGlassesOutlineIcon: React.FC = () => (
  <svg width="72" height="62" viewBox="0 0 84 72" fill="none" className="mx-auto" aria-hidden="true">
    <g transform="rotate(-12 31 42)">
      <path d="M20 12H38L36.8 29C36.2 35.2 33 38.5 29 38.5C25 38.5 21.8 35.2 21.2 29L20 12Z" stroke="#1A1A1A" strokeWidth="1.8" strokeLinejoin="round" />
      <line x1="29" y1="38.5" x2="29" y2="59" stroke="#1A1A1A" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M20 59.5C24.5 58 33.5 58 38 59.5" stroke="#1A1A1A" strokeWidth="1.8" strokeLinecap="round" />
    </g>
    <g transform="rotate(12 53 42)">
      <path d="M46 12H64L62.8 29C62.2 35.2 59 38.5 55 38.5C51 38.5 47.8 35.2 47.2 29L46 12Z" stroke="#1A1A1A" strokeWidth="1.8" strokeLinejoin="round" />
      <line x1="55" y1="38.5" x2="55" y2="59" stroke="#1A1A1A" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M46 59.5C50.5 58 59.5 58 64 59.5" stroke="#1A1A1A" strokeWidth="1.8" strokeLinecap="round" />
    </g>
  </svg>
);

/**
 * QR code vectoriel factice en placeholder (remplaçable par un composant QR dynamique).
 */
export const PlaceholderQrSvg: React.FC<{ size?: number }> = ({ size = 104 }) => (
  <svg width={size} height={size} viewBox="0 0 21 21" className="mx-auto block bg-white p-1.5" aria-label="QR code placeholder">
    <rect width="21" height="21" fill="#FFFFFF" />
    <g fill="#1F1652">
      <rect x="1" y="1" width="5" height="5" fill="none" stroke="#1F1652" strokeWidth="1" />
      <rect x="2.5" y="2.5" width="2" height="2" />
      <rect x="15" y="1" width="5" height="5" fill="none" stroke="#1F1652" strokeWidth="1" />
      <rect x="16.5" y="2.5" width="2" height="2" />
      <rect x="1" y="15" width="5" height="5" fill="none" stroke="#1F1652" strokeWidth="1" />
      <rect x="2.5" y="16.5" width="2" height="2" />
      <rect x="8" y="2" width="1.5" height="1.5" />
      <rect x="11" y="2" width="1.5" height="1.5" />
      <rect x="9" y="5" width="1.5" height="1.5" />
      <rect x="12" y="6" width="1.5" height="1.5" />
      <rect x="2" y="9" width="1.5" height="1.5" />
      <rect x="5" y="10" width="1.5" height="1.5" />
      <rect x="8" y="9" width="2" height="2" />
      <rect x="12" y="10" width="1.5" height="1.5" />
      <rect x="16" y="9" width="2" height="1.5" />
      <rect x="9" y="13" width="1.5" height="1.5" />
      <rect x="13" y="13" width="2" height="2" />
      <rect x="17" y="14" width="1.5" height="1.5" />
      <rect x="9" y="17" width="2" height="1.5" />
      <rect x="14" y="18" width="1.5" height="1.5" />
      <rect x="17" y="17" width="2" height="2" />
    </g>
  </svg>
);
