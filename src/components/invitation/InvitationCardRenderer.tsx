import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  MapPin,
  Music,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  EventMediaCategory,
  InvitationThemeVariant,
  PublicInvitationRecord,
} from '../../types/domain';
import {
  isLegacyCloudinaryUrl,
  optimizeCloudinaryUrl,
  parseEventMediaStoragePath,
  resolveEventAudioDisplayUrl,
  resolveEventMediaDisplayUrls,
  sanitizeEventMusicUrl,
} from '../../services/mediaService';
import { resolveShareableAppOrigin } from '../../lib/whatsappInvitation';
import {
  ANIMATION_DISTANCES,
  ANIMATION_EASINGS,
  ANIMATION_OPACITIES,
  ANIMATION_TIMINGS,
  SCROLL_OBSERVER_CONFIG,
} from './animated/animationConfig';
import {
  CalligraphicLoopDivider,
  ClockCircleIllustration,
  CoverCalligraphicDivider,
  DotQrCodeSvg,
  downloadInvitationQrPassPng,
  EmbossedRoseCornerSvg,
  FloralHeartMerciIllustration,
  MapAddressCircleIllustration,
  OpenBookIllustration,
  PinReferenceCircleIllustration,
  StationeryDivider,
  TwoGlassesIllustration,
  WhatsAppSvgIcon,
  WrappedGiftIllustration,
} from './InvitationOrnaments';

interface ThemeTokens {
  shellBg: string;
  cardBg: string;
  ink: string;
  mutedInk: string;
  primaryBtnBg: string;
  primaryBtnText: string;
  accentGold: string;
  qrInk: string;
  inputBg: string;
}

const THEME_MAP: Record<InvitationThemeVariant, ThemeTokens> = {
  champagne_espresso: {
    shellBg: '#6A4F3C',
    cardBg: '#EFECE8',
    ink: '#111111',
    mutedInk: '#3D2E23',
    primaryBtnBg: '#EBB64B',
    primaryBtnText: '#111111',
    accentGold: '#D6A954',
    qrInk: '#20155E',
    inputBg: '#DFC086',
  },
  ivoire_or: {
    shellBg: '#574231',
    cardBg: '#F6F0E6',
    ink: '#1B1511',
    mutedInk: '#5E4D3E',
    primaryBtnBg: '#EAD094',
    primaryBtnText: '#1B1511',
    accentGold: '#B8862D',
    qrInk: '#20155E',
    inputBg: '#EDD9AF',
  },
  violet_maison: {
    shellBg: '#2A1D3D',
    cardBg: '#F2EEF8',
    ink: '#1A1326',
    mutedInk: '#53446B',
    primaryBtnBg: '#6B35C4',
    primaryBtnText: '#FFFFFF',
    accentGold: '#8F63D8',
    qrInk: '#1F1652',
    inputBg: '#E6DDF7',
  },
};

function isSafeHttpsUrl(url?: string): url is string {
  return typeof url === 'string' && url.trim().startsWith('https://');
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.trim().replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return hex;
  }
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function splitCoupleNames(raw: string): { left: string; right: string | null } {
  const trimmed = raw.trim();
  const separatorMatch = trimmed.match(/^(.*?)(?:\s*&\s*|\s+\bet\b\s+|\s*[+/]\s*)(.+)$/i);
  if (separatorMatch) {
    const left = separatorMatch[1].trim();
    const right = separatorMatch[2].trim();
    if (left && right) {
      return { left, right };
    }
  }
  return { left: trimmed, right: null };
}

function splitFirstAndLastName(namePart: string): { firstName: string; lastName: string | null } {
  const trimmed = namePart.trim();
  const lastSpace = trimmed.lastIndexOf(' ');
  if (lastSpace <= 0) {
    return { firstName: trimmed, lastName: null };
  }
  const firstName = trimmed.slice(0, lastSpace).trim();
  const lastName = trimmed.slice(lastSpace + 1).trim();
  return {
    firstName: firstName || trimmed,
    lastName: lastName ? lastName.toUpperCase() : null,
  };
}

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

interface RevealContextValue {
  revealed: boolean;
  previewMode: boolean;
  reducedMotion: boolean;
}

const RevealContext = createContext<RevealContextValue>({
  revealed: true,
  previewMode: true,
  reducedMotion: false,
});

const RevealSection: React.FC<{
  children: React.ReactNode;
  previewMode?: boolean;
  className?: string;
  style?: React.CSSProperties;
  innerRef?: React.RefObject<HTMLElement | null>;
  initialRevealed?: boolean;
}> = ({ children, previewMode = false, className = '', style, innerRef, initialRevealed = false }) => {
  const localRef = useRef<HTMLElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [revealed, setRevealed] = useState(previewMode || initialRevealed);

  useEffect(() => {
    if (previewMode || initialRevealed || revealed) return;
    const node = localRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const isTallVisible =
            entry.isIntersecting &&
            entry.boundingClientRect.top <= window.innerHeight * 0.8;
          if (
            entry.isIntersecting &&
            (entry.intersectionRatio >= SCROLL_OBSERVER_CONFIG.cardTriggerThreshold || isTallVisible)
          ) {
            setRevealed(true);
            observer.disconnect();
            break;
          }
        }
      },
      {
        threshold: [0.1, SCROLL_OBSERVER_CONFIG.cardTriggerThreshold],
        rootMargin: '0px 0px -10px 0px',
      },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [previewMode, initialRevealed, revealed]);

  const animatedStyle: React.CSSProperties = previewMode
    ? style ?? {}
    : {
        opacity: revealed
          ? ANIMATION_OPACITIES.scrollCardFinal
          : ANIMATION_OPACITIES.scrollCardInitial,
        transform:
          revealed || reducedMotion
            ? 'translate3d(0, 0, 0)'
            : `translate3d(0, ${ANIMATION_DISTANCES.scrollCardTranslateY}px, 0)`,
        transitionProperty: 'transform, opacity',
        transitionDuration: `${
          reducedMotion
            ? ANIMATION_TIMINGS.reducedMotionFadeMs
            : ANIMATION_TIMINGS.scrollRevealDurationMs
        }ms`,
        transitionTimingFunction: ANIMATION_EASINGS.easeOut,
        willChange: revealed ? 'auto' : 'transform, opacity',
        ...style,
      };

  return (
    <RevealContext.Provider value={{ revealed: previewMode || revealed, previewMode, reducedMotion }}>
      <section
        ref={(el) => {
          localRef.current = el;
          if (innerRef) {
            innerRef.current = el;
          }
        }}
        className={className}
        style={animatedStyle}
      >
        {children}
      </section>
    </RevealContext.Provider>
  );
};

const RevealGroup: React.FC<{
  children: React.ReactNode;
  previewMode?: boolean;
  className?: string;
  style?: React.CSSProperties;
  threshold?: number;
}> = ({
  children,
  previewMode = false,
  className = '',
  style,
  threshold = SCROLL_OBSERVER_CONFIG.cardTriggerThreshold,
}) => {
  const groupRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [revealed, setRevealed] = useState(previewMode);

  useEffect(() => {
    if (previewMode || revealed) return;
    const node = groupRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const isTopInside =
            entry.isIntersecting &&
            entry.boundingClientRect.top <= window.innerHeight * 0.85;
          if (
            entry.isIntersecting &&
            (entry.intersectionRatio >= threshold || isTopInside)
          ) {
            setRevealed(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: [0.08, threshold], rootMargin: '0px 0px -10px 0px' },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [previewMode, revealed, threshold]);

  return (
    <RevealContext.Provider value={{ revealed: previewMode || revealed, previewMode, reducedMotion }}>
      <div ref={groupRef} className={className} style={style}>
        {children}
      </div>
    </RevealContext.Provider>
  );
};

const RevealItem: React.FC<{
  children: React.ReactNode;
  order?: number;
  className?: string;
}> = ({ children, order = 0, className = '' }) => {
  const { revealed, previewMode, reducedMotion } = useContext(RevealContext);

  if (previewMode) {
    return <div className={className}>{children}</div>;
  }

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

interface InvitationCardRendererProps {
  invitation: PublicInvitationRecord;
  previewMode?: boolean;
  previewVariant?: 'mobile' | 'desktop';
  heroLoop?: boolean;
  resolvedMediaUrls?: Record<string, string>;
  onSubmitRsvpAndDrinks?: (
    rsvpStatus: 'confirmed' | 'declined',
    selectedDrinks: string[],
    attendingCount: number,
    companionNames: string[],
  ) => Promise<void>;
  onSubmitGuestbook?: (authorName: string, message: string) => Promise<void>;
}

export const InvitationCardRenderer: React.FC<InvitationCardRendererProps> = ({
  invitation,
  previewMode = false,
  previewVariant,
  heroLoop = true,
  resolvedMediaUrls,
  onSubmitRsvpAndDrinks,
  onSubmitGuestbook,
}) => {
  const ev = invitation.eventSnapshot;
  const themeKey = ev.themeVariant || 'champagne_espresso';
  const baseTokens = THEME_MAP[themeKey];
  const custom = ev.customColors;
  const tokens: ThemeTokens = {
    ...baseTokens,
    cardBg: custom?.cardBg || baseTokens.cardBg,
    accentGold: custom?.accentColor || baseTokens.accentGold,
    ink: custom?.textColor || baseTokens.ink,
    primaryBtnBg: custom?.buttonColor || baseTokens.primaryBtnBg,
  };

  // Transparence nette (~62%) pour laisser voir nettement la photo du couple derrière chaque panneau
  const rawOpacity =
    typeof ev.cardOpacity === 'number' && Number.isFinite(ev.cardOpacity)
      ? Math.min(1, Math.max(0.25, ev.cardOpacity))
      : 0.62;
  const cardOpacity = themeKey !== 'violet_maison' && rawOpacity >= 1 ? 0.62 : rawOpacity;

  const panelSurfaceStyle: React.CSSProperties = {
    backgroundColor: cardOpacity < 1 ? hexToRgba(tokens.cardBg, cardOpacity) : tokens.cardBg,
    color: tokens.ink,
  };

  const ornamentStyle = ev.ornamentStyle || 'heart_dots';

  const [photoIdx, setPhotoIdx] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const [signedMediaUrls, setSignedMediaUrls] = useState<Record<string, string>>({});
  const [rsvpStatus, setRsvpStatus] = useState<'pending' | 'confirmed' | 'declined'>(
    invitation.rsvpStatus,
  );
  const [confirmChecked, setConfirmChecked] = useState<boolean>(
    invitation.rsvpStatus === 'confirmed',
  );
  const [attendingCount, setAttendingCount] = useState<number>(
    typeof invitation.attendingCount === 'number' && invitation.attendingCount > 0
      ? Math.min(invitation.maxEntries, invitation.attendingCount)
      : invitation.maxEntries,
  );
  const [companionInputs, setCompanionInputs] = useState<string[]>(
    invitation.companionNames ?? [],
  );
  const [selectedDrinks, setSelectedDrinks] = useState<string[]>(
    invitation.selectedDrinks ?? [],
  );
  const [savingRsvp, setSavingRsvp] = useState(false);
  const [downloadingQr, setDownloadingQr] = useState(false);
  const [rsvpFeedback, setRsvpFeedback] = useState<string | null>(null);
  const [drinksFeedback, setDrinksFeedback] = useState<string | null>(null);

  const [guestbookAuthor, setGuestbookAuthor] = useState(invitation.guestDisplayName);
  const [guestbookMessage, setGuestbookMessage] = useState('');
  const [sendingGuestbook, setSendingGuestbook] = useState(false);
  const [guestbookFeedback, setGuestbookFeedback] = useState<string | null>(null);

  const [resolvedMusicUrl, setResolvedMusicUrl] = useState<string>(() =>
    previewMode ? '' : sanitizeEventMusicUrl(ev.backgroundMusicUrl),
  );
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicMutedByUser, setMusicMutedByUser] = useState(false);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const musicMutedByUserRef = useRef(false);
  const musicFallbackAttemptedRef = useRef(false);

  const qrSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setRsvpStatus(invitation.rsvpStatus);
    setConfirmChecked(invitation.rsvpStatus === 'confirmed');
    setSelectedDrinks(invitation.selectedDrinks ?? []);
    setCompanionInputs(invitation.companionNames ?? []);
    setGuestbookAuthor(invitation.guestDisplayName);
    setAttendingCount(
      typeof invitation.attendingCount === 'number' && invitation.attendingCount > 0
        ? Math.min(invitation.maxEntries, invitation.attendingCount)
        : invitation.maxEntries,
    );
  }, [
    invitation.rsvpStatus,
    invitation.selectedDrinks,
    invitation.companionNames,
    invitation.attendingCount,
    invitation.maxEntries,
    invitation.guestDisplayName,
  ]);

  useEffect(() => {
    const candidateRefs = [
      ev.coverPhoto,
      ev.backgroundImagePath,
      ev.storyPhoto,
      ...(ev.galleryPhotos ?? []),
    ]
      .map((r) => (r ?? '').trim())
      .filter((r) => {
        if (!r) return false;
        if (resolvedMediaUrls?.[r]) return false;
        return parseEventMediaStoragePath(r) !== null;
      });

    if (candidateRefs.length === 0) return;

    let cancelled = false;
    void resolveEventMediaDisplayUrls(candidateRefs, { eventId: invitation.eventId })
      .then((resolved) => {
        if (!cancelled && Object.keys(resolved).length > 0) {
          setSignedMediaUrls((prev) => ({ ...prev, ...resolved }));
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [
    invitation.eventId,
    ev.coverPhoto,
    ev.backgroundImagePath,
    ev.storyPhoto,
    ev.galleryPhotos,
    resolvedMediaUrls,
  ]);

  const resolveDisplaySrc = (
    rawRef?: string,
    expectedCategory?: EventMediaCategory,
  ): string => {
    const trimmed = (rawRef ?? '').trim();
    if (!trimmed) return '';
    if (isLegacyCloudinaryUrl(trimmed)) {
      return optimizeCloudinaryUrl(trimmed);
    }
    const parsed = parseEventMediaStoragePath(trimmed);
    if (!parsed) return '';
    if (expectedCategory && parsed.category !== expectedCategory) {
      return '';
    }
    return (
      resolvedMediaUrls?.[parsed.path] ||
      signedMediaUrls[parsed.path] ||
      (expectedCategory === 'cover' && isSafeHttpsUrl(ev.coverOgSignedUrl) ? ev.coverOgSignedUrl : '')
    );
  };

  const rawGallery = (ev.galleryPhotos ?? [])
    .map((src) => resolveDisplaySrc(src, 'carousel'))
    .filter(Boolean);
  const resolvedCover = resolveDisplaySrc(ev.coverPhoto, 'cover');
  const resolvedBackground = resolveDisplaySrc(ev.backgroundImagePath, 'background');
  const resolvedStoryPhoto = resolveDisplaySrc(ev.storyPhoto, 'story');

  const photos = rawGallery.length > 0 ? rawGallery : resolvedCover ? [resolvedCover] : [];

  useEffect(() => {
    if (photos.length <= 1 || carouselPaused) return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const timerId = window.setInterval(() => {
      setPhotoIdx((prev) => (prev + 1) % photos.length);
    }, 4500);

    return () => {
      window.clearInterval(timerId);
    };
  }, [photos.length, carouselPaused]);

  const heroPhoto = resolvedCover || rawGallery[0] || null;
  const activePhoto = photos.length > 0 ? photos[photoIdx % photos.length] : null;
  const backdropPhoto = resolvedBackground || heroPhoto || activePhoto;

  // Apparition douce d'ouverture (uniquement sur l'invitation publique) :
  // Photo de fond seule au tout début, puis entrée progressive et calme de la couverture (sans jamais disparaître ensuite)
  const heroSectionRef = useRef<HTMLElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [heroRevealed, setHeroRevealed] = useState<boolean>(() => {
    if (previewMode) return true;
    if (typeof window !== 'undefined') {
      if (
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        return true;
      }
      if (window.scrollY > 24) return true;
    }
    return false;
  });

  // Préchargement de Photo A et Photo B dès le montage
  useEffect(() => {
    if (previewMode) return;
    const urls = [backdropPhoto, heroPhoto].filter((u): u is string => Boolean(u));
    const imgs = urls.map((src) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      return img;
    });
    return () => {
      imgs.length = 0;
    };
  }, [previewMode, backdropPhoto, heroPhoto]);

  // Musique de fond optionnelle : résolue et jouée UNIQUEMENT pendant la lecture de l'invitation publique active
  const canPlayPublicMusic =
    !previewMode &&
    invitation.status === 'active' &&
    Boolean(ev.backgroundMusicUrl || ev.backgroundMusicPath);

  useEffect(() => {
    musicFallbackAttemptedRef.current = false;
    if (!canPlayPublicMusic) {
      setResolvedMusicUrl('');
      setMusicPlaying(false);
      return;
    }

    const directSafe = sanitizeEventMusicUrl(ev.backgroundMusicUrl);
    if (directSafe) {
      setResolvedMusicUrl(directSafe);
      return;
    }

    let cancelled = false;
    void resolveEventAudioDisplayUrl(ev.backgroundMusicPath, ev.backgroundMusicUrl, invitation.eventId)
      .then((url) => {
        if (!cancelled) {
          setResolvedMusicUrl(url);
        }
      })
      .catch(() => {
        if (!cancelled) setResolvedMusicUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [canPlayPublicMusic, ev.backgroundMusicPath, ev.backgroundMusicUrl, invitation.eventId]);

  useEffect(() => {
    if (!canPlayPublicMusic || !resolvedMusicUrl) {
      setMusicPlaying(false);
      return;
    }

    const audio = musicAudioRef.current;
    if (!audio) return;

    let disposed = false;

    const removeGestureListeners = () => {
      window.removeEventListener('pointerdown', handleFirstGesture, true);
      window.removeEventListener('touchstart', handleFirstGesture, true);
      window.removeEventListener('touchend', handleFirstGesture, true);
      window.removeEventListener('click', handleFirstGesture, true);
      window.removeEventListener('keydown', handleFirstGesture, true);
    };

    const tryStartPlayback = () => {
      if (disposed || musicMutedByUserRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (!disposed) {
              setMusicPlaying(true);
              removeGestureListeners();
            }
          })
          .catch(() => {
            if (!disposed && !musicMutedByUserRef.current) {
              setMusicPlaying(false);
            }
          });
      }
    };

    function handleFirstGesture(event: Event) {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-cayo-music-toggle="true"]')) {
        return;
      }
      tryStartPlayback();
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        audio.pause();
        setMusicPlaying(false);
      } else if (document.visibilityState === 'visible' && !musicMutedByUserRef.current) {
        tryStartPlayback();
      }
    };

    const stopImmediately = () => {
      audio.pause();
      try {
        audio.currentTime = 0;
      } catch {
        // ignore seek errors before metadata load
      }
      setMusicPlaying(false);
    };

    const onPlay = () => {
      if (!disposed) {
        setMusicPlaying(true);
        removeGestureListeners();
      }
    };
    const onPause = () => {
      if (!disposed) setMusicPlaying(false);
    };

    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', stopImmediately);
    window.addEventListener('beforeunload', stopImmediately);
    window.addEventListener('pointerdown', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener('touchend', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener('click', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', handleFirstGesture, { capture: true });

    tryStartPlayback();

    return () => {
      disposed = true;
      removeGestureListeners();
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', stopImmediately);
      window.removeEventListener('beforeunload', stopImmediately);
      stopImmediately();
    };
  }, [canPlayPublicMusic, resolvedMusicUrl]);

  const handleBackgroundMusicError = () => {
    if (musicFallbackAttemptedRef.current || !ev.backgroundMusicPath) return;
    musicFallbackAttemptedRef.current = true;
    void resolveEventAudioDisplayUrl(ev.backgroundMusicPath, null, invitation.eventId)
      .then((fallbackUrl) => {
        if (fallbackUrl && fallbackUrl !== resolvedMusicUrl) {
          setResolvedMusicUrl(fallbackUrl);
        }
      })
      .catch(() => undefined);
  };

  const handleToggleBackgroundMusic = () => {
    const audio = musicAudioRef.current;
    if (!audio || !resolvedMusicUrl) return;

    if (musicPlaying && !audio.paused) {
      musicMutedByUserRef.current = true;
      setMusicMutedByUser(true);
      audio.pause();
      setMusicPlaying(false);
    } else {
      musicMutedByUserRef.current = false;
      setMusicMutedByUser(false);
      const p = audio.play();
      if (p && typeof p.then === 'function') {
        p.then(() => setMusicPlaying(true)).catch(() => setMusicPlaying(false));
      }
    }
  };

  useEffect(() => {
    if (previewMode || reducedMotion) {
      setHeroRevealed(true);
      return;
    }
    if (!heroLoop) {
      setHeroRevealed(true);
      return;
    }
    if (heroRevealed) return;

    let raf1 = 0;
    let raf2 = 0;
    const timerId = window.setTimeout(() => {
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setHeroRevealed(true);
        });
      });
    }, ANIMATION_TIMINGS.heroBackdropInitialDelayMs);

    return () => {
      window.clearTimeout(timerId);
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [previewMode, reducedMotion, heroLoop, heroRevealed]);

  const showCover = previewMode || reducedMotion || heroRevealed;
  const makeHeroRevealStyle = (
    offsetY: number,
    delayMs = 0,
    durationMs: number = ANIMATION_TIMINGS.heroEntranceDurationMs,
  ): React.CSSProperties =>
    previewMode || reducedMotion
      ? {}
      : {
          opacity: showCover ? 1 : 0,
          transform: showCover ? 'translate3d(0, 0, 0)' : `translate3d(0, ${offsetY}px, 0)`,
          transitionProperty: 'transform, opacity',
          transitionDuration: `${durationMs}ms`,
          transitionDelay: `${showCover ? delayMs : 0}ms`,
          transitionTimingFunction: ANIMATION_EASINGS.easeOut,
        };

  const softDrinks = (invitation.drinksSnapshot ?? []).filter((d) => d.category === 'soft');
  const alcoholDrinks = (invitation.drinksSnapshot ?? []).filter((d) => d.category === 'alcohol');
  const sortedProgram = [...(invitation.programSnapshot ?? [])].sort(
    (a, b) => a.sortOrder - b.sortOrder,
  );

  const invitationOrigin = resolveShareableAppOrigin(
    typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '',
  );
  const qrPayload = invitationOrigin
    ? `${invitationOrigin}/i/${encodeURIComponent(invitation.publicToken)}?v=${invitation.qrVersion}`
    : `/i/${encodeURIComponent(invitation.publicToken)}?v=${invitation.qrVersion}`;

  const requiredCompanionSlots = Math.max(0, attendingCount - 1);
  const normalizedCompanions = Array.from({ length: requiredCompanionSlots }, (_, idx) =>
    (companionInputs[idx] ?? '').trim(),
  ).filter(Boolean);

  const handleRsvpClick = async (nextRsvp: 'confirmed' | 'declined') => {
    if (nextRsvp === 'confirmed' && !confirmChecked) {
      setConfirmChecked(true);
    }
    const effectiveAttending = nextRsvp === 'confirmed' ? attendingCount : 0;
    const effectiveCompanions = nextRsvp === 'confirmed' ? normalizedCompanions : [];

    if (previewMode || !onSubmitRsvpAndDrinks) {
      setRsvpStatus(nextRsvp);
      setConfirmChecked(nextRsvp === 'confirmed');
      setRsvpFeedback(
        nextRsvp === 'confirmed'
          ? `Aperçu : présence confirmée (${effectiveAttending} pers.).`
          : 'Aperçu : absence enregistrée.',
      );
      return;
    }
    setSavingRsvp(true);
    setRsvpFeedback(null);
    try {
      await onSubmitRsvpAndDrinks(
        nextRsvp,
        selectedDrinks,
        effectiveAttending,
        effectiveCompanions,
      );
      setRsvpStatus(nextRsvp);
      setConfirmChecked(nextRsvp === 'confirmed');
      setRsvpFeedback(
        nextRsvp === 'confirmed'
          ? `Présence confirmée pour ${effectiveAttending} personne(s).`
          : 'Absence enregistrée. Merci de nous avoir prévenus.',
      );
    } catch {
      setRsvpFeedback('Impossible d’enregistrer votre réponse pour le moment.');
    } finally {
      setSavingRsvp(false);
    }
  };

  const handleDownloadQrPass = async () => {
    if (previewMode || downloadingQr) return;
    setDownloadingQr(true);
    try {
      await downloadInvitationQrPassPng({
        qrPayload,
        shortCode: invitation.shortCode,
        guestName: invitation.guestDisplayName,
        eventTitle: ev.coupleNames || ev.title,
        tableName: invitation.tableName,
        validatedEntries: invitation.validatedEntries,
        maxEntries: invitation.maxEntries,
        accentGold: tokens.accentGold,
        inkColor: tokens.qrInk,
        cardBg: tokens.cardBg,
      });
    } finally {
      setDownloadingQr(false);
    }
  };

  const toggleDrink = (label: string) => {
    setDrinksFeedback(null);
    setSelectedDrinks((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label],
    );
  };

  const handleSendDrinks = async () => {
    const effectiveRsvp = rsvpStatus === 'declined' ? 'declined' : 'confirmed';
    const effectiveAttending = effectiveRsvp === 'confirmed' ? attendingCount : 0;
    if (previewMode || !onSubmitRsvpAndDrinks) {
      setDrinksFeedback('Aperçu : préférences de boissons sélectionnées.');
      return;
    }
    setSavingRsvp(true);
    setDrinksFeedback(null);
    try {
      await onSubmitRsvpAndDrinks(
        effectiveRsvp,
        selectedDrinks,
        effectiveAttending,
        effectiveRsvp === 'confirmed' ? normalizedCompanions : [],
      );
      setRsvpStatus(effectiveRsvp);
      setConfirmChecked(effectiveRsvp === 'confirmed');
      setDrinksFeedback('Vos choix de boissons ont bien été enregistrés.');
    } catch {
      setDrinksFeedback('Impossible d’enregistrer vos choix de boissons.');
    } finally {
      setSavingRsvp(false);
    }
  };

  const handleSendGuestbook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestbookMessage.trim() || guestbookMessage.trim().length < 2) {
      setGuestbookFeedback('Veuillez écrire un message avant d’envoyer.');
      return;
    }
    if (previewMode || !onSubmitGuestbook) {
      setGuestbookFeedback('Aperçu : votre message sera ajouté au livre d’or.');
      setGuestbookMessage('');
      return;
    }
    setSendingGuestbook(true);
    setGuestbookFeedback(null);
    try {
      await onSubmitGuestbook(
        guestbookAuthor.trim() || invitation.guestDisplayName,
        guestbookMessage.trim(),
      );
      setGuestbookMessage('');
      setGuestbookFeedback('Merci infiniment ! Votre mot a été enregistré.');
    } catch {
      setGuestbookFeedback('Impossible d’envoyer votre message pour le moment.');
    } finally {
      setSendingGuestbook(false);
    }
  };

  const whatsappClean = (ev.whatsappNumber || '').replace(/[^0-9]/g, '');
  const { left: coupleLeftRaw, right: coupleRightRaw } = splitCoupleNames(
    ev.coupleNames || ev.title,
  );
  const leftSplit = splitFirstAndLastName(coupleLeftRaw);
  const rightSplit = coupleRightRaw ? splitFirstAndLastName(coupleRightRaw) : null;
  const coverDateDisplay = (ev.eventDateLabel || '').trim();
  const displayTime = (ev.receptionTime || ev.eventTimeLabel || ev.ceremonyTime || '').trim();
  const displayAddressTitle = (ev.receptionVenue || ev.venueName || '').trim();
  const displayAddressSub = (ev.receptionAddress || '').trim();
  const displayReference = [ev.ceremonyVenue, ev.ceremonyAddress, ev.venueCity]
    .map((s) => (s || '').trim())
    .filter(Boolean)
    .filter((item, idx, arr) => arr.indexOf(item) === idx)
    .join(' · ');

  const isDesktopForced = previewVariant === 'desktop';
  const isMobileForced = previewVariant === 'mobile';
  const rx = (mobileCls: string, responsiveCls: string) =>
    isMobileForced ? mobileCls : responsiveCls;

  const innerColumnWidthClass = isMobileForced
    ? 'max-w-[430px]'
    : isDesktopForced
      ? 'max-w-[500px]'
      : 'max-w-[440px] sm:max-w-[480px]';

  const currentYear = new Date().getFullYear();

  return (
    <div
      className={`cayo-invitation-scope relative min-h-full w-full ${
        previewMode ? '' : 'overflow-x-clip'
      }`}
      style={{
        backgroundColor: tokens.shellBg,
        fontFamily: 'var(--font-invitation-sans)',
      }}
    >
      {/* Arrière-plan photo fixe pleine largeur du haut jusqu'en bas (sans barres latérales sur les côtés) */}
      <div
        className={`${
          previewMode
            ? 'sticky top-0 left-0 right-0 h-[720px] -mb-[720px] w-full'
            : 'fixed inset-0 h-[100dvh] w-full [transform:translateZ(0)]'
        } pointer-events-none z-0 overflow-hidden`}
        aria-hidden="true"
      >
        {backdropPhoto ? (
          <>
            <img
              src={backdropPhoto}
              alt=""
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-[50%_20%]"
            />
            <div
              className="absolute inset-0"
              style={{
                background: 'rgba(66, 46, 32, 0.16)',
              }}
            />
          </>
        ) : (
          <div
            className="h-full w-full"
            style={{
              background: `radial-gradient(circle at 50% 25%, rgba(214,169,84,0.22), transparent 55%), ${tokens.shellBg}`,
            }}
          />
        )}
      </div>

      {/* Bouton WhatsApp flottant en bas à droite en mode aperçu (toujours visible dès la couverture) */}
      {previewMode && (
        <div className="pointer-events-none sticky top-0 left-0 right-0 z-40 h-[720px] -mb-[720px] flex items-end justify-end p-4">
          {whatsappClean ? (
            <a
              href={`https://wa.me/${whatsappClean}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Contacter l'organisation sur WhatsApp"
              className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full border-[2.5px] border-white bg-[#25D366] text-white shadow-[0_6px_18px_rgba(0,0,0,0.34)] hover:bg-[#1EB958] transition-transform active:scale-95"
            >
              <WhatsAppSvgIcon className="h-8 w-8" />
            </a>
          ) : (
            <span
              aria-label="Bouton WhatsApp (configurez un numéro WhatsApp pour l’activer)"
              className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full border-[2.5px] border-white bg-[#25D366] text-white shadow-[0_6px_18px_rgba(0,0,0,0.34)]"
            >
              <WhatsAppSvgIcon className="h-8 w-8" />
            </span>
          )}
        </div>
      )}

      {/* Colonne éditoriale centrée flottant au-dessus de l'arrière-plan photo pleine largeur */}
      <div
        className={`relative z-10 mx-auto w-full ${innerColumnWidthClass} min-h-full ${rx(
          'px-3',
          'px-3 sm:px-4',
        )} pb-5`}
      >
        <div>
          {/* ================================================================ */}
          {/* SECTION 1 — COUVERTURE                                           */}
          {/* ================================================================ */}
          <header
            ref={heroSectionRef}
            className={`relative ${rx('-mx-3 px-1.5', '-mx-3 sm:-mx-4 px-1.5 sm:px-2.5')} pt-4 pb-6 text-center text-white`}
          >
            {/* Voile chaud dégradé sur le haut pour la lisibilité sans couper les côtés */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(46,32,21,0.56) 0%, rgba(46,32,21,0.16) 52%, rgba(46,32,21,0.28) 100%)',
                ...makeHeroRevealStyle(0, 0, ANIMATION_TIMINGS.heroEntranceDurationMs + 50),
              }}
              aria-hidden="true"
            />

            <div className="relative z-10">
              <div
                style={makeHeroRevealStyle(
                  ANIMATION_DISTANCES.heroTitleTranslateY,
                  ANIMATION_TIMINGS.heroElementStaggerMs * 0.7,
                )}
              >
                <h1
                  className={`${rx(
                    'text-[50px]',
                    'text-[50px] sm:text-[58px]',
                  )} leading-[0.9] font-normal tracking-normal text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.42)]`}
                  style={{ fontFamily: 'var(--font-invitation-flourish)' }}
                >
                  Invitation
                </h1>

                <CoverCalligraphicDivider
                  color="#FFFFFF"
                  width={isMobileForced ? 242 : 254}
                  className="mt-0.5 mb-5 drop-shadow-[0_1px_3px_rgba(0,0,0,0.35)]"
                />
              </div>

              {/* Grande photographie des mariés : cadre généreux, angles haut-gauche & bas-droite carrés, haut-droite & bas-gauche arrondis */}
              <div className="px-0">
                <div
                  className={`relative w-full overflow-hidden shadow-[0_14px_34px_rgba(0,0,0,0.36)] ${
                    isMobileForced
                      ? 'aspect-[3/4.45] min-h-[505px]'
                      : 'aspect-[3/4.4] min-h-[515px] sm:min-h-[570px]'
                  }`}
                  style={{
                    borderTopLeftRadius: '0px',
                    borderTopRightRadius: '195px 245px',
                    borderBottomLeftRadius: '170px 245px',
                    borderBottomRightRadius: '0px',
                    backgroundColor: '#2F2620',
                    ...makeHeroRevealStyle(
                      ANIMATION_DISTANCES.heroArchCardTranslateY,
                      ANIMATION_TIMINGS.heroElementStaggerMs * 1.3,
                      ANIMATION_TIMINGS.heroEntranceDurationMs + 50,
                    ),
                  }}
                >
                  {heroPhoto ? (
                    <img
                      src={heroPhoto}
                      alt={ev.coupleNames || ev.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-[50%_18%]"
                    />
                  ) : (
                    <div
                      className="h-full w-full flex items-center justify-center"
                      style={{
                        background: `radial-gradient(circle at 50% 40%, ${tokens.accentGold}36, #2E2017 75%)`,
                      }}
                    >
                      <Sparkles className="h-12 w-12 text-white/40" />
                    </div>
                  )}

                  {/* Voile sombre doux en bas pour faire ressortir la calligraphie blanche */}
                  <div
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-60"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(16,12,10,0) 0%, rgba(16,12,10,0.44) 48%, rgba(12,9,8,0.84) 100%)',
                    }}
                  />

                  {/* Noms des mariés en calligraphie filigranée + noms de famille droits en gras + date + ornement */}
                  <div
                    className={`absolute ${rx(
                      'inset-x-3 bottom-2.5',
                      'inset-x-3 sm:inset-x-4 bottom-2.5 sm:bottom-3.5',
                    )} text-white`}
                    style={makeHeroRevealStyle(
                      ANIMATION_DISTANCES.heroInnerTextTranslateY,
                      ANIMATION_TIMINGS.heroElementStaggerMs * 2.5,
                    )}
                  >
                    {rightSplit ? (
                      <div className="relative">
                        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-0">
                          {/* Mariée / premier nom (positionné plus haut à gauche) */}
                          <div className="min-w-0 pl-2 text-center pb-14 sm:pb-16">
                            <p
                              className={`${rx(
                                'text-[34px]',
                                'text-[34px] sm:text-[40px]',
                              )} leading-[0.9] font-normal drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]`}
                              style={{ fontFamily: 'var(--font-invitation-flourish)' }}
                            >
                              {leftSplit.firstName}
                            </p>
                            {leftSplit.lastName && (
                              <p
                                className={`mt-1 ${rx(
                                  'text-[12px]',
                                  'text-[12px] sm:text-[13.5px]',
                                )} font-extrabold not-italic tracking-[0.05em] uppercase leading-none drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]`}
                                style={{ fontFamily: 'var(--font-invitation-heading)' }}
                              >
                                {leftSplit.lastName}
                              </p>
                            )}
                          </div>

                          {/* Esperluette centrale calligraphiée et décalée en diagonale entre les deux noms */}
                          <span
                            className={`${rx(
                              'text-[36px]',
                              'text-[36px] sm:text-[42px]',
                            )} leading-none pb-9 sm:pb-10 -mx-0.5 text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.72)]`}
                            style={{ fontFamily: 'var(--font-invitation-flourish)' }}
                          >
                            &amp;
                          </span>

                          {/* Marié / second nom (positionné plus bas à droite) */}
                          <div className="min-w-0 text-center pb-1">
                            <p
                              className={`${rx(
                                'text-[35px]',
                                'text-[35px] sm:text-[41px]',
                              )} leading-[0.9] font-normal drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]`}
                              style={{ fontFamily: 'var(--font-invitation-flourish)' }}
                            >
                              {rightSplit.firstName}
                            </p>
                            {rightSplit.lastName && (
                              <p
                                className={`mt-1 ${rx(
                                  'text-[12px]',
                                  'text-[12px] sm:text-[13.5px]',
                                )} font-extrabold not-italic tracking-[0.05em] uppercase leading-none drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]`}
                                style={{ fontFamily: 'var(--font-invitation-heading)' }}
                              >
                                {rightSplit.lastName}
                              </p>
                            )}
                          </div>
                        </div>

                        {coverDateDisplay && (
                          <p
                            className={`mt-2 ml-auto max-w-[74%] ${rx(
                              'pr-1 text-[19px]',
                              'pr-1 sm:pr-2 text-[19px] sm:text-[23px]',
                            )} leading-tight text-right text-white drop-shadow-[0_2px_5px_rgba(0,0,0,0.7)]`}
                            style={{ fontFamily: 'var(--font-invitation-script)' }}
                          >
                            {coverDateDisplay}
                          </p>
                        )}

                        <div className="mt-1 flex justify-end pr-0.5">
                          <CoverCalligraphicDivider
                            color="#FFFFFF"
                            width={isMobileForced ? 154 : 168}
                            align="right"
                            className="my-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.55)]"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="relative">
                        <div className="pl-5 pb-6 text-center">
                          <p
                            className={`${rx(
                              'text-[34px]',
                              'text-[34px] sm:text-[40px]',
                            )} leading-[0.92] font-normal drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]`}
                            style={{ fontFamily: 'var(--font-invitation-flourish)' }}
                          >
                            {leftSplit.firstName}
                          </p>
                          {leftSplit.lastName && (
                            <p
                              className="mt-1 text-[13px] font-extrabold not-italic tracking-[0.05em] uppercase drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]"
                              style={{ fontFamily: 'var(--font-invitation-heading)' }}
                            >
                              {leftSplit.lastName}
                            </p>
                          )}
                        </div>
                        {coverDateDisplay && (
                          <p
                            className={`mt-1 ml-auto max-w-[74%] ${rx(
                              'pr-1 text-[19px]',
                              'pr-1 sm:pr-2 text-[19px] sm:text-[23px]',
                            )} leading-tight text-right text-white drop-shadow-[0_2px_5px_rgba(0,0,0,0.7)]`}
                            style={{ fontFamily: 'var(--font-invitation-script)' }}
                          >
                            {coverDateDisplay}
                          </p>
                        )}
                        <div className="mt-1 flex justify-end pr-0.5">
                          <CoverCalligraphicDivider
                            color="#FFFFFF"
                            width={isMobileForced ? 154 : 168}
                            align="right"
                            className="my-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.55)]"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </header>

          {/* Sections 2 à 8 : panneaux crème/ivoire translucides séparés par des respirations montrant la photo */}
          <div className="space-y-5">
            {/* ================================================================ */}
            {/* SECTIONS 2 & 3 UNIFIÉES — PRÉSENTATION INVITÉ & SOIRÉE           */}
            {/* ================================================================ */}
            <RevealSection
              previewMode={previewMode}
              initialRevealed
              className={`rounded-none ${rx('px-3.5 pt-2.5 pb-8', 'px-4 sm:px-6 pt-3 pb-9')} text-center shadow-[0_6px_22px_rgba(0,0,0,0.12)]`}
              style={{
                ...panelSurfaceStyle,
                ...makeHeroRevealStyle(
                  ANIMATION_DISTANCES.heroBottomStripTranslateY,
                  ANIMATION_TIMINGS.heroElementStaggerMs * 2.1,
                ),
              }}
            >
              {/* Nom de l'invité collé en haut du panneau */}
              <div
                style={makeHeroRevealStyle(
                  ANIMATION_DISTANCES.heroInnerTextTranslateY,
                  ANIMATION_TIMINGS.heroElementStaggerMs * 2.7,
                )}
              >
                <h2
                  className={`${rx('text-[25px]', 'text-[25px] sm:text-[28px]')} font-bold tracking-[-0.01em] leading-tight`}
                  style={{
                    fontFamily: 'var(--font-invitation-guest)',
                    color: tokens.ink === '#111111' ? '#3B3B3B' : tokens.ink,
                  }}
                >
                  {invitation.guestDisplayName}
                </h2>

                {normalizedCompanions.length > 0 && (
                  <p className="mt-1 text-xs font-medium" style={{ color: tokens.mutedInk }}>
                    Accompagné(e) de : {normalizedCompanions.join(', ')}
                  </p>
                )}

                <div className="-mt-1 mb-2.5">
                  <StationeryDivider
                    style={ornamentStyle}
                    color={tokens.ink}
                    accentColor={tokens.accentGold}
                  />
                </div>
              </div>

              <RevealGroup previewMode={previewMode} threshold={0.18}>
                <RevealItem order={0}>
                  <p
                    className="mt-1 text-[14.5px] sm:text-[15px] font-normal leading-[1.46] max-w-[332px] mx-auto whitespace-pre-line"
                    style={{ fontFamily: 'var(--font-invitation-sans)', color: tokens.ink }}
                  >
                    {ev.introText?.trim() ||
                      'Les familles ont l’immense joie de vous convier à partager ce moment unique et précieux à nos côtés.'}
                  </p>
                </RevealItem>

                {(ev.storyText?.trim() || resolvedStoryPhoto || rawGallery.length > 1) && (
                  <RevealItem order={1} className="mt-5 pt-4 border-t border-black/10 space-y-4">
                    {ev.storyText?.trim() && ev.storyText.trim() !== ev.introText?.trim() && (
                      <p
                        className="text-[13.5px] leading-relaxed max-w-[350px] mx-auto whitespace-pre-line"
                        style={{ color: tokens.mutedInk }}
                      >
                        {ev.storyText.trim()}
                      </p>
                    )}

                    {resolvedStoryPhoto && (
                      <div className="mx-auto max-w-[250px] aspect-[4/3.5] overflow-hidden border border-black/15 shadow-sm">
                        <img
                          src={resolvedStoryPhoto}
                          alt={ev.storyTitle || ev.coupleNames}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover object-[50%_20%]"
                        />
                      </div>
                    )}

                    {rawGallery.length > 1 && (
                      <div
                        className="pt-1"
                        onMouseEnter={() => setCarouselPaused(true)}
                        onMouseLeave={() => setCarouselPaused(false)}
                      >
                        <div className="relative mx-auto max-w-[260px] aspect-[4/4.2] overflow-hidden border border-black/15 shadow-sm">
                          <img
                            src={activePhoto!}
                            alt={ev.coupleNames}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover object-[50%_20%]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setPhotoIdx((i) => (i - 1 + photos.length) % photos.length)
                            }
                            aria-label="Photo précédente"
                            className="absolute left-2 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/65 cursor-pointer"
                          >
                            <ChevronLeft className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPhotoIdx((i) => (i + 1) % photos.length)}
                            aria-label="Photo suivante"
                            className="absolute right-2 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/65 cursor-pointer"
                          >
                            <ChevronRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </RevealItem>
                )}
              </RevealGroup>

              {/* Partie Soirée dans le prolongement direct du panneau avec ses deux barres verticales noires */}
              <RevealGroup
                previewMode={previewMode}
                threshold={0.14}
                className={`mt-10 sm:mt-12 mx-1 sm:mx-2 border-x-[3.5px] ${rx('px-2', 'px-2 sm:px-4')} pt-8 pb-3`}
                style={{ borderColor: hexToRgba(tokens.ink, 0.92) }}
              >
                <RevealItem order={0}>
                  <h2
                    className={`${rx('text-[58px]', 'text-[58px] sm:text-[66px]')} leading-[0.86] font-normal`}
                    style={{
                      fontFamily: 'var(--font-invitation-script)',
                      color: tokens.ink === '#111111' ? '#0D1528' : tokens.ink,
                    }}
                  >
                    {ev.receptionTitle?.trim() || 'Soirée'}
                  </h2>

                  {ev.ceremonyTitle?.trim() && (
                    <p
                      className={`mt-1.5 ${rx('text-[16px]', 'text-[16px] sm:text-[17px]')} font-bold leading-tight`}
                      style={{ fontFamily: 'var(--font-invitation-serif)', color: tokens.ink }}
                    >
                      {ev.ceremonyTitle.trim()}
                    </p>
                  )}
                </RevealItem>

                <RevealItem order={1}>
                  <div className="mt-1 mb-5">
                    <StationeryDivider
                      style={ornamentStyle}
                      color={tokens.ink}
                      accentColor={tokens.accentGold}
                      withHeart
                    />
                  </div>
                </RevealItem>

                {/* Lignes horizontales [Icône circulaire | fine barre verticale noire | Texte] */}
                <div className="mt-5 max-w-[318px] mx-auto space-y-6 text-left">
                  {/* Heure */}
                  <RevealItem order={2}>
                    <div className="flex items-stretch gap-2.5">
                      <div
                        className="shrink-0 flex items-center pr-2.5 py-0.5 border-r"
                        style={{ borderColor: hexToRgba(tokens.ink, 0.72) }}
                      >
                        <ClockCircleIllustration color={tokens.ink} size={56} />
                      </div>
                      <div className="min-w-0 flex-1 flex flex-col justify-center">
                        <p
                          className="text-[16px] leading-tight"
                          style={{ fontFamily: 'var(--font-invitation-serif)', color: tokens.ink }}
                        >
                          Heure ·
                        </p>
                        <p
                          className={`mt-0.5 ${rx('text-[24px]', 'text-[24px] sm:text-[27px]')} font-bold leading-tight tabular-nums`}
                          style={{ fontFamily: 'var(--font-invitation-serif)', color: tokens.ink }}
                        >
                          {displayTime || 'À confirmer'}
                        </p>
                        {ev.ceremonyTime?.trim() &&
                          ev.receptionTime?.trim() &&
                          ev.ceremonyTime.trim() !== ev.receptionTime.trim() && (
                            <p
                              className="mt-0.5 text-[11.5px]"
                              style={{ fontFamily: 'var(--font-invitation-serif)', color: tokens.mutedInk }}
                            >
                              {ev.ceremonyTitle || 'Cérémonie'} : {ev.ceremonyTime.trim()}
                            </p>
                          )}
                      </div>
                    </div>
                  </RevealItem>

                  {/* Adresse */}
                  <RevealItem order={3}>
                    <div className="flex items-stretch gap-2.5">
                      <div
                        className="shrink-0 flex items-center pr-2.5 py-0.5 border-r"
                        style={{ borderColor: hexToRgba(tokens.ink, 0.72) }}
                      >
                        <MapAddressCircleIllustration color={tokens.ink} size={56} />
                      </div>
                      <div className="min-w-0 flex-1 flex flex-col justify-center">
                        <p
                          className="text-[16px] leading-tight"
                          style={{ fontFamily: 'var(--font-invitation-serif)', color: tokens.ink }}
                        >
                          Adresse :
                        </p>
                        {displayAddressTitle || displayAddressSub ? (
                          <>
                            {displayAddressTitle && (
                              <p
                                className={`mt-1 ${rx('text-[12.5px]', 'text-[12.5px] sm:text-[13.5px]')} font-bold leading-snug text-center`}
                                style={{ fontFamily: 'var(--font-invitation-serif)', color: tokens.ink }}
                              >
                                {displayAddressTitle}
                              </p>
                            )}
                            {displayAddressSub && (
                              <p
                                className="mt-0.5 text-[13px] sm:text-[13.5px] leading-snug text-center whitespace-pre-line"
                                style={{ fontFamily: 'var(--font-invitation-serif)', color: tokens.ink }}
                              >
                                {displayAddressSub}
                              </p>
                            )}
                          </>
                        ) : (
                          <p
                            className="mt-0.5 text-[13.5px] font-semibold leading-snug"
                            style={{ fontFamily: 'var(--font-invitation-serif)', color: tokens.mutedInk }}
                          >
                            À confirmer
                          </p>
                        )}
                        {isSafeHttpsUrl(ev.receptionMapsUrl) && (
                          <a
                            href={ev.receptionMapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold underline underline-offset-2 hover:opacity-75"
                            style={{ color: tokens.ink }}
                          >
                            <MapPin className="h-3 w-3 shrink-0" />
                            <span>Itinéraire Maps</span>
                            <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                          </a>
                        )}
                      </div>
                    </div>
                  </RevealItem>

                  {/* Référence */}
                  {(displayReference || isSafeHttpsUrl(ev.ceremonyMapsUrl)) && (
                    <RevealItem order={4}>
                      <div className="flex items-stretch gap-2.5">
                        <div
                          className="shrink-0 flex items-center pr-2.5 py-0.5 border-r"
                          style={{ borderColor: hexToRgba(tokens.ink, 0.72) }}
                        >
                          <PinReferenceCircleIllustration color={tokens.ink} size={56} />
                        </div>
                        <div className="min-w-0 flex-1 flex flex-col justify-center">
                          <p
                            className="text-[16px] leading-tight"
                            style={{ fontFamily: 'var(--font-invitation-serif)', color: tokens.ink }}
                          >
                            Référence :
                          </p>
                          <p
                            className="mt-1 text-[14px] sm:text-[14.5px] leading-snug text-center"
                            style={{ fontFamily: 'var(--font-invitation-serif)', color: tokens.ink }}
                          >
                            {displayReference || ev.venueCity || ev.venueName}
                          </p>
                          {isSafeHttpsUrl(ev.ceremonyMapsUrl) &&
                            ev.ceremonyMapsUrl !== ev.receptionMapsUrl && (
                              <a
                                href={ev.ceremonyMapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold underline underline-offset-2 hover:opacity-75"
                                style={{ color: tokens.ink }}
                              >
                                <MapPin className="h-3 w-3 shrink-0" />
                                <span>Itinéraire cérémonie</span>
                                <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                              </a>
                            )}
                        </div>
                      </div>
                    </RevealItem>
                  )}
                </div>

                {/* Étapes de programme supplémentaires si configurées en base */}
                {sortedProgram.length > 0 && (
                  <RevealItem order={5} className="mt-5 pt-4 border-t border-black/15 text-left max-w-[275px] mx-auto space-y-2">
                    {sortedProgram.map((step) => (
                      <div key={step.id} className="flex items-start gap-2.5 text-[12.5px]">
                        <span
                          className="font-mono text-[11px] font-bold shrink-0 pt-0.5 tabular-nums"
                          style={{ color: tokens.mutedInk }}
                        >
                          {step.timeLabel}
                        </span>
                        <div>
                          <p className="font-semibold leading-snug" style={{ color: tokens.ink }}>
                            {step.title}
                          </p>
                          {step.description && (
                            <p className="text-[11px] mt-0.5 leading-relaxed" style={{ color: tokens.mutedInk }}>
                              {step.description}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </RevealItem>
                )}
              </RevealGroup>
            </RevealSection>

            {/* ================================================================ */}
            {/* SECTION 4 — CONFIRMATION ET QR CODE                              */}
            {/* ================================================================ */}
            <RevealSection
              innerRef={qrSectionRef}
              previewMode={previewMode}
              className={`rounded-none ${rx('px-3.5 py-8', 'px-4 sm:px-6 py-9 sm:py-10')} text-center shadow-[0_6px_22px_rgba(0,0,0,0.12)]`}
              style={panelSurfaceStyle}
            >
              <RevealItem order={0}>
                <h2
                  className={`${rx('text-[21px]', 'text-[22px] sm:text-[25px]')} font-bold tracking-tight`}
                  style={{
                    fontFamily: 'var(--font-invitation-heading)',
                    color: tokens.ink === '#111111' ? '#3B3B3B' : tokens.ink,
                  }}
                >
                  {invitation.tableName?.trim()
                    ? `TABLE ${invitation.tableName.trim()}`
                    : 'TABLE À attribuer'}
                </h2>
              </RevealItem>

              <RevealItem order={1}>
                <div className="-mt-0.5">
                  <StationeryDivider
                    style={ornamentStyle}
                    color={tokens.ink}
                    accentColor={tokens.accentGold}
                  />
                </div>
              </RevealItem>

              <div className="mt-5 grid grid-cols-2 items-stretch">
                {/* Colonne gauche : Confirmation de présence */}
                <div
                  className={`${rx('pr-2.5', 'pr-3 sm:pr-4')} border-r-[2.5px] flex flex-col justify-between text-center min-w-0`}
                  style={{ borderColor: hexToRgba(tokens.ink, 0.9) }}
                >
                  <RevealItem order={2}>
                    <p
                      className={`${rx('text-[11.5px]', 'text-[12px] sm:text-[13px]')} font-bold tracking-[-0.01em] underline decoration-[1.4px] underline-offset-4 leading-snug`}
                      style={{ fontFamily: 'var(--font-invitation-heading)', color: tokens.ink }}
                    >
                      Veuillez confirmer votre présence s’il vous plaît
                    </p>
                  </RevealItem>

                  <RevealItem
                    order={3}
                    className="mt-3 flex-1 flex flex-col justify-end items-center w-full"
                  >
                    <div className="mt-auto pb-1 flex flex-col items-center w-full">
                      <p
                        className={`${rx('text-[12px]', 'text-[12.5px] sm:text-[13px]')}`}
                        style={{ color: tokens.ink }}
                      >
                        Cliquer et Valider*
                      </p>

                      {/* Case à cocher Je confirme */}
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmChecked((prev) => !prev);
                          setRsvpFeedback(null);
                        }}
                        className="mt-2 inline-flex min-h-[34px] items-center justify-center gap-2 text-[13.5px] font-medium cursor-pointer"
                        style={{ color: tokens.ink }}
                      >
                        <span
                          className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[2px] border transition-colors"
                          style={{
                            backgroundColor: confirmChecked ? tokens.primaryBtnBg : '#FFFFFF',
                            borderColor: confirmChecked ? tokens.ink : '#5B4A3E',
                          }}
                        >
                          {confirmChecked && (
                            <Check className="h-3.5 w-3.5 stroke-[2.8]" style={{ color: tokens.primaryBtnText }} />
                          )}
                        </span>
                        <span>Je confirme</span>
                      </button>

                      {invitation.maxEntries > 1 && (
                        <div className="mt-2.5 w-full max-w-[165px] space-y-1.5 text-left">
                          <select
                            value={attendingCount}
                            onChange={(e) => setAttendingCount(Number(e.target.value))}
                            aria-label="Nombre de personnes présentes"
                            className="w-full min-h-[32px] rounded-lg border border-black/20 bg-white/90 px-2 text-[11.5px] font-medium text-[#111111]"
                          >
                            {Array.from({ length: invitation.maxEntries }, (_, idx) => idx + 1).map(
                              (num) => (
                                <option key={num} value={num}>
                                  {num} personne{num > 1 ? 's' : ''}
                                </option>
                              ),
                            )}
                          </select>
                          {requiredCompanionSlots > 0 &&
                            Array.from({ length: requiredCompanionSlots }).map((_, idx) => (
                              <input
                                key={`comp_${idx}`}
                                type="text"
                                value={companionInputs[idx] ?? ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setCompanionInputs((prev) => {
                                    const next = [...prev];
                                    next[idx] = val;
                                    return next;
                                  });
                                }}
                                placeholder={`Accompagnant ${idx + 1}`}
                                maxLength={100}
                                className="w-full min-h-[30px] rounded-lg border border-black/15 bg-white/90 px-2 text-[11px] text-[#111111] focus:outline-none"
                              />
                            ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={savingRsvp}
                      onClick={() => void handleRsvpClick('confirmed')}
                      className={`mt-3.5 inline-flex min-h-[42px] ${rx('w-full max-w-[136px] px-3 text-[12.5px]', 'w-full max-w-[144px] sm:min-w-[138px] px-4 text-[13.5px]')} items-center justify-center rounded-full py-2 font-bold shadow-sm transition-transform hover:brightness-95 active:scale-[0.98] cursor-pointer disabled:opacity-60`}
                      style={{
                        backgroundColor: tokens.primaryBtnBg,
                        color: tokens.primaryBtnText,
                        fontFamily: 'var(--font-invitation-heading)',
                      }}
                    >
                      <span>{savingRsvp ? '...' : 'Valider ici'}</span>
                    </button>
                  </RevealItem>
                </div>

                {/* Colonne droite : QR code unique Cayo Nexus + Télécharger */}
                <div className={`${rx('pl-2.5', 'pl-3 sm:pl-4')} flex flex-col justify-between text-center min-w-0`}>
                  <RevealItem order={2}>
                    <p
                      className={`${rx('text-[11.5px]', 'text-[12px] sm:text-[13px]')} font-bold tracking-[-0.01em] underline decoration-[1.4px] underline-offset-4 leading-snug`}
                      style={{ fontFamily: 'var(--font-invitation-heading)', color: tokens.ink }}
                    >
                      Veuillez télécharger votre qrcode et présenter à l’entrée
                    </p>
                  </RevealItem>

                  <RevealItem
                    order={3}
                    className="mt-3 flex-1 flex flex-col justify-between items-center w-full"
                  >
                    <div className="my-auto py-0.5 flex flex-col items-center w-full">
                      <div className={`${rx('w-full max-w-[124px]', 'w-full max-w-[132px] sm:max-w-[146px]')} bg-white p-1.5 shadow-sm`}>
                        <DotQrCodeSvg payload={qrPayload} size={136} dotColor={tokens.qrInk} />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleDownloadQrPass()}
                      disabled={downloadingQr || previewMode}
                      className={`mt-3.5 inline-flex min-h-[42px] ${rx('w-full max-w-[136px] px-3 text-[12.5px]', 'w-full max-w-[144px] sm:min-w-[138px] px-4 text-[13.5px]')} items-center justify-center rounded-full py-2 font-bold shadow-sm transition-transform hover:brightness-95 active:scale-[0.98] cursor-pointer disabled:opacity-60`}
                      style={{
                        backgroundColor: tokens.primaryBtnBg,
                        color: tokens.primaryBtnText,
                        fontFamily: 'var(--font-invitation-heading)',
                      }}
                    >
                      <span>{downloadingQr ? '...' : 'Télécharger'}</span>
                    </button>
                  </RevealItem>
                </div>
              </div>

              <RevealItem order={4}>
                <div className="mt-3.5 flex flex-wrap items-center justify-center gap-3 text-[11px]">
                  <span className="font-mono tabular-nums" style={{ color: tokens.mutedInk }}>
                    Code : {invitation.shortCode} · {invitation.validatedEntries}/{invitation.maxEntries}{' '}
                    entrée{invitation.maxEntries > 1 ? 's' : ''}
                    {invitation.status === 'used' ? ' · Utilisée' : ''}
                  </span>
                  <button
                    type="button"
                    disabled={savingRsvp}
                    onClick={() => void handleRsvpClick('declined')}
                    className="underline underline-offset-2 opacity-75 hover:opacity-100 cursor-pointer"
                    style={{ color: tokens.mutedInk }}
                  >
                    {rsvpStatus === 'declined' ? 'Absence enregistrée' : 'Je ne pourrai pas venir'}
                  </button>
                </div>

                {rsvpFeedback && (
                  <p className="mt-2.5 text-[11.5px] font-semibold leading-snug" style={{ color: tokens.ink }}>
                    {rsvpFeedback}
                  </p>
                )}

                {ev.rsvpNote?.trim() && (
                  <p className="mt-2 text-xs leading-relaxed max-w-[350px] mx-auto" style={{ color: tokens.mutedInk }}>
                    {ev.rsvpNote.trim()}
                  </p>
                )}
              </RevealItem>
            </RevealSection>

            {/* ================================================================ */}
            {/* SECTION 5 — BOISSONS (Chargées dynamiquement depuis l'événement) */}
            {/* ================================================================ */}
            <RevealSection
              previewMode={previewMode}
              className={`rounded-none ${rx('px-3.5 py-8', 'px-4 sm:px-6 py-9 sm:py-10')} shadow-[0_6px_22px_rgba(0,0,0,0.12)]`}
              style={panelSurfaceStyle}
            >
              <RevealItem order={0}>
                <TwoGlassesIllustration color={tokens.ink} />
              </RevealItem>

              <RevealItem order={1}>
                <StationeryDivider
                  style={ornamentStyle}
                  color={tokens.ink}
                  accentColor={tokens.accentGold}
                />
              </RevealItem>

              {softDrinks.length === 0 && alcoholDrinks.length === 0 ? (
                <RevealItem order={2}>
                  <p className="mt-4 text-center text-sm" style={{ color: tokens.mutedInk }}>
                    La carte des boissons sera bientôt disponible.
                  </p>
                </RevealItem>
              ) : (
                <>
                  <div className="mt-5 grid grid-cols-2">
                    {/* Colonne Boissons non alcoolisées */}
                    <div
                      className={`${rx('pr-2.5', 'pr-3 sm:pr-4')} border-r-[1.5px] flex flex-col justify-between gap-5 min-w-0`}
                      style={{ borderColor: hexToRgba(tokens.ink, 0.85) }}
                    >
                      <div>
                        <RevealItem order={2}>
                          <h3
                            className={`${rx('text-[13.5px]', 'text-[14px] sm:text-[15px]')} font-bold text-center leading-snug`}
                            style={{ fontFamily: 'var(--font-invitation-heading)', color: tokens.ink }}
                          >
                            Boissons non alcoolisées
                          </h3>
                          <p
                            className={`mt-2 ${rx('text-[11.5px]', 'text-[12px] sm:text-[12.5px]')} text-center leading-snug`}
                            style={{ color: tokens.ink }}
                          >
                            veuillez cochez la boisson de votre choix*
                          </p>
                        </RevealItem>

                        <RevealItem order={3} className="mt-3.5 space-y-2">
                          {softDrinks.length === 0 ? (
                            <p className="text-xs text-center opacity-60">—</p>
                          ) : (
                            softDrinks.map((drink) => {
                              const checked = selectedDrinks.includes(drink.label);
                              return (
                                <button
                                  key={drink.id}
                                  type="button"
                                  onClick={() => toggleDrink(drink.label)}
                                  className={`w-full min-h-[30px] flex items-center gap-2 text-left ${rx('text-[13px]', 'text-[13.5px] sm:text-[14px]')} cursor-pointer`}
                                  style={{ color: tokens.ink }}
                                >
                                  <span
                                    className="flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-[2px] border transition-colors"
                                    style={{
                                      backgroundColor: checked ? tokens.primaryBtnBg : '#FFFFFF',
                                      borderColor: checked ? tokens.ink : '#5B4A3E',
                                    }}
                                  >
                                    {checked && (
                                      <Check
                                        className="h-3 w-3 stroke-[2.8]"
                                        style={{ color: tokens.primaryBtnText }}
                                      />
                                    )}
                                  </span>
                                  <span className="leading-snug">{drink.label}</span>
                                </button>
                              );
                            })
                          )}
                        </RevealItem>
                      </div>

                      <RevealItem order={4} className="flex justify-center pt-1">
                        <button
                          type="button"
                          disabled={savingRsvp}
                          onClick={() => void handleSendDrinks()}
                          className="inline-flex min-h-[40px] min-w-[114px] items-center justify-center rounded-full px-6 py-2 text-[13.5px] font-bold shadow-sm transition-transform hover:brightness-95 active:scale-[0.98] cursor-pointer disabled:opacity-60"
                          style={{
                            backgroundColor: tokens.primaryBtnBg,
                            color: tokens.primaryBtnText,
                            fontFamily: 'var(--font-invitation-heading)',
                          }}
                        >
                          <span>{savingRsvp ? '...' : 'Envoyer'}</span>
                        </button>
                      </RevealItem>
                    </div>

                    {/* Colonne Boissons alcoolisées */}
                    <div className={`${rx('pl-2.5', 'pl-3 sm:pl-4')} flex flex-col justify-between gap-5 min-w-0`}>
                      <div>
                        <RevealItem order={2}>
                          <h3
                            className={`${rx('text-[13.5px]', 'text-[14px] sm:text-[15px]')} font-bold text-center leading-snug`}
                            style={{ fontFamily: 'var(--font-invitation-heading)', color: tokens.ink }}
                          >
                            Boissons alcoolisées
                          </h3>
                          <p
                            className={`mt-2 ${rx('text-[11.5px]', 'text-[12px] sm:text-[12.5px]')} text-center leading-snug`}
                            style={{ color: tokens.ink }}
                          >
                            veuillez cochez la boisson de votre choix*
                          </p>
                        </RevealItem>

                        <RevealItem order={3} className="mt-3.5 space-y-2">
                          {alcoholDrinks.length === 0 ? (
                            <p className="text-xs text-center opacity-60">—</p>
                          ) : (
                            alcoholDrinks.map((drink) => {
                              const checked = selectedDrinks.includes(drink.label);
                              return (
                                <button
                                  key={drink.id}
                                  type="button"
                                  onClick={() => toggleDrink(drink.label)}
                                  className={`w-full min-h-[30px] flex items-center gap-2 text-left ${rx('text-[13px]', 'text-[13.5px] sm:text-[14px]')} cursor-pointer`}
                                  style={{ color: tokens.ink }}
                                >
                                  <span
                                    className="flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-[2px] border transition-colors"
                                    style={{
                                      backgroundColor: checked ? tokens.primaryBtnBg : '#FFFFFF',
                                      borderColor: checked ? tokens.ink : '#5B4A3E',
                                    }}
                                  >
                                    {checked && (
                                      <Check
                                        className="h-3 w-3 stroke-[2.8]"
                                        style={{ color: tokens.primaryBtnText }}
                                      />
                                    )}
                                  </span>
                                  <span className="leading-snug">{drink.label}</span>
                                </button>
                              );
                            })
                          )}
                        </RevealItem>
                      </div>

                      <RevealItem order={4} className="flex justify-center pt-1">
                        <button
                          type="button"
                          disabled={savingRsvp}
                          onClick={() => void handleSendDrinks()}
                          className="inline-flex min-h-[40px] min-w-[114px] items-center justify-center rounded-full px-6 py-2 text-[13.5px] font-bold shadow-sm transition-transform hover:brightness-95 active:scale-[0.98] cursor-pointer disabled:opacity-60"
                          style={{
                            backgroundColor: tokens.primaryBtnBg,
                            color: tokens.primaryBtnText,
                            fontFamily: 'var(--font-invitation-heading)',
                          }}
                        >
                          <span>{savingRsvp ? '...' : 'Envoyer'}</span>
                        </button>
                      </RevealItem>
                    </div>
                  </div>

                  {drinksFeedback && (
                    <p className="mt-4 text-xs font-semibold text-center" style={{ color: tokens.ink }}>
                      {drinksFeedback}
                    </p>
                  )}
                </>
              )}
            </RevealSection>

            {/* ================================================================ */}
            {/* SECTION 6 — LIVRE D'OR                                           */}
            {/* ================================================================ */}
            <RevealSection
              previewMode={previewMode}
              className={`rounded-none ${rx('px-5 py-8', 'px-6 sm:px-8 py-9 sm:py-10')} text-center shadow-[0_6px_22px_rgba(0,0,0,0.12)]`}
              style={panelSurfaceStyle}
            >
              <RevealItem order={0}>
                <OpenBookIllustration color={tokens.ink} />

                <StationeryDivider
                  style={ornamentStyle}
                  color={tokens.ink}
                  accentColor={tokens.accentGold}
                />
              </RevealItem>

              <RevealItem order={1}>
                <p
                  className={`mt-3 ${rx('text-[13.5px]', 'text-[13.5px] sm:text-[14.5px]')} leading-[1.6] max-w-[350px] mx-auto`}
                  style={{ color: tokens.ink }}
                >
                  {ev.guestbookPrompt?.trim() ||
                    'Laissez-nous un petit mot... Un message, un souvenir, un conseil ou un mot doux... Chaque mot que vous laisserez dans ce livre aura une place dans notre cœur.'}
                </p>

                {/* Séparateur horizontal en pointillés */}
                <div
                  className="my-4 mx-auto max-w-[340px] border-b-[2px] border-dotted"
                  style={{ borderColor: hexToRgba(tokens.ink, 0.78) }}
                  aria-hidden="true"
                />
              </RevealItem>

              <form
                onSubmit={(e) => void handleSendGuestbook(e)}
                className="space-y-2.5 max-w-[350px] mx-auto"
              >
                <RevealItem order={2} className="space-y-2.5">
                  <div className="flex items-center gap-2 px-1">
                    <span className="text-[11px] font-medium shrink-0" style={{ color: tokens.mutedInk }}>
                      Signé :
                    </span>
                    <input
                      type="text"
                      value={guestbookAuthor}
                      onChange={(e) => setGuestbookAuthor(e.target.value)}
                      placeholder="Votre nom"
                      maxLength={120}
                      className="w-full min-h-[30px] border-b border-black/20 bg-transparent px-1 py-0.5 text-[12.5px] font-medium focus:outline-none focus:border-black/60"
                      style={{ color: tokens.ink }}
                    />
                  </div>

                  <textarea
                    rows={4}
                    value={guestbookMessage}
                    onChange={(e) => setGuestbookMessage(e.target.value)}
                    placeholder="Enter your message"
                    maxLength={600}
                    className="w-full rounded-[22px] px-5 py-4 text-[14px] resize-y placeholder:text-[#5C4938]/75 focus:outline-none focus:ring-2 focus:ring-black/25"
                    style={{
                      backgroundColor: hexToRgba(tokens.inputBg, 0.88),
                      color: tokens.ink,
                    }}
                  />
                </RevealItem>

                <RevealItem order={3} className="pt-2 flex flex-col items-center">
                  <button
                    type="submit"
                    disabled={sendingGuestbook}
                    className="inline-flex min-h-[42px] min-w-[144px] items-center justify-center gap-2 rounded-full px-7 py-2 text-[14px] font-bold shadow-sm transition-transform hover:brightness-95 active:scale-[0.98] cursor-pointer disabled:opacity-60"
                    style={{
                      backgroundColor: tokens.primaryBtnBg,
                      color: tokens.primaryBtnText,
                      fontFamily: 'var(--font-invitation-heading)',
                    }}
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{sendingGuestbook ? 'Envoi...' : 'Envoyer'}</span>
                  </button>
                  {guestbookFeedback && (
                    <p className="mt-2.5 text-xs font-semibold text-center" style={{ color: tokens.ink }}>
                      {guestbookFeedback}
                    </p>
                  )}
                </RevealItem>
              </form>
            </RevealSection>

            {/* ================================================================ */}
            {/* SECTION 7 — REMERCIEMENTS                                        */}
            {/* ================================================================ */}
            <RevealSection
              previewMode={previewMode}
              className={`rounded-none ${rx('px-5 py-8', 'px-6 sm:px-8 py-9 sm:py-10')} text-center shadow-[0_6px_22px_rgba(0,0,0,0.12)]`}
              style={panelSurfaceStyle}
            >
              <RevealItem order={0}>
                <WrappedGiftIllustration color={tokens.ink} />

                <div className="-mt-1">
                  <StationeryDivider
                    style={ornamentStyle}
                    color={tokens.ink}
                    accentColor={tokens.accentGold}
                  />
                </div>
              </RevealItem>

              <RevealItem order={1}>
                {ev.giftTitle?.trim() && (
                  <p
                    className="mt-2 text-xs font-bold uppercase tracking-[0.15em]"
                    style={{ fontFamily: 'var(--font-invitation-heading)', color: tokens.mutedInk }}
                  >
                    {ev.giftTitle.trim()}
                  </p>
                )}

                <p
                  className="mt-3 text-[14.5px] sm:text-[15px] leading-[1.68] max-w-[350px] mx-auto whitespace-pre-line"
                  style={{ fontFamily: 'var(--font-invitation-sans)', color: tokens.ink }}
                >
                  {ev.giftNote?.trim() ||
                    'Les mariés vous remercient sincèrement pour votre présence et votre soutien en ce jour si spécial. Ils privilégieront les contributions sous forme d’enveloppes.'}
                </p>
              </RevealItem>
            </RevealSection>

            {/* ================================================================ */}
            {/* SECTION 8 — MOT DE FIN (Cœur floral Merci + pétale blanc + carte) */}
            {/* ================================================================ */}
            <RevealSection
              previewMode={previewMode}
              className="relative overflow-hidden rounded-none pt-6 pb-0 text-center shadow-[0_6px_22px_rgba(0,0,0,0.12)]"
              style={panelSurfaceStyle}
            >
              <RevealItem order={0} className="relative z-20 px-4">
                <FloralHeartMerciIllustration
                  accentGold={tokens.accentGold}
                  inkColor={tokens.ink}
                  compact={isMobileForced}
                />
              </RevealItem>

              {/* Pétale blanc asymétrique (haut-gauche et bas-droite carrés, haut-droite et bas-gauche arrondis) */}
              <RevealItem order={1} className="relative z-10 -mt-7">
                <div
                  className="relative pt-10 pb-9 px-5"
                  style={{
                    background:
                      'linear-gradient(155deg, rgba(255,255,255,0.98) 0%, rgba(246,245,244,0.97) 100%)',
                    borderTopLeftRadius: '0px',
                    borderTopRightRadius: '245px 215px',
                    borderBottomLeftRadius: '185px 185px',
                    borderBottomRightRadius: '0px',
                  }}
                >
                  {/* Carte carrée blanche/ivoire surélevée avec roses 3D en relief */}
                  <div
                    className={`relative mx-auto translate-x-1.5 ${rx('w-[224px]', 'w-[228px] sm:w-[248px]')} px-5 pt-7 pb-8 shadow-[6px_12px_28px_rgba(0,0,0,0.16)] border border-[#EFEDEB]`}
                    style={{
                      background: 'linear-gradient(145deg, #FCFCFC 0%, #F4F3F2 100%)',
                    }}
                  >
                    <EmbossedRoseCornerSvg className="absolute -top-7 -left-8 h-[106px] w-[106px]" />
                    <EmbossedRoseCornerSvg className="absolute -bottom-7 -right-7 h-[106px] w-[106px] rotate-180" />

                    <RevealItem order={2} className="relative z-10 text-[#222222]">
                      {displayTime && (
                        <p
                          className="text-[19px] sm:text-[20px] font-light tracking-[0.04em] uppercase tabular-nums leading-tight"
                          style={{ fontFamily: 'var(--font-invitation-sans)' }}
                        >
                          {displayTime}
                        </p>
                      )}

                      {rightSplit ? (
                        <div className="my-4 space-y-1.5">
                          <p
                            className={`text-left -ml-2 ${rx('text-[21px]', 'text-[22px] sm:text-[24px]')} font-normal leading-tight`}
                            style={{ fontFamily: 'var(--font-invitation-serif)' }}
                          >
                            {leftSplit.firstName}
                          </p>
                          <div className="flex justify-center py-0.5" aria-label="&">
                            <svg
                              width="24"
                              height="24"
                              viewBox="0 0 36 36"
                              fill="none"
                              aria-hidden="true"
                              className="text-[#222222]"
                            >
                              <path
                                d="M24.5 23.5C22.2 27.6 18.4 29.8 14.2 29.8C9.2 29.8 6.2 26.8 6.2 22.8C6.2 19.2 8.7 16.7 13.5 14.8C10.9 12.6 9.8 10.6 9.8 8.3C9.8 4.8 12.6 2.6 16.4 2.6C19.8 2.6 22.1 4.6 22.1 7.4C22.1 10.5 19.3 12.8 15.1 14.6L22.2 21.6C23.5 19.7 24.4 17.5 24.9 15.3M21.5 20.8L26.8 26.2C28 27.4 29.3 27.9 30.8 27.4"
                                stroke="currentColor"
                                strokeWidth="1.75"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M21.8 25.1C19.9 27.6 17.1 28.4 14.4 28.4C10.5 28.4 8.2 26.1 8.2 22.8C8.2 19.9 10.5 17.6 14.5 15.9M16.4 4.1C18.7 4.1 20.4 5.5 20.4 7.5C20.4 9.7 18.3 11.7 14.4 13.5"
                                stroke="currentColor"
                                strokeWidth="1.05"
                                strokeLinecap="round"
                                opacity="0.82"
                              />
                            </svg>
                          </div>
                          <p
                            className={`text-right pr-1 ${rx('text-[21px]', 'text-[22px] sm:text-[24px]')} font-normal leading-tight`}
                            style={{ fontFamily: 'var(--font-invitation-serif)' }}
                          >
                            {rightSplit.firstName}
                          </p>
                        </div>
                      ) : (
                        <p
                          className="my-5 text-[23px] font-normal leading-snug"
                          style={{ fontFamily: 'var(--font-invitation-serif)' }}
                        >
                          {leftSplit.firstName}
                        </p>
                      )}

                      {coverDateDisplay && (
                        <p
                          className="pt-2 text-[18px] sm:text-[19.5px] font-light tracking-[0.02em] leading-tight"
                          style={{ fontFamily: 'var(--font-invitation-sans)' }}
                        >
                          {coverDateDisplay.charAt(0).toUpperCase() + coverDateDisplay.slice(1)}
                        </p>
                      )}
                    </RevealItem>
                  </div>

                  {ev.closingThanksText?.trim() && (
                    <p
                      className="mt-5 text-xs font-medium leading-relaxed max-w-[320px] mx-auto"
                      style={{ fontFamily: 'var(--font-invitation-sans)', color: tokens.mutedInk }}
                    >
                      {ev.closingThanksText.trim()}
                    </p>
                  )}
                </div>
              </RevealItem>
            </RevealSection>
          </div>

          {/* Footer discret */}
          <footer className="mt-4 pb-3 text-center">
            <p className="text-[11px] leading-tight text-white/90 drop-shadow-sm">
              © {currentYear}. Cayo Nexus.
              <br />
              All rights reserved.
            </p>
          </footer>
        </div>
      </div>

      {/* Bouton WhatsApp flottant en bas à droite (uniquement si un numéro WhatsApp existe en BDD) */}
      {!previewMode && whatsappClean && (
        <a
          href={`https://wa.me/${whatsappClean}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Contacter l'organisation sur WhatsApp"
          className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full border-[2.5px] border-white bg-[#25D366] text-white shadow-[0_6px_18px_rgba(0,0,0,0.34)] hover:bg-[#1EB958] transition-transform active:scale-95"
        >
          <WhatsAppSvgIcon className="h-8 w-8" />
        </a>
      )}

      {/* Lecteur audio discret et bouton flottant en bas à gauche (uniquement si une musique est configurée pour l'invitation publique) */}
      {canPlayPublicMusic && resolvedMusicUrl && (
        <>
          <audio
            ref={musicAudioRef}
            src={resolvedMusicUrl}
            loop
            preload="auto"
            playsInline
            onError={handleBackgroundMusicError}
            aria-hidden="true"
            className="hidden"
          />
          <button
            type="button"
            data-cayo-music-toggle="true"
            onClick={handleToggleBackgroundMusic}
            aria-label={
              musicPlaying
                ? `Couper la musique${ev.backgroundMusicTitle ? ` (${ev.backgroundMusicTitle})` : ''}`
                : `Écouter la musique${ev.backgroundMusicTitle ? ` (${ev.backgroundMusicTitle})` : ''}`
            }
            title={
              ev.backgroundMusicTitle ||
              (musicPlaying ? 'Couper la musique de fond' : 'Écouter la musique de fond')
            }
            className={`fixed bottom-4 left-4 sm:bottom-5 sm:left-5 z-40 flex h-11 items-center justify-center rounded-full border-[2px] border-white/90 px-3 text-white shadow-[0_6px_18px_rgba(0,0,0,0.32)] backdrop-blur-sm transition-all active:scale-95 cursor-pointer ${
              musicMutedByUser
                ? 'bg-[#2B1F17]/65 text-white/80'
                : 'bg-[#2B1F17]/85 hover:bg-[#2B1F17]'
            }`}
          >
            {musicPlaying ? (
              <span className="inline-flex items-center gap-1.5">
                <Volume2 className="h-4.5 w-4.5" />
                <span className="text-[11px] font-medium tracking-wide max-w-[110px] truncate">
                  {ev.backgroundMusicTitle?.trim() || 'Musique'}
                </span>
              </span>
            ) : musicMutedByUser ? (
              <VolumeX className="h-4.5 w-4.5" />
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <Music className="h-4 w-4 animate-pulse" />
                <span className="text-[11px] font-medium tracking-wide max-w-[110px] truncate">
                  {ev.backgroundMusicTitle?.trim() || 'Écouter'}
                </span>
              </span>
            )}
          </button>
        </>
      )}
    </div>
  );
};
