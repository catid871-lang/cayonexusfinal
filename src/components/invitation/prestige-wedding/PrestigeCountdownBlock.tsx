import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, LocateFixed, MapPin } from 'lucide-react';
import {
  PRESTIGE_WEDDING_CONFIG,
  extractDateTileDigits,
  parseWeddingTargetDate,
} from './prestigeWeddingConfig';
import { PRESTIGE_CURVES, usePrestigeSectionObserver } from './PrestigeMotion';

interface PrestigeCountdownBlockProps {
  title: string;
  eventDate?: string;
  eventDateLabel?: string;
  ceremonyTitle?: string;
  ceremonyTime?: string;
  ceremonyVenue?: string;
  ceremonyAddress?: string;
  ceremonyMapsUrl?: string;
  receptionTitle?: string;
  receptionTime?: string;
  receptionVenue?: string;
  receptionAddress?: string;
  receptionMapsUrl?: string;
  venueCity?: string;
  venueFallback: string;
  tilePhotos: string[];
  previewMode?: boolean;
  isDesktop?: boolean;
}

interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
}

function computeCountdown(target: Date | null): CountdownParts {
  if (!target) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  }
  const diffMs = target.getTime() - Date.now();
  if (diffMs <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  }
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { days, hours, minutes, seconds, expired: false };
}

function isSafeHttpsUrl(url?: string): url is string {
  return typeof url === 'string' && url.trim().startsWith('https://');
}

function buildGoogleMapsSearchUrl(parts: Array<string | undefined>): string {
  const query = parts
    .map((p) => (p ?? '').trim())
    .filter(Boolean)
    .join(', ');
  if (!query) return '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

const PrestigeSparkleIcon: React.FC<{ className?: string; style?: React.CSSProperties }> = ({
  className = 'h-3.5 w-3.5',
  style,
}) => (
  <svg viewBox="0 0 24 24" className={className} style={style} fill="currentColor" aria-hidden="true">
    <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" />
  </svg>
);

const PrestigeAnimatedClock: React.FC<{
  hasEntered: boolean;
  animateMotion: boolean;
}> = ({ hasEntered, animateMotion }) => (
  <svg
    viewBox="0 0 24 24"
    className="h-4.5 w-4.5 text-[#D8C7B9]"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9.2" strokeOpacity="0.88" />
    {/* Petite aiguille fixe des heures */}
    <line x1="12" y1="12" x2="15.2" y2="12" stroke="#EE8A3D" strokeWidth="2" />
    {/* Grande aiguille effectuant 1 tour complet (360°) à l'apparition */}
    <line
      x1="12"
      y1="12"
      x2="12"
      y2="6.4"
      style={{
        transformOrigin: '12px 12px',
        animation:
          animateMotion && hasEntered
            ? `prestigeClockHandSpin 900ms ${PRESTIGE_CURVES.out} 320ms 1 forwards`
            : undefined,
      }}
    />
  </svg>
);

const RingGauge: React.FC<{
  value: number;
  max: number;
  label: string;
  compact?: boolean;
  staggerMs: number;
  hasEntered: boolean;
  introFactor: number;
  introDone: boolean;
  animateMotion: boolean;
  pulseOnChange?: boolean;
  isInView: boolean;
}> = ({
  value,
  max,
  label,
  compact = false,
  staggerMs,
  hasEntered,
  introFactor,
  introDone,
  animateMotion,
  pulseOnChange = false,
  isInView,
}) => {
  const size = compact ? 58 : 76;
  const strokeWidth = compact ? 3.8 : 4.2;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;

  const displayedValue = animateMotion && !introDone ? Math.round(value * introFactor) : value;
  const ratio = hasEntered ? Math.min(1, Math.max(0.03, max > 0 ? value / max : 0)) : 0;
  const dashOffset = circumference * (1 - ratio);
  const formatted = String(displayedValue).padStart(2, '0');

  return (
    <div
      className="flex flex-col items-center gap-2 min-w-0"
      style={
        animateMotion
          ? {
              opacity: hasEntered ? 1 : 0,
              transform: hasEntered ? 'translate3d(0, 0, 0)' : 'translate3d(0, 14px, 0)',
              transitionProperty: 'transform, opacity',
              transitionDuration: '650ms',
              transitionDelay: `${hasEntered ? staggerMs : 0}ms`,
              transitionTimingFunction: PRESTIGE_CURVES.out,
            }
          : undefined
      }
    >
      <div
        key={pulseOnChange && introDone && isInView ? `pulse-${value}` : 'ring-static'}
        className="relative flex items-center justify-center"
        style={{
          width: size,
          height: size,
          animation:
            pulseOnChange && introDone && isInView && animateMotion
              ? `prestigeSecondPulse 180ms ${PRESTIGE_CURVES.spring} 1`
              : undefined,
        }}
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(255, 255, 255, 0.11)"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#EE8A3D"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{
              transition: animateMotion
                ? `stroke-dashoffset ${introDone ? 550 : 1600}ms ${PRESTIGE_CURVES.out} ${
                    introDone ? 0 : staggerMs
                  }ms`
                : 'none',
            }}
          />
        </svg>
        <span
          key={introDone && animateMotion ? `digit-${formatted}` : 'digit-intro'}
          className="absolute text-[17px] sm:text-[22px] font-bold text-white tabular-nums"
          style={{
            fontFamily: PRESTIGE_WEDDING_CONFIG.typography.guestSans,
            animation:
              introDone && animateMotion && isInView
                ? `prestigeFlipIn 260ms ${PRESTIGE_CURVES.out} 1`
                : undefined,
          }}
        >
          {formatted}
        </span>
      </div>
      <span
        className="text-[8.5px] sm:text-[9.5px] font-medium uppercase tracking-[0.14em] sm:tracking-[0.2em] text-[#D8C7B9]"
        style={{ fontFamily: PRESTIGE_WEDDING_CONFIG.typography.editorialSans }}
      >
        {label}
      </span>
    </div>
  );
};

export const PrestigeCountdownBlock: React.FC<PrestigeCountdownBlockProps> = ({
  title,
  eventDate,
  eventDateLabel,
  ceremonyTitle,
  ceremonyTime,
  ceremonyVenue,
  ceremonyAddress,
  ceremonyMapsUrl,
  receptionTime,
  receptionVenue,
  receptionAddress,
  receptionMapsUrl,
  venueCity,
  venueFallback,
  tilePhotos,
  previewMode = false,
  isDesktop = false,
}) => {
  const palette = PRESTIGE_WEDDING_CONFIG.palette;
  const { ref, hasEntered, isInView, reducedMotion } = usePrestigeSectionObserver(
    previewMode,
    0.2,
  );
  const animateMotion = !previewMode && !reducedMotion;

  const targetDate = useMemo(
    () => parseWeddingTargetDate(eventDateLabel, receptionTime || ceremonyTime, eventDate),
    [eventDateLabel, receptionTime, ceremonyTime, eventDate],
  );

  const [countdown, setCountdown] = useState<CountdownParts>(() => computeCountdown(targetDate));
  const [introFactor, setIntroFactor] = useState<number>(animateMotion ? 0 : 1);
  const [introDone, setIntroDone] = useState<boolean>(!animateMotion);
  const [gpsSpinActive, setGpsSpinActive] = useState<boolean>(false);
  const introStartedRef = useRef<boolean>(false);

  // Déroulement intro (count-up easeOutExpo 1400ms à l'apparition)
  useEffect(() => {
    if (!animateMotion) {
      setIntroFactor(1);
      setIntroDone(true);
      return;
    }
    if (!hasEntered || introStartedRef.current) return;
    introStartedRef.current = true;

    let rafId = 0;
    const duration = 1400;
    const start = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      setIntroFactor(eased);
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        setIntroFactor(1);
        setIntroDone(true);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [animateMotion, hasEntered]);

  // Vrai compte à rebours temps réel via Date.now() + resync au retour d'onglet
  useEffect(() => {
    const syncNow = () => setCountdown(computeCountdown(targetDate));
    syncNow();
    if (!targetDate) return;

    const timer = window.setInterval(syncNow, 1000);
    const onVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        syncNow();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [targetDate]);

  const dateTileDigits = useMemo(() => extractDateTileDigits(targetDate), [targetDate]);
  const cleanTiles = useMemo(() => {
    if (tilePhotos.length === 0) return [];
    return [0, 1, 2].map((idx) => tilePhotos[idx % tilePhotos.length]);
  }, [tilePhotos]);

  const hasCeremony = Boolean(
    ceremonyVenue?.trim() ||
      ceremonyAddress?.trim() ||
      isSafeHttpsUrl(ceremonyMapsUrl),
  );
  const hasReception = Boolean(
    receptionVenue?.trim() ||
      receptionAddress?.trim() ||
      isSafeHttpsUrl(receptionMapsUrl),
  );
  const showCeremonyCard = hasCeremony;
  const showReceptionCard = hasReception || !hasCeremony;
  const resolvedReceptionVenue = (receptionVenue || (!hasCeremony ? venueFallback : '') || '').trim();

  const resolvedReceptionMapsHref = isSafeHttpsUrl(receptionMapsUrl)
    ? receptionMapsUrl.trim()
    : buildGoogleMapsSearchUrl([receptionVenue, receptionAddress, venueCity]);

  const resolvedCeremonyMapsHref = isSafeHttpsUrl(ceremonyMapsUrl)
    ? ceremonyMapsUrl.trim()
    : buildGoogleMapsSearchUrl([ceremonyVenue, ceremonyAddress, venueCity]);

  const primaryMapsHref =
    (isSafeHttpsUrl(receptionMapsUrl) ? receptionMapsUrl.trim() : '') ||
    (isSafeHttpsUrl(ceremonyMapsUrl) ? ceremonyMapsUrl.trim() : '') ||
    resolvedReceptionMapsHref ||
    resolvedCeremonyMapsHref;

  const extraVenueHint = useMemo(() => {
    const cityClean = (venueCity ?? '').trim();
    if (!cityClean) return '';
    const addrLower = (receptionAddress ?? '').toLowerCase();
    const venueLower = resolvedReceptionVenue.toLowerCase();
    if (addrLower.includes(cityClean.toLowerCase()) || venueLower.includes(cityClean.toLowerCase())) {
      return '';
    }
    return cityClean;
  }, [venueCity, receptionAddress, resolvedReceptionVenue]);

  const tileAngles = [-4, 0, 4];

  return (
    <section
      id="prestige-section-celebration"
      ref={(el) => {
        ref.current = el;
      }}
      className="px-4 py-2"
      style={
        animateMotion
          ? {
              opacity: hasEntered ? 1 : 0,
              transform: hasEntered ? 'translate3d(0, 0, 0)' : 'translate3d(0, 22px, 0)',
              transitionProperty: 'transform, opacity',
              transitionDuration: '700ms',
              transitionTimingFunction: PRESTIGE_CURVES.out,
            }
          : undefined
      }
    >
      <div
        className="rounded-[28px] sm:rounded-[32px] border px-4 py-6 sm:p-8 shadow-2xl space-y-6"
        style={{
          backgroundColor: '#1A0E08',
          borderColor: 'rgba(223, 95, 35, 0.34)',
        }}
      >
        {/* En-tête étoilée scintillante (icônes vectorielles pures) */}
        <div className="flex items-center justify-center gap-2.5 text-center">
          <PrestigeSparkleIcon
            className={`h-3.5 w-3.5 shrink-0 text-[#E8662B] ${!isInView ? 'prestige-offscreen' : ''}`}
            style={{
              animation: animateMotion
                ? 'prestigeTwinkle 3.2s ease-in-out infinite'
                : undefined,
            }}
          />
          <h2
            className="text-[17px] sm:text-[19px] font-normal tracking-[0.04em] text-[#F5DFC9]"
            style={{ fontFamily: PRESTIGE_WEDDING_CONFIG.typography.sans }}
          >
            {title || 'Réception'}
          </h2>
          <PrestigeSparkleIcon
            className={`h-3.5 w-3.5 shrink-0 text-[#E8662B] ${!isInView ? 'prestige-offscreen' : ''}`}
            style={{
              animation: animateMotion
                ? 'prestigeTwinkle 3.2s ease-in-out 1.6s infinite'
                : undefined,
            }}
          />
        </div>

        {/* Vrai compte à rebours dynamique mis à jour chaque seconde */}
        {targetDate ? (
          countdown.expired ? (
            <div
              className="rounded-2xl border px-4 py-3 text-center"
              style={{
                borderColor: palette.copperBorder,
                backgroundColor: 'rgba(223, 95, 35, 0.12)',
              }}
            >
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F3B48E]">
                Le grand jour est arrivé
              </p>
              {eventDateLabel && <p className="mt-1 text-sm text-white/90">{eventDateLabel}</p>}
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-1.5 sm:gap-4 justify-items-center">
              <RingGauge
                value={countdown.days}
                max={Math.max(30, countdown.days)}
                label="Jours"
                compact={!isDesktop}
                staggerMs={0}
                hasEntered={hasEntered}
                introFactor={introFactor}
                introDone={introDone}
                animateMotion={animateMotion}
                isInView={isInView}
              />
              <RingGauge
                value={countdown.hours}
                max={24}
                label="Heures"
                compact={!isDesktop}
                staggerMs={150}
                hasEntered={hasEntered}
                introFactor={introFactor}
                introDone={introDone}
                animateMotion={animateMotion}
                isInView={isInView}
              />
              <RingGauge
                value={countdown.minutes}
                max={60}
                label="Minutes"
                compact={!isDesktop}
                staggerMs={300}
                hasEntered={hasEntered}
                introFactor={introFactor}
                introDone={introDone}
                animateMotion={animateMotion}
                isInView={isInView}
              />
              <RingGauge
                value={countdown.seconds}
                max={60}
                label="Secondes"
                compact={!isDesktop}
                staggerMs={450}
                hasEntered={hasEntered}
                introFactor={introFactor}
                introDone={introDone}
                animateMotion={animateMotion}
                pulseOnChange
                isInView={isInView}
              />
            </div>
          )
        ) : (
          eventDateLabel && (
            <p
              className="text-center text-base text-white/90"
              style={{ fontFamily: PRESTIGE_WEDDING_CONFIG.typography.displaySerif }}
            >
              {eventDateLabel}
            </p>
          )
        )}

        {/* Triptyque photographique daté (Jour / Mois / Année) avec inclinaison & zoom */}
        {cleanTiles.length > 0 && (
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 pt-1">
            {cleanTiles.map((src, idx) => {
              const delay = idx * 140;
              return (
                <div
                  key={`tile_${idx}_${src.slice(-12)}`}
                  className="relative aspect-[3/4] overflow-hidden rounded-[18px] border bg-[#120B07] active:scale-[0.97]"
                  style={{
                    borderColor: 'rgba(255,255,255,0.14)',
                    ...(animateMotion
                      ? {
                          opacity: hasEntered ? 1 : 0,
                          transform: hasEntered
                            ? 'translate3d(0, 0, 0) rotate(0deg) scale(1)'
                            : `translate3d(0, 24px, 0) rotate(${tileAngles[idx]}deg) scale(0.95)`,
                          transitionProperty: 'transform, opacity',
                          transitionDuration: '800ms',
                          transitionDelay: `${hasEntered ? delay : 0}ms`,
                          transitionTimingFunction: PRESTIGE_CURVES.out,
                        }
                      : undefined),
                  }}
                >
                  <img
                    src={src}
                    alt={`Souvenir ${idx + 1}`}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                    style={
                      animateMotion
                        ? {
                            transform: hasEntered ? 'scale(1)' : 'scale(1.15)',
                            transitionProperty: 'transform',
                            transitionDuration: '1100ms',
                            transitionDelay: `${hasEntered ? delay : 0}ms`,
                            transitionTimingFunction: PRESTIGE_CURVES.out,
                          }
                        : undefined
                    }
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(20,12,8,0.12) 0%, rgba(20,12,8,0.46) 100%)',
                    }}
                  />
                  {dateTileDigits && (
                    <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
                      <span
                        className="text-[30px] sm:text-[42px] font-bold text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)] tabular-nums"
                        style={{
                          fontFamily: PRESTIGE_WEDDING_CONFIG.typography.displaySerif,
                          ...(animateMotion
                            ? {
                                transform: hasEntered
                                  ? 'translate3d(0, 0, 0)'
                                  : 'translate3d(0, 100%, 0)',
                                opacity: hasEntered ? 1 : 0,
                                transitionProperty: 'transform, opacity',
                                transitionDuration: '700ms',
                                transitionDelay: `${hasEntered ? delay + 180 : 0}ms`,
                                transitionTimingFunction: PRESTIGE_CURVES.out,
                              }
                            : undefined),
                        }}
                      >
                        {dateTileDigits[idx]}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Gros bouton cible orange central relié à Google Maps + ondes radar continues */}
        <div className="flex justify-center pt-1">
          {primaryMapsHref ? (
            <a
              href={primaryMapsHref}
              target="_blank"
              rel="noreferrer"
              aria-label="Ouvrir la localisation sur Google Maps"
              title="Ouvrir sur Google Maps"
              onClick={() => {
                setGpsSpinActive(true);
                window.setTimeout(() => setGpsSpinActive(false), 380);
              }}
              className="group relative inline-flex rounded-full p-2.5 transition-transform hover:scale-105 active:scale-95"
              style={{ backgroundColor: 'rgba(223, 95, 35, 0.2)' }}
            >
              {animateMotion && (
                <>
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-2.5 rounded-full border border-[#EE8A3D]/60 ${
                      !isInView ? 'prestige-offscreen' : ''
                    }`}
                    style={{
                      animation: `prestigeRadarWave 2.4s ${PRESTIGE_CURVES.out} infinite`,
                    }}
                  />
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-2.5 rounded-full border border-[#EE8A3D]/45 ${
                      !isInView ? 'prestige-offscreen' : ''
                    }`}
                    style={{
                      animation: `prestigeRadarWave 2.4s ${PRESTIGE_CURVES.out} 1.2s infinite`,
                    }}
                  />
                </>
              )}
              <span
                className="relative z-10 flex h-14 w-14 items-center justify-center rounded-full text-white shadow-xl"
                style={{ backgroundColor: '#E8662B' }}
              >
                <LocateFixed
                  className="h-5 w-5 transition-transform duration-300 group-hover:rotate-90"
                  style={{
                    transform: gpsSpinActive ? 'rotate(90deg)' : undefined,
                  }}
                />
              </span>
            </a>
          ) : (
            <div
              className="relative inline-flex rounded-full p-2.5"
              style={{ backgroundColor: 'rgba(223, 95, 35, 0.18)' }}
              aria-hidden="true"
            >
              <span
                className="relative z-10 flex h-14 w-14 items-center justify-center rounded-full text-white shadow-xl"
                style={{ backgroundColor: '#E8662B' }}
              >
                <LocateFixed className="h-5 w-5" />
              </span>
            </div>
          )}
        </div>

        {/* Cartes Lieux : Cérémonie et/ou Réception sans obligation des deux */}
        <div
          className={`grid grid-cols-1 ${
            showCeremonyCard && showReceptionCard && isDesktop ? 'md:grid-cols-2' : ''
          } gap-3.5`}
        >
          {showCeremonyCard && (
            <div
              className="rounded-[24px] border p-5 sm:p-6 text-center space-y-2.5 break-words"
              style={{
                backgroundColor: '#21130C',
                borderColor: 'rgba(223, 95, 35, 0.28)',
                ...(animateMotion
                  ? {
                      opacity: hasEntered ? 1 : 0,
                      transform: hasEntered ? 'translate3d(0, 0, 0)' : 'translate3d(0, 20px, 0)',
                      transitionProperty: 'transform, opacity',
                      transitionDuration: '700ms',
                      transitionDelay: `${hasEntered ? 180 : 0}ms`,
                      transitionTimingFunction: PRESTIGE_CURVES.out,
                    }
                  : undefined),
              }}
            >
              <p
                className="inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E66A2D]"
                style={{ fontFamily: PRESTIGE_WEDDING_CONFIG.typography.editorialSans }}
              >
                <span
                  className="inline-flex"
                  style={
                    animateMotion
                      ? {
                          transform: hasEntered ? 'translate3d(0, 0, 0)' : 'translate3d(0, -12px, 0)',
                          opacity: hasEntered ? 1 : 0,
                          transitionProperty: 'transform, opacity',
                          transitionDuration: '600ms',
                          transitionDelay: `${hasEntered ? 240 : 0}ms`,
                          transitionTimingFunction: PRESTIGE_CURVES.spring,
                        }
                      : undefined
                  }
                >
                  <MapPin className="h-3.5 w-3.5 text-[#E66A2D]" />
                </span>
                <span>{ceremonyTitle?.trim() || 'Lieu de la cérémonie'}</span>
              </p>

              {ceremonyVenue?.trim() && (
                <div className="overflow-hidden">
                  <h3
                    className="text-[20px] sm:text-[22px] font-bold text-white text-balance leading-snug"
                    style={{
                      fontFamily: PRESTIGE_WEDDING_CONFIG.typography.guestSans,
                      ...(animateMotion
                        ? {
                            transform: hasEntered ? 'translate3d(0, 0, 0)' : 'translate3d(0, 100%, 0)',
                            transitionProperty: 'transform',
                            transitionDuration: '650ms',
                            transitionDelay: `${hasEntered ? 320 : 0}ms`,
                            transitionTimingFunction: PRESTIGE_CURVES.out,
                          }
                        : undefined),
                    }}
                  >
                    {ceremonyVenue.trim()}
                  </h3>
                </div>
              )}

              {ceremonyAddress?.trim() && (
                <p
                  className="text-[13px] leading-[1.6] text-[#DFCFC2] max-w-[34ch] mx-auto"
                  style={
                    animateMotion
                      ? {
                          opacity: hasEntered ? 1 : 0,
                          transform: hasEntered ? 'translate3d(0, 0, 0)' : 'translate3d(0, 10px, 0)',
                          transitionProperty: 'transform, opacity',
                          transitionDuration: '600ms',
                          transitionDelay: `${hasEntered ? 420 : 0}ms`,
                          transitionTimingFunction: PRESTIGE_CURVES.out,
                        }
                      : undefined
                  }
                >
                  {ceremonyAddress.trim()}
                </p>
              )}

              {ceremonyTime?.trim() && (
                <div className="flex flex-col items-center gap-1.5 pt-2">
                  <PrestigeAnimatedClock hasEntered={hasEntered} animateMotion={animateMotion} />
                  <span className="text-[13.5px] font-semibold text-[#F3DFCC] tabular-nums">
                    {ceremonyTime.trim()}
                  </span>
                </div>
              )}

              {isSafeHttpsUrl(ceremonyMapsUrl) && (
                <div className="pt-1.5">
                  <a
                    href={ceremonyMapsUrl.trim()}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-medium text-[#F3B48E] transition-colors hover:bg-white/10"
                    style={{ borderColor: palette.copperBorder }}
                  >
                    <span>Itinéraire Google Maps</span>
                    <ExternalLink className="h-3.5 w-3.5 text-[#E8662B]" />
                  </a>
                </div>
              )}
            </div>
          )}

          {showReceptionCard && (
            <div
              className="rounded-[24px] border p-5 sm:p-6 text-center space-y-2.5 break-words"
              style={{
                backgroundColor: '#21130C',
                borderColor: 'rgba(223, 95, 35, 0.28)',
                ...(animateMotion
                  ? {
                      opacity: hasEntered ? 1 : 0,
                      transform: hasEntered ? 'translate3d(0, 0, 0)' : 'translate3d(0, 20px, 0)',
                      transitionProperty: 'transform, opacity',
                      transitionDuration: '700ms',
                      transitionDelay: `${hasEntered ? (showCeremonyCard ? 280 : 180) : 0}ms`,
                      transitionTimingFunction: PRESTIGE_CURVES.out,
                    }
                  : undefined),
              }}
            >
              <p
                className="inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E66A2D]"
                style={{ fontFamily: PRESTIGE_WEDDING_CONFIG.typography.editorialSans }}
              >
                <span
                  className="inline-flex"
                  style={
                    animateMotion
                      ? {
                          transform: hasEntered ? 'translate3d(0, 0, 0)' : 'translate3d(0, -12px, 0)',
                          opacity: hasEntered ? 1 : 0,
                          transitionProperty: 'transform, opacity',
                          transitionDuration: '600ms',
                          transitionDelay: `${hasEntered ? 260 : 0}ms`,
                          transitionTimingFunction: PRESTIGE_CURVES.spring,
                        }
                      : undefined
                  }
                >
                  <MapPin className="h-3.5 w-3.5 text-[#E66A2D]" />
                </span>
                <span>Lieu de réception</span>
              </p>

              {resolvedReceptionVenue && (
                <div className="overflow-hidden">
                  <h3
                    className="text-[20px] sm:text-[22px] font-bold text-white text-balance leading-snug"
                    style={{
                      fontFamily: PRESTIGE_WEDDING_CONFIG.typography.guestSans,
                      ...(animateMotion
                        ? {
                            transform: hasEntered ? 'translate3d(0, 0, 0)' : 'translate3d(0, 100%, 0)',
                            transitionProperty: 'transform',
                            transitionDuration: '650ms',
                            transitionDelay: `${hasEntered ? 340 : 0}ms`,
                            transitionTimingFunction: PRESTIGE_CURVES.out,
                          }
                        : undefined),
                    }}
                  >
                    {resolvedReceptionVenue}
                  </h3>
                </div>
              )}

              {receptionAddress?.trim() && (
                <p
                  className="text-[13px] leading-[1.6] text-[#DFCFC2] max-w-[34ch] mx-auto"
                  style={
                    animateMotion
                      ? {
                          opacity: hasEntered ? 1 : 0,
                          transform: hasEntered ? 'translate3d(0, 0, 0)' : 'translate3d(0, 10px, 0)',
                          transitionProperty: 'transform, opacity',
                          transitionDuration: '600ms',
                          transitionDelay: `${hasEntered ? 440 : 0}ms`,
                          transitionTimingFunction: PRESTIGE_CURVES.out,
                        }
                      : undefined
                  }
                >
                  {receptionAddress.trim()}
                </p>
              )}

              {extraVenueHint && (
                <p className="text-[11.5px] font-medium tracking-wide text-[#C8B2A1]">
                  {extraVenueHint}
                </p>
              )}

              {receptionTime?.trim() && (
                <div className="flex flex-col items-center gap-1.5 pt-2">
                  <PrestigeAnimatedClock hasEntered={hasEntered} animateMotion={animateMotion} />
                  <span className="text-[13.5px] font-semibold text-[#F3DFCC] tabular-nums">
                    {receptionTime.trim()}
                  </span>
                </div>
              )}

              {isSafeHttpsUrl(receptionMapsUrl) && (
                <div className="pt-1.5">
                  <a
                    href={receptionMapsUrl.trim()}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-medium text-[#F3B48E] transition-colors hover:bg-white/10"
                    style={{ borderColor: palette.copperBorder }}
                  >
                    <span>Itinéraire Google Maps</span>
                    <ExternalLink className="h-3.5 w-3.5 text-[#E8662B]" />
                  </a>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
