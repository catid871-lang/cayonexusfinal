import { formatDateLongFr } from './utils';
import type { CayoEventRecord, EventType, InvitationType } from '../types/domain';

export interface PersonalizedWhatsAppInvitationInput {
  event: Pick<
    CayoEventRecord,
    | 'title'
    | 'eventType'
    | 'coupleNames'
    | 'eventDate'
    | 'eventDateLabel'
    | 'eventTimeLabel'
    | 'venueName'
    | 'venueAddress'
    | 'venueCity'
    | 'ceremonyTitle'
    | 'ceremonyTime'
    | 'ceremonyVenue'
    | 'ceremonyAddress'
    | 'receptionTitle'
    | 'receptionTime'
    | 'receptionVenue'
    | 'receptionAddress'
    | 'coverPhoto'
    | 'coverImageUrl'
    | 'coverVersion'
    | 'updatedAt'
  >;
  guestName: string;
  publicToken: string;
  shortCode: string;
  invitationType?: InvitationType;
  maxEntries: number;
  tableName?: string | null;
  companionNames?: string[];
  origin?: string;
}

const EVENT_TYPE_HEADER_MAP: Record<EventType, string> = {
  WEDDING: '💍 *Invitation de mariage* 💍',
  GALA: '✨ *Invitation de Gala* ✨',
  CORPORATE: '🏛️ *Invitation Officielle* 🏛️',
  BIRTHDAY: '🎂 *Invitation d’anniversaire* 🎂',
  OTHER: '💌 *Invitation personnelle* 💌',
};

function shortDeterministicHash(raw: string): string {
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function resolveWhatsAppInvitationCacheVersion(
  event?: Partial<
    Pick<CayoEventRecord, 'coverVersion' | 'coverImageUrl' | 'coverPhoto' | 'updatedAt'>
  >,
): string {
  if (!event) return '';
  const explicitVersion = (event.coverVersion ?? '').trim();
  if (explicitVersion) {
    const clean = explicitVersion.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
    if (clean) return clean;
  }

  const coverBasis = (event.coverImageUrl || event.coverPhoto || '').trim();
  if (coverBasis) {
    return `c${shortDeterministicHash(coverBasis)}`;
  }

  return '';
}

export function resolveShareableAppOrigin(explicitOrigin?: string): string {
  const rewriteDevPreviewOrigin = (rawOrigin: string): string => {
    const clean = rawOrigin.trim().replace(/\/+$/, '');
    if (!clean) return '';
    try {
      const parsed = new URL(clean);
      if (parsed.hostname.startsWith('ais-dev-')) {
        return `${parsed.protocol}//${parsed.host.replace(/^ais-dev-/, 'ais-pre-')}`;
      }
      return clean;
    } catch {
      return clean;
    }
  };

  const configuredPublicUrl = (
    (import.meta as unknown as { env?: Record<string, string | undefined> })?.env
      ?.VITE_PUBLIC_APP_URL ?? ''
  ).trim();

  const rawExplicit = (explicitOrigin ?? '').trim();
  if (rawExplicit) {
    return rewriteDevPreviewOrigin(rawExplicit);
  }

  if (configuredPublicUrl) {
    return rewriteDevPreviewOrigin(configuredPublicUrl);
  }

  if (typeof window !== 'undefined' && window.location) {
    return rewriteDevPreviewOrigin(window.location.origin);
  }

  return '';
}

export function buildInvitationShareUrl(input: {
  origin?: string;
  publicToken: string;
  event?: Partial<
    Pick<CayoEventRecord, 'coverVersion' | 'coverImageUrl' | 'coverPhoto' | 'updatedAt'>
  >;
}): string {
  const resolvedOrigin = resolveShareableAppOrigin(input.origin);
  const cleanToken = input.publicToken.trim();
  const baseUrl = `${resolvedOrigin}/i/${cleanToken}`;
  const cacheVersion = resolveWhatsAppInvitationCacheVersion(input.event);
  return cacheVersion ? `${baseUrl}?v=${encodeURIComponent(cacheVersion)}` : baseUrl;
}

function normalizeDateText(rawDateLabel: string | undefined, eventDateIso: string): string {
  const fromIso = formatDateLongFr(eventDateIso);
  const candidate = (rawDateLabel ?? '').trim();
  const base = candidate || (fromIso !== '—' ? fromIso : '');
  if (!base) return '';
  return base.replace(/^le\s+/i, '').trim();
}

function buildLocationSummary(
  event: PersonalizedWhatsAppInvitationInput['event'],
): string {
  const mainVenue = (event.receptionVenue || event.venueName || '').trim();
  const mainAddress = (event.receptionAddress || event.venueAddress || '').trim();
  const city = (event.venueCity || '').trim();

  const parts: string[] = [];
  if (mainVenue) parts.push(mainVenue);
  if (
    mainAddress &&
    mainAddress.toLowerCase() !== mainVenue.toLowerCase()
  ) {
    parts.push(mainAddress);
  }
  if (
    city &&
    !parts.some((p) => p.toLowerCase().includes(city.toLowerCase()))
  ) {
    parts.push(city);
  }
  return parts.join(' — ');
}

function formatAuthorizedPlacesLine(
  maxEntries: number,
  invitationType?: InvitationType,
  companionNames?: string[],
): string {
  const safeCount = Math.max(1, Math.round(Number.isFinite(maxEntries) ? maxEntries : 1));
  const unit = safeCount > 1 ? 'personnes' : 'personne';
  const typeHint =
    invitationType === 'couple'
      ? 'Couple'
      : invitationType === 'group'
        ? 'Groupe / Famille'
        : 'Solo';

  const cleanCompanions = (companionNames ?? [])
    .map((c) => c.trim())
    .filter(Boolean);

  if (cleanCompanions.length > 0) {
    return `👥 Places autorisées : *${safeCount} ${unit}* (${typeHint} · avec ${cleanCompanions.join(', ')})`;
  }
  return `👥 Places autorisées : *${safeCount} ${unit}* (${typeHint})`;
}

export function buildPersonalizedWhatsAppInvitationMessage(
  input: PersonalizedWhatsAppInvitationInput,
): string {
  const { event } = input;
  const cleanGuestName = input.guestName.trim() || 'Cher(e) invité(e)';
  const hostNames = (event.coupleNames || event.title || 'Les organisateurs').trim();
  const header = EVENT_TYPE_HEADER_MAP[event.eventType] ?? EVENT_TYPE_HEADER_MAP.OTHER;

  const introLine =
    event.eventType === 'WEDDING'
      ? `C’est avec une immense joie que *${hostNames}* vous invitent à célébrer leur union ✨`
      : `C’est avec un immense plaisir que *${hostNames}* vous invitent à partager *${event.title.trim()}* ✨`;

  const dateText = normalizeDateText(event.eventDateLabel, event.eventDate);
  const timeText = (
    event.receptionTime ||
    event.eventTimeLabel ||
    event.ceremonyTime ||
    ''
  ).trim();

  const dateTimeLine = dateText
    ? timeText
      ? `📆 ${dateText} à ${timeText}`
      : `📆 ${dateText}`
    : timeText
      ? `📆 À ${timeText}`
      : '';

  const locationSummary = buildLocationSummary(event);
  const locationLine = locationSummary ? `📍 ${locationSummary}` : '';

  const ceremonyVenue = (event.ceremonyVenue || '').trim();
  const ceremonyTime = (event.ceremonyTime || '').trim();
  const receptionVenue = (event.receptionVenue || event.venueName || '').trim();
  const hasDistinctCeremony =
    event.eventType === 'WEDDING' &&
    Boolean(ceremonyVenue || ceremonyTime) &&
    (ceremonyVenue.toLowerCase() !== receptionVenue.toLowerCase() ||
      (ceremonyTime && ceremonyTime !== timeText));

  const ceremonyLine = hasDistinctCeremony
    ? `⛪ ${event.ceremonyTitle?.trim() || 'Cérémonie'} : ${[ceremonyTime, ceremonyVenue].filter(Boolean).join(' · ')}`
    : '';

  const cleanTable = (input.tableName ?? '').trim();
  const tableLine = cleanTable
    ? `🪑 Table : *${cleanTable}*`
    : '🪑 Table : *À attribuer à l’accueil*';

  const placesLine = formatAuthorizedPlacesLine(
    input.maxEntries,
    input.invitationType,
    input.companionNames,
  );

  const cleanCode = input.shortCode.trim();
  const passLine = cleanCode ? `🎟️ Code d’accès : *${cleanCode}*` : '';

  const invitationUrl = buildInvitationShareUrl({
    origin: input.origin,
    publicToken: input.publicToken,
    event,
  });

  const lines = [
    header,
    `Bonjour *${cleanGuestName}* 🌹,`,
    introLine,
    dateTimeLine,
    ceremonyLine,
    locationLine,
    tableLine,
    placesLine,
    passLine,
    '👉 Ouvrez votre invitation personnelle :',
    invitationUrl,
    'Nous comptons sur votre présence 🤍',
  ].filter((line) => line.length > 0);

  return lines.join('\n');
}

export function normalizeWhatsAppPhone(rawPhone?: string | null): string {
  const digits = (rawPhone ?? '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('00') && digits.length > 6) {
    return digits.slice(2);
  }
  return digits;
}

export function buildWhatsAppShareUrl(
  phone: string | undefined | null,
  message: string,
): string {
  const cleanPhone = normalizeWhatsAppPhone(phone);
  const encodedText = encodeURIComponent(message);
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;
}
