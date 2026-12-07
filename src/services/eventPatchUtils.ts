import { sanitizeInvitationTemplateKey } from '../components/invitation/invitationTemplates';
import { optimizeCloudinaryUrl, slugifyText } from '../lib/utils';
import type { CayoEventRecord, EventMediaCategory } from '../types/domain';

export const EVENT_MEDIA_BUCKET = 'event-media';
export const EVENT_COVERS_PUBLIC_BUCKET = 'event-covers';
export const EVENT_AUDIO_BUCKET = 'event-audio';
export const EVENT_MEDIA_CATEGORIES: readonly EventMediaCategory[] = [
  'cover',
  'carousel',
  'background',
  'story',
] as const;

export const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export const ALLOWED_IMAGE_INPUT_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif';
export const MAX_UPLOAD_FILE_BYTES = 10 * 1024 * 1024; // 10 Mo

export const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/mpeg',
  'audio/mp4',
  'audio/aac',
  'audio/ogg',
  'audio/wav',
  'audio/webm',
]);

export const ALLOWED_AUDIO_INPUT_ACCEPT =
  '.mp3,.m4a,.aac,.ogg,.wav,.webm,audio/mpeg,audio/mp4,audio/aac,audio/ogg,audio/wav,audio/webm';
export const MAX_AUDIO_FILE_BYTES = 15 * 1024 * 1024; // 15 Mo

const MIME_TO_EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const EXTENSION_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
};

const UUID_SEGMENT_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STORAGE_FILE_NAME_RE = /^[a-zA-Z0-9_-]{8,128}\.(jpg|jpeg|png|webp|gif)$/i;
const AUDIO_STORAGE_FILE_NAME_RE = /^[a-zA-Z0-9_-]{8,128}\.(mp3|m4a|aac|ogg|wav|webm)$/i;

const AUDIO_MIME_TO_EXTENSION: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/webm': 'webm',
};

const AUDIO_EXTENSION_TO_MIME: Record<string, string> = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
  webm: 'audio/webm',
};

export interface ParsedEventMediaPath {
  eventId: string;
  category: EventMediaCategory;
  fileName: string;
  path: string;
}

export interface ParsedEventAudioPath {
  eventId: string;
  fileName: string;
  path: string;
}

export function normalizeImageFileMimeType(file: { type?: string; name?: string }): string {
  const rawType = (file.type ?? '').trim().toLowerCase();
  if (rawType === 'image/jpg' || rawType === 'image/pjpeg') {
    return 'image/jpeg';
  }
  if (rawType && rawType !== 'application/octet-stream') {
    return rawType;
  }
  const fileName = (file.name ?? '').trim().toLowerCase();
  const extMatch = fileName.match(/\.([a-z0-9]+)$/);
  if (extMatch && EXTENSION_TO_MIME[extMatch[1]]) {
    return EXTENSION_TO_MIME[extMatch[1]];
  }
  return rawType;
}

export function validateImageFileBeforeUpload(file: {
  type?: string;
  size: number;
  name?: string;
}): string {
  const normalizedMime = normalizeImageFileMimeType(file);
  if (!ALLOWED_UPLOAD_MIME_TYPES.has(normalizedMime)) {
    throw new Error(
      'Format d’image non pris en charge. Utilisez uniquement JPEG, PNG, WebP ou GIF.',
    );
  }
  if (file.size < 100 || file.size > MAX_UPLOAD_FILE_BYTES) {
    throw new Error('La taille de l’image doit être comprise entre 100 octets et 10 Mo.');
  }
  return normalizedMime;
}

export function normalizeAudioFileMimeType(file: { type?: string; name?: string }): string {
  const rawType = (file.type ?? '').trim().toLowerCase();
  if (rawType === 'audio/mp3' || rawType === 'audio/x-mpeg') {
    return 'audio/mpeg';
  }
  if (rawType === 'audio/m4a' || rawType === 'audio/x-m4a' || rawType === 'audio/mp4a-latm') {
    return 'audio/mp4';
  }
  if (rawType === 'audio/x-aac') {
    return 'audio/aac';
  }
  if (rawType === 'audio/x-wav' || rawType === 'audio/wave' || rawType === 'audio/vnd.wave') {
    return 'audio/wav';
  }
  if (rawType === 'application/ogg' || rawType === 'audio/opus' || rawType === 'audio/x-ogg') {
    return 'audio/ogg';
  }
  if (rawType && rawType !== 'application/octet-stream') {
    return rawType;
  }
  const fileName = (file.name ?? '').trim().toLowerCase();
  const extMatch = fileName.match(/\.([a-z0-9]+)$/);
  if (extMatch && AUDIO_EXTENSION_TO_MIME[extMatch[1]]) {
    return AUDIO_EXTENSION_TO_MIME[extMatch[1]];
  }
  return rawType;
}

export function validateAudioFileBeforeUpload(file: {
  type?: string;
  size: number;
  name?: string;
}): string {
  const normalizedMime = normalizeAudioFileMimeType(file);
  if (!ALLOWED_AUDIO_MIME_TYPES.has(normalizedMime)) {
    throw new Error(
      'Format audio non pris en charge. Utilisez MP3, M4A, AAC, OGG, WAV ou WebM.',
    );
  }
  if (file.size < 100 || file.size > MAX_AUDIO_FILE_BYTES) {
    throw new Error('La taille du fichier audio doit être comprise entre 100 octets et 15 Mo.');
  }
  return normalizedMime;
}

export function buildEventMediaObjectPath(
  eventId: string,
  category: EventMediaCategory,
  mimeType: string,
): string {
  const cleanEventId = eventId.trim();
  if (!UUID_SEGMENT_RE.test(cleanEventId)) {
    throw new Error('Identifiant d’événement UUID invalide pour le stockage média.');
  }

  const normalizedMime = normalizeImageFileMimeType({ type: mimeType });
  const ext = MIME_TO_EXTENSION[normalizedMime];
  if (!ext) {
    throw new Error(
      'Format d’image non pris en charge. Utilisez uniquement JPEG, PNG, WebP ou GIF.',
    );
  }

  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;

  const candidatePath = `${cleanEventId}/${category}/${randomPart}.${ext}`;
  if (!isEventMediaStoragePathForEvent(candidatePath, cleanEventId, category)) {
    throw new Error('Impossible de construire un chemin Storage valide pour cet événement.');
  }
  return candidatePath;
}

export function buildEventAudioObjectPath(eventId: string, mimeType: string): string {
  const cleanEventId = eventId.trim();
  if (!UUID_SEGMENT_RE.test(cleanEventId)) {
    throw new Error('Identifiant d’événement UUID invalide pour le stockage audio.');
  }

  const normalizedMime = normalizeAudioFileMimeType({ type: mimeType });
  const ext = AUDIO_MIME_TO_EXTENSION[normalizedMime];
  if (!ext) {
    throw new Error(
      'Format audio non pris en charge. Utilisez MP3, M4A, AAC, OGG, WAV ou WebM.',
    );
  }

  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;

  const candidatePath = `${cleanEventId}/audio/${randomPart}.${ext}`;
  if (!isEventAudioStoragePathForEvent(candidatePath, cleanEventId)) {
    throw new Error('Impossible de construire un chemin Storage audio valide pour cet événement.');
  }
  return candidatePath;
}

export type SupabaseEventUpdateInput = Partial<
  Omit<CayoEventRecord, 'id' | 'organizationId' | 'ownerUid' | 'createdAt' | 'updatedAt'>
> & {
  resetCustomColors?: boolean;
};

export function isPlainObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isValidEventUuid(value: string): boolean {
  return UUID_SEGMENT_RE.test(value.trim());
}

export function parseEventMediaStoragePath(
  rawPath?: string | null,
): ParsedEventMediaPath | null {
  const trimmed = (rawPath ?? '').trim();
  if (!trimmed || trimmed.length > 320) return null;
  if (
    trimmed.startsWith('/') ||
    trimmed.endsWith('/') ||
    trimmed.includes('..') ||
    trimmed.includes('\\') ||
    trimmed.includes('?') ||
    trimmed.includes('#') ||
    trimmed.includes('://') ||
    /\s/.test(trimmed)
  ) {
    return null;
  }

  const segments = trimmed.split('/');
  if (segments.length !== 3) return null;

  const [eventId, rawCategory, fileName] = segments;
  if (!UUID_SEGMENT_RE.test(eventId)) return null;
  if (!(EVENT_MEDIA_CATEGORIES as readonly string[]).includes(rawCategory)) return null;
  if (!STORAGE_FILE_NAME_RE.test(fileName)) return null;

  return {
    eventId,
    category: rawCategory as EventMediaCategory,
    fileName,
    path: trimmed,
  };
}

export function parseEventAudioStoragePath(
  rawPath?: string | null,
): ParsedEventAudioPath | null {
  const trimmed = (rawPath ?? '').trim();
  if (!trimmed || trimmed.length > 320) return null;
  if (
    trimmed.startsWith('/') ||
    trimmed.endsWith('/') ||
    trimmed.includes('..') ||
    trimmed.includes('\\') ||
    trimmed.includes('?') ||
    trimmed.includes('#') ||
    trimmed.includes('://') ||
    /\s/.test(trimmed)
  ) {
    return null;
  }

  const segments = trimmed.split('/');
  if (segments.length !== 3) return null;

  const [eventId, rawCategory, fileName] = segments;
  if (!UUID_SEGMENT_RE.test(eventId)) return null;
  if (rawCategory !== 'audio') return null;
  if (!AUDIO_STORAGE_FILE_NAME_RE.test(fileName)) return null;

  return {
    eventId,
    fileName,
    path: trimmed,
  };
}

export function isEventAudioStoragePathForEvent(
  rawPath: string | null | undefined,
  eventId: string,
): boolean {
  const cleanEventId = (eventId ?? '').trim();
  if (!UUID_SEGMENT_RE.test(cleanEventId)) return false;
  const parsed = parseEventAudioStoragePath(rawPath);
  if (!parsed) return false;
  return parsed.eventId.toLowerCase() === cleanEventId.toLowerCase();
}

export function isEventMediaStoragePathForEvent(
  rawPath: string | null | undefined,
  eventId: string,
  expectedCategory?: EventMediaCategory,
): boolean {
  const cleanEventId = (eventId ?? '').trim();
  if (!UUID_SEGMENT_RE.test(cleanEventId)) return false;

  const parsed = parseEventMediaStoragePath(rawPath);
  if (!parsed) return false;

  if (parsed.eventId.toLowerCase() !== cleanEventId.toLowerCase()) {
    return false;
  }
  if (expectedCategory && parsed.category !== expectedCategory) {
    return false;
  }
  return true;
}

export function isLegacyCloudinaryUrl(rawUrl?: string | null): boolean {
  const val = (rawUrl ?? '').trim();
  if (!val || val.length > 1000 || /\s/.test(val)) return false;
  try {
    const parsed = new URL(val);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase() === 'res.cloudinary.com' &&
      parsed.pathname.length > 1
    );
  } catch {
    return false;
  }
}

export function sanitizeEventMapsUrl(raw?: string): string {
  const val = (raw ?? '').trim().slice(0, 500);
  if (!val) return '';
  return val.startsWith('https://') ? val : '';
}

function isDisallowedPrivateHostname(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.startsWith('127.') ||
    lower.startsWith('10.') ||
    lower.startsWith('192.168.') ||
    lower.startsWith('169.254.')
  ) {
    return true;
  }
  const m172 = lower.match(/^172\.(\d{1,3})\./);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

export function sanitizeEventMusicUrl(rawUrl?: string | null): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed || trimmed.length > 1200 || /\s/.test(trimmed)) return '';
  if (!trimmed.startsWith('https://')) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || isDisallowedPrivateHostname(parsed.hostname)) {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

export function sanitizeEventAudioReference(
  raw?: string | null,
  options?: { eventId?: string },
): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  const parsedStorage = parseEventAudioStoragePath(trimmed);
  if (parsedStorage) {
    if (
      options?.eventId &&
      parsedStorage.eventId.toLowerCase() !== options.eventId.trim().toLowerCase()
    ) {
      return '';
    }
    return parsedStorage.path;
  }
  return '';
}

export function sanitizeEventPhotoReference(
  raw?: string,
  options?: { eventId?: string; expectedCategory?: EventMediaCategory },
): string {
  const val = (raw ?? '').trim();
  if (!val) return '';

  const parsedStorage = parseEventMediaStoragePath(val);
  if (parsedStorage) {
    if (
      options?.eventId &&
      parsedStorage.eventId.toLowerCase() !== options.eventId.trim().toLowerCase()
    ) {
      return '';
    }
    if (options?.expectedCategory && parsedStorage.category !== options.expectedCategory) {
      return '';
    }
    return parsedStorage.path;
  }

  if (isLegacyCloudinaryUrl(val)) {
    return optimizeCloudinaryUrl(val).slice(0, 1000);
  }

  return '';
}

const APP_LOGO_ASSET_RE =
  /\/(?:icon\.svg|apple-touch-icon\.png|pwa-\d+x\d+\.png|pwa-maskable-\d+x\d+\.png)(?:$|\?)/i;

export function assertAbsoluteHttpsCoverUrl(rawUrl?: string | null): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed || trimmed.length > 1200 || /\s/.test(trimmed)) return '';
  if (!trimmed.startsWith('https://')) return '';
  if (APP_LOGO_ASSET_RE.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || !parsed.hostname) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export function sanitizeEventCustomColors(
  colors?: CayoEventRecord['customColors'],
): CayoEventRecord['customColors'] | undefined {
  if (!colors) return undefined;
  const hexRe = /^#[0-9a-fA-F]{6}$/;
  const out: NonNullable<CayoEventRecord['customColors']> = {};
  if (colors.cardBg && hexRe.test(colors.cardBg)) out.cardBg = colors.cardBg;
  if (colors.accentColor && hexRe.test(colors.accentColor)) out.accentColor = colors.accentColor;
  if (colors.textColor && hexRe.test(colors.textColor)) out.textColor = colors.textColor;
  if (colors.buttonColor && hexRe.test(colors.buttonColor)) out.buttonColor = colors.buttonColor;
  return Object.keys(out).length > 0 ? out : undefined;
}

export function sanitizeCardOpacity(raw?: unknown): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return undefined;
  }
  const clamped = Math.min(1, Math.max(0.25, raw));
  return Math.round(clamped * 100) / 100;
}

export function resolveEventCustomColorsFromRow(
  row: Record<string, unknown>,
): CayoEventRecord['customColors'] | undefined {
  const designCfg = isPlainObjectRecord(row.design_config) ? row.design_config : {};
  const designColors = isPlainObjectRecord(designCfg.customColors)
    ? sanitizeEventCustomColors(designCfg.customColors as CayoEventRecord['customColors'])
    : undefined;
  const columnColors =
    typeof row.primary_color === 'string' || typeof row.secondary_color === 'string'
      ? sanitizeEventCustomColors({
          ...(typeof row.primary_color === 'string' ? { accentColor: row.primary_color } : {}),
          ...(typeof row.secondary_color === 'string' ? { cardBg: row.secondary_color } : {}),
        })
      : undefined;

  if (!designColors && !columnColors) {
    return undefined;
  }

  return {
    ...(columnColors ?? {}),
    ...(designColors ?? {}),
  };
}

export function buildSupabaseEventUpdatePatch(
  existingRow: Record<string, unknown>,
  updates: SupabaseEventUpdateInput,
): Record<string, unknown> {
  const existingEventId = typeof existingRow.id === 'string' ? existingRow.id : undefined;
  const existingDesign = isPlainObjectRecord(existingRow.design_config)
    ? { ...existingRow.design_config }
    : {};
  const existingInv = isPlainObjectRecord(existingRow.invitation_config)
    ? { ...existingRow.invitation_config }
    : {};

  const patch: Record<string, unknown> = {};

  if (updates.title !== undefined) patch.name = updates.title.trim().slice(0, 160);
  if (updates.publicSlug !== undefined) patch.public_slug = slugifyText(updates.publicSlug);
  if (updates.eventType !== undefined) patch.event_type = updates.eventType;
  if (updates.eventDate !== undefined) {
    const d = new Date(updates.eventDate);
    if (!Number.isNaN(d.getTime())) patch.starts_at = d.toISOString();
  }
  if (updates.venueName !== undefined) patch.venue_name = updates.venueName.trim().slice(0, 160);
  if (updates.venueAddress !== undefined) {
    patch.venue_address = updates.venueAddress.trim().slice(0, 240) || null;
  }
  if (updates.status !== undefined) patch.status = updates.status;
  if (updates.themeVariant !== undefined) patch.theme_key = updates.themeVariant;
  if (updates.coverPhoto !== undefined) {
    patch.cover_image_path =
      sanitizeEventPhotoReference(updates.coverPhoto, {
        eventId: existingEventId,
        expectedCategory: 'cover',
      }) || null;
  }
  if (updates.logoImagePath !== undefined) {
    patch.logo_image_path =
      sanitizeEventPhotoReference(updates.logoImagePath, {
        eventId: existingEventId,
      }) || null;
  }

  let designDirty = false;
  if (updates.resetCustomColors === true) {
    existingDesign.customColors = {};
    patch.primary_color = null;
    patch.secondary_color = null;
    designDirty = true;
  } else if (updates.customColors !== undefined) {
    const sanitizedColors = sanitizeEventCustomColors(updates.customColors);
    if (sanitizedColors) {
      const existingColors = isPlainObjectRecord(existingDesign.customColors)
        ? sanitizeEventCustomColors(existingDesign.customColors as CayoEventRecord['customColors']) ??
          {}
        : {};
      existingDesign.customColors = { ...existingColors, ...sanitizedColors };
      if (sanitizedColors.accentColor !== undefined) {
        patch.primary_color = sanitizedColors.accentColor;
      }
      if (sanitizedColors.cardBg !== undefined) {
        patch.secondary_color = sanitizedColors.cardBg;
      }
      designDirty = true;
    }
  }
  if (updates.cardOpacity !== undefined) {
    existingDesign.cardOpacity = sanitizeCardOpacity(updates.cardOpacity) ?? 1;
    designDirty = true;
  }
  if (updates.ornamentStyle !== undefined) {
    existingDesign.ornamentStyle = updates.ornamentStyle;
    designDirty = true;
  }
  if (updates.photoLayout !== undefined) {
    existingDesign.photoLayout = updates.photoLayout;
    designDirty = true;
  }
  if (updates.templateKey !== undefined) {
    existingDesign.templateKey = sanitizeInvitationTemplateKey(updates.templateKey);
    designDirty = true;
  }
  if (updates.storyPhoto !== undefined) {
    existingDesign.storyPhoto = sanitizeEventPhotoReference(updates.storyPhoto, {
      eventId: existingEventId,
      expectedCategory: 'story',
    });
    designDirty = true;
  }
  if (updates.backgroundImagePath !== undefined) {
    existingDesign.backgroundImagePath = sanitizeEventPhotoReference(updates.backgroundImagePath, {
      eventId: existingEventId,
      expectedCategory: 'background',
    });
    designDirty = true;
  }
  if (updates.galleryPhotos !== undefined) {
    existingDesign.galleryPhotos = updates.galleryPhotos
      .map((u) =>
        sanitizeEventPhotoReference(u, {
          eventId: existingEventId,
          expectedCategory: 'carousel',
        }),
      )
      .filter(Boolean)
      .slice(0, 5);
    designDirty = true;
  }
  if (designDirty) {
    patch.design_config = existingDesign;
  }

  let invDirty = false;
  if (updates.coverPhoto !== undefined) {
    const nextCoverPath =
      sanitizeEventPhotoReference(updates.coverPhoto, {
        eventId: existingEventId,
        expectedCategory: 'cover',
      }) || '';
    patch.cover_image_path = nextCoverPath || null;

    if (!nextCoverPath) {
      patch.cover_image_url = null;
      if ('coverOgSignedUrl' in existingInv) {
        delete existingInv.coverOgSignedUrl;
      }
      existingInv.coverVersion = updates.coverVersion?.trim() || String(Date.now());
      invDirty = true;
    } else {
      const nextVersion = updates.coverVersion?.trim() || String(Date.now());
      existingInv.coverVersion = nextVersion;
      invDirty = true;
    }
  }

  if (updates.coverImageUrl !== undefined) {
    const safeHttpsUrl = assertAbsoluteHttpsCoverUrl(updates.coverImageUrl);
    patch.cover_image_url = safeHttpsUrl || null;
    if (safeHttpsUrl) {
      existingInv.coverOgSignedUrl = safeHttpsUrl;
    } else if ('coverOgSignedUrl' in existingInv) {
      delete existingInv.coverOgSignedUrl;
    }
    invDirty = true;
  }

  if (updates.coverVersion !== undefined && updates.coverVersion.trim()) {
    existingInv.coverVersion = updates.coverVersion.trim().slice(0, 64);
    invDirty = true;
  }

  if (updates.backgroundMusicPath !== undefined) {
    const safeAudioPath = sanitizeEventAudioReference(updates.backgroundMusicPath, {
      eventId: existingEventId,
    });
    patch.background_music_path = safeAudioPath || null;
    existingInv.backgroundMusicPath = safeAudioPath;
    invDirty = true;
  }

  if (updates.backgroundMusicUrl !== undefined) {
    const safeAudioUrl = sanitizeEventMusicUrl(updates.backgroundMusicUrl);
    patch.background_music_url = safeAudioUrl || null;
    existingInv.backgroundMusicUrl = safeAudioUrl;
    invDirty = true;
  }

  if (updates.backgroundMusicTitle !== undefined) {
    const safeAudioTitle = updates.backgroundMusicTitle.trim().slice(0, 120);
    patch.background_music_title = safeAudioTitle || null;
    existingInv.backgroundMusicTitle = safeAudioTitle;
    invDirty = true;
  }

  const setInvText = (key: string, val: string | undefined, maxLen: number) => {
    if (val === undefined) return;
    existingInv[key] = val.trim().slice(0, maxLen);
    invDirty = true;
  };

  setInvText('venueCity', updates.venueCity, 100);
  setInvText('coupleNames', updates.coupleNames, 160);
  setInvText('introText', updates.introText, 500);
  setInvText('storyTitle', updates.storyTitle, 100);
  setInvText('storyText', updates.storyText, 1200);
  setInvText('eventDateLabel', updates.eventDateLabel, 100);
  setInvText('eventTimeLabel', updates.eventTimeLabel, 40);
  setInvText('closingThanksText', updates.closingThanksText, 200);
  setInvText('ceremonyTitle', updates.ceremonyTitle, 80);
  setInvText('ceremonyTime', updates.ceremonyTime, 40);
  setInvText('ceremonyVenue', updates.ceremonyVenue, 160);
  setInvText('ceremonyAddress', updates.ceremonyAddress, 200);
  if (updates.ceremonyMapsUrl !== undefined) {
    existingInv.ceremonyMapsUrl = sanitizeEventMapsUrl(updates.ceremonyMapsUrl);
    invDirty = true;
  }
  setInvText('receptionTitle', updates.receptionTitle, 80);
  setInvText('receptionTime', updates.receptionTime, 40);
  setInvText('receptionVenue', updates.receptionVenue, 160);
  setInvText('receptionAddress', updates.receptionAddress, 200);
  if (updates.receptionMapsUrl !== undefined) {
    existingInv.receptionMapsUrl = sanitizeEventMapsUrl(updates.receptionMapsUrl);
    invDirty = true;
  }
  setInvText('rsvpNote', updates.rsvpNote, 300);
  setInvText('dressCodeTitle', updates.dressCodeTitle, 80);
  setInvText('dressCodePalette', updates.dressCodePalette, 160);
  setInvText('guestbookPrompt', updates.guestbookPrompt, 400);
  setInvText('giftTitle', updates.giftTitle, 100);
  setInvText('giftNote', updates.giftNote, 500);
  setInvText('whatsappNumber', updates.whatsappNumber, 32);

  if (invDirty) {
    patch.invitation_config = existingInv;
  }

  return patch;
}

export function buildSupabaseEventDuplicatePayload(
  srcRow: Record<string, unknown>,
  ownerUid: string,
  publicSlug: string,
): Record<string, unknown> {
  const sourceTitle = String(srcRow.name ?? 'Événement');
  const copyTitle = `${sourceTitle} (Copie)`.slice(0, 160);
  const srcDesign = isPlainObjectRecord(srcRow.design_config) ? { ...srcRow.design_config } : {};
  const srcInv = isPlainObjectRecord(srcRow.invitation_config)
    ? { ...srcRow.invitation_config }
    : {};
  const srcSettings = isPlainObjectRecord(srcRow.settings) ? { ...srcRow.settings } : {};

  // Ne jamais copier les chemins Storage privés de l'événement original ;
  // conserver uniquement les anciennes URLs Cloudinary HTTPS si présentes.
  const keepLegacyCloudinaryOnly = (raw: unknown): string => {
    if (typeof raw !== 'string') return '';
    return isLegacyCloudinaryUrl(raw) ? optimizeCloudinaryUrl(raw).slice(0, 1000) : '';
  };

  srcDesign.storyPhoto = keepLegacyCloudinaryOnly(srcDesign.storyPhoto);
  srcDesign.backgroundImagePath = keepLegacyCloudinaryOnly(srcDesign.backgroundImagePath);
  srcDesign.galleryPhotos = Array.isArray(srcDesign.galleryPhotos)
    ? srcDesign.galleryPhotos.map((item) => keepLegacyCloudinaryOnly(item)).filter(Boolean).slice(0, 5)
    : [];
  const cleanCardOpacity = sanitizeCardOpacity(srcDesign.cardOpacity);
  if (cleanCardOpacity !== undefined) {
    srcDesign.cardOpacity = cleanCardOpacity;
  } else {
    delete srcDesign.cardOpacity;
  }
  if (srcDesign.templateKey !== undefined) {
    srcDesign.templateKey = sanitizeInvitationTemplateKey(srcDesign.templateKey);
  }

  const duplicatedCover = keepLegacyCloudinaryOnly(srcRow.cover_image_path) || null;
  const duplicatedLogo = keepLegacyCloudinaryOnly(srcRow.logo_image_path) || null;

  // Ne pas référencer un fichier audio Storage de l'événement original ;
  // conserver uniquement une éventuelle URL HTTPS externe non liée au stockage de cet événement.
  const srcMusicUrl = sanitizeEventMusicUrl(
    typeof srcRow.background_music_url === 'string'
      ? srcRow.background_music_url
      : typeof srcInv.backgroundMusicUrl === 'string'
        ? srcInv.backgroundMusicUrl
        : '',
  );
  const srcEventId = typeof srcRow.id === 'string' ? srcRow.id.trim().toLowerCase() : '';
  const isSourceEventStorageAudio =
    srcMusicUrl.includes(`/${EVENT_AUDIO_BUCKET}/`) ||
    (srcEventId.length > 0 && srcMusicUrl.toLowerCase().includes(`/${srcEventId}/audio/`));
  const duplicatedMusicUrl = isSourceEventStorageAudio ? '' : srcMusicUrl;
  const duplicatedMusicTitle = duplicatedMusicUrl
    ? String(srcRow.background_music_title ?? srcInv.backgroundMusicTitle ?? '').trim().slice(0, 120)
    : '';

  delete srcInv.backgroundMusicPath;
  if (duplicatedMusicUrl) {
    srcInv.backgroundMusicUrl = duplicatedMusicUrl;
    if (duplicatedMusicTitle) {
      srcInv.backgroundMusicTitle = duplicatedMusicTitle;
    } else {
      delete srcInv.backgroundMusicTitle;
    }
  } else {
    delete srcInv.backgroundMusicUrl;
    delete srcInv.backgroundMusicTitle;
  }

  return {
    organization_id: srcRow.organization_id,
    owner_uid: ownerUid,
    name: copyTitle,
    public_slug: publicSlug,
    event_type: srcRow.event_type ?? 'WEDDING',
    starts_at: srcRow.starts_at ?? new Date().toISOString(),
    venue_name: srcRow.venue_name ?? '',
    venue_address: srcRow.venue_address ?? null,
    status: 'draft',
    cover_image_path: duplicatedCover,
    logo_image_path: duplicatedLogo,
    theme_key: srcRow.theme_key ?? 'champagne_espresso',
    primary_color: srcRow.primary_color ?? null,
    secondary_color: srcRow.secondary_color ?? null,
    design_config: srcDesign,
    invitation_config: srcInv,
    settings: srcSettings,
  };
}

export interface MediaRemovalBatchResult {
  deleted: string[];
  failed: Array<{ path: string; error: string }>;
}

export class EventMediaOperationError extends Error {
  stage: 'upload' | 'persist';
  compensatedPaths: string[];
  failedCompensationPaths: string[];

  constructor(input: {
    message: string;
    stage: 'upload' | 'persist';
    compensatedPaths: string[];
    failedCompensationPaths: string[];
  }) {
    super(input.message);
    this.name = 'EventMediaOperationError';
    this.stage = input.stage;
    this.compensatedPaths = input.compensatedPaths;
    this.failedCompensationPaths = input.failedCompensationPaths;
  }
}

export interface EventMediaOperationResult<TPersistResult> {
  persistResult: TPersistResult;
  uploadedPaths: string[];
  cleanedOldPaths: string[];
  failedOldCleanup: Array<{ path: string; error: string }>;
}

export async function executeEventMediaOperation<TUploadItem, TPersistResult>(input: {
  eventId: string;
  uploadItems: TUploadItem[];
  uploadFile: (item: TUploadItem) => Promise<{ path: string; category: EventMediaCategory }>;
  persist: (uploaded: Array<{ item: TUploadItem; path: string }>) => Promise<TPersistResult>;
  pathsToDeleteAfterPersist?: string[];
  removePaths: (paths: string[], expectedEventId: string) => Promise<MediaRemovalBatchResult>;
}): Promise<EventMediaOperationResult<TPersistResult>> {
  const { eventId, uploadItems, uploadFile, persist, pathsToDeleteAfterPersist = [], removePaths } =
    input;

  const uploadedResults: Array<{ item: TUploadItem; path: string }> = [];
  const uploadedPaths: string[] = [];

  const runCompensatoryCleanup = async (
    stage: 'upload' | 'persist',
    cause: unknown,
  ): Promise<never> => {
    const baseMessage =
      cause instanceof Error
        ? cause.message
        : stage === 'upload'
          ? 'Échec lors de l’envoi d’une image vers Supabase Storage.'
          : 'Échec de l’enregistrement en base de données après l’envoi des images.';

    if (uploadedPaths.length === 0) {
      throw new EventMediaOperationError({
        message: baseMessage,
        stage,
        compensatedPaths: [],
        failedCompensationPaths: [],
      });
    }

    try {
      const removal = await removePaths(uploadedPaths, eventId);
      if (removal.failed.length > 0) {
        const failedList = removal.failed.map((f) => f.path);
        throw new EventMediaOperationError({
          message: `${baseMessage} Attention : impossible de supprimer automatiquement les fichiers envoyés (${failedList.join(', ')}). Conservez ces chemins pour nettoyage ultérieur.`,
          stage,
          compensatedPaths: removal.deleted,
          failedCompensationPaths: failedList,
        });
      }
      throw new EventMediaOperationError({
        message: baseMessage,
        stage,
        compensatedPaths: removal.deleted,
        failedCompensationPaths: [],
      });
    } catch (cleanupErr) {
      if (cleanupErr instanceof EventMediaOperationError) {
        throw cleanupErr;
      }
      throw new EventMediaOperationError({
        message: `${baseMessage} Attention : échec de la suppression compensatoire pour les chemins : ${uploadedPaths.join(', ')}.`,
        stage,
        compensatedPaths: [],
        failedCompensationPaths: [...uploadedPaths],
      });
    }
  };

  for (const item of uploadItems) {
    try {
      const uploaded = await uploadFile(item);
      if (!isEventMediaStoragePathForEvent(uploaded.path, eventId, uploaded.category)) {
        throw new Error(
          `Chemin Storage invalide reçu (${uploaded.path}) pour l’événement ${eventId} (${uploaded.category}).`,
        );
      }
      uploadedPaths.push(uploaded.path);
      uploadedResults.push({ item, path: uploaded.path });
    } catch (err) {
      await runCompensatoryCleanup('upload', err);
    }
  }

  let persistResult!: TPersistResult;
  try {
    persistResult = await persist(uploadedResults);
  } catch (err) {
    await runCompensatoryCleanup('persist', err);
  }

  const uploadedSet = new Set(uploadedPaths);
  const eligibleOldPaths = Array.from(
    new Set(
      pathsToDeleteAfterPersist
        .map((p) => p.trim())
        .filter((p) => Boolean(p) && !uploadedSet.has(p) && isEventMediaStoragePathForEvent(p, eventId)),
    ),
  );

  if (eligibleOldPaths.length === 0) {
    return {
      persistResult,
      uploadedPaths,
      cleanedOldPaths: [],
      failedOldCleanup: [],
    };
  }

  try {
    const removal = await removePaths(eligibleOldPaths, eventId);
    return {
      persistResult,
      uploadedPaths,
      cleanedOldPaths: removal.deleted,
      failedOldCleanup: removal.failed,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Erreur inconnue de suppression Storage.';
    return {
      persistResult,
      uploadedPaths,
      cleanedOldPaths: [],
      failedOldCleanup: eligibleOldPaths.map((p) => ({ path: p, error: errMsg })),
    };
  }
}

