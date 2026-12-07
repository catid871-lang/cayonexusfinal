import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  ANIMATION_DISTANCES,
  ANIMATION_EASINGS,
  ANIMATION_OPACITIES,
  ANIMATION_TIMINGS,
  SCROLL_OBSERVER_CONFIG,
} from './animationConfig';

interface ScrollRevealContextValue {
  revealed: boolean;
  reducedMotion: boolean;
}

const ScrollRevealContext = createContext<ScrollRevealContextValue>({
  revealed: true,
  reducedMotion: false,
});

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

export interface ScrollRevealCardProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Couche 2 : carte de contenu rectangulaire sans arrondi, largeur 91 % (marges ~4 %),
 * fond blanc translucide à 65-70 % d'opacité SANS flou.
 * Révélation au scroll déclenchée une seule fois quand ~20 % de la carte est visible.
 * Anime exclusivement `transform` et `opacity` (60 fps).
 */
export const ScrollRevealCard: React.FC<ScrollRevealCardProps> = ({
  children,
  className = '',
}) => {
  const cardRef = useRef<HTMLElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (revealed) return;
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (
            entry.isIntersecting &&
            entry.intersectionRatio >= SCROLL_OBSERVER_CONFIG.cardTriggerThreshold
          ) {
            setRevealed(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: [SCROLL_OBSERVER_CONFIG.cardTriggerThreshold] },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [revealed]);

  const duration = reducedMotion
    ? ANIMATION_TIMINGS.reducedMotionFadeMs
    : ANIMATION_TIMINGS.scrollRevealDurationMs;
  const initialY = reducedMotion ? 0 : ANIMATION_DISTANCES.scrollCardTranslateY;

  return (
    <ScrollRevealContext.Provider value={{ revealed, reducedMotion }}>
      <section
        ref={cardRef}
        className={`relative z-20 mx-auto w-[91%] rounded-none px-4 py-7 text-[#1A1A1A] ${className}`}
        style={{
          backgroundColor: `rgba(255, 255, 255, ${ANIMATION_OPACITIES.contentCardBackgroundAlpha})`,
          opacity: revealed ? ANIMATION_OPACITIES.scrollCardFinal : ANIMATION_OPACITIES.scrollCardInitial,
          transform: revealed ? 'translate3d(0, 0, 0)' : `translate3d(0, ${initialY}px, 0)`,
          transitionProperty: 'transform, opacity',
          transitionDuration: `${duration}ms`,
          transitionTimingFunction: ANIMATION_EASINGS.easeOut,
          willChange: revealed ? 'auto' : 'transform, opacity',
        }}
      >
        {children}
      </section>
    </ScrollRevealContext.Provider>
  );
};

export interface ScrollRevealItemProps {
  children: React.ReactNode;
  /** Index de cascade (décalage de ~100 ms par niveau) */
  order?: number;
  className?: string;
}

/**
 * Élément interne d'une ScrollRevealCard avec décalage en cascade (80-120 ms).
 */
export const ScrollRevealItem: React.FC<ScrollRevealItemProps> = ({
  children,
  order = 0,
  className = '',
}) => {
  const { revealed, reducedMotion } = useContext(ScrollRevealContext);
  const duration = reducedMotion
    ? ANIMATION_TIMINGS.reducedMotionFadeMs
    : ANIMATION_TIMINGS.scrollRevealDurationMs;
  const delay = reducedMotion ? 0 : order * ANIMATION_TIMINGS.scrollItemStaggerMs;
  const offsetY = reducedMotion ? 0 : ANIMATION_DISTANCES.scrollItemTranslateY;

  return (
    <div
      className={className}
      style={{
        opacity: revealed ? 1 : 0,
        transform: revealed ? 'translate3d(0, 0, 0)' : `translate3d(0, ${offsetY}px, 0)`,
        transitionProperty: 'transform, opacity',
        transitionDuration: `${duration}ms`,
        transitionDelay: `${delay}ms`,
        transitionTimingFunction: ANIMATION_EASINGS.easeOut,
      }}
    >
      {children}
    </div>
  );
};
