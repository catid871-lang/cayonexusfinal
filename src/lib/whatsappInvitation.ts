import type { CayoEventRecord } from '../types/domain';

export interface BuildInvitationMessageInput {
  guestName?: string | null;
  coupleNames?: string | null;
  link?: string | null;
}

export interface InvitationMessageReadiness {
  ready: boolean;
  missingCoupleNames: boolean;
  missingLink: boolean;
  reason: string | null;
}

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
  const cleanToken = (input.publicToken ?? '').trim();
  if (!cleanToken) return '';
  const resolvedOrigin = resolveShareableAppOrigin(input.origin);
  const baseUrl = `${resolvedOrigin}/i/${cleanToken}`;
  const cacheVersion = resolveWhatsAppInvitationCacheVersion(input.event);
  return cacheVersion ? `${baseUrl}?v=${encodeURIComponent(cacheVersion)}` : baseUrl;
}

export function checkInvitationMessageReadiness(input: {
  coupleNames?: string | null;
  link?: string | null;
}): InvitationMessageReadiness {
  const cleanCoupleNames = (input.coupleNames ?? '').trim();
  const cleanLink = (input.link ?? '').trim();
  const missingCoupleNames = cleanCoupleNames.length === 0;
  const missingLink = cleanLink.length === 0;

  if (missingCoupleNames && missingLink) {
    return {
      ready: false,
      missingCoupleNames: true,
      missingLink: true,
      reason:
        'Impossible de préparer le message : les noms des mariés et le lien personnel de l’invité sont manquants.',
    };
  }

  if (missingCoupleNames) {
    return {
      ready: false,
      missingCoupleNames: true,
      missingLink: false,
      reason:
        'Renseignez les noms des mariés dans l’événement pour activer l’envoi et la copie du message d’invitation.',
    };
  }

  if (missingLink) {
    return {
      ready: false,
      missingCoupleNames: false,
      missingLink: true,
      reason: 'Lien personnel d’invitation manquant : impossible d’envoyer le message.',
    };
  }

  return {
    ready: true,
    missingCoupleNames: false,
    missingLink: false,
    reason: null,
  };
}

export function buildInvitationMessage(input: BuildInvitationMessageInput): string {
  const cleanGuestName = (input.guestName ?? '').trim();
  const cleanCoupleNames = (input.coupleNames ?? '').trim();
  const cleanLink = (input.link ?? '').trim();

  if (!cleanCoupleNames || !cleanLink) {
    return '';
  }

  const greetingLine = cleanGuestName ? `Bonjour *${cleanGuestName}* 🌹,` : 'Bonjour,';

  return [
    greetingLine,
    '',
    `Ceci est votre invitation au mariage de *${cleanCoupleNames}* 💍`,
    '',
    'Cliquez sur le lien ci-dessous pour y accéder et confirmer votre présence.',
    '',
    '👇👇👇',
    cleanLink,
  ].join('\n');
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
