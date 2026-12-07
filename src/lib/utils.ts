export function formatTimestamp(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return null;
}

export function generateSafeId(prefix = 'id'): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 20) || 'id';
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${cleanPrefix}_${rand}`;
}

export function generatePublicToken(): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(32);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let token = 'cn_';
  for (let i = 0; i < bytes.length; i += 1) {
    token += alphabet[bytes[i] % alphabet.length];
  }
  return token.trim().toLowerCase();
}

export function generateShortCode(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < bytes.length; i += 1) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return code.trim().toLowerCase();
}

export function slugifyText(input: string): string {
  const base = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return base.length >= 3 ? base : `evenement-${Date.now().toString(36)}`;
}

export function formatDateFr(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatDateLongFr(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(d);
}

export function formatDateTimeFr(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(d);
}

export async function compressImageToDataUrl(
  file: File,
  maxWidth = 720,
  quality = 0.76,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format image invalide.'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / Math.max(1, img.width));
        const targetW = Math.round(img.width * scale);
        const targetH = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Contexte graphique indisponible.'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 145000) {
          resolve(canvas.toDataURL('image/jpeg', 0.58));
        } else {
          resolve(dataUrl);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function compressBoundedEventPhoto(file: File): Promise<string> {
  let dataUrl = await compressImageToDataUrl(file, 640, 0.68);
  if (dataUrl.length > 110000) {
    dataUrl = await compressImageToDataUrl(file, 480, 0.54);
  }
  if (dataUrl.length > 110000) {
    dataUrl = await compressImageToDataUrl(file, 380, 0.46);
  }
  if (dataUrl.length > 110000) {
    throw new Error(
      'Image trop volumineuse après compression (max 110 Ko par photo). Veuillez choisir une photo plus légère.',
    );
  }
  return dataUrl;
}

export function optimizeCloudinaryUrl(rawUrl?: string | null): string {
  const val = (rawUrl ?? '').trim();
  if (!val) return '';
  if (val.startsWith('data:image/')) {
    return val;
  }
  if (!val.startsWith('https://')) {
    return '';
  }

  const marker = '/image/upload/';
  if (val.startsWith('https://res.cloudinary.com/') && val.includes(marker)) {
    const idx = val.indexOf(marker);
    const prefix = val.slice(0, idx + marker.length);
    const suffix = val.slice(idx + marker.length);
    if (!suffix.includes('f_auto') || !suffix.includes('q_auto')) {
      return `${prefix}f_auto,q_auto,w_1400,c_limit/${suffix}`;
    }
  }

  return val;
}

export async function recordAuditLog(
  _action: string,
  _targetCollection: string,
  _targetId: string,
  _details?: string,
): Promise<void> {
  // Les journaux d'audit des tables migrées (organizations, events, event_staff, staff_users)
  // sont enregistrés automatiquement côté serveur par les triggers PostgreSQL dans public.audit_logs.
  // Aucun client ne doit écrire directement dans audit_logs.
}
