import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { PRESTIGE_WEDDING_CONFIG } from './prestigeWeddingConfig';
import { PRESTIGE_CURVES, usePrestigeSectionObserver } from './PrestigeMotion';

interface PrestigeGallerySectionProps {
  photos: string[];
  coupleLabel: string;
  previewMode?: boolean;
  isDesktop?: boolean;
}

export const PrestigeGallerySection: React.FC<PrestigeGallerySectionProps> = ({
  photos,
  coupleLabel,
  previewMode = false,
  isDesktop = false,
}) => {
  const palette = PRESTIGE_WEDDING_CONFIG.palette;
  const { ref, hasEntered, isInView, reducedMotion } = usePrestigeSectionObserver(
    previewMode,
    0.2,
  );
  const animateMotion = !previewMode && !reducedMotion;

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [hasSwiped, setHasSwiped] = useState<boolean>(false);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const imgRefs = useRef<Array<HTMLImageElement | null>>([]);
  const rafRef = useRef<number>(0);

  const updateSlideDepths = useCallback(() => {
    const track = trackRef.current;
    if (!track || !animateMotion) return;

    const trackRect = track.getBoundingClientRect();
    const trackCenter = trackRect.left + trackRect.width / 2;

    if (track.scrollLeft > 14) {
      setHasSwiped(true);
    }

    slideRefs.current.forEach((slide, idx) => {
      if (!slide) return;
      const rect = slide.getBoundingClientRect();
      const slideCenter = rect.left + rect.width / 2;
      const distance = slideCenter - trackCenter;
      const ratio = Math.min(1, Math.abs(distance) / Math.max(1, rect.width));

      const scale = 1 - 0.08 * ratio;
      const brightness = 1 - 0.4 * ratio;
      slide.style.transform = `scale(${scale.toFixed(4)})`;
      slide.style.filter = `brightness(${brightness.toFixed(3)})`;

      const img = imgRefs.current[idx];
      if (img) {
        const parallaxX = distance * -0.08;
        img.style.transform = `translate3d(${parallaxX.toFixed(2)}px, 0, 0) scale(1.06)`;
      }
    });
  }, [animateMotion]);

  useEffect(() => {
    updateSlideDepths();
    window.addEventListener('resize', updateSlideDepths, { passive: true });
    return () => {
      window.removeEventListener('resize', updateSlideDepths);
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, [updateSlideDepths, photos.length]);

  useEffect(() => {
    setLightboxIndex(null);
  }, [photos.length]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % photos.length));
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + photos.length) % photos.length,
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, photos.length]);

  if (photos.length === 0) {
    return null;
  }

  return (
    <section
      id="prestige-section-gallery"
      ref={(el) => {
        ref.current = el;
      }}
      className="py-6 space-y-5"
    >
      {/* En-tête Galerie avec badge spring & masques typographiques */}
      <div className="px-5 space-y-3">
        <span
          className="inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-[10.5px] font-semibold uppercase tracking-[0.26em] text-[#D8C7B9]"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.04)',
            borderColor: 'rgba(255, 255, 255, 0.14)',
            fontFamily: PRESTIGE_WEDDING_CONFIG.typography.editorialSans,
            ...(animateMotion
              ? {
                  opacity: hasEntered ? 1 : 0,
                  transform: hasEntered ? 'scale(1)' : 'scale(0.88)',
                  transitionProperty: 'transform, opacity',
                  transitionDuration: '600ms',
                  transitionTimingFunction: PRESTIGE_CURVES.spring,
                }
              : undefined),
          }}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#E8662B]" aria-hidden="true" />
          <span>GALLERY</span>
          <span className="h-1.5 w-1.5 rounded-full bg-[#E8662B]" aria-hidden="true" />
        </span>

        <h2
          className="text-[30px] sm:text-[34px] font-bold leading-[1.14] tracking-[-0.01em] text-white"
          style={{ fontFamily: PRESTIGE_WEDDING_CONFIG.typography.guestSans }}
        >
          <span className="block overflow-hidden">
            <span
              className="block"
              style={
                animateMotion
                  ? {
                      transform: hasEntered ? 'translate3d(0, 0, 0)' : 'translate3d(0, 100%, 0)',
                      transitionProperty: 'transform',
                      transitionDuration: '700ms',
                      transitionDelay: `${hasEntered ? 100 : 0}ms`,
                      transitionTimingFunction: PRESTIGE_CURVES.out,
                    }
                  : undefined
              }
            >
              Nos Moments
            </span>
          </span>
          <span className="block overflow-hidden">
            <span
              className="relative inline-block overflow-hidden"
              style={{
                color: '#EE7231',
                ...(animateMotion
                  ? {
                      transform: hasEntered ? 'translate3d(0, 0, 0)' : 'translate3d(0, 100%, 0)',
                      transitionProperty: 'transform',
                      transitionDuration: '700ms',
                      transitionDelay: `${hasEntered ? 220 : 0}ms`,
                      transitionTimingFunction: PRESTIGE_CURVES.out,
                    }
                  : undefined),
              }}
            >
              <span>Précieux</span>
              {animateMotion && hasEntered && (
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-[#F6DFC6]/45 to-transparent ${
                    !isInView ? 'prestige-offscreen' : ''
                  }`}
                  style={{
                    animation: 'prestigeSheenSweep 7s ease-in-out 900ms infinite',
                  }}
                />
              )}
            </span>
          </span>
        </h2>
      </div>

      {/* Carrousel tactile avec mise à l'échelle par proximité + parallaxe horizontale */}
      <div
        ref={trackRef}
        onScroll={() => {
          if (!animateMotion) {
            if ((trackRef.current?.scrollLeft ?? 0) > 14) setHasSwiped(true);
            return;
          }
          if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
          rafRef.current = window.requestAnimationFrame(updateSlideDepths);
        }}
        className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory px-5 pb-1 scroll-smooth"
        style={{
          scrollbarWidth: 'none',
          ...(animateMotion
            ? {
                opacity: hasEntered ? 1 : 0,
                transform: hasEntered ? 'translate3d(0, 0, 0)' : 'translate3d(0, 20px, 0)',
                transitionProperty: 'transform, opacity',
                transitionDuration: '750ms',
                transitionDelay: `${hasEntered ? 260 : 0}ms`,
                transitionTimingFunction: PRESTIGE_CURVES.out,
              }
            : undefined),
        }}
      >
        {photos.map((src, idx) => (
          <button
            key={`gallery_slide_${idx}`}
            ref={(el) => {
              slideRefs.current[idx] = el;
            }}
            type="button"
            onClick={() => setLightboxIndex(idx)}
            aria-label={`Agrandir la photo ${idx + 1} sur ${photos.length}`}
            className={`group relative snap-center shrink-0 overflow-hidden rounded-[24px] border text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EE7231] transition-[box-shadow] ${
              isDesktop ? 'w-[74%] aspect-[4/5]' : 'w-[86%] aspect-[3/4]'
            }`}
            style={{
              borderColor: 'rgba(255,255,255,0.12)',
              backgroundColor: palette.cardDarkBg,
              willChange: animateMotion ? 'transform, filter' : undefined,
            }}
          >
            <img
              ref={(el) => {
                imgRefs.current[idx] = el;
              }}
              src={src}
              alt={`${coupleLabel} (Moment ${idx + 1})`}
              loading={idx === 0 ? 'eager' : 'lazy'}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
              style={{
                transform: animateMotion ? 'scale(1.06)' : undefined,
                willChange: animateMotion ? 'transform' : undefined,
              }}
            />
          </button>
        ))}
      </div>

      {/* Indicateur SWIPE épuré qui s'efface après le premier glissement */}
      {photos.length > 1 && (
        <div
          className="flex justify-center px-5 pt-1 transition-opacity duration-500"
          style={{
            opacity: hasSwiped ? 0 : 1,
            pointerEvents: hasSwiped ? 'none' : 'auto',
          }}
        >
          <p
            className="inline-flex items-center gap-3 text-[10.5px] font-medium tracking-[0.34em] uppercase text-[#C8B8AA]"
            style={{ fontFamily: PRESTIGE_WEDDING_CONFIG.typography.editorialSans }}
          >
            <span className="h-px w-4 bg-[#C8B8AA]/55" aria-hidden="true" />
            <span>SWIPE</span>
            <ArrowRight
              className={`h-3.5 w-3.5 text-[#EE7231] ${!isInView ? 'prestige-offscreen' : ''}`}
              style={
                animateMotion && !hasSwiped
                  ? { animation: 'prestigeSwipeBounceTwice 2.2s ease-in-out infinite' }
                  : undefined
              }
              aria-hidden="true"
            />
          </p>
        </div>
      )}

      {/* Lightbox Plein Écran */}
      {lightboxIndex !== null && photos[lightboxIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Visionneuse photo"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/95 p-4"
          onClick={() => setLightboxIndex(null)}
        >
          <div
            className="flex w-full max-w-2xl items-center justify-between pb-3 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-xs font-medium tracking-wider text-white/75 tabular-nums">
              {lightboxIndex + 1} / {photos.length}
            </span>
            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              aria-label="Fermer la visionneuse"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div
            className="relative flex w-full max-w-2xl flex-1 items-center justify-center overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={photos[lightboxIndex]}
              alt={`${coupleLabel} — Vue agrandie ${lightboxIndex + 1}`}
              referrerPolicy="no-referrer"
              className="max-h-[76vh] w-auto max-w-full rounded-2xl object-contain shadow-2xl"
            />

            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((lightboxIndex - 1 + photos.length) % photos.length)
                  }
                  aria-label="Photo précédente"
                  className="absolute left-2 inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/65 text-white border border-white/25 hover:bg-black/85 cursor-pointer"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxIndex((lightboxIndex + 1) % photos.length)}
                  aria-label="Photo suivante"
                  className="absolute right-2 inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/65 text-white border border-white/25 hover:bg-black/85 cursor-pointer"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
