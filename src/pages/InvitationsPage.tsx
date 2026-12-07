import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  Copy,
  ExternalLink,
  Eye,
  Gift,
  ImagePlus,
  Mail,
  Monitor,
  Music,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldOff,
  Smartphone,
  Sparkles,
  Trash2,
  Users,
  Wine,
  X,
} from 'lucide-react';
import { EventSelectorBar } from '../components/EventSelectorBar';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { WhatsAppShareButton } from '../components/WhatsAppShareButton';
import { InvitationTemplateDispatcher } from '../components/invitation/InvitationTemplateDispatcher';
import {
  INVITATION_TEMPLATES,
  sanitizeInvitationTemplateKey,
} from '../components/invitation/invitationTemplates';
import {
  getTemplateEditorSchema,
  type StudioEditorSectionKey,
} from '../components/invitation/templateEditorSchemas';
import { useSupabaseRealtimeSync } from '../hooks/useSupabaseRealtimeSync';
import { readSafeStorageItem, writeSafeStorageItem } from '../lib/supabase/client';
import { formatDateLongFr } from '../lib/utils';
import {
  buildInvitationMessage,
  buildInvitationShareUrl,
  buildWhatsAppShareUrl,
  checkInvitationMessageReadiness,
} from '../lib/whatsappInvitation';
import {
  ALLOWED_AUDIO_INPUT_ACCEPT,
  ALLOWED_IMAGE_INPUT_ACCEPT,
  EventMediaOperationError,
  deleteEventMediaPaths,
  executeEventAudioOperation,
  executeEventMediaOperation,
  inspectCoverImageDimensions,
  isEventAudioStoragePathForEvent,
  isEventMediaStoragePathForEvent,
  isLegacyCloudinaryUrl,
  optimizeCloudinaryUrl,
  resolveEventAudioDisplayUrl,
  resolveEventMediaDisplayUrls,
  sanitizeEventMusicUrl,
  uploadEventMediaFile,
  validateAudioFileBeforeUpload,
  type UploadedEventMediaResult,
} from '../services/mediaService';
import {
  createDrinkOption,
  createProgramItem,
  deleteDrinkOption,
  deleteProgramItem,
  listDrinkOptions,
  listEvents,
  listGuestsByEvent,
  listInvitationsByEvent,
  listProgramItems,
  listPublicInvitationsByEvent,
  toggleDrinkOption,
  updateEvent,
  updateInvitationStatusAndQr,
} from '../services/studioService';
import {
  RSVP_STATUS_LABELS,
  type CayoEventRecord,
  type DrinkCategory,
  type DrinkOptionRecord,
  type EventMediaCategory,
  type GuestRecord,
  type InvitationCustomColors,
  type InvitationOrnamentStyle,
  type InvitationRecord,
  type InvitationTemplateKey,
  type InvitationThemeVariant,
  type ProgramItemRecord,
  type PublicInvitationRecord,
} from '../types/domain';

type EditorSectionKey = StudioEditorSectionKey;

const ModelExactCopyNotice: React.FC<{ label: string; lines: string[] }> = ({ label, lines }) => {
  if (lines.length === 0) return null;
  return (
    <div className="rounded-lg border border-[#6B35C4]/20 bg-[#F8F6FC] px-3.5 py-2.5 space-y-1">
      <p className="text-[11px] font-semibold text-[#4E2396]">{label} :</p>
      <ul className="space-y-0.5 text-[11px] text-[#3F3A4B] leading-snug">
        {lines.map((line) => (
          <li key={line} className="flex items-start gap-1.5">
            <span className="mt-1 h-1 w-1 rounded-full bg-[#6B35C4] shrink-0" aria-hidden="true" />
            <span>{line}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

const DEFAULT_CUSTOM_COLORS_PREVIEW: Record<
  InvitationThemeVariant,
  Required<InvitationCustomColors>
> = {
  champagne_espresso: {
    cardBg: '#EFECE8',
    accentColor: '#D6A954',
    textColor: '#111111',
    buttonColor: '#EBB64B',
  },
  ivoire_or: {
    cardBg: '#F5F0E6',
    accentColor: '#B8862D',
    textColor: '#2A211B',
    buttonColor: '#8B6532',
  },
  violet_maison: {
    cardBg: '#F4F1F8',
    accentColor: '#8F63D8',
    textColor: '#1E162B',
    buttonColor: '#6B35C4',
  },
};

const THEME_PRESETS: Array<{
  id: InvitationThemeVariant;
  label: string;
  hint: string;
}> = [
  {
    id: 'champagne_espresso',
    label: 'Champagne & Espresso',
    hint: 'Signature dorée & sable chaud',
  },
  {
    id: 'ivoire_or',
    label: 'Ivoire & Or',
    hint: 'Ivoire classique & bronze doux',
  },
  {
    id: 'violet_maison',
    label: 'Maison Cayo Violet',
    hint: 'Parme clair & encre prune',
  },
];

type LinkStatusFilter = 'all' | 'confirmed' | 'pending' | 'declined' | 'revoked';

export const InvitationsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialEventId =
    searchParams.get('eventId') || readSafeStorageItem('cayo-nexus:last-event-id') || '';

  const [events, setEvents] = useState<CayoEventRecord[]>([]);
  const [selectedEventId, setSelectedEventId] = useState(initialEventId);
  const [invitations, setInvitations] = useState<InvitationRecord[]>([]);
  const [publicInvitations, setPublicInvitations] = useState<PublicInvitationRecord[]>([]);
  const [guests, setGuests] = useState<GuestRecord[]>([]);
  const [selectedPreviewToken, setSelectedPreviewToken] = useState<string>('');
  const [programItems, setProgramItems] = useState<ProgramItemRecord[]>([]);
  const [drinks, setDrinks] = useState<DrinkOptionRecord[]>([]);
  const [activeTab, setActiveTab] = useState<'editor' | 'links'>('editor');
  const [activeSection, setActiveSection] = useState<EditorSectionKey>('all');
  const [previewDevice, setPreviewDevice] = useState<'mobile' | 'desktop'>('mobile');

  const [linkSearch, setLinkSearch] = useState('');
  const [linkFilter, setLinkFilter] = useState<LinkStatusFilter>('all');

  const [loadingEvents, setLoadingEvents] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [previewMessageModal, setPreviewMessageModal] = useState<{
    guestName: string;
    phone?: string;
    message: string;
    whatsappHref: string;
  } | null>(null);

  // Champs éditoriaux alignés 1:1 avec les moteurs de rendu d’invitation
  const [templateKey, setTemplateKey] = useState<InvitationTemplateKey>('classic_cayo');
  const [themeVariant, setThemeVariant] = useState<InvitationThemeVariant>('champagne_espresso');
  const [customColors, setCustomColors] = useState<InvitationCustomColors>({});
  const [customColorsDirty, setCustomColorsDirty] = useState(false);
  const [customColorsReset, setCustomColorsReset] = useState(false);
  const [cardOpacity, setCardOpacity] = useState<number>(0.62);
  const [ornamentStyle, setOrnamentStyle] = useState<InvitationOrnamentStyle>('heart_dots');
  const [coverPhoto, setCoverPhoto] = useState('');
  const [storyPhoto, setStoryPhoto] = useState('');
  const [backgroundImagePath, setBackgroundImagePath] = useState('');
  const [backgroundMusicPath, setBackgroundMusicPath] = useState('');
  const [backgroundMusicUrl, setBackgroundMusicUrl] = useState('');
  const [backgroundMusicTitle, setBackgroundMusicTitle] = useState('');
  const [resolvedAudioPreviewUrl, setResolvedAudioPreviewUrl] = useState('');
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [coupleNames, setCoupleNames] = useState('');
  const [introText, setIntroText] = useState('');
  const [storyText, setStoryText] = useState('');
  const [eventDateLabel, setEventDateLabel] = useState('');
  const [closingThanksText, setClosingThanksText] = useState('');
  const [ceremonyTitle, setCeremonyTitle] = useState('');
  const [ceremonyTime, setCeremonyTime] = useState('');
  const [ceremonyVenue, setCeremonyVenue] = useState('');
  const [ceremonyAddress, setCeremonyAddress] = useState('');
  const [ceremonyMapsUrl, setCeremonyMapsUrl] = useState('');
  const [receptionTitle, setReceptionTitle] = useState('Soirée');
  const [receptionTime, setReceptionTime] = useState('19h00');
  const [receptionVenue, setReceptionVenue] = useState('');
  const [receptionAddress, setReceptionAddress] = useState('');
  const [receptionMapsUrl, setReceptionMapsUrl] = useState('');
  const [rsvpNote, setRsvpNote] = useState('');
  const [dressCodeTitle, setDressCodeTitle] = useState('');
  const [dressCodePalette, setDressCodePalette] = useState('');
  const [guestbookPrompt, setGuestbookPrompt] = useState('');
  const [giftTitle, setGiftTitle] = useState('Liste de cadeaux');
  const [giftNote, setGiftNote] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [galleryPhotos, setGalleryPhotos] = useState<string[]>([]);
  const [resolvedMediaUrls, setResolvedMediaUrls] = useState<Record<string, string>>({});
  const [uploadingCategory, setUploadingCategory] = useState<EventMediaCategory | null>(null);
  const hydratedEventIdRef = useRef<string>('');

  // Ajout rapide Programme & Boissons dans l'éditeur
  const [newProgTime, setNewProgTime] = useState('20h00');
  const [newProgTitle, setNewProgTitle] = useState('');
  const [newProgDesc, setNewProgDesc] = useState('');
  const [addingProg, setAddingProg] = useState(false);

  const [newDrinkLabel, setNewDrinkLabel] = useState('');
  const [newDrinkCategory, setNewDrinkCategory] = useState<DrinkCategory>('soft');
  const [addingDrink, setAddingDrink] = useState(false);

  const hydrateEditorFromEvent = (ev: CayoEventRecord) => {
    setTemplateKey(sanitizeInvitationTemplateKey(ev.templateKey));
    setThemeVariant(ev.themeVariant || 'champagne_espresso');
    setCustomColors(ev.customColors ?? {});
    setCustomColorsDirty(false);
    setCustomColorsReset(false);
    setCardOpacity(ev.cardOpacity === 1 || ev.cardOpacity == null ? 0.62 : ev.cardOpacity);
    setOrnamentStyle(ev.ornamentStyle || 'heart_dots');
    setCoverPhoto(ev.coverPhoto ?? '');
    setStoryPhoto(ev.storyPhoto ?? '');
    setBackgroundImagePath(ev.backgroundImagePath ?? '');
    setBackgroundMusicPath(ev.backgroundMusicPath ?? '');
    setBackgroundMusicUrl(ev.backgroundMusicUrl ?? '');
    setBackgroundMusicTitle(ev.backgroundMusicTitle ?? '');
    setResolvedAudioPreviewUrl(ev.backgroundMusicUrl ?? '');
    setCoupleNames(ev.coupleNames ?? ev.title);
    setIntroText(ev.introText ?? '');
    setStoryText(ev.storyText ?? '');
    setEventDateLabel(ev.eventDateLabel || `Le ${formatDateLongFr(ev.eventDate)}`);
    setClosingThanksText(ev.closingThanksText ?? '');
    setCeremonyTitle(ev.ceremonyTitle ?? '');
    setCeremonyTime(ev.ceremonyTime ?? '');
    setCeremonyVenue(ev.ceremonyVenue ?? '');
    setCeremonyAddress(ev.ceremonyAddress ?? '');
    setCeremonyMapsUrl(ev.ceremonyMapsUrl ?? '');
    setReceptionTitle(ev.receptionTitle || 'Soirée');
    setReceptionTime(ev.receptionTime || ev.eventTimeLabel || '');
    setReceptionVenue(ev.receptionVenue || ev.venueName || '');
    setReceptionAddress(ev.receptionAddress || ev.venueAddress || '');
    setReceptionMapsUrl(ev.receptionMapsUrl ?? '');
    setRsvpNote(ev.rsvpNote ?? '');
    setDressCodeTitle(ev.dressCodeTitle ?? '');
    setDressCodePalette(ev.dressCodePalette ?? '');
    setGuestbookPrompt(ev.guestbookPrompt ?? '');
    setGiftTitle(ev.giftTitle ?? '');
    setGiftNote(ev.giftNote ?? '');
    setWhatsappNumber(ev.whatsappNumber ?? '');
    setGalleryPhotos(ev.galleryPhotos ?? []);
  };

  useEffect(() => {
    const loadEvents = async () => {
      setLoadingEvents(true);
      try {
        const list = await listEvents();
        setEvents(list);
        if (list.length > 0) {
          const preferredId =
            searchParams.get('eventId') || readSafeStorageItem('cayo-nexus:last-event-id') || '';
          const match = list.find((e) => e.id === preferredId) ?? list[0];
          setSelectedEventId(match.id);
          writeSafeStorageItem('cayo-nexus:last-event-id', match.id);
          hydratedEventIdRef.current = match.id;
          hydrateEditorFromEvent(match);
          void loadEventSubData(match.id);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erreur de chargement des événements.');
      } finally {
        setLoadingEvents(false);
      }
    };
    void loadEvents();
    // Chargement initial unique ; le changement d'événement passe par handleSelectEvent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadEventSubData = async (eventId: string) => {
    if (!eventId) return;
    try {
      const [invList, pubList, progList, drkList, guestList] = await Promise.all([
        listInvitationsByEvent(eventId).catch(() => [] as InvitationRecord[]),
        listPublicInvitationsByEvent(eventId).catch(() => [] as PublicInvitationRecord[]),
        listProgramItems(eventId).catch(() => [] as ProgramItemRecord[]),
        listDrinkOptions(eventId).catch(() => [] as DrinkOptionRecord[]),
        listGuestsByEvent(eventId).catch(() => [] as GuestRecord[]),
      ]);
      setInvitations(invList);
      setPublicInvitations(pubList);
      setGuests(guestList);
      setSelectedPreviewToken((prev) =>
        pubList.some((p) => p.publicToken === prev)
          ? prev
          : pubList[0]?.publicToken ?? '',
      );
      setProgramItems(progList);
      setDrinks(drkList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger les invitations.');
    }
  };

  useEffect(() => {
    const ev = events.find((e) => e.id === selectedEventId);
    if (ev && hydratedEventIdRef.current !== ev.id) {
      hydratedEventIdRef.current = ev.id;
      hydrateEditorFromEvent(ev);
      void loadEventSubData(ev.id);
    }
  }, [selectedEventId, events]);

  useSupabaseRealtimeSync({
    channelKey: `invitations:${selectedEventId || 'none'}`,
    enabled: Boolean(selectedEventId),
    tables: selectedEventId
      ? [
          { table: 'invitations', filter: `event_id=eq.${selectedEventId}` },
          { table: 'guests' },
          { table: 'companions' },
          { table: 'program_items', filter: `event_id=eq.${selectedEventId}` },
          { table: 'drink_options', filter: `event_id=eq.${selectedEventId}` },
          { table: 'events', filter: `id=eq.${selectedEventId}` },
        ]
      : [],
    onSync: async (changedTables) => {
      if (!selectedEventId) return;
      if (changedTables.includes('events')) {
        const refreshed = await listEvents().catch(() => null);
        if (refreshed) {
          setEvents(refreshed);
        }
      }
      await loadEventSubData(selectedEventId);
    },
  });

  const currentEvent = events.find((e) => e.id === selectedEventId);

  useEffect(() => {
    if (!currentEvent) return;
    const refs = [coverPhoto, backgroundImagePath, storyPhoto, ...galleryPhotos].filter(Boolean);
    if (refs.length === 0) return;

    let cancelled = false;
    void resolveEventMediaDisplayUrls(refs, { eventId: currentEvent.id })
      .then((resolved) => {
        if (!cancelled && Object.keys(resolved).length > 0) {
          setResolvedMediaUrls((prev) => ({ ...prev, ...resolved }));
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [currentEvent?.id, coverPhoto, backgroundImagePath, storyPhoto, galleryPhotos]);

  useEffect(() => {
    if (!currentEvent) return;
    if (backgroundMusicUrl && sanitizeEventMusicUrl(backgroundMusicUrl)) {
      setResolvedAudioPreviewUrl(sanitizeEventMusicUrl(backgroundMusicUrl));
      return;
    }
    if (!backgroundMusicPath) {
      setResolvedAudioPreviewUrl('');
      return;
    }
    let cancelled = false;
    void resolveEventAudioDisplayUrl(backgroundMusicPath, backgroundMusicUrl, currentEvent.id)
      .then((url) => {
        if (!cancelled) setResolvedAudioPreviewUrl(url);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [currentEvent?.id, backgroundMusicPath, backgroundMusicUrl]);

  const resolveMediaPreviewUrl = (rawRef?: string): string => {
    const trimmed = (rawRef ?? '').trim();
    if (!trimmed) return '';
    if (resolvedMediaUrls[trimmed]) return resolvedMediaUrls[trimmed];
    if (isLegacyCloudinaryUrl(trimmed)) return optimizeCloudinaryUrl(trimmed);
    return '';
  };

  const patchEventMediaInList = (
    eventId: string,
    mediaUpdates: Partial<
      Pick<
        CayoEventRecord,
        | 'coverPhoto'
        | 'coverImageUrl'
        | 'coverVersion'
        | 'backgroundImagePath'
        | 'backgroundMusicPath'
        | 'backgroundMusicUrl'
        | 'backgroundMusicTitle'
        | 'storyPhoto'
        | 'galleryPhotos'
      >
    >,
  ) => {
    setEvents((prev) =>
      prev.map((ev) => (ev.id === eventId ? { ...ev, ...mediaUpdates } : ev)),
    );
  };

  const handleSingleCategoryUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    category: 'cover' | 'background' | 'story',
  ) => {
    const file = e.target.files?.[0];
    if (!file || !currentEvent) return;

    const previousRef =
      category === 'cover'
        ? coverPhoto
        : category === 'background'
          ? backgroundImagePath
          : storyPhoto;
    const setter =
      category === 'cover'
        ? setCoverPhoto
        : category === 'background'
          ? setBackgroundImagePath
          : setStoryPhoto;
    const oldToDelete = isEventMediaStoragePathForEvent(previousRef, currentEvent.id)
      ? [previousRef]
      : [];

    setError(null);
    setSuccess(null);
    setUploadingCategory(category);
    try {
      const uploadedCoverMetaRef: { current: UploadedEventMediaResult | null } = { current: null };
      const opResult = await executeEventMediaOperation({
        eventId: currentEvent.id,
        uploadItems: [file],
        uploadFile: async (selectedFile) => {
          const res = await uploadEventMediaFile({
            file: selectedFile,
            eventId: currentEvent.id,
            category,
          });
          if (category === 'cover') {
            uploadedCoverMetaRef.current = res;
          }
          return res;
        },
        persist: async (uploaded) => {
          const uploadedPath = uploaded[0].path;
          const coverMeta = uploadedCoverMetaRef.current;
          await updateEvent(
            currentEvent.id,
            category === 'cover'
              ? {
                  coverPhoto: uploadedPath,
                  ...(coverMeta?.publicCoverUrl
                    ? { coverImageUrl: coverMeta.publicCoverUrl }
                    : {}),
                  ...(coverMeta?.coverVersion
                    ? { coverVersion: coverMeta.coverVersion }
                    : {}),
                }
              : category === 'background'
                ? { backgroundImagePath: uploadedPath }
                : { storyPhoto: uploadedPath },
          );
          return uploadedPath;
        },
        pathsToDeleteAfterPersist: oldToDelete,
        removePaths: deleteEventMediaPaths,
      });

      const nextPath = opResult.persistResult;
      const signed = await resolveEventMediaDisplayUrls([nextPath], {
        eventId: currentEvent.id,
        expectedCategory: category,
      }).catch(() => ({}));
      if (Object.keys(signed).length > 0) {
        setResolvedMediaUrls((prev) => ({ ...prev, ...signed }));
      }

      const coverMeta = uploadedCoverMetaRef.current;
      setter(nextPath);
      patchEventMediaInList(
        currentEvent.id,
        category === 'cover'
          ? {
              coverPhoto: nextPath,
              ...(coverMeta?.publicCoverUrl
                ? { coverImageUrl: coverMeta.publicCoverUrl }
                : {}),
              ...(coverMeta?.coverVersion
                ? { coverVersion: coverMeta.coverVersion }
                : {}),
            }
          : category === 'background'
            ? { backgroundImagePath: nextPath }
            : { storyPhoto: nextPath },
      );

      const coverDims =
        category === 'cover' ? await inspectCoverImageDimensions(file).catch(() => null) : null;
      const finalW = coverMeta?.width ?? coverDims?.width;
      const finalH = coverMeta?.height ?? coverDims?.height;

      if (opResult.failedOldCleanup.length > 0) {
        setError(
          `Image enregistrée dans Supabase, mais l’ancienne image Storage n’a pas pu être supprimée (${opResult.failedOldCleanup.map((f) => f.path).join(', ')}).`,
        );
      } else if (category === 'cover' && coverMeta?.upscaled && finalW && finalH) {
        setSuccess(
          `Photo de couverture optimisée automatiquement à ${finalW} × ${finalH} px et publiée pour un grand aperçu WhatsApp.`,
        );
      } else {
        setSuccess(
          category === 'cover'
            ? finalW && finalH
              ? `Photo de couverture enregistrée dans Supabase Storage (${finalW} × ${finalH} px, prête pour grand aperçu WhatsApp).`
              : 'Photo de couverture enregistrée dans Supabase Storage.'
            : category === 'background'
              ? 'Image d’arrière-plan fixe enregistrée dans Supabase Storage.'
              : 'Photo souvenir enregistrée dans Supabase Storage.',
        );
      }
    } catch (err) {
      setError(
        err instanceof EventMediaOperationError || err instanceof Error
          ? err.message
          : 'Impossible d’envoyer cette image vers Supabase Storage.',
      );
    } finally {
      setUploadingCategory(null);
      e.target.value = '';
    }
  };

  const handleRemoveSingleCategory = async (category: 'cover' | 'background' | 'story') => {
    if (!currentEvent) return;
    const previousRef =
      category === 'cover'
        ? coverPhoto
        : category === 'background'
          ? backgroundImagePath
          : storyPhoto;
    const setter =
      category === 'cover'
        ? setCoverPhoto
        : category === 'background'
          ? setBackgroundImagePath
          : setStoryPhoto;
    if (!previousRef) return;

    const oldToDelete = isEventMediaStoragePathForEvent(previousRef, currentEvent.id)
      ? [previousRef]
      : [];

    setError(null);
    setSuccess(null);
    setUploadingCategory(category);
    try {
      const opResult = await executeEventMediaOperation({
        eventId: currentEvent.id,
        uploadItems: [],
        uploadFile: async () => {
          throw new Error('Aucun envoi attendu.');
        },
        persist: async () => {
          await updateEvent(
            currentEvent.id,
            category === 'cover'
              ? { coverPhoto: '' }
              : category === 'background'
                ? { backgroundImagePath: '' }
                : { storyPhoto: '' },
          );
          return '';
        },
        pathsToDeleteAfterPersist: oldToDelete,
        removePaths: deleteEventMediaPaths,
      });

      setter('');
      patchEventMediaInList(
        currentEvent.id,
        category === 'cover'
          ? { coverPhoto: '', coverImageUrl: undefined, coverVersion: String(Date.now()) }
          : category === 'background'
            ? { backgroundImagePath: '' }
            : { storyPhoto: '' },
      );

      if (opResult.failedOldCleanup.length > 0) {
        setError(
          `Image retirée de l’événement, mais la suppression Storage a échoué pour : ${opResult.failedOldCleanup.map((f) => f.path).join(', ')}.`,
        );
      } else {
        setSuccess('Image retirée avec succès.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de retirer cette image.');
    } finally {
      setUploadingCategory(null);
    }
  };

  const handleBackgroundAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentEvent) return;

    setError(null);
    setSuccess(null);
    setUploadingAudio(true);
    try {
      validateAudioFileBeforeUpload(file);
      const oldToDelete = isEventAudioStoragePathForEvent(backgroundMusicPath, currentEvent.id)
        ? [backgroundMusicPath]
        : [];
      const derivedTitle =
        backgroundMusicTitle.trim() ||
        file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 120);

      let savedPath = '';
      let savedUrl = '';
      await executeEventAudioOperation({
        eventId: currentEvent.id,
        file,
        persist: async (uploaded) => {
          savedPath = uploaded?.path ?? '';
          savedUrl = uploaded?.publicAudioUrl ?? '';
          await updateEvent(currentEvent.id, {
            backgroundMusicPath: savedPath,
            backgroundMusicUrl: savedUrl,
            backgroundMusicTitle: derivedTitle,
          });
          return true;
        },
        pathsToDeleteAfterPersist: oldToDelete,
      });

      setBackgroundMusicPath(savedPath);
      setBackgroundMusicUrl(savedUrl);
      setBackgroundMusicTitle(derivedTitle);
      setResolvedAudioPreviewUrl(savedUrl);
      patchEventMediaInList(currentEvent.id, {
        backgroundMusicPath: savedPath,
        backgroundMusicUrl: savedUrl,
        backgroundMusicTitle: derivedTitle,
      });
      setSuccess('Musique de fond enregistrée pour cet événement (optionnelle).');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible d’envoyer le fichier audio vers Supabase Storage.',
      );
    } finally {
      setUploadingAudio(false);
      e.target.value = '';
    }
  };

  const handleRemoveBackgroundAudio = async () => {
    if (!currentEvent) return;
    if (!backgroundMusicPath && !backgroundMusicUrl.trim() && !backgroundMusicTitle.trim()) return;

    const oldToDelete = isEventAudioStoragePathForEvent(backgroundMusicPath, currentEvent.id)
      ? [backgroundMusicPath]
      : [];

    setError(null);
    setSuccess(null);
    setUploadingAudio(true);
    try {
      await executeEventAudioOperation({
        eventId: currentEvent.id,
        file: null,
        persist: async () => {
          await updateEvent(currentEvent.id, {
            backgroundMusicPath: '',
            backgroundMusicUrl: '',
            backgroundMusicTitle: '',
          });
          return true;
        },
        pathsToDeleteAfterPersist: oldToDelete,
      });

      setBackgroundMusicPath('');
      setBackgroundMusicUrl('');
      setBackgroundMusicTitle('');
      setResolvedAudioPreviewUrl('');
      patchEventMediaInList(currentEvent.id, {
        backgroundMusicPath: undefined,
        backgroundMusicUrl: undefined,
        backgroundMusicTitle: undefined,
      });
      setSuccess('Musique de fond retirée de cette invitation.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de retirer la musique de fond.');
    } finally {
      setUploadingAudio(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !currentEvent) return;
    setError(null);
    setSuccess(null);
    const remainingSlots = 5 - galleryPhotos.length;
    if (remainingSlots <= 0) {
      setError('Maximum 5 photos autorisées pour le carrousel.');
      e.target.value = '';
      return;
    }

    const selected = Array.from(files).slice(0, remainingSlots);
    setUploadingCategory('carousel');
    try {
      const opResult = await executeEventMediaOperation({
        eventId: currentEvent.id,
        uploadItems: selected,
        uploadFile: (file) =>
          uploadEventMediaFile({
            file,
            eventId: currentEvent.id,
            category: 'carousel',
          }),
        persist: async (uploaded) => {
          const nextGallery = [
            ...galleryPhotos,
            ...uploaded.map((u) => u.path),
          ].slice(0, 5);
          await updateEvent(currentEvent.id, { galleryPhotos: nextGallery });
          return nextGallery;
        },
        removePaths: deleteEventMediaPaths,
      });

      const nextGallery = opResult.persistResult;
      const signed = await resolveEventMediaDisplayUrls(opResult.uploadedPaths, {
        eventId: currentEvent.id,
        expectedCategory: 'carousel',
      }).catch(() => ({}));
      if (Object.keys(signed).length > 0) {
        setResolvedMediaUrls((prev) => ({ ...prev, ...signed }));
      }

      setGalleryPhotos(nextGallery);
      patchEventMediaInList(currentEvent.id, { galleryPhotos: nextGallery });
      setSuccess(
        `${opResult.uploadedPaths.length} photo(s) ajoutée(s) au carrousel dans Supabase Storage.`,
      );
    } catch (err) {
      setError(
        err instanceof EventMediaOperationError || err instanceof Error
          ? err.message
          : 'Impossible d’envoyer ces images vers Supabase Storage.',
      );
    } finally {
      setUploadingCategory(null);
      e.target.value = '';
    }
  };

  const handleRemoveCarouselPhoto = async (indexToRemove: number) => {
    if (!currentEvent) return;
    const removedPath = galleryPhotos[indexToRemove];
    if (!removedPath) return;

    const nextGallery = galleryPhotos.filter((_, idx) => idx !== indexToRemove);
    const stillReferenced = nextGallery.includes(removedPath);
    const pathsToDelete =
      !stillReferenced && isEventMediaStoragePathForEvent(removedPath, currentEvent.id)
        ? [removedPath]
        : [];

    setError(null);
    setSuccess(null);
    setUploadingCategory('carousel');
    try {
      const opResult = await executeEventMediaOperation({
        eventId: currentEvent.id,
        uploadItems: [],
        uploadFile: async () => {
          throw new Error('Aucun envoi attendu.');
        },
        persist: async () => {
          await updateEvent(currentEvent.id, { galleryPhotos: nextGallery });
          return nextGallery;
        },
        pathsToDeleteAfterPersist: pathsToDelete,
        removePaths: deleteEventMediaPaths,
      });

      setGalleryPhotos(nextGallery);
      patchEventMediaInList(currentEvent.id, { galleryPhotos: nextGallery });
      if (opResult.failedOldCleanup.length > 0) {
        setError(
          `Photo retirée du carrousel, mais la suppression Storage a échoué (${opResult.failedOldCleanup.map((f) => f.path).join(', ')}).`,
        );
      } else {
        setSuccess('Photo retirée du carrousel.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de retirer cette photo.');
    } finally {
      setUploadingCategory(null);
    }
  };

  const handleMoveCarouselPhoto = async (index: number, direction: -1 | 1) => {
    if (!currentEvent) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= galleryPhotos.length) return;

    const reordered = [...galleryPhotos];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    setError(null);
    setUploadingCategory('carousel');
    try {
      await updateEvent(currentEvent.id, { galleryPhotos: reordered });
      setGalleryPhotos(reordered);
      patchEventMediaInList(currentEvent.id, { galleryPhotos: reordered });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de réorganiser le carrousel.');
    } finally {
      setUploadingCategory(null);
    }
  };

  const handleAddProgramQuick = async () => {
    if (!currentEvent || !newProgTitle.trim()) return;
    setAddingProg(true);
    setError(null);
    try {
      await createProgramItem({
        event: currentEvent,
        title: newProgTitle,
        timeLabel: newProgTime,
        description: newProgDesc,
        sortOrder: programItems.length + 1,
      });
      setNewProgTitle('');
      setNewProgDesc('');
      await loadEventSubData(currentEvent.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’ajout au programme.');
    } finally {
      setAddingProg(false);
    }
  };

  const handleDeleteProgramQuick = async (itemId: string) => {
    if (!currentEvent) return;
    try {
      await deleteProgramItem(itemId, currentEvent.id);
      await loadEventSubData(currentEvent.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression.');
    }
  };

  const handleAddDrinkQuick = async () => {
    if (!currentEvent || !newDrinkLabel.trim()) return;
    setAddingDrink(true);
    setError(null);
    try {
      await createDrinkOption({
        event: currentEvent,
        label: newDrinkLabel,
        category: newDrinkCategory,
      });
      setNewDrinkLabel('');
      await loadEventSubData(currentEvent.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’ajout de la boisson.');
    } finally {
      setAddingDrink(false);
    }
  };

  const handleSaveDesign = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!currentEvent) return;

    if (
      (ceremonyMapsUrl.trim() && !ceremonyMapsUrl.trim().startsWith('https://')) ||
      (receptionMapsUrl.trim() && !receptionMapsUrl.trim().startsWith('https://'))
    ) {
      setError('Les liens Google Maps doivent commencer par https://');
      return;
    }

    const trimmedMusicUrl = backgroundMusicUrl.trim();
    if (trimmedMusicUrl && !sanitizeEventMusicUrl(trimmedMusicUrl)) {
      setError('Le lien audio de fond doit commencer par https:// et pointer vers un hôte public valide.');
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(null);
    const cleanTime = receptionTime.trim();
    try {
      await updateEvent(currentEvent.id, {
        templateKey,
        themeVariant,
        ...(customColorsReset
          ? { resetCustomColors: true }
          : customColorsDirty && Object.keys(customColors).length > 0
            ? { customColors }
            : {}),
        cardOpacity,
        ornamentStyle,
        photoLayout: 'arch_carousel',
        coverPhoto,
        storyPhoto,
        backgroundImagePath,
        backgroundMusicPath,
        backgroundMusicUrl: sanitizeEventMusicUrl(trimmedMusicUrl),
        backgroundMusicTitle: backgroundMusicTitle.trim(),
        coupleNames,
        introText,
        storyText,
        eventDateLabel,
        eventTimeLabel: cleanTime,
        closingThanksText,
        ceremonyTitle,
        ceremonyTime,
        ceremonyVenue,
        ceremonyAddress,
        ceremonyMapsUrl,
        receptionTitle,
        receptionTime: cleanTime,
        receptionVenue,
        receptionAddress,
        receptionMapsUrl,
        ...(receptionVenue.trim() ? { venueName: receptionVenue.trim() } : {}),
        venueAddress: receptionAddress.trim(),
        rsvpNote,
        dressCodeTitle,
        dressCodePalette,
        guestbookPrompt,
        giftTitle,
        giftNote,
        whatsappNumber,
        galleryPhotos,
      });
      const updatedList = await listEvents();
      setEvents(updatedList);
      const refreshed = updatedList.find((item) => item.id === currentEvent.id);
      if (refreshed) {
        hydratedEventIdRef.current = refreshed.id;
        hydrateEditorFromEvent(refreshed);
        await loadEventSubData(refreshed.id);
      }
      setSuccess('Configuration de l’invitation enregistrée et synchronisée.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyPublicUrl = async (inv: InvitationRecord) => {
    const url = buildInvitationShareUrl({
      origin: window.location.origin,
      publicToken: inv.publicToken,
      event: currentEvent,
    });
    await navigator.clipboard.writeText(url);
    setCopiedId(inv.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleCopyPersonalizedMessage = async (invId: string, message: string) => {
    if (!message) return;
    await navigator.clipboard.writeText(message);
    setCopiedMsgId(invId);
    setTimeout(() => setCopiedMsgId(null), 2000);
  };

  const themeDefaults = DEFAULT_CUSTOM_COLORS_PREVIEW[themeVariant];

  const activePreviewReal =
    publicInvitations.find((p) => p.publicToken === selectedPreviewToken) ??
    publicInvitations[0] ??
    null;

  const previewInvitation: PublicInvitationRecord | null = currentEvent
    ? {
        publicToken: activePreviewReal?.publicToken || 'preview_empty',
        invitationId: activePreviewReal?.invitationId || 'preview_empty',
        eventId: currentEvent.id,
        ownerUid: currentEvent.ownerUid,
        assignedStaffUids: currentEvent.assignedStaffUids,
        shortCode: activePreviewReal?.shortCode || 'APERÇU',
        guestDisplayName:
          activePreviewReal?.guestDisplayName || 'Mr & Mme Kabuya (Aperçu)',
        companionNames: activePreviewReal?.companionNames ?? [],
        tableName: activePreviewReal?.tableName || 'Hébreux',
        invitationType: activePreviewReal?.invitationType || 'solo',
        maxEntries: activePreviewReal?.maxEntries || 1,
        validatedEntries: activePreviewReal?.validatedEntries || 0,
        qrVersion: activePreviewReal?.qrVersion || 1,
        status: activePreviewReal?.status || 'active',
        rsvpStatus: activePreviewReal?.rsvpStatus || 'pending',
        attendingCount: activePreviewReal?.attendingCount,
        selectedDrinks: activePreviewReal?.selectedDrinks ?? [],
        eventSnapshot: {
          title: currentEvent.title,
          eventType: currentEvent.eventType,
          venueName: receptionVenue.trim() || currentEvent.venueName,
          venueCity: currentEvent.venueCity,
          templateKey,
          themeVariant,
          customColors,
          cardOpacity,
          ornamentStyle,
          photoLayout: 'arch_carousel',
          coverPhoto,
          ...(currentEvent.coverImageUrl
            ? {
                coverImageUrl: currentEvent.coverImageUrl,
                coverOgSignedUrl: currentEvent.coverImageUrl,
              }
            : {}),
          ...(currentEvent.coverVersion ? { coverVersion: currentEvent.coverVersion } : {}),
          storyPhoto,
          backgroundImagePath,
          ...(backgroundMusicPath ? { backgroundMusicPath } : {}),
          ...(sanitizeEventMusicUrl(backgroundMusicUrl)
            ? { backgroundMusicUrl: sanitizeEventMusicUrl(backgroundMusicUrl) }
            : {}),
          ...(backgroundMusicTitle.trim()
            ? { backgroundMusicTitle: backgroundMusicTitle.trim() }
            : {}),
          coupleNames: coupleNames || currentEvent.title,
          introText,
          storyTitle: currentEvent.storyTitle || 'Notre histoire',
          storyText,
          eventDate: currentEvent.eventDate,
          eventDateLabel,
          eventTimeLabel: receptionTime.trim(),
          closingThanksText,
          ceremonyTitle,
          ceremonyTime,
          ceremonyVenue,
          ceremonyAddress,
          ceremonyMapsUrl,
          receptionTitle,
          receptionTime,
          receptionVenue,
          receptionAddress,
          receptionMapsUrl,
          rsvpNote,
          dressCodeTitle,
          dressCodePalette,
          guestbookPrompt,
          giftTitle,
          giftNote,
          whatsappNumber,
          galleryPhotos,
        },
        programSnapshot: programItems,
        drinksSnapshot: drinks
          .filter((d) => d.isActive)
          .map((d) => ({ id: d.id, label: d.label, category: d.category })),
        updatedAt: new Date().toISOString(),
      }
    : null;

  const studioMetrics = useMemo(() => {
    const pubRsvpById = new Map(publicInvitations.map((p) => [p.invitationId, p.rsvpStatus]));
    let confirmed = 0;
    let pending = 0;
    let revoked = 0;
    invitations.forEach((inv) => {
      if (inv.status === 'revoked') revoked += 1;
      const eff = pubRsvpById.get(inv.id) ?? inv.rsvpStatus;
      if (eff === 'confirmed') confirmed += 1;
      else if (eff === 'pending') pending += 1;
    });
    const activeDrinks = drinks.filter((d) => d.isActive).length;
    const softCount = drinks.filter((d) => d.isActive && d.category === 'soft').length;
    const alcoholCount = drinks.filter((d) => d.isActive && d.category === 'alcohol').length;
    const confirmPct =
      invitations.length > 0 ? Math.round((confirmed / invitations.length) * 100) : 0;

    const configuredAssets = [
      Boolean(coverPhoto),
      Boolean(backgroundImagePath),
      Boolean(backgroundMusicPath || sanitizeEventMusicUrl(backgroundMusicUrl)),
      galleryPhotos.length >= 2,
    ].filter(Boolean).length;

    return {
      total: invitations.length,
      confirmed,
      pending,
      revoked,
      confirmPct,
      activeDrinks,
      softCount,
      alcoholCount,
      configuredAssets,
    };
  }, [
    invitations,
    publicInvitations,
    drinks,
    coverPhoto,
    backgroundImagePath,
    backgroundMusicPath,
    backgroundMusicUrl,
    galleryPhotos.length,
  ]);

  const filteredInvitations = useMemo(() => {
    const pubByToken = new Map(publicInvitations.map((p) => [p.publicToken, p]));
    const guestByInv = new Map(guests.map((g) => [g.invitationId, g]));
    const q = linkSearch.trim().toLowerCase();

    return invitations.filter((inv) => {
      const pub = pubByToken.get(inv.publicToken);
      const effRsvp = pub?.rsvpStatus ?? inv.rsvpStatus;

      if (linkFilter === 'revoked' && inv.status !== 'revoked') return false;
      if (linkFilter === 'confirmed' && effRsvp !== 'confirmed') return false;
      if (linkFilter === 'pending' && effRsvp !== 'pending') return false;
      if (linkFilter === 'declined' && effRsvp !== 'declined') return false;

      if (!q) return true;
      const matchedGuest = guestByInv.get(inv.id);
      const tableLabel = (pub?.tableName || inv.tableName || '').toLowerCase();
      return (
        (inv.guestName || '').toLowerCase().includes(q) ||
        inv.shortCode.toLowerCase().includes(q) ||
        tableLabel.includes(q) ||
        (matchedGuest?.phone || '').toLowerCase().includes(q)
      );
    });
  }, [invitations, publicInvitations, guests, linkSearch, linkFilter]);

  const editorSchema = useMemo(() => getTemplateEditorSchema(templateKey), [templateKey]);

  const showSection = (key: Exclude<EditorSectionKey, 'all'>) =>
    activeSection === 'all' || activeSection === key;

  const softDrinks = drinks.filter((d) => d.category === 'soft');
  const alcoholDrinks = drinks.filter((d) => d.category === 'alcohol');

  return (
    <div className="space-y-6">
      <EventSelectorBar
        events={events}
        selectedEventId={selectedEventId}
        onSelectEvent={(nextId) => {
          setSelectedEventId(nextId);
          writeSafeStorageItem('cayo-nexus:last-event-id', nextId);
          setSearchParams(nextId ? { eventId: nextId } : {}, { replace: true });
        }}
        loading={loadingEvents}
      />

      {error && <FeedbackBanner variant="error" message={error} onDismiss={() => setError(null)} />}
      {success && (
        <FeedbackBanner variant="success" message={success} onDismiss={() => setSuccess(null)} />
      )}

      {currentEvent && (
        <>
          {/* Barre Studio & Indicateurs réels */}
          <section className="rounded-xl border border-[#E6E3EE] bg-white p-5 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-medium text-[#6B35C4]">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span>Studio des invitations digitales · {editorSchema.templateLabel}</span>
                </div>
                <h2 className="mt-1 text-lg font-semibold text-[#111115] truncate">
                  {coupleNames || currentEvent.title}
                </h2>
                <p className="text-xs text-[#5A5766]">
                  {editorSchema.studioSubtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <div className="flex items-center gap-1 p-1 bg-[#F8F7FA] border border-[#E6E3EE] rounded-lg">
                  <button
                    type="button"
                    onClick={() => setActiveTab('editor')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      activeTab === 'editor'
                        ? 'bg-white text-[#111115] shadow-xs border border-[#E6E3EE]'
                        : 'text-[#5A5766] hover:text-[#111115]'
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5 text-[#6B35C4]" />
                    <span>Studio visuel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('links')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      activeTab === 'links'
                        ? 'bg-white text-[#111115] shadow-xs border border-[#E6E3EE]'
                        : 'text-[#5A5766] hover:text-[#111115]'
                    }`}
                  >
                    <Mail className="h-3.5 w-3.5 text-[#6B35C4]" />
                    <span className="tabular-nums">Invitations &amp; Pass QR ({invitations.length})</span>
                  </button>
                </div>

                {activeTab === 'editor' && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveDesign()}
                    className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-lg bg-[#6B35C4] px-4 py-2 text-xs font-medium text-white hover:bg-[#5828A8] cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{saving ? 'Enregistrement...' : 'Enregistrer et publier'}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1 border-t border-[#E6E3EE]">
              <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] px-3.5 py-2.5">
                <p className="text-[11px] font-medium text-[#5A5766]">Invitations générées</p>
                <p className="mt-0.5 text-base font-semibold text-[#111115] tabular-nums">
                  {studioMetrics.total}
                  <span className="ml-1.5 text-[11px] font-normal text-[#5A5766]">
                    ({studioMetrics.revoked} révoquée{studioMetrics.revoked > 1 ? 's' : ''})
                  </span>
                </p>
              </div>
              <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] px-3.5 py-2.5">
                <p className="text-[11px] font-medium text-[#5A5766]">Confirmations RSVP</p>
                <p className="mt-0.5 text-base font-semibold text-[#16A34A] tabular-nums">
                  {studioMetrics.confirmed}
                  <span className="ml-1.5 text-[11px] font-normal text-[#5A5766]">
                    ({studioMetrics.confirmPct}% · {studioMetrics.pending} en attente)
                  </span>
                </p>
              </div>
              <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] px-3.5 py-2.5">
                <p className="text-[11px] font-medium text-[#5A5766]">Carte des boissons</p>
                <p className="mt-0.5 text-base font-semibold text-[#111115] tabular-nums">
                  {studioMetrics.activeDrinks} actives
                  <span className="ml-1.5 text-[11px] font-normal text-[#5A5766]">
                    ({studioMetrics.softCount} soft · {studioMetrics.alcoholCount} alcool)
                  </span>
                </p>
              </div>
              <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] px-3.5 py-2.5">
                <p className="text-[11px] font-medium text-[#5A5766]">Médias configurés</p>
                <p className="mt-0.5 text-base font-semibold text-[#6B35C4] tabular-nums">
                  {studioMetrics.configuredAssets}/4
                  <span className="ml-1.5 text-[11px] font-normal text-[#5A5766]">
                    {backgroundMusicPath || sanitizeEventMusicUrl(backgroundMusicUrl)
                      ? 'Audio actif'
                      : 'Audio optionnel'}
                  </span>
                </p>
              </div>
            </div>
          </section>

          {activeTab === 'editor' && previewInvitation && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* Panneau d'édition structuré par sections réelles */}
              <form
                onSubmit={(e) => void handleSaveDesign(e)}
                className={`${previewDevice === 'desktop' ? 'xl:col-span-6' : 'xl:col-span-7'} rounded-xl border border-[#E6E3EE] bg-white overflow-hidden`}
              >
                {/* Navigation par modules alignés sur le modèle sélectionné */}
                <div className="border-b border-[#E6E3EE] bg-[#F8F7FA] px-4 py-3 flex items-center gap-1.5 overflow-x-auto">
                  {editorSchema.tabs.map((sec) => (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setActiveSection(sec.id)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        activeSection === sec.id
                          ? 'bg-[#6B35C4] text-white'
                          : 'bg-white border border-[#E6E3EE] text-[#5A5766] hover:text-[#111115]'
                      }`}
                    >
                      {sec.label}
                    </button>
                  ))}
                </div>

                {/* Sélecteur de modèle d’invitation */}
                <div className="border-b border-[#E6E3EE] bg-[#FCFBFE] px-6 py-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B35C4]">
                        Modèle d’invitation numérique
                      </h3>
                      <p className="text-[11px] text-[#5A5766]">
                        Choisissez le moteur visuel de cet événement puis enregistrez pour publier.
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E6E3EE] bg-white px-2.5 py-1 text-[11px] font-medium text-[#111115]">
                      <Check className="h-3 w-3 text-[#6B35C4]" />
                      <span>
                        {INVITATION_TEMPLATES.find((t) => t.key === templateKey)?.label ??
                          'Classique Cayo'}
                      </span>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {INVITATION_TEMPLATES.map((tpl) => {
                      const isSelected = templateKey === tpl.key;
                      return (
                        <button
                          key={tpl.key}
                          type="button"
                          onClick={() => setTemplateKey(tpl.key)}
                          aria-pressed={isSelected}
                          className={`group text-left rounded-xl border p-3 transition-all cursor-pointer flex gap-3 items-start ${
                            isSelected
                              ? 'border-[#6B35C4] bg-[#F5F1FC] ring-1 ring-[#6B35C4]/30 shadow-xs'
                              : 'border-[#E6E3EE] bg-white hover:border-[#C5B3E6]'
                          }`}
                        >
                          {/* Aperçu visuel miniature distinct par modèle */}
                          <div
                            className="w-16 h-24 shrink-0 rounded-lg p-1.5 flex flex-col items-center justify-between overflow-hidden border border-black/10 relative"
                            style={{ backgroundColor: tpl.previewPalette.backdrop }}
                          >
                            {tpl.key === 'classic_cayo' ? (
                              <div
                                className="w-full h-full rounded-t-full rounded-b-sm p-1.5 flex flex-col items-center justify-between border"
                                style={{
                                  backgroundColor: tpl.previewPalette.surface,
                                  borderColor: tpl.previewPalette.accent,
                                }}
                              >
                                <span
                                  className="w-6 h-6 rounded-full border mt-0.5"
                                  style={{
                                    borderColor: tpl.previewPalette.accent,
                                    backgroundColor: `${tpl.previewPalette.accent}33`,
                                  }}
                                />
                                <div className="w-full space-y-1">
                                  <div
                                    className="h-1 w-9 mx-auto rounded-full"
                                    style={{ backgroundColor: tpl.previewPalette.ink }}
                                  />
                                  <div
                                    className="h-1 w-6 mx-auto rounded-full opacity-60"
                                    style={{ backgroundColor: tpl.previewPalette.ink }}
                                  />
                                </div>
                                <div
                                  className="h-2 w-8 rounded-xs"
                                  style={{ backgroundColor: tpl.previewPalette.accent }}
                                />
                              </div>
                            ) : (
                              <div
                                className="w-full h-full rounded-sm p-1.5 flex flex-col items-center justify-between border"
                                style={{
                                  backgroundColor: tpl.previewPalette.surface,
                                  borderColor: tpl.previewPalette.accent,
                                }}
                              >
                                <div className="w-full flex items-center justify-center gap-1 pt-0.5">
                                  <span
                                    className="h-[1px] w-2"
                                    style={{ backgroundColor: tpl.previewPalette.accent }}
                                  />
                                  <span
                                    className="h-1 w-1 rounded-full"
                                    style={{ backgroundColor: tpl.previewPalette.accent }}
                                  />
                                  <span
                                    className="h-[1px] w-2"
                                    style={{ backgroundColor: tpl.previewPalette.accent }}
                                  />
                                </div>
                                <div
                                  className="w-8 h-9 border rounded-xs flex items-center justify-center"
                                  style={{
                                    borderColor: tpl.previewPalette.accent,
                                    backgroundColor: `${tpl.previewPalette.accent}1A`,
                                  }}
                                >
                                  <span
                                    className="text-[7px] font-semibold tracking-widest"
                                    style={{ color: tpl.previewPalette.ink }}
                                  >
                                    PW
                                  </span>
                                </div>
                                <div className="w-full space-y-1">
                                  <div
                                    className="h-1 w-8 mx-auto rounded-full"
                                    style={{ backgroundColor: tpl.previewPalette.ink }}
                                  />
                                  <div
                                    className="h-1.5 w-7 mx-auto rounded-xs"
                                    style={{ backgroundColor: tpl.previewPalette.accent }}
                                  />
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#111115]">
                                {tpl.label}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium shrink-0 ${
                                  isSelected
                                    ? 'bg-[#6B35C4] text-white'
                                    : 'bg-[#F3F1F7] text-[#5A5766]'
                                }`}
                              >
                                {isSelected && <Check className="h-2.5 w-2.5" />}
                                <span>{isSelected ? 'Sélectionné' : tpl.badge}</span>
                              </span>
                            </div>
                            <p className="text-[11px] font-medium text-[#6B35C4]">
                              {tpl.tagline}
                            </p>
                            <p className="text-[11px] leading-snug text-[#5A5766]">
                              {tpl.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-6 space-y-6">
                  {/* 1. COUVERTURE / HERO, ARRIÈRE-PLAN FIXE & MUSIQUE */}
                  {showSection('couverture') && (
                    <section className="space-y-4">
                      <div>
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B35C4]">
                          {editorSchema.sections.couverture.heading}
                        </h3>
                        <p className="text-[11px] text-[#5A5766] mt-0.5">
                          {editorSchema.sections.couverture.description}
                        </p>
                      </div>

                      <ModelExactCopyNotice
                        label={editorSchema.sections.couverture.exactCopyLabel}
                        lines={editorSchema.sections.couverture.exactCopyLines}
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-[#111115] mb-1">
                            {editorSchema.sections.couverture.coupleNamesLabel}
                          </label>
                          <input
                            type="text"
                            value={coupleNames}
                            onChange={(e) => setCoupleNames(e.target.value)}
                            placeholder={editorSchema.sections.couverture.coupleNamesPlaceholder}
                            className="w-full min-h-[40px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm focus:outline-none focus:border-[#6B35C4]"
                          />
                          <p className="mt-1 text-[11px] text-[#757184]">
                            {editorSchema.sections.couverture.coupleNamesHint}
                          </p>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-[#111115] mb-1">
                            {editorSchema.sections.couverture.dateLabel}
                          </label>
                          <input
                            type="text"
                            value={eventDateLabel}
                            onChange={(e) => setEventDateLabel(e.target.value)}
                            placeholder={editorSchema.sections.couverture.datePlaceholder}
                            className="w-full min-h-[40px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm focus:outline-none focus:border-[#6B35C4]"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-[#111115] mb-1">
                            {editorSchema.sections.couverture.whatsappLabel}
                          </label>
                          <input
                            type="text"
                            value={whatsappNumber}
                            onChange={(e) => setWhatsappNumber(e.target.value)}
                            placeholder="+243 81 000 0000"
                            className="w-full min-h-[40px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm focus:outline-none focus:border-[#6B35C4]"
                          />
                          <p className="mt-1 text-[11px] text-[#757184]">
                            {editorSchema.sections.couverture.whatsappHint}
                          </p>
                        </div>
                      </div>

                      {/* Photo de couverture + Arrière-plan fixe (selon modèle) */}
                      <div
                        className={`grid grid-cols-1 ${
                          editorSchema.features.showFixedBackground ? 'sm:grid-cols-2' : ''
                        } gap-4`}
                      >
                        <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-[#111115]">
                              {editorSchema.sections.couverture.coverPhotoTitle}
                            </span>
                            <label
                              className={`inline-flex items-center gap-1 rounded-md border border-[#E6E3EE] bg-white px-2.5 py-1 text-[11px] font-medium hover:border-[#6B35C4] whitespace-nowrap ${
                                uploadingCategory !== null ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
                              }`}
                            >
                              <ImagePlus className="h-3 w-3 text-[#6B35C4]" />
                              <span>
                                {uploadingCategory === 'cover'
                                  ? 'Envoi...'
                                  : coverPhoto
                                    ? 'Changer'
                                    : 'Choisir'}
                              </span>
                              <input
                                type="file"
                                accept={ALLOWED_IMAGE_INPUT_ACCEPT}
                                disabled={uploadingCategory !== null}
                                onChange={(e) => void handleSingleCategoryUpload(e, 'cover')}
                                className="sr-only"
                              />
                            </label>
                          </div>
                          {coverPhoto ? (
                            <div className="relative h-28 w-24 mx-auto rounded-t-full rounded-b-lg overflow-hidden border border-[#E6E3EE] bg-white flex items-center justify-center">
                              {resolveMediaPreviewUrl(coverPhoto) ? (
                                <img
                                  src={resolveMediaPreviewUrl(coverPhoto)}
                                  alt="Photo de couverture"
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover object-[50%_20%]"
                                />
                              ) : (
                                <ImagePlus className="h-5 w-5 text-[#8E899B]" />
                              )}
                              <button
                                type="button"
                                disabled={uploadingCategory !== null}
                                onClick={() => void handleRemoveSingleCategory('cover')}
                                aria-label="Retirer la photo de couverture"
                                className="absolute bottom-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white hover:bg-[#DC2626] cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          ) : (
                            <p className="text-[11px] text-[#5A5766]">
                              {editorSchema.sections.couverture.coverPhotoEmptyHint}
                            </p>
                          )}
                        </div>

                        {editorSchema.features.showFixedBackground && (
                          <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-3.5 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-medium text-[#111115]">
                                Arrière-plan fixe (immobile)
                              </span>
                              <label
                                className={`inline-flex items-center gap-1 rounded-md border border-[#E6E3EE] bg-white px-2.5 py-1 text-[11px] font-medium hover:border-[#6B35C4] whitespace-nowrap ${
                                  uploadingCategory !== null ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
                                }`}
                              >
                                <ImagePlus className="h-3 w-3 text-[#6B35C4]" />
                                <span>
                                  {uploadingCategory === 'background'
                                    ? 'Envoi...'
                                    : backgroundImagePath
                                      ? 'Changer'
                                      : 'Choisir'}
                                </span>
                                <input
                                  type="file"
                                  accept={ALLOWED_IMAGE_INPUT_ACCEPT}
                                  disabled={uploadingCategory !== null}
                                  onChange={(e) => void handleSingleCategoryUpload(e, 'background')}
                                  className="sr-only"
                                />
                              </label>
                            </div>
                            {backgroundImagePath ? (
                              <div className="relative h-28 w-24 mx-auto rounded-lg overflow-hidden border border-[#E6E3EE] bg-white flex items-center justify-center">
                                {resolveMediaPreviewUrl(backgroundImagePath) ? (
                                  <img
                                    src={resolveMediaPreviewUrl(backgroundImagePath)}
                                    alt="Arrière-plan fixe"
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover object-center"
                                  />
                                ) : (
                                  <ImagePlus className="h-5 w-5 text-[#8E899B]" />
                                )}
                                <button
                                  type="button"
                                  disabled={uploadingCategory !== null}
                                  onClick={() => void handleRemoveSingleCategory('background')}
                                  aria-label="Retirer l’image d’arrière-plan"
                                  className="absolute bottom-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white hover:bg-[#DC2626] cursor-pointer disabled:opacity-50"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            ) : (
                              <p className="text-[11px] text-[#5A5766]">
                                Reste fixe derrière toutes les cartes translucides pendant le défilement.
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Musique de fond optionnelle */}
                      <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-3.5 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="h-10 w-10 shrink-0 rounded-lg border border-[#E6E3EE] bg-white flex items-center justify-center">
                              <Music
                                className={`h-4 w-4 ${
                                  backgroundMusicPath || backgroundMusicUrl.trim()
                                    ? 'text-[#6B35C4]'
                                    : 'text-[#8E899B]'
                                }`}
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-[#111115]">
                                Musique de fond (optionnel)
                              </p>
                              <p className="text-[11px] text-[#5A5766]">
                                Joue uniquement pendant la lecture de l’invitation publique (MP3, M4A, WAV, OGG · max 15 Mo).
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <label
                              className={`inline-flex items-center gap-1.5 rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs font-medium hover:border-[#6B35C4] whitespace-nowrap ${
                                uploadingAudio || uploadingCategory !== null
                                  ? 'opacity-60 pointer-events-none'
                                  : 'cursor-pointer'
                              }`}
                            >
                              <Music className="h-3.5 w-3.5 text-[#6B35C4]" />
                              <span>
                                {uploadingAudio
                                  ? 'Envoi...'
                                  : backgroundMusicPath || backgroundMusicUrl.trim()
                                    ? 'Changer'
                                    : 'Choisir audio'}
                              </span>
                              <input
                                type="file"
                                accept={ALLOWED_AUDIO_INPUT_ACCEPT}
                                disabled={uploadingAudio || uploadingCategory !== null}
                                onChange={(e) => void handleBackgroundAudioUpload(e)}
                                className="sr-only"
                              />
                            </label>
                            {(backgroundMusicPath ||
                              backgroundMusicUrl.trim() ||
                              backgroundMusicTitle.trim()) && (
                              <button
                                type="button"
                                disabled={uploadingAudio || uploadingCategory !== null}
                                onClick={() => void handleRemoveBackgroundAudio()}
                                aria-label="Retirer la musique de fond"
                                className="inline-flex items-center gap-1 rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1.5 text-xs text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                              Titre du morceau (optionnel)
                            </label>
                            <input
                              type="text"
                              value={backgroundMusicTitle}
                              onChange={(e) => setBackgroundMusicTitle(e.target.value)}
                              placeholder="Ex : Marche nuptiale, Instrumental doux..."
                              maxLength={120}
                              className="w-full min-h-[36px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                              Ou lien audio HTTPS direct (optionnel)
                            </label>
                            <input
                              type="url"
                              value={backgroundMusicUrl}
                              onChange={(e) => setBackgroundMusicUrl(e.target.value)}
                              placeholder="https://exemple.com/musique.mp3"
                              className="w-full min-h-[36px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs"
                            />
                          </div>
                        </div>

                        {resolvedAudioPreviewUrl && (
                          <audio
                            controls
                            preload="metadata"
                            src={resolvedAudioPreviewUrl}
                            onError={() => {
                              if (currentEvent && backgroundMusicPath) {
                                void resolveEventAudioDisplayUrl(
                                  backgroundMusicPath,
                                  null,
                                  currentEvent.id,
                                )
                                  .then((url) => {
                                    if (url && url !== resolvedAudioPreviewUrl) {
                                      setResolvedAudioPreviewUrl(url);
                                    }
                                  })
                                  .catch(() => undefined);
                              }
                            }}
                            className="w-full h-9"
                          />
                        )}
                      </div>
                    </section>
                  )}

                  {/* 2. MOT D'ACCUEIL / ARCHE & GALERIE */}
                  {showSection('accueil') && (
                    <section
                      className={`space-y-4 ${
                        activeSection === 'all' ? 'border-t border-[#E6E3EE] pt-5' : ''
                      }`}
                    >
                      <div>
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B35C4]">
                          {editorSchema.sections.accueil.heading}
                        </h3>
                        <p className="text-[11px] text-[#5A5766] mt-0.5">
                          {editorSchema.sections.accueil.description}
                        </p>
                      </div>

                      <ModelExactCopyNotice
                        label={editorSchema.sections.accueil.exactCopyLabel}
                        lines={editorSchema.sections.accueil.exactCopyLines}
                      />

                      <div>
                        <label className="block text-xs font-medium text-[#111115] mb-1">
                          {editorSchema.sections.accueil.introLabel}
                        </label>
                        <textarea
                          rows={3}
                          value={introText}
                          onChange={(e) => setIntroText(e.target.value)}
                          placeholder={editorSchema.sections.accueil.introPlaceholder}
                          className="w-full rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm focus:outline-none focus:border-[#6B35C4]"
                        />
                        {!introText.trim() && (
                          <p className="mt-1 text-[11px] text-[#5A5766]">
                            Texte affiché par défaut sur ce modèle : «{' '}
                            {editorSchema.sections.accueil.introEmptyFallback} »
                          </p>
                        )}
                      </div>

                      {editorSchema.features.showDressCodeInWelcome && (
                        <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-4 space-y-3">
                          <div>
                            <p className="text-xs font-semibold text-[#111115]">
                              {editorSchema.sections.accueil.dressCodeSectionTitle}
                            </p>
                            <p className="text-[11px] text-[#5A5766] mt-0.5">
                              {editorSchema.sections.accueil.dressCodeEmptyFallback}
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                                Titre affiché sous « DRESS CODE » (optionnel)
                              </label>
                              <input
                                type="text"
                                value={dressCodeTitle}
                                onChange={(e) => setDressCodeTitle(e.target.value)}
                                placeholder="ex. Chic & élégant"
                                className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs focus:outline-none focus:border-[#6B35C4]"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                                Couleurs / Précision Dress Code (optionnel)
                              </label>
                              <input
                                type="text"
                                value={dressCodePalette}
                                onChange={(e) => setDressCodePalette(e.target.value)}
                                placeholder="ex. Chocolat · orange · touche dorée"
                                className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs focus:outline-none focus:border-[#6B35C4]"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-4 space-y-4">
                        <p className="text-xs font-semibold text-[#111115]">
                          Éléments visuels &amp; complémentaires
                        </p>

                        {editorSchema.features.showStoryText && (
                          <div>
                            <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                              Note ou récit complémentaire (optionnel — masqué si vide)
                            </label>
                            <textarea
                              rows={2}
                              value={storyText}
                              onChange={(e) => setStoryText(e.target.value)}
                              placeholder="Laissez vide pour garder la présentation épurée sous le nom de l’invité."
                              className="w-full rounded-lg border border-[#E6E3EE] bg-white px-3 py-2 text-xs"
                            />
                          </div>
                        )}

                        {/* Photo souvenir / portrait arche */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#E6E3EE]">
                          <div className="flex items-center gap-3">
                            {storyPhoto && resolveMediaPreviewUrl(storyPhoto) ? (
                              <img
                                src={resolveMediaPreviewUrl(storyPhoto)}
                                alt="Photo souvenir"
                                referrerPolicy="no-referrer"
                                className="h-12 w-12 rounded-lg object-cover object-[50%_20%] border border-[#E6E3EE]"
                              />
                            ) : (
                              <div className="h-12 w-12 rounded-lg border border-[#E6E3EE] bg-white flex items-center justify-center">
                                <ImagePlus className="h-4 w-4 text-[#8E899B]" />
                              </div>
                            )}
                            <div>
                              <p className="text-xs font-medium text-[#111115]">
                                {editorSchema.sections.accueil.storyPhotoTitle}
                              </p>
                              <p className="text-[11px] text-[#5A5766]">
                                {editorSchema.sections.accueil.storyPhotoHint}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <label
                              className={`inline-flex items-center gap-1.5 rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs font-medium hover:border-[#6B35C4] whitespace-nowrap ${
                                uploadingCategory !== null ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
                              }`}
                            >
                              <ImagePlus className="h-3.5 w-3.5 text-[#6B35C4]" />
                              <span>
                                {uploadingCategory === 'story'
                                  ? 'Envoi...'
                                  : storyPhoto
                                    ? 'Changer'
                                    : 'Ajouter'}
                              </span>
                              <input
                                type="file"
                                accept={ALLOWED_IMAGE_INPUT_ACCEPT}
                                disabled={uploadingCategory !== null}
                                onChange={(e) => void handleSingleCategoryUpload(e, 'story')}
                                className="sr-only"
                              />
                            </label>
                            {storyPhoto && (
                              <button
                                type="button"
                                disabled={uploadingCategory !== null}
                                onClick={() => void handleRemoveSingleCategory('story')}
                                aria-label="Retirer la photo souvenir"
                                className="inline-flex items-center gap-1 rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1.5 text-xs text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Carrousel / Galerie photos (max 5) */}
                        <div className="space-y-2.5 pt-2 border-t border-[#E6E3EE]">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <span className="text-xs font-medium text-[#111115]">
                                {editorSchema.sections.accueil.galleryTitle} ({galleryPhotos.length}/5)
                              </span>
                              <p className="text-[11px] text-[#5A5766]">
                                {editorSchema.sections.accueil.galleryHint}
                              </p>
                            </div>
                            <label
                              className={`inline-flex items-center gap-1.5 rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs font-medium text-[#111115] hover:border-[#6B35C4] whitespace-nowrap ${
                                uploadingCategory !== null || galleryPhotos.length >= 5
                                  ? 'opacity-60 pointer-events-none'
                                  : 'cursor-pointer'
                              }`}
                            >
                              <ImagePlus className="h-3.5 w-3.5 text-[#6B35C4]" />
                              <span>
                                {uploadingCategory === 'carousel' ? 'Envoi...' : 'Ajouter photo(s)'}
                              </span>
                              <input
                                type="file"
                                accept={ALLOWED_IMAGE_INPUT_ACCEPT}
                                multiple
                                disabled={uploadingCategory !== null || galleryPhotos.length >= 5}
                                onChange={(e) => void handlePhotoUpload(e)}
                                className="sr-only"
                              />
                            </label>
                          </div>

                          {galleryPhotos.length > 0 && (
                            <div className="flex flex-wrap gap-3">
                              {galleryPhotos.map((src, idx) => {
                                const thumbUrl = resolveMediaPreviewUrl(src);
                                return (
                                  <div
                                    key={`${src}_${idx}`}
                                    className="flex flex-col items-center gap-1.5 rounded-lg border border-[#E6E3EE] bg-white p-1.5"
                                  >
                                    <div className="relative h-20 w-16 rounded-lg overflow-hidden border border-[#E6E3EE] bg-[#F8F7FA] flex items-center justify-center">
                                      {thumbUrl ? (
                                        <img
                                          src={thumbUrl}
                                          alt={`Carrousel ${idx + 1}`}
                                          referrerPolicy="no-referrer"
                                          className="h-full w-full object-cover object-[50%_20%]"
                                        />
                                      ) : (
                                        <ImagePlus className="h-4 w-4 text-[#8E899B]" />
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={idx === 0 || uploadingCategory !== null}
                                        onClick={() => void handleMoveCarouselPhoto(idx, -1)}
                                        aria-label="Déplacer à gauche"
                                        className="flex h-6 w-6 items-center justify-center rounded border border-[#E6E3EE] bg-white text-[#5A5766] hover:border-[#6B35C4] hover:text-[#111115] cursor-pointer disabled:opacity-40"
                                      >
                                        <ArrowLeft className="h-3 w-3" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={
                                          idx === galleryPhotos.length - 1 || uploadingCategory !== null
                                        }
                                        onClick={() => void handleMoveCarouselPhoto(idx, 1)}
                                        aria-label="Déplacer à droite"
                                        className="flex h-6 w-6 items-center justify-center rounded border border-[#E6E3EE] bg-white text-[#5A5766] hover:border-[#6B35C4] hover:text-[#111115] cursor-pointer disabled:opacity-40"
                                      >
                                        <ArrowRight className="h-3 w-3" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={uploadingCategory !== null}
                                        onClick={() => void handleRemoveCarouselPhoto(idx)}
                                        aria-label="Retirer cette photo"
                                        className="flex h-6 w-6 items-center justify-center rounded border border-[#E6E3EE] bg-white text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer disabled:opacity-40"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    </section>
                  )}

                  {/* 3. SOIRÉE / COMPTE À REBOURS, LIEUX & PROGRAMME */}
                  {showSection('soiree') && (
                    <section
                      className={`space-y-4 ${
                        activeSection === 'all' ? 'border-t border-[#E6E3EE] pt-5' : ''
                      }`}
                    >
                      <div>
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B35C4]">
                          {editorSchema.sections.soiree.heading}
                        </h3>
                        <p className="text-[11px] text-[#5A5766] mt-0.5">
                          {editorSchema.sections.soiree.description}
                        </p>
                      </div>

                      <ModelExactCopyNotice
                        label={editorSchema.sections.soiree.exactCopyLabel}
                        lines={editorSchema.sections.soiree.exactCopyLines}
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-3 rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-4">
                          <p className="text-xs font-semibold text-[#111115]">
                            {editorSchema.sections.soiree.leftGroupTitle}
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                                {editorSchema.sections.soiree.receptionTitleLabel}
                              </label>
                              <input
                                type="text"
                                value={receptionTitle}
                                onChange={(e) => setReceptionTitle(e.target.value)}
                                placeholder={editorSchema.sections.soiree.receptionTitlePlaceholder}
                                className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                                {editorSchema.sections.soiree.ceremonyTitleLabel}
                              </label>
                              <input
                                type="text"
                                value={ceremonyTitle}
                                onChange={(e) => setCeremonyTitle(e.target.value)}
                                placeholder={editorSchema.sections.soiree.ceremonyTitlePlaceholder}
                                className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                              {editorSchema.sections.soiree.receptionTimeLabel}
                            </label>
                            <input
                              type="text"
                              value={receptionTime}
                              onChange={(e) => setReceptionTime(e.target.value)}
                              placeholder={editorSchema.sections.soiree.receptionTimePlaceholder}
                              className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs tabular-nums"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                              {editorSchema.sections.soiree.receptionVenueLabel}
                            </label>
                            <input
                              type="text"
                              value={receptionVenue}
                              onChange={(e) => setReceptionVenue(e.target.value)}
                              placeholder={editorSchema.sections.soiree.receptionVenuePlaceholder}
                              className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                              {editorSchema.sections.soiree.receptionAddressLabel}
                            </label>
                            <input
                              type="text"
                              value={receptionAddress}
                              onChange={(e) => setReceptionAddress(e.target.value)}
                              placeholder={editorSchema.sections.soiree.receptionAddressPlaceholder}
                              className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                              {editorSchema.sections.soiree.receptionMapsLabel}
                            </label>
                            <input
                              type="url"
                              value={receptionMapsUrl}
                              onChange={(e) => setReceptionMapsUrl(e.target.value)}
                              placeholder="https://maps.google.com/..."
                              className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs"
                            />
                          </div>
                        </div>

                        <div className="space-y-3 rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-4">
                          <p className="text-xs font-semibold text-[#111115]">
                            {editorSchema.sections.soiree.rightGroupTitle}
                          </p>
                          <div>
                            <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                              {editorSchema.sections.soiree.ceremonyVenueLabel}
                            </label>
                            <input
                              type="text"
                              value={ceremonyVenue}
                              onChange={(e) => setCeremonyVenue(e.target.value)}
                              placeholder={editorSchema.sections.soiree.ceremonyVenuePlaceholder}
                              className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                              {editorSchema.sections.soiree.ceremonyAddressLabel}
                            </label>
                            <input
                              type="text"
                              value={ceremonyAddress}
                              onChange={(e) => setCeremonyAddress(e.target.value)}
                              placeholder={editorSchema.sections.soiree.ceremonyAddressPlaceholder}
                              className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                              {editorSchema.sections.soiree.ceremonyTimeLabel}
                            </label>
                            <input
                              type="text"
                              value={ceremonyTime}
                              onChange={(e) => setCeremonyTime(e.target.value)}
                              placeholder={editorSchema.sections.soiree.ceremonyTimePlaceholder}
                              className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs tabular-nums"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                              {editorSchema.sections.soiree.ceremonyMapsLabel}
                            </label>
                            <input
                              type="url"
                              value={ceremonyMapsUrl}
                              onChange={(e) => setCeremonyMapsUrl(e.target.value)}
                              placeholder="https://maps.google.com/..."
                              className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Étapes horaires optionnelles (Classique Cayo) */}
                      {editorSchema.features.showProgramSteps && (
                        <div className="rounded-lg border border-[#E6E3EE] p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <CalendarClock className="h-4 w-4 text-[#6B35C4]" />
                              <p className="text-xs font-semibold text-[#111115]">
                                Étapes du programme ({programItems.length})
                              </p>
                            </div>
                            <Link
                              to={`/programme?eventId=${currentEvent.id}`}
                              className="text-[11px] font-medium text-[#6B35C4] hover:underline whitespace-nowrap"
                            >
                              Ouvrir le module Programme
                            </Link>
                          </div>

                          {programItems.length > 0 && (
                            <div className="divide-y divide-[#E6E3EE] rounded-lg border border-[#E6E3EE]">
                              {programItems.map((item) => (
                                <div
                                  key={item.id}
                                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <span className="font-mono font-semibold text-[#6B35C4] mr-2 tabular-nums">
                                      {item.timeLabel}
                                    </span>
                                    <span className="font-medium text-[#111115]">{item.title}</span>
                                    {item.description && (
                                      <span className="ml-2 text-[#5A5766]">— {item.description}</span>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteProgramQuick(item.id)}
                                    aria-label={`Supprimer ${item.title}`}
                                    className="p-1 text-[#5A5766] hover:text-[#DC2626] cursor-pointer shrink-0"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                            <input
                              type="text"
                              value={newProgTime}
                              onChange={(e) => setNewProgTime(e.target.value)}
                              placeholder="20h00"
                              className="sm:col-span-3 min-h-[36px] rounded-lg border border-[#E6E3EE] px-2.5 py-1.5 text-xs tabular-nums"
                            />
                            <input
                              type="text"
                              value={newProgTitle}
                              onChange={(e) => setNewProgTitle(e.target.value)}
                              placeholder="Titre de l’étape (ex. Cocktail d’accueil)"
                              className="sm:col-span-6 min-h-[36px] rounded-lg border border-[#E6E3EE] px-2.5 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              disabled={addingProg || !newProgTitle.trim()}
                              onClick={() => void handleAddProgramQuick()}
                              className="sm:col-span-3 inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg bg-[#6B35C4] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#5828A8] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Ajouter</span>
                            </button>
                          </div>
                          <input
                            type="text"
                            value={newProgDesc}
                            onChange={(e) => setNewProgDesc(e.target.value)}
                            placeholder="Précision optionnelle (ex. Jardin principal)"
                            className="w-full min-h-[36px] rounded-lg border border-[#E6E3EE] px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      )}
                    </section>
                  )}

                  {/* 4. TABLE, RSVP & CARTE DES BOISSONS */}
                  {showSection('rsvp_boissons') && (
                    <section
                      className={`space-y-4 ${
                        activeSection === 'all' ? 'border-t border-[#E6E3EE] pt-5' : ''
                      }`}
                    >
                      <div>
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B35C4]">
                          {editorSchema.sections.rsvp_boissons.heading}
                        </h3>
                        <p className="text-[11px] text-[#5A5766] mt-0.5">
                          {editorSchema.sections.rsvp_boissons.description}
                        </p>
                      </div>

                      <ModelExactCopyNotice
                        label={editorSchema.sections.rsvp_boissons.exactCopyLabel}
                        lines={editorSchema.sections.rsvp_boissons.exactCopyLines}
                      />

                      <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Users className="h-4 w-4 text-[#6B35C4]" />
                            <span className="text-xs font-semibold text-[#111115]">
                              {editorSchema.sections.rsvp_boissons.rsvpCardTitle}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-[11px] font-medium">
                            <Link
                              to={`/invites?eventId=${currentEvent.id}`}
                              className="text-[#6B35C4] hover:underline"
                            >
                              Quotas invités
                            </Link>
                            <Link
                              to={`/tables?eventId=${currentEvent.id}`}
                              className="text-[#6B35C4] hover:underline"
                            >
                              Plan de table
                            </Link>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                            {editorSchema.sections.rsvp_boissons.rsvpNoteLabel}
                          </label>
                          <textarea
                            rows={2}
                            value={rsvpNote}
                            onChange={(e) => setRsvpNote(e.target.value)}
                            placeholder={editorSchema.sections.rsvp_boissons.rsvpNotePlaceholder}
                            className="w-full rounded-lg border border-[#E6E3EE] bg-white px-3 py-2 text-xs"
                          />
                          {!rsvpNote.trim() && (
                            <p className="mt-1 text-[11px] text-[#5A5766]">
                              Si laissé vide : {editorSchema.sections.rsvp_boissons.rsvpNoteFallback}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Boissons */}
                      <div className="rounded-lg border border-[#E6E3EE] p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Wine className="h-4 w-4 text-[#6B35C4]" />
                            <p className="text-xs font-semibold text-[#111115]">
                              {editorSchema.sections.rsvp_boissons.drinksTitle} (
                              {drinks.filter((d) => d.isActive).length} actives)
                            </p>
                          </div>
                          <Link
                            to={`/boissons?eventId=${currentEvent.id}`}
                            className="text-[11px] font-medium text-[#6B35C4] hover:underline whitespace-nowrap"
                          >
                            Catalogue complet
                          </Link>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                          <input
                            type="text"
                            value={newDrinkLabel}
                            onChange={(e) => setNewDrinkLabel(e.target.value)}
                            placeholder="Nom boisson (ex. Jus de mangue, Champagne)"
                            className="sm:col-span-6 min-h-[36px] rounded-lg border border-[#E6E3EE] px-3 py-1.5 text-xs"
                          />
                          <select
                            value={newDrinkCategory}
                            onChange={(e) => setNewDrinkCategory(e.target.value as DrinkCategory)}
                            className="sm:col-span-3 min-h-[36px] rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1.5 text-xs"
                          >
                            <option value="soft">Sans alcool</option>
                            <option value="alcohol">Alcoolisée</option>
                          </select>
                          <button
                            type="button"
                            disabled={addingDrink || !newDrinkLabel.trim()}
                            onClick={() => void handleAddDrinkQuick()}
                            className="sm:col-span-3 inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg bg-[#6B35C4] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#5828A8] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Ajouter</span>
                          </button>
                        </div>

                        {drinks.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                            {[
                              { title: 'Boissons non alcoolisées', items: softDrinks },
                              { title: 'Boissons alcoolisées', items: alcoholDrinks },
                            ].map((group) => (
                              <div
                                key={group.title}
                                className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-3 space-y-2"
                              >
                                <p className="text-[11px] font-semibold text-[#111115]">
                                  {group.title} ({group.items.filter((i) => i.isActive).length})
                                </p>
                                {group.items.length === 0 ? (
                                  <p className="text-[11px] text-[#757184]">Aucune option ajoutée.</p>
                                ) : (
                                  <div className="flex flex-wrap gap-1.5">
                                    {group.items.map((drk) => (
                                      <div
                                        key={drk.id}
                                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] ${
                                          drk.isActive
                                            ? 'border-[#6B35C4]/40 bg-white text-[#111115]'
                                            : 'border-[#E6E3EE] bg-[#F8F7FA] text-[#8E899B] line-through'
                                        }`}
                                      >
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void toggleDrinkOption(
                                              drk.id,
                                              currentEvent.id,
                                              !drk.isActive,
                                            ).then(() => loadEventSubData(currentEvent.id))
                                          }
                                          className="cursor-pointer font-medium"
                                          title="Cliquer pour activer / masquer"
                                        >
                                          {drk.label}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void deleteDrinkOption(drk.id, currentEvent.id).then(() =>
                                              loadEventSubData(currentEvent.id),
                                            )
                                          }
                                          aria-label={`Supprimer ${drk.label}`}
                                          className="text-[#5A5766] hover:text-[#DC2626] cursor-pointer"
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </section>
                  )}

                  {/* 5. LIVRE D'OR, REMERCIEMENTS & MOT DE FIN */}
                  {showSection('livredor_merci') && (
                    <section
                      className={`space-y-4 ${
                        activeSection === 'all' ? 'border-t border-[#E6E3EE] pt-5' : ''
                      }`}
                    >
                      <div>
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B35C4]">
                          {editorSchema.sections.livredor_merci.heading}
                        </h3>
                        <p className="text-[11px] text-[#5A5766] mt-0.5">
                          {editorSchema.sections.livredor_merci.description}
                        </p>
                      </div>

                      <ModelExactCopyNotice
                        label={editorSchema.sections.livredor_merci.exactCopyLabel}
                        lines={editorSchema.sections.livredor_merci.exactCopyLines}
                      />

                      <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <BookOpen className="h-4 w-4 text-[#6B35C4]" />
                            <span className="text-xs font-semibold text-[#111115]">
                              {editorSchema.sections.livredor_merci.guestbookCardTitle}
                            </span>
                          </div>
                          <Link
                            to={`/livre-dor?eventId=${currentEvent.id}`}
                            className="text-[11px] font-medium text-[#6B35C4] hover:underline"
                          >
                            Modérer les messages reçus
                          </Link>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                            {editorSchema.sections.livredor_merci.guestbookPromptLabel}
                          </label>
                          <textarea
                            rows={2}
                            value={guestbookPrompt}
                            onChange={(e) => setGuestbookPrompt(e.target.value)}
                            placeholder={editorSchema.sections.livredor_merci.guestbookPromptPlaceholder}
                            className="w-full rounded-lg border border-[#E6E3EE] bg-white px-3 py-2 text-xs"
                          />
                          {!guestbookPrompt.trim() && (
                            <p className="mt-1 text-[11px] text-[#5A5766]">
                              Si laissé vide :{' '}
                              {editorSchema.sections.livredor_merci.guestbookPromptFallback}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-4 space-y-3">
                        <div className="flex items-center gap-2">
                          <Gift className="h-4 w-4 text-[#6B35C4]" />
                          <span className="text-xs font-semibold text-[#111115]">
                            {editorSchema.sections.livredor_merci.giftsCardTitle}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                              {editorSchema.sections.livredor_merci.giftTitleLabel}
                            </label>
                            <input
                              type="text"
                              value={giftTitle}
                              onChange={(e) => setGiftTitle(e.target.value)}
                              placeholder={editorSchema.sections.livredor_merci.giftTitlePlaceholder}
                              className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                              {editorSchema.sections.livredor_merci.giftNoteLabel}
                            </label>
                            <textarea
                              rows={2}
                              value={giftNote}
                              onChange={(e) => setGiftNote(e.target.value)}
                              placeholder={editorSchema.sections.livredor_merci.giftNotePlaceholder}
                              className="w-full rounded-lg border border-[#E6E3EE] bg-white px-3 py-2 text-xs"
                            />
                            {!giftNote.trim() && (
                              <p className="mt-1 text-[11px] text-[#5A5766]">
                                Si laissé vide :{' '}
                                {editorSchema.sections.livredor_merci.giftNoteFallback}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-4 space-y-2">
                        <label className="block text-xs font-semibold text-[#111115]">
                          {editorSchema.sections.livredor_merci.closingCardLabel}
                        </label>
                        <input
                          type="text"
                          value={closingThanksText}
                          onChange={(e) => setClosingThanksText(e.target.value)}
                          placeholder={editorSchema.sections.livredor_merci.closingPlaceholder}
                          className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs"
                        />
                        {!closingThanksText.trim() && (
                          <p className="text-[11px] text-[#5A5766]">
                            Si laissé vide : {editorSchema.sections.livredor_merci.closingFallback}
                          </p>
                        )}
                        <p className="text-[11px] text-[#5A5766]">
                          La carte « Merci » reprend automatiquement{' '}
                          {templateKey === 'prestige_wedding'
                            ? editorSchema.sections.livredor_merci.closingHintSuffix
                            : `l’heure (${receptionTime || '19H00'}), ${editorSchema.sections.livredor_merci.closingHintSuffix}`}
                        </p>
                      </div>
                    </section>
                  )}

                  {/* 6. STYLE, COULEURS & OPACITÉ (OU DIRECTION ARTISTIQUE FIXE) */}
                  {showSection('style') && (
                    <section
                      className={`space-y-4 ${
                        activeSection === 'all' ? 'border-t border-[#E6E3EE] pt-5' : ''
                      }`}
                    >
                      <div>
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B35C4]">
                          {editorSchema.sections.style.heading}
                        </h3>
                        <p className="text-[11px] text-[#5A5766] mt-0.5">
                          {editorSchema.sections.style.description}
                        </p>
                      </div>

                      {!editorSchema.features.showCustomStyleControls ? (
                        <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-4 space-y-3">
                          <div className="flex items-center gap-2">
                            <Palette className="h-4 w-4 text-[#6B35C4]" />
                            <p className="text-xs font-semibold text-[#111115]">
                              {editorSchema.sections.style.fixedStyleTitle}
                            </p>
                          </div>
                          <p className="text-[11px] text-[#5A5766] leading-relaxed">
                            {editorSchema.sections.style.fixedStyleSummary}
                          </p>
                          {editorSchema.sections.style.fixedPaletteSwatches && (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                              {editorSchema.sections.style.fixedPaletteSwatches.map((sw) => (
                                <div
                                  key={sw.label}
                                  className="rounded-lg border border-[#E6E3EE] bg-white p-2.5 flex items-center gap-2"
                                >
                                  <span
                                    className="h-6 w-6 rounded border border-black/15 shrink-0"
                                    style={{ backgroundColor: sw.hex }}
                                  />
                                  <div className="min-w-0">
                                    <p className="text-[11px] font-medium text-[#111115] truncate">
                                      {sw.label}
                                    </p>
                                    <p className="text-[10px] font-mono text-[#5A5766]">{sw.hex}</p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : (
                        <>

                      {/* Palette prédéfinie */}
                      <div>
                        <label className="block text-xs font-medium text-[#111115] mb-1.5">
                          Palette signature
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {THEME_PRESETS.map((t) => {
                            const palette = DEFAULT_CUSTOM_COLORS_PREVIEW[t.id];
                            const selected = themeVariant === t.id;
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => setThemeVariant(t.id)}
                                className={`rounded-lg border p-3 text-left transition-colors cursor-pointer space-y-2 ${
                                  selected
                                    ? 'border-[#6B35C4] bg-[#F3EEFC]'
                                    : 'border-[#E6E3EE] bg-white hover:border-[#111115]'
                                }`}
                              >
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className="h-4 w-4 rounded-sm border border-black/15"
                                    style={{ backgroundColor: palette.cardBg }}
                                  />
                                  <span
                                    className="h-4 w-4 rounded-sm border border-black/15"
                                    style={{ backgroundColor: palette.buttonColor }}
                                  />
                                  <span
                                    className="h-4 w-4 rounded-sm border border-black/15"
                                    style={{ backgroundColor: palette.textColor }}
                                  />
                                </div>
                                <div>
                                  <p
                                    className={`text-xs font-semibold ${
                                      selected ? 'text-[#4E2396]' : 'text-[#111115]'
                                    }`}
                                  >
                                    {t.label}
                                  </p>
                                  <p className="text-[11px] text-[#5A5766]">{t.hint}</p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Couleurs personnalisables & Opacité */}
                      <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-4 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111115]">
                            <Palette className="h-3.5 w-3.5 text-[#6B35C4]" />
                            <span>Couleurs personnalisées</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setCustomColors({});
                              setCustomColorsDirty(false);
                              setCustomColorsReset(true);
                            }}
                            className="text-[11px] font-medium text-[#6B35C4] hover:underline cursor-pointer"
                          >
                            Réinitialiser au thème
                          </button>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {(
                            [
                              { key: 'cardBg', label: 'Fond cartes' },
                              { key: 'accentColor', label: 'Or / Accent' },
                              { key: 'textColor', label: 'Texte / Encre' },
                              { key: 'buttonColor', label: 'Bouton principal' },
                            ] as const
                          ).map(({ key, label }) => {
                            const effectiveValue = customColors[key] || themeDefaults[key];
                            return (
                              <label
                                key={key}
                                className="flex flex-col gap-1.5 rounded-lg border border-[#E6E3EE] bg-white p-2.5 text-[11px]"
                              >
                                <span className="font-medium text-[#111115]">{label}</span>
                                <div className="flex items-center gap-2">
                                  <input
                                    type="color"
                                    value={effectiveValue}
                                    onChange={(e) => {
                                      setCustomColors((prev) => ({
                                        ...prev,
                                        [key]: e.target.value.toUpperCase(),
                                      }));
                                      setCustomColorsDirty(true);
                                      setCustomColorsReset(false);
                                    }}
                                    className="h-7 w-9 rounded border border-[#E6E3EE] cursor-pointer"
                                  />
                                  <span className="font-mono text-[11px] text-[#5A5766]">
                                    {effectiveValue}
                                  </span>
                                </div>
                              </label>
                            );
                          })}
                        </div>

                        <div className="border-t border-[#E6E3EE] pt-3 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor="card-opacity-slider"
                              className="text-xs font-semibold text-[#111115]"
                            >
                              Opacité des cartes
                            </label>
                            <div className="flex items-center gap-2">
                              <span className="rounded border border-[#E6E3EE] bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-[#6B35C4] tabular-nums">
                                {Math.round(cardOpacity * 100)}%
                              </span>
                              {Math.round(cardOpacity * 100) !== 62 && (
                                <button
                                  type="button"
                                  onClick={() => setCardOpacity(0.62)}
                                  className="text-[11px] font-medium text-[#6B35C4] hover:underline cursor-pointer"
                                >
                                  62% (Défaut)
                                </button>
                              )}
                            </div>
                          </div>

                          <input
                            id="card-opacity-slider"
                            type="range"
                            min={25}
                            max={99}
                            step={1}
                            value={Math.min(99, Math.round(cardOpacity * 100))}
                            onChange={(e) => setCardOpacity(Number(e.target.value) / 100)}
                            className="w-full accent-[#6B35C4] cursor-pointer"
                          />

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] text-[#5A5766]">
                              Laisse apparaître l’arrière-plan fixe derrière chaque carte.
                            </span>
                            <div className="flex items-center gap-1.5">
                              {[45, 62, 75, 88, 98].map((pct) => {
                                const active = Math.round(cardOpacity * 100) === pct;
                                return (
                                  <button
                                    key={pct}
                                    type="button"
                                    onClick={() => setCardOpacity(pct / 100)}
                                    className={`rounded-lg border px-2 py-1 text-[11px] font-medium tabular-nums transition-colors cursor-pointer ${
                                      active
                                        ? 'border-[#6B35C4] bg-[#F3EEFC] text-[#4E2396]'
                                        : 'border-[#E6E3EE] bg-white text-[#5A5766] hover:border-[#6B35C4]'
                                    }`}
                                  >
                                    {pct}%
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Ornements séparateurs */}
                      <div>
                        <label className="block text-xs font-medium text-[#111115] mb-1">
                          Style d’ornements séparateurs
                        </label>
                        <select
                          value={ornamentStyle}
                          onChange={(e) =>
                            setOrnamentStyle(e.target.value as InvitationOrnamentStyle)
                          }
                          className="w-full min-h-[40px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-2 text-sm"
                        >
                          <option value="heart_dots">Calligraphie &amp; Cœurs (Signature)</option>
                          <option value="floral_line">Rameau floral</option>
                          <option value="minimal_gold">Filet d’or minimaliste</option>
                          <option value="geometric_crest">Blason géométrique</option>
                        </select>
                      </div>
                        </>
                      )}
                    </section>
                  )}

                  {/* Pied d'action rapide en bas du formulaire */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E6E3EE] pt-4">
                    <span className="text-[11px] text-[#5A5766]">
                      Les aperçus se mettent à jour en direct avant publication.
                    </span>
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-lg bg-[#6B35C4] px-4 py-2 text-xs font-medium text-white hover:bg-[#5828A8] cursor-pointer disabled:opacity-60 whitespace-nowrap"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{saving ? 'Enregistrement...' : 'Enregistrer et publier'}</span>
                    </button>
                  </div>
                </div>
              </form>

              {/* Prévisualisation en direct Mobile & Desktop */}
              <div
                className={`${previewDevice === 'desktop' ? 'xl:col-span-6' : 'xl:col-span-5'} flex flex-col items-center space-y-3 xl:sticky xl:top-20`}
              >
                <div className="flex flex-wrap items-center justify-center gap-2 w-full">
                  {publicInvitations.length > 0 && (
                    <select
                      value={selectedPreviewToken}
                      onChange={(e) => setSelectedPreviewToken(e.target.value)}
                      aria-label="Sélectionner une invitation réelle à prévisualiser"
                      className="min-h-[36px] max-w-[210px] rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1 text-xs font-medium text-[#111115]"
                    >
                      {publicInvitations.map((pub) => (
                        <option key={pub.publicToken} value={pub.publicToken}>
                          {pub.guestDisplayName} ({pub.shortCode})
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="flex items-center gap-1 p-1 bg-white border border-[#E6E3EE] rounded-lg">
                    <button
                      type="button"
                      onClick={() => setPreviewDevice('mobile')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        previewDevice === 'mobile'
                          ? 'bg-[#6B35C4] text-white'
                          : 'text-[#5A5766] hover:text-[#111115]'
                      }`}
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                      <span>Mobile (360px)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewDevice('desktop')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        previewDevice === 'desktop'
                          ? 'bg-[#6B35C4] text-white'
                          : 'text-[#5A5766] hover:text-[#111115]'
                      }`}
                    >
                      <Monitor className="h-3.5 w-3.5" />
                      <span>Desktop</span>
                    </button>
                  </div>

                  {activePreviewReal && (
                    <a
                      href={`/i/${activePreviewReal.publicToken}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#6B35C4] hover:border-[#6B35C4] whitespace-nowrap"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Ouvrir</span>
                    </a>
                  )}
                </div>

                {previewDevice === 'mobile' ? (
                  <div className="w-full max-w-[400px] rounded-[34px] border-[6px] border-[#111115] bg-[#6A4F3C] shadow-xl overflow-hidden">
                    <div className="h-7 bg-[#111115] text-white/75 text-[11px] px-5 flex items-center justify-between">
                      <span>Aperçu Mobile (360px)</span>
                      <span className="font-mono tabular-nums">
                        /i/{activePreviewReal?.shortCode || 'APERÇU'}
                      </span>
                    </div>
                    <div className="relative h-[720px] overflow-y-auto overflow-x-hidden">
                      <InvitationTemplateDispatcher
                        invitation={previewInvitation}
                        previewMode
                        previewVariant="mobile"
                        resolvedMediaUrls={resolvedMediaUrls}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="w-full rounded-xl border border-[#E6E3EE] bg-[#6A4F3C] shadow-xl overflow-hidden">
                    <div className="h-8 bg-[#111115] text-white/75 text-[11px] px-4 flex items-center justify-between border-b border-white/10">
                      <span>Aperçu Desktop (Grand écran)</span>
                      <span className="font-mono tabular-nums">
                        /i/{activePreviewReal?.shortCode || 'APERÇU'}
                      </span>
                    </div>
                    <div className="relative h-[720px] overflow-y-auto overflow-x-hidden">
                      <InvitationTemplateDispatcher
                        invitation={previewInvitation}
                        previewMode
                        previewVariant="desktop"
                        resolvedMediaUrls={resolvedMediaUrls}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'links' && (
            <section className="rounded-xl border border-[#E6E3EE] bg-white overflow-hidden">
              <div className="border-b border-[#E6E3EE] px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#111115] tabular-nums">
                    Invitations individuelles générées ({filteredInvitations.length}/{invitations.length})
                  </h3>
                  <p className="text-xs text-[#5A5766]">
                    Liens personnels, messages WhatsApp pré-remplis et contrôle des pass QR.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 p-1 bg-[#F8F7FA] border border-[#E6E3EE] rounded-lg overflow-x-auto">
                    {(
                      [
                        { id: 'all', label: 'Toutes' },
                        { id: 'confirmed', label: 'Confirmées' },
                        { id: 'pending', label: 'En attente' },
                        { id: 'declined', label: 'Déclinées' },
                        { id: 'revoked', label: 'Révoquées' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setLinkFilter(f.id)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          linkFilter === f.id
                            ? 'bg-white text-[#111115] shadow-xs'
                            : 'text-[#5A5766] hover:text-[#111115]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-56">
                    <Search className="h-3.5 w-3.5 text-[#8E899B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={linkSearch}
                      onChange={(e) => setLinkSearch(e.target.value)}
                      placeholder="Nom, code ou table..."
                      className="w-full min-h-[34px] rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] pl-8 pr-3 py-1 text-xs focus:bg-white focus:outline-none focus:border-[#6B35C4]"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => void loadEventSubData(currentEvent.id)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#E6E3EE] bg-white px-3 py-1 text-xs font-medium text-[#6B35C4] hover:border-[#6B35C4] cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Actualiser</span>
                  </button>
                </div>
              </div>

              {!(currentEvent.coupleNames ?? '').trim() && (
                <div className="border-b border-[#E6E3EE] bg-[#F3EEFC]/60 px-5 py-3 text-xs text-[#4E2396]">
                  Noms des mariés manquants : renseignez le champ « Noms des mariés » dans l’éditeur
                  d’invitation pour activer l’envoi et la copie du message WhatsApp.
                </div>
              )}

              {invitations.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <p className="text-xs text-[#5A5766]">
                    Aucune invitation générée pour cet événement. Ajoutez vos invités pour générer leurs liens uniques et QR codes.
                  </p>
                  <Link
                    to={`/invites?eventId=${currentEvent.id}`}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#6B35C4] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#5828A8]"
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Gérer les invités</span>
                  </Link>
                </div>
              ) : filteredInvitations.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#5A5766]">
                  Aucune invitation ne correspond à votre filtre ou recherche.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E6E3EE] bg-[#F8F7FA] text-[#5A5766]">
                      <tr>
                        <th className="px-5 py-3 font-medium">Invité</th>
                        <th className="px-4 py-3 font-medium">Table</th>
                        <th className="px-4 py-3 font-medium">Code</th>
                        <th className="px-4 py-3 font-medium">Entrées</th>
                        <th className="px-4 py-3 font-medium">RSVP</th>
                        <th className="px-4 py-3 font-medium">Pass QR</th>
                        <th className="px-4 py-3 font-medium">Statut</th>
                        <th className="px-5 py-3 text-right font-medium">Partage &amp; Contrôle</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E3EE]">
                      {filteredInvitations.map((inv) => {
                        const matchedGuest = guests.find((g) => g.invitationId === inv.id);
                        const matchedPub = publicInvitations.find(
                          (p) => p.publicToken === inv.publicToken,
                        );
                        const resolvedTableName =
                          matchedPub?.tableName || inv.tableName || '';
                        const effRsvp = matchedPub?.rsvpStatus ?? inv.rsvpStatus;
                        const invitationLink = buildInvitationShareUrl({
                          origin: window.location.origin,
                          publicToken: inv.publicToken,
                          event: currentEvent,
                        });
                        const coupleNamesValue = currentEvent.coupleNames ?? '';
                        const readiness = checkInvitationMessageReadiness({
                          coupleNames: coupleNamesValue,
                          link: invitationLink,
                        });
                        const rawGuestName = inv.guestName || matchedGuest?.fullName || '';
                        const personalizedMessage = readiness.ready
                          ? buildInvitationMessage({
                              guestName: rawGuestName,
                              coupleNames: coupleNamesValue,
                              link: invitationLink,
                            })
                          : '';
                        const whatsappHref = readiness.ready
                          ? buildWhatsAppShareUrl(matchedGuest?.phone, personalizedMessage)
                          : '';

                        return (
                          <tr key={inv.id} className="hover:bg-[#F8F7FA]/70 transition-colors">
                            <td className="px-5 py-3 font-medium text-[#111115]">
                              <div>{inv.guestName || 'Invité'}</div>
                              {matchedGuest?.phone && (
                                <div className="text-[11px] font-mono text-[#757184] tabular-nums">
                                  {matchedGuest.phone}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-[#5A5766]">
                              {resolvedTableName || 'À attribuer'}
                            </td>
                            <td className="px-4 py-3 font-mono text-[#6B35C4] tabular-nums">
                              {inv.shortCode}
                            </td>
                            <td className="px-4 py-3 font-mono tabular-nums">
                              {inv.validatedEntries}/{inv.maxEntries}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`font-medium ${
                                  effRsvp === 'confirmed'
                                    ? 'text-[#16A34A]'
                                    : effRsvp === 'declined'
                                      ? 'text-[#DC2626]'
                                      : 'text-[#5A5766]'
                                }`}
                              >
                                {RSVP_STATUS_LABELS[effRsvp]}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-mono tabular-nums">v{inv.qrVersion}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`font-medium ${
                                  inv.status === 'active'
                                    ? 'text-[#16A34A]'
                                    : inv.status === 'used'
                                      ? 'text-[#6B35C4]'
                                      : 'text-[#DC2626]'
                                }`}
                              >
                                {inv.status === 'active'
                                  ? 'Active'
                                  : inv.status === 'used'
                                    ? 'Utilisée'
                                    : 'Révoquée'}
                              </span>
                            </td>
                            <td className="px-5 py-3 text-right">
                              <div className="inline-flex flex-wrap items-center justify-end gap-2">
                                <button
                                  type="button"
                                  disabled={!readiness.ready}
                                  onClick={() =>
                                    setPreviewMessageModal({
                                      guestName: inv.guestName || 'Invité',
                                      phone: matchedGuest?.phone,
                                      message: personalizedMessage,
                                      whatsappHref,
                                    })
                                  }
                                  title={readiness.reason || 'Voir le message WhatsApp unique'}
                                  className="inline-flex items-center gap-1 rounded border border-[#E6E3EE] bg-white px-2 py-1 text-[11px] font-medium hover:border-[#6B35C4] cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                                >
                                  <Eye className="h-3 w-3" />
                                  <span>Message</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={!readiness.ready}
                                  onClick={() =>
                                    void handleCopyPersonalizedMessage(
                                      inv.id,
                                      personalizedMessage,
                                    )
                                  }
                                  title={readiness.reason || 'Copier le message WhatsApp unique'}
                                  className="inline-flex items-center gap-1 rounded border border-[#E6E3EE] bg-white px-2 py-1 text-[11px] font-medium hover:border-[#6B35C4] cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                                >
                                  {copiedMsgId === inv.id ? (
                                    <Check className="h-3 w-3 text-[#16A34A]" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                  <span>{copiedMsgId === inv.id ? 'Copié' : 'Copier msg'}</span>
                                </button>

                                <WhatsAppShareButton
                                  href={whatsappHref}
                                  disabled={!readiness.ready}
                                  disabledReason={readiness.reason ?? undefined}
                                  title="Envoyer sur WhatsApp"
                                />

                                <button
                                  type="button"
                                  onClick={() => void handleCopyPublicUrl(inv)}
                                  className="inline-flex items-center gap-1 rounded border border-[#E6E3EE] bg-white px-2 py-1 text-[11px] font-medium hover:border-[#6B35C4] cursor-pointer whitespace-nowrap"
                                >
                                  {copiedId === inv.id ? (
                                    <Check className="h-3 w-3 text-[#16A34A]" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                  <span>{copiedId === inv.id ? 'Copié' : 'Lien'}</span>
                                </button>

                                <a
                                  href={`/i/${inv.publicToken}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded border border-[#E6E3EE] bg-white px-2 py-1 text-[11px] font-medium text-[#6B35C4] hover:border-[#6B35C4] whitespace-nowrap"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  <span>Ouvrir</span>
                                </a>

                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateInvitationStatusAndQr({
                                      invitation: inv,
                                      bumpQrVersion: true,
                                    }).then(() => loadEventSubData(currentEvent.id))
                                  }
                                  title="Régénérer le QR code (invalide l'ancien pass)"
                                  className="p-1.5 text-[#5A5766] hover:text-[#6B35C4] cursor-pointer"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateInvitationStatusAndQr({
                                      invitation: inv,
                                      status: inv.status === 'revoked' ? 'active' : 'revoked',
                                    }).then(() => loadEventSubData(currentEvent.id))
                                  }
                                  title={
                                    inv.status === 'revoked'
                                      ? 'Réactiver l’invitation'
                                      : 'Révoquer l’invitation'
                                  }
                                  className="p-1.5 text-[#5A5766] hover:text-[#DC2626] cursor-pointer"
                                >
                                  <ShieldOff className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {previewMessageModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
              onClick={() => setPreviewMessageModal(null)}
            >
              <div
                className="w-full max-w-lg rounded-2xl border border-[#E6E3EE] bg-white p-5 shadow-2xl space-y-4"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[#111115]">
                      Message WhatsApp personnalisé — {previewMessageModal.guestName}
                    </h3>
                    <p className="text-[11px] text-[#5A5766]">
                      {previewMessageModal.phone
                        ? `Destinataire : ${previewMessageModal.phone}`
                        : 'Aucun numéro enregistré : WhatsApp ouvrira la sélection de contact.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewMessageModal(null)}
                    className="rounded-lg p-1.5 text-[#5A5766] hover:bg-[#F8F7FA] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="rounded-xl border border-[#D4E6DA] bg-[#ECE5DD] p-4">
                  <div className="rounded-xl bg-[#D9FDD3] px-4 py-3 text-xs text-[#111B21] whitespace-pre-wrap leading-relaxed shadow-sm">
                    {previewMessageModal.message}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(previewMessageModal.message);
                      setSuccess(`Message de « ${previewMessageModal.guestName} » copié.`);
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E6E3EE] bg-white px-3.5 py-2 text-xs font-medium hover:border-[#6B35C4] cursor-pointer whitespace-nowrap"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copier le message</span>
                  </button>
                  <WhatsAppShareButton
                    href={previewMessageModal.whatsappHref}
                    disabled={!previewMessageModal.message}
                    size="lg"
                    title="Envoyer sur WhatsApp"
                  />
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
