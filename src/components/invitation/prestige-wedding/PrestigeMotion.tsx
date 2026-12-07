import React, { useEffect, useRef, useState } from 'react';
import { PRESTIGE_WEDDING_CONFIG } from './prestigeWeddingConfig';

export const PRESTIGE_CURVES = {
  out: 'cubic-bezier(0.22, 1, 0.36, 1)',
  soft: 'cubic-bezier(0.45, 0, 0.2, 1)',
  spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
} as const;

export function usePrestigeReducedMotion(): boolean {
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

/**
 * Observe l'entrée d'une section (une seule fois à 20% visible)
 * tout en suivant si elle reste actuellement à l'écran pour mettre en pause
 * les animations répétées hors écran (.prestige-offscreen).
 */
export function usePrestigeSectionObserver(
  previewMode = false,
  threshold = 0.2,
  immediate = false,
) {
  const reducedMotion = usePrestigeReducedMotion();
  const ref = useRef<HTMLElement | null>(null);
  const skipReveal = previewMode || reducedMotion || immediate;
  const [hasEntered, setHasEntered] = useState<boolean>(skipReveal);
  const [isInView, setIsInView] = useState<boolean>(skipReveal);

  useEffect(() => {
    if (previewMode || reducedMotion) {
      setHasEntered(true);
      setIsInView(true);
      return;
    }

    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setHasEntered(true);
      setIsInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setIsInView(entry.isIntersecting);
          if (
            entry.isIntersecting &&
            (entry.intersectionRatio >= threshold ||
              entry.boundingClientRect.top <= window.innerHeight * 0.88)
          ) {
            setHasEntered(true);
          }
        }
      },
      { threshold: [0.02, threshold], rootMargin: '0px 0px -10% 0px' },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [previewMode, reducedMotion, threshold]);

  return { ref, hasEntered, isInView, reducedMotion };
}

export type PrestigeRevealVariant = 'up' | 'left' | 'right' | 'fade' | 'scale' | 'blur';

interface PrestigeRevealProps {
  children: React.ReactNode;
  previewMode?: boolean;
  delayMs?: number;
  durationMs?: number;
  offsetY?: number;
  variant?: PrestigeRevealVariant;
  className?: string;
  style?: React.CSSProperties;
  immediate?: boolean;
  as?: 'section' | 'div';
  id?: string;
}

/**
 * Animation d'apparition matérielle uniquement sur transform / opacity
 * (fluide sur Android modeste et conforme prefers-reduced-motion).
 */
export const PrestigeReveal: React.FC<PrestigeRevealProps> = ({
  children,
  previewMode = false,
  delayMs = 0,
  durationMs = PRESTIGE_WEDDING_CONFIG.timing.revealDurationMs,
  offsetY = 20,
  variant = 'up',
  className = '',
  style,
  immediate = false,
  as = 'div',
  id,
}) => {
  const { ref, hasEntered, reducedMotion } = usePrestigeSectionObserver(
    previewMode,
    0.16,
    immediate,
  );

  const hiddenTransform = (() => {
    switch (variant) {
      case 'left':
        return 'translate3d(-24px, 0, 0)';
      case 'right':
        return 'translate3d(24px, 0, 0)';
      case 'scale':
        return 'translate3d(0, 10px, 0) scale(0.95)';
      case 'fade':
        return 'translate3d(0, 0, 0)';
      case 'blur':
        return 'translate3d(0, 12px, 0) scale(0.96)';
      case 'up':
      default:
        return `translate3d(0, ${offsetY}px, 0)`;
    }
  })();

  const Tag = as;
  const animatedStyle: React.CSSProperties =
    previewMode || reducedMotion
      ? style ?? {}
      : {
          opacity: hasEntered ? 1 : 0,
          transform: hasEntered ? 'translate3d(0, 0, 0) scale(1)' : hiddenTransform,
          transitionProperty: 'transform, opacity',
          transitionDuration: `${durationMs}ms`,
          transitionDelay: `${hasEntered ? delayMs : 0}ms`,
          transitionTimingFunction: variant === 'scale' ? PRESTIGE_CURVES.spring : PRESTIGE_CURVES.out,
          ...style,
        };

  return (
    <Tag
      id={id}
      ref={(el: HTMLElement | null) => {
        ref.current = el;
      }}
      className={className}
      style={animatedStyle}
    >
      {children}
    </Tag>
  );
};
