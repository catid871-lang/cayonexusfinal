/**
 * Configuration visuelle et utilitaires de formatage du modèle « Prestige Wedding ».
 * Fidèle à la direction artistique : brun espresso profond, cuivre / orange brûlé,
 * cartes crème et ivoire, typographies éditoriales.
 */

export const PRESTIGE_WEDDING_CONFIG = {
  templateKey: 'prestige_wedding' as const,
  displayName: 'Prestige Wedding',
  heroEyebrow: 'Save the Date',
  heroSubscript: 'Nous nous marions',
  defaultVenueFallback: 'Lieu de réception à confirmer',
  defaultTableFallback: 'À attribuer à l’accueil',
  defaultGuestFallback: 'Cher(e) invité(e)',
  dressCodeEyebrow: 'DRESS CODE',
  palette: {
    backdropBg: '#1E130D',
    backdropDeep: '#140C08',
    cardDarkBg: '#19100B',
    cardElevatedBg: '#271911',
    surfaceIvory: '#FCF4EA',
    surfaceCream: '#FBF3E8',
    inkOnDark: '#FFFFFF',
    inkOnDarkMuted: '#D6C6B8',
    inkPrimary: '#2A170F',
    inkMuted: '#4A372D',
    copperAccent: '#DF5F23',
    copperActionBg: '#C84D16',
    copperBright: '#EE7438',
    copperSoft: '#F3B48E',
    copperBorder: 'rgba(223, 95, 35, 0.36)',
    hairlineDark: 'rgba(255, 255, 255, 0.14)',
    borderLight: '#E3D6C6',
    whatsappBg: '#C84D16',
    qrInk: '#23150E',
  },
  typography: {
    displaySerif: '"Playfair Display", "Cormorant Garamond", Georgia, serif',
    serif: '"Playfair Display", var(--font-invitation-serif), Georgia, serif',
    script: '"Great Vibes", "Alex Brush", cursive',
    sans: '"Poppins", "Montserrat", "DM Sans", system-ui, sans-serif',
    editorialSans: '"Montserrat", "Poppins", system-ui, sans-serif',
    guestSans: '"Poppins", "Montserrat", system-ui, sans-serif',
  },
  timing: {
    revealDurationMs: 620,
    heroEntranceMs: 780,
    carouselIntervalMs: 5000,
  },
} as const;

const FRENCH_MONTHS: Record<string, number> = {
  janvier: 0,
  janv: 0,
  fevrier: 1,
  février: 1,
  fev: 1,
  févr: 1,
  mars: 2,
  mar: 2,
  avril: 3,
  avr: 3,
  mai: 4,
  juin: 5,
  juillet: 6,
  juil: 6,
  aout: 7,
  août: 7,
  septembre: 8,
  sept: 8,
  sep: 8,
  octobre: 9,
  oct: 9,
  novembre: 10,
  nov: 10,
  decembre: 11,
  décembre: 11,
  dec: 11,
  déc: 11,
};

function parseTimeParts(timeLabel?: string): { hours: number; minutes: number } {
  if (!timeLabel) return { hours: 18, minutes: 0 };
  const m = timeLabel.trim().match(/(\d{1,2})\s*[hH:]\s*(\d{2})?/);
  if (!m) return { hours: 18, minutes: 0 };
  const hours = Math.min(23, Math.max(0, Number(m[1]) || 0));
  const minutes = Math.min(59, Math.max(0, Number(m[2] ?? '0') || 0));
  return { hours, minutes };
}

/**
 * Analyse une date saisie en français ("Le 02 Août 2026", "16 · Décembre · 2026",
 * "16/12/2026" ou ISO "2026-12-16") pour alimenter le compte à rebours dynamique,
 * avec repli automatique sur la date ISO `starts_at` enregistrée dans Supabase.
 */
export function parseWeddingTargetDate(
  dateLabel?: string,
  timeLabel?: string,
  isoFallback?: string,
): Date | null {
  const { hours, minutes } = parseTimeParts(timeLabel);
  const raw = (dateLabel ?? '').trim();

  if (raw) {
    // Format ISO YYYY-MM-DD
    const isoMatch = raw.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (isoMatch) {
      const year = Number(isoMatch[1]);
      const month = Number(isoMatch[2]) - 1;
      const day = Number(isoMatch[3]);
      const candidate = new Date(year, month, day, hours, minutes, 0);
      if (!Number.isNaN(candidate.getTime())) return candidate;
    }

    // Format DD/MM/YYYY ou DD-MM-YYYY
    const slashMatch = raw.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
    if (slashMatch) {
      const day = Number(slashMatch[1]);
      const month = Number(slashMatch[2]) - 1;
      const year = Number(slashMatch[3]);
      const candidate = new Date(year, month, day, hours, minutes, 0);
      if (!Number.isNaN(candidate.getTime())) return candidate;
    }

    // Format français libre ("Le 16 Décembre 2026", "16 · Décembre · 2026", "Samedi 16 décembre 2026")
    const normalized = raw
      .toLowerCase()
      .replace(/[·•,|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const wordsMatch = normalized.match(
      /(?:^|\s)(\d{1,2})\s+([a-zàâäéèêëîïôöùûüç]+)\s+(\d{4})(?:\s|$)/i,
    );
    if (wordsMatch) {
      const day = Number(wordsMatch[1]);
      const monthName = wordsMatch[2].replace(/\.$/, '');
      const year = Number(wordsMatch[3]);
      const month = FRENCH_MONTHS[monthName];
      if (month !== undefined && day >= 1 && day <= 31 && year >= 2000) {
        const candidate = new Date(year, month, day, hours, minutes, 0);
        if (!Number.isNaN(candidate.getTime())) return candidate;
      }
    }
  }

  // Repli fiable sur events.starts_at (Supabase) si le libellé est incomplet
  const fallbackRaw = (isoFallback ?? '').trim();
  if (fallbackRaw) {
    const parsedIso = new Date(fallbackRaw);
    if (!Number.isNaN(parsedIso.getTime())) {
      return new Date(
        parsedIso.getFullYear(),
        parsedIso.getMonth(),
        parsedIso.getDate(),
        hours,
        minutes,
        0,
      );
    }
  }

  return null;
}

export function extractCoupleMonogram(coupleNames?: string, fallbackTitle?: string): string {
  const source = (coupleNames || fallbackTitle || '').trim();
  if (!source) return 'P&W';

  const parts = source
    .split(/\s*(?:&|\bet\b|\+|\/)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length >= 2) {
    const a = parts[0].charAt(0).toUpperCase();
    const b = parts[1].charAt(0).toUpperCase();
    if (a && b) return `${a}&${b}`;
  }

  const words = source.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0].charAt(0).toUpperCase()}&${words[1].charAt(0).toUpperCase()}`;
  }
  return source.slice(0, 2).toUpperCase();
}

export function extractGuestInitials(guestName?: string): string {
  const clean = (guestName ?? '').trim();
  if (!clean) return 'I';
  const stripped = clean.replace(/^(?:mr|mme|mlle|m\.|couple|famille|dr|pr)\s+/i, '').trim();
  const words = (stripped || clean).split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'I';
  return words[0].charAt(0).toUpperCase();
}

export function formatHeroDateLine(dateLabel?: string, parsedDate?: Date | null): string {
  if (parsedDate) {
    const monthNames = [
      'Janvier',
      'Février',
      'Mars',
      'Avril',
      'Mai',
      'Juin',
      'Juillet',
      'Août',
      'Septembre',
      'Octobre',
      'Novembre',
      'Décembre',
    ];
    const day = String(parsedDate.getDate()).padStart(2, '0');
    const month = monthNames[parsedDate.getMonth()];
    const year = parsedDate.getFullYear();
    return `${day} · ${month} · ${year}`;
  }
  return (dateLabel ?? '').replace(/^le\s+/i, '').trim();
}

export function extractDateTileDigits(parsedDate?: Date | null): [string, string, string] | null {
  if (!parsedDate) return null;
  const dd = String(parsedDate.getDate()).padStart(2, '0');
  const mm = String(parsedDate.getMonth() + 1).padStart(2, '0');
  const yy = String(parsedDate.getFullYear()).slice(-2);
  return [dd, mm, yy];
}
