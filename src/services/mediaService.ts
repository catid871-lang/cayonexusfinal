import { requireSupabaseClient, supabase } from '../lib/supabase/client';
import { refreshSupabaseSession } from './authService';
import { optimizeCloudinaryUrl } from '../lib/utils';
import type { EventMediaCategory } from '../types/domain';
import {
  ALLOWED_AUDIO_INPUT_ACCEPT,
  ALLOWED_AUDIO_MIME_TYPES,
  ALLOWED_IMAGE_INPUT_ACCEPT,
  ALLOWED_UPLOAD_MIME_TYPES,
  EVENT_AUDIO_BUCKET,
  EVENT_COVERS_PUBLIC_BUCKET,
  EVENT_MEDIA_BUCKET,
  EventMediaOperationError,
  MAX_AUDIO_FILE_BYTES,
  MAX_UPLOAD_FILE_BYTES,
  assertAbsoluteHttpsCoverUrl,
  buildEventAudioObjectPath,
  buildEventMediaObjectPath,
  executeEventMediaOperation,
  isEventAudioStoragePathForEvent,
  isEventMediaStoragePathForEvent,
  isLegacyCloudinaryUrl,
  normalizeAudioFileMimeType,
  normalizeImageFileMimeType,
  parseEventAudioStoragePath,
  parseEventMediaStoragePath,
  sanitizeEventMusicUrl,
  validateAudioFileBeforeUpload,
  validateImageFileBeforeUpload,
  type EventMediaOperationResult,
  type MediaRemovalBatchResult,
} from './eventPatchUtils';

export {
  ALLOWED_AUDIO_INPUT_ACCEPT,
  ALLOWED_AUDIO_MIME_TYPES,
  ALLOWED_IMAGE_INPUT_ACCEPT,
  ALLOWED_UPLOAD_MIME_TYPES,
  EVENT_AUDIO_BUCKET,
  EVENT_COVERS_PUBLIC_BUCKET,
  EVENT_MEDIA_BUCKET,
  EventMediaOperationError,
  MAX_AUDIO_FILE_BYTES,
  MAX_UPLOAD_FILE_BYTES,
  assertAbsoluteHttpsCoverUrl,
  buildEventAudioObjectPath,
  buildEventMediaObjectPath,
  executeEventMediaOperation,
  isEventAudioStoragePathForEvent,
  isEventMediaStoragePathForEvent,
  isLegacyCloudinaryUrl,
  normalizeAudioFileMimeType,
  normalizeImageFileMimeType,
  optimizeCloudinaryUrl,
  parseEventAudioStoragePath,
  parseEventMediaStoragePath,
  sanitizeEventMusicUrl,
  validateAudioFileBeforeUpload,
  validateImageFileBeforeUpload,
  type EventMediaOperationResult,
  type MediaRemovalBatchResult,
};

const DEFAULT_SIGNED_URL_TTL_SECONDS = 3600;
const SIGNED_URL_CACHE_SAFETY_MARGIN_MS = 60 * 1000;

const signedUrlCache = new Map<string, { url: string; expiresAtMs: number }>();

export function invalidateSignedMediaCache(paths?: string[]): void {
  if (!paths) {
    signedUrlCache.clear();
    return;
  }
  for (const path of paths) {
    signedUrlCache.delete(path.trim());
  }
}

export const MIN_COVER_OG_WIDTH = 1200;
export const MIN_COVER_OG_HEIGHT = 630;
export const MAX_WHATSAPP_OG_BYTES = 280 * 1024; // Idéal WhatsApp : JPG >= 1200x630 et < 300 Ko

export interface ImageDimensionsCheck {
  width: number;
  height: number;
  meetsOgMinimum: boolean;
  warning: string | null;
}

export interface PreparedCoverImageResult {
  file: File;
  mimeType: string;
  width: number | null;
  height: number | null;
  upscaled: boolean;
}

export async function getImageDimensions(
  file: File,
): Promise<{ width: number; height: number } | null> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      const dims = { width: bitmap.width, height: bitmap.height };
      bitmap.close();
      return dims;
    } catch {
      // Fallback HTMLImageElement ci-dessous
    }
  }

  if (typeof Image !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) {
    const objectUrl = URL.createObjectURL(file);
    try {
      const dims = await new Promise<{ width: number; height: number }>((resolve, reject) => {
        const img = new Image();
        img.onload = () =>
          resolve({
            width: img.naturalWidth || img.width,
            height: img.naturalHeight || img.height,
          });
        img.onerror = () => reject(new Error('Fichier image invalide ou corrompu.'));
        img.src = objectUrl;
      });
      return dims;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  return null;
}

export async function verifyImageDecodable(file: File): Promise<void> {
  const dims = await getImageDimensions(file);
  if (dims && (dims.width < 1 || dims.height < 1)) {
    throw new Error('Fichier image invalide ou corrompu.');
  }
}

export async function inspectCoverImageDimensions(
  file: File,
): Promise<ImageDimensionsCheck | null> {
  const dims = await getImageDimensions(file);
  if (!dims) return null;
  const meetsOgMinimum = dims.width >= MIN_COVER_OG_WIDTH && dims.height >= MIN_COVER_OG_HEIGHT;
  return {
    width: dims.width,
    height: dims.height,
    meetsOgMinimum,
    warning: meetsOgMinimum
      ? null
      : `Dimensions détectées : ${dims.width} × ${dims.height} px — redimensionnement automatique vers ≥ ${MIN_COVER_OG_WIDTH} × ${MIN_COVER_OG_HEIGHT} px pour un grand aperçu WhatsApp.`,
  };
}

export async function prepareCoverImageForWhatsAppOg(
  file: File,
): Promise<PreparedCoverImageResult> {
  const normalizedMime = await validateEventImageFile(file);
  const dims = await getImageDimensions(file);
  if (!dims) {
    return {
      file,
      mimeType: normalizedMime,
      width: null,
      height: null,
      upscaled: false,
    };
  }

  const needsUpscale = dims.width < MIN_COVER_OG_WIDTH || dims.height < MIN_COVER_OG_HEIGHT;
  const needsWeightOptimization =
    file.size > MAX_WHATSAPP_OG_BYTES || normalizedMime === 'image/gif';

  if (!needsUpscale && !needsWeightOptimization) {
    return {
      file,
      mimeType: normalizedMime,
      width: dims.width,
      height: dims.height,
      upscaled: false,
    };
  }

  // En environnement navigateur, on garantit >= 1200x630 ET < 480 Ko (limite WhatsApp = 600 Ko).
  if (
    typeof document === 'undefined' ||
    typeof Image === 'undefined' ||
    typeof URL === 'undefined' ||
    !URL.createObjectURL
  ) {
    return {
      file,
      mimeType: normalizedMime,
      width: dims.width,
      height: dims.height,
      upscaled: false,
    };
  }

  let targetWidth = dims.width;
  let targetHeight = dims.height;

  if (needsUpscale) {
    const scale = Math.max(
      MIN_COVER_OG_WIDTH / Math.max(1, dims.width),
      MIN_COVER_OG_HEIGHT / Math.max(1, dims.height),
    );
    targetWidth = Math.max(MIN_COVER_OG_WIDTH, Math.ceil(dims.width * scale));
    targetHeight = Math.max(MIN_COVER_OG_HEIGHT, Math.ceil(dims.height * scale));
  } else {
    const maxEdge = Math.max(dims.width, dims.height);
    if (maxEdge > 1400) {
      const downScale = 1400 / maxEdge;
      const candidateW = Math.round(dims.width * downScale);
      const candidateH = Math.round(dims.height * downScale);
      if (candidateW >= MIN_COVER_OG_WIDTH && candidateH >= MIN_COVER_OG_HEIGHT) {
        targetWidth = candidateW;
        targetHeight = candidateH;
      }
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Impossible de décoder la photo de couverture.'));
      el.src = objectUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        file,
        mimeType: normalizedMime,
        width: dims.width,
        height: dims.height,
        upscaled: false,
      };
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    let chosenBlob: Blob | null = null;
    for (const quality of [0.88, 0.8, 0.72, 0.64, 0.56, 0.48]) {
      const candidate = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((out) => resolve(out), 'image/jpeg', quality),
      );
      if (candidate && candidate.size >= 100) {
        chosenBlob = candidate;
        if (candidate.size <= MAX_WHATSAPP_OG_BYTES) {
          break;
        }
      }
    }

    if (!chosenBlob || chosenBlob.size < 100 || chosenBlob.size > MAX_UPLOAD_FILE_BYTES) {
      return {
        file,
        mimeType: normalizedMime,
        width: dims.width,
        height: dims.height,
        upscaled: false,
      };
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'cover';
    const preparedFile = new File([chosenBlob], `${baseName}_og.jpg`, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });

    return {
      file: preparedFile,
      mimeType: 'image/jpeg',
      width: targetWidth,
      height: targetHeight,
      upscaled: needsUpscale,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function validateEventImageFile(file: File): Promise<string> {
  const normalizedMime = validateImageFileBeforeUpload(file);
  await verifyImageDecodable(file);
  return normalizedMime;
}

async function requireAuthenticatedSupabaseClient() {
  const client = requireSupabaseClient();
  const { data: sessionData, error: sessionError } = await client.auth.getSession();
  if (sessionError) {
    throw new Error('Impossible de vérifier la session Supabase.');
  }

  let activeSession = sessionData.session;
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

  if (!activeSession?.access_token) {
    throw new Error('Session expirée. Veuillez vous reconnecter.');
  }

  return { supabase: client, session: activeSession };
}

async function getOptionalAuthenticatedSupabaseClient() {
  if (!supabase) return null;
  const { data: sessionData, error } = await supabase.auth.getSession();
  if (error || !sessionData.session?.access_token) {
    return null;
  }
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (
    typeof sessionData.session.expires_at === 'number' &&
    sessionData.session.expires_at - nowSeconds < 60
  ) {
    await refreshSupabaseSession().catch(() => null);
  }
  return supabase;
}

async function getSupabaseClientForSignedRead() {
  const authed = await getOptionalAuthenticatedSupabaseClient();
  if (authed) return authed;
  return supabase ?? null;
}

function appendVersionToPublicStorageUrl(rawUrl: string, version: string): string {
  const safeHttps = assertAbsoluteHttpsCoverUrl(rawUrl);
  if (!safeHttps) return '';
  const cleanVersion = version.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  if (!cleanVersion) return safeHttps;
  const separator = safeHttps.includes('?') ? '&' : '?';
  return `${safeHttps}${separator}v=${encodeURIComponent(cleanVersion)}`;
}

async function uploadToPublicCoverBucket(input: {
  client: ReturnType<typeof requireSupabaseClient>;
  objectPath: string;
  file: File;
  contentType: string;
  coverVersion: string;
}): Promise<string> {
  const { client, objectPath, file, contentType, coverVersion } = input;
  try {
    const { error } = await client.storage
      .from(EVENT_COVERS_PUBLIC_BUCKET)
      .upload(objectPath, file, {
        contentType,
        cacheControl: '31536000',
        upsert: true,
      });
    if (error) {
      return '';
    }
    const { data } = client.storage.from(EVENT_COVERS_PUBLIC_BUCKET).getPublicUrl(objectPath);
    return appendVersionToPublicStorageUrl(data?.publicUrl, coverVersion);
  } catch {
    return '';
  }
}

export interface UploadedEventMediaResult {
  path: string;
  category: EventMediaCategory;
  publicCoverUrl?: string;
  coverVersion?: string;
  width?: number | null;
  height?: number | null;
  upscaled?: boolean;
}

export async function uploadEventMediaFile(input: {
  file: File;
  eventId: string;
  category: EventMediaCategory;
}): Promise<UploadedEventMediaResult> {
  const { file, eventId, category } = input;

  let uploadFile = file;
  let normalizedMime = '';
  let coverWidth: number | null = null;
  let coverHeight: number | null = null;
  let upscaled = false;

  if (category === 'cover') {
    const prepared = await prepareCoverImageForWhatsAppOg(file);
    uploadFile = prepared.file;
    normalizedMime = prepared.mimeType;
    coverWidth = prepared.width;
    coverHeight = prepared.height;
    upscaled = prepared.upscaled;
  } else {
    normalizedMime = await validateEventImageFile(file);
  }

  const objectPath = buildEventMediaObjectPath(eventId, category, normalizedMime);
  const { supabase: client } = await requireAuthenticatedSupabaseClient();

  const { error } = await client.storage
    .from(EVENT_MEDIA_BUCKET)
    .upload(objectPath, uploadFile, {
      contentType: normalizedMime,
      cacheControl: '3600',
      upsert: false,
    });

  if (error) {
    throw new Error(
      `Échec de l’envoi vers Supabase Storage (${category}) : ${error.message}`,
    );
  }

  if (category !== 'cover') {
    return { path: objectPath, category };
  }

  const coverVersion = String(Date.now());
  let publicCoverUrl = await uploadToPublicCoverBucket({
    client,
    objectPath,
    file: uploadFile,
    contentType: normalizedMime,
    coverVersion,
  });

  if (!publicCoverUrl) {
    publicCoverUrl = await createLongLivedCoverOgSignedUrl(objectPath, eventId).catch(() => '');
  }

  return {
    path: objectPath,
    category,
    publicCoverUrl: assertAbsoluteHttpsCoverUrl(publicCoverUrl) || undefined,
    coverVersion,
    width: coverWidth,
    height: coverHeight,
    upscaled,
  };
}

export async function deleteEventMediaPaths(
  paths: string[],
  expectedEventId: string,
): Promise<MediaRemovalBatchResult> {
  const cleanEventId = expectedEventId.trim();
  const uniquePaths = Array.from(new Set(paths.map((p) => p.trim()).filter(Boolean)));

  if (uniquePaths.length === 0) {
    return { deleted: [], failed: [] };
  }

  const validPaths: string[] = [];
  const failed: Array<{ path: string; error: string }> = [];

  for (const path of uniquePaths) {
    if (!isEventMediaStoragePathForEvent(path, cleanEventId)) {
      failed.push({
        path,
        error: `Chemin rejeté : n’appartient pas à l’événement ${cleanEventId} ou catégorie invalide.`,
      });
    } else {
      validPaths.push(path);
    }
  }

  if (validPaths.length === 0) {
    return { deleted: [], failed };
  }

  try {
    const { supabase } = await requireAuthenticatedSupabaseClient();
    const { error } = await supabase.storage.from(EVENT_MEDIA_BUCKET).remove(validPaths);
    // Nettoyage best-effort du bucket public event-covers
    void supabase.storage.from(EVENT_COVERS_PUBLIC_BUCKET).remove(validPaths).catch(() => null);

    if (error) {
      for (const path of validPaths) {
        failed.push({ path, error: error.message });
      }
      return { deleted: [], failed };
    }

    invalidateSignedMediaCache(validPaths);
    return { deleted: validPaths, failed };
  } catch (err) {
    const errMsg =
      err instanceof Error ? err.message : 'Erreur lors de la suppression dans Supabase Storage.';
    for (const path of validPaths) {
      failed.push({ path, error: errMsg });
    }
    return { deleted: [], failed };
  }
}

export async function resolveEventMediaDisplayUrl(
  rawRef: string | null | undefined,
  options?: {
    eventId?: string;
    expectedCategory?: EventMediaCategory;
    expiresInSeconds?: number;
  },
): Promise<string> {
  const trimmed = (rawRef ?? '').trim();
  if (!trimmed) return '';

  if (isLegacyCloudinaryUrl(trimmed)) {
    return optimizeCloudinaryUrl(trimmed);
  }

  const parsed = parseEventMediaStoragePath(trimmed);
  if (!parsed) return '';

  if (
    options?.eventId &&
    parsed.eventId.toLowerCase() !== options.eventId.trim().toLowerCase()
  ) {
    return '';
  }
  if (options?.expectedCategory && parsed.category !== options.expectedCategory) {
    return '';
  }

  const nowMs = Date.now();
  const cached = signedUrlCache.get(parsed.path);
  if (cached && cached.expiresAtMs - SIGNED_URL_CACHE_SAFETY_MARGIN_MS > nowMs) {
    return cached.url;
  }

  const ttl = Math.max(60, Math.min(86400, options?.expiresInSeconds ?? DEFAULT_SIGNED_URL_TTL_SECONDS));
  const authedClient = await getOptionalAuthenticatedSupabaseClient();
  const client = authedClient ?? (await getSupabaseClientForSignedRead());
  if (!client) {
    return '';
  }

  if (authedClient) {
    const { data, error } = await authedClient.storage
      .from(EVENT_MEDIA_BUCKET)
      .createSignedUrl(parsed.path, ttl);

    if (!error && data?.signedUrl) {
      signedUrlCache.set(parsed.path, {
        url: data.signedUrl,
        expiresAtMs: nowMs + ttl * 1000,
      });
      return data.signedUrl;
    }
  }

  const { data: pubData } = client.storage.from(EVENT_MEDIA_BUCKET).getPublicUrl(parsed.path);
  const safePub = assertAbsoluteHttpsCoverUrl(pubData?.publicUrl);
  if (safePub) {
    return safePub;
  }

  const { data, error } = await client.storage
    .from(EVENT_MEDIA_BUCKET)
    .createSignedUrl(parsed.path, ttl);

  if (!error && data?.signedUrl) {
    signedUrlCache.set(parsed.path, {
      url: data.signedUrl,
      expiresAtMs: nowMs + ttl * 1000,
    });
    return data.signedUrl;
  }

  return '';
}

export async function createLongLivedCoverOgSignedUrl(
  rawRef: string | null | undefined,
  eventId: string,
): Promise<string> {
  const trimmed = (rawRef ?? '').trim();
  if (!trimmed) return '';

  if (isLegacyCloudinaryUrl(trimmed)) {
    return optimizeCloudinaryUrl(trimmed);
  }

  const parsed = parseEventMediaStoragePath(trimmed);
  if (!parsed) return '';
  if (parsed.eventId.toLowerCase() !== eventId.trim().toLowerCase()) return '';
  if (parsed.category !== 'cover') return '';

  const client = await getOptionalAuthenticatedSupabaseClient();
  if (!client) return '';

  const ttlCandidates = [60 * 60 * 24 * 365, 60 * 60 * 24 * 30, 60 * 60 * 24 * 7, 60 * 60 * 24];
  for (const ttl of ttlCandidates) {
    const { data, error } = await client.storage
      .from(EVENT_MEDIA_BUCKET)
      .createSignedUrl(parsed.path, ttl);
    if (!error && data?.signedUrl && assertAbsoluteHttpsCoverUrl(data.signedUrl)) {
      return data.signedUrl;
    }
  }
  return '';
}

export async function ensurePublicCoverUrlFromStoragePath(
  rawRef: string | null | undefined,
  eventId: string,
  coverVersion = String(Date.now()),
): Promise<string> {
  const trimmed = (rawRef ?? '').trim();
  if (!trimmed) return '';

  if (isLegacyCloudinaryUrl(trimmed)) {
    return optimizeCloudinaryUrl(trimmed);
  }

  const parsed = parseEventMediaStoragePath(trimmed);
  if (!parsed || parsed.category !== 'cover') return '';
  if (parsed.eventId.toLowerCase() !== eventId.trim().toLowerCase()) return '';

  const client = await getOptionalAuthenticatedSupabaseClient();
  if (!client) return '';

  try {
    const { data: downloaded, error: dlErr } = await client.storage
      .from(EVENT_MEDIA_BUCKET)
      .download(parsed.path);
    if (!dlErr && downloaded) {
      const ext = parsed.fileName.split('.').pop()?.toLowerCase() || 'jpg';
      const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
      const fileObj = new File([downloaded], parsed.fileName, { type: mime });
      const prepared = await prepareCoverImageForWhatsAppOg(fileObj).catch(() => ({
        file: fileObj,
        mimeType: mime,
        width: null,
        height: null,
        upscaled: false,
      }));
      const publicUrl = await uploadToPublicCoverBucket({
        client,
        objectPath: parsed.path,
        file: prepared.file,
        contentType: prepared.mimeType,
        coverVersion,
      });
      if (publicUrl) {
        return publicUrl;
      }
    }
  } catch {
    // Repli vers URL signée longue durée ci-dessous.
  }

  return createLongLivedCoverOgSignedUrl(parsed.path, eventId);
}

export async function resolveEventMediaDisplayUrls(
  refs: Array<string | null | undefined>,
  options?: {
    eventId?: string;
    expectedCategory?: EventMediaCategory;
    expiresInSeconds?: number;
  },
): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  const toSign: string[] = [];
  const nowMs = Date.now();

  for (const rawRef of refs) {
    const trimmed = (rawRef ?? '').trim();
    if (!trimmed) continue;

    if (isLegacyCloudinaryUrl(trimmed)) {
      result[trimmed] = optimizeCloudinaryUrl(trimmed);
      continue;
    }

    const parsed = parseEventMediaStoragePath(trimmed);
    if (!parsed) continue;

    if (
      options?.eventId &&
      parsed.eventId.toLowerCase() !== options.eventId.trim().toLowerCase()
    ) {
      continue;
    }
    if (options?.expectedCategory && parsed.category !== options.expectedCategory) {
      continue;
    }

    const cached = signedUrlCache.get(parsed.path);
    if (cached && cached.expiresAtMs - SIGNED_URL_CACHE_SAFETY_MARGIN_MS > nowMs) {
      result[parsed.path] = cached.url;
    } else if (!toSign.includes(parsed.path)) {
      toSign.push(parsed.path);
    }
  }

  if (toSign.length === 0) {
    return result;
  }

  const ttl = Math.max(60, Math.min(86400, options?.expiresInSeconds ?? DEFAULT_SIGNED_URL_TTL_SECONDS));
  const authedClient = await getOptionalAuthenticatedSupabaseClient();
  const client = authedClient ?? (await getSupabaseClientForSignedRead());
  if (!client) {
    return result;
  }

  if (authedClient) {
    const { data, error } = await authedClient.storage
      .from(EVENT_MEDIA_BUCKET)
      .createSignedUrls(toSign, ttl);

    if (!error && Array.isArray(data)) {
      for (const item of data) {
        if (item.path && item.signedUrl && !item.error) {
          signedUrlCache.set(item.path, {
            url: item.signedUrl,
            expiresAtMs: nowMs + ttl * 1000,
          });
          result[item.path] = item.signedUrl;
        }
      }
    }
  }

  // Lecture directe publique pour les visiteurs anonymes (ou repli si createSignedUrls échoue)
  for (const path of toSign) {
    if (!result[path]) {
      const { data: pubData } = client.storage.from(EVENT_MEDIA_BUCKET).getPublicUrl(path);
      const safePub = assertAbsoluteHttpsCoverUrl(pubData?.publicUrl);
      if (safePub) {
        result[path] = safePub;
      }
    }
  }

  return result;
}

export interface UploadedEventAudioResult {
  path: string;
  publicAudioUrl: string;
}

export async function uploadEventAudioFile(input: {
  file: File;
  eventId: string;
}): Promise<UploadedEventAudioResult> {
  const { file, eventId } = input;
  const normalizedMime = validateAudioFileBeforeUpload(file);
  const objectPath = buildEventAudioObjectPath(eventId, normalizedMime);
  const { supabase: client } = await requireAuthenticatedSupabaseClient();

  const { error } = await client.storage
    .from(EVENT_AUDIO_BUCKET)
    .upload(objectPath, file, {
      contentType: normalizedMime,
      cacheControl: '31536000',
      upsert: false,
    });

  if (error) {
    const msg = String(error.message ?? '').toLowerCase();
    if (msg.includes('bucket') && msg.includes('not found')) {
      throw new Error(
        'Le bucket Supabase Storage « event-audio » n’est pas encore créé. Exécutez la migration SQL de musique de fond ou collez un lien audio HTTPS.',
      );
    }
    throw new Error(`Échec de l’envoi audio vers Supabase Storage : ${error.message}`);
  }

  const { data: pubData } = client.storage.from(EVENT_AUDIO_BUCKET).getPublicUrl(objectPath);
  let resolvedUrl = sanitizeEventMusicUrl(pubData?.publicUrl);
  if (!resolvedUrl) {
    const { data: signedData } = await client.storage
      .from(EVENT_AUDIO_BUCKET)
      .createSignedUrl(objectPath, 60 * 60 * 24 * 365)
      .catch(() => ({ data: null }));
    resolvedUrl = sanitizeEventMusicUrl(signedData?.signedUrl);
  }

  return {
    path: objectPath,
    publicAudioUrl: resolvedUrl,
  };
}

export async function deleteEventAudioPaths(
  paths: string[],
  expectedEventId: string,
): Promise<MediaRemovalBatchResult> {
  const cleanEventId = expectedEventId.trim();
  const uniquePaths = Array.from(new Set(paths.map((p) => p.trim()).filter(Boolean)));
  if (uniquePaths.length === 0) {
    return { deleted: [], failed: [] };
  }

  const validPaths: string[] = [];
  const failed: Array<{ path: string; error: string }> = [];

  for (const path of uniquePaths) {
    if (!isEventAudioStoragePathForEvent(path, cleanEventId)) {
      failed.push({
        path,
        error: `Chemin audio rejeté : n’appartient pas à l’événement ${cleanEventId}.`,
      });
    } else {
      validPaths.push(path);
    }
  }

  if (validPaths.length === 0) {
    return { deleted: [], failed };
  }

  try {
    const { supabase: client } = await requireAuthenticatedSupabaseClient();
    const { error } = await client.storage.from(EVENT_AUDIO_BUCKET).remove(validPaths);
    if (error) {
      for (const path of validPaths) {
        failed.push({ path, error: error.message });
      }
      return { deleted: [], failed };
    }
    invalidateSignedMediaCache(validPaths);
    return { deleted: validPaths, failed };
  } catch (err) {
    const errMsg =
      err instanceof Error ? err.message : 'Erreur lors de la suppression audio dans Supabase Storage.';
    for (const path of validPaths) {
      failed.push({ path, error: errMsg });
    }
    return { deleted: [], failed };
  }
}

export async function resolveEventAudioDisplayUrl(
  rawPath?: string | null,
  rawUrl?: string | null,
  eventId?: string,
): Promise<string> {
  const safeDirectUrl = sanitizeEventMusicUrl(rawUrl);
  if (safeDirectUrl) {
    return safeDirectUrl;
  }

  const parsed = parseEventAudioStoragePath(rawPath);
  if (!parsed) return '';
  if (eventId && parsed.eventId.toLowerCase() !== eventId.trim().toLowerCase()) {
    return '';
  }

  const client = await getSupabaseClientForSignedRead();
  if (!client) return '';

  const { data: pubData } = client.storage.from(EVENT_AUDIO_BUCKET).getPublicUrl(parsed.path);
  const safePub = sanitizeEventMusicUrl(pubData?.publicUrl);
  if (safePub) {
    return safePub;
  }

  const { data: signedData } = await client.storage
    .from(EVENT_AUDIO_BUCKET)
    .createSignedUrl(parsed.path, DEFAULT_SIGNED_URL_TTL_SECONDS)
    .catch(() => ({ data: null }));
  return sanitizeEventMusicUrl(signedData?.signedUrl);
}

export async function executeEventAudioOperation<TPersistResult>(input: {
  eventId: string;
  file: File | null;
  persist: (uploaded: UploadedEventAudioResult | null) => Promise<TPersistResult>;
  pathsToDeleteAfterPersist?: string[];
}): Promise<EventMediaOperationResult<TPersistResult>> {
  const { eventId, file, persist, pathsToDeleteAfterPersist = [] } = input;
  let uploaded: UploadedEventAudioResult | null = null;

  if (file) {
    uploaded = await uploadEventAudioFile({ file, eventId });
  }

  let persistResult!: TPersistResult;
  try {
    persistResult = await persist(uploaded);
  } catch (err) {
    const baseMessage =
      err instanceof Error
        ? err.message
        : 'Échec de l’enregistrement de la musique en base de données.';
    if (uploaded?.path) {
      const removal = await deleteEventAudioPaths([uploaded.path], eventId).catch(() => ({
        deleted: [] as string[],
        failed: [{ path: uploaded!.path, error: 'Cleanup failed' }],
      }));
      throw new EventMediaOperationError({
        message: baseMessage,
        stage: 'persist',
        compensatedPaths: removal.deleted,
        failedCompensationPaths: removal.failed.map((f) => f.path),
      });
    }
    throw new EventMediaOperationError({
      message: baseMessage,
      stage: 'persist',
      compensatedPaths: [],
      failedCompensationPaths: [],
    });
  }

  const eligibleOld = Array.from(
    new Set(
      pathsToDeleteAfterPersist
        .map((p) => p.trim())
        .filter(
          (p) =>
            Boolean(p) &&
            p !== uploaded?.path &&
            isEventAudioStoragePathForEvent(p, eventId),
        ),
    ),
  );

  if (eligibleOld.length === 0) {
    return {
      persistResult,
      uploadedPaths: uploaded ? [uploaded.path] : [],
      cleanedOldPaths: [],
      failedOldCleanup: [],
    };
  }

  const removal = await deleteEventAudioPaths(eligibleOld, eventId).catch((err) => ({
    deleted: [] as string[],
    failed: eligibleOld.map((p) => ({
      path: p,
      error: err instanceof Error ? err.message : 'Erreur suppression audio.',
    })),
  }));

  return {
    persistResult,
    uploadedPaths: uploaded ? [uploaded.path] : [],
    cleanedOldPaths: removal.deleted,
    failedOldCleanup: removal.failed,
  };
}

