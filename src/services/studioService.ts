import { requireSupabaseClient } from '../lib/supabase/client';
import { refreshSupabaseSession } from './authService';
import {
  buildSupabaseEventDuplicatePayload,
  buildSupabaseEventUpdatePatch,
  isPlainObjectRecord as isPlainObject,
  resolveEventCustomColorsFromRow,
  sanitizeCardOpacity,
  sanitizeEventAudioReference,
  sanitizeEventMapsUrl as sanitizeMapsUrl,
  sanitizeEventMusicUrl,
  sanitizeEventPhotoReference as sanitizePhotoReference,
  type SupabaseEventUpdateInput,
} from './eventPatchUtils';
import {
  formatDateLongFr,
  formatTimestamp,
  generatePublicToken,
  generateShortCode,
  recordAuditLog,
  slugifyText,
} from '../lib/utils';
import {
  assertAbsoluteHttpsCoverUrl,
  ensurePublicCoverUrlFromStoragePath,
} from './mediaService';

export { buildSupabaseEventUpdatePatch, type SupabaseEventUpdateInput };
import { sanitizeInvitationTemplateKey } from '../components/invitation/invitationTemplates';
import {
  UserRole,
  type AuditLogItem,
  type CayoEventRecord,
  type ClientType,
  type CompanionRecord,
  type DrinkCategory,
  type DrinkOptionRecord,
  type EventStaffRecord,
  type EventStatus,
  type EventType,
  type GuestRecord,
  type GuestbookMessageRecord,
  type InvitationOrnamentStyle,
  type InvitationPhotoLayout,
  type InvitationRecord,
  type InvitationTemplateKey,
  type InvitationThemeVariant,
  type InvitationType,
  type OrganizationRecord,
  type OrganizationStatus,
  type ProgramItemRecord,
  type PublicDrinkSnapshot,
  type PublicEventSnapshot,
  type PublicInvitationRecord,
  type PublicProgramSnapshot,
  type RsvpStatus,
  type ScanLogRecord,
  type ScanOutcome,
  type ScannerDeviceRecord,
  type ScannerDeviceStatus,
  type SeatingTableRecord,
  type StaffInvitationRecord,
  type StaffRole,
  type StaffUserProfile,
  type UserStatus,
} from '../types/domain';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(val?: string | null): val is string {
  return typeof val === 'string' && UUID_RE.test(val.trim());
}

async function requireSupabaseAuthContext() {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    throw new Error(`Session Supabase invalide : ${error.message}`);
  }

  let activeSession = data.session;
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (
    activeSession &&
    typeof activeSession.expires_at === 'number' &&
    activeSession.expires_at - nowSeconds < 60
  ) {
    const refreshed = await refreshSupabaseSession().catch(() => null);
    if (refreshed) {
      activeSession = refreshed;
    }
  }

  if (!activeSession?.user) {
    throw new Error('Session expirée. Veuillez vous reconnecter.');
  }

  return {
    supabase,
    user: activeSession.user,
    uid: activeSession.user.id,
  };
}

interface SupabaseDbErrorShape {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

function formatSupabaseDbError(error: SupabaseDbErrorShape, fallback: string): string {
  const code = String(error.code ?? '');
  const message = String(error.message ?? '').trim();
  const lower = message.toLowerCase();

  if (code === '23505' || lower.includes('duplicate key')) {
    if (lower.includes('public_slug')) {
      return 'Ce lien public (slug) est déjà utilisé par un autre événement.';
    }
    if (lower.includes('event_staff')) {
      return 'Ce collaborateur est déjà affecté à cet événement.';
    }
    if (lower.includes('short_code') || lower.includes('public_token')) {
      return 'Collision de code d’invitation, veuillez réessayer.';
    }
    return 'Une contrainte d’unicité empêche cet enregistrement.';
  }
  if (code === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) {
    return 'Action refusée par les règles de sécurité (RLS). Vérifiez vos autorisations.';
  }
  if (code === '23503') {
    return 'Référence introuvable (client, événement, table ou utilisateur inexistant).';
  }
  if (code === '22P02') {
    return 'Format d’identifiant UUID invalide.';
  }
  return message ? `${fallback} : ${message}` : fallback;
}

function buildPublicEventSnapshot(
  ev: CayoEventRecord,
  coverOgSignedUrl?: string,
): PublicEventSnapshot {
  const sanitizedCover = sanitizePhotoReference(ev.coverPhoto, {
    eventId: ev.id,
    expectedCategory: 'cover',
  });
  const safeCoverOgUrl =
    assertAbsoluteHttpsCoverUrl(coverOgSignedUrl) ||
    assertAbsoluteHttpsCoverUrl(ev.coverImageUrl) ||
    undefined;

  return {
    title: ev.title,
    eventType: ev.eventType,
    venueName: ev.venueName,
    venueCity: ev.venueCity || '',
    templateKey: sanitizeInvitationTemplateKey(ev.templateKey),
    themeVariant: ev.themeVariant || 'champagne_espresso',
    ...(ev.customColors ? { customColors: ev.customColors } : {}),
    cardOpacity: sanitizeCardOpacity(ev.cardOpacity) ?? 0.62,
    ornamentStyle: ev.ornamentStyle || 'heart_dots',
    photoLayout: ev.photoLayout || 'arch_carousel',
    coverPhoto: sanitizedCover,
    ...(safeCoverOgUrl ? { coverImageUrl: safeCoverOgUrl, coverOgSignedUrl: safeCoverOgUrl } : {}),
    ...(ev.coverVersion ? { coverVersion: ev.coverVersion } : {}),
    storyPhoto: sanitizePhotoReference(ev.storyPhoto, {
      eventId: ev.id,
      expectedCategory: 'story',
    }),
    backgroundImagePath: sanitizePhotoReference(ev.backgroundImagePath, {
      eventId: ev.id,
      expectedCategory: 'background',
    }),
    ...(sanitizeEventAudioReference(ev.backgroundMusicPath, { eventId: ev.id })
      ? {
          backgroundMusicPath: sanitizeEventAudioReference(ev.backgroundMusicPath, {
            eventId: ev.id,
          }),
        }
      : {}),
    ...(sanitizeEventMusicUrl(ev.backgroundMusicUrl)
      ? { backgroundMusicUrl: sanitizeEventMusicUrl(ev.backgroundMusicUrl) }
      : {}),
    ...(ev.backgroundMusicTitle?.trim()
      ? { backgroundMusicTitle: ev.backgroundMusicTitle.trim().slice(0, 120) }
      : {}),
    coupleNames: ev.coupleNames?.trim() || ev.title,
    introText: ev.introText?.trim() ?? '',
    storyTitle: ev.storyTitle?.trim() || 'Notre histoire',
    storyText: ev.storyText?.trim() ?? '',
    eventDate: ev.eventDate,
    eventDateLabel: ev.eventDateLabel?.trim() || `Le ${formatDateLongFr(ev.eventDate)}`,
    eventTimeLabel: ev.eventTimeLabel?.trim() || ev.receptionTime?.trim() || '',
    closingThanksText: ev.closingThanksText?.trim() ?? '',
    ceremonyTitle: ev.ceremonyTitle?.trim() ?? '',
    ceremonyTime: ev.ceremonyTime?.trim() ?? '',
    ceremonyVenue: ev.ceremonyVenue?.trim() ?? '',
    ceremonyAddress: ev.ceremonyAddress?.trim() ?? '',
    ceremonyMapsUrl: sanitizeMapsUrl(ev.ceremonyMapsUrl),
    receptionTitle: ev.receptionTitle?.trim() || 'Soirée',
    receptionTime: ev.receptionTime?.trim() ?? '',
    receptionVenue: ev.receptionVenue?.trim() ?? '',
    receptionAddress: ev.receptionAddress?.trim() ?? '',
    receptionMapsUrl: sanitizeMapsUrl(ev.receptionMapsUrl),
    rsvpNote: ev.rsvpNote?.trim() ?? '',
    dressCodeTitle: ev.dressCodeTitle?.trim() ?? '',
    dressCodePalette: ev.dressCodePalette?.trim() ?? '',
    guestbookPrompt: ev.guestbookPrompt?.trim() ?? '',
    giftTitle: ev.giftTitle?.trim() ?? '',
    giftNote: ev.giftNote?.trim() ?? '',
    whatsappNumber: ev.whatsappNumber?.trim() || '',
    galleryPhotos: Array.isArray(ev.galleryPhotos)
      ? ev.galleryPhotos
          .map((u) =>
            sanitizePhotoReference(u, {
              eventId: ev.id,
              expectedCategory: 'carousel',
            }),
          )
          .filter(Boolean)
          .slice(0, 5)
      : [],
  };
}

function mapSupabaseStaffUserRow(row: Record<string, unknown>): StaffUserProfile {
  const status: UserStatus = row.status === 'active' ? 'active' : 'disabled';

  const rawDisplayName =
    row.display_name ??
    (typeof row.email === 'string' ? row.email.split('@')[0] : '') ??
    'Membre Cayo Nexus';

  return {
    uid: String(row.id ?? ''),
    email: String(row.email ?? ''),
    displayName: String(rawDisplayName).trim() || 'Membre Cayo Nexus',
    role: row.role as StaffRole,
    status,
    createdBy: String(row.created_by ?? ''),
    createdAt: formatTimestamp(row.created_at),
    updatedAt: formatTimestamp(row.updated_at),
  };
}

function mapSupabaseEventStaffRow(row: Record<string, unknown>): EventStaffRecord {
  return {
    id: String(row.id ?? ''),
    eventId: String(row.event_id ?? ''),
    userUid: String(row.user_uid ?? ''),
    assignedRole: row.assigned_role as EventStaffRecord['assignedRole'],
    status: row.status === 'active' ? 'active' : 'disabled',
    assignedBy: String(row.assigned_by ?? ''),
    createdAt: formatTimestamp(row.created_at),
  };
}

function mapSupabaseOrganizationRow(row: Record<string, unknown>): OrganizationRecord {
  return {
    id: String(row.id ?? ''),
    name: String(row.name ?? ''),
    clientType: (row.client_type as ClientType) ?? 'COUPLE',
    contactName: String(row.contact_name ?? ''),
    contactPhone:
      typeof row.contact_phone === 'string' && row.contact_phone ? row.contact_phone : undefined,
    contactEmail:
      typeof row.contact_email === 'string' && row.contact_email ? row.contact_email : undefined,
    notes: typeof row.notes === 'string' && row.notes ? row.notes : undefined,
    address: typeof row.address === 'string' && row.address ? row.address : undefined,
    ownerUid: String(row.owner_uid ?? ''),
    status: (row.status as OrganizationStatus) === 'archived' ? 'archived' : 'active',
    createdAt: formatTimestamp(row.created_at),
    updatedAt: formatTimestamp(row.updated_at),
  };
}

function mapSupabaseEventRow(
  row: Record<string, unknown>,
  activeAssignedUids: string[] = [],
): CayoEventRecord {
  const designCfg = isPlainObject(row.design_config) ? row.design_config : {};
  const invCfg = isPlainObject(row.invitation_config) ? row.invitation_config : {};

  const customColors = resolveEventCustomColorsFromRow(row);

  const ownerUid = String(row.owner_uid ?? '');
  const assignedStaffUids = Array.from(new Set([ownerUid, ...activeAssignedUids].filter(Boolean)));

  const readOptStr = (val: unknown): string | undefined =>
    typeof val === 'string' && val.length > 0 ? val : undefined;

  return {
    id: String(row.id ?? ''),
    organizationId: String(row.organization_id ?? ''),
    ownerUid,
    assignedStaffUids,
    title: String(row.name ?? ''),
    publicSlug: String(row.public_slug ?? ''),
    eventType: (row.event_type as EventType) ?? 'WEDDING',
    eventDate: formatTimestamp(row.starts_at) ?? new Date().toISOString(),
    venueName: String(row.venue_name ?? ''),
    venueAddress: readOptStr(row.venue_address),
    venueCity: readOptStr(invCfg.venueCity),
    status: (row.status as EventStatus) ?? 'draft',
    templateKey: sanitizeInvitationTemplateKey(designCfg.templateKey),
    themeVariant: (row.theme_key as InvitationThemeVariant) ?? 'champagne_espresso',
    customColors,
    cardOpacity: sanitizeCardOpacity(designCfg.cardOpacity) ?? 0.62,
    ornamentStyle: (designCfg.ornamentStyle as InvitationOrnamentStyle) ?? 'heart_dots',
    photoLayout: (designCfg.photoLayout as InvitationPhotoLayout) ?? 'arch_carousel',
    coverPhoto: readOptStr(row.cover_image_path),
    coverImageUrl:
      assertAbsoluteHttpsCoverUrl(readOptStr(row.cover_image_url)) ||
      assertAbsoluteHttpsCoverUrl(readOptStr(invCfg.coverOgSignedUrl)) ||
      undefined,
    coverVersion: readOptStr(invCfg.coverVersion) ?? readOptStr(row.updated_at),
    logoImagePath: readOptStr(row.logo_image_path),
    storyPhoto: readOptStr(designCfg.storyPhoto),
    backgroundImagePath: readOptStr(designCfg.backgroundImagePath),
    backgroundMusicPath:
      sanitizeEventAudioReference(
        readOptStr(row.background_music_path) ?? readOptStr(invCfg.backgroundMusicPath),
        { eventId: String(row.id ?? '') },
      ) || undefined,
    backgroundMusicUrl:
      sanitizeEventMusicUrl(
        readOptStr(row.background_music_url) ?? readOptStr(invCfg.backgroundMusicUrl),
      ) || undefined,
    backgroundMusicTitle:
      (readOptStr(row.background_music_title) ?? readOptStr(invCfg.backgroundMusicTitle))?.slice(
        0,
        120,
      ) || undefined,
    coupleNames: readOptStr(invCfg.coupleNames),
    introText: readOptStr(invCfg.introText),
    storyTitle: readOptStr(invCfg.storyTitle),
    storyText: readOptStr(invCfg.storyText),
    eventDateLabel: readOptStr(invCfg.eventDateLabel),
    eventTimeLabel: readOptStr(invCfg.eventTimeLabel),
    closingThanksText: readOptStr(invCfg.closingThanksText),
    ceremonyTitle: readOptStr(invCfg.ceremonyTitle),
    ceremonyTime: readOptStr(invCfg.ceremonyTime),
    ceremonyVenue: readOptStr(invCfg.ceremonyVenue),
    ceremonyAddress: readOptStr(invCfg.ceremonyAddress),
    ceremonyMapsUrl: readOptStr(invCfg.ceremonyMapsUrl),
    receptionTitle: readOptStr(invCfg.receptionTitle),
    receptionTime: readOptStr(invCfg.receptionTime),
    receptionVenue: readOptStr(invCfg.receptionVenue),
    receptionAddress: readOptStr(invCfg.receptionAddress),
    receptionMapsUrl: readOptStr(invCfg.receptionMapsUrl),
    rsvpNote: readOptStr(invCfg.rsvpNote),
    dressCodeTitle: readOptStr(invCfg.dressCodeTitle),
    dressCodePalette: readOptStr(invCfg.dressCodePalette),
    guestbookPrompt: readOptStr(invCfg.guestbookPrompt),
    giftTitle: readOptStr(invCfg.giftTitle),
    giftNote: readOptStr(invCfg.giftNote),
    whatsappNumber: readOptStr(invCfg.whatsappNumber),
    galleryPhotos: Array.isArray(designCfg.galleryPhotos)
      ? designCfg.galleryPhotos.map(String).filter(Boolean).slice(0, 5)
      : [],
    createdAt: formatTimestamp(row.created_at),
    updatedAt: formatTimestamp(row.updated_at),
  };
}

// ---------------------------------------------------------------------------
// 1. ÉQUIPE (SUPER_ADMIN) — SUPABASE (staff_users & event_staff)
// ---------------------------------------------------------------------------
export async function listStaffUsers(): Promise<StaffUserProfile[]> {
  const { supabase } = await requireSupabaseAuthContext();
  const { data, error } = await supabase
    .from('staff_users')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(formatSupabaseDbError(error, 'Impossible de charger les membres du personnel'));
  }

  return (data ?? []).map((row) => mapSupabaseStaffUserRow(row as Record<string, unknown>));
}

export async function listStaffInvitations(): Promise<StaffInvitationRecord[]> {
  const { supabase } = await requireSupabaseAuthContext();
  const { data, error } = await supabase
    .from('staff_invitations')
    .select('*')
    .order('created_at', { ascending: false });

  if (error || !Array.isArray(data)) {
    return [];
  }

  return data.map((raw) => {
    const row = raw as Record<string, unknown>;
    return {
      id: String(row.id ?? ''),
      email: String(row.email ?? ''),
      displayName: String(row.display_name ?? row.email ?? ''),
      role: (row.role as StaffRole) ?? UserRole.EVENT_MANAGER,
      status: (row.status as StaffInvitationRecord['status']) ?? 'pending',
      invitedBy: String(row.invited_by ?? ''),
      acceptedUid: typeof row.accepted_uid === 'string' ? row.accepted_uid : undefined,
      createdAt: formatTimestamp(row.created_at),
      updatedAt: formatTimestamp(row.updated_at),
    };
  });
}

export async function inviteStaffMember(_input: {
  email: string;
  displayName: string;
  role: StaffRole;
}): Promise<void> {
  await requireSupabaseAuthContext();
  throw new Error(
    'La création ou pré-autorisation de nouveaux comptes personnel nécessite une fonction serveur dédiée Supabase Auth.',
  );
}

export async function updateStaffInvitationStatus(
  inviteId: string,
  status: 'pending' | 'revoked',
): Promise<void> {
  const { supabase } = await requireSupabaseAuthContext();
  const { error } = await supabase
    .from('staff_invitations')
    .update({ status })
    .eq('id', inviteId);

  if (error) {
    throw new Error(
      formatSupabaseDbError(error, 'Impossible de mettre à jour la pré-autorisation'),
    );
  }
}

export async function updateStaffUserAccount(
  targetUid: string,
  updates: { role?: StaffRole; status?: UserStatus; displayName?: string },
): Promise<void> {
  const { supabase } = await requireSupabaseAuthContext();

  const { data: existing, error: readErr } = await supabase
    .from('staff_users')
    .select('*')
    .eq('id', targetUid)
    .maybeSingle();

  if (readErr) {
    throw new Error(formatSupabaseDbError(readErr, 'Impossible de lire le profil du collaborateur'));
  }
  if (!existing) {
    throw new Error('Compte collaborateur introuvable dans staff_users.');
  }

  const patch: Record<string, unknown> = {};

  if (updates.role !== undefined) {
    patch.role = updates.role;
  }

  if (updates.status !== undefined) {
    patch.status = updates.status;
  }

  if (updates.displayName !== undefined) {
    patch.display_name = updates.displayName.trim().slice(0, 120);
  }

  if (Object.keys(patch).length === 0) return;

  const { error: updateErr } = await supabase
    .from('staff_users')
    .update(patch)
    .eq('id', targetUid);

  if (updateErr) {
    throw new Error(formatSupabaseDbError(updateErr, 'Échec de mise à jour du compte collaborateur'));
  }
}

export async function listEventStaffAssignments(eventId?: string): Promise<EventStaffRecord[]> {
  const { supabase } = await requireSupabaseAuthContext();
  let queryBuilder = supabase
    .from('event_staff')
    .select('*')
    .order('created_at', { ascending: false });

  if (eventId) {
    queryBuilder = queryBuilder.eq('event_id', eventId);
  }

  const { data, error } = await queryBuilder;
  if (error) {
    throw new Error(
      formatSupabaseDbError(error, 'Impossible de charger les affectations aux événements'),
    );
  }

  return (data ?? []).map((row) => mapSupabaseEventStaffRow(row as Record<string, unknown>));
}

export async function assignStaffToEvent(input: {
  eventId: string;
  userUid: string;
  assignedRole: UserRole.EVENT_MANAGER | UserRole.GATEKEEPER;
}): Promise<void> {
  const { supabase, uid } = await requireSupabaseAuthContext();

  const { data: existing, error: lookupErr } = await supabase
    .from('event_staff')
    .select('id')
    .eq('event_id', input.eventId)
    .eq('user_uid', input.userUid)
    .maybeSingle();

  if (lookupErr) {
    throw new Error(
      formatSupabaseDbError(lookupErr, 'Impossible de vérifier l’affectation existante'),
    );
  }

  if (existing && typeof existing.id === 'string') {
    const { error: updateErr } = await supabase
      .from('event_staff')
      .update({
        assigned_role: input.assignedRole,
        status: 'active',
        assigned_by: uid,
      })
      .eq('id', existing.id);

    if (updateErr) {
      throw new Error(formatSupabaseDbError(updateErr, 'Impossible de réactiver l’affectation'));
    }
    return;
  }

  const { error: insertErr } = await supabase.from('event_staff').insert({
    event_id: input.eventId,
    user_uid: input.userUid,
    assigned_role: input.assignedRole,
    status: 'active',
    assigned_by: uid,
  });

  if (insertErr) {
    if (insertErr.code === '23505') {
      const { error: retryErr } = await supabase
        .from('event_staff')
        .update({
          assigned_role: input.assignedRole,
          status: 'active',
          assigned_by: uid,
        })
        .eq('event_id', input.eventId)
        .eq('user_uid', input.userUid);

      if (retryErr) {
        throw new Error(formatSupabaseDbError(retryErr, 'Échec de l’affectation à l’événement'));
      }
      return;
    }
    throw new Error(formatSupabaseDbError(insertErr, 'Échec de l’affectation à l’événement'));
  }
}

export async function revokeStaffFromEvent(eventId: string, userUid: string): Promise<void> {
  const { supabase } = await requireSupabaseAuthContext();
  const { error } = await supabase
    .from('event_staff')
    .update({ status: 'disabled' })
    .eq('event_id', eventId)
    .eq('user_uid', userUid);

  if (error) {
    throw new Error(formatSupabaseDbError(error, 'Impossible de révoquer cette affectation'));
  }
}

// ---------------------------------------------------------------------------
// 2. CLIENTS (ORGANIZATIONS) — SUPABASE
// ---------------------------------------------------------------------------
export async function listOrganizations(): Promise<OrganizationRecord[]> {
  const { supabase } = await requireSupabaseAuthContext();
  const { data, error } = await supabase
    .from('organizations')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(formatSupabaseDbError(error, 'Impossible de charger les clients'));
  }

  return (data ?? []).map((row) => mapSupabaseOrganizationRow(row as Record<string, unknown>));
}

export async function createOrganization(input: {
  name: string;
  clientType: ClientType;
  contactName: string;
  contactPhone?: string;
  contactEmail?: string;
  notes?: string;
  address?: string;
}): Promise<OrganizationRecord> {
  const { supabase, uid } = await requireSupabaseAuthContext();

  const { data, error } = await supabase
    .from('organizations')
    .insert({
      name: input.name.trim().slice(0, 140),
      client_type: input.clientType,
      contact_name: input.contactName.trim().slice(0, 120),
      contact_phone: input.contactPhone?.trim().slice(0, 32) || null,
      contact_email: input.contactEmail?.trim().slice(0, 160) || null,
      notes: input.notes?.trim().slice(0, 500) || null,
      address: input.address?.trim().slice(0, 240) || null,
      metadata: {},
      owner_uid: uid,
      status: 'active',
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(formatSupabaseDbError(error ?? {}, 'Impossible de créer la fiche client'));
  }

  return mapSupabaseOrganizationRow(data as Record<string, unknown>);
}

export async function updateOrganization(
  id: string,
  updates: {
    name?: string;
    clientType?: ClientType;
    contactName?: string;
    contactPhone?: string;
    contactEmail?: string;
    notes?: string;
    address?: string;
    status?: OrganizationStatus;
  },
): Promise<void> {
  const { supabase } = await requireSupabaseAuthContext();

  const patch: Record<string, unknown> = {};
  if (updates.name !== undefined) patch.name = updates.name.trim().slice(0, 140);
  if (updates.clientType !== undefined) patch.client_type = updates.clientType;
  if (updates.contactName !== undefined) patch.contact_name = updates.contactName.trim().slice(0, 120);
  if (updates.contactPhone !== undefined) {
    patch.contact_phone = updates.contactPhone.trim().slice(0, 32) || null;
  }
  if (updates.contactEmail !== undefined) {
    patch.contact_email = updates.contactEmail.trim().slice(0, 160) || null;
  }
  if (updates.notes !== undefined) {
    patch.notes = updates.notes.trim().slice(0, 500) || null;
  }
  if (updates.address !== undefined) {
    patch.address = updates.address.trim().slice(0, 240) || null;
  }
  if (updates.status !== undefined) patch.status = updates.status;

  if (Object.keys(patch).length === 0) return;

  const { data, error } = await supabase
    .from('organizations')
    .update(patch)
    .eq('id', id)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new Error(formatSupabaseDbError(error, 'Impossible de mettre à jour la fiche client'));
  }
  if (!data) {
    throw new Error('Client introuvable ou mise à jour non autorisée.');
  }
}

// ---------------------------------------------------------------------------
// 3. ÉVÉNEMENTS (CAYO EVENTS) — SUPABASE
// ---------------------------------------------------------------------------
function buildRandomSlugSuffix(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 6);
  }
  return Math.random().toString(36).slice(2, 8);
}

export async function listEvents(): Promise<CayoEventRecord[]> {
  const { supabase } = await requireSupabaseAuthContext();
  const [eventsRes, staffRes] = await Promise.all([
    supabase.from('events').select('*').order('starts_at', { ascending: false }),
    supabase.from('event_staff').select('event_id, user_uid, status').eq('status', 'active'),
  ]);

  if (eventsRes.error) {
    throw new Error(formatSupabaseDbError(eventsRes.error, 'Impossible de charger les événements'));
  }

  const assignedByEvent = new Map<string, string[]>();
  if (!staffRes.error && Array.isArray(staffRes.data)) {
    for (const row of staffRes.data as Array<{ event_id?: string; user_uid?: string }>) {
      if (!row.event_id || !row.user_uid) continue;
      const list = assignedByEvent.get(row.event_id) ?? [];
      list.push(row.user_uid);
      assignedByEvent.set(row.event_id, list);
    }
  }

  const rows = eventsRes.data ?? [];
  const missingCoverUrlIds: string[] = [];

  const mapped = rows.map((row) => {
    const r = row as Record<string, unknown>;
    const eventId = String(r.id ?? '');
    const invCfg = isPlainObject(r.invitation_config) ? r.invitation_config : {};
    const hasPath = typeof r.cover_image_path === 'string' && r.cover_image_path.trim().length > 0;
    const hasUrl =
      (typeof r.cover_image_url === 'string' && r.cover_image_url.trim().startsWith('https://')) ||
      (typeof invCfg.coverOgSignedUrl === 'string' &&
        invCfg.coverOgSignedUrl.trim().startsWith('https://'));
    if (eventId && hasPath && !hasUrl) {
      missingCoverUrlIds.push(eventId);
    }
    return mapSupabaseEventRow(r, assignedByEvent.get(eventId) ?? []);
  });

  if (missingCoverUrlIds.length > 0) {
    for (const id of missingCoverUrlIds.slice(0, 5)) {
      void syncEventSnapshotsToPublicInvitations(id).catch(() => undefined);
    }
  }

  return mapped;
}

export async function getEventById(eventId: string): Promise<CayoEventRecord | null> {
  const { supabase } = await requireSupabaseAuthContext();
  const [eventRes, staffRes] = await Promise.all([
    supabase.from('events').select('*').eq('id', eventId).maybeSingle(),
    supabase
      .from('event_staff')
      .select('user_uid')
      .eq('event_id', eventId)
      .eq('status', 'active'),
  ]);

  if (eventRes.error) {
    throw new Error(formatSupabaseDbError(eventRes.error, 'Impossible de charger cet événement'));
  }
  if (!eventRes.data) return null;

  const assignedUids = !staffRes.error && Array.isArray(staffRes.data)
    ? staffRes.data.map((r) => String((r as { user_uid?: string }).user_uid ?? '')).filter(Boolean)
    : [];

  return mapSupabaseEventRow(eventRes.data as Record<string, unknown>, assignedUids);
}

export async function createEvent(input: {
  organizationId: string;
  title: string;
  eventType: EventType;
  eventDateIso: string;
  venueName: string;
  venueAddress?: string;
  venueCity?: string;
  coupleNames?: string;
  eventDateLabel?: string;
  ceremonyTitle?: string;
  ceremonyVenue?: string;
  ceremonyAddress?: string;
  ceremonyTime?: string;
  ceremonyMapsUrl?: string;
  receptionTitle?: string;
  receptionVenue?: string;
  receptionAddress?: string;
  receptionTime?: string;
  receptionMapsUrl?: string;
  introText?: string;
  storyText?: string;
  whatsappNumber?: string;
  templateKey?: InvitationTemplateKey;
  themeVariant?: InvitationThemeVariant;
  coverPhoto?: string;
}): Promise<CayoEventRecord> {
  const { supabase, uid } = await requireSupabaseAuthContext();

  const dateObj = new Date(input.eventDateIso);
  const safeDate = Number.isNaN(dateObj.getTime()) ? new Date() : dateObj;
  const dateLabel = formatDateLongFr(safeDate.toISOString());
  const cleanTitle = input.title.trim().slice(0, 160);
  const cleanVenueName = input.venueName.trim().slice(0, 160);
  const cleanVenueAddress = input.venueAddress?.trim().slice(0, 240) || null;
  const cleanVenueCity = input.venueCity?.trim().slice(0, 100) || '';
  const resolvedReceptionTime = (input.receptionTime?.trim() || '19h00').slice(0, 40);

  const designConfig: Record<string, unknown> = {
    templateKey: sanitizeInvitationTemplateKey(input.templateKey),
    cardOpacity: 0.62,
    ornamentStyle: 'heart_dots' as InvitationOrnamentStyle,
    photoLayout: 'arch_carousel' as InvitationPhotoLayout,
    storyPhoto: '',
    backgroundImagePath: '',
    galleryPhotos: [],
  };

  const invitationConfig: Record<string, unknown> = {
    venueCity: cleanVenueCity,
    coupleNames: (input.coupleNames?.trim() || cleanTitle).slice(0, 160),
    introText: (
      input.introText?.trim() ||
      'Les familles ont l’immense joie de vous inviter à célébrer ce moment unique à nos côtés.'
    ).slice(0, 500),
    storyTitle: 'Notre histoire',
    storyText: (input.storyText?.trim() || '').slice(0, 1200),
    eventDateLabel: (input.eventDateLabel?.trim() || `Le ${dateLabel}`).slice(0, 100),
    eventTimeLabel: resolvedReceptionTime,
    closingThanksText: 'Merci de faire partie de notre histoire',
    ceremonyTitle: (input.ceremonyTitle?.trim() || '').slice(0, 80),
    ceremonyTime: (input.ceremonyTime?.trim() || '').slice(0, 40),
    ceremonyVenue: (input.ceremonyVenue?.trim() || '').slice(0, 160),
    ceremonyAddress: (input.ceremonyAddress?.trim() || '').slice(0, 200),
    ceremonyMapsUrl: sanitizeMapsUrl(input.ceremonyMapsUrl),
    receptionTitle: (input.receptionTitle?.trim() || 'Soirée').slice(0, 80),
    receptionTime: resolvedReceptionTime,
    receptionVenue: (input.receptionVenue?.trim() || cleanVenueName).slice(0, 160),
    receptionAddress: (input.receptionAddress?.trim() || cleanVenueAddress || cleanVenueCity).slice(
      0,
      200,
    ),
    receptionMapsUrl: sanitizeMapsUrl(input.receptionMapsUrl),
    rsvpNote: 'Veuillez confirmer le nombre de personnes présentes selon votre invitation.',
    guestbookPrompt:
      'Laissez-nous un petit mot... Un message, un souvenir, un conseil ou un mot doux... Chaque mot que vous laisserez dans ce livre aura une place dans notre cœur.',
    giftTitle: 'Liste de cadeaux',
    giftNote: 'Votre présence et vos prières sont le plus beau des présents.',
    whatsappNumber: input.whatsappNumber?.trim().slice(0, 32) || '',
  };

  const basePayload = {
    organization_id: input.organizationId,
    owner_uid: uid,
    name: cleanTitle,
    event_type: input.eventType,
    starts_at: safeDate.toISOString(),
    venue_name: cleanVenueName,
    venue_address: cleanVenueAddress,
    status: 'draft' as EventStatus,
    cover_image_path: sanitizePhotoReference(input.coverPhoto) || null,
    logo_image_path: null,
    theme_key: input.themeVariant ?? ('champagne_espresso' as InvitationThemeVariant),
    primary_color: null,
    secondary_color: null,
    design_config: designConfig,
    invitation_config: invitationConfig,
    settings: {},
  };

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const publicSlug = `${slugifyText(cleanTitle)}-${buildRandomSlugSuffix()}`.slice(0, 100);
    const { data, error } = await supabase
      .from('events')
      .insert({
        ...basePayload,
        public_slug: publicSlug,
      })
      .select('*')
      .single();

    if (!error && data) {
      return mapSupabaseEventRow(data as Record<string, unknown>, []);
    }

    if (error?.code === '23505' && attempt < 2) {
      continue;
    }

    throw new Error(formatSupabaseDbError(error ?? {}, 'Impossible de créer l’événement'));
  }

  throw new Error('Impossible de générer un lien public unique pour cet événement.');
}

export async function updateEvent(
  eventId: string,
  updates: SupabaseEventUpdateInput,
): Promise<void> {
  const { supabase } = await requireSupabaseAuthContext();

  const { data: existing, error: readErr } = await supabase
    .from('events')
    .select('*')
    .eq('id', eventId)
    .maybeSingle();

  if (readErr) {
    throw new Error(formatSupabaseDbError(readErr, 'Impossible de lire l’événement avant modification'));
  }
  if (!existing) {
    throw new Error('Événement introuvable ou accès refusé.');
  }

  const patch = buildSupabaseEventUpdatePatch(existing as Record<string, unknown>, updates);

  if (Object.keys(patch).length === 0) return;

  let { data: updatedRow, error: updateErr } = await supabase
    .from('events')
    .update(patch)
    .eq('id', eventId)
    .select('id')
    .maybeSingle();

  if (
    updateErr &&
    ('cover_image_url' in patch ||
      'background_music_path' in patch ||
      'background_music_url' in patch ||
      'background_music_title' in patch)
  ) {
    const code = String(updateErr.code ?? '');
    const msg = String(updateErr.message ?? '').toLowerCase();
    if (
      code === '42703' ||
      code === 'PGRST204' ||
      msg.includes('cover_image_url') ||
      msg.includes('background_music_')
    ) {
      const fallbackPatch = { ...patch };
      if (msg.includes('cover_image_url') || code === '42703' || code === 'PGRST204') {
        delete fallbackPatch.cover_image_url;
      }
      if (msg.includes('background_music_') || code === '42703' || code === 'PGRST204') {
        delete fallbackPatch.background_music_path;
        delete fallbackPatch.background_music_url;
        delete fallbackPatch.background_music_title;
      }
      const retry = await supabase
        .from('events')
        .update(fallbackPatch)
        .eq('id', eventId)
        .select('id')
        .maybeSingle();
      updatedRow = retry.data;
      updateErr = retry.error;
    }
  }

  if (updateErr) {
    throw new Error(formatSupabaseDbError(updateErr, 'Échec de mise à jour de l’événement'));
  }
  if (!updatedRow) {
    throw new Error('Événement introuvable ou mise à jour non autorisée.');
  }

  const existingRecord = existing as Record<string, unknown>;
  const hasNewCoverPath =
    typeof updates.coverPhoto === 'string' && updates.coverPhoto.trim().length > 0;
  const suppliedValidCoverUrl =
    typeof updates.coverImageUrl === 'string' &&
    Boolean(assertAbsoluteHttpsCoverUrl(updates.coverImageUrl));
  const needsCoverSync =
    (hasNewCoverPath && !suppliedValidCoverUrl) ||
    (updates.coverPhoto === undefined &&
      typeof existingRecord.cover_image_path === 'string' &&
      existingRecord.cover_image_path.trim().length > 0 &&
      !assertAbsoluteHttpsCoverUrl(
        typeof existingRecord.cover_image_url === 'string' ? existingRecord.cover_image_url : '',
      ));

  if (needsCoverSync) {
    await syncEventSnapshotsToPublicInvitations(eventId).catch(() => undefined);
  }
}

export async function duplicateEvent(eventId: string): Promise<CayoEventRecord> {
  const { supabase, uid } = await requireSupabaseAuthContext();

  const { data: sourceRaw, error: readErr } = await supabase
    .from('events')
    .select('*')
    .eq('id', eventId)
    .maybeSingle();

  if (readErr) {
    throw new Error(formatSupabaseDbError(readErr, 'Impossible de lire l’événement source'));
  }
  if (!sourceRaw) {
    throw new Error('Événement source introuvable.');
  }

  const src = sourceRaw as Record<string, unknown>;
  const sourceTitle = String(src.name ?? 'Événement');
  const copyTitle = `${sourceTitle} (Copie)`.slice(0, 160);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const publicSlug = `${slugifyText(copyTitle)}-${buildRandomSlugSuffix()}`.slice(0, 100);
    const insertPayload = buildSupabaseEventDuplicatePayload(src, uid, publicSlug);
    const { data: created, error: insertErr } = await supabase
      .from('events')
      .insert(insertPayload)
      .select('*')
      .single();

    if (!insertErr && created) {
      return mapSupabaseEventRow(created as Record<string, unknown>, []);
    }

    if (insertErr?.code === '23505' && attempt < 2) {
      continue;
    }

    throw new Error(formatSupabaseDbError(insertErr ?? {}, 'Impossible de dupliquer cet événement'));
  }

  throw new Error('Impossible de générer un lien public unique pour la duplication.');
}

export async function syncEventSnapshotsToPublicInvitations(eventId: string): Promise<void> {
  const { supabase } = await requireSupabaseAuthContext();
  const { data: evRow, error } = await supabase
    .from('events')
    .select('id, cover_image_path, cover_image_url, invitation_config')
    .eq('id', eventId)
    .maybeSingle();

  if (error || !evRow) return;

  const row = evRow as Record<string, unknown>;
  const coverPath = typeof row.cover_image_path === 'string' ? row.cover_image_path.trim() : '';
  const currentCoverUrl = assertAbsoluteHttpsCoverUrl(
    typeof row.cover_image_url === 'string' ? row.cover_image_url : '',
  );
  const invCfg = isPlainObject(row.invitation_config) ? { ...row.invitation_config } : {};

  const tryUpdateCoverImageUrlColumn = async (nextUrl: string | null) => {
    try {
      const { error: colErr } = await supabase
        .from('events')
        .update({ cover_image_url: nextUrl })
        .eq('id', eventId);
      if (colErr) {
        const msg = String(colErr.message ?? '').toLowerCase();
        if (colErr.code !== '42703' && colErr.code !== 'PGRST204' && !msg.includes('cover_image_url')) {
          console.warn('[Cayo Nexus] Sync cover_image_url:', colErr.message);
        }
      }
    } catch {
      // Tolère l'absence temporaire de la colonne cover_image_url avant exécution de la migration SQL
    }
  };

  if (!coverPath) {
    if ('coverOgSignedUrl' in invCfg) {
      delete invCfg.coverOgSignedUrl;
      await supabase.from('events').update({ invitation_config: invCfg }).eq('id', eventId);
    }
    await tryUpdateCoverImageUrlColumn(null);
    return;
  }

  // Si on a déjà une URL publique permanente du bucket public event-covers, inutile de la réécrire
  if (currentCoverUrl.includes('/storage/v1/object/public/event-covers/')) {
    if (invCfg.coverOgSignedUrl !== currentCoverUrl || !invCfg.coverVersion) {
      invCfg.coverOgSignedUrl = currentCoverUrl;
      invCfg.coverVersion =
        typeof invCfg.coverVersion === 'string' && invCfg.coverVersion
          ? invCfg.coverVersion
          : String(Date.now());
      await supabase.from('events').update({ invitation_config: invCfg }).eq('id', eventId);
    }
    return;
  }

  const nextVersion =
    typeof invCfg.coverVersion === 'string' && invCfg.coverVersion.trim()
      ? invCfg.coverVersion.trim()
      : String(Date.now());
  const resolvedCoverUrl = await ensurePublicCoverUrlFromStoragePath(
    coverPath,
    eventId,
    nextVersion,
  ).catch(() => '');
  const safeCoverUrl = assertAbsoluteHttpsCoverUrl(resolvedCoverUrl);

  if (safeCoverUrl) {
    if (invCfg.coverOgSignedUrl !== safeCoverUrl || invCfg.coverVersion !== nextVersion) {
      invCfg.coverOgSignedUrl = safeCoverUrl;
      invCfg.coverVersion = nextVersion;
      await supabase.from('events').update({ invitation_config: invCfg }).eq('id', eventId);
    }
    await tryUpdateCoverImageUrlColumn(safeCoverUrl);
  }
}

// ---------------------------------------------------------------------------
// 4. PROGRAMME (PROGRAM ITEMS) — SUPABASE
// ---------------------------------------------------------------------------
function encodeProgramDescription(timeLabel: string, description?: string): string | null {
  const cleanTime = timeLabel.trim().slice(0, 40);
  const cleanDesc = (description ?? '').trim().slice(0, 400);
  return JSON.stringify({
    __tl: cleanTime,
    text: cleanDesc,
  });
}

function decodeProgramRow(
  row: Record<string, unknown>,
  fallbackOwnerUid = '',
): ProgramItemRecord {
  const rawDesc = typeof row.description === 'string' ? row.description : '';
  let timeLabel = '';
  let description: string | undefined;

  if (rawDesc.startsWith('{"__tl":')) {
    try {
      const parsed = JSON.parse(rawDesc) as { __tl?: unknown; text?: unknown };
      timeLabel = typeof parsed.__tl === 'string' ? parsed.__tl : '';
      description =
        typeof parsed.text === 'string' && parsed.text.length > 0 ? parsed.text : undefined;
    } catch {
      description = rawDesc || undefined;
    }
  } else {
    description = rawDesc || undefined;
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
  }

  return {
    id: String(row.id ?? ''),
    eventId: String(row.event_id ?? ''),
    ownerUid: fallbackOwnerUid,
    assignedStaffUids: fallbackOwnerUid ? [fallbackOwnerUid] : [],
    title: String(row.title ?? ''),
    timeLabel,
    description,
    sortOrder: typeof row.sort_order === 'number' ? row.sort_order : 0,
  };
}

function parseProgramTimeToIso(eventDateIso: string, timeLabel: string): string | null {
  const m = timeLabel.trim().match(/^(\d{1,2})\s*[hH:]\s*(\d{2})$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;

  const base = new Date(eventDateIso);
  const d = Number.isNaN(base.getTime()) ? new Date() : base;
  const iso = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hh, mm, 0, 0),
  );
  return iso.toISOString();
}

export async function listProgramItems(eventId: string): Promise<ProgramItemRecord[]> {
  const { supabase, uid } = await requireSupabaseAuthContext();
  const { data, error } = await supabase
    .from('program_items')
    .select('*')
    .eq('event_id', eventId)
    .order('sort_order', { ascending: true });

  if (error) {
    throw new Error(formatSupabaseDbError(error, 'Impossible de charger le programme'));
  }

  return (data ?? []).map((row) => decodeProgramRow(row as Record<string, unknown>, uid));
}

export async function createProgramItem(input: {
  event: CayoEventRecord;
  title: string;
  timeLabel: string;
  description?: string;
  sortOrder: number;
}): Promise<ProgramItemRecord> {
  const { supabase, uid } = await requireSupabaseAuthContext();
  const cleanTitle = input.title.trim().slice(0, 120);
  const cleanTime = input.timeLabel.trim().slice(0, 40);
  const cleanOrder = Math.max(0, Math.min(100, Math.round(input.sortOrder)));
  const startsAtIso = parseProgramTimeToIso(input.event.eventDate, cleanTime);

  const { data, error } = await supabase
    .from('program_items')
    .insert({
      event_id: input.event.id,
      title: cleanTitle,
      description: encodeProgramDescription(cleanTime, input.description),
      sort_order: cleanOrder,
      starts_at: startsAtIso,
      ends_at: null,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(formatSupabaseDbError(error ?? {}, 'Impossible d’ajouter cette étape'));
  }

  return decodeProgramRow(data as Record<string, unknown>, uid);
}

export async function updateProgramItem(
  itemId: string,
  eventId: string,
  updates: { title: string; timeLabel: string; description?: string; sortOrder: number },
): Promise<void> {
  const { supabase } = await requireSupabaseAuthContext();
  const { data: evRow } = await supabase
    .from('events')
    .select('starts_at')
    .eq('id', eventId)
    .maybeSingle();

  const startsAtIso = parseProgramTimeToIso(
    typeof (evRow as { starts_at?: unknown } | null)?.starts_at === 'string'
      ? String((evRow as { starts_at: string }).starts_at)
      : new Date().toISOString(),
    updates.timeLabel,
  );

  const { error } = await supabase
    .from('program_items')
    .update({
      title: updates.title.trim().slice(0, 120),
      description: encodeProgramDescription(updates.timeLabel, updates.description),
      sort_order: Math.max(0, Math.min(100, Math.round(updates.sortOrder))),
      starts_at: startsAtIso,
    })
    .eq('id', itemId)
    .eq('event_id', eventId);

  if (error) {
    throw new Error(formatSupabaseDbError(error, 'Impossible de modifier cette étape du programme'));
  }
}

export async function deleteProgramItem(itemId: string, eventId: string): Promise<void> {
  const { supabase } = await requireSupabaseAuthContext();
  const { error } = await supabase
    .from('program_items')
    .delete()
    .eq('id', itemId)
    .eq('event_id', eventId);

  if (error) {
    throw new Error(formatSupabaseDbError(error, 'Impossible de supprimer cette étape'));
  }
}

// ---------------------------------------------------------------------------
// 5. BOISSONS (DRINK OPTIONS) — SUPABASE
// ---------------------------------------------------------------------------
function mapSupabaseDrinkRow(
  row: Record<string, unknown>,
  fallbackOwnerUid = '',
): DrinkOptionRecord {
  const rawCat = String(row.category ?? 'soft').toLowerCase();
  const category: DrinkCategory =
    rawCat === 'alcohol' || rawCat === 'alcoholic' ? 'alcohol' : 'soft';

  return {
    id: String(row.id ?? ''),
    eventId: String(row.event_id ?? ''),
    ownerUid: fallbackOwnerUid,
    assignedStaffUids: fallbackOwnerUid ? [fallbackOwnerUid] : [],
    label: String(row.name ?? ''),
    category,
    isActive: Boolean(row.is_available ?? true),
  };
}

export async function listDrinkOptions(eventId: string): Promise<DrinkOptionRecord[]> {
  const { supabase, uid } = await requireSupabaseAuthContext();
  const { data, error } = await supabase
    .from('drink_options')
    .select('*')
    .eq('event_id', eventId)
    .order('name', { ascending: true });

  if (error) {
    throw new Error(formatSupabaseDbError(error, 'Impossible de charger les boissons'));
  }

  return (data ?? [])
    .map((row) => mapSupabaseDrinkRow(row as Record<string, unknown>, uid))
    .sort((a, b) => a.label.localeCompare(b.label, 'fr'));
}

export async function createDrinkOption(input: {
  event: CayoEventRecord;
  label: string;
  category: DrinkCategory;
}): Promise<DrinkOptionRecord> {
  const { supabase, uid } = await requireSupabaseAuthContext();
  const cleanName = input.label.trim().slice(0, 80);

  let { data, error } = await supabase
    .from('drink_options')
    .insert({
      event_id: input.event.id,
      name: cleanName,
      category: input.category,
      is_available: true,
      sort_order: 0,
    })
    .select('*')
    .single();

  if (error?.code === '23514') {
    const mappedCategory = input.category === 'alcohol' ? 'alcoholic' : 'non_alcoholic';
    const retry = await supabase
      .from('drink_options')
      .insert({
        event_id: input.event.id,
        name: cleanName,
        category: mappedCategory,
        is_available: true,
        sort_order: 0,
      })
      .select('*')
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) {
    throw new Error(formatSupabaseDbError(error ?? {}, 'Impossible d’ajouter la boisson'));
  }

  return mapSupabaseDrinkRow(data as Record<string, unknown>, uid);
}

export async function toggleDrinkOption(
  optionId: string,
  eventId: string,
  isActive: boolean,
): Promise<void> {
  const { supabase } = await requireSupabaseAuthContext();
  const { error } = await supabase
    .from('drink_options')
    .update({ is_available: isActive })
    .eq('id', optionId)
    .eq('event_id', eventId);

  if (error) {
    throw new Error(formatSupabaseDbError(error, 'Impossible de modifier cette boisson'));
  }
}

export async function deleteDrinkOption(optionId: string, eventId: string): Promise<void> {
  const { supabase } = await requireSupabaseAuthContext();
  const { error } = await supabase
    .from('drink_options')
    .delete()
    .eq('id', optionId)
    .eq('event_id', eventId);

  if (error) {
    throw new Error(formatSupabaseDbError(error, 'Impossible de supprimer cette boisson'));
  }
}

// ---------------------------------------------------------------------------
// 6. TABLES DE RÉCEPTION (SEATING TABLES) — SUPABASE
// ---------------------------------------------------------------------------
function mapSupabaseSeatingTableRow(
  row: Record<string, unknown>,
  fallbackOwnerUid = '',
): SeatingTableRecord {
  return {
    id: String(row.id ?? ''),
    eventId: String(row.event_id ?? ''),
    ownerUid: fallbackOwnerUid,
    assignedStaffUids: fallbackOwnerUid ? [fallbackOwnerUid] : [],
    name: String(row.name ?? ''),
    capacity: typeof row.capacity === 'number' ? row.capacity : 10,
    zone: typeof row.notes === 'string' && row.notes ? row.notes : undefined,
    createdAt: formatTimestamp(row.created_at),
  };
}

export async function listSeatingTables(eventId: string): Promise<SeatingTableRecord[]> {
  const { supabase, uid } = await requireSupabaseAuthContext();
  const { data, error } = await supabase
    .from('seating_tables')
    .select('*')
    .eq('event_id', eventId)
    .order('name', { ascending: true });

  if (error) {
    throw new Error(formatSupabaseDbError(error, 'Impossible de charger les tables'));
  }

  return (data ?? [])
    .map((row) => mapSupabaseSeatingTableRow(row as Record<string, unknown>, uid))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

export async function createSeatingTable(input: {
  event: CayoEventRecord;
  name: string;
  capacity: number;
  zone?: string;
}): Promise<SeatingTableRecord> {
  const { supabase, uid } = await requireSupabaseAuthContext();
  const { data, error } = await supabase
    .from('seating_tables')
    .insert({
      event_id: input.event.id,
      name: input.name.trim().slice(0, 80),
      capacity: Math.max(1, Math.min(50, Math.round(input.capacity))),
      notes: input.zone?.trim().slice(0, 80) || null,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(formatSupabaseDbError(error ?? {}, 'Impossible de créer la table'));
  }

  return mapSupabaseSeatingTableRow(data as Record<string, unknown>, uid);
}

export async function deleteSeatingTable(tableId: string): Promise<void> {
  const { supabase } = await requireSupabaseAuthContext();
  const { error } = await supabase.from('seating_tables').delete().eq('id', tableId);

  if (error) {
    throw new Error(formatSupabaseDbError(error, 'Impossible de supprimer cette table'));
  }
}

// ---------------------------------------------------------------------------
// 7. INVITATIONS & INVITÉS — SUPABASE
// ---------------------------------------------------------------------------
function mapSupabaseInvitationRow(
  row: Record<string, unknown>,
  tableNameById: Map<string, string>,
  fallbackOwnerUid = '',
): InvitationRecord {
  const meta = isPlainObject(row.metadata) ? row.metadata : {};
  const seatingTableId =
    typeof row.seating_table_id === 'string' ? row.seating_table_id : '';
  const resolvedTableName =
    (seatingTableId && tableNameById.get(seatingTableId)) ||
    (typeof meta.tableName === 'string' && meta.tableName ? meta.tableName : undefined);

  return {
    id: String(row.id ?? ''),
    eventId: String(row.event_id ?? ''),
    ownerUid: fallbackOwnerUid,
    assignedStaffUids: fallbackOwnerUid ? [fallbackOwnerUid] : [],
    publicToken: String(row.public_token ?? ''),
    shortCode: String(row.short_code ?? ''),
    guestName: typeof row.guest_name === 'string' ? row.guest_name : undefined,
    tableName: resolvedTableName,
    invitationType: (row.invitation_type as InvitationType) ?? 'solo',
    maxEntries: typeof row.max_entries === 'number' ? row.max_entries : 1,
    validatedEntries: typeof row.validated_entries === 'number' ? row.validated_entries : 0,
    rsvpStatus: (row.rsvp_status as RsvpStatus) ?? 'pending',
    qrVersion: typeof row.qr_version === 'number' ? row.qr_version : 1,
    status: (row.status as InvitationRecord['status']) ?? 'active',
    lastScanLogId: typeof meta.lastScanLogId === 'string' ? meta.lastScanLogId : undefined,
    createdAt: formatTimestamp(row.created_at),
    updatedAt: formatTimestamp(row.updated_at),
  };
}

export async function listInvitationsByEvent(eventId: string): Promise<InvitationRecord[]> {
  const { supabase, uid } = await requireSupabaseAuthContext();
  const [invRes, tablesRes] = await Promise.all([
    supabase
      .from('invitations')
      .select('*')
      .eq('event_id', eventId)
      .order('created_at', { ascending: false }),
    supabase.from('seating_tables').select('id, name').eq('event_id', eventId),
  ]);

  if (invRes.error) {
    throw new Error(formatSupabaseDbError(invRes.error, 'Impossible de charger les invitations'));
  }

  const tableNameById = new Map<string, string>();
  if (!tablesRes.error && Array.isArray(tablesRes.data)) {
    for (const t of tablesRes.data as Array<{ id?: string; name?: string }>) {
      if (t.id && t.name) tableNameById.set(t.id, t.name);
    }
  }

  return (invRes.data ?? []).map((row) =>
    mapSupabaseInvitationRow(row as Record<string, unknown>, tableNameById, uid),
  );
}

export async function listGuestsByEvent(eventId: string): Promise<GuestRecord[]> {
  const { supabase, uid } = await requireSupabaseAuthContext();
  const { data: invRows, error: invErr } = await supabase
    .from('invitations')
    .select('id, seating_table_id, rsvp_status, selected_drinks')
    .eq('event_id', eventId);

  if (invErr) {
    throw new Error(formatSupabaseDbError(invErr, 'Impossible de charger les invités'));
  }
  if (!invRows || invRows.length === 0) {
    return [];
  }

  const invMap = new Map<string, Record<string, unknown>>();
  const invIds: string[] = [];
  for (const r of invRows as Array<Record<string, unknown>>) {
    const id = String(r.id ?? '');
    if (!id) continue;
    invIds.push(id);
    invMap.set(id, r);
  }

  const { data: guestRows, error: guestErr } = await supabase
    .from('guests')
    .select('*')
    .in('invitation_id', invIds)
    .order('full_name', { ascending: true });

  if (guestErr) {
    throw new Error(formatSupabaseDbError(guestErr, 'Impossible de charger les fiches invités'));
  }

  return (guestRows ?? [])
    .map((raw) => {
      const g = raw as Record<string, unknown>;
      const invitationId = String(g.invitation_id ?? '');
      const inv = invMap.get(invitationId);
      return {
        id: String(g.id ?? ''),
        eventId,
        invitationId,
        ownerUid: uid,
        assignedStaffUids: [uid],
        fullName: String(g.full_name ?? ''),
        phone: typeof g.phone === 'string' && g.phone ? g.phone : undefined,
        tableId:
          inv && typeof inv.seating_table_id === 'string' && inv.seating_table_id
            ? inv.seating_table_id
            : undefined,
        rsvpStatus: (inv?.rsvp_status as RsvpStatus) ?? 'pending',
        selectedDrinks: Array.isArray(inv?.selected_drinks)
          ? inv.selected_drinks.map(String)
          : [],
        createdAt: formatTimestamp(g.created_at),
        updatedAt: formatTimestamp(g.updated_at),
      };
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'fr'));
}

export async function listCompanionsByEvent(eventId: string): Promise<CompanionRecord[]> {
  const { supabase, uid } = await requireSupabaseAuthContext();
  const { data: invRows, error: invErr } = await supabase
    .from('invitations')
    .select('id')
    .eq('event_id', eventId);

  if (invErr) {
    throw new Error(formatSupabaseDbError(invErr, 'Impossible de charger les accompagnateurs'));
  }
  if (!invRows || invRows.length === 0) {
    return [];
  }

  const invIds = invRows.map((r) => String((r as { id?: unknown }).id ?? '')).filter(Boolean);
  if (invIds.length === 0) return [];

  const { data: compRows, error: compErr } = await supabase
    .from('companions')
    .select('*')
    .in('invitation_id', invIds)
    .order('created_at', { ascending: true });

  if (compErr) {
    throw new Error(formatSupabaseDbError(compErr, 'Impossible de charger les accompagnateurs'));
  }

  return (compRows ?? []).map((raw) => {
    const c = raw as Record<string, unknown>;
    return {
      id: String(c.id ?? ''),
      eventId,
      invitationId: String(c.invitation_id ?? ''),
      ownerUid: uid,
      assignedStaffUids: [uid],
      fullName: String(c.full_name ?? ''),
      checkedIn: false,
      createdAt: formatTimestamp(c.created_at),
    };
  });
}

export async function listPublicInvitationsByEvent(
  eventId: string,
): Promise<PublicInvitationRecord[]> {
  const { supabase } = await requireSupabaseAuthContext();
  const [eventData, invRes, tables, companions, programItems, drinkOptions] = await Promise.all([
    getEventById(eventId),
    supabase
      .from('invitations')
      .select('*')
      .eq('event_id', eventId)
      .order('created_at', { ascending: false }),
    listSeatingTables(eventId).catch(() => [] as SeatingTableRecord[]),
    listCompanionsByEvent(eventId).catch(() => [] as CompanionRecord[]),
    listProgramItems(eventId).catch(() => [] as ProgramItemRecord[]),
    listDrinkOptions(eventId).catch(() => [] as DrinkOptionRecord[]),
  ]);

  if (invRes.error) {
    throw new Error(formatSupabaseDbError(invRes.error, 'Impossible de charger les invitations'));
  }
  if (!eventData) return [];

  const tableNameById = new Map(tables.map((t) => [t.id, t.name]));
  const companionsByInv = new Map<string, string[]>();
  for (const c of companions) {
    const arr = companionsByInv.get(c.invitationId) ?? [];
    arr.push(c.fullName);
    companionsByInv.set(c.invitationId, arr);
  }

  const eventSnapshot = buildPublicEventSnapshot(eventData);
  const programSnapshot: PublicProgramSnapshot[] = programItems.slice(0, 20).map((p) => ({
    id: p.id,
    title: p.title,
    timeLabel: p.timeLabel,
    description: p.description || '',
    sortOrder: p.sortOrder,
  }));
  const drinksSnapshot: PublicDrinkSnapshot[] = drinkOptions
    .filter((d) => d.isActive)
    .slice(0, 40)
    .map((d) => ({
      id: d.id,
      label: d.label,
      category: d.category,
    }));

  return (invRes.data ?? []).map((raw) => {
    const row = raw as Record<string, unknown>;
    const invId = String(row.id ?? '');
    const meta = isPlainObject(row.metadata) ? row.metadata : {};
    const seatingTableId =
      typeof row.seating_table_id === 'string' ? row.seating_table_id : '';
    const tableName =
      (seatingTableId && tableNameById.get(seatingTableId)) ||
      (typeof meta.tableName === 'string' ? meta.tableName : '') ||
      '';

    const compNames = companionsByInv.get(invId) ?? [];

    return {
      publicToken: String(row.public_token ?? ''),
      invitationId: invId,
      eventId: String(row.event_id ?? eventId),
      ownerUid: eventData.ownerUid,
      assignedStaffUids: eventData.assignedStaffUids,
      shortCode: String(row.short_code ?? ''),
      guestDisplayName: String(row.guest_name ?? ''),
      companionNames:
        compNames.length > 0
          ? compNames
          : Array.isArray(meta.companionNames)
            ? meta.companionNames.map(String)
            : [],
      tableName,
      invitationType: (row.invitation_type as InvitationType) ?? 'solo',
      maxEntries: typeof row.max_entries === 'number' ? row.max_entries : 1,
      validatedEntries: typeof row.validated_entries === 'number' ? row.validated_entries : 0,
      qrVersion: typeof row.qr_version === 'number' ? row.qr_version : 1,
      status: (row.status as PublicInvitationRecord['status']) ?? 'active',
      rsvpStatus: (row.rsvp_status as RsvpStatus) ?? 'pending',
      attendingCount: typeof meta.attendingCount === 'number' ? meta.attendingCount : undefined,
      selectedDrinks: Array.isArray(row.selected_drinks) ? row.selected_drinks.map(String) : [],
      guestRespondedAt: formatTimestamp(meta.guestRespondedAt),
      eventSnapshot,
      programSnapshot,
      drinksSnapshot,
      updatedAt: formatTimestamp(row.updated_at),
    };
  });
}

export async function createInvitationWithGuest(input: {
  event: CayoEventRecord;
  fullName: string;
  phone?: string;
  invitationType: InvitationType;
  maxEntries: number;
  tableId?: string;
  tableName?: string;
  companionNames: string[];
}): Promise<{ invitationId: string; publicToken: string; shortCode: string }> {
  const { supabase } = await requireSupabaseAuthContext();
  const cleanFullName = input.fullName.trim().slice(0, 120);
  const cleanTableName = input.tableName?.trim().slice(0, 80) || '';
  const cleanCompanions = input.companionNames
    .map((n) => n.trim().slice(0, 120))
    .filter((n) => n.length >= 2)
    .slice(0, 10);

  const safeMaxEntries =
    input.invitationType === 'solo'
      ? 1
      : input.invitationType === 'couple'
        ? Math.max(2, Math.min(20, input.maxEntries))
        : Math.max(1, Math.min(20, input.maxEntries));

  let createdInvId = '';
  let publicToken = '';
  let shortCode = '';

  for (let attempt = 0; attempt < 3; attempt += 1) {
    publicToken = generatePublicToken().trim().toLowerCase();
    shortCode = generateShortCode().trim().toLowerCase();

    const { data: invRow, error: invErr } = await supabase
      .from('invitations')
      .insert({
        event_id: input.event.id,
        public_token: publicToken,
        short_code: shortCode,
        guest_name: cleanFullName,
        invitation_type: input.invitationType,
        max_entries: safeMaxEntries,
        validated_entries: 0,
        rsvp_status: 'pending',
        selected_drinks: [],
        qr_version: 1,
        status: 'active',
        seating_table_id: isUuid(input.tableId) ? input.tableId : null,
        metadata: {
          ...(cleanTableName ? { tableName: cleanTableName } : {}),
          ...(cleanCompanions.length > 0 ? { companionNames: cleanCompanions } : {}),
        },
      })
      .select('id')
      .single();

    if (!invErr && invRow && typeof invRow.id === 'string') {
      createdInvId = invRow.id;
      break;
    }

    if (invErr?.code === '23505' && attempt < 2) {
      continue;
    }

    throw new Error(formatSupabaseDbError(invErr ?? {}, 'Impossible de créer l’invitation'));
  }

  if (!createdInvId) {
    throw new Error('Impossible de générer une invitation unique.');
  }

  const { error: guestErr } = await supabase.from('guests').insert({
    invitation_id: createdInvId,
    full_name: cleanFullName,
    phone: input.phone?.trim().slice(0, 32) || null,
    is_primary: true,
  });

  if (guestErr) {
    await supabase.from('invitations').delete().eq('id', createdInvId);
    throw new Error(formatSupabaseDbError(guestErr, 'Impossible d’enregistrer l’invité'));
  }

  if (cleanCompanions.length > 0) {
    const { error: compErr } = await supabase.from('companions').insert(
      cleanCompanions.map((name) => ({
        invitation_id: createdInvId,
        full_name: name,
      })),
    );
    if (compErr) {
      await supabase.from('guests').delete().eq('invitation_id', createdInvId);
      await supabase.from('invitations').delete().eq('id', createdInvId);
      throw new Error(
        formatSupabaseDbError(compErr, 'Impossible d’enregistrer les accompagnateurs'),
      );
    }
  }

  await recordAuditLog(
    'CREATE_INVITATION',
    'invitations',
    createdInvId,
    `Invitation ${input.invitationType} pour ${cleanFullName} (${shortCode}).`,
  );

  return { invitationId: createdInvId, publicToken, shortCode };
}

export async function assignGuestTable(input: {
  guestId: string;
  invitationId: string;
  publicToken: string;
  tableId: string;
  tableName: string;
}): Promise<void> {
  const { supabase } = await requireSupabaseAuthContext();

  const { data: existing, error: readErr } = await supabase
    .from('invitations')
    .select('metadata')
    .eq('id', input.invitationId)
    .maybeSingle();

  if (readErr) {
    throw new Error(formatSupabaseDbError(readErr, 'Impossible de lire l’invitation'));
  }

  const meta =
    existing && isPlainObject((existing as Record<string, unknown>).metadata)
      ? { ...((existing as Record<string, unknown>).metadata as Record<string, unknown>) }
      : {};

  const cleanTableName = input.tableName.trim().slice(0, 80);
  if (cleanTableName) {
    meta.tableName = cleanTableName;
  } else {
    delete meta.tableName;
  }

  const { error: updateErr } = await supabase
    .from('invitations')
    .update({
      seating_table_id: isUuid(input.tableId) ? input.tableId : null,
      metadata: meta,
    })
    .eq('id', input.invitationId);

  if (updateErr) {
    throw new Error(formatSupabaseDbError(updateErr, 'Impossible d’assigner la table'));
  }
}

export async function updateInvitationStatusAndQr(input: {
  invitation: InvitationRecord;
  status?: InvitationRecord['status'];
  bumpQrVersion?: boolean;
}): Promise<void> {
  const { supabase } = await requireSupabaseAuthContext();
  const nextStatus = input.status ?? input.invitation.status;
  const nextQrVersion = input.bumpQrVersion
    ? input.invitation.qrVersion + 1
    : input.invitation.qrVersion;

  const { error } = await supabase
    .from('invitations')
    .update({
      status: nextStatus,
      qr_version: nextQrVersion,
    })
    .eq('id', input.invitation.id);

  if (error) {
    throw new Error(formatSupabaseDbError(error, 'Impossible de mettre à jour l’invitation'));
  }

  await recordAuditLog(
    input.bumpQrVersion ? 'REGENERATE_QR' : 'UPDATE_INVITATION_STATUS',
    'invitations',
    input.invitation.id,
    `Statut=${nextStatus}, qrVersion=${nextQrVersion}`,
  );
}

// ---------------------------------------------------------------------------
// 8. LIVRE D'OR (GUESTBOOK) — SUPABASE
// ---------------------------------------------------------------------------
export async function listGuestbookMessages(
  eventId: string,
): Promise<GuestbookMessageRecord[]> {
  const { supabase } = await requireSupabaseAuthContext();
  const { data, error } = await supabase
    .from('guestbook_messages')
    .select('*')
    .eq('event_id', eventId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(formatSupabaseDbError(error, 'Impossible de charger les messages du livre d’or'));
  }

  return (data ?? []).map((raw) => {
    const row = raw as Record<string, unknown>;
    const mod = String(row.moderation_status ?? 'visible').toLowerCase();
    return {
      id: String(row.id ?? ''),
      eventId: String(row.event_id ?? ''),
      invitationId: String(row.invitation_id ?? ''),
      authorName: String(row.author_name ?? ''),
      message: String(row.message ?? ''),
      isVisible: mod !== 'hidden' && mod !== 'rejected',
      createdAt: formatTimestamp(row.created_at),
    };
  });
}

export async function toggleGuestbookVisibility(
  messageId: string,
  isVisible: boolean,
): Promise<void> {
  const { supabase } = await requireSupabaseAuthContext();
  let { error } = await supabase
    .from('guestbook_messages')
    .update({ moderation_status: isVisible ? 'visible' : 'hidden' })
    .eq('id', messageId);

  if (error?.code === '23514') {
    const retry = await supabase
      .from('guestbook_messages')
      .update({ moderation_status: isVisible ? 'approved' : 'rejected' })
      .eq('id', messageId);
    error = retry.error;
  }

  if (error) {
    throw new Error(formatSupabaseDbError(error, 'Impossible de modérer ce message'));
  }
}

// ---------------------------------------------------------------------------
// 9. SMART SCAN (TERMINAUX, VALIDATION CONCURRENTIELLE & JOURNAL IMMUABLE) — SUPABASE
// ---------------------------------------------------------------------------
function mapSupabaseScannerDeviceRow(row: Record<string, unknown>): ScannerDeviceRecord {
  const rawStatus = String(row.status ?? 'active').trim().toLowerCase();
  const status: ScannerDeviceStatus =
    rawStatus === 'revoked'
      ? 'revoked'
      : rawStatus === 'disabled'
        ? 'disabled'
        : rawStatus === 'expired'
          ? 'expired'
          : 'active';

  return {
    id: String(row.id ?? ''),
    eventId: String(row.event_id ?? ''),
    userUid: String(row.user_uid ?? '').trim(),
    deviceLabel: String(row.device_label ?? 'Terminal Smart Scan').trim(),
    status,
    expiresAt: formatTimestamp(row.expires_at),
    createdAt: formatTimestamp(row.created_at),
  };
}

export async function listScannerDevices(eventId: string): Promise<ScannerDeviceRecord[]> {
  const { supabase } = await requireSupabaseAuthContext();
  if (!isUuid(eventId)) {
    throw new Error('Identifiant d’événement invalide.');
  }

  const { data, error } = await supabase
    .from('scanner_devices')
    .select('id, event_id, user_uid, device_label, status, expires_at, created_at')
    .eq('event_id', eventId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(
      formatSupabaseDbError(error, 'Impossible de charger les appareils Smart Scan'),
    );
  }

  return (data ?? []).map((row) => mapSupabaseScannerDeviceRow(row as Record<string, unknown>));
}

export async function registerScannerDevice(input: {
  eventId: string;
  deviceLabel: string;
  userUid?: string;
  expiresAtIso?: string | null;
}): Promise<ScannerDeviceRecord> {
  const { supabase, uid } = await requireSupabaseAuthContext();
  if (!isUuid(input.eventId)) {
    throw new Error('Identifiant d’événement invalide.');
  }

  const cleanDeviceLabel = input.deviceLabel.trim().slice(0, 100);
  if (cleanDeviceLabel.length < 2) {
    throw new Error('Le nom du terminal doit contenir au moins 2 caractères.');
  }

  const targetUserUid = isUuid(input.userUid) ? input.userUid.trim() : uid;
  const defaultExpiryIso = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
  const expiresAtIso =
    typeof input.expiresAtIso === 'string' && input.expiresAtIso.trim()
      ? input.expiresAtIso.trim()
      : defaultExpiryIso;

  const { data, error } = await supabase.rpc('register_scanner_device', {
    p_event_id: input.eventId,
    p_device_label: cleanDeviceLabel,
    p_user_uid: targetUserUid,
    p_expires_at: expiresAtIso,
  });

  if (error) {
    throw new Error(
      formatSupabaseDbError(error, 'Impossible d’enregistrer cet appareil scanner'),
    );
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!isPlainObject(row)) {
    throw new Error('Réponse invalide lors de l’enregistrement de l’appareil scanner.');
  }

  return mapSupabaseScannerDeviceRow(row);
}

export async function revokeScannerDevice(deviceId: string, eventId: string): Promise<void> {
  const { supabase } = await requireSupabaseAuthContext();
  if (!isUuid(deviceId) || !isUuid(eventId)) {
    throw new Error('Identifiant d’appareil ou d’événement invalide.');
  }

  const { data, error } = await supabase
    .from('scanner_devices')
    .update({ status: 'revoked' })
    .eq('id', deviceId)
    .eq('event_id', eventId)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new Error(
      formatSupabaseDbError(error, 'Impossible de révoquer cet appareil scanner'),
    );
  }
  if (!data) {
    throw new Error('Appareil introuvable ou révocation non autorisée.');
  }
}

export interface SmartScanResult {
  outcome: ScanOutcome;
  message: string;
  guestName: string;
  tableName: string;
  invitationType: InvitationType;
  validatedTotal: number;
  validatedEntries: number;
  entriesAccepted: number;
  entriesRequested: number;
  maxEntries: number;
  shortCode: string;
  logId: string | null;
  replayed: boolean;
}

function toFiniteInt(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed)) {
      return Math.trunc(parsed);
    }
  }
  return fallback;
}

export async function validateEntryScan(input: {
  eventId: string;
  rawCodeOrToken: string;
  scannerDeviceId?: string;
  entriesRequested?: number;
  idempotencyKey?: string;
}): Promise<SmartScanResult> {
  const { supabase } = await requireSupabaseAuthContext();
  const raw = input.rawCodeOrToken.trim();
  if (!raw) {
    throw new Error('Code QR ou code court requis.');
  }

  if (!isUuid(input.scannerDeviceId)) {
    throw new Error(
      'Aucun terminal Smart Scan actif sélectionné. Enregistrez ou sélectionnez un appareil autorisé avant de scanner.',
    );
  }
  const deviceUuid = input.scannerDeviceId.trim();

  let parsedToken = raw;
  if (raw.startsWith('{')) {
    try {
      const obj = JSON.parse(raw) as { token?: string; code?: string };
      parsedToken = obj.token || obj.code || raw;
    } catch {
      parsedToken = raw;
    }
  } else if (/\/(?:i|invite|invitation)\//i.test(raw)) {
    const match = raw.match(/\/(?:i|invite|invitation)\/([^?#\s/]+)/i);
    const rawTokenPart = match?.[1] ?? '';
    try {
      parsedToken = decodeURIComponent(rawTokenPart).trim();
    } catch {
      parsedToken = rawTokenPart.trim();
    }
  }

  const cleanToken = parsedToken
    .trim()
    .replace(/[.,;:!?)\]]+$/, '')
    .trim()
    .toLowerCase();

  if (!cleanToken) {
    throw new Error('Code QR ou code court requis.');
  }

  const entriesCount = Math.max(1, Math.round(input.entriesRequested ?? 1));

  // Vérification non destructive de l'appartenance à l'événement sélectionné (public_token OU short_code)
  if (input.eventId) {
    let matchedEventId = '';
    let matchedPreview: {
      guestName: string;
      tableName: string;
      invitationType: InvitationType;
      validatedEntries: number;
      maxEntries: number;
      shortCode: string;
    } | null = null;

    const lookupRes = await supabase
      .rpc('get_public_invitation_by_token', { p_token: cleanToken })
      .then((res) => res, () => ({ data: null, error: null }));

    const rawLookup = Array.isArray(lookupRes.data) ? lookupRes.data[0] : lookupRes.data;
    if (isPlainObject(rawLookup)) {
      const nestedEv = isPlainObject(rawLookup.event) ? rawLookup.event : null;
      const nestedInv = isPlainObject(rawLookup.invitation) ? rawLookup.invitation : null;
      matchedEventId = String(
        nestedInv?.event_id ?? nestedEv?.id ?? rawLookup.event_id ?? rawLookup.eventId ?? '',
      ).trim();
      const validatedVal = toFiniteInt(
        nestedInv?.validated_entries ?? rawLookup.validated_entries,
        0,
      );
      matchedPreview = {
        guestName: String(
          nestedInv?.guest_name ?? rawLookup.guest_name ?? rawLookup.guestName ?? 'Invité',
        ),
        tableName: String(
          nestedInv?.table_name ?? rawLookup.table_name ?? rawLookup.tableName ?? '',
        ),
        invitationType: ((nestedInv?.invitation_type ??
          rawLookup.invitation_type ??
          'solo') as InvitationType),
        validatedEntries: validatedVal,
        maxEntries: toFiniteInt(nestedInv?.max_entries ?? rawLookup.max_entries, 1),
        shortCode: String(nestedInv?.short_code ?? rawLookup.short_code ?? ''),
      };
    } else {
      const directRes = await supabase
        .from('invitations')
        .select('event_id, guest_name, invitation_type, validated_entries, max_entries, short_code, metadata')
        .or(`public_token.ilike.${cleanToken},short_code.ilike.${cleanToken}`)
        .maybeSingle()
        .then((res) => res, () => ({ data: null, error: null }));

      if (directRes.data && isPlainObject(directRes.data)) {
        const d = directRes.data as Record<string, unknown>;
        const meta = isPlainObject(d.metadata) ? d.metadata : {};
        matchedEventId = String(d.event_id ?? '').trim();
        matchedPreview = {
          guestName: String(d.guest_name ?? 'Invité'),
          tableName: String(meta.tableName ?? ''),
          invitationType: (d.invitation_type as InvitationType) ?? 'solo',
          validatedEntries: toFiniteInt(d.validated_entries, 0),
          maxEntries: toFiniteInt(d.max_entries, 1),
          shortCode: String(d.short_code ?? ''),
        };
      }
    }

    if (matchedEventId && matchedEventId !== input.eventId && matchedPreview) {
      return {
        outcome: 'INVALID',
        message: 'Cette invitation appartient à un autre événement que celui sélectionné.',
        guestName: matchedPreview.guestName,
        tableName: matchedPreview.tableName,
        invitationType: matchedPreview.invitationType,
        validatedTotal: matchedPreview.validatedEntries,
        validatedEntries: matchedPreview.validatedEntries,
        entriesAccepted: 0,
        entriesRequested: entriesCount,
        maxEntries: matchedPreview.maxEntries,
        shortCode: matchedPreview.shortCode,
        logId: null,
        replayed: false,
      };
    }
  }

  const idempotencyKey =
    input.idempotencyKey?.trim() ||
    (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `scan_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

  const { data: rpcData, error: rpcErr } = await supabase.rpc('validate_entry_scan', {
    p_token: cleanToken,
    p_scanner_device_id: deviceUuid,
    p_entries_requested: entriesCount,
    p_idempotency_key: idempotencyKey,
  });

  if (rpcErr) {
    throw new Error(formatSupabaseDbError(rpcErr, 'Erreur lors du contrôle d’accès Smart Scan'));
  }

  const payloadRaw = Array.isArray(rpcData) ? rpcData[0] : rpcData;
  if (!isPlainObject(payloadRaw)) {
    throw new Error('Réponse invalide du serveur de contrôle d’accès.');
  }

  const rawOutcome = String(payloadRaw.outcome ?? 'INVALID').toUpperCase();
  const outcome: ScanOutcome =
    rawOutcome === 'VALID' ||
    rawOutcome === 'PARTIAL_ENTRY' ||
    rawOutcome === 'ALREADY_USED' ||
    rawOutcome === 'REVOKED'
      ? (rawOutcome as ScanOutcome)
      : 'INVALID';

  const validatedTotal = toFiniteInt(
    payloadRaw.validated_total ??
      payloadRaw.validatedTotal ??
      payloadRaw.validated_entries ??
      payloadRaw.validatedEntries,
    0,
  );
  const maxEntries = toFiniteInt(payloadRaw.max_entries ?? payloadRaw.maxEntries, 1);
  const entriesRequestedVal = toFiniteInt(
    payloadRaw.entries_requested ?? payloadRaw.entriesRequested,
    entriesCount,
  );
  const entriesAcceptedVal = toFiniteInt(
    payloadRaw.entries_accepted ?? payloadRaw.entriesAccepted,
    outcome === 'VALID' || outcome === 'PARTIAL_ENTRY' ? entriesRequestedVal : 0,
  );
  const rawLogId = payloadRaw.log_id ?? payloadRaw.logId;
  const logId =
    typeof rawLogId === 'string' && rawLogId.trim().length > 0 ? rawLogId.trim() : null;
  const replayed = Boolean(payloadRaw.replayed);

  return {
    outcome,
    message: String(payloadRaw.message ?? 'Résultat du contrôle d’accès.'),
    guestName: String(payloadRaw.guest_name ?? payloadRaw.guestName ?? 'Invité'),
    tableName: String(payloadRaw.table_name ?? payloadRaw.tableName ?? ''),
    invitationType: ((payloadRaw.invitation_type ??
      payloadRaw.invitationType ??
      'solo') as InvitationType),
    validatedTotal,
    validatedEntries: validatedTotal,
    entriesAccepted: entriesAcceptedVal,
    entriesRequested: entriesRequestedVal,
    maxEntries,
    shortCode: String(payloadRaw.short_code ?? payloadRaw.shortCode ?? ''),
    logId,
    replayed,
  };
}

export async function listScanLogs(eventId: string, maxRows = 40): Promise<ScanLogRecord[]> {
  const { supabase } = await requireSupabaseAuthContext();
  const safeLimit = Math.max(1, Math.min(200, Math.round(maxRows)));

  const [logsRes, invRes] = await Promise.all([
    supabase
      .from('scan_logs')
      .select('*')
      .eq('event_id', eventId)
      .order('created_at', { ascending: false })
      .limit(safeLimit),
    supabase.from('invitations').select('id, guest_name, short_code').eq('event_id', eventId),
  ]);

  if (logsRes.error) {
    throw new Error(formatSupabaseDbError(logsRes.error, 'Impossible de charger les scans'));
  }

  const invById = new Map<string, { guestName?: string; shortCode?: string }>();
  if (!invRes.error && Array.isArray(invRes.data)) {
    for (const inv of invRes.data as Array<Record<string, unknown>>) {
      const id = String(inv.id ?? '');
      if (!id) continue;
      invById.set(id, {
        guestName: typeof inv.guest_name === 'string' ? inv.guest_name : undefined,
        shortCode: typeof inv.short_code === 'string' ? inv.short_code : undefined,
      });
    }
  }

  return (logsRes.data ?? []).map((raw) => {
    const row = raw as Record<string, unknown>;
    const invId = String(row.invitation_id ?? '');
    const details = isPlainObject(row.details) ? row.details : {};
    const invInfo = invById.get(invId);

    return {
      id: String(row.id ?? ''),
      eventId: String(row.event_id ?? eventId),
      invitationId: invId,
      guestName:
        typeof details.guestName === 'string' ? details.guestName : invInfo?.guestName,
      shortCode:
        typeof details.shortCode === 'string' ? details.shortCode : invInfo?.shortCode,
      scannerDeviceId: String(row.scanner_device_id ?? 'web'),
      scannedByUid: String(row.scanned_by ?? ''),
      outcome: (row.outcome as ScanOutcome) ?? 'INVALID',
      scannedAt: formatTimestamp(row.created_at),
    };
  });
}

function formatAuditDetails(row: Record<string, unknown>): string {
  const parts: string[] = [];
  if (row.entity_id) {
    parts.push(`ID: ${String(row.entity_id)}`);
  }

  const after = isPlainObject(row.after_data) ? row.after_data : null;
  if (after) {
    if (typeof after.status === 'string') parts.push(`statut=${after.status}`);
    if (typeof after.role === 'string') parts.push(`role=${after.role}`);
    if (typeof after.assigned_role === 'string') parts.push(`assignedRole=${after.assigned_role}`);
    if (typeof after.public_slug === 'string') parts.push(`slug=${after.public_slug}`);
    if (typeof after.client_type === 'string') parts.push(`type=${after.client_type}`);
  }

  return parts.join(' · ');
}

export async function listAllAuditLogs(maxRows = 50): Promise<AuditLogItem[]> {
  const { supabase } = await requireSupabaseAuthContext();
  const safeLimit = Math.max(1, Math.min(200, Math.round(maxRows)));

  const [logsRes, staffRes] = await Promise.all([
    supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(safeLimit),
    supabase.from('staff_users').select('id, email'),
  ]);

  if (logsRes.error) {
    throw new Error(formatSupabaseDbError(logsRes.error, 'Impossible de charger le journal d’audit'));
  }

  const emailByUid = new Map<string, string>();
  if (!staffRes.error && Array.isArray(staffRes.data)) {
    for (const s of staffRes.data as Array<{ id?: string; email?: string }>) {
      if (s.id && s.email) {
        emailByUid.set(s.id, s.email);
      }
    }
  }

  return (logsRes.data ?? []).map((raw) => {
    const row = raw as Record<string, unknown>;
    const actorUid = row.actor_uid ? String(row.actor_uid) : '';
    const resolvedEmail = actorUid ? emailByUid.get(actorUid) ?? actorUid : 'Système / SQL';

    return {
      id: String(row.id ?? ''),
      actorUid,
      actorEmail: resolvedEmail,
      action: String(row.action ?? ''),
      targetCollection: String(row.entity_type ?? ''),
      targetId: String(row.entity_id ?? ''),
      details: formatAuditDetails(row) || undefined,
      createdAt: formatTimestamp(row.created_at),
    };
  });
}
