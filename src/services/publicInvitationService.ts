import { sanitizeInvitationTemplateKey } from '../components/invitation/invitationTemplates';
import { requireSupabaseClient } from '../lib/supabase/client';
import { formatDateLongFr, formatTimestamp } from '../lib/utils';
import {
  isPlainObjectRecord,
  sanitizeCardOpacity,
  sanitizeEventAudioReference,
  sanitizeEventMapsUrl,
  sanitizeEventMusicUrl,
  sanitizeEventPhotoReference,
} from './eventPatchUtils';
import type {
  CayoEventRecord,
  DrinkCategory,
  EventStatus,
  EventType,
  InvitationOrnamentStyle,
  InvitationPhotoLayout,
  InvitationThemeVariant,
  InvitationType,
  PublicDrinkSnapshot,
  PublicEventSnapshot,
  PublicInvitationRecord,
  PublicProgramSnapshot,
  RsvpStatus,
} from '../types/domain';

function decodeProgramTimeAndDesc(row: Record<string, unknown>): {
  timeLabel: string;
  description?: string;
} {
  const rawDesc = typeof row.description === 'string' ? row.description : '';
  if (rawDesc.startsWith('{"__tl":')) {
    try {
      const parsed = JSON.parse(rawDesc) as { __tl?: unknown; text?: unknown };
      const tl = typeof parsed.__tl === 'string' ? parsed.__tl : '';
      const txt = typeof parsed.text === 'string' && parsed.text.length > 0 ? parsed.text : undefined;
      return { timeLabel: tl, description: txt };
    } catch {
      // Fallback below
    }
  }

  let timeLabel = '';
  if (typeof row.time_label === 'string' && row.time_label.trim()) {
    timeLabel = row.time_label.trim();
  } else if (typeof row.starts_at === 'string' && row.starts_at.trim()) {
    const d = new Date(row.starts_at);
    if (!Number.isNaN(d.getTime())) {
      const hh = String(d.getUTCHours()).padStart(2, '0');
      const mm = String(d.getUTCMinutes()).padStart(2, '0');
      timeLabel = `${hh}h${mm}`;
    } else {
      timeLabel = row.starts_at.trim();
    }
  }

  return {
    timeLabel,
    description: rawDesc || undefined,
  };
}

function buildPublicEventSnapshotFromRow(evRow: Record<string, unknown>): PublicEventSnapshot {
  const eventId = String(evRow.id ?? '');
  const designCfg = isPlainObjectRecord(evRow.design_config) ? evRow.design_config : {};
  const invCfg = isPlainObjectRecord(evRow.invitation_config) ? evRow.invitation_config : {};

  const readOptStr = (val: unknown): string => (typeof val === 'string' ? val.trim() : '');
  const coverPhoto = sanitizeEventPhotoReference(readOptStr(evRow.cover_image_path), {
    eventId,
    expectedCategory: 'cover',
  });
  const directCoverImageUrl = readOptStr(evRow.cover_image_url);
  const coverOgSignedUrl = readOptStr(invCfg.coverOgSignedUrl) || directCoverImageUrl;

  const rawEventDate = formatTimestamp(evRow.starts_at) ?? new Date().toISOString();
  const rawCustomColors = isPlainObjectRecord(designCfg.customColors)
    ? (designCfg.customColors as CayoEventRecord['customColors'])
    : undefined;

  const coverVersion = readOptStr(invCfg.coverVersion) || undefined;

  return {
    title: readOptStr(evRow.name) || 'Invitation',
    eventType: (evRow.event_type as EventType) ?? 'WEDDING',
    venueName: readOptStr(evRow.venue_name),
    venueCity: readOptStr(invCfg.venueCity),
    templateKey: sanitizeInvitationTemplateKey(designCfg.templateKey),
    themeVariant: (evRow.theme_key as InvitationThemeVariant) ?? 'champagne_espresso',
    ...(rawCustomColors ? { customColors: rawCustomColors } : {}),
    cardOpacity: (() => {
      const sanitized = sanitizeCardOpacity(
        typeof designCfg.cardOpacity === 'number' ? designCfg.cardOpacity : undefined,
      );
      if (sanitized === undefined) return 0.62;
      const theme = (evRow.theme_key as InvitationThemeVariant) ?? 'champagne_espresso';
      return theme !== 'violet_maison' && sanitized >= 1 ? 0.62 : sanitized;
    })(),
    ornamentStyle: (designCfg.ornamentStyle as InvitationOrnamentStyle) ?? 'heart_dots',
    photoLayout: (designCfg.photoLayout as InvitationPhotoLayout) ?? 'arch_carousel',
    coverPhoto,
    ...(directCoverImageUrl.startsWith('https://') ? { coverImageUrl: directCoverImageUrl } : {}),
    ...(coverOgSignedUrl.startsWith('https://') ? { coverOgSignedUrl } : {}),
    ...(coverVersion ? { coverVersion } : {}),
    storyPhoto: sanitizeEventPhotoReference(readOptStr(designCfg.storyPhoto), {
      eventId,
      expectedCategory: 'story',
    }),
    backgroundImagePath: sanitizeEventPhotoReference(readOptStr(designCfg.backgroundImagePath), {
      eventId,
      expectedCategory: 'background',
    }),
    ...(sanitizeEventAudioReference(
      readOptStr(evRow.background_music_path) || readOptStr(invCfg.backgroundMusicPath),
      { eventId },
    )
      ? {
          backgroundMusicPath: sanitizeEventAudioReference(
            readOptStr(evRow.background_music_path) || readOptStr(invCfg.backgroundMusicPath),
            { eventId },
          ),
        }
      : {}),
    ...(sanitizeEventMusicUrl(
      readOptStr(evRow.background_music_url) || readOptStr(invCfg.backgroundMusicUrl),
    )
      ? {
          backgroundMusicUrl: sanitizeEventMusicUrl(
            readOptStr(evRow.background_music_url) || readOptStr(invCfg.backgroundMusicUrl),
          ),
        }
      : {}),
    ...((readOptStr(evRow.background_music_title) || readOptStr(invCfg.backgroundMusicTitle))
      ? {
          backgroundMusicTitle: (
            readOptStr(evRow.background_music_title) || readOptStr(invCfg.backgroundMusicTitle)
          ).slice(0, 120),
        }
      : {}),
    coupleNames: readOptStr(invCfg.coupleNames) || readOptStr(evRow.name),
    introText: readOptStr(invCfg.introText),
    storyTitle: readOptStr(invCfg.storyTitle) || 'Notre histoire',
    storyText: readOptStr(invCfg.storyText),
    eventDate: rawEventDate,
    eventDateLabel: readOptStr(invCfg.eventDateLabel) || `Le ${formatDateLongFr(rawEventDate)}`,
    eventTimeLabel: readOptStr(invCfg.eventTimeLabel) || readOptStr(invCfg.receptionTime),
    closingThanksText: readOptStr(invCfg.closingThanksText),
    ceremonyTitle: readOptStr(invCfg.ceremonyTitle) ?? '',
    ceremonyTime: readOptStr(invCfg.ceremonyTime),
    ceremonyVenue: readOptStr(invCfg.ceremonyVenue),
    ceremonyAddress: readOptStr(invCfg.ceremonyAddress),
    ceremonyMapsUrl: sanitizeEventMapsUrl(readOptStr(invCfg.ceremonyMapsUrl)),
    receptionTitle: readOptStr(invCfg.receptionTitle) || 'Soirée',
    receptionTime: readOptStr(invCfg.receptionTime),
    receptionVenue: readOptStr(invCfg.receptionVenue),
    receptionAddress: readOptStr(invCfg.receptionAddress),
    receptionMapsUrl: sanitizeEventMapsUrl(readOptStr(invCfg.receptionMapsUrl)),
    rsvpNote: readOptStr(invCfg.rsvpNote),
    dressCodeTitle: readOptStr(invCfg.dressCodeTitle),
    dressCodePalette: readOptStr(invCfg.dressCodePalette),
    guestbookPrompt: readOptStr(invCfg.guestbookPrompt),
    giftTitle: readOptStr(invCfg.giftTitle),
    giftNote: readOptStr(invCfg.giftNote),
    whatsappNumber: readOptStr(invCfg.whatsappNumber),
    galleryPhotos: Array.isArray(designCfg.galleryPhotos)
      ? designCfg.galleryPhotos
          .map((u) =>
            sanitizeEventPhotoReference(String(u ?? ''), {
              eventId,
              expectedCategory: 'carousel',
            }),
          )
          .filter(Boolean)
          .slice(0, 5)
      : [],
  };
}

function formatSupabasePublicError(error: { code?: string; message?: string }, fallback: string): string {
  const code = String(error.code ?? '');
  const msg = String(error.message ?? '').toLowerCase();
  if (code === '42501' || msg.includes('permission denied') || msg.includes('row-level security')) {
    return 'Accès public refusé par les politiques RLS Supabase pour les invités anonymes. Vérifiez les permissions publiques configurées dans Supabase.';
  }
  return error.message ? `${fallback} : ${error.message}` : fallback;
}

function normalizeRpcProgramSnapshot(raw: unknown): PublicProgramSnapshot[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => isPlainObjectRecord(item))
    .map((item, idx) => {
      const decoded = decodeProgramTimeAndDesc(item);
      const timeLabel =
        (typeof item.timeLabel === 'string' && item.timeLabel.trim()) ||
        decoded.timeLabel ||
        '';
      return {
        id: String(item.id ?? `prog-${idx}`),
        title: String(item.title ?? ''),
        timeLabel,
        description:
          typeof item.description === 'string' && !item.description.startsWith('{"__tl":')
            ? item.description
            : decoded.description,
        sortOrder:
          typeof item.sortOrder === 'number'
            ? item.sortOrder
            : typeof item.sort_order === 'number'
              ? item.sort_order
              : idx + 1,
      };
    })
    .filter((item) => item.title.length > 0);
}

function normalizeRpcDrinksSnapshot(raw: unknown): PublicDrinkSnapshot[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => isPlainObjectRecord(item))
    .map((item, idx) => ({
      id: String(item.id ?? `drink-${idx}`),
      label: String(item.label ?? ''),
      category: (item.category as DrinkCategory) ?? 'soft',
      isAvailable:
        typeof item.isAvailable === 'boolean'
          ? item.isAvailable
          : typeof item.is_available === 'boolean'
            ? item.is_available
            : true,
    }))
    .filter((item) => item.label.length > 0);
}

function buildPublicInvitationFromRpcPayload(
  rawData: unknown,
  cleanRef: string,
): PublicInvitationRecord | null {
  const rawPayload = Array.isArray(rawData) ? rawData[0] : rawData;
  if (!isPlainObjectRecord(rawPayload)) return null;

  // Format 1 possible : { event: {...}, invitation: {...} | null, program_snapshot?, drinks_snapshot? }
  if (isPlainObjectRecord(payloadIsNestedEvent(rawPayload) ? rawPayload.event : null)) {
    const evObj = rawPayload.event as Record<string, unknown>;
    const hasExplicitInv = isPlainObjectRecord(rawPayload.invitation);
    const invObj = hasExplicitInv ? (rawPayload.invitation as Record<string, unknown>) : {};
    const invMeta = isPlainObjectRecord(invObj.metadata) ? invObj.metadata : {};
    const snap = buildPublicEventSnapshotFromRow(evObj);
    const resolvedToken = hasExplicitInv
      ? String(invObj.public_token ?? cleanRef)
      : `slug:${cleanRef}`;

    return {
      publicToken: resolvedToken,
      invitationId: hasExplicitInv ? String(invObj.id ?? rawPayload.invitation_id ?? '') : '',
      eventId: String(evObj.id ?? invObj.event_id ?? rawPayload.event_id ?? ''),
      ownerUid: String(evObj.owner_uid ?? rawPayload.owner_uid ?? ''),
      assignedStaffUids: [],
      shortCode: hasExplicitInv ? String(invObj.short_code ?? rawPayload.short_code ?? '') : '',
      guestDisplayName: hasExplicitInv
        ? String(invObj.guest_name ?? invObj.guest_display_name ?? rawPayload.guest_name ?? '')
        : 'Cher(e) invité(e)',
      companionNames: hasExplicitInv
        ? Array.isArray(rawPayload.companion_names)
          ? rawPayload.companion_names.map(String).filter(Boolean)
          : Array.isArray(invMeta.companionNames)
            ? invMeta.companionNames.map(String).filter(Boolean)
            : []
        : [],
      tableName: hasExplicitInv
        ? String(invObj.table_name ?? rawPayload.table_name ?? invMeta.tableName ?? '')
        : '',
      invitationType: (invObj.invitation_type as InvitationType) ?? 'solo',
      maxEntries: typeof invObj.max_entries === 'number' ? invObj.max_entries : 1,
      validatedEntries:
        typeof invObj.validated_entries === 'number' ? invObj.validated_entries : 0,
      qrVersion: typeof invObj.qr_version === 'number' ? invObj.qr_version : 1,
      status: (invObj.status as PublicInvitationRecord['status']) ?? 'active',
      rsvpStatus: (invObj.rsvp_status as RsvpStatus) ?? 'pending',
      attendingCount:
        typeof invMeta.attendingCount === 'number' ? invMeta.attendingCount : undefined,
      selectedDrinks: Array.isArray(invObj.selected_drinks)
        ? invObj.selected_drinks.map(String)
        : [],
      guestRespondedAt: formatTimestamp(invMeta.guestRespondedAt),
      eventSnapshot: snap,
      programSnapshot: normalizeRpcProgramSnapshot(
        rawPayload.program_snapshot ?? rawPayload.programSnapshot,
      ),
      drinksSnapshot: normalizeRpcDrinksSnapshot(
        rawPayload.drinks_snapshot ?? rawPayload.drinksSnapshot,
      ),
      updatedAt: formatTimestamp(invObj.updated_at ?? rawPayload.updated_at),
    };
  }

  const rpcMeta = isPlainObjectRecord(rawPayload.metadata) ? rawPayload.metadata : {};
  const invCfg = isPlainObjectRecord(rawPayload.invitation_config)
    ? rawPayload.invitation_config
    : {};
  const eventId = String(rawPayload.event_id ?? '');

  const rpcDesignCfg = isPlainObjectRecord(rawPayload.design_config)
    ? rawPayload.design_config
    : {};

  const rawRpcSnap = isPlainObjectRecord(rawPayload.event_snapshot)
    ? (rawPayload.event_snapshot as unknown as PublicEventSnapshot)
    : isPlainObjectRecord(rawPayload.eventSnapshot)
      ? (rawPayload.eventSnapshot as unknown as PublicEventSnapshot)
      : buildPublicEventSnapshotFromRow({
          id: eventId,
          name: rawPayload.event_name ?? rawPayload.title ?? 'Invitation',
          event_type: rawPayload.event_type ?? 'WEDDING',
          starts_at: rawPayload.starts_at ?? new Date().toISOString(),
          venue_name: rawPayload.venue_name ?? '',
          cover_image_path: rawPayload.cover_image_path ?? '',
          cover_image_url: rawPayload.cover_image_url ?? '',
          background_music_path: rawPayload.background_music_path ?? '',
          background_music_url: rawPayload.background_music_url ?? '',
          background_music_title: rawPayload.background_music_title ?? '',
          invitation_config: invCfg,
          design_config: rpcDesignCfg,
        });

  const mergedMusicPath =
    rawRpcSnap.backgroundMusicPath ||
    sanitizeEventAudioReference(
      String(rawPayload.background_music_path ?? invCfg.backgroundMusicPath ?? ''),
      eventId ? { eventId } : undefined,
    ) ||
    undefined;
  const mergedMusicUrl =
    rawRpcSnap.backgroundMusicUrl ||
    sanitizeEventMusicUrl(
      String(rawPayload.background_music_url ?? invCfg.backgroundMusicUrl ?? ''),
    ) ||
    undefined;
  const mergedMusicTitle =
    rawRpcSnap.backgroundMusicTitle ||
    String(rawPayload.background_music_title ?? invCfg.backgroundMusicTitle ?? '')
      .trim()
      .slice(0, 120) ||
    undefined;

  const rpcSnap: PublicEventSnapshot = {
    ...rawRpcSnap,
    eventDate:
      rawRpcSnap.eventDate ||
      formatTimestamp(rawPayload.starts_at) ||
      undefined,
    dressCodeTitle:
      rawRpcSnap.dressCodeTitle ||
      (typeof invCfg.dressCodeTitle === 'string' ? invCfg.dressCodeTitle.trim() : '') ||
      undefined,
    dressCodePalette:
      rawRpcSnap.dressCodePalette ||
      (typeof invCfg.dressCodePalette === 'string' ? invCfg.dressCodePalette.trim() : '') ||
      undefined,
    templateKey: sanitizeInvitationTemplateKey(
      rawRpcSnap.templateKey ?? rpcDesignCfg.templateKey,
    ),
    ...(mergedMusicPath ? { backgroundMusicPath: mergedMusicPath } : {}),
    ...(mergedMusicUrl ? { backgroundMusicUrl: mergedMusicUrl } : {}),
    ...(mergedMusicTitle ? { backgroundMusicTitle: mergedMusicTitle } : {}),
    cardOpacity:
      rawRpcSnap.cardOpacity == null ||
      (rawRpcSnap.themeVariant !== 'violet_maison' && rawRpcSnap.cardOpacity >= 1)
        ? 0.62
        : rawRpcSnap.cardOpacity,
  };

  return {
    publicToken: String(rawPayload.public_token ?? cleanRef),
    invitationId: String(rawPayload.invitation_id ?? rawPayload.id ?? ''),
    eventId,
    ownerUid: String(rawPayload.owner_uid ?? ''),
    assignedStaffUids: [],
    shortCode: String(rawPayload.short_code ?? ''),
    guestDisplayName: String(rawPayload.guest_name ?? rawPayload.guest_display_name ?? ''),
    companionNames: Array.isArray(rawPayload.companion_names)
      ? rawPayload.companion_names.map(String).filter(Boolean)
      : Array.isArray(rpcMeta.companionNames)
        ? rpcMeta.companionNames.map(String).filter(Boolean)
        : [],
    tableName: String(rawPayload.table_name ?? rpcMeta.tableName ?? ''),
    invitationType: (rawPayload.invitation_type as InvitationType) ?? 'solo',
    maxEntries: typeof rawPayload.max_entries === 'number' ? rawPayload.max_entries : 1,
    validatedEntries:
      typeof rawPayload.validated_entries === 'number' ? rawPayload.validated_entries : 0,
    qrVersion: typeof rawPayload.qr_version === 'number' ? rawPayload.qr_version : 1,
    status: (rawPayload.status as PublicInvitationRecord['status']) ?? 'active',
    rsvpStatus: (rawPayload.rsvp_status as RsvpStatus) ?? 'pending',
    attendingCount:
      typeof rpcMeta.attendingCount === 'number' ? rpcMeta.attendingCount : undefined,
    selectedDrinks: Array.isArray(rawPayload.selected_drinks)
      ? rawPayload.selected_drinks.map(String)
      : [],
    guestRespondedAt: formatTimestamp(rpcMeta.guestRespondedAt),
    eventSnapshot: rpcSnap,
    programSnapshot: normalizeRpcProgramSnapshot(
      rawPayload.program_snapshot ?? rawPayload.programSnapshot,
    ),
    drinksSnapshot: normalizeRpcDrinksSnapshot(
      rawPayload.drinks_snapshot ?? rawPayload.drinksSnapshot,
    ),
    updatedAt: formatTimestamp(rawPayload.updated_at),
  };
}

function payloadIsNestedEvent(payload: Record<string, unknown>): boolean {
  return isPlainObjectRecord(payload.event);
}

async function hasAuthenticatedSupabaseSession(): Promise<boolean> {
  try {
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase.auth.getSession();
    return !error && Boolean(data.session?.access_token);
  } catch {
    return false;
  }
}

function cleanPublicLookupCode(raw: string): string {
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  return decoded
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/[.,;:!?)\]]+$/, '')
    .trim()
    .toLowerCase();
}

export async function fetchPublicInvitation(
  tokenOrSlug: string,
): Promise<PublicInvitationRecord | null> {
  const cleanRef = cleanPublicLookupCode(tokenOrSlug);
  console.log('Code cherché :', cleanRef);

  // Rejeter uniquement les chaînes manifestement vides, trop courtes (< 3) ou contenant des séparateurs PostgREST invalides
  if (!cleanRef || cleanRef.length < 3 || /[\s/\\,()]/.test(cleanRef)) {
    console.log('Résultat :', null, 'Format de code invalide');
    return null;
  }

  const supabase = requireSupabaseClient();

  const tryRpcByToken = async (): Promise<{
    record: PublicInvitationRecord | null;
    rpcError: { code?: string; message?: string } | null;
  }> => {
    const rpcRes = await supabase.rpc('get_public_invitation_by_token', {
      p_token: cleanRef,
    });
    if (rpcRes.error || !rpcRes.data) {
      return { record: null, rpcError: rpcRes.error };
    }
    return {
      record: buildPublicInvitationFromRpcPayload(rpcRes.data, cleanRef),
      rpcError: null,
    };
  };

  const tryRpcBySlug = async (): Promise<{
    record: PublicInvitationRecord | null;
    rpcError: { code?: string; message?: string } | null;
  }> => {
    const rpcRes = await supabase.rpc('get_public_invitation_by_slug', {
      p_slug: cleanRef,
    });
    if (rpcRes.error || !rpcRes.data) {
      return { record: null, rpcError: rpcRes.error };
    }
    return {
      record: buildPublicInvitationFromRpcPayload(rpcRes.data, cleanRef),
      rpcError: null,
    };
  };

  // 1) Voie principale unifiée (invités anonymes ET admin) : RPC SECURITY DEFINER acceptant public_token ou short_code (insensible à la casse)
  const tokenRes = await tryRpcByToken();
  if (tokenRes.record) {
    console.log('Résultat :', tokenRes.record, null);
    return tokenRes.record;
  }

  // 2) Voie secondaire : slug d'événement ou repli RPC slug
  const slugRes = await tryRpcBySlug();
  if (slugRes.record) {
    console.log('Résultat :', slugRes.record, null);
    return slugRes.record;
  }

  // 3) Repli direct par requête SELECT insensible à la casse (admin connecté OU RLS SELECT public configuré)
  const isAuthenticatedStaff = await hasAuthenticatedSupabaseSession();

  const { data: invRow, error: invErr } = await supabase
    .from('invitations')
    .select('*')
    .or(`public_token.ilike.${cleanRef},short_code.ilike.${cleanRef}`)
    .maybeSingle();

  if (!invErr && invRow) {
    const row = invRow as Record<string, unknown>;
    const invitationId = String(row.id ?? '');
    const eventId = String(row.event_id ?? '');
    const seatingTableId = typeof row.seating_table_id === 'string' ? row.seating_table_id : '';
    const invMeta = isPlainObjectRecord(row.metadata) ? row.metadata : {};

    const [eventRes, tableRes, guestRes, compRes, progRes, drinksRes] = await Promise.all([
      supabase.from('events').select('*').eq('id', eventId).maybeSingle(),
      seatingTableId
        ? supabase.from('seating_tables').select('id, name').eq('id', seatingTableId).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      supabase
        .from('guests')
        .select('full_name')
        .eq('invitation_id', invitationId)
        .eq('is_primary', true)
        .maybeSingle(),
      supabase
        .from('companions')
        .select('full_name')
        .eq('invitation_id', invitationId)
        .order('created_at', { ascending: true }),
      supabase
        .from('program_items')
        .select('*')
        .eq('event_id', eventId)
        .order('sort_order', { ascending: true }),
      supabase
        .from('drink_options')
        .select('*')
        .eq('event_id', eventId)
        .eq('is_available', true)
        .order('name', { ascending: true }),
    ]);

    if (eventRes.error || !eventRes.data) {
      console.log('Résultat :', null, eventRes.error ?? 'Événement introuvable');
      if (eventRes.error && eventRes.error.code !== '42501') {
        throw new Error(formatSupabasePublicError(eventRes.error, 'Impossible de charger l’événement'));
      }
      return null;
    }

    const evRow = eventRes.data as Record<string, unknown>;
    const evStatus = (evRow.status as EventStatus) ?? 'draft';
    void evStatus;

    const eventSnapshot = buildPublicEventSnapshotFromRow(evRow);
    const tableName =
      typeof (tableRes.data as { name?: unknown } | null)?.name === 'string'
        ? String((tableRes.data as { name: string }).name)
        : typeof invMeta.tableName === 'string'
          ? invMeta.tableName
          : '';

    const primaryGuestName =
      typeof row.guest_name === 'string' && row.guest_name.trim()
        ? row.guest_name.trim()
        : typeof (guestRes.data as { full_name?: unknown } | null)?.full_name === 'string'
          ? String((guestRes.data as { full_name: string }).full_name).trim()
          : '';

    const companionNames = !compRes.error && Array.isArray(compRes.data)
      ? compRes.data.map((c) => String((c as { full_name?: unknown }).full_name ?? '')).filter(Boolean)
      : Array.isArray(invMeta.companionNames)
        ? invMeta.companionNames.map(String).filter(Boolean)
        : [];

    const programSnapshot: PublicProgramSnapshot[] =
      !progRes.error && Array.isArray(progRes.data)
        ? progRes.data.slice(0, 20).map((item) => {
            const p = item as Record<string, unknown>;
            const decoded = decodeProgramTimeAndDesc(p);
            return {
              id: String(p.id ?? ''),
              title: String(p.title ?? ''),
              timeLabel: decoded.timeLabel,
              description: decoded.description || '',
              sortOrder: typeof p.sort_order === 'number' ? p.sort_order : 0,
            };
          })
        : [];

    const drinksSnapshot: PublicDrinkSnapshot[] =
      !drinksRes.error && Array.isArray(drinksRes.data)
        ? drinksRes.data.slice(0, 40).map((d) => {
            const dr = d as Record<string, unknown>;
            const rawCat = String(dr.category ?? 'soft').toLowerCase();
            const category: DrinkCategory =
              rawCat === 'alcohol' || rawCat === 'alcoholic' ? 'alcohol' : 'soft';
            return {
              id: String(dr.id ?? ''),
              label: String(dr.name ?? ''),
              category,
            };
          })
        : [];

    const built: PublicInvitationRecord = {
      publicToken: String(row.public_token ?? cleanRef),
      invitationId,
      eventId,
      ownerUid: String(evRow.owner_uid ?? ''),
      assignedStaffUids: [],
      shortCode: String(row.short_code ?? ''),
      guestDisplayName: primaryGuestName,
      companionNames,
      tableName,
      invitationType: (row.invitation_type as InvitationType) ?? 'solo',
      maxEntries: typeof row.max_entries === 'number' ? row.max_entries : 1,
      validatedEntries: typeof row.validated_entries === 'number' ? row.validated_entries : 0,
      qrVersion: typeof row.qr_version === 'number' ? row.qr_version : 1,
      status: (row.status as PublicInvitationRecord['status']) ?? 'active',
      rsvpStatus: (row.rsvp_status as RsvpStatus) ?? 'pending',
      attendingCount: typeof invMeta.attendingCount === 'number' ? invMeta.attendingCount : undefined,
      selectedDrinks: Array.isArray(row.selected_drinks) ? row.selected_drinks.map(String) : [],
      guestRespondedAt: formatTimestamp(invMeta.guestRespondedAt),
      eventSnapshot,
      programSnapshot,
      drinksSnapshot,
      updatedAt: formatTimestamp(row.updated_at),
    };
    console.log('Résultat :', built, null);
    return built;
  }

  // 4) Repli par public_slug d'événement (si staff ou RLS SELECT public sur events)
  const { data: evBySlug, error: slugTableErr } = await supabase
    .from('events')
    .select('*')
    .ilike('public_slug', cleanRef)
    .maybeSingle();

  if (!slugTableErr && evBySlug) {
    const evRow = evBySlug as Record<string, unknown>;
    const eventId = String(evRow.id ?? '');
    const [progRes, drinksRes] = await Promise.all([
      supabase
        .from('program_items')
        .select('*')
        .eq('event_id', eventId)
        .order('sort_order', { ascending: true }),
      supabase
        .from('drink_options')
        .select('*')
        .eq('event_id', eventId)
        .eq('is_available', true)
        .order('name', { ascending: true }),
    ]);

    const slugRecord: PublicInvitationRecord = {
      publicToken: `slug:${cleanRef}`,
      invitationId: '',
      eventId,
      ownerUid: String(evRow.owner_uid ?? ''),
      assignedStaffUids: [],
      shortCode: '',
      guestDisplayName: 'Cher(e) invité(e)',
      companionNames: [],
      tableName: '',
      invitationType: 'solo',
      maxEntries: 1,
      validatedEntries: 0,
      qrVersion: 1,
      status: 'active',
      rsvpStatus: 'pending',
      selectedDrinks: [],
      eventSnapshot: buildPublicEventSnapshotFromRow(evRow),
      programSnapshot: normalizeRpcProgramSnapshot(progRes.data),
      drinksSnapshot: normalizeRpcDrinksSnapshot(drinksRes.data),
      updatedAt: formatTimestamp(evRow.updated_at),
    };
    console.log('Résultat :', slugRecord, null);
    return slugRecord;
  }

  const diagError = invErr ?? tokenRes.rpcError ?? slugRes.rpcError ?? slugTableErr ?? null;
  console.log('Résultat :', null, diagError);

  if (isAuthenticatedStaff && invErr && tokenRes.rpcError && slugRes.rpcError) {
    throw new Error(formatSupabasePublicError(invErr, 'Impossible de charger l’invitation'));
  }

  return null;
}

export async function submitPublicRsvpAndDrinks(input: {
  publicToken: string;
  rsvpStatus: 'confirmed' | 'declined';
  selectedDrinks: string[];
  attendingCount?: number;
  maxEntries?: number;
  companionNames?: string[];
}): Promise<void> {
  const cleanToken = cleanPublicLookupCode(input.publicToken);
  if (!cleanToken || cleanToken.length < 3 || cleanToken.startsWith('slug:')) {
    throw new Error('Jeton d’invitation public invalide.');
  }

  const supabase = requireSupabaseClient();
  const cleanDrinks = input.selectedDrinks
    .map((d) => d.trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 20);
  const cleanCompanions = Array.isArray(input.companionNames)
    ? input.companionNames
        .map((n) => n.trim().slice(0, 120))
        .filter((n) => n.length >= 1)
        .slice(0, 10)
    : undefined;

  const isAuthenticated = await hasAuthenticatedSupabaseSession();
  if (!isAuthenticated) {
    const { error: rpcErr } = await supabase.rpc('submit_public_rsvp_and_drinks', {
      p_token: cleanToken,
      p_rsvp_status: input.rsvpStatus,
      p_selected_drinks: cleanDrinks,
      p_attending_count:
        typeof input.attendingCount === 'number' ? Math.round(input.attendingCount) : null,
      p_companion_names: cleanCompanions ?? null,
    });
    if (!rpcErr) return;
    throw new Error(
      formatSupabasePublicError(rpcErr, 'Impossible d’enregistrer votre réponse RSVP'),
    );
  }

  const { data: existing, error: readErr } = await supabase
    .from('invitations')
    .select('id, max_entries, status, metadata')
    .or(`public_token.ilike.${cleanToken},short_code.ilike.${cleanToken}`)
    .maybeSingle();

  if (readErr || !existing) {
    const { error: rpcErr } = await supabase.rpc('submit_public_rsvp_and_drinks', {
      p_token: cleanToken,
      p_rsvp_status: input.rsvpStatus,
      p_selected_drinks: cleanDrinks,
      p_attending_count:
        typeof input.attendingCount === 'number' ? Math.round(input.attendingCount) : null,
      p_companion_names: cleanCompanions ?? null,
    });
    if (!rpcErr) return;
    if (readErr) {
      throw new Error(formatSupabasePublicError(readErr, 'Impossible de retrouver votre invitation'));
    }
    throw new Error('Invitation introuvable.');
  }

  const existingRow = existing as Record<string, unknown>;
  if (existingRow.status === 'revoked') {
    throw new Error('Cette invitation a été révoquée.');
  }

  const dbMaxEntries =
    typeof existingRow.max_entries === 'number' && Number.isFinite(existingRow.max_entries)
      ? Math.max(1, Math.round(existingRow.max_entries))
      : 20;
  const existingMeta = isPlainObjectRecord(existingRow.metadata) ? { ...existingRow.metadata } : {};
  const nowIso = new Date().toISOString();

  existingMeta.guestRespondedAt = nowIso;
  if (typeof input.attendingCount === 'number') {
    existingMeta.attendingCount =
      input.rsvpStatus === 'declined'
        ? 0
        : Math.max(1, Math.min(dbMaxEntries, Math.round(input.attendingCount)));
  }

  if (cleanCompanions) {
    existingMeta.companionNames = cleanCompanions;
  }

  const { error: updateErr } = await supabase
    .from('invitations')
    .update({
      rsvp_status: input.rsvpStatus,
      selected_drinks: cleanDrinks,
      metadata: existingMeta,
    })
    .eq('id', String(existingRow.id));

  if (updateErr) {
    const { error: rpcErr } = await supabase.rpc('submit_public_rsvp_and_drinks', {
      p_token: cleanToken,
      p_rsvp_status: input.rsvpStatus,
      p_selected_drinks: cleanDrinks,
      p_attending_count:
        typeof input.attendingCount === 'number' ? Math.round(input.attendingCount) : null,
      p_companion_names: cleanCompanions ?? null,
    });
    if (!rpcErr) return;
    throw new Error(
      formatSupabasePublicError(updateErr, 'Impossible d’enregistrer votre réponse RSVP'),
    );
  }
}

export async function submitPublicGuestbookMessage(input: {
  invitation: PublicInvitationRecord;
  authorName: string;
  message: string;
}): Promise<void> {
  const supabase = requireSupabaseClient();
  const authorName = input.authorName.trim().slice(0, 120) || input.invitation.guestDisplayName;
  const message = input.message.trim().slice(0, 600);

  const isAuthenticated = await hasAuthenticatedSupabaseSession();
  if (!isAuthenticated) {
    const { error: rpcErr } = await supabase.rpc('submit_public_guestbook_message', {
      p_token: input.invitation.publicToken,
      p_author_name: authorName,
      p_message: message,
    });
    if (!rpcErr) return;
    throw new Error(formatSupabasePublicError(rpcErr, 'Impossible de publier votre message'));
  }

  let { error } = await supabase.from('guestbook_messages').insert({
    event_id: input.invitation.eventId,
    invitation_id: input.invitation.invitationId,
    author_name: authorName,
    message,
    moderation_status: 'visible',
  });

  if (error?.code === '23514') {
    const retry = await supabase.from('guestbook_messages').insert({
      event_id: input.invitation.eventId,
      invitation_id: input.invitation.invitationId,
      author_name: authorName,
      message,
      moderation_status: 'approved',
    });
    error = retry.error;
  }

  if (error) {
    const { error: rpcErr } = await supabase.rpc('submit_public_guestbook_message', {
      p_token: input.invitation.publicToken,
      p_author_name: authorName,
      p_message: message,
    });
    if (!rpcErr) return;
    throw new Error(formatSupabasePublicError(error, 'Impossible de publier votre message'));
  }
}
