import React, { useId, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Download } from 'lucide-react';

const CALLIGRAPHIC_RIBBON_A =
  'M153.5 29.0L153.8 29.4L154.3 30.1L154.9 30.9L155.6 31.8L156.4 32.7L157.2 33.6L158.1 34.4L159.0 35.0L160.0 35.5L161.1 36.0L162.2 36.3L163.4 36.6L164.6 36.9L165.8 37.0L167.0 37.0L168.3 36.9L169.5 36.6L170.7 36.2L171.9 35.7L173.2 35.1L174.4 34.4L175.5 33.6L176.5 32.8L177.4 31.8L178.1 30.7L178.7 29.5L179.2 28.2L179.5 26.9L179.8 25.5L179.8 24.1L179.7 22.6L179.4 21.2L178.9 19.8L178.2 18.4L177.3 17.0L176.3 15.6L175.2 14.2L173.9 13.0L172.5 11.9L171.0 11.0L169.4 10.3L167.7 9.7L165.9 9.2L164.0 8.9L162.1 8.7L160.2 8.7L158.3 8.8L156.4 9.1L154.6 9.6L152.9 10.3L151.1 11.1L149.4 12.1L147.8 13.2L146.2 14.5L144.7 15.9L143.4 17.4L142.2 19.1L141.1 21.0L140.1 23.0L139.2 25.1L138.5 27.2L137.9 29.4L137.4 31.6L137.1 33.7L137.0 35.9L137.0 38.0L137.1 40.2L137.4 42.4L137.8 44.6L138.4 46.7L139.3 48.8L140.4 50.7L141.7 52.5L143.2 54.2L144.8 55.7L146.7 57.1L148.6 58.3L150.6 59.5L152.7 60.5L154.9 61.3L157.2 62.0L159.6 62.6L162.0 63.1L164.6 63.4L167.2 63.7L169.9 63.7L172.6 63.7L175.3 63.5L178.0 63.1L180.8 62.7L183.6 62.0L186.4 61.3L189.2 60.4L192.1 59.5L195.0 58.4L198.1 57.3L201.2 56.0L204.5 54.6L207.8 53.0L211.1 51.4L214.5 49.7L217.8 48.1L221.0 46.5L224.2 45.0L227.3 43.6L230.4 42.2L233.5 40.7L236.6 39.3L239.5 38.0L242.4 36.8L245.2 35.7L247.8 34.8L250.4 34.0L252.8 33.4L255.2 32.8L257.5 32.4L259.7 32.1L261.8 31.8L264.0 31.6L266.0 31.5L268.1 31.6L270.0 31.7L272.0 31.9L273.9 32.1L275.8 32.5L277.6 32.9L279.5 33.4L281.2 33.9L282.9 34.5L284.5 35.1L286.0 35.8L287.5 36.5L289.0 37.3L290.5 38.2L291.9 39.1L293.3 40.1L294.7 41.0L296.0 42.1L297.3 43.2L298.5 44.3L299.8 45.5L301.0 46.7L302.2 48.0L303.4 49.4L304.7 50.9L306.0 52.6L307.4 54.4L308.7 56.3L310.0 58.2L311.1 59.8L312.1 61.2L312.8 62.2L313.6 61.8L313.0 60.7L312.2 59.2L311.3 57.4L310.2 55.4L309.1 53.4L307.9 51.3L306.8 49.4L305.6 47.6L304.5 46.1L303.3 44.6L302.2 43.2L300.9 41.9L299.7 40.6L298.4 39.3L297.1 38.1L295.7 36.9L294.2 35.8L292.8 34.7L291.3 33.7L289.7 32.7L288.1 31.7L286.4 30.8L284.6 30.0L282.8 29.3L280.9 28.6L279.0 28.0L277.0 27.5L274.9 27.0L272.8 26.6L270.5 26.3L268.3 26.1L266.0 26.1L263.6 26.1L261.3 26.3L258.9 26.6L256.5 27.0L254.0 27.4L251.5 28.0L248.9 28.8L246.2 29.6L243.3 30.6L240.4 31.7L237.4 32.9L234.3 34.3L231.2 35.7L228.1 37.1L225.0 38.5L221.8 40.0L218.6 41.4L215.3 43.0L212.0 44.6L208.6 46.2L205.3 47.8L202.1 49.2L198.9 50.5L195.9 51.7L193.0 52.7L190.2 53.6L187.4 54.5L184.7 55.2L182.1 55.8L179.6 56.3L177.1 56.7L174.7 56.9L172.3 57.1L169.9 57.1L167.6 57.0L165.3 56.8L163.1 56.5L161.0 56.1L159.0 55.7L157.1 55.1L155.3 54.4L153.6 53.6L151.9 52.7L150.3 51.8L148.9 50.7L147.6 49.6L146.5 48.4L145.6 47.3L144.9 46.0L144.3 44.6L143.7 43.0L143.3 41.3L143.0 39.6L142.9 37.8L142.8 36.0L142.9 34.3L143.1 32.5L143.4 30.7L143.9 28.8L144.4 27.0L145.1 25.2L145.9 23.5L146.7 21.9L147.6 20.6L148.6 19.4L149.7 18.3L150.9 17.3L152.2 16.4L153.5 15.5L154.9 14.9L156.2 14.3L157.6 13.9L158.9 13.6L160.4 13.5L161.9 13.5L163.5 13.6L165.0 13.8L166.5 14.1L167.8 14.5L169.0 15.0L170.0 15.6L171.0 16.3L172.1 17.3L173.0 18.3L173.9 19.4L174.6 20.5L175.2 21.5L175.6 22.4L175.9 23.3L176.0 24.2L176.0 25.2L175.9 26.2L175.7 27.2L175.4 28.2L175.0 29.1L174.6 29.8L174.1 30.5L173.4 31.2L172.6 31.9L171.7 32.6L170.7 33.2L169.7 33.7L168.7 34.1L167.7 34.3L166.8 34.5L165.9 34.6L164.8 34.6L163.8 34.5L162.8 34.3L161.8 34.0L160.8 33.7L160.0 33.4L159.2 32.9L158.4 32.3L157.6 31.6L156.8 30.7L156.1 29.9L155.5 29.2L155.0 28.5L154.5 28.0Z';

const CALLIGRAPHIC_RIBBON_B =
  'M313.6 61.9L313.5 60.6L313.3 58.8L313.0 56.8L312.8 54.4L312.5 52.0L312.2 49.5L311.9 47.0L311.6 44.7L311.4 42.5L311.0 40.2L310.7 37.8L310.4 35.5L310.1 33.2L309.9 30.9L309.6 28.8L309.4 26.8L309.3 24.9L309.2 23.1L309.1 21.4L309.0 19.8L309.0 18.2L309.0 16.8L309.1 15.4L309.2 14.2L309.3 13.1L309.5 12.1L309.7 11.1L309.9 10.3L310.2 9.6L310.4 9.0L310.7 8.4L311.0 8.0L311.3 7.6L311.6 7.3L312.0 7.1L312.3 6.9L312.7 6.8L313.1 6.7L313.4 6.7L313.7 6.7L314.1 6.8L314.5 6.9L315.0 7.2L315.6 7.5L316.1 7.9L316.6 8.3L316.9 8.7L317.2 9.0L317.4 9.4L317.5 9.8L317.6 10.3L317.7 10.8L317.7 11.5L317.7 12.2L317.7 12.9L317.7 13.7L317.6 14.5L317.6 15.3L317.5 16.1L317.3 17.0L317.1 17.8L316.9 18.7L316.6 19.5L316.2 20.4L315.7 21.3L315.1 22.3L314.5 23.3L313.8 24.2L313.1 25.3L312.2 26.3L311.3 27.3L310.3 28.3L309.3 29.3L308.1 30.3L306.9 31.3L305.6 32.3L304.2 33.4L302.8 34.4L301.2 35.4L299.7 36.4L298.0 37.5L296.3 38.5L294.4 39.5L292.6 40.5L290.6 41.5L288.6 42.5L286.5 43.5L284.4 44.5L282.2 45.5L280.0 46.5L277.6 47.5L275.3 48.4L272.8 49.4L270.4 50.3L268.0 51.2L265.6 52.1L263.3 52.9L260.9 53.7L258.4 54.5L256.0 55.3L253.6 56.0L251.3 56.7L249.0 57.4L246.8 58.0L244.6 58.6L242.3 59.2L239.9 59.7L237.7 60.3L235.6 60.7L233.7 61.2L232.1 61.5L230.9 61.8L231.1 62.6L232.3 62.4L233.9 62.1L235.8 61.8L237.9 61.4L240.2 61.0L242.6 60.6L244.9 60.1L247.2 59.6L249.5 59.1L251.8 58.5L254.2 57.9L256.6 57.2L259.0 56.5L261.5 55.8L264.0 55.1L266.4 54.3L268.8 53.5L271.3 52.6L273.7 51.8L276.2 50.9L278.6 49.9L281.0 49.0L283.3 48.0L285.6 47.1L287.7 46.1L289.9 45.2L291.9 44.2L293.9 43.2L295.9 42.2L297.8 41.2L299.6 40.2L301.3 39.2L303.0 38.1L304.6 37.1L306.1 36.0L307.6 35.0L309.0 33.9L310.3 32.9L311.5 31.8L312.7 30.7L313.8 29.6L314.8 28.5L315.8 27.4L316.6 26.3L317.4 25.2L318.2 24.2L318.8 23.1L319.4 22.0L319.9 20.9L320.4 19.8L320.7 18.8L321.0 17.7L321.2 16.7L321.3 15.7L321.4 14.8L321.5 13.9L321.6 13.1L321.6 12.2L321.6 11.3L321.5 10.4L321.4 9.6L321.2 8.7L320.9 7.8L320.4 7.0L319.9 6.2L319.2 5.5L318.5 4.9L317.7 4.3L316.9 3.8L316.0 3.4L315.1 3.1L314.3 2.9L313.4 2.9L312.5 2.9L311.7 3.1L310.9 3.4L310.0 3.8L309.3 4.3L308.6 4.9L308.0 5.6L307.4 6.4L307.0 7.2L306.6 8.1L306.2 9.1L305.9 10.2L305.6 11.3L305.4 12.5L305.2 13.8L305.1 15.2L305.1 16.7L305.0 18.2L305.1 19.9L305.1 21.6L305.2 23.4L305.4 25.2L305.6 27.2L305.8 29.2L306.1 31.4L306.4 33.7L306.7 36.0L307.1 38.4L307.5 40.7L307.9 43.0L308.4 45.3L308.9 47.6L309.5 50.0L310.1 52.4L310.8 54.8L311.4 57.1L312.0 59.1L312.4 60.8L312.8 62.1Z';

const DOUBLE_HEART_PATH =
  'M0 21 C-7 14.5 -22 3.5 -22 -8.5 C-22 -16.5 -15.2 -21 -8.5 -21 C-3.8 -21 -1 -17.5 0 -13.5 C1 -17.5 3.8 -21 8.5 -21 C15.2 -21 22 -16.5 22 -8.5 C22 3.5 7 14.5 0 21 Z';

const CalligraphicOrnamentSvg: React.FC<{
  color: string;
  width: number;
}> = ({ color, width }) => (
  <svg
    width={width}
    height={Math.round((width * 68) / 640)}
    viewBox="0 0 640 68"
    fill="none"
    className="max-w-full h-auto"
  >
    <g fill={color}>
      <circle cx="11" cy="45" r="2.6" />
      <circle cx="22.5" cy="45" r="5.6" />
      <circle cx="33.5" cy="45" r="3.4" />
      <rect x="36" y="43.9" width="104.5" height="2.2" />
      <path d={CALLIGRAPHIC_RIBBON_A} />
      <path d={CALLIGRAPHIC_RIBBON_B} />
    </g>
    <g fill={color} transform="translate(640,0) scale(-1,1)">
      <circle cx="11" cy="45" r="2.6" />
      <circle cx="22.5" cy="45" r="5.6" />
      <circle cx="33.5" cy="45" r="3.4" />
      <rect x="36" y="43.9" width="104.5" height="2.2" />
      <path d={CALLIGRAPHIC_RIBBON_A} />
      <path d={CALLIGRAPHIC_RIBBON_B} />
    </g>
  </svg>
);

export const CalligraphicLoopDivider: React.FC<{
  color?: string;
  withHeart?: boolean;
  className?: string;
}> = ({ color = '#111111', withHeart = false, className = 'my-2.5' }) => {
  const rawId = useId();
  const maskId = `cayo-hearts-mask-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  if (withHeart) {
    return (
      <div className={`flex items-center justify-center w-full mx-auto ${className}`} aria-hidden="true">
        <svg
          width="256"
          height="35"
          viewBox="0 0 420 58"
          fill="none"
          className="max-w-full h-auto"
        >
          <defs>
            <mask id={maskId} maskUnits="userSpaceOnUse">
              <rect x="0" y="0" width="420" height="58" fill="white" />
              <g transform="translate(210,29) scale(0.88) translate(-210,-29) translate(198,33) rotate(-9)">
                <path
                  d={DOUBLE_HEART_PATH}
                  stroke="black"
                  strokeWidth="5.4"
                  strokeLinejoin="miter"
                  strokeMiterlimit={6}
                  fill="none"
                />
              </g>
            </mask>
          </defs>

          {/* Tapered needle wedges left & right */}
          <polygon points="8,29.5 166,27.8 166,31.2" fill={color} opacity="0.88" />
          <polygon points="412,29.5 254,27.8 254,31.2" fill={color} opacity="0.88" />

          {/* Two intertwined tilted hearts with clean transparent crossing gap */}
          <g transform="translate(210,29) scale(0.88) translate(-210,-29)" opacity="0.9">
            <g transform="translate(198,33) rotate(-9)">
              <path
                d={DOUBLE_HEART_PATH}
                stroke={color}
                strokeWidth="2.1"
                strokeLinejoin="miter"
                strokeMiterlimit={6}
                fill="none"
              />
            </g>
            <g mask={`url(#${maskId})`}>
              <g transform="translate(221,27.5) rotate(10)">
                <path
                  d={DOUBLE_HEART_PATH}
                  stroke={color}
                  strokeWidth="2.1"
                  strokeLinejoin="miter"
                  strokeMiterlimit={6}
                  fill="none"
                />
              </g>
            </g>
          </g>
        </svg>
      </div>
    );
  }

  return (
    <div className={`flex items-center justify-center w-full mx-auto ${className}`} aria-hidden="true">
      <CalligraphicOrnamentSvg color={color} width={254} />
    </div>
  );
};

export const CoverCalligraphicDivider: React.FC<{
  color?: string;
  className?: string;
  width?: number;
  align?: 'center' | 'right';
}> = ({ color = '#FFFFFF', className = 'my-2', width = 248, align = 'center' }) => (
  <div
    className={`flex items-center ${
      align === 'right' ? 'justify-end ml-auto mr-0' : 'justify-center mx-auto'
    } ${className}`}
    aria-hidden="true"
  >
    <CalligraphicOrnamentSvg color={color} width={width} />
  </div>
);

export const HeartDotDivider: React.FC<{ color?: string }> = ({ color = '#111111' }) => (
  <CalligraphicLoopDivider color={color} withHeart />
);

export type OrnamentVariant = 'heart_dots' | 'floral_line' | 'minimal_gold' | 'geometric_crest';

export const StationeryDivider: React.FC<{
  style?: OrnamentVariant;
  color?: string;
  accentColor?: string;
  withHeart?: boolean;
}> = ({ style = 'heart_dots', color = '#111111', accentColor = '#D6A954', withHeart = false }) => {
  if (style === 'minimal_gold') {
    return (
      <div className="flex items-center justify-center gap-3 my-3.5 w-full max-w-[230px] mx-auto" aria-hidden="true">
        <span className="h-[1px] flex-1" style={{ backgroundColor: accentColor }} />
        <span
          className="h-2 w-2 rotate-45 border"
          style={{ borderColor: accentColor, backgroundColor: 'transparent' }}
        />
        <span className="h-[1px] flex-1" style={{ backgroundColor: accentColor }} />
      </div>
    );
  }

  if (style === 'floral_line') {
    return (
      <div className="flex items-center justify-center gap-3 my-3.5 w-full max-w-[250px] mx-auto" aria-hidden="true">
        <span className="h-[1px] flex-1 opacity-60" style={{ backgroundColor: color }} />
        <svg width="34" height="18" viewBox="0 0 36 18" fill="none" className="shrink-0">
          <path
            d="M18 15C18 15 14 10.5 14 6.8C14 4.5 15.8 3 18 3C20.2 3 22 4.5 22 6.8C22 10.5 18 15 18 15Z"
            stroke={accentColor}
            strokeWidth="1.4"
          />
          <path d="M14 10C10.5 10.5 7.5 9 5.5 6.5C8.5 6 11.5 7.2 14 10Z" stroke={color} strokeWidth="1.2" />
          <path d="M22 10C25.5 10.5 28.5 9 30.5 6.5C27.5 6 24.5 7.2 22 10Z" stroke={color} strokeWidth="1.2" />
        </svg>
        <span className="h-[1px] flex-1 opacity-60" style={{ backgroundColor: color }} />
      </div>
    );
  }

  if (style === 'geometric_crest') {
    return (
      <div className="flex items-center justify-center gap-2.5 my-3.5 w-full max-w-[240px] mx-auto" aria-hidden="true">
        <span className="h-[1px] flex-1" style={{ backgroundColor: color }} />
        <svg width="26" height="18" viewBox="0 0 26 18" fill="none" className="shrink-0">
          <path d="M13 1.5L22 9L13 16.5L4 9L13 1.5Z" stroke={accentColor} strokeWidth="1.4" />
          <circle cx="13" cy="9" r="2.2" fill={color} />
        </svg>
        <span className="h-[1px] flex-1" style={{ backgroundColor: color }} />
      </div>
    );
  }

  return <CalligraphicLoopDivider color={color} withHeart={withHeart} />;
};

/* Section 3 Exact Fine-line Circular Programme Icons (matched to Screenshot_20261125-133537) */
export const ClockCircleIllustration: React.FC<{ color?: string; size?: number }> = ({
  color = '#141724',
  size = 54,
}) => {
  const ticks = Array.from({ length: 12 }, (_, idx) => {
    const angle = (idx * 30 - 90) * (Math.PI / 180);
    const isCardinal = idx % 3 === 0;
    const rOuter = 16.4;
    const rInner = isCardinal ? 12.6 : 13.8;
    return {
      x1: 24 + Math.cos(angle) * rInner,
      y1: 24 + Math.sin(angle) * rInner,
      x2: 24 + Math.cos(angle) * rOuter,
      y2: 24 + Math.sin(angle) * rOuter,
      isCardinal,
    };
  });

  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className="mx-auto" aria-hidden="true">
      {/* Double concentric outer rings */}
      <circle cx="24" cy="24" r="21.5" stroke={color} strokeWidth="1.5" />
      <circle cx="24" cy="24" r="18.6" stroke={color} strokeWidth="1.5" />
      {/* 12 dial tick marks */}
      {ticks.map((t, idx) => (
        <line
          key={`tick_${idx}`}
          x1={t.x1}
          y1={t.y1}
          x2={t.x2}
          y2={t.y2}
          stroke={color}
          strokeWidth={t.isCardinal ? '1.5' : '1.15'}
          strokeLinecap="round"
        />
      ))}
      {/* Hands at ~10:10 */}
      <line x1="24" y1="24" x2="18.5" y2="19.2" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <line x1="24" y1="24" x2="31.5" y2="18.4" stroke={color} strokeWidth="1.65" strokeLinecap="round" />
      <circle cx="24" cy="24" r="2" fill={color} />
    </svg>
  );
};

export const MapAddressCircleIllustration: React.FC<{ color?: string; size?: number }> = ({
  color = '#141724',
  size = 54,
}) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className="mx-auto" aria-hidden="true">
    {/* Outer thin circle */}
    <circle cx="24" cy="24" r="21.2" stroke={color} strokeWidth="1.45" />
    {/* Elliptical ring at base of pin */}
    <ellipse cx="24" cy="34.2" rx="10.2" ry="3" stroke={color} strokeWidth="1.35" />
    {/* Solid filled location pin with hollow center hole */}
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M24 10.2C18.9 10.2 14.8 14.3 14.8 19.4C14.8 25.4 22.3 32.7 23.4 33.7C23.75 34.05 24.25 34.05 24.6 33.7C25.7 32.7 33.2 25.4 33.2 19.4C33.2 14.3 29.1 10.2 24 10.2ZM24 23C21.85 23 20.1 21.25 20.1 19.1C20.1 16.95 21.85 15.2 24 15.2C26.15 15.2 27.9 16.95 27.9 19.1C27.9 21.25 26.15 23 24 23Z"
      fill={color}
    />
  </svg>
);

export const PinReferenceCircleIllustration: React.FC<{ color?: string; size?: number }> = ({
  color = '#141724',
  size = 54,
}) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className="mx-auto" aria-hidden="true">
    {/* Outer circle */}
    <circle cx="24" cy="24" r="21.2" stroke={color} strokeWidth="1.45" />
    <clipPath id="cayo-road-circle-clip">
      <circle cx="24" cy="24" r="19.6" />
    </clipPath>
    <g clipPath="url(#cayo-road-circle-clip)">
      {/* Directional signpost on the left */}
      <rect x="13.2" y="13.5" width="1.9" height="19.5" rx="0.8" fill={color} />
      {/* Top sign pointing right */}
      <path d="M9.5 16.2H18.8L21 18L18.8 19.8H9.5V16.2Z" fill={color} />
      {/* Bottom sign pointing left */}
      <path d="M18.2 21.2H10.2L8 23L10.2 24.8H18.2V21.2Z" fill={color} />

      {/* Winding perspective road filled solid with white center dashes */}
      <path
        d="M11.5 42.5C15.5 34.5 23.5 30.2 26.2 24.5C28.4 19.8 25.5 14.5 21 11.2H24.6C30.8 15 34.8 20.4 33.5 26.5C32 33.4 25.5 37.8 24.2 42.5H11.5Z"
        fill={color}
      />
      {/* Left & right thin outer road curb lines */}
      <path
        d="M9.2 42.2C13.6 33.8 22.1 29.6 24.7 24.2C26.7 20 24.4 15.1 19.8 11.5"
        stroke={color}
        strokeWidth="0.95"
        strokeLinecap="round"
      />
      <path
        d="M26.6 42.2C27.8 37.8 33.8 33.5 35.3 26.8C36.6 20.8 32.5 15 26.4 11.2"
        stroke={color}
        strokeWidth="0.95"
        strokeLinecap="round"
      />
      {/* Dashed white center line along the road */}
      <path
        d="M17.8 41.2C21.2 34.8 27.6 30.8 29.4 25.2C30.9 20.5 28.4 15.8 23.4 12"
        stroke="#FFFFFF"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeDasharray="3.2 2.8"
      />
    </g>
  </svg>
);

/* Section 5 Fine-line Two Clinking Glasses */
export const TwoGlassesIllustration: React.FC<{ color?: string }> = ({ color = '#111111' }) => {
  const rawId = useId();
  const maskId = `cayo-glasses-mask-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <svg width="78" height="72" viewBox="0 0 88 82" fill="none" className="mx-auto" aria-hidden="true">
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse">
          <rect x="0" y="0" width="88" height="82" fill="white" />
          <g transform="rotate(4 36 46)">
            <path
              d="M25.5 14H46.5L45.4 31C44.7 39 40.8 43.2 36 43.2C31.2 43.2 27.3 39 26.6 31L25.5 14Z"
              fill="black"
              stroke="black"
              strokeWidth="4.2"
              strokeLinejoin="round"
            />
            <ellipse cx="36" cy="65" rx="9.5" ry="2.7" fill="black" stroke="black" strokeWidth="3.6" />
          </g>
        </mask>
      </defs>

      {/* Verre arrière droit incliné vers la gauche */}
      <g mask={`url(#${maskId})`}>
        <g transform="rotate(15 53 45)">
          <path
            d="M42.5 13H63.5L62.4 30C61.7 38 57.8 42.2 53 42.2C48.2 42.2 44.3 38 43.6 30L42.5 13Z"
            stroke={color}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="53" y1="42.5" x2="53" y2="62.5" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
          <ellipse cx="53" cy="65" rx="9.2" ry="2.6" stroke={color} strokeWidth="2.4" />
        </g>
      </g>

      {/* Verre avant gauche quasi droit */}
      <g transform="rotate(4 36 46)">
        <path
          d="M25.5 14H46.5L45.4 31C44.7 39 40.8 43.2 36 43.2C31.2 43.2 27.3 39 26.6 31L25.5 14Z"
          stroke={color}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line x1="36" y1="43.5" x2="36" y2="62.5" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
        <ellipse cx="36" cy="65" rx="9.5" ry="2.7" stroke={color} strokeWidth="2.4" />
      </g>
    </svg>
  );
};

/* Section 6 Clean Open Book (matching 00:07 minimal outline) */
export const OpenBookIllustration: React.FC<{ color?: string }> = ({ color = '#111111' }) => (
  <svg width="82" height="58" viewBox="0 0 84 62" fill="none" className="mx-auto" aria-hidden="true">
    <path
      d="M7 16V49C7 49 23.5 45.5 42 52C60.5 45.5 77 49 77 49V16"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M42 18C34 11.5 20.5 11.5 11 15V45C20.5 41.5 34 41.5 42 48C50 41.5 63.5 41.5 73 45V15C63.5 11.5 50 11.5 42 18Z"
      stroke={color}
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <line x1="42" y1="18" x2="42" y2="51.5" stroke={color} strokeWidth="2" strokeLinecap="round" />
  </svg>
);

/* Section 7 Fine-line Wrapped Gift Box with Bow */
export const WrappedGiftIllustration: React.FC<{ color?: string }> = ({ color = '#111111' }) => (
  <svg width="72" height="72" viewBox="0 0 76 76" fill="none" className="mx-auto" aria-hidden="true">
    <path
      d="M38 23C32.5 13.5 20 10.5 17.5 16.5C15 22.5 26 24 38 23Z"
      stroke={color}
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    <path
      d="M38 23C43.5 13.5 56 10.5 58.5 16.5C61 22.5 50 24 38 23Z"
      stroke={color}
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    <circle cx="38" cy="23" r="2.7" stroke={color} strokeWidth="1.7" fill="none" />
    <rect x="13" y="25" width="50" height="11" rx="1.5" stroke={color} strokeWidth="1.9" />
    <rect x="17" y="36" width="42" height="29" rx="1.4" stroke={color} strokeWidth="1.9" />
    <line x1="35" y1="25" x2="35" y2="65" stroke={color} strokeWidth="1.6" />
    <line x1="41" y1="25" x2="41" y2="65" stroke={color} strokeWidth="1.6" />
  </svg>
);

/* Section 8 Botanical Floral Heart Wreath framing bold brush "Merci" */
export const FloralHeartMerciIllustration: React.FC<{
  accentGold?: string;
  inkColor?: string;
  compact?: boolean;
}> = ({ accentGold = '#C4A058', inkColor = '#222222', compact = false }) => {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const merciTextColor = inkColor === '#111111' ? '#222222' : inkColor;

  return (
    <div
      className={`relative mx-auto flex items-center justify-center select-none ${
        compact
          ? 'w-[248px] h-[196px]'
          : 'w-[254px] sm:w-[274px] h-[200px] sm:h-[218px]'
      }`}
    >
      <svg
        viewBox="0 0 320 260"
        fill="none"
        className="w-full h-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`copperA-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#9A6B50" />
            <stop offset="50%" stopColor="#C99A79" />
            <stop offset="100%" stopColor="#85583F" />
          </linearGradient>
          <linearGradient id={`leafDark-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#465A24" />
            <stop offset="100%" stopColor="#6D8039" />
          </linearGradient>
          <linearGradient id={`leafLight-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#6E8238" />
            <stop offset="100%" stopColor="#94A458" />
          </linearGradient>
          <radialGradient id={`petalCream-${uid}`} cx="45%" cy="40%" r="60%">
            <stop offset="0%" stopColor="#FFFDF8" />
            <stop offset="62%" stopColor="#FAF0D7" />
            <stop offset="100%" stopColor="#E4CC93" />
          </radialGradient>
        </defs>

        {/* Anneau cœur multi-brins cuivre / bronze strié (visible en haut à gauche et en bas) */}
        <path
          d="M160 236C160 236 52 168 52 94C52 55 81 30 114 30C138 30 153 44 160 58C167 44 182 30 206 30C239 30 268 55 268 94C268 168 160 236 160 236Z"
          stroke={`url(#copperA-${uid})`}
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M160 230C160 230 57 165 57 95C57 59 84 35 115 35C137 35 152 48 160 62C168 48 183 35 205 35C236 35 263 59 263 95C263 165 160 230 160 230Z"
          stroke="#B88766"
          strokeWidth="1.5"
          strokeLinecap="round"
          opacity="0.9"
        />
        <path
          d="M160 224C160 224 62 162 62 96C62 63 87 40 116 40C136 40 151 52 160 66C169 52 184 40 204 40C233 40 258 63 258 96C258 162 160 224 160 224Z"
          stroke="#D7AE8D"
          strokeWidth="1.3"
          strokeLinecap="round"
          opacity="0.88"
        />
        <path
          d="M160 241C160 241 47 171 47 93C47 51 78 25 113 25C138 25 153 39 160 53C167 39 182 25 207 25C242 25 273 51 273 93C273 171 160 241 160 241Z"
          stroke="#966A4E"
          strokeWidth="1.3"
          strokeLinecap="round"
          opacity="0.78"
        />

        {/* Couronne botanique bas-gauche (feuillage pointu + fleurs crème/dorées) */}
        <g>
          {[
            { tx: 60, ty: 78, rot: -102, sc: 0.92, dark: true },
            { tx: 54, ty: 94, rot: -84, sc: 1.0, dark: false },
            { tx: 52, ty: 112, rot: -115, sc: 1.05, dark: true },
            { tx: 48, ty: 128, rot: -65, sc: 0.95, dark: false },
            { tx: 56, ty: 146, rot: -135, sc: 1.08, dark: true },
            { tx: 64, ty: 162, rot: -92, sc: 0.96, dark: false },
            { tx: 78, ty: 178, rot: -152, sc: 1.04, dark: true },
            { tx: 96, ty: 194, rot: -118, sc: 0.95, dark: false },
            { tx: 114, ty: 208, rot: -162, sc: 1.0, dark: true },
            { tx: 136, ty: 222, rot: -145, sc: 0.9, dark: false },
            { tx: 66, ty: 108, rot: -52, sc: 0.85, dark: true },
            { tx: 76, ty: 136, rot: -45, sc: 0.88, dark: false },
            { tx: 92, ty: 164, rot: -68, sc: 0.85, dark: true },
            { tx: 118, ty: 188, rot: -82, sc: 0.84, dark: false },
            { tx: 146, ty: 208, rot: -110, sc: 0.82, dark: true },
          ].map((leaf, i) => (
            <g
              key={`bl_l_${i}`}
              transform={`translate(${leaf.tx} ${leaf.ty}) rotate(${leaf.rot}) scale(${leaf.sc})`}
            >
              <path
                d="M0 0C7 -6.5 21 -5.5 28 0C21 5.5 7 6.5 0 0Z"
                fill={leaf.dark ? `url(#leafDark-${uid})` : `url(#leafLight-${uid})`}
                stroke="#37461C"
                strokeWidth="0.65"
              />
              <path d="M2 0H23" stroke="#C5CE8E" strokeWidth="0.65" opacity="0.7" />
            </g>
          ))}

          {/* Fleurs multi-pétales bas-gauche */}
          {[
            { cx: 70, cy: 148, r: 16, rot: 12 },
            { cx: 98, cy: 184, r: 20, rot: -18 },
            { cx: 136, cy: 210, r: 14, rot: 25 },
          ].map((fl, idx) => (
            <g key={`bl_f_${idx}`} transform={`translate(${fl.cx} ${fl.cy}) rotate(${fl.rot})`}>
              {[0, 60, 120, 180, 240, 300].map((a) => (
                <ellipse
                  key={`op_${a}`}
                  cx={Math.cos((a * Math.PI) / 180) * (fl.r * 0.56)}
                  cy={Math.sin((a * Math.PI) / 180) * (fl.r * 0.56)}
                  rx={fl.r * 0.55}
                  ry={fl.r * 0.36}
                  transform={`rotate(${a} ${Math.cos((a * Math.PI) / 180) * (fl.r * 0.56)} ${Math.sin((a * Math.PI) / 180) * (fl.r * 0.56)})`}
                  fill={`url(#petalCream-${uid})`}
                  stroke="#D8C089"
                  strokeWidth="0.7"
                />
              ))}
              {[30, 102, 174, 246, 318].map((a) => (
                <ellipse
                  key={`ip_${a}`}
                  cx={Math.cos((a * Math.PI) / 180) * (fl.r * 0.34)}
                  cy={Math.sin((a * Math.PI) / 180) * (fl.r * 0.34)}
                  rx={fl.r * 0.36}
                  ry={fl.r * 0.25}
                  transform={`rotate(${a} ${Math.cos((a * Math.PI) / 180) * (fl.r * 0.34)} ${Math.sin((a * Math.PI) / 180) * (fl.r * 0.34)})`}
                  fill="#FFFDF8"
                  stroke="#DFCA99"
                  strokeWidth="0.6"
                />
              ))}
              <circle cx="0" cy="0" r={fl.r * 0.22} fill="#E4B84D" />
              <circle cx="-1.5" cy="-1.5" r={fl.r * 0.08} fill="#8C6223" />
              <circle cx="1.8" cy="1.2" r={fl.r * 0.07} fill="#8C6223" />
            </g>
          ))}

          {/* Petits boutons crème */}
          <circle cx="62" cy="122" r="4.5" fill="#FBF2D8" stroke="#D4BC82" strokeWidth="0.7" />
          <circle cx="152" cy="222" r="4" fill="#FBF2D8" stroke="#D4BC82" strokeWidth="0.7" />
        </g>

        {/* Couronne botanique côté droit */}
        <g>
          {[
            { tx: 194, ty: 38, rot: -24, sc: 0.9, dark: true },
            { tx: 214, ty: 36, rot: 12, sc: 0.98, dark: false },
            { tx: 234, ty: 44, rot: 35, sc: 1.05, dark: true },
            { tx: 252, ty: 60, rot: 58, sc: 1.08, dark: false },
            { tx: 266, ty: 82, rot: 80, sc: 1.02, dark: true },
            { tx: 272, ty: 108, rot: 104, sc: 1.06, dark: false },
            { tx: 266, ty: 134, rot: 126, sc: 1.04, dark: true },
            { tx: 254, ty: 158, rot: 142, sc: 0.98, dark: false },
            { tx: 236, ty: 180, rot: 155, sc: 0.94, dark: true },
            { tx: 214, ty: 198, rot: 162, sc: 0.9, dark: false },
            { tx: 224, ty: 58, rot: 68, sc: 0.85, dark: true },
            { tx: 236, ty: 94, rot: 128, sc: 0.86, dark: false },
            { tx: 234, ty: 126, rot: 152, sc: 0.85, dark: true },
            { tx: 218, ty: 160, rot: 168, sc: 0.84, dark: false },
            { tx: 196, ty: 188, rot: 186, sc: 0.82, dark: true },
          ].map((leaf, i) => (
            <g
              key={`br_l_${i}`}
              transform={`translate(${leaf.tx} ${leaf.ty}) rotate(${leaf.rot}) scale(${leaf.sc})`}
            >
              <path
                d="M0 0C7 -6.5 21 -5.5 28 0C21 5.5 7 6.5 0 0Z"
                fill={leaf.dark ? `url(#leafDark-${uid})` : `url(#leafLight-${uid})`}
                stroke="#37461C"
                strokeWidth="0.65"
              />
              <path d="M2 0H23" stroke="#C5CE8E" strokeWidth="0.65" opacity="0.7" />
            </g>
          ))}

          {/* Fleurs multi-pétales côté droit */}
          {[
            { cx: 242, cy: 84, r: 19, rot: 15 },
            { cx: 250, cy: 124, r: 17, rot: -10 },
            { cx: 222, cy: 166, r: 15, rot: 30 },
          ].map((fl, idx) => (
            <g key={`br_f_${idx}`} transform={`translate(${fl.cx} ${fl.cy}) rotate(${fl.rot})`}>
              {[0, 60, 120, 180, 240, 300].map((a) => (
                <ellipse
                  key={`op_${a}`}
                  cx={Math.cos((a * Math.PI) / 180) * (fl.r * 0.56)}
                  cy={Math.sin((a * Math.PI) / 180) * (fl.r * 0.56)}
                  rx={fl.r * 0.55}
                  ry={fl.r * 0.36}
                  transform={`rotate(${a} ${Math.cos((a * Math.PI) / 180) * (fl.r * 0.56)} ${Math.sin((a * Math.PI) / 180) * (fl.r * 0.56)})`}
                  fill={`url(#petalCream-${uid})`}
                  stroke="#D8C089"
                  strokeWidth="0.7"
                />
              ))}
              {[30, 102, 174, 246, 318].map((a) => (
                <ellipse
                  key={`ip_${a}`}
                  cx={Math.cos((a * Math.PI) / 180) * (fl.r * 0.34)}
                  cy={Math.sin((a * Math.PI) / 180) * (fl.r * 0.34)}
                  rx={fl.r * 0.36}
                  ry={fl.r * 0.25}
                  transform={`rotate(${a} ${Math.cos((a * Math.PI) / 180) * (fl.r * 0.34)} ${Math.sin((a * Math.PI) / 180) * (fl.r * 0.34)})`}
                  fill="#FFFDF8"
                  stroke="#DFCA99"
                  strokeWidth="0.6"
                />
              ))}
              <circle cx="0" cy="0" r={fl.r * 0.22} fill={accentGold} />
              <circle cx="-1.4" cy="-1.4" r={fl.r * 0.08} fill="#8C6223" />
              <circle cx="1.6" cy="1.2" r={fl.r * 0.07} fill="#8C6223" />
            </g>
          ))}

          <circle cx="222" cy="48" r="4.5" fill="#FBF2D8" stroke="#D4BC82" strokeWidth="0.7" />
          <circle cx="258" cy="144" r="4" fill="#FBF2D8" stroke="#D4BC82" strokeWidth="0.7" />
        </g>
      </svg>

      <div className="absolute inset-0 flex items-center justify-center pb-8 pointer-events-none">
        <span
          className={`${
            compact ? 'text-[37px]' : 'text-[38px] sm:text-[43px]'
          } leading-none font-normal -rotate-[2.5deg] drop-shadow-[0_1px_2px_rgba(255,255,255,0.5)]`}
          style={{ fontFamily: 'var(--font-invitation-merci)', color: merciTextColor }}
        >
          Merci
        </span>
      </div>
    </div>
  );
};

export const EmbossedRoseCornerSvg: React.FC<{ className?: string }> = ({ className = '' }) => {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

  return (
    <svg
      viewBox="0 0 150 150"
      fill="none"
      className={`pointer-events-none overflow-visible ${className}`}
      aria-hidden="true"
    >
      <defs>
        <filter id={`paperShadow-${uid}`} x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="2" dy="4" stdDeviation="3.2" floodColor="#B5B0AA" floodOpacity="0.55" />
        </filter>
        <linearGradient id={`whiteLeaf-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="65%" stopColor="#F2F0EE" />
          <stop offset="100%" stopColor="#E1DDD9" />
        </linearGradient>
        <radialGradient id={`whiteRose-${uid}`} cx="38%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="72%" stopColor="#F3F1EF" />
          <stop offset="100%" stopColor="#DFDBD6" />
        </radialGradient>
      </defs>

      {/* Feuilles blanches sculptées en relief */}
      <g filter={`url(#paperShadow-${uid})`}>
        <path d="M46 42C30 22 18 12 4 8C14 26 26 38 46 42Z" fill={`url(#whiteLeaf-${uid})`} stroke="#E6E2DE" strokeWidth="0.6" />
        <path d="M56 36C52 18 58 6 68 -2C68 14 64 26 56 36Z" fill={`url(#whiteLeaf-${uid})`} stroke="#E6E2DE" strokeWidth="0.6" />
        <path d="M68 38C82 22 98 16 116 14C100 28 84 36 68 38Z" fill={`url(#whiteLeaf-${uid})`} stroke="#E6E2DE" strokeWidth="0.6" />
        <path d="M38 56C18 54 6 58 -6 66C10 68 24 64 38 56Z" fill={`url(#whiteLeaf-${uid})`} stroke="#E6E2DE" strokeWidth="0.6" />
        <path d="M42 68C28 82 22 98 20 116C34 102 40 86 42 68Z" fill={`url(#whiteLeaf-${uid})`} stroke="#E6E2DE" strokeWidth="0.6" />
        <path d="M74 48C92 46 108 50 124 58C106 60 90 56 74 48Z" fill={`url(#whiteLeaf-${uid})`} stroke="#E6E2DE" strokeWidth="0.6" />
      </g>

      {/* Brins fins & petites perles florales (type gypsophile) */}
      <g stroke="#E6E3DF" strokeWidth="1" opacity="0.9">
        <path d="M76 28Q98 14 126 10" fill="none" />
        <path d="M30 78Q14 102 12 128" fill="none" />
      </g>
      <g fill="#F8F7F5" stroke="#DFDBD6" strokeWidth="0.6">
        <circle cx="114" cy="12" r="2.6" />
        <circle cx="126" cy="10" r="2.2" />
        <circle cx="104" cy="20" r="2" />
        <circle cx="14" cy="116" r="2.5" />
        <circle cx="12" cy="128" r="2.1" />
        {/* Petit pétale détaché en relief */}
        <path d="M18 138C22 132 28 134 27 140C25 144 19 143 18 138Z" filter={`url(#paperShadow-${uid})`} />
      </g>

      {/* Rose blanche 3D en relief (pétales concentriques ombrés) */}
      <g filter={`url(#paperShadow-${uid})`} transform="translate(54 54)">
        {[0, 52, 104, 156, 208, 260, 312].map((a) => (
          <ellipse
            key={`rp1_${a}`}
            cx={Math.cos((a * Math.PI) / 180) * 19}
            cy={Math.sin((a * Math.PI) / 180) * 19}
            rx="17"
            ry="12.5"
            transform={`rotate(${a} ${Math.cos((a * Math.PI) / 180) * 19} ${Math.sin((a * Math.PI) / 180) * 19})`}
            fill={`url(#whiteRose-${uid})`}
            stroke="#ECE9E5"
            strokeWidth="0.45"
          />
        ))}
        {[24, 96, 168, 240, 312].map((a) => (
          <ellipse
            key={`rp2_${a}`}
            cx={Math.cos((a * Math.PI) / 180) * 11.5}
            cy={Math.sin((a * Math.PI) / 180) * 11.5}
            rx="12"
            ry="9"
            transform={`rotate(${a} ${Math.cos((a * Math.PI) / 180) * 11.5} ${Math.sin((a * Math.PI) / 180) * 11.5})`}
            fill="#FBF9F7"
            stroke="#E7E4E0"
            strokeWidth="0.45"
          />
        ))}
        <circle cx="0" cy="0" r="10" fill="#FFFFFF" stroke="#E4E0DC" strokeWidth="0.6" />
        <path
          d="M-6 0C-6 -5.5 6 -5.5 6 0C6 5 -4.5 5 -4 -1C-3.5 -3.5 3 -3 2.5 0.5"
          stroke="#DBD6D0"
          strokeWidth="1.1"
          strokeLinecap="round"
          fill="none"
        />
      </g>
    </svg>
  );
};

export const WhatsAppSvgIcon: React.FC<{ className?: string }> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 32 32" fill="currentColor" className={className} aria-hidden="true">
    <path d="M16.02 3.2c-7.07 0-12.8 5.73-12.8 12.8 0 2.26.59 4.46 1.71 6.4L3.1 28.8l6.58-1.72c1.88 1.03 4 1.57 6.34 1.57 7.07 0 12.8-5.73 12.8-12.8S23.09 3.2 16.02 3.2zm0 23.3c-1.97 0-3.9-.53-5.58-1.53l-.4-.24-3.91 1.02 1.04-3.81-.26-.41a10.47 10.47 0 01-1.61-5.53c0-5.8 4.72-10.52 10.52-10.52 5.8 0 10.52 4.72 10.52 10.52 0 5.8-4.72 10.5-10.32 10.5zm5.77-7.88c-.32-.16-1.88-.93-2.17-1.03-.29-.11-.5-.16-.71.16-.21.32-.82 1.03-1 1.24-.19.21-.37.24-.69.08-.32-.16-1.34-.49-2.55-1.57-.94-.84-1.58-1.88-1.76-2.2-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.55.16-.19.21-.32.32-.53.11-.21.05-.4-.03-.55-.08-.16-.71-1.72-.98-2.35-.26-.62-.52-.54-.71-.55h-.61c-.21 0-.55.08-.84.4-.29.32-1.11 1.08-1.11 2.64 0 1.56 1.14 3.06 1.29 3.27.16.21 2.24 3.42 5.43 4.8.76.33 1.35.52 1.81.67.76.24 1.46.21 2.01.13.61-.09 1.88-.77 2.14-1.51.26-.74.26-1.38.18-1.51-.07-.14-.29-.22-.6-.38z" />
  </svg>
);

interface DotQrCodeProps {
  payload: string;
  size?: number;
  dotColor?: string;
}

function isFinderZone(row: number, col: number, count: number): boolean {
  const inTopLeft = row < 7 && col < 7;
  const inTopRight = row < 7 && col >= count - 7;
  const inBottomLeft = row >= count - 7 && col < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

export const DotQrCodeSvg: React.FC<DotQrCodeProps> = ({
  payload,
  size = 220,
  dotColor = '#1F1652',
}) => {
  const matrix = useMemo(() => {
    const qr = QRCode.create(payload || 'CAYO-NEXUS', {
      errorCorrectionLevel: 'M',
    });
    const count = qr.modules.size;
    const data = qr.modules.data;
    const dots: Array<{ r: number; c: number }> = [];
    for (let r = 0; r < count; r += 1) {
      for (let c = 0; c < count; c += 1) {
        if (isFinderZone(r, c, count)) continue;
        if (data[r * count + c]) {
          dots.push({ r, c });
        }
      }
    }
    return { count, dots };
  }, [payload]);

  const { count, dots } = matrix;
  const viewSize = count + 2; // 1-module quiet zone on each side
  const offset = 1;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${viewSize} ${viewSize}`}
      role="img"
      aria-label="QR Code d'accès personnel"
      className="mx-auto block max-w-full h-auto"
    >
      <rect x={0} y={0} width={viewSize} height={viewSize} fill="#FFFFFF" rx={1} />
      {/* Repères arrondis signature */}
      {[
        { x: 0, y: 0 },
        { x: count - 7, y: 0 },
        { x: 0, y: count - 7 },
      ].map(({ x, y }) => (
        <g key={`finder_${x}_${y}`}>
          <rect
            x={x + offset + 0.5}
            y={y + offset + 0.5}
            width={6}
            height={6}
            rx={1.5}
            fill="none"
            stroke={dotColor}
            strokeWidth={1.05}
          />
          <circle cx={x + offset + 3.5} cy={y + offset + 3.5} r={1.6} fill={dotColor} />
        </g>
      ))}
      {dots.map(({ r, c }) => (
        <circle
          key={`d_${r}_${c}`}
          cx={c + offset + 0.5}
          cy={r + offset + 0.5}
          r={0.42}
          fill={dotColor}
        />
      ))}
    </svg>
  );
};

export async function downloadInvitationQrPassPng(input: {
  qrPayload: string;
  shortCode: string;
  guestName: string;
  eventTitle: string;
  tableName?: string;
  validatedEntries: number;
  maxEntries: number;
  accentGold?: string;
  inkColor?: string;
  cardBg?: string;
}): Promise<void> {
  const {
    qrPayload,
    shortCode,
    guestName,
    eventTitle,
    tableName,
    validatedEntries,
    maxEntries,
    accentGold = '#D6A954',
    inkColor = '#1F1652',
    cardBg = '#EAE1D6',
  } = input;

  const qr = QRCode.create(qrPayload, { errorCorrectionLevel: 'M' });
  const count = qr.modules.size;
  const data = qr.modules.data;

  const width = 760;
  const height = 980;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = cardBg;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#111111';
  ctx.font = '600 32px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(eventTitle.slice(0, 40), width / 2, 76);

  ctx.font = '600 22px sans-serif';
  ctx.fillStyle = '#4B3A2D';
  ctx.fillText(`PASS D'ACCÈS · ${guestName.slice(0, 34)}`, width / 2, 118);

  const qrBoxSize = 540;
  const qrX = (width - qrBoxSize) / 2;
  const qrY = 160;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = accentGold;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(qrX, qrY, qrBoxSize, qrBoxSize, 20);
  ctx.fill();
  ctx.stroke();

  const pad = 42;
  const cellSize = (qrBoxSize - pad * 2) / count;
  ctx.fillStyle = inkColor;

  for (let r = 0; r < count; r += 1) {
    for (let c = 0; c < count; c += 1) {
      if (isFinderZone(r, c, count)) continue;
      if (data[r * count + c]) {
        ctx.beginPath();
        ctx.arc(
          qrX + pad + (c + 0.5) * cellSize,
          qrY + pad + (r + 0.5) * cellSize,
          cellSize * 0.4,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  }

  const eyes = [
    { x: 0, y: 0 },
    { x: count - 7, y: 0 },
    { x: 0, y: count - 7 },
  ];
  eyes.forEach(({ x, y }) => {
    const ex = qrX + pad + x * cellSize;
    const ey = qrY + pad + y * cellSize;
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = cellSize * 0.95;
    ctx.beginPath();
    ctx.roundRect(
      ex + cellSize * 0.5,
      ey + cellSize * 0.5,
      cellSize * 6,
      cellSize * 6,
      cellSize * 1.5,
    );
    ctx.stroke();

    ctx.fillStyle = inkColor;
    ctx.beginPath();
    ctx.arc(ex + cellSize * 3.5, ey + cellSize * 3.5, cellSize * 1.55, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = '#111111';
  ctx.font = '700 32px Georgia, serif';
  ctx.fillText(
    tableName?.trim() ? `TABLE ${tableName.trim()}` : 'TABLE À ATTRIBUER',
    width / 2,
    765,
  );

  ctx.font = '600 24px monospace';
  ctx.fillStyle = '#4B3A2D';
  ctx.fillText(`CODE : ${shortCode}  ·  ${validatedEntries}/${maxEntries} ENTRÉE(S)`, width / 2, 825);

  ctx.font = '400 18px sans-serif';
  ctx.fillStyle = '#5B4A3E';
  ctx.fillText('Présentez ce pass à l’entrée · Cayo Nexus', width / 2, 910);

  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = `pass-cayo-${shortCode}.png`;
  a.click();
}

interface GoldFiligreePassProps {
  qrPayload: string;
  shortCode: string;
  guestName: string;
  eventTitle: string;
  tableName?: string;
  validatedEntries: number;
  maxEntries: number;
  status: 'active' | 'revoked' | 'used';
  accentGold?: string;
  darkButtonBg?: string;
  inkColor?: string;
  cardBg?: string;
  previewMode?: boolean;
}

export const GoldFiligreePass: React.FC<GoldFiligreePassProps> = ({
  qrPayload,
  shortCode,
  guestName,
  eventTitle,
  tableName,
  validatedEntries,
  maxEntries,
  status,
  accentGold = '#D6A954',
  darkButtonBg = '#F0C15A',
  inkColor = '#1F1652',
  cardBg = '#EAE1D6',
  previewMode = false,
}) => {
  const [downloading, setDownloading] = useState(false);

  const handleDownloadPass = async () => {
    if (previewMode) return;
    setDownloading(true);
    try {
      await downloadInvitationQrPassPng({
        qrPayload,
        shortCode,
        guestName,
        eventTitle,
        tableName,
        validatedEntries,
        maxEntries,
        accentGold,
        inkColor,
        cardBg,
      });
    } finally {
      setDownloading(false);
    }
  };

  const cleanTableLabel = tableName?.trim()
    ? `TABLE ${tableName.trim()}`
    : 'TABLE À attribuer';

  return (
    <div className="flex flex-col items-center">
      <div className="relative p-2">
        <div
          className="relative rounded-[14px] bg-white p-3.5 border-[1.5px] shadow-sm"
          style={{ borderColor: accentGold }}
        >
          <DotQrCodeSvg payload={qrPayload} size={215} dotColor={inkColor} />
        </div>
      </div>

      <p
        className="mt-3 text-[20px] font-bold tracking-wide text-center text-[#111111]"
        style={{ fontFamily: 'var(--font-invitation-heading)' }}
      >
        {cleanTableLabel}
      </p>

      <p className="mt-1 text-xs font-mono tabular-nums text-[#4B3A2D]">
        Code : {shortCode} · {validatedEntries}/{maxEntries} entrée{maxEntries > 1 ? 's' : ''}
        {status === 'revoked' ? ' · Révoquée' : status === 'used' ? ' · Utilisée' : ''}
      </p>

      <button
        type="button"
        onClick={() => void handleDownloadPass()}
        disabled={downloading || previewMode}
        className="mt-4 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-8 py-2.5 text-sm font-bold text-[#111111] transition-transform hover:brightness-95 active:scale-[0.98] cursor-pointer disabled:opacity-60 shadow-sm"
        style={{ backgroundColor: darkButtonBg }}
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>{downloading ? 'Génération...' : 'Télécharger'}</span>
      </button>
    </div>
  );
};
