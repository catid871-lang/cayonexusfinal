import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  BookOpen,
  CalendarClock,
  CalendarDays,
  Copy,
  Edit3,
  Eye,
  ImagePlus,
  Mail,
  Music,
  Plus,
  Search,
  Shield,
  Table2,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  Wine,
  X,
} from 'lucide-react';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { useAuth } from '../hooks/useAuth';
import { useSupabaseRealtimeSync } from '../hooks/useSupabaseRealtimeSync';
import { formatDateFr } from '../lib/utils';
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
  validateEventImageFile,
  type ImageDimensionsCheck,
  type UploadedEventMediaResult,
} from '../services/mediaService';
import {
  assignStaffToEvent,
  createEvent,
  duplicateEvent,
  listDrinkOptions,
  listEventStaffAssignments,
  listEvents,
  listInvitationsByEvent,
  listOrganizations,
  listProgramItems,
  listPublicInvitationsByEvent,
  listSeatingTables,
  listStaffUsers,
  revokeStaffFromEvent,
  updateEvent,
} from '../services/studioService';
import {
  EVENT_STATUS_LABELS,
  EVENT_TYPE_LABELS,
  ROLE_LABELS,
  UserRole,
  type CayoEventRecord,
  type EventStaffRecord,
  type EventStatus,
  type EventType,
  type OrganizationRecord,
  type StaffUserProfile,
} from '../types/domain';

interface EventDetailsSnapshot {
  invitationsCount: number;
  confirmedCount: number;
  pendingCount: number;
  declinedCount: number;
  tablesCount: number;
  programCount: number;
  drinksCount: number;
  assignments: EventStaffRecord[];
  staffUsers: StaffUserProfile[];
}

function toLocalDateTimeInput(iso?: string): string {
  if (!iso) return '2026-11-02T19:00';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '2026-11-02T19:00';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const EventsPage: React.FC = () => {
  const { profile } = useAuth();
  const isSuperAdmin = profile?.role === UserRole.SUPER_ADMIN;

  const [events, setEvents] = useState<CayoEventRecord[]>([]);
  const [clients, setClients] = useState<OrganizationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | EventStatus>('all');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Création / Modification
  const [formMode, setFormMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [organizationId, setOrganizationId] = useState('');
  const [title, setTitle] = useState('');
  const [coupleNames, setCoupleNames] = useState('');
  const [eventType, setEventType] = useState<EventType>('WEDDING');
  const [eventDate, setEventDate] = useState('2026-11-02T19:00');
  const [eventStatus, setEventStatus] = useState<EventStatus>('draft');
  const [venueName, setVenueName] = useState('');
  const [venueCity, setVenueCity] = useState('Kinshasa');
  const [eventDateLabel, setEventDateLabel] = useState('');
  const [ceremonyTitle, setCeremonyTitle] = useState('');
  const [ceremonyVenue, setCeremonyVenue] = useState('');
  const [ceremonyTime, setCeremonyTime] = useState('');
  const [ceremonyAddress, setCeremonyAddress] = useState('');
  const [ceremonyMapsUrl, setCeremonyMapsUrl] = useState('');
  const [receptionTitle, setReceptionTitle] = useState('Soirée');
  const [receptionVenue, setReceptionVenue] = useState('');
  const [receptionTime, setReceptionTime] = useState('19h00');
  const [receptionAddress, setReceptionAddress] = useState('');
  const [receptionMapsUrl, setReceptionMapsUrl] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [coverPhoto, setCoverPhoto] = useState('');
  const [pendingCoverFile, setPendingCoverFile] = useState<File | null>(null);
  const [pendingCoverPreviewUrl, setPendingCoverPreviewUrl] = useState('');
  const [coverDimensionsInfo, setCoverDimensionsInfo] = useState<ImageDimensionsCheck | null>(null);
  const [removeCoverRequested, setRemoveCoverRequested] = useState(false);
  const [backgroundImagePath, setBackgroundImagePath] = useState('');
  const [pendingBackgroundFile, setPendingBackgroundFile] = useState<File | null>(null);
  const [pendingBackgroundPreviewUrl, setPendingBackgroundPreviewUrl] = useState('');
  const [removeBackgroundRequested, setRemoveBackgroundRequested] = useState(false);
  const [backgroundMusicPath, setBackgroundMusicPath] = useState('');
  const [backgroundMusicUrl, setBackgroundMusicUrl] = useState('');
  const [backgroundMusicTitle, setBackgroundMusicTitle] = useState('');
  const [pendingAudioFile, setPendingAudioFile] = useState<File | null>(null);
  const [pendingAudioPreviewUrl, setPendingAudioPreviewUrl] = useState('');
  const [resolvedAudioPreviewUrl, setResolvedAudioPreviewUrl] = useState('');
  const [removeAudioRequested, setRemoveAudioRequested] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [resolvedMediaUrls, setResolvedMediaUrls] = useState<Record<string, string>>({});
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingBackground, setUploadingBackground] = useState(false);
  const [saving, setSaving] = useState(false);

  // Duplication & Archivage
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [archiveConfirmEvent, setArchiveConfirmEvent] = useState<CayoEventRecord | null>(null);

  // Panneau Détails & Autorisations collaborateurs
  const [selectedEvent, setSelectedEvent] = useState<CayoEventRecord | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [details, setDetails] = useState<EventDetailsSnapshot | null>(null);
  const [selectedStaffUid, setSelectedStaffUid] = useState('');
  const [selectedAssignRole, setSelectedAssignRole] = useState<
    UserRole.EVENT_MANAGER | UserRole.GATEKEEPER
  >(UserRole.EVENT_MANAGER);
  const [savingCollaborator, setSavingCollaborator] = useState(false);

  useEffect(() => {
    return () => {
      if (pendingCoverPreviewUrl) {
        URL.revokeObjectURL(pendingCoverPreviewUrl);
      }
    };
  }, [pendingCoverPreviewUrl]);

  useEffect(() => {
    return () => {
      if (pendingBackgroundPreviewUrl) {
        URL.revokeObjectURL(pendingBackgroundPreviewUrl);
      }
    };
  }, [pendingBackgroundPreviewUrl]);

  useEffect(() => {
    return () => {
      if (pendingAudioPreviewUrl) {
        URL.revokeObjectURL(pendingAudioPreviewUrl);
      }
    };
  }, [pendingAudioPreviewUrl]);

  useEffect(() => {
    const refs = events
      .flatMap((ev) => [ev.coverPhoto, ev.backgroundImagePath, ev.galleryPhotos?.[0]])
      .filter(Boolean);
    if (refs.length === 0) return;

    let cancelled = false;
    void resolveEventMediaDisplayUrls(refs)
      .then((resolved) => {
        if (!cancelled && Object.keys(resolved).length > 0) {
          setResolvedMediaUrls((prev) => ({ ...prev, ...resolved }));
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [events]);

  const resolveMediaPreviewUrl = (rawRef?: string): string => {
    const trimmed = (rawRef ?? '').trim();
    if (!trimmed) return '';
    if (resolvedMediaUrls[trimmed]) return resolvedMediaUrls[trimmed];
    if (isLegacyCloudinaryUrl(trimmed)) return optimizeCloudinaryUrl(trimmed);
    return '';
  };

  const loadData = async (options?: { silent?: boolean }) => {
    if (!options?.silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const [evList, orgList] = await Promise.all([listEvents(), listOrganizations()]);
      setEvents(evList);
      setClients(orgList);
      if (orgList.length > 0 && !organizationId) {
        setOrganizationId(orgList[0].id);
      }
      if (selectedEvent) {
        const refreshed = evList.find((item) => item.id === selectedEvent.id) ?? null;
        setSelectedEvent(refreshed);
      }
    } catch (err) {
      if (!options?.silent) {
        setError(err instanceof Error ? err.message : 'Impossible de charger les événements.');
      }
    } finally {
      if (!options?.silent) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  useSupabaseRealtimeSync({
    channelKey: 'events-list',
    tables: [{ table: 'events' }, { table: 'invitations' }],
    onSync: () => loadData({ silent: true }),
  });

  const clearPendingCoverSelection = () => {
    setPendingCoverFile(null);
    setPendingCoverPreviewUrl('');
    setCoverDimensionsInfo(null);
  };

  const clearPendingBackgroundSelection = () => {
    setPendingBackgroundFile(null);
    setPendingBackgroundPreviewUrl('');
  };

  const clearPendingAudioSelection = () => {
    setPendingAudioFile(null);
    setPendingAudioPreviewUrl('');
  };

  const openCreateForm = () => {
    const defaultDateIso = '2026-11-02T19:00';
    setFormMode('create');
    setEditingEventId(null);
    setTitle('');
    setCoupleNames('');
    setEventType('WEDDING');
    setEventDate(defaultDateIso);
    setEventDateLabel(`Le ${formatDateFr(new Date(defaultDateIso).toISOString())}`);
    setEventStatus('draft');
    setVenueName('');
    setVenueCity('Kinshasa');
    setCeremonyTitle('');
    setCeremonyVenue('');
    setCeremonyTime('');
    setCeremonyAddress('');
    setCeremonyMapsUrl('');
    setReceptionTitle('Soirée');
    setReceptionVenue('');
    setReceptionTime('19h00');
    setReceptionAddress('');
    setReceptionMapsUrl('');
    setWhatsappNumber('');
    setCoverPhoto('');
    setRemoveCoverRequested(false);
    clearPendingCoverSelection();
    setBackgroundImagePath('');
    setRemoveBackgroundRequested(false);
    clearPendingBackgroundSelection();
    setBackgroundMusicPath('');
    setBackgroundMusicUrl('');
    setBackgroundMusicTitle('');
    setResolvedAudioPreviewUrl('');
    setRemoveAudioRequested(false);
    clearPendingAudioSelection();
    if (clients.length > 0 && !organizationId) {
      setOrganizationId(clients[0].id);
    }
  };

  const openEditForm = (ev: CayoEventRecord) => {
    const effectiveVenue = ev.receptionVenue || ev.venueName || '';
    const effectiveAddress = ev.receptionAddress || ev.venueAddress || '';
    setFormMode('edit');
    setEditingEventId(ev.id);
    setOrganizationId(ev.organizationId);
    setTitle(ev.title);
    setCoupleNames(ev.coupleNames || ev.title);
    setEventType(ev.eventType);
    setEventDate(toLocalDateTimeInput(ev.eventDate));
    setEventDateLabel(ev.eventDateLabel || `Le ${formatDateFr(ev.eventDate)}`);
    setEventStatus(ev.status);
    setVenueName(effectiveVenue);
    setVenueCity(ev.venueCity || '');
    setCeremonyTitle(ev.ceremonyTitle || '');
    setCeremonyVenue(ev.ceremonyVenue || '');
    setCeremonyTime(ev.ceremonyTime || '');
    setCeremonyAddress(ev.ceremonyAddress || '');
    setCeremonyMapsUrl(ev.ceremonyMapsUrl || '');
    setReceptionTitle(ev.receptionTitle || 'Soirée');
    setReceptionVenue(effectiveVenue);
    setReceptionTime(ev.receptionTime || ev.eventTimeLabel || '19h00');
    setReceptionAddress(effectiveAddress);
    setReceptionMapsUrl(ev.receptionMapsUrl || '');
    setWhatsappNumber(ev.whatsappNumber || '');
    setCoverPhoto(ev.coverPhoto || '');
    setRemoveCoverRequested(false);
    clearPendingCoverSelection();
    setBackgroundImagePath(ev.backgroundImagePath || '');
    setRemoveBackgroundRequested(false);
    clearPendingBackgroundSelection();
    setBackgroundMusicPath(ev.backgroundMusicPath || '');
    setBackgroundMusicUrl(ev.backgroundMusicUrl || '');
    setBackgroundMusicTitle(ev.backgroundMusicTitle || '');
    setResolvedAudioPreviewUrl(ev.backgroundMusicUrl || '');
    setRemoveAudioRequested(false);
    clearPendingAudioSelection();
    if (ev.backgroundMusicPath && !ev.backgroundMusicUrl) {
      void resolveEventAudioDisplayUrl(ev.backgroundMusicPath, undefined, ev.id)
        .then((url) => {
          if (url) setResolvedAudioPreviewUrl(url);
        })
        .catch(() => undefined);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCoverPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingCover(true);
    try {
      await validateEventImageFile(file);
      const dimsCheck = await inspectCoverImageDimensions(file);
      const localPreview = URL.createObjectURL(file);
      setPendingCoverFile(file);
      setPendingCoverPreviewUrl(localPreview);
      setCoverDimensionsInfo(dimsCheck);
      setRemoveCoverRequested(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image invalide.');
    } finally {
      setUploadingCover(false);
      e.target.value = '';
    }
  };

  const handleRemoveCoverSelection = () => {
    if (pendingCoverFile) {
      clearPendingCoverSelection();
      return;
    }
    setCoverPhoto('');
    setRemoveCoverRequested(true);
  };

  const handleBackgroundPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingBackground(true);
    try {
      await validateEventImageFile(file);
      const localPreview = URL.createObjectURL(file);
      setPendingBackgroundFile(file);
      setPendingBackgroundPreviewUrl(localPreview);
      setRemoveBackgroundRequested(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image d’arrière-plan invalide.');
    } finally {
      setUploadingBackground(false);
      e.target.value = '';
    }
  };

  const handleRemoveBackgroundSelection = () => {
    if (pendingBackgroundFile) {
      clearPendingBackgroundSelection();
      return;
    }
    setBackgroundImagePath('');
    setRemoveBackgroundRequested(true);
  };

  const handleAudioFileSelection = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingAudio(true);
    try {
      validateAudioFileBeforeUpload(file);
      const localPreview = URL.createObjectURL(file);
      setPendingAudioFile(file);
      setPendingAudioPreviewUrl(localPreview);
      setRemoveAudioRequested(false);
      if (!backgroundMusicTitle.trim()) {
        const cleanTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        if (cleanTitle) setBackgroundMusicTitle(cleanTitle.slice(0, 120));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fichier audio invalide.');
    } finally {
      setUploadingAudio(false);
      e.target.value = '';
    }
  };

  const handleRemoveAudioSelection = () => {
    if (pendingAudioFile) {
      clearPendingAudioSelection();
      return;
    }
    setBackgroundMusicPath('');
    setBackgroundMusicUrl('');
    setBackgroundMusicTitle('');
    setResolvedAudioPreviewUrl('');
    setRemoveAudioRequested(true);
  };

  const loadEventDetails = async (ev: CayoEventRecord) => {
    setSelectedEvent(ev);
    setDetailsLoading(true);
    try {
      const [invList, pubList, tablesList, progList, drinksList, assignList, staffList] =
        await Promise.all([
          listInvitationsByEvent(ev.id).catch(() => []),
          listPublicInvitationsByEvent(ev.id).catch(() => []),
          listSeatingTables(ev.id).catch(() => []),
          listProgramItems(ev.id).catch(() => []),
          listDrinkOptions(ev.id).catch(() => []),
          listEventStaffAssignments(isSuperAdmin ? ev.id : undefined),
          isSuperAdmin ? listStaffUsers() : Promise.resolve([] as StaffUserProfile[]),
        ]);

      const pubById = new Map(pubList.map((p) => [p.invitationId, p.rsvpStatus]));
      let confirmedCount = 0;
      let declinedCount = 0;
      let pendingCount = 0;
      invList.forEach((inv) => {
        const eff = pubById.get(inv.id) ?? inv.rsvpStatus;
        if (eff === 'confirmed') confirmedCount += 1;
        else if (eff === 'declined') declinedCount += 1;
        else pendingCount += 1;
      });

      const eventAssignments = assignList.filter((a) => a.eventId === ev.id);
      const assignableStaff = staffList.filter(
        (u) => u.status === 'active' && u.role !== UserRole.SUPER_ADMIN,
      );
      if (assignableStaff.length > 0 && !selectedStaffUid) {
        setSelectedStaffUid(assignableStaff[0].uid);
      }

      setDetails({
        invitationsCount: invList.length,
        confirmedCount,
        pendingCount,
        declinedCount,
        tablesCount: tablesList.length,
        programCount: progList.length,
        drinksCount: drinksList.length,
        assignments: eventAssignments,
        staffUsers: staffList,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Impossible de charger les détails de l’événement.',
      );
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const effectiveVenueName = (receptionVenue || venueName).trim();
    const effectiveAddress = receptionAddress.trim();

    if (title.trim().length < 3 || effectiveVenueName.length < 2) {
      setError('Veuillez saisir un titre et une salle / un lieu principal valides.');
      return;
    }

    if (
      (ceremonyMapsUrl.trim() && !ceremonyMapsUrl.trim().startsWith('https://')) ||
      (receptionMapsUrl.trim() && !receptionMapsUrl.trim().startsWith('https://'))
    ) {
      setError('Les liens Google Maps doivent impérativement commencer par https://');
      return;
    }

    const trimmedMusicUrl = backgroundMusicUrl.trim();
    if (trimmedMusicUrl && !sanitizeEventMusicUrl(trimmedMusicUrl)) {
      setError('Le lien audio de fond doit commencer par https:// et pointer vers un hôte public valide.');
      return;
    }

    setSaving(true);
    try {
      if (formMode === 'create') {
        if (!organizationId) {
          setError('Veuillez d’abord sélectionner ou créer un client dans le module Clients.');
          setSaving(false);
          return;
        }
        const created = await createEvent({
          organizationId,
          title,
          coupleNames: coupleNames.trim() || title,
          eventType,
          eventDateIso: new Date(eventDate).toISOString(),
          eventDateLabel: eventDateLabel.trim(),
          venueName: effectiveVenueName,
          venueAddress: effectiveAddress,
          venueCity,
          ceremonyTitle: ceremonyTitle.trim(),
          ceremonyVenue: ceremonyVenue.trim(),
          ceremonyTime: ceremonyTime.trim(),
          ceremonyAddress: ceremonyAddress.trim(),
          ceremonyMapsUrl,
          receptionTitle: receptionTitle.trim() || 'Soirée',
          receptionVenue: effectiveVenueName,
          receptionTime: receptionTime.trim() || '19h00',
          receptionAddress: effectiveAddress,
          receptionMapsUrl,
          whatsappNumber,
          coverPhoto: '',
        });

        const uploadItems: Array<{ category: 'cover' | 'background'; file: File }> = [];
        if (pendingCoverFile) {
          uploadItems.push({ category: 'cover', file: pendingCoverFile });
        }
        if (pendingBackgroundFile) {
          uploadItems.push({ category: 'background', file: pendingBackgroundFile });
        }

        if (uploadItems.length > 0) {
          try {
            const uploadedCoverRef: { current: UploadedEventMediaResult | null } = { current: null };
            await executeEventMediaOperation({
              eventId: created.id,
              uploadItems,
              uploadFile: async (item) => {
                const res = await uploadEventMediaFile({
                  file: item.file,
                  eventId: created.id,
                  category: item.category,
                });
                if (item.category === 'cover') {
                  uploadedCoverRef.current = res;
                }
                return res;
              },
              persist: async (uploaded) => {
                const uploadedCover = uploaded.find((u) => u.item.category === 'cover')?.path;
                const uploadedBackground = uploaded.find(
                  (u) => u.item.category === 'background',
                )?.path;
                const coverMeta = uploadedCoverRef.current;
                await updateEvent(created.id, {
                  ...(uploadedCover ? { coverPhoto: uploadedCover } : {}),
                  ...(coverMeta?.publicCoverUrl
                    ? { coverImageUrl: coverMeta.publicCoverUrl }
                    : {}),
                  ...(coverMeta?.coverVersion
                    ? { coverVersion: coverMeta.coverVersion }
                    : {}),
                  ...(uploadedBackground ? { backgroundImagePath: uploadedBackground } : {}),
                });
                return true;
              },
              removePaths: deleteEventMediaPaths,
            });
            setSuccess(
              `Événement « ${created.title} » et ses images (Supabase Storage) créés avec succès.`,
            );
          } catch (mediaErr) {
            setFormMode('closed');
            setEditingEventId(null);
            clearPendingCoverSelection();
            clearPendingBackgroundSelection();
            await loadData();
            const msg =
              mediaErr instanceof EventMediaOperationError
                ? mediaErr.message
                : 'Échec de l’envoi des images.';
            setError(
              `L’événement « ${created.title} » a été créé, mais les images n’ont pas pu être enregistrées : ${msg}`,
            );
            return;
          }
          } else {
            setSuccess(`Événement « ${created.title} » créé avec succès.`);
          }

        if (pendingAudioFile) {
          try {
            await executeEventAudioOperation({
              eventId: created.id,
              file: pendingAudioFile,
              persist: async (uploadedAudio) => {
                await updateEvent(created.id, {
                  backgroundMusicPath: uploadedAudio?.path ?? '',
                  backgroundMusicUrl: uploadedAudio?.publicAudioUrl || sanitizeEventMusicUrl(trimmedMusicUrl),
                  backgroundMusicTitle: backgroundMusicTitle.trim(),
                });
                return true;
              },
            });
          } catch (audioErr) {
            const audioMsg =
              audioErr instanceof Error ? audioErr.message : 'Échec de l’envoi de la musique.';
            setError(
              `Événement « ${created.title} » créé, mais la musique de fond n’a pas pu être enregistrée : ${audioMsg}`,
            );
          }
        } else if (trimmedMusicUrl || backgroundMusicTitle.trim()) {
          await updateEvent(created.id, {
            backgroundMusicUrl: sanitizeEventMusicUrl(trimmedMusicUrl),
            backgroundMusicTitle: backgroundMusicTitle.trim(),
          });
        }
      } else if (formMode === 'edit' && editingEventId) {
        const existingEvent = events.find((ev) => ev.id === editingEventId);
        const previousCover = existingEvent?.coverPhoto ?? '';
        const previousBackground = existingEvent?.backgroundImagePath ?? '';
        const previousAudio = existingEvent?.backgroundMusicPath ?? '';

        const uploadItems: Array<{ category: 'cover' | 'background'; file: File }> = [];
        if (pendingCoverFile) {
          uploadItems.push({ category: 'cover', file: pendingCoverFile });
        }
        if (pendingBackgroundFile) {
          uploadItems.push({ category: 'background', file: pendingBackgroundFile });
        }

        const oldStorageToDelete: string[] = [];
        if (
          (pendingCoverFile || removeCoverRequested) &&
          isEventMediaStoragePathForEvent(previousCover, editingEventId)
        ) {
          oldStorageToDelete.push(previousCover);
        }
        if (
          (pendingBackgroundFile || removeBackgroundRequested) &&
          isEventMediaStoragePathForEvent(previousBackground, editingEventId)
        ) {
          oldStorageToDelete.push(previousBackground);
        }

        const baseUpdatePayload = {
          title,
          coupleNames: coupleNames.trim() || title,
          eventType,
          eventDate: new Date(eventDate).toISOString(),
          eventDateLabel: eventDateLabel.trim(),
          eventTimeLabel: receptionTime.trim() || '19h00',
          status: eventStatus,
          venueName: effectiveVenueName,
          venueAddress: effectiveAddress,
          venueCity,
          ceremonyTitle: ceremonyTitle.trim(),
          ceremonyVenue: ceremonyVenue.trim(),
          ceremonyTime: ceremonyTime.trim(),
          ceremonyAddress: ceremonyAddress.trim(),
          ceremonyMapsUrl,
          receptionTitle: receptionTitle.trim() || 'Soirée',
          receptionVenue: effectiveVenueName,
          receptionTime: receptionTime.trim() || '19h00',
          receptionAddress: effectiveAddress,
          receptionMapsUrl,
          whatsappNumber,
        };

        if (
          uploadItems.length > 0 ||
          oldStorageToDelete.length > 0 ||
          removeCoverRequested ||
          removeBackgroundRequested
        ) {
          const uploadedCoverRef: { current: UploadedEventMediaResult | null } = { current: null };
          const opResult = await executeEventMediaOperation({
            eventId: editingEventId,
            uploadItems,
            uploadFile: async (item) => {
              const res = await uploadEventMediaFile({
                file: item.file,
                eventId: editingEventId,
                category: item.category,
              });
              if (item.category === 'cover') {
                uploadedCoverRef.current = res;
              }
              return res;
            },
            persist: async (uploaded) => {
              const uploadedCover = uploaded.find((u) => u.item.category === 'cover')?.path;
              const uploadedBackground = uploaded.find(
                (u) => u.item.category === 'background',
              )?.path;

              const nextCover = uploadedCover ?? (removeCoverRequested ? '' : coverPhoto);
              const nextBackground =
                uploadedBackground ?? (removeBackgroundRequested ? '' : backgroundImagePath);
              const coverMeta = uploadedCoverRef.current;

              await updateEvent(editingEventId, {
                ...baseUpdatePayload,
                coverPhoto: nextCover,
                ...(coverMeta?.publicCoverUrl
                  ? { coverImageUrl: coverMeta.publicCoverUrl }
                  : {}),
                ...(coverMeta?.coverVersion
                  ? { coverVersion: coverMeta.coverVersion }
                  : removeCoverRequested
                    ? { coverVersion: String(Date.now()) }
                    : {}),
                backgroundImagePath: nextBackground,
              });
              return true;
            },
            pathsToDeleteAfterPersist: oldStorageToDelete,
            removePaths: deleteEventMediaPaths,
          });
          if (opResult.failedOldCleanup.length > 0) {
            setError(
              `Événement enregistré, mais l’ancienne image Storage n’a pas pu être supprimée (${opResult.failedOldCleanup.map((f) => f.path).join(', ')}).`,
            );
          }
        } else {
          await updateEvent(editingEventId, {
            ...baseUpdatePayload,
            coverPhoto,
            backgroundImagePath,
          });
        }

        const oldAudioToDelete =
          (pendingAudioFile || removeAudioRequested) &&
          isEventAudioStoragePathForEvent(previousAudio, editingEventId)
            ? [previousAudio]
            : [];

        if (pendingAudioFile || oldAudioToDelete.length > 0 || removeAudioRequested) {
          await executeEventAudioOperation({
            eventId: editingEventId,
            file: pendingAudioFile,
            persist: async (uploadedAudio) => {
              const nextAudioPath = uploadedAudio?.path ?? (removeAudioRequested ? '' : backgroundMusicPath);
              const nextAudioUrl =
                uploadedAudio?.publicAudioUrl ||
                (removeAudioRequested ? '' : sanitizeEventMusicUrl(trimmedMusicUrl));
              const nextAudioTitle = removeAudioRequested ? '' : backgroundMusicTitle.trim();
              await updateEvent(editingEventId, {
                backgroundMusicPath: nextAudioPath,
                backgroundMusicUrl: nextAudioUrl,
                backgroundMusicTitle: nextAudioTitle,
              });
              return true;
            },
            pathsToDeleteAfterPersist: oldAudioToDelete,
          });
        } else {
          await updateEvent(editingEventId, {
            backgroundMusicPath,
            backgroundMusicUrl: sanitizeEventMusicUrl(trimmedMusicUrl),
            backgroundMusicTitle: backgroundMusicTitle.trim(),
          });
        }

        setSuccess(`Événement « ${title} » mis à jour et synchronisé.`);
      }

      setFormMode('closed');
      setEditingEventId(null);
      setRemoveCoverRequested(false);
      setRemoveBackgroundRequested(false);
      setRemoveAudioRequested(false);
      clearPendingCoverSelection();
      clearPendingBackgroundSelection();
      clearPendingAudioSelection();
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’enregistrement.');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (ev: CayoEventRecord) => {
    setError(null);
    setSuccess(null);
    setDuplicatingId(ev.id);
    try {
      const copy = await duplicateEvent(ev.id);
      setSuccess(
        `Événement dupliqué : « ${copy.title} » (brouillon créé avec ses configurations ; le programme et les boissons ne sont pas encore inclus à cette étape).`,
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de dupliquer cet événement.');
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleArchiveConfirmed = async (ev: CayoEventRecord) => {
    setError(null);
    setSuccess(null);
    try {
      await updateEvent(ev.id, { status: 'archived' });
      setArchiveConfirmEvent(null);
      setSuccess(`Événement « ${ev.title} » archivé.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’archiver cet événement.');
    }
  };

  const handleStatusChange = async (ev: CayoEventRecord, nextStatus: EventStatus) => {
    if (nextStatus === 'archived') {
      setArchiveConfirmEvent(ev);
      return;
    }
    setError(null);
    setSuccess(null);
    try {
      await updateEvent(ev.id, { status: nextStatus });
      setSuccess(`Statut de « ${ev.title} » mis à jour : ${EVENT_STATUS_LABELS[nextStatus]}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de mise à jour du statut.');
    }
  };

  const handleAssignCollaborator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvent || !selectedStaffUid || !isSuperAdmin) return;
    setSavingCollaborator(true);
    setError(null);
    setSuccess(null);
    try {
      await assignStaffToEvent({
        eventId: selectedEvent.id,
        userUid: selectedStaffUid,
        assignedRole: selectedAssignRole,
      });
      setSuccess('Collaborateur affecté à l’événement avec succès.');
      await loadData();
      await loadEventDetails(selectedEvent);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’affectation.');
    } finally {
      setSavingCollaborator(false);
    }
  };

  const handleRevokeCollaborator = async (userUid: string) => {
    if (!selectedEvent || !isSuperAdmin) return;
    setSavingCollaborator(true);
    setError(null);
    setSuccess(null);
    try {
      await revokeStaffFromEvent(selectedEvent.id, userUid);
      setSuccess('Autorisation collaborateur révoquée sur cet événement.');
      await loadData();
      await loadEventDetails(selectedEvent);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la révocation.');
    } finally {
      setSavingCollaborator(false);
    }
  };

  const orgMap = new Map(clients.map((c) => [c.id, c.name]));

  const filtered = events.filter((ev) => {
    if (statusFilter !== 'all' && ev.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      ev.title.toLowerCase().includes(q) ||
      ev.venueName.toLowerCase().includes(q) ||
      (ev.venueCity ?? '').toLowerCase().includes(q)
    );
  });

  const assignableStaff = (details?.staffUsers ?? []).filter(
    (u) => u.status === 'active' && u.role !== UserRole.SUPER_ADMIN,
  );
  const staffMap = new Map((details?.staffUsers ?? []).map((u) => [u.uid, u]));

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-[#E6E3EE] bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#6B35C4]">
            <CalendarDays className="h-4 w-4" />
            <span>Pilotage des réceptions</span>
          </div>
          <h2 className="mt-1 text-xl font-semibold text-[#111115]">Événements</h2>
          <p className="mt-1 text-xs text-[#5A5766]">
            Créez, modifiez, dupliquez, archivez et pilotez les autorisations de chaque réception.
          </p>
        </div>

        <button
          type="button"
          onClick={() => (formMode === 'closed' ? openCreateForm() : setFormMode('closed'))}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#6B35C4] px-4 py-2 text-xs font-medium text-white hover:bg-[#5828A8] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {formMode === 'closed' ? (
            <Plus className="h-3.5 w-3.5" />
          ) : (
            <X className="h-3.5 w-3.5" />
          )}
          <span>{formMode === 'closed' ? 'Nouvel événement' : 'Fermer'}</span>
        </button>
      </section>

      {error && <FeedbackBanner variant="error" message={error} onDismiss={() => setError(null)} />}
      {success && (
        <FeedbackBanner variant="success" message={success} onDismiss={() => setSuccess(null)} />
      )}

      {archiveConfirmEvent && (
        <section className="rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-[#7F1D1D]">
            <p className="font-semibold">
              Confirmer l’archivage de « {archiveConfirmEvent.title} » ?
            </p>
            <p className="mt-0.5">
              Un événement archivé reste consultable dans vos archives sans être modifiable par défaut.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setArchiveConfirmEvent(null)}
              className="min-h-[36px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs font-medium text-[#111115] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={() => void handleArchiveConfirmed(archiveConfirmEvent)}
              className="min-h-[36px] rounded-lg bg-[#DC2626] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#B91C1C] cursor-pointer"
            >
              Confirmer l’archivage
            </button>
          </div>
        </section>
      )}

      {formMode !== 'closed' && (
        <section className="rounded-xl border border-[#E6E3EE] bg-white p-6">
          <h3 className="text-sm font-semibold text-[#111115] mb-4">
            {formMode === 'create'
              ? 'Créer un nouvel événement client'
              : `Modifier l’événement : ${title}`}
          </h3>

          {formMode === 'create' && clients.length === 0 ? (
            <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-[#5A5766]">
                Vous devez d’abord créer une fiche client (couple, entreprise ou institution)
                avant d’y rattacher un événement.
              </p>
              <Link
                to="/clients"
                className="inline-flex min-h-[38px] items-center justify-center rounded-lg bg-[#6B35C4] px-4 py-2 text-xs font-medium text-white whitespace-nowrap"
              >
                Créer un client
              </Link>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmitForm(e)} className="space-y-6">
              {/* Bloc 1 : Identité & Couverture */}
              <div className="space-y-4">
                <div className="border-b border-[#E6E3EE] pb-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#6B35C4]">
                    1. Identité, Noms &amp; Couverture
                  </p>
                  <p className="text-[11px] text-[#5A5766] mt-0.5">
                    Ces informations alimentent l’écran d’ouverture, la signature et la carte finale « Merci ».
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#111115] mb-1">
                      Client rattaché *
                    </label>
                    {formMode === 'create' ? (
                      <select
                        value={organizationId}
                        onChange={(e) => setOrganizationId(e.target.value)}
                        className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-2 text-sm"
                      >
                        {clients.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.contactName})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        disabled
                        value={orgMap.get(organizationId) ?? 'Client agence'}
                        className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] px-3 py-2 text-sm text-[#5A5766]"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#111115] mb-1">
                      Type d’événement *
                    </label>
                    <select
                      value={eventType}
                      onChange={(e) => setEventType(e.target.value as EventType)}
                      className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-2 text-sm"
                    >
                      <option value="WEDDING">Mariage</option>
                      <option value="GALA">Gala</option>
                      <option value="CORPORATE">Entreprise</option>
                      <option value="BIRTHDAY">Anniversaire</option>
                      <option value="OTHER">Réception privée</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#111115] mb-1">
                      Titre interne (gestion studio) *
                    </label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="ex. Mariage Bénédicte & Henock"
                      className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm focus:outline-none focus:border-[#6B35C4]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#111115] mb-1">
                      Noms affichés sur l’invitation
                    </label>
                    <input
                      type="text"
                      value={coupleNames}
                      onChange={(e) => setCoupleNames(e.target.value)}
                      placeholder="ex. Bénédicte MBUYI & Henock KALONJI"
                      className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm focus:outline-none focus:border-[#6B35C4]"
                    />
                    <p className="mt-1 text-[11px] text-[#757184]">
                      Format recommandé : Prénom NOM &amp; Prénom NOM (séparés en escalier sur la couverture).
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#111115] mb-1">
                      Date et heure (calendrier) *
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={eventDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEventDate(val);
                        if (val) {
                          const parsed = new Date(val);
                          if (!Number.isNaN(parsed.getTime())) {
                            setEventDateLabel(`Le ${formatDateFr(parsed.toISOString())}`);
                          }
                        }
                      }}
                      className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#111115] mb-1">
                      Date affichée sur l’invitation
                    </label>
                    <input
                      type="text"
                      value={eventDateLabel}
                      onChange={(e) => setEventDateLabel(e.target.value)}
                      placeholder="ex. Le 02 Août 2026"
                      className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm focus:outline-none focus:border-[#6B35C4]"
                    />
                    <p className="mt-1 text-[11px] text-[#757184]">
                      Affichée en bas de la couverture et sur la carte finale « Merci ».
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#111115] mb-1">
                      Numéro WhatsApp protocole (bouton flottant)
                    </label>
                    <input
                      type="text"
                      value={whatsappNumber}
                      onChange={(e) => setWhatsappNumber(e.target.value)}
                      placeholder="+243 81 000 0000"
                      className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm"
                    />
                  </div>

                  {formMode === 'edit' && (
                    <div>
                      <label className="block text-xs font-medium text-[#111115] mb-1">
                        Statut de l’événement
                      </label>
                      <select
                        value={eventStatus}
                        onChange={(e) => setEventStatus(e.target.value as EventStatus)}
                        className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-2 text-sm"
                      >
                        <option value="draft">Brouillon</option>
                        <option value="published">Publié</option>
                        <option value="completed">Terminé</option>
                        <option value="archived">Archivé</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {/* Bloc 2 : Contenu affiché sur le bloc « Soirée » */}
              <div className="space-y-4">
                <div className="border-b border-[#E6E3EE] pb-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#6B35C4]">
                    2. Programme « Soirée » &amp; Localisation (Section 3)
                  </p>
                  <p className="text-[11px] text-[#5A5766] mt-0.5">
                    Correspond directement aux lignes Heure, Adresse et Référence affichées sur l’invitation.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-3 rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-4">
                    <p className="text-xs font-semibold text-[#111115]">
                      Intitulé, Heure &amp; Adresse principale
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                          Grand titre script
                        </label>
                        <input
                          type="text"
                          value={receptionTitle}
                          onChange={(e) => setReceptionTitle(e.target.value)}
                          placeholder="Soirée"
                          className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                          Sous-titre (opt.)
                        </label>
                        <input
                          type="text"
                          value={ceremonyTitle}
                          onChange={(e) => setCeremonyTitle(e.target.value)}
                          placeholder="ex. Coutumière"
                          className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                          Heure · *
                        </label>
                        <input
                          type="text"
                          value={receptionTime}
                          onChange={(e) => setReceptionTime(e.target.value)}
                          placeholder="19H00"
                          className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1.5 text-xs tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div className="col-span-2">
                        <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                          Salle / Lieu (« Adresse : ») *
                        </label>
                        <input
                          type="text"
                          required
                          value={receptionVenue || venueName}
                          onChange={(e) => {
                            setReceptionVenue(e.target.value);
                            setVenueName(e.target.value);
                          }}
                          placeholder="ex. Chapiteau de rêve Aqua Splash"
                          className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                          Ville
                        </label>
                        <input
                          type="text"
                          value={venueCity}
                          onChange={(e) => setVenueCity(e.target.value)}
                          placeholder="Kinshasa"
                          className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                        Adresse détaillée (affichée sous le nom de la salle)
                      </label>
                      <input
                        type="text"
                        value={receptionAddress}
                        onChange={(e) => setReceptionAddress(e.target.value)}
                        placeholder="ex. 14e rue Limete poids lourd"
                        className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                        Lien Google Maps (optionnel)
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
                      Repère « Référence : » &amp; Cérémonie préalable (optionnel)
                    </p>
                    <div>
                      <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                        Repère affiché dans « Référence : »
                      </label>
                      <input
                        type="text"
                        value={ceremonyVenue}
                        onChange={(e) => setCeremonyVenue(e.target.value)}
                        placeholder="ex. Dans l’enceinte de Aqua Splash"
                        className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div className="col-span-2">
                        <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                          Précision complémentaire (optionnel)
                        </label>
                        <input
                          type="text"
                          value={ceremonyAddress}
                          onChange={(e) => setCeremonyAddress(e.target.value)}
                          placeholder="ex. Entrée principale / Paroisse"
                          className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                          Heure avant soirée
                        </label>
                        <input
                          type="text"
                          value={ceremonyTime}
                          onChange={(e) => setCeremonyTime(e.target.value)}
                          placeholder="ex. 10h00"
                          className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1.5 text-xs tabular-nums"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[#5A5766] mb-1">
                        Lien Google Maps secondaire (optionnel)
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
              </div>

              {/* Bloc 3 : Médias d'ouverture & Musique */}
              <div className="space-y-4">
                <div className="border-b border-[#E6E3EE] pb-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#6B35C4]">
                    3. Visuels d’ouverture, Fond fixe &amp; Musique
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

              {(() => {
                const formCoverPreviewUrl =
                  pendingCoverPreviewUrl || resolveMediaPreviewUrl(coverPhoto);
                const hasCoverSelection = Boolean(pendingCoverFile || coverPhoto);
                return (
                  <div className="md:col-span-2 rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="h-16 w-14 shrink-0 rounded-t-full rounded-b-lg overflow-hidden border border-[#E6E3EE] bg-white flex items-center justify-center">
                        {formCoverPreviewUrl ? (
                          <img
                            src={formCoverPreviewUrl}
                            alt="Photo du héros"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover object-[50%_20%]"
                          />
                        ) : (
                          <ImagePlus className="h-5 w-5 text-[#8E899B]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#111115]">
                          Photo de couverture (écran d’ouverture &amp; aperçu WhatsApp)
                        </p>
                        <p className="text-[11px] text-[#5A5766]">
                          {pendingCoverFile
                            ? `Prête à être envoyée dans Supabase Storage (${pendingCoverFile.name}).`
                            : coverPhoto
                              ? 'Enregistrée dans Supabase Storage et synchronisée vers l’invitation.'
                              : 'Uploadée dans Supabase Storage (recommandé : au moins 1200 × 630 px, max 10 Mo).'}
                        </p>
                        {coverDimensionsInfo && (
                          <p
                            className={`mt-1 text-[11px] font-medium ${
                              coverDimensionsInfo.meetsOgMinimum
                                ? 'text-[#15803D]'
                                : 'text-[#B45309]'
                            }`}
                          >
                            {coverDimensionsInfo.meetsOgMinimum
                              ? `Résolution vérifiée : ${coverDimensionsInfo.width} × ${coverDimensionsInfo.height} px (grand aperçu WhatsApp).`
                              : coverDimensionsInfo.warning}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <label
                        className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs font-medium text-[#111115] hover:border-[#6B35C4] ${
                          uploadingCover || saving ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
                        }`}
                      >
                        <ImagePlus className="h-3.5 w-3.5 text-[#6B35C4]" />
                        <span>
                          {uploadingCover
                            ? 'Vérification...'
                            : hasCoverSelection
                              ? 'Changer'
                              : 'Choisir photo'}
                        </span>
                        <input
                          type="file"
                          accept={ALLOWED_IMAGE_INPUT_ACCEPT}
                          disabled={uploadingCover || saving}
                          onChange={(e) => void handleCoverPhotoUpload(e)}
                          className="sr-only"
                        />
                      </label>
                      {hasCoverSelection && (
                        <button
                          type="button"
                          disabled={uploadingCover || saving}
                          onClick={handleRemoveCoverSelection}
                          aria-label="Retirer la photo du héros"
                          className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1.5 text-xs text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

              {(() => {
                const formBackgroundPreviewUrl =
                  pendingBackgroundPreviewUrl || resolveMediaPreviewUrl(backgroundImagePath);
                const hasBackgroundSelection = Boolean(
                  pendingBackgroundFile || backgroundImagePath,
                );
                return (
                  <div className="md:col-span-2 rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="h-14 w-20 shrink-0 rounded-lg overflow-hidden border border-[#E6E3EE] bg-white flex items-center justify-center">
                        {formBackgroundPreviewUrl ? (
                          <img
                            src={formBackgroundPreviewUrl}
                            alt="Arrière-plan fixe"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover object-center"
                          />
                        ) : (
                          <ImagePlus className="h-5 w-5 text-[#8E899B]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#111115]">
                          Arrière-plan fixe (immobile derrière les cartes)
                        </p>
                        <p className="text-[11px] text-[#5A5766]">
                          {pendingBackgroundFile
                            ? `Prête à être envoyée dans Supabase Storage (${pendingBackgroundFile.name}).`
                            : backgroundImagePath
                              ? 'Enregistrée dans Supabase Storage — reste fixe derrière les cartes.'
                              : 'Optionnel : image statique pleine page qui ne bouge pas au défilement (JPEG, PNG, WebP, GIF · max 10 Mo).'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <label
                        className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs font-medium text-[#111115] hover:border-[#6B35C4] ${
                          uploadingBackground || saving
                            ? 'opacity-60 pointer-events-none'
                            : 'cursor-pointer'
                        }`}
                      >
                        <ImagePlus className="h-3.5 w-3.5 text-[#6B35C4]" />
                        <span>
                          {uploadingBackground
                            ? 'Vérification...'
                            : hasBackgroundSelection
                              ? 'Changer'
                              : 'Choisir arrière-plan'}
                        </span>
                        <input
                          type="file"
                          accept={ALLOWED_IMAGE_INPUT_ACCEPT}
                          disabled={uploadingBackground || saving}
                          onChange={(e) => void handleBackgroundPhotoUpload(e)}
                          className="sr-only"
                        />
                      </label>
                      {hasBackgroundSelection && (
                        <button
                          type="button"
                          disabled={uploadingBackground || saving}
                          onClick={handleRemoveBackgroundSelection}
                          aria-label="Retirer la photo d’arrière-plan fixe"
                          className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1.5 text-xs text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

              {(() => {
                const audioPreviewSrc =
                  pendingAudioPreviewUrl ||
                  sanitizeEventMusicUrl(backgroundMusicUrl) ||
                  resolvedAudioPreviewUrl;
                const hasAudioSelection = Boolean(
                  pendingAudioFile || backgroundMusicPath || backgroundMusicUrl.trim(),
                );
                return (
                  <div className="md:col-span-2 rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="h-12 w-12 shrink-0 rounded-lg border border-[#E6E3EE] bg-white flex items-center justify-center">
                          <Music
                            className={`h-5 w-5 ${
                              hasAudioSelection ? 'text-[#6B35C4]' : 'text-[#8E899B]'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#111115]">
                            Musique de fond de l’invitation (optionnel)
                          </p>
                          <p className="text-[11px] text-[#5A5766]">
                            {pendingAudioFile
                              ? `Prête à être envoyée (${pendingAudioFile.name}).`
                              : hasAudioSelection
                                ? 'Active — joue uniquement pendant la lecture de l’invitation publique.'
                                : 'Facultatif : choisissez un fichier audio (MP3, M4A, WAV, OGG · max 15 Mo) ou un lien HTTPS.'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <label
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs font-medium text-[#111115] hover:border-[#6B35C4] ${
                            uploadingAudio || saving
                              ? 'opacity-60 pointer-events-none'
                              : 'cursor-pointer'
                          }`}
                        >
                          <Music className="h-3.5 w-3.5 text-[#6B35C4]" />
                          <span>
                            {uploadingAudio
                              ? 'Vérification...'
                              : hasAudioSelection
                                ? 'Changer'
                                : 'Choisir audio'}
                          </span>
                          <input
                            type="file"
                            accept={ALLOWED_AUDIO_INPUT_ACCEPT}
                            disabled={uploadingAudio || saving}
                            onChange={handleAudioFileSelection}
                            className="sr-only"
                          />
                        </label>
                        {hasAudioSelection && (
                          <button
                            type="button"
                            disabled={uploadingAudio || saving}
                            onClick={handleRemoveAudioSelection}
                            aria-label="Retirer la musique de fond"
                            className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1.5 text-xs text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer disabled:opacity-50"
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
                          onChange={(e) => {
                            setBackgroundMusicUrl(e.target.value);
                            setRemoveAudioRequested(false);
                          }}
                          placeholder="https://exemple.com/musique.mp3"
                          className="w-full min-h-[36px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs"
                        />
                      </div>
                    </div>

                    {audioPreviewSrc && (
                      <audio
                        controls
                        preload="metadata"
                        src={audioPreviewSrc}
                        onError={() => {
                          if (!pendingAudioFile && editingEventId && backgroundMusicPath) {
                            void resolveEventAudioDisplayUrl(
                              backgroundMusicPath,
                              null,
                              editingEventId,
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
                );
              })()}

                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-[#E6E3EE]">
                <button
                  type="button"
                  onClick={() => {
                    setFormMode('closed');
                    setEditingEventId(null);
                  }}
                  className="min-h-[40px] rounded-lg border border-[#E6E3EE] bg-white px-4 py-2 text-xs font-medium text-[#111115] cursor-pointer whitespace-nowrap"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[40px] rounded-lg bg-[#6B35C4] px-5 py-2 text-xs font-medium text-white hover:bg-[#5828A8] cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {saving
                    ? 'Enregistrement...'
                    : formMode === 'create'
                      ? 'Créer l’événement'
                      : 'Enregistrer les modifications'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Panneau Détails & Autorisations collaborateurs */}
      {selectedEvent && (
        <section className="rounded-xl border border-[#6B35C4]/30 bg-white p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#E6E3EE] pb-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div
                className="h-16 w-14 shrink-0 rounded-t-full rounded-b-lg overflow-hidden border border-[#E6E3EE] bg-[#F8F7FA] flex items-center justify-center"
                title={
                  selectedEvent.coverPhoto
                    ? 'Photo du héros assignée à cet événement'
                    : selectedEvent.galleryPhotos?.[0]
                      ? 'Photo de secours issue de la galerie'
                      : 'Aucune photo du héros assignée'
                }
              >
                {(() => {
                  const selectedHeroDisplayUrl =
                    resolveMediaPreviewUrl(selectedEvent.coverPhoto) ||
                    resolveMediaPreviewUrl(selectedEvent.galleryPhotos?.[0]);
                  return selectedHeroDisplayUrl ? (
                    <img
                      src={selectedHeroDisplayUrl}
                      alt={selectedEvent.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-[50%_20%]"
                    />
                  ) : (
                    <ImagePlus className="h-5 w-5 text-[#8E899B]" />
                  );
                })()}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B35C4] font-medium">
                  <span>{EVENT_TYPE_LABELS[selectedEvent.eventType]}</span>
                  <span aria-hidden="true">·</span>
                  <span>{EVENT_STATUS_LABELS[selectedEvent.status]}</span>
                  <span aria-hidden="true">·</span>
                  <span>{orgMap.get(selectedEvent.organizationId) ?? 'Client agence'}</span>
                </div>
                <h3 className="mt-1 text-lg font-semibold text-[#111115] truncate">
                  {selectedEvent.title}
                </h3>
                <p className="text-xs text-[#5A5766]">
                  {formatDateFr(selectedEvent.eventDate)} · {selectedEvent.venueName}
                  {selectedEvent.venueCity ? ` (${selectedEvent.venueCity})` : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {selectedEvent.status !== 'archived' && (
                <button
                  type="button"
                  onClick={() => openEditForm(selectedEvent)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E6E3EE] px-3 py-1.5 text-xs font-medium text-[#111115] hover:border-[#6B35C4] cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Modifier</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                aria-label="Fermer les détails"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E6E3EE] text-[#5A5766] hover:text-[#111115] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {detailsLoading || !details ? (
            <div className="py-6 text-xs text-[#5A5766]">Chargement des statistiques...</div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Compteurs & raccourcis */}
              <div className="lg:col-span-6 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-3">
                    <p className="text-[#5A5766]">Invitations</p>
                    <p className="mt-1 text-lg font-semibold text-[#111115] tabular-nums">
                      {details.invitationsCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-3">
                    <p className="text-[#5A5766]">Confirmées</p>
                    <p className="mt-1 text-lg font-semibold text-[#16A34A] tabular-nums">
                      {details.confirmedCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-3">
                    <p className="text-[#5A5766]">En attente</p>
                    <p className="mt-1 text-lg font-semibold text-[#6B35C4] tabular-nums">
                      {details.pendingCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-3">
                    <p className="text-[#5A5766]">Tables</p>
                    <p className="mt-1 text-lg font-semibold text-[#111115] tabular-nums">
                      {details.tablesCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-3">
                    <p className="text-[#5A5766]">Programme</p>
                    <p className="mt-1 text-lg font-semibold text-[#111115] tabular-nums">
                      {details.programCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-3">
                    <p className="text-[#5A5766]">Boissons</p>
                    <p className="mt-1 text-lg font-semibold text-[#111115] tabular-nums">
                      {details.drinksCount}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link
                    to={`/invitations?eventId=${selectedEvent.id}`}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#6B35C4] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#5828A8] whitespace-nowrap"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>Studio d’invitations</span>
                  </Link>
                  <Link
                    to={`/invites?eventId=${selectedEvent.id}`}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E6E3EE] px-3 py-1.5 text-xs font-medium text-[#111115] hover:border-[#6B35C4]"
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Invités</span>
                  </Link>
                  <Link
                    to={`/tables?eventId=${selectedEvent.id}`}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E6E3EE] px-3 py-1.5 text-xs font-medium text-[#111115] hover:border-[#6B35C4]"
                  >
                    <Table2 className="h-3.5 w-3.5" />
                    <span>Plan de table</span>
                  </Link>
                  <Link
                    to={`/programme?eventId=${selectedEvent.id}`}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E6E3EE] px-3 py-1.5 text-xs font-medium text-[#111115] hover:border-[#6B35C4]"
                  >
                    <CalendarClock className="h-3.5 w-3.5" />
                    <span>Programme</span>
                  </Link>
                  <Link
                    to={`/boissons?eventId=${selectedEvent.id}`}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E6E3EE] px-3 py-1.5 text-xs font-medium text-[#111115] hover:border-[#6B35C4]"
                  >
                    <Wine className="h-3.5 w-3.5" />
                    <span>Boissons</span>
                  </Link>
                  <Link
                    to={`/livre-dor?eventId=${selectedEvent.id}`}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E6E3EE] px-3 py-1.5 text-xs font-medium text-[#111115] hover:border-[#6B35C4]"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>Livre d’or</span>
                  </Link>
                </div>
              </div>

              {/* Autorisations collaborateurs */}
              <div className="lg:col-span-6 rounded-xl border border-[#E6E3EE] bg-[#F8F7FA] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#111115]">
                    <Shield className="h-4 w-4 text-[#6B35C4]" />
                    <span>Autorisations des collaborateurs</span>
                  </div>
                  <span className="text-[11px] text-[#5A5766] tabular-nums">
                    {selectedEvent.assignedStaffUids.length} compte(s) autorisé(s)
                  </span>
                </div>

                {isSuperAdmin ? (
                  <>
                    {assignableStaff.length > 0 ? (
                      <form
                        onSubmit={(e) => void handleAssignCollaborator(e)}
                        className="flex flex-col sm:flex-row gap-2"
                      >
                        <select
                          value={selectedStaffUid}
                          onChange={(e) => setSelectedStaffUid(e.target.value)}
                          className="flex-1 min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1.5 text-xs"
                        >
                          {assignableStaff.map((u) => (
                            <option key={u.uid} value={u.uid}>
                              {u.displayName} ({ROLE_LABELS[u.role]})
                            </option>
                          ))}
                        </select>
                        <select
                          value={selectedAssignRole}
                          onChange={(e) =>
                            setSelectedAssignRole(
                              e.target.value as UserRole.EVENT_MANAGER | UserRole.GATEKEEPER,
                            )
                          }
                          className="min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value={UserRole.EVENT_MANAGER}>Gestionnaire</option>
                          <option value={UserRole.GATEKEEPER}>Portier</option>
                        </select>
                        <button
                          type="submit"
                          disabled={savingCollaborator}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#6B35C4] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#5828A8] cursor-pointer disabled:opacity-60"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          <span>Affecter</span>
                        </button>
                      </form>
                    ) : (
                      <p className="text-xs text-[#5A5766]">
                        Aucun collaborateur actif (Gestionnaire ou Portier) disponible. Invitez des
                        membres depuis le module{' '}
                        <Link to="/equipe" className="text-[#6B35C4] underline">
                          Équipe
                        </Link>
                        .
                      </p>
                    )}

                    <div className="divide-y divide-[#E6E3EE] rounded-lg border border-[#E6E3EE] bg-white">
                      {details.assignments.filter((a) => a.status === 'active').length === 0 ? (
                        <p className="p-3 text-xs text-[#5A5766]">
                          Seul le créateur / Super Administrateur a accès à cet événement.
                        </p>
                      ) : (
                        details.assignments
                          .filter((a) => a.status === 'active')
                          .map((a) => {
                            const staff = staffMap.get(a.userUid);
                            const isOwner = a.userUid === selectedEvent.ownerUid;
                            return (
                              <div
                                key={a.id}
                                className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="font-medium text-[#111115] truncate">
                                    {staff?.displayName ?? a.userUid}
                                  </p>
                                  <p className="text-[11px] text-[#5A5766]">
                                    {ROLE_LABELS[a.assignedRole]}
                                    {staff?.email ? ` · ${staff.email}` : ''}
                                  </p>
                                </div>
                                {!isOwner && (
                                  <button
                                    type="button"
                                    disabled={savingCollaborator}
                                    onClick={() => void handleRevokeCollaborator(a.userUid)}
                                    className="inline-flex items-center gap-1 rounded border border-[#E6E3EE] px-2 py-1 text-[11px] text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                                  >
                                    <UserMinus className="h-3 w-3" />
                                    <span>Révoquer</span>
                                  </button>
                                )}
                              </div>
                            );
                          })
                      )}
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-[#5A5766] leading-relaxed">
                    Vous êtes autorisé(e) à gérer cet événement avec{' '}
                    <strong className="text-[#111115]">
                      {selectedEvent.assignedStaffUids.length} collaborateur(s)
                    </strong>{' '}
                    habilité(s). Les affectations nominatives d’équipe sont administrées par le
                    Super Administrateur.
                  </p>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Filtres et liste d'événements */}
      <section className="rounded-xl border border-[#E6E3EE] bg-white overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#E6E3EE] px-5 py-4">
          <div className="flex items-center gap-1 p-1 bg-[#F8F7FA] rounded-lg w-fit overflow-x-auto">
            {(['all', 'draft', 'published', 'completed', 'archived'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white text-[#111115] shadow-sm'
                    : 'text-[#5A5766] hover:text-[#111115]'
                }`}
              >
                {st === 'all' ? 'Tous' : EVENT_STATUS_LABELS[st]}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="h-3.5 w-3.5 text-[#8E899B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher un événement..."
              className="w-full rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] pl-8 pr-3 py-2 text-xs focus:bg-white focus:outline-none focus:border-[#6B35C4]"
            />
          </div>
        </div>

        <div className="divide-y divide-[#E6E3EE]">
          {loading ? (
            <div className="p-8 text-center text-xs text-[#5A5766]">
              Chargement des événements...
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#5A5766]">
              Aucun événement trouvé. Créez votre premier événement pour démarrer le Studio.
            </div>
          ) : (
            filtered.map((ev) => {
              const evHero = ev.coverPhoto || ev.galleryPhotos?.[0] || '';
              const evHeroDisplayUrl =
                resolveMediaPreviewUrl(ev.coverPhoto) ||
                resolveMediaPreviewUrl(ev.galleryPhotos?.[0]);
              return (
                <div
                  key={ev.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#F8F7FA]/60 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className="h-14 w-12 shrink-0 rounded-t-full rounded-b-lg overflow-hidden border border-[#E6E3EE] bg-[#F8F7FA] flex items-center justify-center"
                      title={
                        ev.coverPhoto
                          ? 'Photo du héros configurée'
                          : ev.galleryPhotos?.[0]
                            ? 'Photo de galerie utilisée en couverture'
                            : 'Aucune photo du héros assignée'
                      }
                    >
                      {evHeroDisplayUrl ? (
                        <img
                          src={evHeroDisplayUrl}
                          alt={ev.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover object-[50%_20%]"
                        />
                      ) : (
                        <ImagePlus className="h-4 w-4 text-[#8E899B]" />
                      )}
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A5766]">
                        <span className="font-medium text-[#6B35C4]">
                          {EVENT_TYPE_LABELS[ev.eventType]}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatDateFr(ev.eventDate)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{orgMap.get(ev.organizationId) ?? 'Client agence'}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            ev.coverPhoto
                              ? 'text-[#16A34A] font-medium'
                              : evHero
                                ? 'text-[#6B35C4]'
                                : 'text-[#8E899B]'
                          }
                        >
                          {ev.coverPhoto
                            ? 'Héros assigné'
                            : evHero
                              ? 'Héros via galerie'
                              : 'Sans photo héros'}
                        </span>
                        {ev.backgroundImagePath && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#16A34A] font-medium">Fond fixe</span>
                          </>
                        )}
                      </div>
                      <h3 className="text-base font-semibold text-[#111115] truncate">{ev.title}</h3>
                      <p className="text-xs text-[#5A5766]">
                        {ev.venueName}
                        {ev.venueCity ? ` · ${ev.venueCity}` : ''}
                      </p>
                    </div>
                  </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    value={ev.status}
                    disabled={ev.status === 'archived'}
                    onChange={(e) => void handleStatusChange(ev, e.target.value as EventStatus)}
                    aria-label={`Statut de ${ev.title}`}
                    className="min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111115]"
                  >
                    <option value="draft">Brouillon</option>
                    <option value="published">Publié</option>
                    <option value="completed">Terminé</option>
                    <option value="archived">Archivé</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => void loadEventDetails(ev)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs font-medium text-[#111115] hover:border-[#6B35C4] hover:text-[#6B35C4] transition-colors cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Détails</span>
                  </button>

                  {ev.status !== 'archived' && (
                    <button
                      type="button"
                      onClick={() => openEditForm(ev)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs font-medium text-[#111115] hover:border-[#6B35C4] hover:text-[#6B35C4] transition-colors cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Modifier</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={duplicatingId === ev.id}
                    onClick={() => void handleDuplicate(ev)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs font-medium text-[#111115] hover:border-[#6B35C4] hover:text-[#6B35C4] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{duplicatingId === ev.id ? 'Copie...' : 'Dupliquer'}</span>
                  </button>

                  {ev.status !== 'archived' && (
                    <button
                      type="button"
                      onClick={() => setArchiveConfirmEvent(ev)}
                      title="Archiver cet événement"
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs font-medium text-[#5A5766] hover:border-[#DC2626] hover:text-[#DC2626] transition-colors cursor-pointer"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      <span>Archiver</span>
                    </button>
                  )}

                  <Link
                    to={`/invitations?eventId=${ev.id}`}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#6B35C4] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#5828A8] transition-colors whitespace-nowrap"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>Studio</span>
                  </Link>
                </div>
              </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
