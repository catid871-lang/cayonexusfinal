import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  Download,
  Gift,
  Heart,
  Hourglass,
  Music,
  QrCode,
  Send,
  Users,
  Volume2,
  VolumeX,
  Wine,
  X,
} from 'lucide-react';
import type { EventMediaCategory } from '../../../types/domain';
import { resolveShareableAppOrigin } from '../../../lib/whatsappInvitation';
import {
  isLegacyCloudinaryUrl,
  optimizeCloudinaryUrl,
  parseEventMediaStoragePath,
  resolveEventAudioDisplayUrl,
  resolveEventMediaDisplayUrls,
  sanitizeEventMusicUrl,
} from '../../../services/mediaService';
import type { InvitationRendererProps } from '../invitationTemplates';
import {
  DotQrCodeSvg,
  WhatsAppSvgIcon,
  downloadInvitationQrPassPng,
} from '../InvitationOrnaments';
import {
  PRESTIGE_WEDDING_CONFIG,
  extractCoupleMonogram,
  extractGuestInitials,
  formatHeroDateLine,
  parseWeddingTargetDate,
} from './prestigeWeddingConfig';
import {
  PRESTIGE_CURVES,
  PrestigeReveal,
  usePrestigeReducedMotion,
  usePrestigeSectionObserver,
} from './PrestigeMotion';
import { PrestigeCountdownBlock } from './PrestigeCountdownBlock';
import { PrestigeGallerySection } from './PrestigeGallerySection';

function isSafeHttpsUrl(url?: string): url is string {
  return typeof url === 'string' && url.trim().startsWith('https://');
}

function splitCoupleNamesLocal(raw: string): { left: string; right: string | null } {
  const trimmed = raw.trim();
  const match = trimmed.match(/^(.*?)(?:\s*&\s*|\s+\bet\b\s+|\s*[+/]\s*)(.+)$/i);
  if (match && match[1].trim() && match[2].trim()) {
    return { left: match[1].trim(), right: match[2].trim() };
  }
  return { left: trimmed, right: null };
}

function extractFirstName(fullPart: string): string {
  const words = fullPart.trim().split(/\s+/).filter(Boolean);
  return words[0] ?? fullPart.trim();
}

const STATIONERY_RULED_BG =
  'repeating-linear-gradient(180deg, transparent 0px, transparent 27px, rgba(186, 152, 122, 0.16) 27px, rgba(186, 152, 122, 0.16) 28px)';

const DUST_PARTICLES = [
  { left: '8%', top: '14%', size: 3, dur: '9s', delay: '0s', opacity: 0.28 },
  { left: '22%', top: '26%', size: 4, dur: '11s', delay: '1.2s', opacity: 0.22 },
  { left: '38%', top: '18%', size: 2.5, dur: '8.5s', delay: '2.6s', opacity: 0.34 },
  { left: '54%', top: '32%', size: 3.5, dur: '12s', delay: '0.8s', opacity: 0.24 },
  { left: '72%', top: '22%', size: 3, dur: '10s', delay: '3.4s', opacity: 0.3 },
  { left: '88%', top: '16%', size: 2.5, dur: '9.5s', delay: '1.9s', opacity: 0.26 },
  { left: '14%', top: '52%', size: 3.5, dur: '13s', delay: '2.1s', opacity: 0.22 },
  { left: '31%', top: '64%', size: 2.5, dur: '9.2s', delay: '0.4s', opacity: 0.32 },
  { left: '49%', top: '58%', size: 3, dur: '11.5s', delay: '3.9s', opacity: 0.25 },
  { left: '66%', top: '70%', size: 4, dur: '10.5s', delay: '1.5s', opacity: 0.22 },
  { left: '82%', top: '60%', size: 2.5, dur: '8.8s', delay: '2.9s', opacity: 0.3 },
  { left: '92%', top: '78%', size: 3, dur: '12.5s', delay: '0.6s', opacity: 0.24 },
] as const;

const CONFETTI_SPECS = [
  { cx: '-105px', cy: '-95px', cr: '240deg', color: '#E8662B', size: 7, delay: '0ms' },
  { cx: '-74px', cy: '-125px', cr: '-190deg', color: '#F3B48E', size: 6, delay: '30ms' },
  { cx: '-42px', cy: '-138px', cr: '310deg', color: '#FCF4EA', size: 7, delay: '50ms' },
  { cx: '-15px', cy: '-110px', cr: '-260deg', color: '#F59E0B', size: 5, delay: '20ms' },
  { cx: '18px', cy: '-134px', cr: '280deg', color: '#E8662B', size: 7, delay: '45ms' },
  { cx: '52px', cy: '-120px', cr: '-215deg', color: '#FBBF24', size: 6, delay: '15ms' },
  { cx: '84px', cy: '-98px', cr: '340deg', color: '#FCF4EA', size: 7, delay: '60ms' },
  { cx: '110px', cy: '-72px', cr: '-290deg', color: '#F3B48E', size: 6, delay: '35ms' },
  { cx: '-96px', cy: '32px', cr: '205deg', color: '#FBBF24', size: 5, delay: '40ms' },
  { cx: '-58px', cy: '54px', cr: '-175deg', color: '#E8662B', size: 6, delay: '70ms' },
  { cx: '64px', cy: '48px', cr: '260deg', color: '#FCF4EA', size: 6, delay: '25ms' },
  { cx: '98px', cy: '26px', cr: '-230deg', color: '#F59E0B', size: 5, delay: '55ms' },
  { cx: '-28px', cy: '-74px', cr: '190deg', color: '#F3B48E', size: 6, delay: '10ms' },
  { cx: '32px', cy: '-82px', cr: '-310deg', color: '#E8662B', size: 6, delay: '65ms' },
] as const;

const PrestigeHeartFlourish: React.FC = () => (
  <svg viewBox="0 0 28 24" className="h-5 w-5 shrink-0" fill="none" aria-hidden="true">
    <path
      d="M14 21.2C14 21.2 4.5 14.8 4.5 8.6C4.5 5.6 6.8 3.6 9.4 3.6C11.4 3.6 13.1 4.9 14 6.7C14.9 4.9 16.6 3.6 18.6 3.6C21.2 3.6 23.5 5.6 23.5 8.6C23.5 14.8 14 21.2 14 21.2Z"
      fill="#DF5F23"
    />
    <path
      d="M11.6 3.2C11.2 1.8 12.6 1.1 13.8 2.2C14.9 1.1 16.4 1.9 15.8 3.3"
      stroke="#DF5F23"
      strokeWidth="1.25"
      strokeLinecap="round"
    />
    <path
      d="M7.2 10.6C8.8 12.2 11.4 12.2 13.2 10.3C14.6 8.9 16.8 8.7 18.5 10.2"
      stroke="#FCF4EA"
      strokeWidth="1.15"
      strokeLinecap="round"
    />
  </svg>
);

const PrestigeStrokeCheck: React.FC<{ active: boolean; color?: string; size?: number }> = ({
  active,
  color = '#FBBF24',
  size = 14,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 18 18"
    fill="none"
    aria-hidden="true"
    className="shrink-0"
  >
    <path
      d="M3.5 9.5L7.2 13.2L14.5 5.5"
      stroke={color}
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray="24"
      strokeDashoffset={active ? 0 : 24}
      style={{ transition: 'stroke-dashoffset 260ms cubic-bezier(0.22, 1, 0.36, 1)' }}
    />
  </svg>
);

const PrestigeStrokeCross: React.FC<{ active: boolean; color?: string; size?: number }> = ({
  active,
  color = '#EFE2D3',
  size = 14,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 18 18"
    fill="none"
    aria-hidden="true"
    className="shrink-0"
  >
    <path
      d="M4.5 4.5L13.5 13.5M13.5 4.5L4.5 13.5"
      stroke={color}
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeDasharray="14"
      strokeDashoffset={active ? 0 : 14}
      style={{ transition: 'stroke-dashoffset 280ms cubic-bezier(0.22, 1, 0.36, 1)' }}
    />
  </svg>
);

interface RippleState {
  id: number;
  x: number;
  y: number;
  target: 'confirmed' | 'declined';
}

export const PrestigeWeddingRenderer: React.FC<InvitationRendererProps> = ({
  invitation,
  previewMode = false,
  previewVariant,
  heroLoop = true,
  resolvedMediaUrls,
  onSubmitRsvpAndDrinks,
  onSubmitGuestbook,
}) => {
  const ev = invitation.eventSnapshot;
  const palette = PRESTIGE_WEDDING_CONFIG.palette;
  const reducedMotion = usePrestigeReducedMotion();
  const animateMotion = !previewMode && !reducedMotion;

  const [heroEntered, setHeroEntered] = useState<boolean>(
    previewMode || reducedMotion || !heroLoop,
  );
  const [bookEntered, setBookEntered] = useState<boolean>(
    previewMode || reducedMotion || !heroLoop,
  );
  const [tabPaused, setTabPaused] = useState<boolean>(false);
  const [scrollProgress, setScrollProgress] = useState<number>(0);
  const [hasScrolledPastHero, setHasScrolledPastHero] = useState<boolean>(false);
  const [isScrollingActive, setIsScrollingActive] = useState<boolean>(false);
  const [bookFlipped, setBookFlipped] = useState<boolean>(false);

  const parallaxBgRef = useRef<HTMLDivElement | null>(null);
  const scrollStopTimerRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number>(0);

  // Observers par section pour entrées fluides & pause hors écran
  const archSection = usePrestigeSectionObserver(previewMode, 0.2);
  const rsvpSection = usePrestigeSectionObserver(previewMode, 0.2);
  const drinksSection = usePrestigeSectionObserver(previewMode, 0.2);
  const qrSection = usePrestigeSectionObserver(previewMode, 0.2);

  const [signedMediaUrls, setSignedMediaUrls] = useState<Record<string, string>>({});
  const [rsvpStatus, setRsvpStatus] = useState<'pending' | 'confirmed' | 'declined'>(
    invitation.rsvpStatus,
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
  const [drinksLimitWarning, setDrinksLimitWarning] = useState<string | null>(null);
  const [shakeDrinkId, setShakeDrinkId] = useState<string | null>(null);
  const [confettiKey, setConfettiKey] = useState<number>(0);
  const [showConfetti, setShowConfetti] = useState<boolean>(false);
  const [ripple, setRipple] = useState<RippleState | null>(null);

  const [guestbookModalOpen, setGuestbookModalOpen] = useState(false);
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

  // Déclenchement progressif immédiat de la chorégraphie Hero (< 5s, sans bloquer le scroll)
  useEffect(() => {
    if (previewMode || reducedMotion || !heroLoop) {
      setHeroEntered(true);
      setBookEntered(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setHeroEntered(true);
    }, 60);
    const bookTimer = window.setTimeout(() => {
      setBookEntered(true);
    }, 3100);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(bookTimer);
    };
  }, [previewMode, reducedMotion, heroLoop]);

  // Pause globale des animations CSS lorsque l'onglet navigateur est caché
  useEffect(() => {
    const onVis = () => {
      setTabPaused(typeof document !== 'undefined' && document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Barre de progression de lecture + parallaxe rayures GPU + compression bouton livre au scroll
  useEffect(() => {
    if (previewMode) return;

    const updateOnScroll = () => {
      const scrollTop = window.scrollY || window.pageYOffset || 0;
      const docHeight = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const ratio = Math.min(1, Math.max(0, scrollTop / docHeight));
      setScrollProgress(ratio);
      if (scrollTop > 48) {
        setHasScrolledPastHero(true);
      }

      if (animateMotion && parallaxBgRef.current) {
        const offset = (scrollTop * 0.3) % 140;
        parallaxBgRef.current.style.transform = `translate3d(0, ${-offset.toFixed(1)}px, 0)`;
      }
    };

    const onScroll = () => {
      if (animateMotion) {
        setIsScrollingActive(true);
        if (scrollStopTimerRef.current) {
          window.clearTimeout(scrollStopTimerRef.current);
        }
        scrollStopTimerRef.current = window.setTimeout(() => {
          setIsScrollingActive(false);
        }, 300);
      }

      if (scrollRafRef.current) window.cancelAnimationFrame(scrollRafRef.current);
      scrollRafRef.current = window.requestAnimationFrame(updateOnScroll);
    };

    updateOnScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (scrollRafRef.current) window.cancelAnimationFrame(scrollRafRef.current);
      if (scrollStopTimerRef.current) window.clearTimeout(scrollStopTimerRef.current);
    };
  }, [previewMode, animateMotion]);

  // Fermer le livre d'or avec Échap
  useEffect(() => {
    if (!guestbookModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setGuestbookModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [guestbookModalOpen]);

  useEffect(() => {
    setRsvpStatus(invitation.rsvpStatus);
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
      (expectedCategory === 'cover' && isSafeHttpsUrl(ev.coverOgSignedUrl)
        ? ev.coverOgSignedUrl
        : '')
    );
  };

  const resolvedCover = resolveDisplaySrc(ev.coverPhoto, 'cover');
  const resolvedBackground = resolveDisplaySrc(ev.backgroundImagePath, 'background');
  const resolvedStoryPhoto = resolveDisplaySrc(ev.storyPhoto, 'story');
  const galleryRawSources = (ev.galleryPhotos ?? [])
    .map((src) => resolveDisplaySrc(src, 'carousel'))
    .filter(Boolean);

  const heroPhoto = resolvedCover || resolvedBackground || galleryRawSources[0] || '';
  const archPortraitPhoto =
    resolvedStoryPhoto || resolvedCover || galleryRawSources[0] || heroPhoto;

  const uniqueGalleryPhotos = useMemo(() => {
    const pool =
      galleryRawSources.length > 0
        ? galleryRawSources
        : [resolvedCover, resolvedStoryPhoto, resolvedBackground].filter(Boolean);
    return Array.from(new Set(pool));
  }, [galleryRawSources, resolvedCover, resolvedStoryPhoto, resolvedBackground]);

  const countdownTilePhotos = useMemo(() => {
    const pool = [
      ...galleryRawSources,
      resolvedStoryPhoto,
      resolvedCover,
      resolvedBackground,
    ].filter(Boolean);
    return Array.from(new Set(pool));
  }, [galleryRawSources, resolvedStoryPhoto, resolvedCover, resolvedBackground]);

  // Musique de fond publique conforme aux règles Android & iOS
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
        // Ignorer avant chargement métadonnées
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

  // Données calculées du couple, de la date & du QR
  const coupleDisplayFull = (ev.coupleNames || ev.title || '').trim();
  const coupleParts = splitCoupleNamesLocal(coupleDisplayFull);
  const heroFirstNamesLine = coupleParts.right
    ? `${extractFirstName(coupleParts.left).toUpperCase()}  &  ${extractFirstName(coupleParts.right).toUpperCase()}`
    : coupleDisplayFull.toUpperCase();
  const coupleMonogram = extractCoupleMonogram(ev.coupleNames, ev.title);
  const parsedWeddingDate = useMemo(
    () =>
      parseWeddingTargetDate(
        ev.eventDateLabel,
        ev.receptionTime || ev.ceremonyTime,
        ev.eventDate,
      ),
    [ev.eventDateLabel, ev.receptionTime, ev.ceremonyTime, ev.eventDate],
  );
  const heroFormattedDate = useMemo(
    () => formatHeroDateLine(ev.eventDateLabel, parsedWeddingDate),
    [ev.eventDateLabel, parsedWeddingDate],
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

  const effectiveSeatsForDrinks = Math.max(
    1,
    rsvpStatus === 'confirmed' ? attendingCount : invitation.maxEntries,
  );
  const maxDrinkSelections = Math.max(2, effectiveSeatsForDrinks * 2);

  const triggerConfetti = () => {
    if (!animateMotion) return;
    setConfettiKey((prev) => prev + 1);
    setShowConfetti(true);
    window.setTimeout(() => {
      setShowConfetti(false);
    }, 1700);
  };

  const spawnRipple = (
    e: React.MouseEvent<HTMLButtonElement>,
    target: 'confirmed' | 'declined',
  ) => {
    if (!animateMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setRipple({
      id: Date.now(),
      x: e.clientX ? e.clientX - rect.left : rect.width / 2,
      y: e.clientY ? e.clientY - rect.top : rect.height / 2,
      target,
    });
    window.setTimeout(() => setRipple(null), 580);
  };

  const handleRsvpClick = async (
    nextRsvp: 'confirmed' | 'declined',
    e: React.MouseEvent<HTMLButtonElement>,
  ) => {
    spawnRipple(e, nextRsvp);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(10);
    }

    const effectiveAttending = nextRsvp === 'confirmed' ? attendingCount : 0;
    const effectiveCompanions = nextRsvp === 'confirmed' ? normalizedCompanions : [];

    if (previewMode || !onSubmitRsvpAndDrinks) {
      setRsvpStatus(nextRsvp);
      setRsvpFeedback(
        nextRsvp === 'confirmed'
          ? `Aperçu : présence confirmée pour ${effectiveAttending} personne(s).`
          : 'Aperçu : absence enregistrée.',
      );
      if (nextRsvp === 'confirmed') triggerConfetti();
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
      setRsvpFeedback(
        nextRsvp === 'confirmed'
          ? `Présence confirmée pour ${effectiveAttending} personne(s).`
          : 'Absence enregistrée. Merci de nous avoir prévenus.',
      );
      if (nextRsvp === 'confirmed') triggerConfetti();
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
        eventTitle: coupleDisplayFull,
        tableName: invitation.tableName,
        validatedEntries: invitation.validatedEntries,
        maxEntries: invitation.maxEntries,
        accentGold: palette.copperAccent,
        inkColor: palette.qrInk,
        cardBg: palette.surfaceIvory,
      });
    } finally {
      setDownloadingQr(false);
    }
  };

  const toggleDrink = (drinkId: string, label: string) => {
    setDrinksFeedback(null);
    setDrinksLimitWarning(null);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(10);
    }

    setSelectedDrinks((prev) => {
      if (prev.includes(label)) {
        return prev.filter((item) => item !== label);
      }
      if (prev.length >= maxDrinkSelections) {
        setDrinksLimitWarning(
          `Limite atteinte : ${maxDrinkSelections} boisson(s) maximum pour cette invitation.`,
        );
        setShakeDrinkId(drinkId);
        window.setTimeout(() => setShakeDrinkId(null), 360);
        return prev;
      }
      return [...prev, label];
    });
  };

  const handleSendDrinks = async () => {
    const effectiveRsvp = rsvpStatus === 'declined' ? 'declined' : 'confirmed';
    const effectiveAttending = effectiveRsvp === 'confirmed' ? attendingCount : 0;
    if (previewMode || !onSubmitRsvpAndDrinks) {
      setDrinksFeedback('Aperçu : préférences de boissons enregistrées.');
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

  const handleOpenGuestbook = () => {
    setBookFlipped(true);
    window.setTimeout(() => {
      setBookFlipped(false);
      setGuestbookModalOpen(true);
    }, animateMotion ? 190 : 0);
  };

  const softDrinks = (invitation.drinksSnapshot ?? []).filter((d) => d.category === 'soft');
  const alcoholDrinks = (invitation.drinksSnapshot ?? []).filter((d) => d.category === 'alcohol');
  const combinedDrinks = useMemo(
    () => [...softDrinks, ...alcoholDrinks],
    [softDrinks, alcoholDrinks],
  );
  const whatsappClean = (ev.whatsappNumber || '').replace(/[^0-9]/g, '');

  const isDesktopForced = previewVariant === 'desktop';
  const isMobileForced = previewVariant === 'mobile';
  const shellMaxWidth = isMobileForced
    ? 'max-w-[430px]'
    : isDesktopForced
      ? 'max-w-[680px]'
      : 'max-w-[440px] md:max-w-[660px]';

  const allowedCompanionsCount = Math.max(0, invitation.maxEntries - 1);
  const existingCompanions = (invitation.companionNames ?? []).filter(Boolean);

  // Anneau SVG dynamique du portrait de l'arche
  const archRingSize = 160;
  const archRingStroke = 3.5;
  const archRingRadius = (archRingSize - archRingStroke) / 2;
  const archRingCircumference = 2 * Math.PI * archRingRadius;

  return (
    <div
      className={`prestige-wedding-root relative min-h-screen w-full overflow-x-clip ${
        tabPaused ? 'prestige-paused' : ''
      }`}
      style={{
        backgroundColor: palette.backdropBg,
        color: palette.inkOnDark,
        fontFamily: PRESTIGE_WEDDING_CONFIG.typography.sans,
      }}
      data-invitation-template="prestige_wedding"
    >
      {/* Barre de progression de lecture (2px orange brûlé en haut de l'écran) */}
      {!previewMode && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed left-0 top-0 z-[55] h-[2.5px] w-full origin-left bg-gradient-to-r from-[#C84D16] via-[#E8662B] to-[#F3B48E]"
          style={{
            transform: `scaleX(${scrollProgress.toFixed(4)})`,
            transition: 'transform 60ms linear',
          }}
        />
      )}

      {/* Couche rayures fines en parallaxe légère (GPU transform) */}
      <div
        ref={parallaxBgRef}
        aria-hidden="true"
        className="pointer-events-none fixed -top-[160px] left-0 right-0 -bottom-[160px] z-0"
        style={{
          backgroundImage:
            'repeating-linear-gradient(90deg, rgba(255,255,255,0.032) 0px, rgba(255,255,255,0.032) 1px, transparent 1px, transparent 14px)',
          willChange: animateMotion ? 'transform' : undefined,
        }}
      />

      {/* 12 particules de poussière dorée ambiantes dans les zones sombres */}
      {animateMotion && (
        <div
          aria-hidden="true"
          className="prestige-ambient-only pointer-events-none fixed inset-0 z-[1] overflow-hidden"
        >
          {DUST_PARTICLES.map((p, idx) => (
            <span
              key={`dust_${idx}`}
              className="absolute rounded-full bg-[#F3C58F]"
              style={{
                left: p.left,
                top: p.top,
                width: p.size,
                height: p.size,
                opacity: p.opacity,
                boxShadow: '0 0 8px rgba(243, 197, 143, 0.55)',
                animation: `prestigeDustFloat ${p.dur} ease-in-out ${p.delay} infinite alternate`,
              }}
            />
          ))}
        </div>
      )}

      <div className={`relative z-10 mx-auto ${shellMaxWidth} pb-24`}>
        {/* ================================================================ */}
        {/* SECTION 1 — HERO / SAVE THE DATE (Chorégraphie d'ouverture < 5s) */}
        {/* ================================================================ */}
        <section
          id="prestige-section-hero"
          className={`relative w-full overflow-hidden flex flex-col justify-between ${
            previewMode ? 'min-h-[560px]' : 'min-h-[78svh]'
          }`}
          style={{ backgroundColor: palette.backdropDeep }}
        >
          {heroPhoto ? (
            <img
              src={heroPhoto}
              alt={coupleDisplayFull}
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover object-center"
              style={
                animateMotion
                  ? { animation: 'prestigeKenBurns 22s ease-in-out infinite alternate' }
                  : undefined
              }
            />
          ) : (
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 50% 35%, rgba(223,95,35,0.22) 0%, rgba(30,19,13,0.96) 72%)',
              }}
              aria-hidden="true"
            />
          )}

          {/* Dégradé cinématique vers le brun espresso du socle */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(180deg, rgba(20,12,8,0.16) 0%, rgba(20,12,8,0.05) 36%, rgba(30,19,13,0.74) 79%, #1E130D 100%)',
            }}
            aria-hidden="true"
          />

          {/* Monogramme circulaire haut-droite avec anneau blanc double */}
          <div className="relative z-10 flex justify-end pt-2 pr-3 sm:pt-3 sm:pr-4">
            <div
              className="flex h-[66px] w-[66px] items-center justify-center rounded-full border-[3.5px] shadow-xl"
              style={{
                backgroundColor: 'rgba(68, 41, 27, 0.94)',
                borderColor: 'rgba(255, 255, 255, 0.94)',
                boxShadow: '0 0 0 6px rgba(255,255,255,0.24), 0 10px 24px rgba(0,0,0,0.45)',
                ...(animateMotion
                  ? {
                      opacity: heroEntered ? 1 : 0,
                      transform: heroEntered ? 'scale(1)' : 'scale(0.8)',
                      transitionProperty: 'transform, opacity',
                      transitionDuration: '700ms',
                      transitionDelay: `${heroEntered ? 150 : 0}ms`,
                      transitionTimingFunction: PRESTIGE_CURVES.spring,
                    }
                  : undefined),
              }}
            >
              <span
                className="text-lg italic font-semibold tracking-wider text-white"
                style={{ fontFamily: PRESTIGE_WEDDING_CONFIG.typography.displaySerif }}
              >
                {coupleMonogram}
              </span>
            </div>
          </div>

          {/* Composition typographique centrale inférieure (< 5s séquencée) */}
          <div className="relative z-10 px-5 pb-6 pt-28 text-center space-y-2">
            {/* Save the Date — écriture progressive (clip-path gauche -> droite) */}
            <p
              className="text-[48px] sm:text-[56px] leading-none text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.55)]"
              style={{
                fontFamily: PRESTIGE_WEDDING_CONFIG.typography.script,
                ...(animateMotion
                  ? {
                      opacity: heroEntered ? 1 : 0,
                      clipPath: heroEntered ? 'inset(0 0% 0 0)' : 'inset(0 100% 0 0)',
                      transitionProperty: 'clip-path, opacity',
                      transitionDuration: '1100ms, 450ms',
                      transitionDelay: `${heroEntered ? 350 : 0}ms`,
                      transitionTimingFunction: PRESTIGE_CURVES.out,
                    }
                  : undefined),
              }}
            >
              {PRESTIGE_WEDDING_CONFIG.heroEyebrow}
            </p>

            {/* Prénoms — resserrement de tracking + fondu */}
            <h1
              className="text-[12.5px] sm:text-[13.5px] font-light text-white/95 uppercase text-balance"
              style={{
                fontFamily: PRESTIGE_WEDDING_CONFIG.typography.editorialSans,
                letterSpacing: animateMotion && !heroEntered ? '0.42em' : '0.28em',
                ...(animateMotion
                  ? {
                      opacity: heroEntered ? 1 : 0,
                      transform: heroEntered ? 'translate3d(0, 0, 0)' : 'translate3d(0, 10px, 0)',
                      transitionProperty: 'letter-spacing, transform, opacity',
                      transitionDuration: '850ms',
                      transitionDelay: `${heroEntered ? 850 : 0}ms`,
                      transitionTimingFunction: PRESTIGE_CURVES.out,
                    }
                  : undefined),
              }}
            >
              {heroFirstNamesLine}
            </h1>

            {/* Trait séparateur scaleX */}
            <div
              className="mx-auto h-px w-48 bg-white/30 my-2.5 origin-center"
              style={
                animateMotion
                  ? {
                      opacity: heroEntered ? 1 : 0,
                      transform: heroEntered ? 'scaleX(1)' : 'scaleX(0)',
                      transitionProperty: 'transform, opacity',
                      transitionDuration: '650ms',
                      transitionDelay: `${heroEntered ? 1250 : 0}ms`,
                      transitionTimingFunction: PRESTIGE_CURVES.out,
                    }
                  : undefined
              }
              aria-hidden="true"
            />

            {heroFormattedDate && (
              <div className="overflow-hidden">
                <p
                  className="text-[15.5px] sm:text-[16.5px] font-medium tracking-[0.06em] text-white"
                  style={{
                    fontFamily: PRESTIGE_WEDDING_CONFIG.typography.editorialSans,
                    ...(animateMotion
                      ? {
                          opacity: heroEntered ? 1 : 0,
                          transform: heroEntered
                            ? 'translate3d(0, 0, 0)'
                            : 'translate3d(0, 100%, 0)',
                          transitionProperty: 'transform, opacity',
                          transitionDuration: '700ms',
                          transitionDelay: `${heroEntered ? 1500 : 0}ms`,
                          transitionTimingFunction: PRESTIGE_CURVES.out,
                        }
                      : undefined),
                  }}
                >
                  {heroFormattedDate}
                </p>
              </div>
            )}

            <p
              className="pt-0.5 text-[25px] sm:text-[28px] leading-none"
              style={{
                fontFamily: PRESTIGE_WEDDING_CONFIG.typography.script,
                color: '#D86A2C',
                ...(animateMotion
                  ? {
                      opacity: heroEntered ? 1 : 0,
                      clipPath: heroEntered ? 'inset(0 0% 0 0)' : 'inset(0 100% 0 0)',
                      transitionProperty: 'clip-path, opacity',
                      transitionDuration: '950ms, 400ms',
                      transitionDelay: `${heroEntered ? 1850 : 0}ms`,
                      transitionTimingFunction: PRESTIGE_CURVES.out,
                    }
                  : undefined),
              }}
            >
              {PRESTIGE_WEDDING_CONFIG.heroSubscript}
            </p>

            {/* Flèche de défilement discrète (disparaît dès le premier scroll) */}
            {!previewMode && (
              <div
                aria-hidden="true"
                className="pt-2 flex justify-center transition-opacity duration-500"
                style={{
                  opacity: heroEntered && !hasScrolledPastHero ? 0.72 : 0,
                  transitionDelay: heroEntered && !hasScrolledPastHero ? '2650ms' : '0ms',
                }}
              >
                <ChevronDown
                  className="h-5 w-5 text-[#F3B48E]"
                  style={
                    animateMotion && !hasScrolledPastHero
                      ? { animation: 'prestigeScrollBounce 1.8s ease-in-out infinite' }
                      : undefined
                  }
                />
              </div>
            )}
          </div>
        </section>

        {/* ================================================================ */}
        {/* SECTION 2 — WELCOME (Capsule invité + Arche crème/ivoire)        */}
        {/* ================================================================ */}
        <section id="prestige-section-welcome" className="px-4 -mt-1 space-y-6">
          {/* Capsule nominative bordée cuivre orange + reflet 45° toutes les 8s */}
          <div
            className="relative overflow-hidden rounded-[28px] border-[1.5px] px-4 py-3.5 shadow-2xl flex items-center gap-3.5"
            style={{
              backgroundColor: 'rgba(17, 9, 5, 0.96)',
              borderColor: palette.copperAccent,
              ...(animateMotion
                ? {
                    opacity: heroEntered ? 1 : 0,
                    transform: heroEntered ? 'translate3d(0, 0, 0)' : 'translate3d(0, 22px, 0)',
                    transitionProperty: 'transform, opacity',
                    transitionDuration: '750ms',
                    transitionDelay: `${heroEntered ? 2250 : 0}ms`,
                    transitionTimingFunction: PRESTIGE_CURVES.out,
                  }
                : undefined),
            }}
          >
            {animateMotion && heroEntered && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-[#E8662B]/25 to-transparent"
                style={{
                  animation: 'prestigeSheenSweep 8s ease-in-out 2850ms infinite',
                }}
              />
            )}

            <div className="relative shrink-0">
              {animateMotion && heroEntered && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full border border-[#E8662B]/65"
                  style={{
                    animation: 'prestigeRingHalo 4.4s ease-out 2900ms infinite',
                  }}
                />
              )}
              <div
                className="relative flex h-13 w-13 items-center justify-center rounded-full border text-base font-semibold text-white"
                style={{
                  backgroundColor: '#190E09',
                  borderColor: 'rgba(255, 255, 255, 0.25)',
                  fontFamily: PRESTIGE_WEDDING_CONFIG.typography.guestSans,
                  ...(animateMotion
                    ? {
                        opacity: heroEntered ? 1 : 0,
                        transform: heroEntered ? 'scale(1)' : 'scale(0.55)',
                        transitionProperty: 'transform, opacity',
                        transitionDuration: '650ms',
                        transitionDelay: `${heroEntered ? 2450 : 0}ms`,
                        transitionTimingFunction: PRESTIGE_CURVES.spring,
                      }
                    : undefined),
                }}
                aria-hidden="true"
              >
                {extractGuestInitials(invitation.guestDisplayName)}
              </div>
            </div>

            <div className="relative z-10 min-w-0 flex-1 space-y-0.5">
              <p
                className="text-[17px] sm:text-[17.5px] font-bold text-white leading-tight break-words"
                style={{ fontFamily: PRESTIGE_WEDDING_CONFIG.typography.guestSans }}
              >
                {invitation.guestDisplayName || PRESTIGE_WEDDING_CONFIG.defaultGuestFallback}
              </p>
              <div
                className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium uppercase tracking-[0.16em] text-[#D8C7B9]"
                style={{ fontFamily: PRESTIGE_WEDDING_CONFIG.typography.editorialSans }}
              >
                <span>
                  TABLE : {invitation.tableName || PRESTIGE_WEDDING_CONFIG.defaultTableFallback}
                </span>
                {allowedCompanionsCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {invitation.maxEntries} PLACES ({allowedCompanionsCount} ACCOMPAGNANT
                      {allowedCompanionsCount > 1 ? 'S' : ''})
                    </span>
                  </>
                )}
              </div>
              {existingCompanions.length > 0 && (
                <p className="text-[11px] text-[#F3B48E] break-words">
                  Accompagné(e) de : {existingCompanions.join(', ')}
                </p>
              )}
            </div>
          </div>

          {/* Grande carte arche crème / papeterie lignée (Révélation clip-path + anneau tracé) */}
          <div
            ref={(el) => {
              archSection.ref.current = el;
            }}
            className="relative pt-[72px]"
          >
            {archPortraitPhoto && (
              <div className="absolute left-1/2 top-0 z-20 -translate-x-1/2">
                <div
                  className="relative h-36 w-36 sm:h-40 sm:w-40 overflow-hidden rounded-full"
                  style={{
                    boxShadow: '0 12px 28px rgba(0, 0, 0, 0.36)',
                    backgroundColor: palette.cardDarkBg,
                    ...(animateMotion
                      ? {
                          opacity: archSection.hasEntered ? 1 : 0,
                          transform: archSection.hasEntered ? 'scale(1)' : 'scale(0.65)',
                          transitionProperty: 'transform, opacity',
                          transitionDuration: '900ms',
                          transitionDelay: `${archSection.hasEntered ? 220 : 0}ms`,
                          transitionTimingFunction: PRESTIGE_CURVES.out,
                        }
                      : undefined),
                  }}
                >
                  <img
                    src={archPortraitPhoto}
                    alt={coupleDisplayFull}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                    style={
                      animateMotion
                        ? {
                            filter: archSection.hasEntered ? 'blur(0px)' : 'blur(14px)',
                            transitionProperty: 'filter',
                            transitionDuration: '1000ms',
                            transitionDelay: `${archSection.hasEntered ? 240 : 0}ms`,
                            transitionTimingFunction: PRESTIGE_CURVES.out,
                          }
                        : undefined
                    }
                  />
                  {/* Anneau SVG orange dessiné progressivement (stroke-dashoffset 1400ms) */}
                  <svg
                    viewBox={`0 0 ${archRingSize} ${archRingSize}`}
                    className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
                    aria-hidden="true"
                  >
                    <circle
                      cx={archRingSize / 2}
                      cy={archRingSize / 2}
                      r={archRingRadius}
                      fill="none"
                      stroke={palette.copperAccent}
                      strokeWidth={archRingStroke}
                      strokeLinecap="round"
                      strokeDasharray={archRingCircumference}
                      strokeDashoffset={
                        animateMotion && !archSection.hasEntered ? archRingCircumference : 0
                      }
                      style={
                        animateMotion
                          ? {
                              transition: `stroke-dashoffset 1400ms ${PRESTIGE_CURVES.out} 420ms`,
                            }
                          : undefined
                      }
                    />
                  </svg>
                </div>
              </div>
            )}

            <div
              className="rounded-t-[165px] sm:rounded-t-[260px] md:rounded-t-[300px] rounded-b-[28px] px-5 sm:px-10 pb-9 pt-[94px] sm:pt-[104px] text-center shadow-2xl space-y-5 overflow-hidden"
              style={{
                backgroundColor: palette.surfaceIvory,
                backgroundImage: STATIONERY_RULED_BG,
                color: palette.inkPrimary,
                ...(animateMotion
                  ? {
                      clipPath: archSection.hasEntered
                        ? 'inset(0% 0 0 0)'
                        : 'inset(100% 0 0 0)',
                      opacity: archSection.hasEntered ? 1 : 0.2,
                      transitionProperty: 'clip-path, opacity',
                      transitionDuration: '1100ms, 500ms',
                      transitionTimingFunction: PRESTIGE_CURVES.out,
                    }
                  : undefined),
              }}
            >
              <div className="space-y-1">
                <h2
                  className="text-[26px] sm:text-[32px] font-bold tracking-[0.04em] uppercase leading-[1.15] text-balance break-words"
                  style={{
                    fontFamily: PRESTIGE_WEDDING_CONFIG.typography.displaySerif,
                    color: palette.inkPrimary,
                  }}
                >
                  {coupleParts.right ? (
                    <>
                      <span className="block overflow-hidden">
                        <span
                          className="inline-block"
                          style={
                            animateMotion
                              ? {
                                  transform: archSection.hasEntered
                                    ? 'translate3d(0, 0, 0)'
                                    : 'translate3d(0, 100%, 0)',
                                  transitionProperty: 'transform',
                                  transitionDuration: '700ms',
                                  transitionDelay: `${archSection.hasEntered ? 520 : 0}ms`,
                                  transitionTimingFunction: PRESTIGE_CURVES.out,
                                }
                              : undefined
                          }
                        >
                          {coupleParts.left}{' '}
                          <span className="mx-1 italic font-semibold">&amp;</span>
                        </span>
                      </span>
                      <span className="block overflow-hidden">
                        <span
                          className="inline-block"
                          style={
                            animateMotion
                              ? {
                                  transform: archSection.hasEntered
                                    ? 'translate3d(0, 0, 0)'
                                    : 'translate3d(0, 100%, 0)',
                                  transitionProperty: 'transform',
                                  transitionDuration: '700ms',
                                  transitionDelay: `${archSection.hasEntered ? 660 : 0}ms`,
                                  transitionTimingFunction: PRESTIGE_CURVES.out,
                                }
                              : undefined
                          }
                        >
                          {coupleParts.right}
                        </span>
                      </span>
                    </>
                  ) : (
                    coupleDisplayFull
                  )}
                </h2>
              </div>

              <div className="flex items-center justify-center gap-4 pt-0.5" aria-hidden="true">
                <span
                  className="h-px flex-1 max-w-[96px] bg-[#9C8B7E]/45 origin-right"
                  style={
                    animateMotion
                      ? {
                          transform: archSection.hasEntered ? 'scaleX(1)' : 'scaleX(0)',
                          transition: `transform 650ms ${PRESTIGE_CURVES.out} 780ms`,
                        }
                      : undefined
                  }
                />
                <span
                  className="inline-flex"
                  style={
                    animateMotion
                      ? {
                          transform: archSection.hasEntered
                            ? 'rotate(0deg) scale(1)'
                            : 'rotate(-18deg) scale(0.5)',
                          opacity: archSection.hasEntered ? 1 : 0,
                          transition: `transform 600ms ${PRESTIGE_CURVES.spring} 820ms, opacity 400ms ease 820ms`,
                        }
                      : undefined
                  }
                >
                  <PrestigeHeartFlourish />
                </span>
                <span
                  className="h-px flex-1 max-w-[96px] bg-[#9C8B7E]/45 origin-left"
                  style={
                    animateMotion
                      ? {
                          transform: archSection.hasEntered ? 'scaleX(1)' : 'scaleX(0)',
                          transition: `transform 650ms ${PRESTIGE_CURVES.out} 780ms`,
                        }
                      : undefined
                  }
                />
              </div>

              <div className="space-y-4 max-w-[36ch] mx-auto pt-0.5">
                <p
                  className="text-[15px] sm:text-[15.5px] leading-[1.58] font-normal"
                  style={{
                    color: '#332017',
                    ...(animateMotion
                      ? {
                          opacity: archSection.hasEntered ? 1 : 0,
                          transform: archSection.hasEntered
                            ? 'translate3d(0, 0, 0)'
                            : 'translate3d(0, 12px, 0)',
                          transition: `transform 650ms ${PRESTIGE_CURVES.out} 880ms, opacity 650ms ease 880ms`,
                        }
                      : undefined),
                  }}
                >
                  {ev.introText?.trim() ||
                    'Entourés de leurs familles, ils ont l’immense joie de vous convier à leur mariage.'}
                </p>
                <p
                  className="text-[14.5px] sm:text-[15px] leading-relaxed font-normal"
                  style={{
                    color: '#332017',
                    ...(animateMotion
                      ? {
                          opacity: archSection.hasEntered ? 1 : 0,
                          transform: archSection.hasEntered
                            ? 'translate3d(0, 0, 0)'
                            : 'translate3d(0, 12px, 0)',
                          transition: `transform 650ms ${PRESTIGE_CURVES.out} 1020ms, opacity 650ms ease 1020ms`,
                        }
                      : undefined),
                  }}
                >
                  Votre présence illuminera notre journée
                </p>
              </div>

              {/* Encart pointillé animé (bordure SVG marchante 24s) */}
              <div
                className="relative rounded-[24px] px-5 py-5 space-y-1.5"
                style={{
                  backgroundColor: 'rgba(243, 224, 203, 0.36)',
                  ...(animateMotion
                    ? {
                        opacity: archSection.hasEntered ? 1 : 0,
                        transform: archSection.hasEntered ? 'scale(1)' : 'scale(0.95)',
                        transition: `transform 650ms ${PRESTIGE_CURVES.spring} 1140ms, opacity 500ms ease 1140ms`,
                      }
                    : undefined),
                }}
              >
                <svg
                  className="pointer-events-none absolute inset-[1px] h-[calc(100%-2px)] w-[calc(100%-2px)] overflow-visible"
                  aria-hidden="true"
                >
                  <rect
                    x="0.5%"
                    y="1%"
                    width="99%"
                    height="98%"
                    rx="23"
                    ry="23"
                    fill="none"
                    stroke="rgba(223, 95, 35, 0.58)"
                    strokeWidth="1.5"
                    strokeDasharray="8 6"
                    className={!archSection.isInView ? 'prestige-offscreen' : ''}
                    style={
                      animateMotion
                        ? { animation: 'prestigeDashMarch 24s linear infinite' }
                        : undefined
                    }
                  />
                </svg>

                {ev.dressCodeTitle?.trim() || ev.dressCodePalette?.trim() ? (
                  <>
                    <p
                      className="text-[10.5px] font-semibold uppercase tracking-[0.24em]"
                      style={{
                        color: palette.copperAccent,
                        fontFamily: PRESTIGE_WEDDING_CONFIG.typography.editorialSans,
                      }}
                    >
                      {PRESTIGE_WEDDING_CONFIG.dressCodeEyebrow}
                    </p>
                    {ev.dressCodeTitle?.trim() && (
                      <p
                        className="text-[22px] sm:text-[24px] font-bold leading-snug"
                        style={{
                          fontFamily: PRESTIGE_WEDDING_CONFIG.typography.displaySerif,
                          color: palette.inkPrimary,
                        }}
                      >
                        {ev.dressCodeTitle.trim()}
                      </p>
                    )}
                    {ev.dressCodePalette?.trim() && (
                      <p className="text-[13px] font-normal" style={{ color: palette.inkMuted }}>
                        {ev.dressCodePalette.trim()}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <p
                      className="text-[10.5px] font-semibold uppercase tracking-[0.24em]"
                      style={{
                        color: palette.copperAccent,
                        fontFamily: PRESTIGE_WEDDING_CONFIG.typography.editorialSans,
                      }}
                    >
                      Invitation Nominative
                    </p>
                    <p
                      className="text-[21px] sm:text-[23px] font-bold leading-snug"
                      style={{
                        fontFamily: PRESTIGE_WEDDING_CONFIG.typography.displaySerif,
                        color: palette.inkPrimary,
                      }}
                    >
                      {ev.receptionTitle || ev.ceremonyTitle || ev.title}
                    </p>
                    <p className="text-[13px] font-normal" style={{ color: palette.inkMuted }}>
                      {[
                        heroFormattedDate || ev.eventDateLabel,
                        ev.receptionTime || ev.eventTimeLabel,
                        ev.receptionVenue || ev.venueName || ev.venueCity,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/* SECTION 3 — COUNTDOWN & CELEBRATION (Sans Programme)             */}
        {/* ================================================================ */}
        <div className="pt-5">
          <PrestigeCountdownBlock
            title={ev.receptionTitle || ev.title || 'Réception'}
            eventDate={ev.eventDate}
            eventDateLabel={ev.eventDateLabel}
            ceremonyTitle={ev.ceremonyTitle}
            ceremonyTime={ev.ceremonyTime}
            ceremonyVenue={ev.ceremonyVenue}
            ceremonyAddress={ev.ceremonyAddress}
            ceremonyMapsUrl={ev.ceremonyMapsUrl}
            receptionTitle={ev.receptionTitle}
            receptionTime={ev.receptionTime || ev.eventTimeLabel}
            receptionVenue={
              ev.receptionVenue?.trim() ||
              (!(
                ev.ceremonyVenue?.trim() ||
                ev.ceremonyAddress?.trim() ||
                ev.ceremonyTime?.trim() ||
                isSafeHttpsUrl(ev.ceremonyMapsUrl)
              )
                ? ev.venueName
                : '')
            }
            receptionAddress={ev.receptionAddress}
            receptionMapsUrl={ev.receptionMapsUrl}
            venueCity={ev.venueCity}
            venueFallback={PRESTIGE_WEDDING_CONFIG.defaultVenueFallback}
            tilePhotos={countdownTilePhotos}
            previewMode={previewMode}
            isDesktop={isDesktopForced}
          />
        </div>

        {/* ================================================================ */}
        {/* SECTION 4 — PHOTO GALLERY (« Nos Moments Précieux »)             */}
        {/* ================================================================ */}
        <PrestigeGallerySection
          photos={uniqueGalleryPhotos}
          coupleLabel={coupleDisplayFull}
          previewMode={previewMode}
          isDesktop={isDesktopForced}
        />

        {/* ================================================================ */}
        {/* SECTION 5 — RSVP (Ripple tactile, icône tracée & 14 confettis)   */}
        {/* ================================================================ */}
        <section
          id="prestige-section-rsvp"
          ref={(el) => {
            rsvpSection.ref.current = el;
          }}
          className="px-4 pt-3 pb-2"
          style={
            animateMotion
              ? {
                  opacity: rsvpSection.hasEntered ? 1 : 0,
                  transform: rsvpSection.hasEntered
                    ? 'translate3d(0, 0, 0)'
                    : 'translate3d(0, 20px, 0)',
                  transition: `transform 650ms ${PRESTIGE_CURVES.out}, opacity 650ms ease`,
                }
              : undefined
          }
        >
          <div className="relative px-2 py-4 space-y-5 text-center">
            {/* Confettis GPU exclusivement lors de la confirmation */}
            {showConfetti && animateMotion && (
              <div
                key={`confetti-${confettiKey}`}
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1/2 z-30"
              >
                {CONFETTI_SPECS.map((c, idx) => (
                  <span
                    key={`cf_${idx}`}
                    className="absolute rounded-[2px]"
                    style={
                      {
                        width: c.size,
                        height: c.size * 1.4,
                        backgroundColor: c.color,
                        '--cx': c.cx,
                        '--cy': c.cy,
                        '--cr': c.cr,
                        animation: `prestigeConfettiBurst 1600ms ${PRESTIGE_CURVES.out} ${c.delay} forwards`,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>
            )}

            {/* Pastille d'état RSVP avec tracé vectoriel animé */}
            <div className="flex justify-center">
              <div
                className="inline-flex items-center gap-2.5 rounded-full border px-7 py-3.5 text-[12px] font-semibold uppercase tracking-[0.2em] shadow-xl transition-colors duration-300"
                style={{
                  borderColor:
                    rsvpStatus === 'confirmed'
                      ? 'rgba(34, 197, 94, 0.45)'
                      : 'rgba(223, 95, 35, 0.28)',
                  backgroundColor:
                    rsvpStatus === 'confirmed' ? 'rgba(22, 163, 74, 0.14)' : '#160B06',
                  color: rsvpStatus === 'confirmed' ? '#86EFAC' : '#EFE2D3',
                  fontFamily: PRESTIGE_WEDDING_CONFIG.typography.editorialSans,
                }}
              >
                {rsvpStatus === 'confirmed' ? (
                  <PrestigeStrokeCheck active={rsvpStatus === 'confirmed'} color="#86EFAC" size={16} />
                ) : rsvpStatus === 'declined' ? (
                  <PrestigeStrokeCross active={rsvpStatus === 'declined'} color="#EFE2D3" size={16} />
                ) : (
                  <Users className="h-4 w-4 text-[#D6C6B8]" />
                )}
                <span>
                  {rsvpStatus === 'confirmed'
                    ? 'Présence confirmée'
                    : rsvpStatus === 'declined'
                      ? 'Absence enregistrée'
                      : 'En attente de confirmation'}
                </span>
              </div>
            </div>

            <p className="text-sm leading-relaxed text-[#D6C6B8] max-w-[38ch] mx-auto">
              {ev.rsvpNote?.trim() || 'Merci de confirmer votre présence.'}
            </p>

            {/* Sélection du nombre de personnes & accompagnants */}
            {invitation.maxEntries > 1 && (
              <div
                className="rounded-2xl border p-4 text-left space-y-3"
                style={{
                  backgroundColor: '#120B07',
                  borderColor: palette.hairlineDark,
                }}
              >
                <div>
                  <label
                    htmlFor="prestige-attending-count"
                    className="block text-xs font-semibold text-[#F3B48E] mb-1.5"
                  >
                    Nombre de personnes présentes (max. {invitation.maxEntries})
                  </label>
                  <select
                    id="prestige-attending-count"
                    value={attendingCount}
                    onChange={(e) => setAttendingCount(Number(e.target.value))}
                    className="w-full min-h-[44px] rounded-xl border bg-[#1E130D] px-3 text-sm text-white focus:outline-none focus:border-[#DF5F23]"
                    style={{ borderColor: palette.hairlineDark }}
                  >
                    {Array.from({ length: invitation.maxEntries }, (_, idx) => idx + 1).map(
                      (count) => (
                        <option key={count} value={count}>
                          {count} personne{count > 1 ? 's' : ''}
                        </option>
                      ),
                    )}
                  </select>
                </div>

                {requiredCompanionSlots > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#D6C6B8]">
                      Nom(s) des accompagnant(s)
                    </p>
                    {Array.from({ length: requiredCompanionSlots }, (_, idx) => (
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
                        placeholder={`Nom complet de l’accompagnant ${idx + 1}`}
                        maxLength={100}
                        className="w-full min-h-[42px] rounded-xl border bg-[#1E130D] px-3 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-[#DF5F23]"
                        style={{ borderColor: palette.hairlineDark }}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Boutons Confirmer & Décliner avec onde tactile */}
            <div className="mx-auto flex w-full max-w-[238px] flex-col gap-3 pt-1">
              <button
                type="button"
                disabled={savingRsvp}
                onClick={(e) => void handleRsvpClick('confirmed', e)}
                className="relative overflow-hidden min-h-[46px] inline-flex items-center justify-center rounded-full border-[1.5px] px-6 py-2.5 text-[13.5px] font-medium transition-transform active:scale-[0.97] cursor-pointer disabled:opacity-60"
                style={{
                  backgroundColor:
                    rsvpStatus === 'confirmed' ? '#E56925' : 'rgba(22, 11, 6, 0.72)',
                  borderColor: '#E56925',
                  color: rsvpStatus === 'confirmed' ? '#1A0D06' : '#FFFFFF',
                }}
              >
                {ripple && ripple.target === 'confirmed' && (
                  <span
                    key={ripple.id}
                    aria-hidden="true"
                    className="pointer-events-none absolute h-48 w-48 rounded-full bg-white/45"
                    style={{
                      left: ripple.x,
                      top: ripple.y,
                      animation: 'prestigeRippleExpand 560ms ease-out forwards',
                    }}
                  />
                )}
                <span className="relative z-10">Je serai présent(e)</span>
              </button>

              <button
                type="button"
                disabled={savingRsvp}
                onClick={(e) => void handleRsvpClick('declined', e)}
                className="relative overflow-hidden min-h-[46px] inline-flex items-center justify-center rounded-full border px-6 py-2.5 text-[13.5px] font-semibold transition-transform active:scale-[0.97] cursor-pointer disabled:opacity-60"
                style={{
                  backgroundColor: '#E56925',
                  borderColor: rsvpStatus === 'declined' ? '#F3B48E' : '#E56925',
                  color: '#1A0D06',
                }}
              >
                {ripple && ripple.target === 'declined' && (
                  <span
                    key={ripple.id}
                    aria-hidden="true"
                    className="pointer-events-none absolute h-48 w-48 rounded-full bg-white/40"
                    style={{
                      left: ripple.x,
                      top: ripple.y,
                      animation: 'prestigeRippleExpand 560ms ease-out forwards',
                    }}
                  />
                )}
                <span className="relative z-10">Je ne pourrai pas venir</span>
              </button>
            </div>

            {rsvpFeedback && (
              <p className="rounded-xl bg-white/10 px-4 py-2.5 text-xs font-medium text-[#F6EFE6]">
                {rsvpFeedback}
              </p>
            )}
          </div>
        </section>

        {/* ================================================================ */}
        {/* SECTION 6 — DRINKS & PERSONAL QR PASS                            */}
        {/* ================================================================ */}
        <section className="px-4 pt-5 space-y-5">
          {/* Carte dégradé cuivre : Choix de boisson */}
          <div
            id="prestige-section-drinks"
            ref={(el) => {
              drinksSection.ref.current = el;
            }}
            className="rounded-[30px] px-5 py-8 sm:p-7 shadow-2xl space-y-5 text-white"
            style={{
              background:
                'linear-gradient(180deg, #E16022 0%, #A94A22 52%, #7D3B21 100%)',
              ...(animateMotion
                ? {
                    opacity: drinksSection.hasEntered ? 1 : 0,
                    transform: drinksSection.hasEntered
                      ? 'translate3d(0, 0, 0)'
                      : 'translate3d(0, 22px, 0)',
                    transition: `transform 700ms ${PRESTIGE_CURVES.out}, opacity 650ms ease`,
                  }
                : undefined),
            }}
          >
            <div className="text-center space-y-2">
              <div
                className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/15"
                style={
                  animateMotion
                    ? {
                        transform: drinksSection.hasEntered
                          ? 'rotate(0deg) scale(1)'
                          : 'rotate(-14deg) scale(0.75)',
                        transition: `transform 650ms ${PRESTIGE_CURVES.spring} 150ms`,
                      }
                    : undefined
                }
              >
                <Wine className="h-6 w-6 text-white" />
              </div>
              <h2
                className="text-[26px] sm:text-[28px] font-bold tracking-[-0.01em] text-white"
                style={{ fontFamily: PRESTIGE_WEDDING_CONFIG.typography.guestSans }}
              >
                Choix de boisson
              </h2>
              <p className="text-[13.5px] text-white/95">
                Sélectionnez jusqu’à {maxDrinkSelections} boisson
                {maxDrinkSelections > 1 ? 's' : ''}
              </p>
              <p className="text-[12.5px] font-normal text-white/90 tabular-nums">
                <span
                  key={selectedDrinks.length}
                  className="inline-block font-semibold"
                  style={
                    animateMotion
                      ? { animation: `prestigeCounterBump 320ms ${PRESTIGE_CURVES.spring} 1` }
                      : undefined
                  }
                >
                  {selectedDrinks.length}
                </span>
                /{maxDrinkSelections} sélectionnée(s)
                {selectedDrinks.length > 0 ? ` : ${selectedDrinks.join(', ')}` : ''}
              </p>
            </div>

            {combinedDrinks.length === 0 ? (
              <p className="rounded-2xl bg-black/15 px-4 py-4 text-center text-xs text-white/90">
                La carte des boissons sera bientôt disponible.
              </p>
            ) : (
              <div className="space-y-5">
                <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                  {combinedDrinks.map((drink, idx) => {
                    const selected = selectedDrinks.includes(drink.label);
                    const isAtMaxUnselected =
                      !selected && selectedDrinks.length >= maxDrinkSelections;
                    const isShaking = shakeDrinkId === drink.id;
                    return (
                      <button
                        key={drink.id}
                        type="button"
                        onClick={() => toggleDrink(drink.id, drink.label)}
                        aria-pressed={selected}
                        className="min-h-[46px] rounded-[14px] px-1.5 py-2 text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.03em] shadow-sm transition-all duration-200 active:scale-[0.95] flex items-center justify-center gap-1 cursor-pointer min-w-0"
                        style={{
                          backgroundColor: selected ? '#2B160B' : '#FFFFFF',
                          color: selected ? '#FFFFFF' : '#1A0E08',
                          border: selected
                            ? '2px solid #E99D44'
                            : '1px solid rgba(255,255,255,0.8)',
                          opacity: animateMotion
                            ? drinksSection.hasEntered
                              ? isAtMaxUnselected
                                ? 0.48
                                : 1
                              : 0
                            : isAtMaxUnselected
                              ? 0.48
                              : 1,
                          transform: selected ? 'scale(1.03)' : 'scale(1)',
                          transitionDelay:
                            animateMotion && !drinksSection.hasEntered
                              ? '0ms'
                              : `${drinksSection.hasEntered && !isAtMaxUnselected ? Math.min(idx * 45, 550) : 0}ms`,
                          animation: isShaking ? 'prestigeShakeX 340ms ease-in-out 1' : undefined,
                        }}
                      >
                        {selected && <PrestigeStrokeCheck active={selected} color="#E99D44" size={12} />}
                        <span className="break-words text-center leading-[1.15] line-clamp-2">
                          {drink.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {drinksLimitWarning && (
                  <p className="rounded-xl bg-[#1E130D]/85 px-3 py-2 text-center text-xs font-medium text-[#F6EFE6]">
                    {drinksLimitWarning}
                  </p>
                )}

                <div className="pt-1 flex flex-col items-center gap-2">
                  <button
                    type="button"
                    disabled={savingRsvp}
                    onClick={() => void handleSendDrinks()}
                    className="min-h-[46px] w-full sm:w-auto sm:min-w-[230px] rounded-full bg-[#1A0E08] px-6 py-2.5 text-xs font-semibold uppercase tracking-wider text-white shadow-lg transition-transform active:scale-[0.98] cursor-pointer disabled:opacity-60"
                  >
                    {savingRsvp ? 'Enregistrement...' : 'Enregistrer mes boissons'}
                  </button>
                  {drinksFeedback && (
                    <p className="text-xs font-medium text-white text-center">{drinksFeedback}</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Carte QR Pass personnel & Table avec révélation scan laser */}
          <div
            id="prestige-section-qr"
            ref={(el) => {
              qrSection.ref.current = el;
            }}
            className="rounded-[28px] border p-6 sm:p-7 text-center shadow-2xl space-y-4"
            style={{
              backgroundColor: palette.cardDarkBg,
              borderColor: palette.copperBorder,
              ...(animateMotion
                ? {
                    opacity: qrSection.hasEntered ? 1 : 0,
                    transform: qrSection.hasEntered
                      ? 'translate3d(0, 0, 0)'
                      : 'translate3d(0, 22px, 0)',
                    transition: `transform 700ms ${PRESTIGE_CURVES.out}, opacity 650ms ease`,
                  }
                : undefined),
            }}
          >
            <div className="space-y-1">
              <p className="inline-flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-white/90">
                <QrCode className="h-4 w-4 text-[#DF5F23]" />
                <span>Code d’invitation</span>
              </p>
              <p
                className="text-xl font-semibold text-[#F6EFE6]"
                style={{ fontFamily: PRESTIGE_WEDDING_CONFIG.typography.displaySerif }}
              >
                Table : {invitation.tableName || PRESTIGE_WEDDING_CONFIG.defaultTableFallback}
              </p>
              <p className="text-xs text-[#D6C6B8] tabular-nums">
                Code {invitation.shortCode || '—'} · {invitation.validatedEntries}/
                {invitation.maxEntries} entrée{invitation.maxEntries > 1 ? 's' : ''}
              </p>
            </div>

            <div
              className="relative mx-auto inline-flex items-center justify-center overflow-hidden rounded-3xl bg-white p-4 shadow-xl"
              style={
                animateMotion
                  ? {
                      transform: qrSection.hasEntered ? 'scale(1)' : 'scale(0.86)',
                      opacity: qrSection.hasEntered ? 1 : 0,
                      transition: `transform 700ms ${PRESTIGE_CURVES.spring} 140ms, opacity 500ms ease 140ms`,
                    }
                  : undefined
              }
            >
              <div
                style={
                  animateMotion
                    ? {
                        clipPath: qrSection.hasEntered
                          ? 'inset(0 0 0% 0)'
                          : 'inset(0 0 100% 0)',
                        transition: `clip-path 1400ms ${PRESTIGE_CURVES.out} 260ms`,
                      }
                    : undefined
                }
              >
                <DotQrCodeSvg payload={qrPayload} size={196} dotColor={palette.qrInk} />
              </div>

              {/* Ligne de scan dorée synchronisée à l'entrée + balayage discret toutes les 6s */}
              {animateMotion && qrSection.hasEntered && (
                <>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 right-3 top-4 h-[2px] rounded-full bg-gradient-to-r from-transparent via-[#E8662B] to-transparent shadow-[0_0_12px_rgba(232,102,43,0.9)]"
                    style={{
                      animation: `prestigeQrScanIntro 1400ms ${PRESTIGE_CURVES.out} 260ms forwards`,
                    }}
                  />
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute left-3 right-3 top-4 h-[2px] rounded-full bg-gradient-to-r from-transparent via-[#E99D44] to-transparent ${
                      !qrSection.isInView ? 'prestige-offscreen' : ''
                    }`}
                    style={{
                      animation: 'prestigeQrScanSweep 6s ease-in-out 2200ms infinite',
                    }}
                  />
                </>
              )}
            </div>

            <div className="flex flex-col items-center gap-2 pt-1">
              <button
                type="button"
                disabled={downloadingQr || previewMode}
                onClick={() => void handleDownloadQrPass()}
                aria-label="Télécharger le pass QR personnel"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-6 py-2.5 text-xs font-semibold text-white shadow-lg transition-transform hover:brightness-110 active:scale-[0.98] cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: palette.copperActionBg }}
              >
                <Download className="h-4 w-4" />
                <span>{downloadingQr ? 'Préparation du pass...' : 'Télécharger le pass'}</span>
              </button>
              <p className="inline-flex items-center gap-1.5 text-[11px] text-[#D6C6B8]">
                <Hourglass
                  className={`h-3.5 w-3.5 text-[#EE7438] shrink-0 ${
                    !qrSection.isInView ? 'prestige-offscreen' : ''
                  }`}
                  style={
                    animateMotion
                      ? { animation: 'prestigeHourglassTurn 5.5s ease-in-out infinite' }
                      : undefined
                  }
                  aria-hidden="true"
                />
                <span>Présentez ce code QR à l’accueil lors de votre arrivée.</span>
              </p>
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/* SECTION 7 — CADEAUX, MERCI & SIGNATURE                           */}
        {/* ================================================================ */}
        <PrestigeReveal
          as="section"
          id="prestige-section-thankyou"
          previewMode={previewMode}
          className="px-4 pt-5 space-y-5"
        >
          {(ev.giftTitle?.trim() || ev.giftNote?.trim()) && (
            <div
              className="rounded-[24px] border p-5 text-center space-y-2"
              style={{
                backgroundColor: palette.cardElevatedBg,
                borderColor: palette.copperBorder,
              }}
            >
              <p className="inline-flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#F3B48E]">
                <Gift className="h-4 w-4 text-[#DF5F23]" />
                <span>{ev.giftTitle?.trim() || 'Attention & Cadeaux'}</span>
              </p>
              {ev.giftNote?.trim() && (
                <p className="text-xs sm:text-sm leading-relaxed text-[#F6EFE6]/90 max-w-[44ch] mx-auto">
                  {ev.giftNote.trim()}
                </p>
              )}
            </div>
          )}

          {/* Carte finale de remerciement ivoire */}
          <div
            className="rounded-[28px] p-7 text-center shadow-2xl space-y-4"
            style={{
              backgroundColor: palette.surfaceIvory,
              backgroundImage: STATIONERY_RULED_BG,
              color: palette.inkPrimary,
            }}
          >
            <div className="flex items-center justify-center gap-4" aria-hidden="true">
              <span className="h-px flex-1 max-w-[84px] bg-[#9C8B7E]/45" />
              <PrestigeHeartFlourish />
              <span className="h-px flex-1 max-w-[84px] bg-[#9C8B7E]/45" />
            </div>

            <p
              className="text-4xl leading-none"
              style={{
                fontFamily: PRESTIGE_WEDDING_CONFIG.typography.script,
                color: palette.copperAccent,
              }}
            >
              Merci
            </p>

            <p
              className="text-sm sm:text-base italic leading-relaxed max-w-[38ch] mx-auto"
              style={{ color: palette.inkMuted }}
            >
              {ev.closingThanksText?.trim() || 'Merci de faire partie de notre histoire'}
            </p>

            <h3
              className="text-2xl font-bold uppercase tracking-[0.05em]"
              style={{ fontFamily: PRESTIGE_WEDDING_CONFIG.typography.displaySerif }}
            >
              {coupleDisplayFull}
            </h3>

            {(heroFormattedDate || ev.eventDateLabel) && (
              <p
                className="text-xs font-semibold uppercase tracking-[0.22em]"
                style={{
                  color: palette.inkMuted,
                  fontFamily: PRESTIGE_WEDDING_CONFIG.typography.editorialSans,
                }}
              >
                {heroFormattedDate || ev.eventDateLabel}
              </p>
            )}
          </div>

          {/* Barre signature bas de page */}
          <div
            className="rounded-2xl px-5 py-3.5 text-center space-y-1 shadow-lg"
            style={{
              backgroundColor: palette.surfaceCream,
              backgroundImage: STATIONERY_RULED_BG,
              color: palette.inkPrimary,
            }}
          >
            <p
              className="inline-flex items-center justify-center gap-1.5 text-xs font-medium"
              style={{ color: palette.inkMuted }}
            >
              <Heart className="h-3.5 w-3.5 fill-[#DF5F23] text-[#DF5F23] shrink-0" aria-hidden="true" />
              <span>
                Réalisé par <strong className="font-semibold text-[#23150E]">Cayo Nexus</strong>
              </span>
            </p>
            {whatsappClean && (
              <a
                href={`https://wa.me/${whatsappClean}`}
                target="_blank"
                rel="noreferrer"
                className="inline-block text-xs font-semibold underline-offset-4 hover:underline"
                style={{ color: palette.copperAccent }}
              >
                Contactez-nous sur WhatsApp
              </a>
            )}
          </div>
        </PrestigeReveal>
      </div>

      {/* ================================================================ */}
      {/* CONTRÔLES FLOTTANTS STATIQUES (Tous les éléments passent dessous) */}
      {/* ================================================================ */}
      {canPlayPublicMusic && resolvedMusicUrl && (
        <audio
          ref={musicAudioRef}
          src={resolvedMusicUrl}
          loop
          playsInline
          preload="auto"
          onError={handleBackgroundMusicError}
        />
      )}

      {/* Dock bas-gauche discret : Audio & WhatsApp */}
      {!previewMode && ((canPlayPublicMusic && resolvedMusicUrl) || whatsappClean) && (
        <div className="fixed bottom-5 left-4 z-50 flex items-center gap-2.5">
          {canPlayPublicMusic && resolvedMusicUrl && (
            <button
              type="button"
              data-cayo-music-toggle="true"
              onClick={handleToggleBackgroundMusic}
              aria-label={
                musicPlaying && !musicMutedByUser
                  ? 'Mettre la musique de fond en pause'
                  : 'Lire la musique de fond'
              }
              className="inline-flex h-12 items-center gap-2 rounded-full border px-3.5 text-xs font-medium text-white shadow-2xl transition-transform active:scale-95 cursor-pointer"
              style={{
                backgroundColor: 'rgba(20, 12, 8, 0.94)',
                borderColor: palette.copperBorder,
              }}
            >
              {musicPlaying && !musicMutedByUser ? (
                <Volume2 className="h-4 w-4 text-[#EE7438]" />
              ) : (
                <VolumeX className="h-4 w-4 text-white/75" />
              )}
              <Music className="h-3.5 w-3.5 text-[#DF5F23]" />
            </button>
          )}

          {whatsappClean && (
            <a
              href={`https://wa.me/${whatsappClean}`}
              target="_blank"
              rel="noreferrer"
              aria-label="Contacter l'organisation sur WhatsApp"
              className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/25 shadow-2xl transition-transform hover:scale-105 active:scale-95"
              style={{ backgroundColor: '#1F7A4D', color: '#FFFFFF' }}
            >
              <WhatsAppSvgIcon className="h-6 w-6" />
            </a>
          )}
        </div>
      )}

      {/* BOUTON FLOTTANT STATIQUE LIVRE D'OR (icône Livre, bas-droite fixe) */}
      <div
        className={
          previewMode
            ? 'sticky bottom-4 -mt-14 z-50 flex justify-end px-4 pb-4 pointer-events-none'
            : 'fixed bottom-5 right-4 z-50'
        }
      >
        <div
          className="relative"
          style={
            animateMotion
              ? {
                  opacity: bookEntered ? 1 : 0,
                  transform: bookEntered
                    ? `scale(${isScrollingActive ? 0.9 : 1})`
                    : 'scale(0)',
                  transitionProperty: 'transform, opacity',
                  transitionDuration: isScrollingActive ? '220ms' : '650ms',
                  transitionDelay: '0ms',
                  transitionTimingFunction: PRESTIGE_CURVES.spring,
                }
              : undefined
          }
        >
          <button
            type="button"
            onClick={handleOpenGuestbook}
            aria-label="Ouvrir le livre d’or"
            title="Ouvrir le livre d’or"
            className="pointer-events-auto relative inline-flex h-14 w-14 items-center justify-center rounded-full border-[2.5px] text-white shadow-[0_8px_24px_rgba(0,0,0,0.5)] transition-transform hover:scale-105 active:scale-95 cursor-pointer"
            style={{
              backgroundColor: '#E8662B',
              borderColor: '#FFF3EB',
              animation:
                animateMotion && bookEntered && !isScrollingActive
                  ? 'prestigeBookBreath 3s ease-in-out infinite'
                  : undefined,
            }}
          >
            <img
              src="/assets/aistudio/file_00000000403c820e91b513918e3a7d39_c6ffebe1.png"
              alt="Livre d’or"
              className="h-9 w-9 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)] transition-transform duration-300"
              style={{
                transform: bookFlipped ? 'perspective(200px) rotateY(180deg)' : 'rotateY(0deg)',
              }}
            />
          </button>
        </div>
      </div>

      {/* ================================================================ */}
      {/* CARTE LIVRE D'OR DANS LA FENÊTRE DU BOUTON FLOTTANT              */}
      {/* ================================================================ */}
      {guestbookModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Livre d’or des mariés"
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/75 p-4"
          onClick={() => setGuestbookModalOpen(false)}
        >
          <div
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-[28px] border p-5 sm:p-6 shadow-2xl space-y-4"
            style={{
              backgroundColor: palette.cardDarkBg,
              borderColor: palette.copperAccent,
              color: palette.inkOnDark,
              animation: animateMotion
                ? `prestigeSheetIn 380ms ${PRESTIGE_CURVES.out} forwards`
                : undefined,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#DF5F23]/45 bg-[#DF5F23]/15">
                  <BookOpen className="h-5 w-5 text-[#EE7438]" />
                </div>
                <div>
                  <h2
                    className="text-xl font-semibold text-white"
                    style={{ fontFamily: PRESTIGE_WEDDING_CONFIG.typography.displaySerif }}
                  >
                    Livre d’or
                  </h2>
                  <p className="text-[11px] uppercase tracking-[0.16em] text-[#F3B48E]">
                    {coupleDisplayFull}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setGuestbookModalOpen(false)}
                aria-label="Fermer le livre d’or"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 text-white/80 hover:bg-white/10 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {ev.guestbookPrompt?.trim() && (
              <p className="text-xs sm:text-sm leading-relaxed text-[#D6C6B8]">
                {ev.guestbookPrompt.trim()}
              </p>
            )}

            <form onSubmit={(e) => void handleSendGuestbook(e)} className="space-y-3">
              <input
                type="text"
                value={guestbookAuthor}
                onChange={(e) => setGuestbookAuthor(e.target.value)}
                placeholder="Votre nom"
                maxLength={120}
                className="w-full min-h-[44px] rounded-xl border bg-[#120B07] px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#DF5F23]"
                style={{ borderColor: palette.hairlineDark }}
              />
              <textarea
                rows={4}
                value={guestbookMessage}
                onChange={(e) => setGuestbookMessage(e.target.value)}
                placeholder="Écrivez vos vœux aux mariés..."
                maxLength={800}
                className="w-full rounded-xl border bg-[#120B07] px-3.5 py-3 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#DF5F23]"
                style={{ borderColor: palette.hairlineDark }}
              />
              <button
                type="submit"
                disabled={sendingGuestbook}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white shadow-lg transition-transform active:scale-[0.98] cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: palette.copperActionBg }}
              >
                <Send className="h-4 w-4" />
                <span>{sendingGuestbook ? 'Envoi en cours...' : 'Envoyer mon message'}</span>
              </button>
              {guestbookFeedback && (
                <p className="rounded-xl bg-white/10 px-4 py-2.5 text-center text-xs font-medium text-[#F6EFE6]">
                  {guestbookFeedback}
                </p>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
