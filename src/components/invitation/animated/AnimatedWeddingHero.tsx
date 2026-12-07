import React, { useEffect, useRef, useState } from 'react';
import {
  ANIMATION_DISTANCES,
  ANIMATION_EASINGS,
  ANIMATION_OPACITIES,
  ANIMATION_TIMINGS,
  PLACEHOLDER_CONTENT,
  SCROLL_OBSERVER_CONFIG,
} from './animationConfig';
import { FiligreeHeartOrnament } from './AnimatedOrnaments';

type HeroLoopPhase =
  | 'initial_visible' // 0 s -> 3,4 s
  | 'cut_hidden'      // 3,4 s -> 5,3 s (coupure nette < 70 ms + Photo B seule ~1,8 s)
  | 'prepare_enter'   // Frame instantané (transition: none) positionnant le Hero avant l'entrée
  | 'entering'        // 5,3 s -> 5,8 s (entrée douce 0,5 s ease-out)
  | 'stable_hold';    // 5,8 s -> 8,7 s (maintien fixe avant coupure suivante)

export interface AnimatedWeddingHeroProps {
  /** Active ou désactive la boucle d'intro (true par défaut) */
  loop?: boolean;
  photoAUrl?: string;
  heroTitle?: string;
  firstPartnerFirstName?: string;
  firstPartnerLastName?: string;
  secondPartnerFirstName?: string;
  secondPartnerLastName?: string;
  eventDateLabel?: string;
  guestNamePlaceholder?: string;
}

/**
 * Couche 1 : section Hero plein écran (100 % de la hauteur) en haut du flux normal.
 * Défile naturellement vers le haut au scroll sans parallaxe.
 * Joue la boucle d'intro (~5,3 s : coupure nette à 3,4 s, pause Photo B 1,8 s, entrée douce 0,5 s)
 * tant que le Hero est visible dans le viewport (IntersectionObserver).
 */
export const AnimatedWeddingHero: React.FC<AnimatedWeddingHeroProps> = ({
  loop = true,
  photoAUrl = PLACEHOLDER_CONTENT.photoAUrl,
  heroTitle = PLACEHOLDER_CONTENT.heroTitle,
  firstPartnerFirstName = PLACEHOLDER_CONTENT.firstPartnerFirstName,
  firstPartnerLastName = PLACEHOLDER_CONTENT.firstPartnerLastName,
  secondPartnerFirstName = PLACEHOLDER_CONTENT.secondPartnerFirstName,
  secondPartnerLastName = PLACEHOLDER_CONTENT.secondPartnerLastName,
  eventDateLabel = PLACEHOLDER_CONTENT.eventDateLabel,
  guestNamePlaceholder = PLACEHOLDER_CONTENT.guestNamePlaceholder,
}) => {
  const heroRef = useRef<HTMLElement | null>(null);
  const [isInView, setIsInView] = useState(true);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [phase, setPhase] = useState<HeroLoopPhase>('initial_visible');

  // Écoute prefers-reduced-motion
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = () => setReducedMotion(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  // Met la boucle en pause dès que le Hero sort de l'écran et la reprend en remontant
  useEffect(() => {
    const el = heroRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setIsInView(
            entry.isIntersecting &&
              entry.intersectionRatio >= SCROLL_OBSERVER_CONFIG.heroVisibilityThreshold,
          );
        }
      },
      { threshold: [0, SCROLL_OBSERVER_CONFIG.heroVisibilityThreshold, 0.25] },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Machine à états minutée de la boucle d'intro (désactivée si loop=false ou reducedMotion)
  useEffect(() => {
    if (!loop || reducedMotion || !isInView) {
      setPhase('initial_visible');
      return;
    }

    let timerId: number | undefined;
    let raf1 = 0;
    let raf2 = 0;

    if (phase === 'initial_visible') {
      timerId = window.setTimeout(() => setPhase('cut_hidden'), ANIMATION_TIMINGS.heroVisibleInitialMs);
    } else if (phase === 'cut_hidden') {
      timerId = window.setTimeout(
        () => setPhase('prepare_enter'),
        ANIMATION_TIMINGS.heroCutDurationMs + ANIMATION_TIMINGS.backdropSoloHoldMs,
      );
    } else if (phase === 'prepare_enter') {
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => setPhase('entering'));
      });
    } else if (phase === 'entering') {
      timerId = window.setTimeout(() => setPhase('stable_hold'), ANIMATION_TIMINGS.heroEntranceDurationMs);
    } else if (phase === 'stable_hold') {
      timerId = window.setTimeout(() => setPhase('cut_hidden'), ANIMATION_TIMINGS.heroStableHoldMs);
    }

    return () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [phase, loop, reducedMotion, isInView]);

  const isHiddenOrPreparing = phase === 'cut_hidden' || phase === 'prepare_enter';
  const isInstant = phase === 'prepare_enter';

  const transitionDuration = isInstant
    ? '0ms'
    : phase === 'cut_hidden'
      ? `${ANIMATION_TIMINGS.heroCutDurationMs}ms`
      : reducedMotion
        ? `${ANIMATION_TIMINGS.reducedMotionFadeMs}ms`
        : `${ANIMATION_TIMINGS.heroEntranceDurationMs}ms`;

  const transitionTiming =
    phase === 'cut_hidden' ? ANIMATION_EASINGS.cut : ANIMATION_EASINGS.easeOut;

  const baseTransitionStyle = {
    transitionProperty: 'transform, opacity',
    transitionDuration,
    transitionTimingFunction: transitionTiming,
  } as const;

  const titleOffset = reducedMotion ? 0 : ANIMATION_DISTANCES.heroTitleTranslateY;
  const archOffset = reducedMotion ? 0 : ANIMATION_DISTANCES.heroArchCardTranslateY;
  const stripOffset = reducedMotion ? 0 : ANIMATION_DISTANCES.heroBottomStripTranslateY;

  return (
    <section
      ref={heroRef}
      className="relative z-10 h-[100dvh] w-full overflow-hidden flex flex-col justify-between"
    >
      {/* Fond plein écran du Hero : Photo A + légère teinte brune assombrie */}
      <div
        className="absolute inset-0 pointer-events-none bg-cover bg-center bg-no-repeat"
        style={{
          backgroundImage: `url("${photoAUrl}")`,
          opacity: isHiddenOrPreparing ? 0 : 1,
          ...baseTransitionStyle,
        }}
        aria-hidden="true"
      >
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: `rgba(38, 26, 17, ${ANIMATION_OPACITIES.heroPhotoADarkenAlpha})`,
          }}
        />
      </div>

      {/* Bloc haut : Titre calligraphique "Invitation" + ornement filigrane */}
      <header
        className="relative z-10 pt-4 pb-2 text-center text-white shrink-0"
        style={{
          opacity: isHiddenOrPreparing ? 0 : 1,
          transform: isHiddenOrPreparing
            ? `translate3d(0, ${titleOffset}px, 0)`
            : 'translate3d(0, 0, 0)',
          ...baseTransitionStyle,
        }}
      >
        <h1
          className="text-[46px] leading-[0.9] font-normal drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
          style={{ fontFamily: '"Great Vibes", cursive' }}
        >
          {heroTitle}
        </h1>
        <div className="mt-0.5 flex justify-center">
          <FiligreeHeartOrnament color="#FFFFFF" width={226} />
        </div>
      </header>

      {/* Carte en forme d'arche : largeur 91 %, alignée à gauche avec marge 4 % */}
      <div
        className="relative z-10 ml-[4%] w-[91%] flex-1 min-h-0 max-h-[69dvh] overflow-hidden shadow-[0_14px_34px_rgba(0,0,0,0.38)]"
        style={{
          borderTopLeftRadius: '14px',
          borderTopRightRadius: '110px',
          borderBottomLeftRadius: '100px',
          borderBottomRightRadius: '0px',
          opacity: isHiddenOrPreparing ? 0 : 1,
          transform: isHiddenOrPreparing
            ? `translate3d(0, ${archOffset}px, 0)`
            : 'translate3d(0, 0, 0)',
          ...baseTransitionStyle,
        }}
      >
        <img
          src={photoAUrl}
          alt={`${firstPartnerFirstName} & ${secondPartnerFirstName}`}
          className="h-full w-full object-cover object-[50%_20%]"
        />

        {/* Dégradé noir sur ~40 % bas de la carte pour la lisibilité */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[42%]"
          style={{
            background:
              'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.52) 50%, rgba(0,0,0,0.88) 100%)',
          }}
        />

        {/* Textes sur la carte : disposition en escalier + date en bas à droite */}
        <div className="absolute inset-x-3 bottom-3 text-white">
          <div className="grid grid-cols-[1fr_auto_1fr] items-end">
            <div className="text-center pb-12">
              <p
                className="text-[31px] leading-[0.9] font-normal"
                style={{ fontFamily: '"Great Vibes", cursive' }}
              >
                {firstPartnerFirstName}
              </p>
              <p
                className="mt-1 text-[11px] font-bold uppercase tracking-[0.08em]"
                style={{ fontFamily: '"Poppins", sans-serif' }}
              >
                {firstPartnerLastName}
              </p>
            </div>

            <span
              className="text-[32px] leading-none pb-8 px-1"
              style={{ fontFamily: '"Great Vibes", cursive' }}
            >
              &amp;
            </span>

            <div className="text-center pb-1">
              <p
                className="text-[31px] leading-[0.9] font-normal"
                style={{ fontFamily: '"Great Vibes", cursive' }}
              >
                {secondPartnerFirstName}
              </p>
              <p
                className="mt-1 text-[11px] font-bold uppercase tracking-[0.08em]"
                style={{ fontFamily: '"Poppins", sans-serif' }}
              >
                {secondPartnerLastName}
              </p>
            </div>
          </div>

          <p
            className="mt-1.5 text-right pr-1 text-[20px] italic leading-tight"
            style={{ fontFamily: '"Great Vibes", cursive' }}
          >
            {eventDateLabel}
          </p>
          <div className="mt-0.5 flex justify-end pr-0.5">
            <FiligreeHeartOrnament color="#FFFFFF" width={148} />
          </div>
        </div>
      </div>

      {/* Bande basse coupée par le bas de l'écran : invite au scroll */}
      <div
        className="relative z-10 mx-auto w-[91%] mt-3 -mb-5 pt-2.5 pb-6 px-4 text-center shrink-0"
        style={{
          backgroundColor: `rgba(255, 255, 255, ${ANIMATION_OPACITIES.heroBottomStripAlpha})`,
          opacity: isHiddenOrPreparing ? 0 : 1,
          transform: isHiddenOrPreparing
            ? `translate3d(0, ${stripOffset}px, 0)`
            : 'translate3d(0, 0, 0)',
          ...baseTransitionStyle,
        }}
      >
        <p
          className="text-[22px] font-semibold leading-tight text-[#333333]"
          style={{ fontFamily: '"Poppins", sans-serif' }}
        >
          {guestNamePlaceholder}
        </p>
        <div className="mt-1 flex justify-center">
          <FiligreeHeartOrnament color="#1A1A1A" width={210} />
        </div>
      </div>
    </section>
  );
};
